/**
 * Wirdan-Game API · Cloudflare Worker + D1 + R2 + Durable Object
 *
 * Semua file game (dist/) dilayani otomatis oleh Static Assets; Worker hanya
 * menerima permintaan yang tidak cocok dengan file.
 *
 * Akun (sesi disimpan di cookie HttpOnly):
 *   GET  /api/health                  -> cek status
 *   GET  /api/me                      -> { firebase, devLogin, session, profile }
 *   POST /api/auth/google             -> { credential } masuk dengan ID token Firebase
 *   POST /api/auth/logout
 *   POST /api/register                -> { name, address, age, consent } daftar / ubah biodata
 *   POST /api/account/delete          -> pemain menghapus akun dan seluruh datanya sendiri
 *
 * Play Store: GET /privasi, /hapus-akun, /.well-known/assetlinks.json (lihat pages.ts)
 *
 * Pemain terdaftar:
 *   GET/PUT /api/progress             -> ambil / simpan SaveState pemain yang login
 *   GET  /api/ws                      -> WebSocket ke dunia bersama (lihat world.ts)
 *   GET  /api/leaderboard?limit=20    -> peringkat XP
 *   GET  /r2/<kunci>                  -> file aset dari R2 (publik)
 *
 * Admin (login dengan email di ADMIN_EMAILS, atau header Authorization: Bearer <ADMIN_TOKEN>):
 *   GET    /api/admin/players         -> biodata, lokasi & misi terakhir semua pemain
 *   DELETE /api/admin/players/:id     -> hapus pemain beserta seluruh datanya (?block=1 = sekaligus blokir)
 *   POST   /api/admin/players/:id/block -> blokir: dikeluarkan dari game dan tidak bisa login
 *   GET    /api/admin/blocked         -> daftar akun yang diblokir
 *   DELETE /api/admin/blocked?sub=    -> buka blokir
 *   GET    /api/admin/chat            -> jumlah chat tersimpan { game, log }
 *   DELETE /api/admin/chat            -> bersihkan chat di game (?log=1 = juga catatan chat di log)
 *   GET    /api/admin/live            -> posisi pemain yang sedang online
 *   GET    /api/admin/logs            -> ?player= &type= &before= (log aktivitas, terbaru dulu)
 *   GET    /api/admin/logs/count   -> ?player= &type= &upto= &days= jumlah log yang akan dibersihkan
 *   DELETE /api/admin/logs         -> parameter sama; `upto` (id log terbaru yang dilihat admin) wajib
 *   GET    /api/admin/report          -> statistik per misi + jumlah pemain
 *   GET    /api/admin/backups/:id     -> daftar cadangan save seorang pemain
 *   GET/PUT/DELETE /api/admin/assets  -> kelola aset R2
 */
import { BLOCK, blockAccount, createSession, dropSessions, emailAllowed, endSession, getSession, isAdminEmail, isBlocked, unblockAccount, type Session } from './auth';
import type { Env } from './env';
import { cleanText, makeFilter } from './filter';
import { verifyFirebaseToken } from './firebase';
import { assetLinks, deletePage, privacyPage } from './pages';

export { World } from './world';

interface SaveLike {
  v?: number;
  xp?: number;
  coins?: number;
  words?: unknown[];
  missions?: Record<string, { done?: boolean; mistakes?: number }>;
  stats?: { deliveries?: number; correct?: number; wrong?: number };
}

const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const KEY_RE = /^[A-Za-z0-9._\/-]{1,200}$/;
/** saringan log menurut pemain (?2) dan jenis (?3); dipakai untuk menampilkan dan membersihkan */
const LOG_FILTER = `(?2 = '' OR l.player_id = ?2)
         AND (?3 = '' OR l.type = ?3 OR (?3 = 'misi' AND l.type LIKE 'misi_%') OR (?3 = 'disensor' AND l.original IS NOT NULL))`;
const BLOCKED_TEXT = 'Akun ini diblokir oleh admin. Hubungi admin bila ini keliru.';
const MAX_SAVE = 200_000;
const MAX_ASSET = 50 * 1024 * 1024;

const MIME: Record<string, string> = {
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', ktx2: 'image/ktx2',
  json: 'application/json', drc: 'application/octet-stream',
};

function levelOf(xp: number): number {
  let level = 1;
  const need = (l: number) => 100 * (l - 1) + 25 * (l - 1) * (l - 2);
  while (xp >= need(level + 1)) level++;
  return level;
}

const NO_STORE = { 'Cache-Control': 'no-store' };

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...NO_STORE, 'Content-Type': 'application/json', ...headers } });
}

/** Permintaan yang memakai cookie harus berasal dari halaman game sendiri. */
function sameOrigin(req: Request, url: URL): boolean {
  const o = req.headers.get('Origin');
  return !o || o === url.origin;
}

function hasAdminToken(req: Request, env: Env): boolean {
  if (!env.ADMIN_TOKEN) return false;
  const h = req.headers.get('Authorization') ?? '';
  const a = new TextEncoder().encode(h);
  const b = new TextEncoder().encode(`Bearer ${env.ADMIN_TOKEN}`);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function saveProgress(id: string, text: string, env: Env, ctx: ExecutionContext): Promise<void> {
  const s = JSON.parse(text) as SaveLike;
  const now = Date.now();
  const xp = Math.max(0, Math.floor(Number(s.xp) || 0));
  const missions = s.missions ?? {};
  const done = Object.entries(missions).filter(([, m]) => m?.done);
  const words = Array.isArray(s.words) ? s.words.filter((w): w is string => typeof w === 'string').slice(0, 2000) : [];
  const st = s.stats ?? {};

  const stmts: D1PreparedStatement[] = [
    env.DB.prepare(
      `INSERT INTO players (id, created_at, last_seen) VALUES (?1, ?2, ?2)
       ON CONFLICT(id) DO UPDATE SET last_seen = excluded.last_seen`
    ).bind(id, now),
    env.DB.prepare(
      `INSERT INTO progress (player_id, data, xp, level, coins, missions_done, words_count, deliveries, correct, wrong, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
       ON CONFLICT(player_id) DO UPDATE SET
         data = excluded.data, xp = excluded.xp, level = excluded.level, coins = excluded.coins,
         missions_done = excluded.missions_done, words_count = excluded.words_count,
         deliveries = excluded.deliveries, correct = excluded.correct, wrong = excluded.wrong,
         updated_at = excluded.updated_at`
    ).bind(id, text, xp, levelOf(xp), Math.floor(Number(s.coins) || 0), done.length, words.length,
      Math.floor(Number(st.deliveries) || 0), Math.floor(Number(st.correct) || 0), Math.floor(Number(st.wrong) || 0), now),
  ];
  // satu perintah per tabel (json_each) agar tidak melewati batas jumlah query per permintaan
  const log = done.filter(([mid]) => /^m\d{1,3}$/.test(mid)).map(([mid, m]) => [mid, Math.floor(Number(m.mistakes) || 0)]);
  stmts.push(
    env.DB.prepare(
      `INSERT OR IGNORE INTO mission_log (player_id, mission_id, mistakes, completed_at)
       SELECT ?1, json_extract(value, '$[0]'), json_extract(value, '$[1]'), ?3 FROM json_each(?2)`,
    ).bind(id, JSON.stringify(log), now),
    env.DB.prepare(
      'INSERT OR IGNORE INTO vocab_progress (player_id, word, unlocked_at) SELECT ?1, value, ?3 FROM json_each(?2)',
    ).bind(id, JSON.stringify(words.map((w) => w.slice(0, 60))), now),
  );
  await env.DB.batch(stmts);

  // Cadangan harian di R2: saves/<id>/<YYYY-MM-DD>.json (ditimpa dalam hari yang sama)
  const day = new Date(now).toISOString().slice(0, 10);
  if (env.BUCKET) ctx.waitUntil(env.BUCKET.put(`saves/${id}/${day}.json`, text, { httpMetadata: { contentType: 'application/json' } }));
}

async function serveAsset(req: Request, key: string, env: Env): Promise<Response> {
  if (!env.BUCKET || !KEY_RE.test(key) || key.includes('..') || key.startsWith('saves/')) return new Response('Not found', { status: 404 });
  const obj = await env.BUCKET.get(key, { onlyIf: req.headers, range: req.headers });
  if (!obj) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('ETag', obj.httpEtag);
  headers.set('Cache-Control', 'public, max-age=86400');
  if (!headers.has('Content-Type')) headers.set('Content-Type', MIME[key.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream');
  if (!('body' in obj) || !obj.body) return new Response(null, { status: 304, headers });
  return new Response(obj.body, { status: req.headers.has('Range') ? 206 : 200, headers });
}

/** Hapus pemain beserta seluruh datanya, dan/atau blokir akunnya; koneksinya langsung diputus. */
async function removePlayer(id: string, a: { sub: string; email: string }, del: boolean, block: boolean, env: Env): Promise<void> {
  const stmts = [dropSessions(a.sub, env)];
  if (block) stmts.push(blockAccount(a.sub, a.email, env));
  // biodata, progres, misi, kosakata, lokasi, dan log ikut terhapus (ON DELETE CASCADE)
  if (del) stmts.push(env.DB.prepare('DELETE FROM players WHERE id = ?').bind(id));
  await env.DB.batch(stmts);
  await env.WORLD.getByName('kota').kick(id, del);
  if (del && env.BUCKET) {
    for (;;) {
      const { objects } = await env.BUCKET.list({ prefix: `saves/${id}/`, limit: 1000 });
      if (!objects.length) break;
      await env.BUCKET.delete(objects.map((o) => o.key));
    }
  }
}

async function admin(req: Request, url: URL, env: Env): Promise<Response> {
  const path = url.pathname;
  if (path === '/api/admin/live' && req.method === 'GET') return json(await env.WORLD.getByName('kota').live());
  if (path === '/api/admin/players' && req.method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.name, a.email, a.address, a.age, a.created_at,
              s.zone, s.x, s.z, s.seen_at, s.mission_id, s.mission_step, s.mission_state, s.mission_at,
              g.xp, g.level, g.missions_done,
              EXISTS (SELECT 1 FROM sessions b WHERE b.token_hash = '${BLOCK}' || a.google_sub) AS blocked
       FROM accounts a JOIN players p ON p.id = a.player_id
       LEFT JOIN player_status s ON s.player_id = p.id
       LEFT JOIN progress g ON g.player_id = p.id
       ORDER BY COALESCE(s.seen_at, a.created_at) DESC LIMIT 1000`,
    ).all();
    return json(results);
  }
  // ---- hapus & blokir pemain ----
  const target = path.match(/^\/api\/admin\/players\/([^/]+?)(\/block)?$/);
  if (target && req.method === (target[2] ? 'POST' : 'DELETE')) {
    const id = target[1], del = !target[2];
    const a = ID_RE.test(id) ? await env.DB.prepare('SELECT google_sub AS sub, email FROM accounts WHERE player_id = ?').bind(id).first<{ sub: string; email: string }>() : null;
    if (!a) return json({ error: 'Pemain tidak ditemukan.' }, 404);
    if (isAdminEmail(a.email, env)) return json({ error: 'Akun admin tidak bisa diblokir atau dihapus.' }, 400);
    await removePlayer(id, a, del, !del || url.searchParams.get('block') === '1', env);
    return json({ ok: true });
  }
  if (path === '/api/admin/blocked' && req.method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT b.google_sub AS sub, b.email, p.name FROM sessions b
       LEFT JOIN accounts a ON a.google_sub = b.google_sub LEFT JOIN players p ON p.id = a.player_id
       WHERE b.token_hash LIKE '${BLOCK}%' ORDER BY b.email`,
    ).all();
    return json(results);
  }
  if (path === '/api/admin/blocked' && req.method === 'DELETE') {
    const r = await unblockAccount(url.searchParams.get('sub') ?? '', env).run();
    return r.meta.changes ? json({ ok: true }) : json({ error: 'Akun ini tidak sedang diblokir.' }, 404);
  }

  // ---- bersihkan chat ----
  if (path === '/api/admin/chat' && req.method === 'GET') {
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM activity_log WHERE type = 'chat'").first<{ n: number }>();
    return json({ game: await env.WORLD.getByName('kota').chatCount(), log: r?.n ?? 0 });
  }
  if (path === '/api/admin/chat' && req.method === 'DELETE') {
    const game = await env.WORLD.getByName('kota').clearChat();
    const log = url.searchParams.get('log') === '1'
      ? (await env.DB.prepare("DELETE FROM activity_log WHERE type = 'chat'").run()).meta.changes : 0;
    return json({ ok: true, game, log });
  }
  if (path === '/api/admin/logs' && req.method === 'GET') {
    const q = url.searchParams;
    const { results } = await env.DB.prepare(
      `SELECT l.id, l.player_id, p.name, a.email, l.at, l.type, l.detail, l.original, l.zone, l.x, l.z
       FROM activity_log l JOIN players p ON p.id = l.player_id LEFT JOIN accounts a ON a.player_id = p.id
       WHERE l.id < ?1 AND ${LOG_FILTER}
       ORDER BY l.id DESC LIMIT 100`,
    ).bind(Number(q.get('before')) || Number.MAX_SAFE_INTEGER, q.get('player') ?? '', q.get('type') ?? '').all();
    return json(results);
  }
  // Bersihkan log: hanya catatan yang cocok dengan saringan. `upto` menjaga agar catatan yang
  // masuk setelah admin membuka daftar tidak ikut terhapus. Akun, progres, dan lokasi terakhir tidak disentuh.
  if ((path === '/api/admin/logs/count' && req.method === 'GET') || (path === '/api/admin/logs' && req.method === 'DELETE')) {
    const q = url.searchParams, upto = Number(q.get('upto')), days = Number(q.get('days') ?? 0);
    const player = q.get('player') ?? '', type = q.get('type') ?? '';
    if (!Number.isSafeInteger(upto) || upto < 1 || !Number.isInteger(days) || days < 0 || (player && !ID_RE.test(player))) return json({ error: 'parameter tidak sah' }, 400);
    const args = [upto, player, type, days ? Date.now() - days * 86_400_000 : Number.MAX_SAFE_INTEGER];
    const where = `l.id <= ?1 AND ${LOG_FILTER} AND l.at < ?4`;
    if (req.method === 'GET') {
      const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM activity_log l WHERE ${where}`).bind(...args).first<{ n: number }>();
      return json({ count: r?.n ?? 0 });
    }
    const r = await env.DB.prepare(`DELETE FROM activity_log AS l WHERE ${where}`).bind(...args).run();
    return json({ ok: true, deleted: r.meta.changes });
  }
  const bucket = env.BUCKET;
  const needR2 = path.startsWith('/api/admin/assets') || path.startsWith('/api/admin/backups');
  if (needR2 && !bucket) return json({ error: 'R2 belum dihubungkan (binding BUCKET)' }, 503);

  if (path === '/api/admin/assets' && req.method === 'GET') {
    const list = await bucket!.list({ prefix: url.searchParams.get('prefix') ?? '', limit: 1000 });
    return json(list.objects.map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded })));
  }
  let m = path.match(/^\/api\/admin\/assets\/(.+)$/);
  if (m) {
    const key = decodeURIComponent(m[1]);
    if (!KEY_RE.test(key) || key.includes('..')) return json({ error: 'bad key' }, 400);
    if (req.method === 'PUT') {
      const len = Number(req.headers.get('Content-Length') ?? 0);
      if (len > MAX_ASSET) return json({ error: 'too large' }, 413);
      const sent = req.headers.get('Content-Type');
      const type = MIME[key.split('.').pop()!.toLowerCase()]
        ?? (sent && !sent.startsWith('application/x-www-form-urlencoded') ? sent : 'application/octet-stream');
      await bucket!.put(key, req.body, { httpMetadata: { contentType: type } });
      return json({ ok: true, key });
    }
    if (req.method === 'DELETE') {
      await bucket!.delete(key);
      return json({ ok: true });
    }
  }
  if (path === '/api/admin/report' && req.method === 'GET') {
    const [players, missions] = await env.DB.batch([
      env.DB.prepare('SELECT COUNT(*) AS players, ROUND(AVG(xp),1) AS avg_xp, SUM(deliveries) AS deliveries, SUM(correct) AS correct, SUM(wrong) AS wrong FROM progress'),
      env.DB.prepare('SELECT * FROM mission_stats ORDER BY CAST(substr(id, 2) AS INTEGER)'),
    ]);
    return json({ summary: players.results[0], missions: missions.results });
  }
  m = path.match(/^\/api\/admin\/backups\/([^/]+)$/);
  if (m && req.method === 'GET' && ID_RE.test(m[1])) {
    const list = await bucket!.list({ prefix: `saves/${m[1]}/` });
    return json(list.objects.map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded })));
  }
  return json({ error: 'not found' }, 404);
}

interface Profile { id: string; name: string; address: string; age: number }

const profileOf = (sub: string, env: Env) => env.DB.prepare(
  'SELECT a.player_id AS id, p.name, a.address, a.age FROM accounts a JOIN players p ON p.id = a.player_id WHERE a.google_sub = ?',
).bind(sub).first<Profile>();

async function register(req: Request, session: Session, env: Env): Promise<Response> {
  const body = await req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));
  const name = cleanText(body.name, 24), address = cleanText(body.address, 200), age = Number(body.age);
  if ([...name].length < 2 || !/\p{L}/u.test(name)) return json({ error: 'Nama minimal 2 huruf.' }, 400);
  if (makeFilter(env.BLOCKED_WORDS)(name).flagged) return json({ error: 'Nama mengandung kata yang kurang pantas.' }, 400);
  if ([...address].length < 5) return json({ error: 'Alamat terlalu pendek.' }, 400);
  if (!Number.isInteger(age) || age < 5 || age > 100) return json({ error: 'Umur harus antara 5 dan 100 tahun.' }, 400);
  if (body.consent !== true) return json({ error: 'Persetujuan penyimpanan data belum dicentang.' }, 400);

  const now = Date.now();
  const old = await profileOf(session.sub, env);
  if (old) {
    await env.DB.batch([
      env.DB.prepare('UPDATE players SET name = ? WHERE id = ?').bind(name, old.id),
      env.DB.prepare('UPDATE accounts SET address = ?, age = ?, email = ? WHERE player_id = ?').bind(address, age, session.email, old.id),
    ]);
    return json({ ok: true, profile: { id: old.id, name, address, age } });
  }
  // Pemain lama (sebelum ada akun) membawa ID acaknya agar progres di D1 ikut pindah ke akun barunya.
  let id = crypto.randomUUID() as string;
  const legacy = String(body.legacyId ?? '');
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(legacy)) {
    const free = await env.DB.prepare('SELECT 1 FROM players p LEFT JOIN accounts a ON a.player_id = p.id WHERE p.id = ? AND a.player_id IS NULL').bind(legacy).first();
    if (free) id = legacy;
  }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO players (id, name, created_at, last_seen) VALUES (?1, ?2, ?3, ?3) ON CONFLICT(id) DO UPDATE SET name = ?2, last_seen = ?3').bind(id, name, now),
    env.DB.prepare('INSERT INTO accounts (player_id, google_sub, email, address, age, consent_at, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)')
      .bind(id, session.sub, session.email, address, age, now),
    env.DB.prepare("INSERT INTO activity_log (player_id, at, type) VALUES (?, ?, 'daftar')").bind(id, now),
  ]);
  return json({ ok: true, profile: { id, name, address, age } });
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;

    try {
      if (path === '/api/health') {
        let dbConnected = false, tables = 0;
        try {
          const r = await env.DB.prepare(
            "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('players','progress','mission_log','vocab_progress','missions','accounts','sessions','player_status','activity_log')"
          ).first<{ n: number }>();
          tables = r?.n ?? 0;
          dbConnected = tables === 9;
        } catch { dbConnected = false; }
        let r2Connected = false;
        if (env.BUCKET) { try { await env.BUCKET.head('health-check'); r2Connected = true; } catch { r2Connected = false; } }
        return json({ ok: true, dbConnected, tables, r2Connected, googleLogin: !!(env.FIREBASE_API_KEY && env.FIREBASE_PROJECT_ID), admins: !!env.ADMIN_EMAILS, time: Date.now() });
      }

      if (path.startsWith('/r2/') && (req.method === 'GET' || req.method === 'HEAD')) {
        return await serveAsset(req, decodeURIComponent(path.slice('/r2/'.length)), env);
      }
      if (path === '/.well-known/assetlinks.json') return json(assetLinks(env));
      if (path === '/privasi') return privacyPage(env);
      if (path === '/hapus-akun') return deletePage(env);
      if (!path.startsWith('/api/')) return new Response('Not found', { status: 404 });
      if (!sameOrigin(req, url)) return json({ error: 'bad origin' }, 403);

      // ---- Akun ----
      const devLogin = env.DEV_LOGIN === '1' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
      if (path === '/api/auth/google' && req.method === 'POST') {
        const { credential } = await req.json<{ credential?: string }>().catch(() => ({ credential: '' }));
        const user = await verifyFirebaseToken(String(credential ?? ''), env.FIREBASE_PROJECT_ID ?? '');
        if (!user) return json({ error: 'Login Google tidak sah atau kedaluwarsa. Coba lagi.' }, 401);
        if (!emailAllowed(user.email, env)) return json({ error: 'Gunakan akun Gmail (@gmail.com) untuk mendaftar.' }, 403);
        if (await isBlocked(user.sub, env)) return json({ error: BLOCKED_TEXT }, 403);
        return json({ ok: true }, 200, { 'Set-Cookie': await createSession(req, user, env) });
      }
      if (path === '/api/auth/dev' && req.method === 'POST' && devLogin) {
        const { email } = await req.json<{ email: string }>();
        const e = String(email).toLowerCase();
        if (!emailAllowed(e, env)) return json({ error: 'Gunakan akun Gmail (@gmail.com) untuk mendaftar.' }, 403);
        if (await isBlocked(`dev:${e}`, env)) return json({ error: BLOCKED_TEXT }, 403);
        return json({ ok: true }, 200, { 'Set-Cookie': await createSession(req, { sub: `dev:${e}`, email: e }, env) });
      }
      if (path === '/api/auth/logout' && req.method === 'POST') {
        return json({ ok: true }, 200, { 'Set-Cookie': await endSession(req, env) });
      }

      const session = await getSession(req, env);
      if (path === '/api/me') {
        return json({
          ok: true, firebase: env.FIREBASE_API_KEY && env.FIREBASE_PROJECT_ID ? { apiKey: env.FIREBASE_API_KEY, projectId: env.FIREBASE_PROJECT_ID } : null, devLogin,
          session: session && { email: session.email, admin: session.admin },
          profile: session && await profileOf(session.sub, env),
        });
      }

      // ---- Admin ----
      if (path.startsWith('/api/admin/')) {
        if (!session?.admin && !hasAdminToken(req, env)) return json({ error: 'unauthorized' }, session ? 403 : 401);
        return await admin(req, url, env);
      }

      // ---- Pemain ----
      if (!session) return json({ error: 'login required' }, 401);
      if (path === '/api/register' && req.method === 'POST') return await register(req, session, env);
      const me = await profileOf(session.sub, env);
      if (!me) return json({ error: 'registration required' }, 403);

      if (path === '/api/account/delete' && req.method === 'POST') {
        await removePlayer(me.id, session, true, false, env);
        return json({ ok: true }, 200, { 'Set-Cookie': await endSession(req, env) });
      }
      if (path === '/api/ws') {
        if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket only' }, 426);
        const headers = new Headers(req.headers);
        headers.set('x-player', encodeURIComponent(JSON.stringify({ id: me.id, name: me.name })));
        return await env.WORLD.getByName('kota').fetch(new Request(req, { headers }));
      }
      if (path === '/api/progress' && req.method === 'GET') {
        const row = await env.DB.prepare('SELECT data FROM progress WHERE player_id = ?').bind(me.id).first<{ data: string }>();
        return new Response(row?.data ?? 'null', { headers: { ...NO_STORE, 'Content-Type': 'application/json' } });
      }
      if (path === '/api/progress' && req.method === 'PUT') {
        const text = await req.text();
        if (text.length > MAX_SAVE) return json({ error: 'too large' }, 413);
        let parsed: SaveLike;
        try { parsed = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400); }
        if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return json({ error: 'bad save version' }, 400);
        await saveProgress(me.id, text, env, ctx);
        return json({ ok: true });
      }
      if (path === '/api/leaderboard' && req.method === 'GET') {
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20));
        const { results } = await env.DB.prepare(
          'SELECT name, xp, level, missions_done, words_count FROM leaderboard LIMIT ?'
        ).bind(limit).all();
        return json(results);
      }
      return json({ error: 'not found' }, 404);
    } catch (err) {
      console.error(err);
      return json({ error: 'server error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
