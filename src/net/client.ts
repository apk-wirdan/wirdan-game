import { CLOSE_BLOCKED, CLOSE_DELETED, CLOSE_FULL, CLOSE_REPLACED, type ClientMessage, type MissionEvent, type Outfit, type ReportReason, type ServerMessage } from './protocol';

export type NetStatus = 'online' | 'offline' | 'full' | 'replaced' | 'blocked' | 'deleted';

/** keadaan pemain sendiri, dibaca tiap kali tersambung (ulang) dan tiap kali posisi dikirim */
export interface LocalState { x: number; y: number; z: number; r: number; a: string; outfit: Outfit; mission: string | null; step: number }

const SEND_MS = 200;
const PING_MS = 25_000;

/** Sambungan ke dunia bersama: mengirim posisi 5×/detik (hanya bila berubah) dan menyambung ulang otomatis. */
export class NetClient {
  id = '';
  status: NetStatus = 'offline';
  onMessage: (m: ServerMessage) => void = () => {};
  onStatus: (s: NetStatus) => void = () => {};
  private ws: WebSocket | null = null;
  private retry = 0;
  private lastSent = '';
  private lastAt = 0;
  private lastPong = 0;
  private claims: ((id: string | null) => void)[] = [];

  constructor(private local: () => LocalState) {
    setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) return;
      if (Date.now() - this.lastPong > PING_MS * 5) { this.ws.close(); return; }
      this.ws.send('ping');
    }, PING_MS);
  }

  /** selesai saat sambungan pertama berhasil, atau setelah 5 detik (permainan tetap jalan, dicoba lagi di latar) */
  connect(): Promise<void> {
    return new Promise((done) => {
      setTimeout(done, 5000);
      const open = () => {
        const ws = this.ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/ws`);
        ws.onopen = () => {
          this.lastPong = Date.now();
          const { a: _a, ...s } = this.local();
          this.send({ t: 'hello', ...s });
        };
        ws.onmessage = (e) => {
          this.lastPong = Date.now();
          if (e.data === 'pong') return;
          const m = JSON.parse(e.data as string) as ServerMessage;
          if (m.t === 'assign') { this.claims.shift()?.(m.mission); return; }
          if (m.t === 'welcome') { this.id = m.id; this.retry = 0; this.lastSent = ''; this.set('online'); }
          this.onMessage(m);
          if (m.t === 'welcome') done();
        };
        ws.onclose = (e) => {
          this.claims.splice(0).forEach((f) => f(null));
          done();
          // dikeluarkan server: jangan menyambung ulang
          if (e.code === CLOSE_REPLACED) { this.set('replaced'); return; }
          if (e.code === CLOSE_BLOCKED) { this.set('blocked'); return; }
          if (e.code === CLOSE_DELETED) { this.set('deleted'); return; }
          this.set(e.code === CLOSE_FULL ? 'full' : 'offline');
          setTimeout(open, Math.min(30_000, 1000 * 2 ** this.retry++) + Math.random() * 1000);
        };
      };
      open();
    });
  }

  private set(s: NetStatus): void { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  private send(m: ClientMessage): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  /** dipanggil tiap frame */
  update(): void {
    const now = performance.now();
    if (this.status !== 'online' || now - this.lastAt < SEND_MS) return;
    const s = this.local();
    const move = { t: 'move' as const, x: r2(s.x), y: r2(s.y), z: r2(s.z), r: r2(s.r), a: s.a };
    const key = JSON.stringify(move);
    if (key === this.lastSent) return;
    this.lastSent = key;
    this.lastAt = now;
    this.send(move);
  }

  outfit(outfit: Outfit): void { this.send({ t: 'outfit', outfit }); }
  mission(id: string, step: number, ev: MissionEvent): void { this.send({ t: 'mission', id, step, ev }); }
  invite(): boolean { return this.status === 'online' && this.send({ t: 'invite' }); }
  board(id: string): boolean { return this.status === 'online' && this.send({ t: 'board', id }); }
  alight(): void { this.send({ t: 'alight' }); }
  chat(text: string): boolean { return this.status === 'online' && this.send({ t: 'chat', text }); }

  report(id: string, reason: ReportReason): boolean { return this.status === 'online' && this.send({ t: 'report', id, reason }); }

  claim(ids: string[]): Promise<string | null> {
    return new Promise((res) => {
      if (this.status !== 'online' || !this.send({ t: 'claim', ids })) { res(null); return; }
      this.claims.push(res);
      setTimeout(() => res(null), 3000);
    });
  }
}

const r2 = (n: number) => Math.round(n * 100) / 100;
