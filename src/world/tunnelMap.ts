/**
 * DENAH TROWONGAN BAWAH TANAH (tanpa Three.js: dipakai juga oleh misi, NPC, Worker, dan uji otomatis).
 *
 * Trowongan berada tepat di bawah kota (x/z sama dengan peta kota), jadi berjalan dari gerbang
 * stasiun ke gerbang museum benar-benar menyeberangi kota. Labirin selalu sama untuk semua pemain.
 * Sel labirin 6 m = 2 ubin lorong (4 m) + 1 ubin dinding (2 m).
 */
export const TUNNEL_Y = -40;

export const TILE = 2;
export const COLS = 31, ROWS = 17;
export const TX = COLS * 3 + 1, TZ = ROWS * 3 + 1;
export const TUNNEL_X0 = -88, TUNNEL_Z0 = -99;
/** tinggi langit-langit lorong & ruangan */
export const CORRIDOR_H = 3.3, ROOM_H = 5;

export type RoomId = 'gate_west' | 'library' | 'prison' | 'clinic' | 'crypt' | 'well' | 'classroom' | 'depot' | 'statues' | 'music' | 'chapel' | 'gate_east';

export interface Room {
  id: RoomId; c: number; r: number; w: number; h: number; name: string; nameId: string;
  /** hantu tidak bisa masuk */ safe?: boolean;
  /** pusat & batas lantai (meter) */ x: number; z: number; x0: number; z0: number; x1: number; z1: number;
}

const mk = (id: RoomId, c: number, r: number, w: number, h: number, name: string, nameId: string, safe = false): Room => {
  const x0 = TUNNEL_X0 + (3 * c + 1) * TILE, z0 = TUNNEL_Z0 + (3 * r + 1) * TILE;
  const x1 = TUNNEL_X0 + 3 * (c + w) * TILE, z1 = TUNNEL_Z0 + 3 * (r + h) * TILE;
  return { id, c, r, w, h, name, nameId, safe, x0, z0, x1, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
};

export const ROOMS: Record<RoomId, Room> = {
  gate_west: mk('gate_west', 1, 11, 3, 2, 'WEST GATE', 'Gerbang Stasiun', true),
  library: mk('library', 6, 13, 4, 3, 'OLD LIBRARY', 'Perpustakaan Tua', true),
  prison: mk('prison', 3, 4, 4, 3, 'PRISON', 'Penjara'),
  clinic: mk('clinic', 9, 8, 3, 3, 'CLINIC', 'Klinik'),
  crypt: mk('crypt', 10, 1, 4, 3, 'CRYPT', 'Ruang Makam'),
  well: mk('well', 14, 12, 3, 3, 'THE WELL', 'Ruang Sumur'),
  classroom: mk('classroom', 16, 6, 3, 3, 'CLASSROOM', 'Ruang Kelas'),
  depot: mk('depot', 21, 9, 5, 2, 'TRAIN DEPOT', 'Depo Kereta'),
  statues: mk('statues', 24, 13, 3, 3, 'STATUE HALL', 'Aula Patung'),
  music: mk('music', 20, 1, 3, 3, 'MUSIC ROOM', 'Ruang Musik', true),
  chapel: mk('chapel', 19, 13, 2, 2, 'CANDLE ROOM', 'Ruang Lilin', true),
  gate_east: mk('gate_east', 29, 1, 2, 3, 'EAST GATE', 'Gerbang Museum', true),
};
export const ROOM_LIST: Room[] = Object.values(ROOMS);

/** dua gerbang di permukaan; (x,z) = pusat bangunan, `ry` = arah hadap pintu (0 = selatan) */
export interface Gate { id: 'west' | 'east'; x: number; z: number; ry: number; label: string; room: Room; /** kaki tangga di bawah tanah */ foot: { x: number; z: number; ry: number } }
export const GATES: Record<'west' | 'east', Gate> = {
  west: { id: 'west', x: -69.6, z: -28.7, ry: -Math.PI / 2, label: 'Tunnel gate (station)', room: ROOMS.gate_west, foot: { x: ROOMS.gate_west.x0, z: ROOMS.gate_west.z, ry: Math.PI / 2 } },
  east: { id: 'east', x: 95.2, z: -83, ry: 0, label: 'Tunnel gate (museum)', room: ROOMS.gate_east, foot: { x: ROOMS.gate_east.x1, z: ROOMS.gate_east.z, ry: -Math.PI / 2 } },
};

// ================= PEMBUATAN LABIRIN (deterministik) =================
let seed = 20261;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const cid = (c: number, r: number) => r * COLS + c;
const inside = (c: number, r: number) => c >= 0 && r >= 0 && c < COLS && r < ROWS;
const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const roomOfCell: (Room | null)[] = Array(COLS * ROWS).fill(null);
for (const R of ROOM_LIST) for (let r = R.r; r < R.r + R.h; r++) for (let c = R.c; c < R.c + R.w; c++) {
  if (!inside(c, r) || roomOfCell[cid(c, r)]) throw new Error(`ruangan ${R.id} di luar denah atau bertumpuk`);
  roomOfCell[cid(c, r)] = R;
}
/** sambungan antar sel: kunci "a-b" dengan a < b */
const links = new Set<string>();
const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const linked = (a: number, b: number) => links.has(key(a, b));
const parent = Array.from({ length: COLS * ROWS }, (_, i) => i);
const find = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
const join = (a: number, b: number) => { links.add(key(a, b)); parent[find(a)] = find(b); };
const shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

{
  // isi ruangan terbuka penuh
  for (const R of ROOM_LIST) for (let r = R.r; r < R.r + R.h; r++) for (let c = R.c; c < R.c + R.w; c++) {
    if (c + 1 < R.c + R.w) join(cid(c, r), cid(c + 1, r));
    if (r + 1 < R.r + R.h) join(cid(c, r), cid(c, r + 1));
  }
  // lorong berliku: penelusuran mendalam di semua sel yang bukan ruangan
  const seen = new Set<number>();
  for (let s = 0; s < COLS * ROWS; s++) {
    if (seen.has(s) || roomOfCell[s]) continue;
    const stack = [s];
    seen.add(s);
    while (stack.length) {
      const a = stack[stack.length - 1], c = a % COLS, r = Math.floor(a / COLS);
      const next = shuffle([...DIRS]).map(([dx, dz]) => (inside(c + dx, r + dz) ? cid(c + dx, r + dz) : -1)).find((n) => n >= 0 && !seen.has(n) && !roomOfCell[n]);
      if (next === undefined) { stack.pop(); continue; }
      seen.add(next);
      join(a, next);
      stack.push(next);
    }
  }
  /** dinding ruangan yang bisa dijadikan pintu */
  const doorsOf = (R: Room): [number, number][] => {
    const out: [number, number][] = [];
    for (let r = R.r; r < R.r + R.h; r++) for (let c = R.c; c < R.c + R.w; c++) for (const [dx, dz] of DIRS) {
      if (!inside(c + dx, r + dz) || (R.id === 'gate_west' && dx < 0)) continue; // dinding barat dipakai tangga keluar
      const n = cid(c + dx, r + dz);
      if (roomOfCell[n] !== R) out.push([cid(c, r), n]);
    }
    return shuffle(out);
  };
  // tiap ruangan minimal 2–4 pintu yang tidak bersebelahan
  for (const R of ROOM_LIST) {
    const want = R.id.startsWith('gate') ? 2 : R.w * R.h >= 9 ? 4 : 3;
    const used: number[] = [];
    for (const [a, n] of doorsOf(R)) {
      if (used.length >= want) break;
      if (used.some((u) => Math.abs((u % COLS) - (n % COLS)) + Math.abs(Math.floor(u / COLS) - Math.floor(n / COLS)) < 3)) continue;
      join(a, n);
      used.push(n);
    }
  }
  // sambungkan bagian yang masih terpisah
  const edges: [number, number][] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { if (c + 1 < COLS) edges.push([cid(c, r), cid(c + 1, r)]); if (r + 1 < ROWS) edges.push([cid(c, r), cid(c, r + 1)]); }
  for (const [a, n] of shuffle(edges)) if (find(a) !== find(n) && !roomOfCell[a]?.id.startsWith('gate') && !roomOfCell[n]?.id.startsWith('gate')) join(a, n);
  // sebagian jalan buntu ditembus, supaya ada jalan memutar untuk lari dari hantu
  const degree = (i: number) => DIRS.filter(([dx, dz]) => { const c = (i % COLS) + dx, r = Math.floor(i / COLS) + dz; return inside(c, r) && linked(i, cid(c, r)); }).length;
  for (let i = 0; i < COLS * ROWS; i++) {
    if (roomOfCell[i] || degree(i) !== 1 || rnd() > 0.62) continue;
    const c = i % COLS, r = Math.floor(i / COLS);
    const n = shuffle([...DIRS]).map(([dx, dz]) => (inside(c + dx, r + dz) ? cid(c + dx, r + dz) : -1)).find((k) => k >= 0 && !linked(i, k) && !roomOfCell[k]);
    if (n !== undefined) join(i, n);
  }
}

// ================= UBIN =================
/** 0 = dinding, 1 = lorong, 2 = ruangan */
const tiles = new Uint8Array(TX * TZ);
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const a = cid(c, r), R = roomOfCell[a], v = R ? 2 : 1;
  for (const i of [1, 2]) for (const j of [1, 2]) tiles[(3 * r + j) * TX + 3 * c + i] = v;
  if (c + 1 < COLS && linked(a, cid(c + 1, r))) for (const j of [1, 2]) tiles[(3 * r + j) * TX + 3 * c + 3] = R && R === roomOfCell[cid(c + 1, r)] ? 2 : 1;
  if (r + 1 < ROWS && linked(a, cid(c, r + 1))) for (const i of [1, 2]) tiles[(3 * r + 3) * TX + 3 * c + i] = R && R === roomOfCell[cid(c, r + 1)] ? 2 : 1;
  // pojok antar empat sel satu ruangan
  if (R && c + 1 < COLS && r + 1 < ROWS && roomOfCell[cid(c + 1, r + 1)] === R && roomOfCell[cid(c + 1, r)] === R && roomOfCell[cid(c, r + 1)] === R) tiles[(3 * r + 3) * TX + 3 * c + 3] = 2;
}

export const tileKind = (i: number, j: number): number => (i < 0 || j < 0 || i >= TX || j >= TZ ? 0 : tiles[j * TX + i]);
export const tileOf = (x: number, z: number): [number, number] => [Math.floor((x - TUNNEL_X0) / TILE), Math.floor((z - TUNNEL_Z0) / TILE)];
export const tileX = (i: number): number => TUNNEL_X0 + (i + 0.5) * TILE;
export const tileZ = (j: number): number => TUNNEL_Z0 + (j + 0.5) * TILE;
export const openAt = (x: number, z: number): boolean => tileKind(...tileOf(x, z)) > 0;

export function roomAt(x: number, z: number): Room | null {
  return ROOM_LIST.find((R) => x > R.x0 - 0.5 && x < R.x1 + 0.5 && z > R.z0 - 0.5 && z < R.z1 + 0.5) ?? null;
}
/** sel labirin di (x,z), untuk peta jelajah */
export function cellOf(x: number, z: number): number {
  const c = Math.min(COLS - 1, Math.max(0, Math.floor((x - TUNNEL_X0 - 1) / 6))), r = Math.min(ROWS - 1, Math.max(0, Math.floor((z - TUNNEL_Z0 - 1) / 6)));
  return cid(c, r);
}
export const cellCenter = (i: number): [number, number] => [TUNNEL_X0 + (i % COLS) * 6 + 4, TUNNEL_Z0 + Math.floor(i / COLS) * 6 + 4];

/** sel lorong (bukan ruangan) beserta jumlah jalan keluarnya: 1 = buntu, 3+ = persimpangan */
export const CORRIDORS: { x: number; z: number; exits: [number, number][] }[] = [];
for (let i = 0; i < COLS * ROWS; i++) {
  if (roomOfCell[i]) continue;
  const c = i % COLS, r = Math.floor(i / COLS);
  const [x, z] = cellCenter(i);
  CORRIDORS.push({ x, z, exits: DIRS.filter(([dx, dz]) => inside(c + dx, r + dz) && linked(i, cid(c + dx, r + dz))) });
}

/** jarak jalan kaki (dalam ubin) dari (x,z) ke semua ubin; -1 = tidak terjangkau / di luar batas */
export function distanceField(x: number, z: number, max = Infinity, out = new Int16Array(TX * TZ)): Int16Array {
  out.fill(-1);
  const [si, sj] = tileOf(x, z);
  if (!tileKind(si, sj)) return out;
  const q = [sj * TX + si];
  out[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const a = q[h], d = out[a];
    if (d >= max) break;
    for (const n of [a + 1, a - 1, a + TX, a - TX]) if (tiles[n] && out[n] < 0) { out[n] = d + 1; q.push(n); }
  }
  return out;
}

/** garis pandang bebas dinding antara dua titik */
export function canSee(ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
  for (let k = 1; k < n; k++) if (!openAt(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false;
  return true;
}

/** tempat lilin untuk menyalakan ulang lilin: sudut tiap ruangan + beberapa persimpangan lorong */
export const STANDS: { x: number; z: number }[] = [];
for (const R of ROOM_LIST) {
  STANDS.push({ x: R.x0 + 1, z: R.z0 + 1 });
  if (R.w * R.h >= 9) STANDS.push({ x: R.x1 - 1, z: R.z1 - 1 });
}
for (const k of CORRIDORS) {
  if (k.exits.length === 3 && STANDS.every((s) => Math.hypot(s.x - k.x, s.z - k.z) > 21)) {
    // menempel di dinding yang tertutup
    const [dx, dz] = DIRS.find(([x, z]) => !k.exits.some(([a, b]) => a === x && b === z))!;
    STANDS.push({ x: k.x + dx * 1.6, z: k.z + dz * 1.6 });
  }
}
