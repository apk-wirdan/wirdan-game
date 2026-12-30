import { VEHICLE_BY_ID } from './data/vehicles';
import { DEFAULT_EQUIP, FREE_ITEMS, type ItemSlot } from './data/items';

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
  settings: { music: boolean; voice: boolean; hints: boolean; quality: 'high' | 'low'; style: 'cine' | 'comic' | 'classic'; /** depth of field */ dof: boolean; keys: 'asde' | 'wasd' };
  started: boolean;
  /** motor & mobil yang sudah dibeli, dan yang sedang dipilih */
  vehicles: string[];
  vehicle: string | null;
  /** versi peta tempat `pos` disimpan (2 = stasiun pindah, ada kebun binatang & taman bunga) */
  map?: number; /** versi tampilan; kosong = simpanan sebelum gaya Sinematik */ look?: number;
  /** misi pembuka yang dibagikan server (terbuka tanpa menunggu m1) */
  start?: string;
  /** bagian trowongan yang sudah dijelajahi (hex, satu bit per sel) */
  cave?: string;
  /** denah trowongan tempat `cave` dicatat (4 = tiga aula besar) */
  caveMap?: number;
  /** gerbang tempat pemain terakhir memasuki trowongan */
  caveFrom?: 'west' | 'east';
}

export function newSave(): SaveState {
  return {
    v: 1, updatedAt: 0, xp: 0, coins: 20,
    owned: [...FREE_ITEMS], equipped: { ...DEFAULT_EQUIP },
    missions: {}, tracked: 'm1', bag: [], words: [], phrases: [],
    stats: { deliveries: 0, correct: 0, wrong: 0, hints: 0 },
    pos: null,
    settings: { music: true, voice: true, hints: true, quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'high', style: 'cine', dof: true, keys: 'asde' },
    started: false, map: 2, look: 1, caveMap: 4, vehicles: [], vehicle: null,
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
  // peta berubah: posisi lama di bekas stasiun bisa jatuh di dalam kandang atau danau → mulai di alun-alun
  if (s.map !== 2 && out.pos) {
    const [x, , z] = out.pos;
    if ((x < -100 && z > -43) || (x < -61 && z > -32 && z < -5) || (x > 138 && z > -69 && z < -56)) out.pos = null;
  }
  out.map = 2;
  // gaya Sinematik menjadi bawaan: sekali saja, pilihan pemain sesudahnya tidak diubah
  if (!s.look) out.settings.style = s.settings?.style === 'classic' ? 'classic' : 'cine';
  out.look = 1;
  // denah trowongan berubah: catatan jelajah yang lama tidak cocok lagi
  if (s.caveMap !== 4) {
    delete out.cave;
    if (out.pos && out.pos[1] < -20) { out.pos = null; delete out.caveFrom; } // tersimpan di lorong yang sudah tidak ada
  }
  out.caveMap = 4;
  out.vehicles = Array.isArray(out.vehicles) ? out.vehicles.filter((id) => VEHICLE_BY_ID[id]) : [];
  if (!out.vehicle || !out.vehicles.includes(out.vehicle)) out.vehicle = out.vehicles[0] ?? null;
  out.owned = [...new Set([...(out.owned ?? []), ...FREE_ITEMS])];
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
const LEGACY_ID = 'wirdan-player-id';
/** jarak minimum antar pengiriman ke server, agar kuota tulis D1 cukup untuk banyak pemain */
const REMOTE_EVERY = 20_000;

interface DbDoc { get(): Promise<{ exists: boolean; data(): unknown }>; set(v: unknown): Promise<void> }
interface DbNs { doc(path: string): DbDoc }
interface UserNs { id(): Promise<string> }

/**
 * Penyimpanan berlapis:
 * 1) localStorage, terpisah per akun (aman untuk komputer yang dipakai bergantian),
 * 2) akun di server (Worker + D1) bila pemain login,
 * 3) mode sendiri: database platform per-pemain (jika halaman berjalan sebagai artifact).
 */
export class SaveManager {
  state: SaveState = newSave();
  private dbDoc: DbDoc | null = null;
  private account: string | null = null;
  private dirty = false;
  private writing = false;
  private stopped = false;
  private timer = 0;
  private lastFlush = 0;
  /** sesi login habis: progres tidak lagi tersimpan ke server */
  onSignedOut: () => void = () => {};

  private get key(): string { return this.account ? `${KEY}:${this.account}` : KEY; }

  private loadLocal(): SaveState | null {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? migrate(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  /** ID acak pemain lama (sebelum ada akun), dikirim saat mendaftar agar progresnya ikut pindah */
  legacyId(): string | null { try { return localStorage.getItem(LEGACY_ID); } catch { return null; } }

  /** save tanpa akun menjadi milik akun yang baru didaftarkan di browser ini */
  adoptLegacy(account: string): void {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) localStorage.setItem(`${KEY}:${account}`, raw);
      localStorage.removeItem(KEY);
      localStorage.removeItem(LEGACY_ID);
    } catch { /* penyimpanan diblokir */ }
  }

  /** muat progres terbaru; `account` = id pemain yang login, null = main sendiri tanpa server */
  async connect(account: string | null, hot: SaveState | null = null): Promise<void> {
    this.account = account;
    let best = hot ?? this.loadLocal();
    const take = (s: SaveState | null) => { if (s && s.updatedAt > (best?.updatedAt ?? 0)) best = s; };
    if (account) {
      const r = await fetch('/api/progress', { cache: 'no-store' });
      if (!r.ok) throw new Error(`progress ${r.status}`);
      take(migrate(await r.json()));
    } else {
      try {
        const use = window.claude?.use;
        const [db, user] = use ? (await Promise.all([use('db'), use('user')])) as [DbNs | null, UserNs | null] : [null, null];
        if (db && user) {
          this.dbDoc = db.doc(`data/users/${await user.id()}/save`);
          const snap = await this.dbDoc.get();
          if (snap.exists) take(migrate(JSON.parse(JSON.stringify(snap.data()))));
        }
      } catch {
        this.dbDoc = null;
      }
    }
    this.state = best ?? newSave();
  }

  use(s: SaveState): void { this.state = s; }

  save(): void {
    if (this.stopped) return;
    this.state.updatedAt = Date.now();
    try { localStorage.setItem(this.key, JSON.stringify(this.state)); } catch { /* penyimpanan penuh/diblokir */ }
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), Math.max(2500, this.lastFlush + REMOTE_EVERY - Date.now()));
  }

  /** akun dihapus: buang juga salinan progres di perangkat ini */
  forget(): void { this.stop(); try { localStorage.removeItem(this.key); } catch { /* penyimpanan diblokir */ } }
  /** akun dibuka di tempat lain: berhenti menyimpan agar tidak menimpa progres di sana */
  stop(): void { this.stopped = true; clearTimeout(this.timer); }

  /** kirim ke server sekarang; `leaving` = halaman sedang ditutup */
  async flush(leaving = false): Promise<void> {
    if (!this.dirty || this.stopped || (this.writing && !leaving)) return;
    this.dirty = false;
    this.writing = true;
    this.lastFlush = Date.now();
    const body = JSON.stringify(this.state);
    try {
      if (this.account) {
        const r = await fetch('/api/progress', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: leaving });
        if (r.status === 401) { this.stop(); this.onSignedOut(); }
        else if (!r.ok) this.dirty = true;
      } else if (this.dbDoc) {
        await this.dbDoc.set(JSON.parse(body));
      }
    } catch { this.dirty = true; /* coba lagi pada simpan berikutnya */ }
    this.writing = false;
  }

  async reset(): Promise<void> {
    this.state = newSave();
    this.save();
    await this.flush(true);
  }
}

export const saves = new SaveManager();
