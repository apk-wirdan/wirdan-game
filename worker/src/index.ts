/**
 * Wirdan-Game API · Cloudflare Worker + D1 + R2
 *
 * Semua file game (dist/) dilayani otomatis oleh Static Assets; Worker hanya
 * menerima permintaan yang tidak cocok dengan file.
 *
 * Publik (dipakai game):
 *   GET  /api/health                  -> cek status { ok, dbConnected, r2Connected }
 *   GET  /api/progress/:id            -> SaveState JSON (atau null)
 *   PUT  /api/progress/:id            -> simpan SaveState; perbarui tabel ringkas + cadangan R2 harian
 *   PUT  /api/players/:id/name        -> { name } ganti nama di papan peringkat
 *   GET  /api/leaderboard?limit=20    -> peringkat XP
 *   GET  /r2/<kunci>                  -> file aset dari R2 (model .glb, audio .mp3/.ogg, gambar)
 *
 * Admin (header Authorization: Bearer <ADMIN_TOKEN>):
 *   PUT    /api/admin/assets/<kunci>  -> unggah aset ke R2 (body = isi file)
 *   DELETE /api/admin/assets/<kunci>  -> hapus aset
 *   GET    /api/admin/assets?prefix=  -> daftar aset
 *   GET    /api/admin/report          -> statistik per misi + jumlah pemain
 *   GET    /api/admin/backups/:id     -> daftar cadangan save seorang pemain
 */

export interface Env {
  DB: D1Database;
  BUCKET?: R2Bucket;
  ADMIN_TOKEN?: string;
  ALLOWED_ORIGINS?: string;
}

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

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '*').split(',').map((s) => s.trim());
  const allow = allowed.includes('*') ? '*' : allowed.includes(origin) ? origin : allowed[0] ?? '';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Vary': 'Origin',
  };
}

function json(data: unknown, cors: Record<string, string>, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

function isAdmin(req: Request, env: Env): boolean {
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
  for (const [mid, m] of done) {
    if (!/^m\d{1,3}$/.test(mid)) continue;
    stmts.push(env.DB.prepare(
      `INSERT OR IGNORE INTO mission_log (player_id, mission_id, mistakes, completed_at) VALUES (?, ?, ?, ?)`
    ).bind(id, mid, Math.floor(Number(m.mistakes) || 0), now));
  }
  for (const w of words) {
    stmts.push(env.DB.prepare(
      `INSERT OR IGNORE INTO vocab_progress (player_id, word, unlocked_at) VALUES (?, ?, ?)`
    ).bind(id, w.slice(0, 60), now));
  }
  await env.DB.batch(stmts);

  // Cadangan harian di R2: saves/<id>/<YYYY-MM-DD>.json (ditimpa dalam hari yang sama)
  const day = new Date(now).toISOString().slice(0, 10);
  if (env.BUCKET) ctx.waitUntil(env.BUCKET.put(`saves/${id}/${day}.json`, text, { httpMetadata: { contentType: 'application/json' } }));
}

async function serveAsset(req: Request, key: string, env: Env, cors: Record<string, string>): Promise<Response> {
  if (!env.BUCKET || !KEY_RE.test(key) || key.includes('..') || key.startsWith('saves/')) return new Response('Not found', { status: 404, headers: cors });
  const obj = await env.BUCKET.get(key, { onlyIf: req.headers, range: req.headers });
  if (!obj) return new Response('Not found', { status: 404, headers: cors });
  const headers = new Headers(cors);
  obj.writeHttpMetadata(headers);
  headers.set('ETag', obj.httpEtag);
  headers.set('Cache-Control', 'public, max-age=86400');
  if (!headers.has('Content-Type')) headers.set('Content-Type', MIME[key.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream');
  if (!('body' in obj) || !obj.body) return new Response(null, { status: 304, headers });
  return new Response(obj.body, { status: req.headers.has('Range') ? 206 : 200, headers });
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    const path = url.pathname;

    try {
      if (path === '/api/health') {
        let dbConnected = false, tables = 0;
        try {
          const r = await env.DB.prepare(
            "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('players','progress','mission_log','vocab_progress','missions')"
          ).first<{ n: number }>();
          tables = r?.n ?? 0;
          dbConnected = tables === 5;
        } catch { dbConnected = false; }
        let r2Connected = false;
        if (env.BUCKET) { try { await env.BUCKET.head('health-check'); r2Connected = true; } catch { r2Connected = false; } }
        return json({ ok: true, dbConnected, tables, r2Connected, time: Date.now() }, cors);
      }

      // ---- Progres pemain ----
      let m = path.match(/^\/api\/progress\/([^/]+)$/);
      if (m) {
        const id = m[1];
        if (!ID_RE.test(id)) return json({ error: 'bad id' }, cors, 400);
        if (req.method === 'GET') {
          const row = await env.DB.prepare('SELECT data FROM progress WHERE player_id = ?').bind(id).first<{ data: string }>();
          return new Response(row?.data ?? 'null', { headers: { ...cors, 'Content-Type': 'application/json' } });
        }
        if (req.method === 'PUT') {
          const text = await req.text();
          if (text.length > MAX_SAVE) return json({ error: 'too large' }, cors, 413);
          let parsed: SaveLike;
          try { parsed = JSON.parse(text); } catch { return json({ error: 'bad json' }, cors, 400); }
          if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return json({ error: 'bad save version' }, cors, 400);
          await saveProgress(id, text, env, ctx);
          return json({ ok: true }, cors);
        }
        return json({ error: 'method not allowed' }, cors, 405);
      }

      m = path.match(/^\/api\/players\/([^/]+)\/name$/);
      if (m && req.method === 'PUT') {
        if (!ID_RE.test(m[1])) return json({ error: 'bad id' }, cors, 400);
        const body = await req.json<{ name?: string }>().catch(() => ({} as { name?: string }));
        const name = String(body.name ?? '').replace(/[<>]/g, '').trim().slice(0, 24);
        if (!name) return json({ error: 'name required' }, cors, 400);
        const r = await env.DB.prepare('UPDATE players SET name = ? WHERE id = ?').bind(name, m[1]).run();
        return json({ ok: r.meta.changes > 0 }, cors);
      }

      if (path === '/api/leaderboard' && req.method === 'GET') {
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20));
        const { results } = await env.DB.prepare(
          'SELECT name, xp, level, missions_done, words_count FROM leaderboard LIMIT ?'
        ).bind(limit).all();
        return json(results, cors);
      }

      // ---- Aset R2 ----
      if (path.startsWith('/r2/') && (req.method === 'GET' || req.method === 'HEAD')) {
        return serveAsset(req, decodeURIComponent(path.slice('/r2/'.length)), env, cors);
      }

      // ---- Admin ----
      if (path.startsWith('/api/admin/')) {
        if (!isAdmin(req, env)) return json({ error: 'unauthorized' }, cors, 401);
        const bucket = env.BUCKET;
        const needR2 = path.startsWith('/api/admin/assets') || path.startsWith('/api/admin/backups');
        if (needR2 && !bucket) return json({ error: 'R2 belum dihubungkan (binding BUCKET)' }, cors, 503);

        if (path === '/api/admin/assets' && req.method === 'GET') {
          const list = await bucket!.list({ prefix: url.searchParams.get('prefix') ?? '', limit: 1000 });
          return json(list.objects.map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded })), cors);
        }
        m = path.match(/^\/api\/admin\/assets\/(.+)$/);
        if (m) {
          const key = decodeURIComponent(m[1]);
          if (!KEY_RE.test(key) || key.includes('..')) return json({ error: 'bad key' }, cors, 400);
          if (req.method === 'PUT') {
            const len = Number(req.headers.get('Content-Length') ?? 0);
            if (len > MAX_ASSET) return json({ error: 'too large' }, cors, 413);
            const sent = req.headers.get('Content-Type');
            const type = MIME[key.split('.').pop()!.toLowerCase()]
              ?? (sent && !sent.startsWith('application/x-www-form-urlencoded') ? sent : 'application/octet-stream');
            await bucket!.put(key, req.body, { httpMetadata: { contentType: type } });
            return json({ ok: true, key }, cors);
          }
          if (req.method === 'DELETE') {
            await bucket!.delete(key);
            return json({ ok: true }, cors);
          }
        }
        if (path === '/api/admin/report' && req.method === 'GET') {
          const [players, missions] = await env.DB.batch([
            env.DB.prepare('SELECT COUNT(*) AS players, ROUND(AVG(xp),1) AS avg_xp, SUM(deliveries) AS deliveries, SUM(correct) AS correct, SUM(wrong) AS wrong FROM progress'),
            env.DB.prepare('SELECT * FROM mission_stats ORDER BY CAST(substr(id, 2) AS INTEGER)'),
          ]);
          return json({ summary: players.results[0], missions: missions.results }, cors);
        }
        m = path.match(/^\/api\/admin\/backups\/([^/]+)$/);
        if (m && req.method === 'GET' && ID_RE.test(m[1])) {
          const list = await bucket!.list({ prefix: `saves/${m[1]}/` });
          return json(list.objects.map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded })), cors);
        }
        return json({ error: 'not found' }, cors, 404);
      }

      return json({ error: 'not found' }, cors, 404);
    } catch (err) {
      console.error(err);
      return json({ error: 'server error' }, cors, 500);
    }
  },
} satisfies ExportedHandler<Env>;
