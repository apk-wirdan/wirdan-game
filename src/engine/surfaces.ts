/**
 * Jenis permukaan untuk gaya Sinematik. Urutannya = urutan petak pada
 * `src/assets/tekstur/permukaan.jpg` (dibuat `dev/tekstur/buat_tekstur.py`).
 */
export const SURFACES = ['plain', 'asphalt', 'paving', 'grass', 'dirt', 'brick', 'plaster', 'wood', 'tile', 'stone', 'metal', 'bark', 'fabric', 'concrete', 'paint', 'glass'] as const;
export type Surface = (typeof SURFACES)[number];

interface Look {
  /** ukuran satu petak tekstur di dunia (m) */
  size: number;
  /** kekasaran 0 = cermin … 1 = kusam */
  rough: number;
  /** kekuatan normal map */
  bump: number;
  /** kedalaman parallax (m); 0 = tanpa parallax */
  depth: number;
  /** pengali warna palet, supaya warna kartun menjadi warna bahan */
  tint: [number, number, number];
  /** pantulan pada arah tegak lurus */
  f0: number;
}
export const LOOKS: Record<Surface, Look> = {
  plain: { size: 2, rough: 0.7, bump: 0.5, depth: 0, tint: [0.92, 0.92, 0.92], f0: 0.035 },
  asphalt: { size: 3.2, rough: 0.82, bump: 0.8, depth: 0, tint: [0.66, 0.64, 0.6], f0: 0.04 },
  paving: { size: 2.4, rough: 0.74, bump: 0.8, depth: 0.03, tint: [0.72, 0.69, 0.66], f0: 0.04 },
  grass: { size: 2.6, rough: 1, bump: 0.7, depth: 0.04, tint: [0.72, 0.52, 0.42], f0: 0.02 },
  dirt: { size: 2.6, rough: 0.95, bump: 0.9, depth: 0.03, tint: [0.78, 0.73, 0.68], f0: 0.02 },
  brick: { size: 1.3, rough: 0.86, bump: 0.9, depth: 0.028, tint: [0.72, 0.68, 0.64], f0: 0.03 },
  plaster: { size: 3, rough: 0.9, bump: 0.8, depth: 0, tint: [0.84, 0.82, 0.79], f0: 0.03 },
  wood: { size: 1.4, rough: 0.7, bump: 0.8, depth: 0.018, tint: [0.84, 0.78, 0.72], f0: 0.04 },
  tile: { size: 1.5, rough: 0.66, bump: 1, depth: 0.05, tint: [0.8, 0.74, 0.7], f0: 0.045 },
  stone: { size: 2.2, rough: 0.86, bump: 0.9, depth: 0.05, tint: [0.8, 0.79, 0.77], f0: 0.035 },
  metal: { size: 1.8, rough: 0.42, bump: 0.8, depth: 0, tint: [0.88, 0.88, 0.88], f0: 0.16 },
  bark: { size: 1.1, rough: 0.95, bump: 1, depth: 0.03, tint: [0.85, 0.85, 0.85], f0: 0.02 },
  fabric: { size: 0.24, rough: 0.92, bump: 0.35, depth: 0, tint: [0.92, 0.92, 0.92], f0: 0.03 },
  concrete: { size: 3.4, rough: 0.85, bump: 0.8, depth: 0, tint: [0.8, 0.79, 0.77], f0: 0.035 },
  paint: { size: 1.2, rough: 0.24, bump: 0.35, depth: 0, tint: [0.82, 0.82, 0.82], f0: 0.06 },
  glass: { size: 4, rough: 0.06, bump: 0.25, depth: 0, tint: [0.4, 0.45, 0.5], f0: 0.09 },
};

const LIST: Partial<Record<Surface, string>> = {
  asphalt: '5b6270 4b5160 5a6170',
  paving: 'd8d0bf e4dccb ece2cc cdc3ad cdbf9f',
  grass: '8cc27e 7bb46f a6d18a 93cb7f b7c99a 8fb556 5ea867 4b985a 7cbd68 52b788 6f9e7c 5d8c6e',
  dirt: 'd6b47c e9d49b c9b98a efdcb8 e4d3a6 e3c58d 8a5a3c d9c08a d9caa2',
  wood: 'a8774e 77513a a4693a 6b4a33 8c6a52 5b4636 8a5a44 b5835a',
  stone: 'a8a293 8c8678 b9b3a4 c2b8a3 8f897d a99c88 8f8c88 b8aa92',
  metal: '9aa3ab 8d97a0 7f8a94 2b2a33 5c5a55 8d8a84 33343a 8d99ae 8a93a3 5b7c99 2f6e8f e76f2a c95a1c 2f7fb8 1f5f8b b08d57',
  concrete: 'c9c3b5 d9d4c7 cfc6ae b7b1a5 c4beb2',
  glass: 'bfe0ec 7d9fbd cfe8ef',
};
const BY_COLOR = new Map<string, Surface>();
for (const [k, v] of Object.entries(LIST)) for (const c of v.split(' ')) BY_COLOR.set(c, k as Surface);
/** tebakan jenis permukaan dari warna palet (hex tanpa #) */
export const surfaceOf = (hex: string): Surface => BY_COLOR.get(hex) ?? 'plain';

const LEAF = new Set(['5ea867', '4b985a', '7cbd68', '52b788']);
export const isLeaf = (color: string) => LEAF.has(color.slice(1).toLowerCase());
/** dinding bangunan: warna bata tetap bata, sisanya plester atau beton */
export function wallOf(color: string, tower = false): Surface {
  if (tower) return 'concrete';
  const n = parseInt(color.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return r > 150 && r - b > 55 && g < 170 ? 'brick' : (r * 7 + g * 3 + b) % 4 === 0 ? 'brick' : 'plaster';
}
