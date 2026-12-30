import { DurableObject } from 'cloudflare:workers';
import type { ChatMessage, ClientMessage, MissionEvent, MoveRow, Outfit, PublicPlayer, ServerMessage } from '../../src/net/protocol';
import { ANIMS, BOARD_RANGE, CLOSE_BLOCKED, CLOSE_DELETED, CLOSE_FULL, CLOSE_REPLACED, INVITE_MS, INVITE_RANGE, MAX_CHAT, REPORT_REASONS, Y_RANGE } from '../../src/net/protocol';
import { WORLD_BOUNDS as B, zoneAt } from '../../src/world/zones';
import { VEHICLE_BY_ID } from '../../src/game/data/vehicles';
import type { Env } from './env';
import { cleanText, makeFilter, type Filter } from './filter';

/** Data pemain yang tersambung; disimpan sebagai attachment agar selamat dari hibernasi. */
interface Conn extends PublicPlayer { ready: boolean; zone: string; zoneAt: number; /** ajakan menumpang yang belum dijawab */ asked?: { from: string; at: number }[] }

const MISSION_RE = /^m\d{1,3}$/;
const ITEM_RE = /^[a-z_]{1,40}$/;
const CHAT_HISTORY = 30;
const TICK_MS = 100;
/** koneksi tanpa kabar selama ini dianggap putus (klien mengirim ping tiap 25 detik) */
const STALE_MS = 150_000;

const num = (v: unknown, lo: number, hi: number, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100 : d;
};

const dist = (a: PublicPlayer, b: PublicPlayer) => Math.hypot(a.x - b.x, (a.y - b.y) * 2, a.z - b.z);

/**
 * Dunia bersama: satu Durable Object = satu server kota.
 * Meneruskan gerakan & chat antar pemain, membagi misi, dan mencatat log ke D1.
 */
export class World extends DurableObject<Env> {
  private conns = new Map<WebSocket, Conn>();
  private moved = new Set<WebSocket>();
  private tick: ReturnType<typeof setTimeout> | null = null;
  private chat: ChatMessage[] = [];
  private filter: Filter;
  /** batas laju per koneksi: [awal jendela, pesan umum, waktu-waktu chat] */
  private rate = new Map<WebSocket, { from: number; n: number; chats: number[]; reports?: number[]; invited?: number; seen: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.filter = makeFilter(env.BLOCKED_WORDS);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    for (const ws of ctx.getWebSockets()) {
      const c = ws.deserializeAttachment() as Conn | null;
      if (c && ws.readyState === WebSocket.OPEN) this.conns.set(ws, c);
    }
    void ctx.blockConcurrencyWhile(async () => { this.chat = (await ctx.storage.get<ChatMessage[]>('chat')) ?? []; });
  }

  /** Dipanggil Worker setelah sesi login diperiksa; `x-player` diisi Worker, bukan browser. */
  async fetch(req: Request): Promise<Response> {
    const who = JSON.parse(decodeURIComponent(req.headers.get('x-player')!)) as { id: string; name: string };
    const { 0: client, 1: server } = new WebSocketPair();
    for (const [ws, c] of this.conns) if (c.id === who.id) this.drop(ws, CLOSE_REPLACED, 'replaced');
    this.ctx.acceptWebSocket(server);
    if (this.conns.size >= (Number(this.env.MAX_PLAYERS) || 60)) {
      server.close(CLOSE_FULL, 'full');
      return new Response(null, { status: 101, webSocket: client });
    }
    const c: Conn = {
      id: who.id, name: who.name, x: 0, y: 0, z: 0, r: 0, a: 'Idle',
      outfit: { jacket: '', hat: '', bag: '', shoes: '' }, mission: null, step: 0, ready: false, zone: '', zoneAt: 0,
    };
    this.conns.set(server, c);
    server.serializeAttachment(c);
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + 60_000);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** daftar pemain online untuk panel admin */
  async live(): Promise<(PublicPlayer & { zone: string })[]> {
    return [...this.conns.values()].filter((c) => c.ready).map((c) => ({ ...this.pub(c), zone: zoneAt(c.x, c.z, c.y) }));
  }

  /** keluarkan pemain yang diblokir / dihapus admin; chat pemain yang dihapus ikut hilang */
  async kick(id: string, deleted: boolean): Promise<void> {
    for (const [ws, c] of this.conns) if (c.id === id) this.drop(ws, deleted ? CLOSE_DELETED : CLOSE_BLOCKED, deleted ? 'deleted' : 'blocked', !deleted);
    if (deleted && this.chat.some((m) => m.id === id)) await this.setChat(this.chat.filter((m) => m.id !== id));
  }

  async chatCount(): Promise<number> { return this.chat.length; }

  /** hapus riwayat chat di server dan di layar semua pemain yang online */
  async clearChat(): Promise<number> {
    const n = this.chat.length;
    await this.setChat([]);
    return n;
  }

  private async setChat(chat: ChatMessage[]): Promise<void> {
    this.chat = chat;
    this.broadcast({ t: 'history', chat });
    await this.ctx.storage.put('chat', chat);
  }

  // ================= pesan =================
  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): void {
    const c = this.conns.get(ws);
    if (!c || typeof raw !== 'string') return;
    const now = Date.now();
    let r = this.rate.get(ws);
    if (!r) this.rate.set(ws, r = { from: now, n: 0, chats: [], seen: now });
    r.seen = now;
    if (now - r.from > 1000) { r.from = now; r.n = 0; }
    if (++r.n > 40 || raw.length > 4000) { this.drop(ws, 1008, 'too many messages'); return; }
    let m: ClientMessage;
    try { m = JSON.parse(raw) as ClientMessage; } catch { return; }
    if (!m || typeof m !== 'object' || (!c.ready && m.t !== 'hello')) return;

    switch (m.t) {
      case 'hello': {
        if (c.ready) return;
        this.place(c, m);
        c.outfit = this.outfit(m.outfit);
        c.mission = MISSION_RE.test(m.mission ?? '') ? m.mission : null;
        c.step = num(m.step, 0, 99);
        c.ready = true;
        c.zone = zoneAt(c.x, c.z, c.y);
        c.zoneAt = now;
        this.send(ws, { t: 'welcome', id: c.id, players: [...this.conns.values()].filter((o) => o.ready && o !== c).map((o) => this.pub(o)), chat: this.chat });
        this.broadcast({ t: 'join', player: this.pub(c) }, ws);
        this.log(c, 'masuk');
        this.saveWhere(c);
        break;
      }
      case 'move': {
        this.place(c, m);
        c.a = ANIMS.includes(m.a) ? m.a : 'Idle';
        const zone = zoneAt(c.x, c.z, c.y);
        if (zone !== c.zone && now - c.zoneAt > 5000) {
          c.zone = zone;
          c.zoneAt = now;
          this.log(c, 'pindah');
          this.saveWhere(c);
        }
        this.moved.add(ws);
        this.tick ??= setTimeout(() => this.flushMoves(), TICK_MS);
        break;
      }
      case 'outfit': {
        const before = c.outfit.ride;
        c.outfit = this.outfit(m.outfit);
        this.broadcast({ t: 'outfit', id: c.id, outfit: c.outfit }, ws);
        if (c.outfit.ride && c.on) this.unseat(ws, c);
        if (before && c.outfit.ride !== before) this.emptyRide(c.id); // pemilik turun: penumpang ikut turun
        break;
      }
      case 'invite': {
        const seats = VEHICLE_BY_ID[c.outfit.ride ?? '']?.back?.length ?? 0;
        if (!seats || now - (r.invited ?? 0) < 2000) return;
        r.invited = now;
        const full = this.riders(c.id).length >= seats;
        let n = 0;
        if (!full) for (const [to, o] of this.conns) {
          if (o === c || !o.ready || o.on || o.outfit.ride || dist(o, c) > INVITE_RANGE) continue;
          o.asked = [...(o.asked ?? []).filter((a) => a.from !== c.id && now - a.at < INVITE_MS), { from: c.id, at: now }].slice(-5);
          to.serializeAttachment(o);
          this.send(to, { t: 'invite', id: c.id, name: c.name, ride: c.outfit.ride! });
          n++;
        }
        this.send(ws, { t: 'invited', n, full });
        return;
      }
      case 'board': {
        const owner = [...this.conns.values()].find((o) => o.ready && o.id === m.id), seats = VEHICLE_BY_ID[owner?.outfit.ride ?? '']?.back?.length ?? 0;
        const taken = owner ? this.riders(owner.id).map((o) => o.seat) : [];
        const seat = Array.from({ length: seats }, (_, i) => i).find((i) => !taken.includes(i));
        // hanya yang diajak, masih dekat, dan tidak sedang naik kendaraan lain
        const ok = owner && seat !== undefined && !c.on && !c.outfit.ride && (c.asked ?? []).some((a) => a.from === owner.id && now - a.at < INVITE_MS + 5000) && dist(owner, c) <= BOARD_RANGE;
        if (!ok) { this.send(ws, { t: 'notice', kind: 'board_failed' }); return; }
        c.asked = [];
        c.on = owner.id;
        c.seat = seat;
        this.broadcast({ t: 'seat', id: c.id, on: owner.id, seat });
        break;
      }
      case 'alight':
        if (c.on) this.unseat(ws, c);
        return;
      case 'mission': {
        if (!MISSION_RE.test(m.id) || !['start', 'step', 'done'].includes(m.ev)) return;
        c.mission = m.id;
        c.step = num(m.step, 0, 99);
        this.broadcast({ t: 'mission', id: c.id, mission: c.mission, step: c.step }, ws);
        this.saveMission(c, m.ev);
        if (m.ev !== 'step') this.log(c, m.ev === 'done' ? 'misi_selesai' : 'misi_mulai', m.id);
        break;
      }
      case 'claim': {
        const ids = Array.isArray(m.ids) ? m.ids.filter((id) => typeof id === 'string' && MISSION_RE.test(id)).slice(0, 200) : [];
        const used = (id: string) => [...this.conns.values()].filter((o) => o !== c && o.ready && o.mission === id).length;
        let pick: string | null = null, least = Infinity;
        for (const id of ids) { const n = used(id); if (n < least) { least = n; pick = id; } }
        // langsung dicatat, supaya dua pemain yang masuk bersamaan tidak mendapat misi yang sama
        if (pick) { c.mission = pick; c.step = 0; this.broadcast({ t: 'mission', id: c.id, mission: pick, step: 0 }, ws); }
        this.send(ws, { t: 'assign', mission: pick });
        break;
      }
      case 'chat': {
        const original = cleanText(m.text, MAX_CHAT);
        if (!original) return;
        r.chats = r.chats.filter((t) => now - t < 10_000);
        if (r.chats.length >= 5) { this.send(ws, { t: 'notice', kind: 'slow' }); return; }
        r.chats.push(now);
        const { text, flagged } = this.filter(original);
        const msg: ChatMessage = { id: c.id, name: c.name, text, at: now };
        this.chat = [...this.chat, msg].slice(-CHAT_HISTORY);
        this.ctx.waitUntil(this.ctx.storage.put('chat', this.chat));
        this.broadcast({ t: 'chat', msg });
        if (flagged) this.send(ws, { t: 'notice', kind: 'filtered' });
        this.log(c, 'chat', text, flagged ? original : null);
        break;
      }
      case 'report': {
        const target = [...this.conns.values()].find((o) => o.id === m.id);
        const said = this.chat.filter((x) => x.id === m.id).slice(-3).map((x) => `“${x.text}”`).join(' ');
        r.reports = (r.reports ?? []).filter((t) => now - t < 600_000);
        if (m.id === c.id || (!target && !said) || !Object.hasOwn(REPORT_REASONS, m.reason) || r.reports.length >= 5) {
          this.send(ws, { t: 'notice', kind: 'report_failed' });
          return;
        }
        r.reports.push(now);
        // dicatat pada pemain yang dilaporkan, supaya admin bisa langsung membuka biodata dan log-nya
        this.log({ id: m.id, x: target?.x ?? c.x, y: target?.y ?? c.y, z: target?.z ?? c.z }, 'lapor', `${REPORT_REASONS[m.reason]} — dilaporkan oleh ${c.name}${said ? `. Chat terakhir: ${said}` : ''}`);
        this.send(ws, { t: 'notice', kind: 'reported' });
        return;
      }
      default: return;
    }
    ws.serializeAttachment(c);
  }

  webSocketClose(ws: WebSocket): void { this.leave(ws); try { ws.close(); } catch { /* sudah tertutup */ } }
  webSocketError(ws: WebSocket): void { this.leave(ws); }

  /** tiap menit: tutup koneksi yang sudah mati (mis. HP kehilangan sinyal) */
  async alarm(): Promise<void> {
    const now = Date.now();
    for (const ws of this.conns.keys()) {
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
      const seen = this.rate.get(ws)?.seen ?? 0;
      if (!ping && !seen) this.rate.set(ws, { from: now, n: 0, chats: [], seen: now });
      else if (now - Math.max(ping, seen) > STALE_MS) this.drop(ws, 1001, 'timeout');
    }
    if (this.conns.size) await this.ctx.storage.setAlarm(now + 60_000);
  }

  // ================= bantuan =================
  private place(c: Conn, m: { x: number; y: number; z: number; r: number }): void {
    c.x = num(m.x, B.x0, B.x1, c.x);
    c.y = num(m.y, ...Y_RANGE, c.y);
    c.z = num(m.z, B.z0, B.z1, c.z);
    c.r = num(m.r, -1000, 1000, c.r);
  }

  // ---------- menumpang ----------
  private riders(owner: string): Conn[] { return [...this.conns.values()].filter((o) => o.on === owner); }
  private unseat(ws: WebSocket, c: Conn): void {
    c.on = null;
    c.seat = 0;
    ws.serializeAttachment(c);
    this.broadcast({ t: 'seat', id: c.id, on: null, seat: 0 });
  }
  private emptyRide(owner: string): void { for (const [ws, o] of this.conns) if (o.on === owner) this.unseat(ws, o); }

  private outfit(o: Outfit | undefined): Outfit {
    const ok = (v: unknown) => (typeof v === 'string' && ITEM_RE.test(v) ? v : '');
    return { jacket: ok(o?.jacket), hat: ok(o?.hat), bag: ok(o?.bag), shoes: ok(o?.shoes), ride: ok(o?.ride) };
  }

  private pub(c: Conn): PublicPlayer {
    return { id: c.id, name: c.name, x: c.x, y: c.y, z: c.z, r: c.r, a: c.a, outfit: c.outfit, mission: c.mission, step: c.step, on: c.on ?? null, seat: c.seat ?? 0 };
  }

  private flushMoves(): void {
    this.tick = null;
    const rows: MoveRow[] = [];
    for (const ws of this.moved) { const c = this.conns.get(ws); if (c) rows.push([c.id, c.x, c.y, c.z, c.r, c.a]); }
    this.moved.clear();
    if (rows.length) this.broadcast({ t: 'moves', rows });
  }

  private send(ws: WebSocket, m: ServerMessage): void { try { ws.send(JSON.stringify(m)); } catch { /* sudah putus */ } }

  private broadcast(m: ServerMessage, except?: WebSocket): void {
    const text = JSON.stringify(m);
    for (const [ws, c] of this.conns) if (c.ready && ws !== except) { try { ws.send(text); } catch { /* sudah putus */ } }
  }

  private drop(ws: WebSocket, code: number, why: string, record = true): void {
    this.leave(ws, record);
    try { ws.close(code, why); } catch { /* sudah putus */ }
  }

  /** `record` false = pemain sudah dihapus dari D1, jadi tidak ada yang perlu dicatat */
  private leave(ws: WebSocket, record = true): void {
    const c = this.conns.get(ws);
    this.conns.delete(ws);
    this.moved.delete(ws);
    this.rate.delete(ws);
    if (!c?.ready) return;
    this.broadcast({ t: 'leave', id: c.id });
    this.emptyRide(c.id);
    if (!record) return;
    this.log(c, 'keluar');
    this.saveWhere(c);
  }

  // ================= catatan ke D1 =================
  private run(stmt: D1PreparedStatement): void {
    this.ctx.waitUntil(stmt.run().catch((e) => console.error('D1', e)));
  }

  private log(c: Pick<Conn, 'id' | 'x' | 'y' | 'z'>, type: string, detail: string | null = null, original: string | null = null): void {
    this.run(this.env.DB.prepare(
      'INSERT INTO activity_log (player_id, at, type, detail, original, zone, x, z) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(c.id, Date.now(), type, detail, original, zoneAt(c.x, c.z, c.y), c.x, c.z));
  }

  private saveWhere(c: Conn): void {
    this.run(this.env.DB.prepare(
      `INSERT INTO player_status (player_id, zone, x, z, seen_at) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(player_id) DO UPDATE SET zone = ?2, x = ?3, z = ?4, seen_at = ?5`,
    ).bind(c.id, zoneAt(c.x, c.z, c.y), c.x, c.z, Date.now()));
  }

  private saveMission(c: Conn, ev: MissionEvent): void {
    this.run(this.env.DB.prepare(
      `INSERT INTO player_status (player_id, zone, x, z, seen_at, mission_id, mission_step, mission_state, mission_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?5)
       ON CONFLICT(player_id) DO UPDATE SET zone = ?2, x = ?3, z = ?4, seen_at = ?5,
         mission_id = ?6, mission_step = ?7, mission_state = ?8, mission_at = ?5`,
    ).bind(c.id, zoneAt(c.x, c.z, c.y), c.x, c.z, Date.now(), c.mission, c.step, ev));
  }
}
