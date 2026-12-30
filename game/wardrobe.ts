import type { Look } from '../engine/character';

/**
 * Ganti baju otomatis: setiap hari warga memakai kombinasi lain, sama untuk semua pemain.
 *
 * Banyak misi memakai pakaian sebagai petunjuk ("a man wearing a BLUE CAP"). Karena itu
 * topi, hijab, celemek, kacamata, rambut, dan tas TIDAK pernah diubah, dan warna atasan
 * hanya berganti untuk warga di FREE_TOP, yang bajunya tidak disebut di misi mana pun.
 */
/** dipakai sebagai petunjuk atau seragam: tidak berganti sama sekali */
const UNIFORM = new Set(['sari', 'budi', 'joko', 'tono', 'gatot', 'yusuf', 'gita', 'raka', 'citra', 'wulan', 'nadine', 'sekar', 'popo', 'clara', 'jaga', 'galih', 'wiryo', 'maya', 'ratih', 'laras', 'putri', 'rangga', 'lim', 'hendra']);
/** atasan bebas berganti warna */
export const FREE_TOP = new Set(['darto', 'tom', 'kevin', 'ujang', 'dimas', 'siti', 'endah', 'hasan', 'nisa', 'putu', 'lastri', 'dika', 'anton', 'intan', 'imah', 'nia', 'komang', 'melati', 'jaka', 'kirana', 'made', 'bagas', 'wati', 'yani', 'dodi', 'lala', 'dara', 'bagus', 'pakrt', 'bayu', 'yoga']);

/** tanpa kuning, merah, ungu, dan oranye terang: warna itu petunjuk misi */
const TOPS = ['#2a9d8f', '#577590', '#a3b18a', '#d8c3a5', '#f1faee', '#6b8f71', '#8ecae6', '#c98b72', '#e8b4a0', '#4d6d8c', '#b8c0a8', '#7a8fa6'];
const BOTTOMS = ['#3d405b', '#264653', '#5e503f', '#5c677d', '#3a5a40', '#40688a', '#6b5b45', '#2b2f3a', '#7a6a58'];
const SHOES = ['#2b2a33', '#f1ece0', '#8b5e34', '#4d6d8c', '#a44a3f', '#5e503f'];
const TRIMS = ['#f1ece0', '#2b2f3a', '#e8d9b5', '#cfe3dd'];
const MOTIF = ['#f6f3ea', '#2b2f3a', '#e8d9b5', '#264653'];

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return (h ^ (h >>> 13)) >>> 0; };

/** nomor hari menurut WIB */
export const today = (now = Date.now()) => Math.floor((now + 7 * 3600e3) / 86400e3);

/** tampilan warga `id` pada hari `day` */
export function dailyLook(id: string, look: Look, day = today()): Look {
  // tinggi badan sedikit berbeda, tetap untuk orang yang sama
  const base = look.scale ?? 1, scale = base * (0.98 + (hash(id) % 1000) / 25000);
  const out: Look = { ...look, scale: base >= 0.86 ? Math.max(0.86, scale) : Math.min(0.859, scale) };
  if (UNIFORM.has(id)) return out;
  // pilihan hari ini = titik awal pribadi + hari, jadi besok pasti berbeda dari hari ini
  const pick = <T>(list: T[], salt: string): T => list[(hash(id + salt) + day) % list.length];
  if (!look.skirt) out.bottom = pick(BOTTOMS, 'bawah');
  out.shoes = pick(SHOES, 'sepatu');
  if (!FREE_TOP.has(id)) return out;
  out.top = pick(TOPS, 'atas');
  if (look.trim) out.trim = pick(TRIMS, 'pinggir');
  const m = (hash(id + 'motif') + day) % 5, plain = !look.apron && !look.tie;
  if (plain && look.topStyle === 'tshirt' && m < 2) out.pattern = { type: m ? 'dots' : 'stripes', color: pick(MOTIF, 'warna') };
  else if (plain && look.topStyle === 'shirt' && m < 2) out.pattern = { type: 'batik', color: pick(MOTIF, 'warna') };
  else delete out.pattern;
  if (out.pattern?.color === '#f6f3ea' && out.top === '#f1faee') out.pattern.color = '#264653';
  return out;
}
