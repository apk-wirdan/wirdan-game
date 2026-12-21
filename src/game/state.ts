import { DEFAULT_EQUIP, type ItemSlot } from './data/items';

export interface MissionProgress { step: number; done: boolean; mistakes: number; got: number }

export interface SaveState {
  v: 1;
  updatedAt: number;
  xp: number;
  coins: number;
  owned: string[];
  equipped: Record<ItemSlot, string>;
  missions: Record<string, MissionProgress>;
  tracked: string | null;
  bag: string[];
  words: string[];
  phrases: string[];
  stats: { deliveries: number; correct: number; wrong: number; hints: number };
  pos: [number, number, number] | null;
  settings: { music: boolean; voice: boolean; hints: boolean; quality: 'high' | 'low'; style: 'comic' | 'classic'; keys: 'asde' | 'wasd' };
  started: boolean;
}

export function newSave(): SaveState {
  return {
    v: 1, updatedAt: 0, xp: 0, coins: 20,
    owned: Object.values(DEFAULT_EQUIP), equipped: { ...DEFAULT_EQUIP },
    missions: {}, tracked: 'm1', bag: [], words: [], phrases: [],
    stats: { deliveries: 0, correct: 0, wrong: 0, hints: 0 },
    pos: null,
    settings: { music: true, voice: true, hints: true, quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'high', style: 'comic', keys: 'asde' },
    started: false,
  };
}

function migrate(raw: unknown): SaveState | null {
  if (!raw || typeof raw !== 'object' || (raw as SaveState).v !== 1) return null;
  const base = newSave();
  const s = raw as Partial<SaveState>;
  const out = { ...base, ...s, settings: { ...base.settings, ...s.settings }, stats: { ...base.stats, ...s.stats }, equipped: { ...base.equipped, ...s.equipped } } as SaveState;
  // desain karakter baru: pakaian bawaan lama diganti hoodie oranye, ransel hitam, high-top kuning
  const OLD: Record<string, string> = { jacket: 'jacket_mustard', bag: 'bag_brown', shoes: 'shoes_white' };
  for (const [slot, id] of Object.entries(OLD)) {
    const k = slot as keyof SaveState['equipped'];
    if (out.equipped[k] === id) out.equipped[k] = DEFAULT_EQUIP[k];
  }
  out.owned = [...new Set([...(out.owned ?? []), ...Object.values(DEFAULT_EQUIP)])];
  return out;
}

/** Level dari XP: L2=100, L3=250, L4=450, L5=700 ... */
export function levelInfo(xp: number): { level: number; cur: number; next: number } {
  let level = 1;
  const need = (l: number) => 100 * (l - 1) + 25 * (l - 1) * (l - 2);
  while (xp >= need(level + 1)) level++;
  return { level, cur: xp - need(level), next: need(level + 1) - need(level) };
}

const KEY = 'wirdan-game-save-v1';

interface DbDoc { get(): Promise<{ exists: boolean; data(): unknown }>; set(v: unknown): Promise<void> }
interface DbNs { doc(path: string): DbDoc }
interface UserNs { id(): Promise<string> }

/**
 * Penyimpanan berlapis:
 * 1) localStorage (selalu dicoba),
 * 2) database platform per-pemain (jika halaman berjalan sebagai artifact),
 * 3) API Cloudflare Workers + D1 — otomatis bila game dilayani oleh Worker
 *    yang sama (/api/health menjawab dbConnected), atau dari VITE_API_URL.
 */
export class SaveManager {
  state: SaveState = newSave();
  private dbDoc: DbDoc | null = null;
  /** alamat dasar API Cloudflare: null = tidak ada, '' = domain yang sama */
  private api: string | null = null;
  private dirty = false;
  private writing = false;
  private timer = 0;
  onRemoteLoaded: ((s: SaveState) => void) | null = null;

  loadLocal(): SaveState | null {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? migrate(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  /** dipanggil sekali; menghubungkan penyimpanan awan bila tersedia */
  async connectRemote(): Promise<void> {
    const envApi = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '');
    try {
      const base = envApi ?? '';
      const h = await fetch(`${base}/api/health`, { cache: 'no-store' });
      const j = h.ok && (h.headers.get('content-type') ?? '').includes('json') ? await h.json() : null;
      if (j?.ok && j.dbConnected) this.api = base;
    } catch { /* bukan di Worker */ }
    const api = this.api;
    if (api !== null) {
      try {
        const id = this.playerId();
        const r = await fetch(`${api}/api/progress/${id}`);
        if (r.ok) {
          const s = migrate(await r.json());
          if (s) this.onRemoteLoaded?.(s);
        }
      } catch { /* offline */ }
      return;
    }
    try {
      const use = window.claude?.use;
      if (!use) return;
      const [db, user] = (await Promise.all([use('db'), use('user')])) as [DbNs | null, UserNs | null];
      if (!db || !user) return;
      const uid = await user.id();
      this.dbDoc = db.doc(`data/users/${uid}/save`);
      const snap = await this.dbDoc.get();
      if (snap.exists) {
        const s = migrate(JSON.parse(JSON.stringify(snap.data())));
        if (s) this.onRemoteLoaded?.(s);
      }
    } catch {
      this.dbDoc = null;
    }
  }

  playerId(): string {
    try {
      let id = localStorage.getItem('wirdan-player-id');
      if (!id) { id = crypto.randomUUID(); localStorage.setItem('wirdan-player-id', id); }
      return id;
    } catch {
      return 'guest';
    }
  }

  use(s: SaveState): void { this.state = s; }

  save(): void {
    this.state.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* penyimpanan penuh/diblokir */ }
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), 2500);
  }

  private async flush(): Promise<void> {
    if (!this.dirty || this.writing) return;
    this.dirty = false;
    this.writing = true;
    const snapshot = JSON.parse(JSON.stringify(this.state));
    try {
      const api = this.api;
      if (api !== null) {
        await fetch(`${api}/api/progress/${this.playerId()}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(snapshot) });
      } else if (this.dbDoc) {
        await this.dbDoc.set(snapshot);
      }
    } catch { /* coba lagi pada simpan berikutnya */ }
    this.writing = false;
    if (this.dirty) void this.flush();
  }

  reset(): void {
    this.state = newSave();
    this.save();
  }
}

export const saves = new SaveManager();
