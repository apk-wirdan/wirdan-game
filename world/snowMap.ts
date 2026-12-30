/**
 * DENAH PEGUNUNGAN SALJU (x -461…-151, z -160…136), di sebelah barat Sekolah, Kebun Binatang,
 * dan Taman Bunga. Tanpa Three.js supaya bisa dipakai misi, peta, dan pengujian.
 * Bangunannya ada di `snow.ts`, binatang buasnya di `game/predators.ts`, papan skinya di `game/ski.ts`.
 */
export type P2 = [number, number];

export const SNOW = { x0: -461, x1: -151, z0: -160, z1: 136, step: 2 };
/** permukaan air sungai & danau */
export const SNOW_WATER = -1.1;
const BED = -3.6;

const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const LAKE2 = { x: -292, z: 72, rx: 64, rz: 36 };
export const ISLAND = { x: -292, z: 72, r: 14 };
export const RIVER2: P2[] = [[-380, -4], [-362, -10], [-340, -4], [-316, 2], [-292, -2], [-268, 4], [-252, 11], [-244, 24], [-248, 40], [-258, 56]];
export const RIVER_HALF = 6;

/** jembatan melengkung: tengah, arah (0 = memanjang ke z, π/2 = ke x), panjang, tinggi lengkung, lebar */
export const BRIDGES = [
  { x: -244, z: 22, ry: Math.PI / 2, len: 30, rise: 3.4, w: 4.2, name: 'Arched Bridge' },
  { x: -316, z: 2, ry: 0, len: 30, rise: 3.4, w: 3.4, name: 'Forest Bridge' },
] as const;
/** tinggi lantai jembatan di (x, z), atau null bila tidak di atas jembatan */
export function bridgeY(x: number, z: number): number | null {
  for (const b of BRIDGES) {
    const s = Math.sin(b.ry), c = Math.cos(b.ry), dx = x - b.x, dz = z - b.z, along = dx * s + dz * c, side = dx * c - dz * s;
    if (Math.abs(along) < b.len / 2 && Math.abs(side) < b.w / 2) return bridgeArc(b, along);
  }
  return null;
}
export const bridgeArc = (b: { len: number; rise: number }, along: number) => 0.3 + b.rise * (1 - (2 * along / b.len) ** 2);

/** lintasan ski: [x, z, tinggi]; dari puncak meliuk turun sampai ke desa (± 420 m) */
export const SKI: [number, number, number][] = [
  [-392, -104, 62], [-412, -84, 58], [-408, -60, 53], [-386, -52, 48.5], [-368, -66, 44], [-364, -90, 39.5], [-352, -114, 35], [-328, -124, 31],
  [-308, -110, 27], [-304, -86, 23.2], [-286, -72, 20], [-266, -80, 17], [-262, -102, 14], [-244, -120, 11], [-220, -118, 8], [-206, -98, 5], [-202, -74, 2.4], [-196, -52, 0.5],
];
export const SKI_HALF = 6.5;

const catmull = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** titik rapat di sepanjang lintasan: x, z, y, jarak dari awal */
export const SKI_LINE: { x: number; z: number; y: number; s: number }[] = (() => {
  const out: { x: number; z: number; y: number; s: number }[] = [], at = (i: number) => SKI[Math.max(0, Math.min(SKI.length - 1, i))];
  for (let i = 0; i < SKI.length - 1; i++) for (let k = 0; k < 12; k++) {
    const t = k / 12, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push({ x: catmull(a[0], b[0], c[0], d[0], t), z: catmull(a[1], b[1], c[1], d[1], t), y: catmull(a[2], b[2], c[2], d[2], t), s: 0 });
  }
  const e = SKI[SKI.length - 1];
  out.push({ x: e[0], z: e[1], y: e[2], s: 0 });
  for (let i = 1; i < out.length; i++) out[i].s = out[i - 1].s + Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z);
  return out;
})();
export const SKI_LEN = SKI_LINE[SKI_LINE.length - 1].s;
/** titik & arah di jarak `s` pada lintasan ski */
export function skiAt(s: number): { x: number; z: number; y: number; dx: number; dz: number } {
  const L = SKI_LINE;
  s = Math.max(0, Math.min(SKI_LEN - 1e-4, s));
  let lo = 0, hi = L.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m].s <= s) lo = m; else hi = m; }
  const a = L[lo], b = L[hi], t = (s - a.s) / (b.s - a.s || 1), dir = (i: number): P2 => { const p = L[Math.max(0, i - 1)], q = L[Math.min(L.length - 1, i + 1)], d = Math.hypot(q.x - p.x, q.z - p.z) || 1; return [(q.x - p.x) / d, (q.z - p.z) / d]; };
  const [ax, az] = dir(lo), [bx, bz] = dir(hi), dx = lerp(ax, bx, t), dz = lerp(az, bz, t), d = Math.hypot(dx, dz) || 1;
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t), dx: dx / d, dz: dz / d };
}
/** gawang slalom: jarak di lintasan, geser ke samping */
export const SKI_GATES = Array.from({ length: 16 }, (_, i) => ({ s: 26 + i * ((SKI_LEN - 60) / 15), side: [0, -2.6, 2.6, -1.5, 2.8, -2.8, 1.2, -2.2][i % 8] }));
/** gundukan lompatan */
export const SKI_JUMPS = [0.3, 0.52, 0.76].map((k) => k * SKI_LEN);

const segDist = (x: number, z: number, a: ArrayLike<number>, b: ArrayLike<number>): number => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
const lineDist = (x: number, z: number, line: ArrayLike<number>[]) => { let b = Infinity; for (let i = 1; i < line.length; i++) b = Math.min(b, segDist(x, z, line[i - 1], line[i])); return b; };
/** titik lintasan ski terdekat */
export function skiNear(x: number, z: number): { d: number; y: number; s: number } {
  let d = Infinity, y = 0, s = 0;
  for (let i = 1; i < SKI_LINE.length; i++) {
    const a = SKI_LINE[i - 1], b = SKI_LINE[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    const q = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (q < d) { d = q; y = lerp(a.y, b.y, t); s = lerp(a.s, b.s, t); }
  }
  return { d, y, s };
}

// ---------- jalan setapak: juga dipakai panah misi supaya tidak menembus sungai & danau ----------
export const NODES: Record<string, P2> = {
  gateZoo: [-153, 1.5], gateSchool: [-153, -77], gateGarden: [-153, 58.5],
  v1: [-170, 1], plaza: [-195, 1], v2: [-224, 4], b1e: [-227, 22], b1w: [-261, 22], mid: [-288, 21], b2s: [-316, 19], b2n: [-316, -15],
  cabin: [-300, -34], wood1: [-270, -34], wood2: [-240, -30], north: [-195, -30], skiEnd: [-195, -48], ne: [-176, -70],
  w1: [-344, 24], w2: [-370, 42], w3: [-378, 74], camp: [-368, 106], s1: [-326, 120], gondola: [-262, 121], e2: [-222, 104], dock: [-217, 72], e1: [-213, 44], v3: [-198, 22],
  g1: [-172, 56],
  cave1: [-338, -30], tiger: [-400, 62],
};
export const LINKS: [string, string][] = [
  ['gateZoo', 'v1'], ['v1', 'plaza'], ['plaza', 'v2'], ['v2', 'b1e'], ['b1e', 'b1w'], ['b1w', 'mid'], ['mid', 'b2s'], ['b2s', 'b2n'], ['b2n', 'cabin'], ['cabin', 'wood1'], ['wood1', 'wood2'], ['wood2', 'north'],
  ['north', 'plaza'], ['north', 'skiEnd'], ['skiEnd', 'ne'], ['ne', 'gateSchool'], ['b2s', 'w1'], ['w1', 'w2'], ['w2', 'w3'], ['w3', 'camp'], ['camp', 's1'], ['s1', 'gondola'], ['gondola', 'e2'], ['e2', 'dock'], ['dock', 'e1'],
  ['e1', 'v3'], ['v3', 'plaza'], ['e1', 'g1'], ['g1', 'gateGarden'], ['b2n', 'cave1'], ['w3', 'tiger'], ['v3', 'b1e'],
];
const LINK_LINES = LINKS.map(([a, b]) => [NODES[a], NODES[b]] as const);
export const pathDist = (x: number, z: number) => { let d = Infinity; for (const [a, b] of LINK_LINES) d = Math.min(d, segDist(x, z, a, b)); return d; };

// ---------- wahana ----------
/** gondola: puncak → ujung selatan danau */
export const GONDOLA = { top: [-386, -118] as P2, end: [-262, 114] as P2, topY: 62.3, endY: 0.7, lane: 2.3, dwell: 12, travel: 44 };
/** perahu kayu: dermaga timur → pulau */
export const ROWBOAT = { shore: [-229.5, 72] as P2, isle: [-275.2, 72] as P2, lane: 1.75, dwell: 9, travel: 21, y: -0.95 };

/** tempat aman: binatang buas takut api unggun & keramaian */
export const SAFE: { x: number; z: number; r: number; name: string }[] = [
  { x: -190, z: 0, r: 46, name: 'Frost Village' }, { x: -196, z: -50, r: 20, name: 'Ski Finish' }, { x: -172, z: -76, r: 22, name: 'School Gate' }, { x: -172, z: 56, r: 24, name: 'Garden Gate' },
  { x: -217, z: 60, r: 26, name: 'Lake Dock' }, { x: -300, z: -40, r: 11, name: 'Forest Cabin' }, { x: ISLAND.x, z: ISLAND.z, r: 17, name: 'Lantern Island' },
  { x: -390, z: -110, r: 26, name: 'Summit' }, { x: -262, z: 118, r: 17, name: 'Gondola Station' }, { x: -368, z: 106, r: 12, name: 'West Camp' },
];
export const safeAt = (x: number, z: number, pad = 0) => SAFE.find((s) => Math.hypot(x - s.x, z - s.z) < s.r + pad) ?? null;
/** tempat bangun setelah pingsan: depan klinik */
export const CLINIC: P2 = [-206, 6.5];

export type Beast = 'bear' | 'wolf' | 'tiger';
export const LAIRS: { kind: Beast; x: number; z: number; r: number; n: number }[] = [
  { kind: 'wolf', x: -268, z: -52, r: 20, n: 3 }, { kind: 'bear', x: -338, z: -38, r: 15, n: 1 }, { kind: 'bear', x: -288, z: 16, r: 12, n: 1 },
  { kind: 'wolf', x: -350, z: 34, r: 14, n: 2 }, { kind: 'tiger', x: -402, z: 58, r: 20, n: 2 }, { kind: 'tiger', x: -386, z: 26, r: 14, n: 1 }, { kind: 'bear', x: -322, z: 124, r: 10, n: 1 },
];
export const CAVE: P2 = [-346, -40];

// ---------- tinggi tanah ----------
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, z: number) => {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
};
/** [x, z, tinggi, jari-jari kaki] */
export const PEAKS: [number, number, number, number][] = [
  [-412, -134, 96, 56], [-448, -78, 84, 58], [-352, -150, 68, 48], [-296, -150, 46, 44], [-236, -150, 28, 36], [-450, -12, 72, 54], [-454, 60, 54, 42], [-444, 122, 36, 36],
  [-384, -86, 46, 62], [-334, -92, 26, 50], [-284, -100, 14, 40], [-182, -142, 13, 32],
];
/** petak datar: [x, z, jari-jari datar, tinggi] */
const FLATS: [number, number, number, number][] = [
  [-391, -110, 12, 62], [-300, -40, 9, 0.2], [-262, 120, 11, 0.2], [-368, 106, 7, 0.4], [-227, 22, 5, 0.15], [-261, 22, 5, 0.15], [-316, 19, 5, 0.15], [-316, -15, 5, 0.15], [-219, 72, 8, 0.1], [-346, -40, 7, 0.4],
];
export const riverDist2 = (x: number, z: number) => lineDist(x, z, RIVER2) - RIVER_HALF;
/** jarak kira-kira ke tepi danau (negatif = di dalam); pulau dihitung darat */
export function lakeDist(x: number, z: number): number {
  const dx = x - LAKE2.x, dz = z - LAKE2.z, k = Math.hypot(dx / LAKE2.rx, dz / LAKE2.rz), g = Math.hypot(dx / LAKE2.rx ** 2, dz / LAKE2.rz ** 2);
  const d = k < 0.2 ? -LAKE2.rz : (k * (k - 1)) / g;
  return Math.max(d, ISLAND.r - Math.hypot(x - ISLAND.x, z - ISLAND.z));
}
const villageMask = (x: number, z: number) => smooth((x + 236) / 14) * smooth((z + 62) / 16) * smooth((86 - z) / 14);

function raw(x: number, z: number): number {
  // pegunungan: puncak-puncak digabung halus, dengan punggungan bergerigi di ketinggian
  let sum = 0;
  for (const [px, pz, h, r] of PEAKS) {
    const d = Math.hypot(x - px, z - pz) / (r * 1.15);
    if (d < 1) sum += (h * Math.pow(1 - d, 1.25) * (1 + 0.12 * Math.sin(d * 9 + px))) ** 2.6;
  }
  let h = sum ** (1 / 2.6);
  const ridge = 1 - Math.abs(2 * noise(x / 17 + 3, z / 17) - 1), fine = 1 - Math.abs(2 * noise(x / 7, z / 7 + 9) - 1);
  h += smooth((h - 8) / 26) * ((ridge - 0.5) * 15 + (fine - 0.5) * 4.5);
  h += (0.15 + 1.5 * noise(x / 19 + 40, z / 19) + 0.35 * noise(x / 6, z / 6)) * (1 - villageMask(x, z)) * (1 - smooth((x + 172) / 18));
  for (const [fx, fz, r, y] of FLATS) { const d = Math.hypot(x - fx, z - fz); if (d < r * 2.2) h = lerp(y, h, smooth((d - r) / (r * 1.2))); }
  // lintasan ski: permukaannya mengikuti lintasan, lalu menyatu ke lereng
  const k = skiNear(x, z);
  if (k.d < SKI_HALF + 17) h = lerp(k.y + 0.5 * smooth((k.d - SKI_HALF + 1.5) / 3) * (k.s > SKI_LEN - 12 ? 0 : 1), h, smooth((k.d - SKI_HALF - 1.5) / 15));
  // sungai & danau
  const w = Math.min(riverDist2(x, z), lakeDist(x, z));
  if (w < 9) h = lerp(BED, h, smooth((w + 4) / 11));
  // tepi arena turun ke laut; sisi timur menyambung rata dengan kota
  const edge = Math.min(x - SNOW.x0, z - SNOW.z0, SNOW.z1 - z) / 11;
  h = lerp(-7, h, smooth(edge));
  const out = Math.max(smooth((-100 - z) / 6), smooth((z - 67.5) / 6));
  h = lerp(h, -0.06, (1 - smooth((-153 - x) / 10)) * (1 - out));
  return lerp(h, -7, out * (1 - smooth((-153 - x) / 11)));
}

const NX = Math.round((SNOW.x1 - SNOW.x0) / SNOW.step), NZ = Math.round((SNOW.z1 - SNOW.z0) / SNOW.step);
let grid: Float32Array | null = null;
/** tinggi di titik kisi; kisi yang sama dipakai mesh, collider, dan penempatan benda */
export function snowGrid(): { h: Float32Array; nx: number; nz: number } {
  if (!grid) {
    grid = new Float32Array((NX + 1) * (NZ + 1));
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) grid[j * (NX + 1) + i] = raw(SNOW.x0 + i * SNOW.step, SNOW.z0 + j * SNOW.step);
  }
  return { h: grid, nx: NX, nz: NZ };
}
export const inSnow = (x: number, z: number) => x > SNOW.x0 && x < SNOW.x1 && z > SNOW.z0 && z < SNOW.z1;
/** tinggi permukaan salju, persis seperti segitiga pada mesh */
export function snowHeight(x: number, z: number): number {
  const { h } = snowGrid(), u = Math.max(0, Math.min(NX - 1e-6, (x - SNOW.x0) / SNOW.step)), v = Math.max(0, Math.min(NZ - 1e-6, (z - SNOW.z0) / SNOW.step));
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a: number, b: number) => h[b * (NX + 1) + a];
  return f + g <= 1 ? at(i, j) + (at(i + 1, j) - at(i, j)) * f + (at(i, j + 1) - at(i, j)) * g : at(i + 1, j + 1) + (at(i, j + 1) - at(i + 1, j + 1)) * (1 - f) + (at(i + 1, j) - at(i + 1, j + 1)) * (1 - g);
}
export const slopeAt = (x: number, z: number) => Math.hypot(snowHeight(x + 1.5, z) - snowHeight(x - 1.5, z), snowHeight(x, z + 1.5) - snowHeight(x, z - 1.5)) / 3;

// ---------- rumah warga ----------
export type SnowFace = 's' | 'n' | 'e' | 'w';
export interface House { x: number; z: number; w: number; d: number; h: number; color: string; face: SnowFace; sign?: string; signBg?: string; label: string }
export const HOUSES: House[] = [
  { x: -168, z: -12, w: 10, d: 8, h: 5.5, color: '#4d6b57', face: 's', sign: 'RANGER STATION', signBg: '#1b4332', label: 'Ranger Station' },
  { x: -182, z: -12, w: 10, d: 8, h: 5, color: '#3a6ea5', face: 's', sign: 'SKI RENTAL', signBg: '#c1121f', label: 'Ski Rental' },
  { x: -206, z: -13, w: 12, d: 9, h: 7.5, color: '#b5543c', face: 's', sign: 'SNOWFLAKE INN', signBg: '#3d2c22', label: 'Snowflake Inn' },
  { x: -168, z: 14, w: 9, d: 8, h: 5, color: '#e5989b', face: 'n', label: 'House' },
  { x: -182, z: 14, w: 10, d: 8, h: 5, color: '#8a5a44', face: 'n', sign: 'COCOA HOUSE', signBg: '#5b2a16', label: 'Cocoa House' },
  { x: -206, z: 14, w: 10, d: 8, h: 5.5, color: '#f6f3ea', face: 'n', sign: 'CLINIC', signBg: '#c1121f', label: 'Clinic' },
  { x: -168, z: -32, w: 9, d: 8, h: 5, color: '#f2b880', face: 's', label: 'House' }, { x: -182, z: -32, w: 9, d: 8, h: 6, color: '#a0c4ff', face: 's', label: 'House' },
  { x: -210, z: -32, w: 9, d: 8, h: 5, color: '#cdb4db', face: 's', label: 'House' }, { x: -168, z: 34, w: 9, d: 8, h: 5, color: '#ffd6a5', face: 'n', label: 'House' },
  { x: -183, z: 36, w: 9, d: 8, h: 6, color: '#9ccfd8', face: 'n', label: 'House' }, { x: -207, z: 92, w: 8, d: 9, h: 5, color: '#c97b63', face: 'w', label: 'House' },
  { x: -204, z: 58, w: 8, d: 9, h: 5, color: '#84a98c', face: 'w', label: 'House' }, { x: -300, z: -46, w: 8, d: 6, h: 4, color: '#7a5236', face: 's', sign: 'FOREST CABIN', signBg: '#3d2c22', label: 'Forest Cabin' },
];
const nearHouse = (x: number, z: number, pad: number) => HOUSES.some((h) => Math.abs(x - h.x) < h.w / 2 + pad && Math.abs(z - h.z) < h.d / 2 + pad);

// ---------- hutan ----------
export interface Pine { x: number; z: number; s: number }
/** kerapatan 0…1: hutan utara, hutan harimau, hutan tepi sungai, sisanya jarang */
function density(x: number, z: number): number {
  if (x > -352 && x < -222 && z > -68 && z < -12) return 1;
  if (x > -352 && x < -262 && z > 10 && z < 34) return 0.7;
  if (x > -436 && x < -362 && z > 8 && z < 126) return 0.75;
  if (x > -360 && x < -210 && z > 110 && z < 128) return 0.5;
  if (x > -224 && z > -134 && z < -50) return 0.35;
  return 0.16;
}
export const PINES: Pine[] = (() => {
  const out: Pine[] = [];
  let seed = 20261;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let x = SNOW.x0 + 16; x < -157; x += 5.6) for (let z = SNOW.z0 + 14; z < SNOW.z1 - 13; z += 5.6) {
    const px = x + (rnd() - 0.5) * 4.4, pz = z + (rnd() - 0.5) * 4.4, s = 0.85 + rnd() * 0.75, keep = rnd();
    if (keep > density(px, pz)) continue;
    const h = snowHeight(px, pz);
    if (h < -0.2 || h > 46 || slopeAt(px, pz) > 0.95 || (villageMask(px, pz) > 0.4 && px > -222 && pz > -46 && pz < 80)) continue;
    if (skiNear(px, pz).d < SKI_HALF + 3 || pathDist(px, pz) < 2.8 || riverDist2(px, pz) < 4.5 || lakeDist(px, pz) < 5 || nearHouse(px, pz, 3)) continue;
    if (SAFE.some((q) => q.r < 30 && Math.hypot(px - q.x, pz - q.z) < Math.min(q.r, 11)) || BRIDGES.some((b) => Math.hypot(px - b.x, pz - b.z) < b.len / 2 + 2) || Math.hypot(px - CAVE[0], pz - CAVE[1]) < 8) continue;
    out.push({ x: px, z: pz, s });
  }
  for (const [dx, dz, s] of [[-7, -6, 0.9], [7.5, -6.5, 1], [-9, 3, 0.8], [3, -9.6, 0.85]]) out.push({ x: ISLAND.x + dx, z: ISLAND.z + dz, s }); // di pulau
  return out;
})();

// ---------- panah misi ----------
/** kedua dermaga perahu */
const onPier = (x: number, z: number) => Math.abs(z - 72) < 1.4 && (x > -233 && x < -218 || x > -286 && x < -272);
export const wet = (x: number, z: number) => bridgeY(x, z) === null && !onPier(x, z) && snowHeight(x, z) < SNOW_WATER + 0.35;
/** garis lurus yang tidak menyeberangi air */
export function dryLine(x0: number, z0: number, x1: number, z1: number): boolean {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.8);
  for (let i = 1; i < n; i++) {
    const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n);
    // jangan memotong pagar jembatan: di atas sungai harus dekat garis tengahnya
    if (wet(x, z) || snowHeight(x, z) < 0 && BRIDGES.some((b) => Math.hypot(x - b.x, z - b.z) < b.len / 2 && Math.abs(b.ry ? z - b.z : x - b.x) > b.w / 2 - 0.7)) return false;
  }
  return true;
}
const onIsle = (x: number, z: number) => Math.hypot(x - ISLAND.x, z - ISLAND.z) < ISLAND.r + 4;
/** puncak: di atas 30 m hanya nyaman dicapai dengan gondola */
const isHigh = (x: number, z: number) => snowHeight(x, z) > 30;
/** titik berikutnya menuju (tx, tz); null = jalan lurus saja */
export function snowWay(x: number, z: number, tx: number, tz: number): { x: number; z: number; label?: string } | null {
  const here = x < -152, there = tx < -152;
  if (!here && !there) return null;
  if (!here) {
    const g = [NODES.gateZoo, NODES.gateSchool, NODES.gateGarden].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0];
    return { x: g[0], z: g[1] };
  }
  if (onIsle(x, z) && !onIsle(tx, tz) && x < -284 && Math.abs(z - ROWBOAT.isle[1]) > 0.8) return { x: -285.5, z: ROWBOAT.isle[1] }; // pangkal dermaga pulau
  if (onIsle(x, z) !== onIsle(tx, tz)) { const p = onIsle(x, z) ? ROWBOAT.isle : ROWBOAT.shore; if (onIsle(x, z) || Math.hypot(p[0] - x, p[1] - z) < 14 && dryLine(x, z, p[0], p[1])) return { x: p[0], z: p[1], label: 'Rowing Boat · Perahu kecil' }; tx = p[0]; tz = p[1]; }
  else if (there && isHigh(tx, tz) && !isHigh(x, z)) { tx = GONDOLA.end[0]; tz = GONDOLA.end[1] + 3.6; if (Math.hypot(tx - x, tz - z) < 14) return { x: tx, z: tz, label: 'Snow Gondola' }; }
  if (there && dryLine(x, z, tx, tz)) return { x: tx, z: tz };
  // Dijkstra kecil di jaringan jalan setapak
  const ids = Object.keys(NODES), cost: Record<string, number> = {}, left = new Set(ids);
  for (const id of ids) { const [a, c] = NODES[id], d = Math.hypot(a - tx, c - tz); cost[id] = !there ? (id.startsWith('gate') ? d : Infinity) : d < 70 && dryLine(a, c, tx, tz) ? d * 1.1 : Infinity; }
  while (left.size) {
    let m = ''; for (const id of left) if (!m || cost[id] < cost[m]) m = id;
    left.delete(m);
    if (cost[m] === Infinity) break;
    for (const [a, b] of LINKS) { const o = a === m ? b : b === m ? a : ''; if (o) cost[o] = Math.min(cost[o], cost[m] + Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1])); }
  }
  let best: P2 | null = null, bc = Infinity;
  for (const id of ids) { const [a, c] = NODES[id], d = Math.hypot(a - x, c - z); if (d > 1 && d < 90 && cost[id] + d < bc && dryLine(x, z, a, c)) { bc = cost[id] + d; best = NODES[id]; } }
  return best && { x: best[0], z: best[1] };
}
