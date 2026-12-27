/**
 * DENAH SEA WORLD (tanpa Three.js: dipakai juga oleh misi, NPC, Worker, dan uji otomatis).
 *
 * Akuarium bawah laut tepat di bawah pelabuhan. Masuk lewat tangga di ujung barat (dekat Taman Bunga),
 * keluar lewat tangga di ujung timur (dekat Kampung Warga). Tangganya sungguhan: tanpa layar gelap.
 * Semua ruangan bersambung; deretan selatan menghadap laut, deretan utara berisi galeri kecil.
 */
export const SEA_Y = -14;
/** bordes tempat tangga berbelok */
export const LANDING_Y = -7;
export const DOOR_H = 3.6;
export const TILE = 2;
const X0 = -80, Z0 = 28;
export const TX = 80, TZ = 26;

export type SeaRoomId = 'lobby' | 'reef' | 'ocean' | 'dome' | 'turtle' | 'shop' | 'rivers' | 'jelly' | 'seahorse' | 'deep' | 'octopus' | 'touch' | 'lab';
export interface SeaRoom { id: SeaRoomId; name: string; nameId: string; x0: number; x1: number; z0: number; z1: number; h: number; wall: string; x: number; z: number; /** terang ruangan, 1 = biasa */ light: number }
const R = (id: SeaRoomId, name: string, nameId: string, x0: number, x1: number, z0: number, z1: number, h: number, wall: string, light = 1): SeaRoom => ({ id, name, nameId, x0, x1, z0, z1, h, wall, light, x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
export const SEA_ROOMS: Record<SeaRoomId, SeaRoom> = {
  lobby: R('lobby', 'WELCOME LOBBY', 'Lobi Selamat Datang', -80, -62, 48, 68, 5.6, '#3f9fc0'),
  reef: R('reef', 'CORAL REEF', 'Terumbu Karang', -62, -44, 48, 66, 5.6, '#e98b6d'),
  ocean: R('ocean', 'OCEAN HALL', 'Aula Samudra', -44, 44, 48, 66, 7.4, '#23699a'),
  dome: R('dome', 'GLASS DOME', 'Kubah Kaca', -16, 16, 66, 80, 6.4, '#23699a'),
  turtle: R('turtle', 'TURTLE BAY', 'Teluk Penyu', 44, 62, 48, 66, 5.6, '#4fa77f'),
  shop: R('shop', 'GIFT SHOP', 'Toko Suvenir & Pintu Keluar', 62, 80, 48, 68, 5.6, '#e2a84b'),
  rivers: R('rivers', 'RIVER GIANTS', 'Raksasa Sungai', -80, -62, 28, 48, 5.6, '#7b9455'),
  jelly: R('jelly', 'JELLYFISH GALLERY', 'Galeri Ubur-ubur', -62, -36, 30, 48, 5.6, '#4c3f8f', 0.5),
  seahorse: R('seahorse', 'SEAHORSE GARDEN', 'Taman Kuda Laut', -36, -14, 30, 48, 5.6, '#49a7a0'),
  deep: R('deep', 'THE DEEP SEA', 'Laut Dalam', -14, 14, 30, 48, 5.6, '#1d2c50', 0.34),
  octopus: R('octopus', 'OCTOPUS CAVE', 'Gua Gurita', 14, 36, 30, 48, 5.6, '#8c5a72', 0.8),
  touch: R('touch', 'TOUCH POOL', 'Kolam Sentuh', 36, 62, 30, 48, 5.6, '#5fb7c9'),
  lab: R('lab', 'MARINE LAB', 'Laboratorium Laut', 62, 80, 28, 48, 5.6, '#b9d3dc'),
};
export const SEA_ROOM_LIST = Object.values(SEA_ROOMS);

/** pintu di dinding bersama; `axis` x = dinding tegak lurus sumbu x di x=`at`, terbuka dari `a` sampai `b` */
export interface SeaDoor { p: SeaRoomId; q: SeaRoomId; axis: 'x' | 'z'; at: number; a: number; b: number }
const D = (p: SeaRoomId, q: SeaRoomId, axis: 'x' | 'z', at: number, a: number, b = a + 4): SeaDoor => ({ p, q, axis, at, a, b });
export const SEA_DOORS: SeaDoor[] = [
  D('lobby', 'reef', 'x', -62, 54), D('reef', 'ocean', 'x', -44, 54), D('ocean', 'turtle', 'x', 44, 54), D('turtle', 'shop', 'x', 62, 54),
  D('ocean', 'dome', 'z', 66, -6, 6),
  D('rivers', 'lobby', 'z', 48, -72), D('jelly', 'reef', 'z', 48, -56), D('jelly', 'ocean', 'z', 48, -42), D('seahorse', 'ocean', 'z', 48, -28),
  D('deep', 'ocean', 'z', 48, -2), D('octopus', 'ocean', 'z', 48, 24), D('touch', 'ocean', 'z', 48, 38), D('touch', 'turtle', 'z', 48, 52), D('lab', 'shop', 'z', 48, 68),
  D('rivers', 'jelly', 'x', -62, 36), D('jelly', 'seahorse', 'x', -36, 36), D('seahorse', 'deep', 'x', -14, 36), D('deep', 'octopus', 'x', 14, 36), D('octopus', 'touch', 'x', 36, 36), D('touch', 'lab', 'x', 62, 36),
];

// ================= TANGGA =================
/** s = -1 gerbang masuk (barat), 1 = pintu keluar (timur). Jalur 1 turun ke arah laut, bordes, lalu jalur 2 ke arah aula. */
export interface SeaGate { id: 'west' | 'east'; s: -1 | 1; x: number; label: string }
export const SEA_GATES: Record<'west' | 'east', SeaGate> = {
  west: { id: 'west', s: -1, x: -95, label: 'Sea World entrance · Pintu masuk' },
  east: { id: 'east', s: 1, x: 95, label: 'Sea World exit · Pintu keluar' },
};
export const SHAFT = { in: 93, out: 97, foot: 81, z0: 50, z1: 62, z2: 66, capZ: 56.5, holeX: 86 };
/** lubang di lantai kota (tanahnya dipotong di sini) */
export const SEA_HOLES = [-1, 1].flatMap((s) => [
  { x0: Math.min(s * SHAFT.in, s * SHAFT.out), x1: Math.max(s * SHAFT.in, s * SHAFT.out), z0: SHAFT.z0, z1: SHAFT.z2 },
  { x0: Math.min(s * SHAFT.holeX, s * SHAFT.in), x1: Math.max(s * SHAFT.holeX, s * SHAFT.in), z0: SHAFT.z1, z1: SHAFT.z2 },
]);
export const inShaft = (x: number, z: number, m = 0.5): boolean => { const a = Math.abs(x); return (a > SHAFT.in - m && a < SHAFT.out + m && z > SHAFT.z0 - m && z < SHAFT.z2 + m) || (a > SHAFT.foot - 1.5 && a <= SHAFT.in && z > SHAFT.z1 - m && z < SHAFT.z2 + m); };
/** di tangga atau di dalam Sea World (bukan tercebur ke laut) */
export const inSeaWorld = (x: number, y: number, z: number): boolean => y > -20 && (y < -4 || (y < 0.2 && inShaft(x, z)));

// ================= AKUARIUM =================
export type Face = 'n' | 's' | 'e' | 'w';
/** `id` = nama hewannya di game/data/fish.ts. window = dilihat lewat kaca besar ke laut */
export interface Tank { id: string; room: SeaRoomId; kind: 'box' | 'cyl' | 'pool' | 'window'; x: number; z: number; w: number; d: number; face: Face; n: number; /** tempat berdiri pengunjung */ vx: number; vz: number }
const T = (id: string, room: SeaRoomId, kind: Tank['kind'], x: number, z: number, w: number, d: number, face: Face, n: number): Tank => {
  const g = kind === 'window' ? 0 : 1.65, dx = face === 'e' ? 1 : face === 'w' ? -1 : 0, dz = face === 's' ? 1 : face === 'n' ? -1 : 0;
  return { id, room, kind, x, z, w, d, face, n, vx: x + dx * (w / 2 + g) * (g ? 1 : 0), vz: z + dz * (d / 2 + g) * (g ? 1 : 0) };
};
export const TANKS: Tank[] = [
  T('nautilus', 'lobby', 'cyl', -75, 53, 3.2, 3.2, 's', 4), T('sardine', 'lobby', 'box', -70, 66.6, 12, 2.4, 'n', 60),
  T('clownfish', 'reef', 'box', -57.6, 64.4, 7.6, 2.8, 'n', 12), T('bluetang', 'reef', 'box', -48.6, 64.4, 7.6, 2.8, 'n', 10),
  T('lionfish', 'reef', 'box', -48, 49.6, 6.4, 2.8, 's', 4), T('pufferfish', 'reef', 'box', -59.4, 49.6, 4.6, 2.8, 's', 4), T('butterflyfish', 'reef', 'cyl', -53, 58.4, 4.4, 4.4, 'n', 14),
  T('dolphin', 'ocean', 'window', -30, 64, 0, 0, 's', 0), T('shark', 'ocean', 'window', 30, 64, 0, 0, 's', 0),
  T('whale', 'dome', 'window', 0, 78, 0, 0, 's', 0), T('manta', 'dome', 'window', -13.4, 73, 0, 0, 's', 0), T('hammerhead', 'dome', 'window', 13.4, 73, 0, 0, 's', 0),
  T('turtle', 'turtle', 'box', 53, 63.8, 16, 4, 'n', 4), T('stingray', 'turtle', 'box', 59.2, 50, 5, 3.6, 's', 4), T('grouper', 'turtle', 'box', 48, 50, 6.6, 3.6, 's', 2),
  T('arapaima', 'rivers', 'box', -78, 38, 3.6, 16, 'e', 3), T('piranha', 'rivers', 'box', -69, 29.8, 12, 3.2, 's', 16), T('axolotl', 'rivers', 'box', -63.6, 44, 2.8, 5.4, 'w', 4),
  T('moonjelly', 'jelly', 'cyl', -55, 34, 4, 4, 's', 9), T('lionsmane', 'jelly', 'cyl', -49, 43, 4, 4, 'n', 4), T('bluejelly', 'jelly', 'cyl', -43, 34, 4, 4, 's', 11),
  T('seahorse', 'seahorse', 'box', -25, 31.8, 14, 3.2, 's', 10), T('shrimp', 'seahorse', 'cyl', -20, 43, 3, 3, 'n', 8),
  T('anglerfish', 'deep', 'box', 0, 31.8, 14, 3.2, 's', 3), T('lanternfish', 'deep', 'box', -12.2, 44, 3.2, 6, 'e', 26), T('squid', 'deep', 'box', 12.2, 44, 3.2, 6, 'w', 4),
  T('octopus', 'octopus', 'box', 25, 31.8, 13, 3.2, 's', 3), T('moray', 'octopus', 'box', 15.8, 44, 3.2, 6, 'e', 3), T('lobster', 'octopus', 'box', 34.2, 44, 3.2, 6, 'w', 4),
  T('starfish', 'touch', 'pool', 44, 33.6, 9, 4, 's', 9), T('crab', 'touch', 'pool', 55, 33.6, 9, 4, 's', 7), T('clam', 'touch', 'pool', 47.6, 44, 5, 3, 'n', 4),
  T('babyturtle', 'lab', 'box', 71, 29.8, 12, 3, 's', 8), T('sharkpup', 'lab', 'box', 78.2, 40, 3.2, 10, 'w', 5),
];
export const TANK_BY_ID: Record<string, Tank> = Object.fromEntries(TANKS.map((t) => [t.id, t]));
/** benda padat lain: [x, z, lebar, dalam] */
export const DESKS: [number, number, number, number][] = [[-66, 50.2, 5, 1.2], [73, 51, 6, 1.4], [72, 60.5, 4, 1.6], [72, 66.6, 12, 1.2], [66, 42.5, 4, 1.8]];
export const BENCHES: [number, number][] = [[-34, 58], [-22, 58], [22, 58], [34, 58]];

// ================= JALAN KAKI (panah misi) =================
const roomTile = new Int8Array(TX * TZ).fill(-1);
const blocked = new Uint8Array(TX * TZ);
export const seaTileOf = (x: number, z: number): [number, number] => [Math.floor((x - X0) / TILE), Math.floor((z - Z0) / TILE)];
export const seaTileX = (i: number): number => X0 + (i + 0.5) * TILE;
export const seaTileZ = (j: number): number => Z0 + (j + 0.5) * TILE;
SEA_ROOM_LIST.forEach((r, k) => { for (let z = r.z0 + 1; z < r.z1; z += TILE) for (let x = r.x0 + 1; x < r.x1; x += TILE) { const [i, j] = seaTileOf(x, z); if (roomTile[j * TX + i] >= 0) throw new Error(`ruangan ${r.id} bertumpuk`); roomTile[j * TX + i] = k; } });
for (const [x, z, w, d] of [...TANKS.filter((t) => t.kind !== 'window').map((t) => [t.x, t.z, t.w, t.d]), ...DESKS, ...BENCHES.map(([x, z]) => [x, z, 3, 1])]) {
  for (let j = 0; j < TZ; j++) for (let i = 0; i < TX; i++) if (Math.abs(seaTileX(i) - x) < w / 2 + 0.6 && Math.abs(seaTileZ(j) - z) < d / 2 + 0.6) blocked[j * TX + i] = 1;
}
const doorEdge = new Set<string>();
for (const d of SEA_DOORS) for (let v = d.a + 1; v < d.b; v += TILE) {
  const [i, j] = d.axis === 'x' ? seaTileOf(d.at + 1, v) : seaTileOf(v, d.at + 1), b = j * TX + i, a = d.axis === 'x' ? b - 1 : b - TX;
  doorEdge.add(`${a},${b}`);
}
const pass = (a: number, b: number) => roomTile[a] >= 0 && roomTile[b] >= 0 && !blocked[b] && (roomTile[a] === roomTile[b] || doorEdge.has(a < b ? `${a},${b}` : `${b},${a}`));
export const seaRoomAt = (x: number, z: number): SeaRoom | null => SEA_ROOM_LIST.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) ?? null;
export const seaOpen = (x: number, z: number): boolean => { const [i, j] = seaTileOf(x, z); return i >= 0 && j >= 0 && i < TX && j < TZ && roomTile[j * TX + i] >= 0 && !blocked[j * TX + i]; };

/** jarak jalan kaki (ubin) dari (x,z) ke semua ubin; -1 = tidak terjangkau */
export function seaField(x: number, z: number): Int16Array {
  const out = new Int16Array(TX * TZ).fill(-1), [si, sj] = seaTileOf(x, z);
  if (si < 0 || sj < 0 || si >= TX || sj >= TZ || roomTile[sj * TX + si] < 0) return out;
  const q = [sj * TX + si];
  out[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const a = q[h], i = a % TX;
    for (const n of [i < TX - 1 ? a + 1 : -1, i ? a - 1 : -1, a + TX, a - TX]) if (n >= 0 && n < TX * TZ && out[n] < 0 && pass(a, n)) { out[n] = out[a] + 1; q.push(n); }
  }
  return out;
}
/** bisa dilewati lurus dari a ke b (selebar badan pemain) */
export function seaWalkable(ax: number, az: number, bx: number, bz: number): boolean {
  const L = Math.hypot(bx - ax, bz - az) || 1, sx = ((bz - az) / L) * 0.5, sz = (-(bx - ax) / L) * 0.5, n = Math.ceil(L / 0.3);
  for (const e of [-1, 1]) {
    let last = -1;
    for (let k = 0; k <= n; k++) {
      const [i, j] = seaTileOf(ax + ((bx - ax) * k) / n + e * sx, az + ((bz - az) * k) / n + e * sz);
      if (i < 0 || j < 0 || i >= TX || j >= TZ) return false;
      const t = j * TX + i;
      if (last >= 0 && t !== last && !pass(last, t)) return false;
      last = t;
    }
  }
  return true;
}

export interface Way { x: number; z: number; label: string; layer: 'city' | 'sea' }
const FOOT = (s: number) => ({ x: s * 79, z: 64 });
/** tujuan ada di Sea World: titik berikutnya di tangga, atau null bila pemain sudah di dalam */
export function wayDown(p: { x: number; y: number; z: number }): Way | null {
  if (p.y < -4 && Math.abs(p.x) < 80) return null;
  const s = inShaft(p.x, p.z) ? Math.sign(p.x) : Math.hypot(p.x + 95, p.z - 48) <= Math.hypot(p.x - 95, p.z - 48) ? -1 : 1, g = s < 0 ? SEA_GATES.west : SEA_GATES.east;
  if (!inShaft(p.x, p.z)) return { x: g.x, z: 47.5, label: g.label, layer: 'city' };
  const layer = p.y < -4 ? 'sea' : 'city', label = 'Go down the stairs · Turuni tangga';
  return p.y > -6.2 ? { x: g.x, z: 64.5, label, layer } : { ...FOOT(s), label, layer: 'sea' };
}
/** tujuan ada di kota: jalan ke tangga lalu naik; `s` = gerbang yang dipilih */
export function wayUp(p: { x: number; y: number; z: number }, s: number): Way {
  const label = s < 0 ? 'Stairs to the garden side · Tangga barat' : 'Exit stairs · Tangga keluar timur';
  if (Math.abs(p.x) < 80) return { ...FOOT(s), label, layer: 'sea' };
  const g = Math.sign(p.x) * 95;
  return p.y < -8.2 ? { x: g, z: 64, label, layer: 'sea' } : { x: g, z: 46, label, layer: 'sea' };
}
