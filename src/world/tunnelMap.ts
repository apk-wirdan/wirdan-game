/**
 * DENAH TROWONGAN BAWAH TANAH (tanpa Three.js: dipakai juga oleh misi, NPC, Worker, dan uji otomatis).
 *
 * Trowongan berada di bawah kota: satu terowongan utama yang BERLIKU dari gerbang stasiun ke gerbang museum.
 * Lorong pendek berkelok darinya ke setiap ruangan. Bukan labirin: tidak ada jalan buntu, dan semua lorong
 * kembali ke terowongan utama. Tiga ruangan rahasia terkunci sampai teka-tekinya terpecahkan.
 * Denahnya sama untuk semua pemain. Ruangan memakai sel 6 m = 2 ubin (4 m) + 1 ubin batas (2 m); lorong memakai ubin.
 */
export const TUNNEL_Y = -40;

export const TILE = 2;
export const COLS = 31, ROWS = 17;
export const TX = COLS * 3 + 1, TZ = ROWS * 3 + 1;
export const TUNNEL_X0 = -88, TUNNEL_Z0 = -99;
/** tinggi lorong & ambang pintu, dan langit-langit ruangan */
export const CORRIDOR_H = 3.8, ROOM_H = 5;

export type RoomId = 'gate_west' | 'library' | 'prison' | 'clinic' | 'crypt' | 'well' | 'classroom' | 'depot' | 'statues' | 'music' | 'chapel' | 'gate_east' | SecretId;
export type SecretId = 'study' | 'vault' | 'watchroom';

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
  gate_west: mk('gate_west', 1, 7, 3, 2, 'WEST GATE', 'Gerbang Stasiun', true),
  // sisi utara
  prison: mk('prison', 4, 1, 4, 3, 'PRISON', 'Penjara'),
  crypt: mk('crypt', 9, 1, 4, 3, 'CRYPT', 'Ruang Makam'),
  classroom: mk('classroom', 16, 1, 3, 3, 'CLASSROOM', 'Ruang Kelas'),
  well: mk('well', 20, 1, 3, 3, 'THE WELL', 'Ruang Sumur'),
  music: mk('music', 24, 1, 3, 3, 'MUSIC ROOM', 'Ruang Musik', true),
  // sisi selatan
  library: mk('library', 2, 13, 4, 3, 'OLD LIBRARY', 'Perpustakaan Tua', true),
  clinic: mk('clinic', 9, 13, 3, 3, 'CLINIC', 'Klinik'),
  chapel: mk('chapel', 13, 13, 2, 2, 'CANDLE ROOM', 'Ruang Lilin', true),
  depot: mk('depot', 18, 13, 5, 2, 'TRAIN DEPOT', 'Depo Kereta'),
  statues: mk('statues', 24, 13, 3, 3, 'STATUE HALL', 'Aula Patung'),
  gate_east: mk('gate_east', 29, 7, 2, 3, 'EAST GATE', 'Gerbang Museum', true),
  // ruangan rahasia
  study: mk('study', 6, 13, 2, 2, 'SECRET STUDY', 'Ruang Kerja Rahasia', true),
  vault: mk('vault', 13, 1, 2, 2, 'HIDDEN VAULT', 'Brankas Tersembunyi', true),
  watchroom: mk('watchroom', 15, 13, 2, 2, "WATCHMAN'S ROOM", 'Kamar Penjaga Malam', true),
};
export const ROOM_LIST: Room[] = Object.values(ROOMS);

/** dua gerbang di permukaan; (x,z) = pusat bangunan, `ry` = arah hadap pintu (0 = selatan) */
export interface Gate { id: 'west' | 'east'; x: number; z: number; ry: number; label: string; room: Room; /** kaki tangga di bawah tanah */ foot: { x: number; z: number; ry: number } }
export const GATES: Record<'west' | 'east', Gate> = {
  west: { id: 'west', x: -69.6, z: -28.7, ry: -Math.PI / 2, label: 'Tunnel gate (station)', room: ROOMS.gate_west, foot: { x: ROOMS.gate_west.x0, z: ROOMS.gate_west.z, ry: Math.PI / 2 } },
  east: { id: 'east', x: 95.2, z: -83, ry: 0, label: 'Tunnel gate (museum)', room: ROOMS.gate_east, foot: { x: ROOMS.gate_east.x1, z: ROOMS.gate_east.z, ry: -Math.PI / 2 } },
};

// ================= PINTU =================
/** 0 = dinding, 1 = lorong & ambang pintu, 2 = ruangan */
const tiles = new Uint8Array(TX * TZ);
/** ubin batu di sekeliling ruangan, tidak boleh digali lorong */
const ring = new Uint8Array(TX * TZ);
for (const R of ROOM_LIST) for (let j = 3 * R.r; j <= 3 * (R.r + R.h); j++) for (let i = 3 * R.c; i <= 3 * (R.c + R.w); i++) {
  const edge = i === 3 * R.c || i === 3 * (R.c + R.w) || j === 3 * R.r || j === 3 * (R.r + R.h);
  if (edge ? tiles[j * TX + i] : tiles[j * TX + i] || ring[j * TX + i]) throw new Error(`ruangan ${R.id} bertumpuk`);
  if (edge) ring[j * TX + i] = 1; else tiles[j * TX + i] = 2;
}
/** pintu ruangan: titik di ambangnya dan arah ke dalam ruangan */
export interface Door { room: Room; x: number; z: number; dx: number; dz: number }
type Side = 'n' | 's' | 'e' | 'w';
/** pintu selebar 2 ubin di sisi `side`, di kolom/baris sel `k` */
const openDoor = (room: Room, side: Side, k: number): Door => {
  const across = side === 'n' || side === 's', line = side === 'n' ? 3 * room.r : side === 's' ? 3 * (room.r + room.h) : side === 'w' ? 3 * room.c : 3 * (room.c + room.w);
  for (const o of [1, 2]) tiles[across ? line * TX + 3 * k + o : (3 * k + o) * TX + line] = 1;
  const a = 6 * k + 4, b = (line + 0.5) * TILE;
  return { room, x: TUNNEL_X0 + (across ? a : b), z: TUNNEL_Z0 + (across ? b : a), dx: side === 'w' ? 1 : side === 'e' ? -1 : 0, dz: side === 'n' ? 1 : side === 's' ? -1 : 0 };
};

/** ruangan rahasia: pintunya batu yang turun setelah teka-teki di ruangan `host` terpecahkan. `x,z` = tengah pintu, dilihat dari host ke arah +X */
export interface Secret { id: SecretId; host: Room; room: Room; x: number; z: number }
const secret = (id: SecretId, host: Room, row: number): Secret => { const d = openDoor(host, 'e', row); return { id, host, room: ROOMS[id], x: d.x, z: d.z }; };
export const SECRETS: Record<SecretId, Secret> = {
  study: secret('study', ROOMS.library, 14),
  vault: secret('vault', ROOMS.crypt, 2),
  watchroom: secret('watchroom', ROOMS.chapel, 13),
};

// ================= TEROWONGAN BERLIKU =================
type P = [number, number];
/** kurva halus lewat titik-titik (satuan sel denah), dicontoh tiap ±0,5 m */
function curve(pts: P[]): P[] {
  const w = pts.map(([c, r]): P => [TUNNEL_X0 + 1 + c * 6, TUNNEL_Z0 + 1 + r * 6]), out: P[] = [];
  for (let k = 0; k < w.length - 1; k++) {
    const a = w[Math.max(0, k - 1)], b = w[k], c = w[k + 1], d = w[Math.min(w.length - 1, k + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.5));
    for (let i = 0; i < n; i++) {
      const t = i / n, q = (m: 0 | 1) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t);
      out.push([q(0), q(1)]);
    }
  }
  out.push(w[w.length - 1]);
  return out;
}
const dig = (line: P[], radius: number) => {
  for (const [x, z] of line) {
    const [ci, cj] = [Math.floor((x - TUNNEL_X0) / TILE), Math.floor((z - TUNNEL_Z0) / TILE)];
    for (let j = Math.max(1, cj - 2); j <= Math.min(TZ - 2, cj + 2); j++) for (let i = Math.max(1, ci - 2); i <= Math.min(TX - 2, ci + 2); i++) {
      const k = j * TX + i;
      if (!tiles[k] && !ring[k] && Math.hypot(TUNNEL_X0 + (i + 0.5) * TILE - x, TUNNEL_Z0 + (j + 0.5) * TILE - z) < radius) tiles[k] = 1;
    }
  }
};
export const DOORS: Door[] = [];
openDoor(ROOMS.gate_west, 'e', 7);
openDoor(ROOMS.gate_east, 'w', 8);
/** sumbu terowongan utama dari barat ke timur */
export const MAIN: P[] = curve([
  [4.1, 7.5], [5.2, 7.4], [6.2, 6.4], [7.6, 6.2], [8.4, 7.6], [7.5, 9.2], [7.7, 10.8], [9.4, 11.1], [10.7, 10.2], [10.9, 8.5], [10.6, 6.9], [11.8, 5.9], [13.6, 6.1],
  [14.4, 7.5], [13.6, 9.1], [14.2, 10.7], [16, 11.1], [17.5, 10.2], [17.7, 8.5], [17.2, 6.9], [18.4, 5.9], [20.2, 6.1], [21.1, 7.5], [20.4, 9.1], [21, 10.7], [22.8, 11.1],
  [24.4, 10.2], [24.5, 8.6], [24, 7], [25.2, 5.9], [26.8, 6.4], [27.3, 7.7], [28.1, 8.5], [29.1, 8.5],
]);
dig(MAIN, 2.75);
/** lorong berkelok dari pintu tiap ruangan ke terowongan utama; titik terakhir disambung ke sumbu terdekat */
const SPURS: [RoomId, Side, number, P[]][] = [
  ['prison', 's', 4, [[4.6, 5.2], [5.3, 6.1]]], ['prison', 's', 7, [[7.4, 5.1]]],
  ['crypt', 's', 9, [[9.4, 5.2], [8.9, 6.3]]], ['crypt', 's', 12, [[12.4, 5]]],
  ['classroom', 's', 16, [[16.4, 5.3], [15.5, 6.4]]], ['classroom', 's', 18, [[18.6, 5]]],
  ['well', 's', 20, [[20.4, 5.1]]], ['well', 's', 22, [[22.6, 5.3], [22, 6.6]]],
  ['music', 's', 24, [[24.3, 5.2]]], ['music', 's', 26, [[26.6, 5.2]]],
  ['library', 'n', 2, [[2.4, 11.6], [3.3, 10.5], [4.6, 10.6], [5.7, 9.6], [6.5, 9.7]]], ['library', 'n', 5, [[5.6, 11.9], [6.8, 11.5]]],
  ['clinic', 'n', 9, [[9.4, 12]]], ['clinic', 'n', 11, [[11.6, 12], [12.2, 10.9], [11.6, 9.7]]],
  ['chapel', 'n', 13, [[13.5, 12]]],
  ['depot', 'n', 18, [[18.5, 12], [18.9, 10.9], [18.3, 10]]], ['depot', 'n', 21, [[21.6, 12]]],
  ['statues', 'n', 24, [[24.4, 12]]], ['statues', 'n', 26, [[26.6, 12], [27.1, 10.9], [26.3, 9.8], [27, 8.8]]],
];
export const SPUR_LINES: { room: Room; line: P[] }[] = [];
for (const [id, side, k, via] of SPURS) {
  const d = openDoor(ROOMS[id], side, k);
  DOORS.push(d);
  const start: P = [(d.x - TUNNEL_X0 - 1) / 6, (d.z - TUNNEL_Z0 - 1) / 6], [ec, er] = via[via.length - 1];
  const ex = TUNNEL_X0 + 1 + ec * 6, ez = TUNNEL_Z0 + 1 + er * 6;
  const [mx, mz] = MAIN.reduce((a, b) => (Math.hypot(b[0] - ex, b[1] - ez) < Math.hypot(a[0] - ex, a[1] - ez) ? b : a));
  const line = curve([start, ...via, [(mx - TUNNEL_X0 - 1) / 6, (mz - TUNNEL_Z0 - 1) / 6]]);
  dig(line, 2.5);
  SPUR_LINES.push({ room: ROOMS[id], line });
}

/**
 * Sudut lorong dipotong miring supaya dindingnya berkelok, bukan bertangga.
 * 0 = utuh; 1..4 = pojok yang diisi batu: barat-laut, timur-laut, timur-selatan, barat-selatan
 */
const cuts = new Uint8Array(TX * TZ);
for (let j = 1; j < TZ - 1; j++) for (let i = 1; i < TX - 1; i++) {
  const k = j * TX + i;
  if (tiles[k] !== 1 || ring[k]) continue;
  const w = !tiles[k - 1], e = !tiles[k + 1], n = !tiles[k - TX], s = !tiles[k + TX];
  if (+w + +e + +n + +s === 2 && w !== e) cuts[k] = n ? (w ? 1 : 2) : e ? 3 : 4;
}
// jangan sampai ada ubin utuh yang hanya bertetangga dengan ubin terpotong: petunjuk arah & hantu memakai ubin utuh
for (let k = TX; k < tiles.length - TX; k++) {
  const near = [k - 1, k + 1, k - TX, k + TX].filter((n) => tiles[n]);
  if (tiles[k] && !cuts[k] && near.length && near.every((n) => cuts[n])) for (const n of near) cuts[n] = 0;
}
export const cutOf = (i: number, j: number): number => cuts[j * TX + i];

export const tileKind = (i: number, j: number): number => (i < 0 || j < 0 || i >= TX || j >= TZ ? 0 : tiles[j * TX + i]);
export const tileOf = (x: number, z: number): [number, number] => [Math.floor((x - TUNNEL_X0) / TILE), Math.floor((z - TUNNEL_Z0) / TILE)];
export const tileX = (i: number): number => TUNNEL_X0 + (i + 0.5) * TILE;
export const tileZ = (j: number): number => TUNNEL_Z0 + (j + 0.5) * TILE;
export function openAt(x: number, z: number): boolean {
  const [i, j] = tileOf(x, z);
  if (!tileKind(i, j)) return false;
  const c = cuts[j * TX + i];
  if (!c) return true;
  const u = (x - TUNNEL_X0) / TILE - i, v = (z - TUNNEL_Z0) / TILE - j;
  return (c === 1 || c === 4 ? u : 1 - u) + (c < 3 ? v : 1 - v) > 1;
}

export function roomAt(x: number, z: number): Room | null {
  return ROOM_LIST.find((R) => x > R.x0 - 0.5 && x < R.x1 + 0.5 && z > R.z0 - 0.5 && z < R.z1 + 0.5) ?? null;
}
/** sel denah di (x,z), untuk peta jelajah */
export function cellOf(x: number, z: number): number {
  const c = Math.min(COLS - 1, Math.max(0, Math.floor((x - TUNNEL_X0 - 1) / 6))), r = Math.min(ROWS - 1, Math.max(0, Math.floor((z - TUNNEL_Z0 - 1) / 6)));
  return r * COLS + c;
}

/** jarak bebas dari (x,z) ke dinding searah (dx,dz) */
export function clearance(x: number, z: number, dx: number, dz: number, max = 12): number {
  for (let d = 0; d < max; d += 0.1) if (!openAt(x + dx * d, z + dz * d)) return d;
  return max;
}
/** satu titik di sumbu terowongan utama: `dx,dz` = arah ke timur; `l`,`r` = jarak ke dinding kiri & kanan */
export interface Sample { x: number; z: number; dx: number; dz: number; l: number; r: number }
/** titik tiap ±3 m di sepanjang terowongan utama */
export const PATH: Sample[] = [];
for (let k = 3, run = 3; k < MAIN.length - 3; k++) {
  run += Math.hypot(MAIN[k][0] - MAIN[k - 1][0], MAIN[k][1] - MAIN[k - 1][1]);
  if (run < 3) continue;
  run = 0;
  const [x, z] = MAIN[k], ax = MAIN[k + 2][0] - MAIN[k - 2][0], az = MAIN[k + 2][1] - MAIN[k - 2][1], L = Math.hypot(ax, az), dx = ax / L, dz = az / L;
  PATH.push({ x, z, dx, dz, l: clearance(x, z, dz, -dx), r: clearance(x, z, -dz, dx) });
}
/** tempat hantu boleh muncul & berpatroli: terowongan utama + ruangan yang tidak aman. `yaw` = arah hadap awal */
export const HAUNTED: { x: number; z: number; yaw: number }[] = PATH.filter((_, k) => k % 2 === 0).map((p) => ({ x: p.x, z: p.z, yaw: Math.atan2(p.dx, p.dz) }));
for (const R of ROOM_LIST) if (!R.safe) for (let r = 0; r < R.h; r++) for (let c = 0; c < R.w; c++) HAUNTED.push({ x: R.x0 + 2 + c * 6, z: R.z0 + 2 + r * 6, yaw: 0 });

/** jarak jalan kaki (dalam ubin) dari (x,z) ke semua ubin; -1 = tidak terjangkau, di luar batas, atau pojok miring */
export function distanceField(x: number, z: number, max = Infinity, out = new Int16Array(TX * TZ)): Int16Array {
  out.fill(-1);
  const [si, sj] = tileOf(x, z);
  if (!tileKind(si, sj)) return out;
  const q = [sj * TX + si];
  out[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const a = q[h], d = out[a];
    if (d >= max) break;
    for (const n of [a + 1, a - 1, a + TX, a - TX]) if (tiles[n] && !cuts[n] && out[n] < 0) { out[n] = d + 1; q.push(n); }
  }
  return out;
}

/** garis pandang bebas dinding antara dua titik */
export function canSee(ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
  for (let k = 1; k < n; k++) if (!openAt(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false;
  return true;
}

/** tempat lilin untuk menyalakan ulang lilin: sudut ruangan yang jauh dari pintu + sepanjang dinding terowongan */
export const STANDS: { x: number; z: number }[] = [];
for (const R of ROOM_LIST) {
  const z = R.r > 8 ? R.z1 - 1 : R.z0 + 1;
  STANDS.push({ x: R.x0 + 1, z });
  if (R.w * R.h >= 9) STANDS.push({ x: R.x1 - 1, z });
}
for (let k = 3, last = -9; k < PATH.length - 2; k++) {
  // tiap ±24 m, bergantian di dinding kiri dan kanan, tidak di mulut lorong
  const p = PATH[k], side = STANDS.length % 2 ? 1 : -1, w = side < 0 ? p.l : p.r;
  if (k - last < 8 || w > 3.4) continue;
  last = k;
  STANDS.push({ x: p.x - side * p.dz * (w - 0.75), z: p.z + side * p.dx * (w - 0.75) });
}

/** lempeng bergambar di depan pintu rahasia Perpustakaan, urut: bulan, bintang, matahari, mata */
export const PLATES: { x: number; z: number }[] = [1.5, 4.4, -4.4, -1.5].map((dz) => ({ x: ROOMS.library.x1 - 3.2, z: ROOMS.library.z + dz }));
export const PLATE_R = 0.85;
