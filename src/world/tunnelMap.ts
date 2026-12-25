/**
 * DENAH RUANG BAWAH TANAH (tanpa Three.js: dipakai juga oleh misi, NPC, Worker, dan uji otomatis).
 *
 * Bukan labirin: satu aula besar di tengah, dan semua ruangan seram membuka langsung ke aula itu.
 * Gerbang stasiun di ujung barat aula, gerbang museum di ujung timur.
 * Satu ubin = 2 m; dinding setebal satu ubin memisahkan ruangan.
 */
export const TUNNEL_Y = -40;

export const TILE = 2;
export const TX = 58, TZ = 34;
export const TUNNEL_X0 = -52, TUNNEL_Z0 = -74;
/** tinggi ambang pintu, langit-langit ruangan, dan langit-langit aula */
export const DOOR_H = 3.3, ROOM_H = 5, HALL_H = 7.5;

export type RoomId = 'gate_west' | 'library' | 'prison' | 'clinic' | 'crypt' | 'well' | 'classroom' | 'depot' | 'statues' | 'music' | 'chapel' | 'gate_east';

export interface Room {
  id: RoomId; name: string; nameId: string;
  /** hantu tidak bisa masuk */ safe: boolean;
  /** ubin pertama & jumlah ubin */ i: number; j: number; w: number; h: number;
  /** pusat & batas lantai (meter) */ x: number; z: number; x0: number; z0: number; x1: number; z1: number;
  /** tinggi langit-langit */ top: number;
}

const mk = (id: RoomId, i: number, j: number, w: number, h: number, name: string, nameId: string, safe = false, top = ROOM_H): Room => {
  const x0 = TUNNEL_X0 + i * TILE, z0 = TUNNEL_Z0 + j * TILE, x1 = x0 + w * TILE, z1 = z0 + h * TILE;
  return { id, i, j, w, h, name, nameId, safe, top, x0, z0, x1, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
};

export const ROOMS: Record<RoomId, Room> = {
  // sisi utara aula
  prison: mk('prison', 10, 1, 11, 8, 'PRISON', 'Penjara'),
  music: mk('music', 22, 1, 8, 8, 'MUSIC ROOM', 'Ruang Musik', true),
  crypt: mk('crypt', 31, 1, 11, 8, 'CRYPT', 'Ruang Makam'),
  chapel: mk('chapel', 43, 4, 5, 5, 'CANDLE ROOM', 'Ruang Lilin', true),
  // ujung barat, aula, ujung timur
  classroom: mk('classroom', 1, 10, 8, 8, 'CLASSROOM', 'Ruang Kelas'),
  gate_west: mk('gate_west', 1, 19, 8, 5, 'WEST GATE', 'Gerbang Stasiun', true),
  statues: mk('statues', 10, 10, 38, 14, 'STATUE HALL', 'Aula Patung', false, HALL_H),
  gate_east: mk('gate_east', 49, 10, 8, 5, 'EAST GATE', 'Gerbang Museum', true),
  clinic: mk('clinic', 49, 16, 8, 8, 'CLINIC', 'Klinik'),
  // sisi selatan aula
  library: mk('library', 10, 25, 11, 8, 'OLD LIBRARY', 'Perpustakaan Tua', true),
  well: mk('well', 22, 25, 8, 8, 'THE WELL', 'Ruang Sumur'),
  depot: mk('depot', 34, 25, 14, 5, 'TRAIN DEPOT', 'Depo Kereta'),
};
export const ROOM_LIST: Room[] = Object.values(ROOMS);

/** pintu selebar 4 m menembus dinding; (i,j) = ubin pertama, (dx,dz) = arah menembus dari ruangan `a` ke `b` */
export interface Door { a: RoomId; b: RoomId; i: number; j: number; dx: number; dz: number; /** pusat pintu */ x: number; z: number }
const door = (a: RoomId, b: RoomId, i: number, j: number, dx: number, dz: number): Door =>
  ({ a, b, i, j, dx, dz, x: TUNNEL_X0 + (i + (dx ? 0.5 : 1)) * TILE, z: TUNNEL_Z0 + (j + (dz ? 0.5 : 1)) * TILE });
/** ruangan berhantu selalu punya dua pintu, supaya pemain yang dikejar tidak pernah terjebak */
export const DOORS: Door[] = [
  door('prison', 'statues', 12, 9, 0, 1), door('prison', 'statues', 17, 9, 0, 1), door('prison', 'music', 21, 6, 1, 0),
  door('music', 'statues', 26, 9, 0, 1), door('crypt', 'music', 30, 6, -1, 0),
  door('crypt', 'statues', 33, 9, 0, 1), door('crypt', 'statues', 38, 9, 0, 1), door('chapel', 'statues', 44, 9, 0, 1),
  door('classroom', 'statues', 9, 11, 1, 0), door('classroom', 'statues', 9, 14, 1, 0), door('gate_west', 'statues', 9, 20, 1, 0),
  door('gate_east', 'statues', 48, 12, -1, 0), door('clinic', 'statues', 48, 17, -1, 0), door('clinic', 'statues', 48, 20, -1, 0),
  door('library', 'statues', 12, 24, 0, -1), door('library', 'statues', 17, 24, 0, -1), door('library', 'well', 21, 28, 1, 0),
  door('well', 'statues', 23, 24, 0, -1), door('well', 'statues', 27, 24, 0, -1),
  door('depot', 'statues', 38, 24, 0, -1), door('depot', 'statues', 42, 24, 0, -1),
];

/** dua gerbang di permukaan; (x,z) = pusat bangunan, `ry` = arah hadap pintu (0 = selatan) */
export interface Gate { id: 'west' | 'east'; x: number; z: number; ry: number; label: string; room: Room; /** kaki tangga di bawah tanah */ foot: { x: number; z: number; ry: number } }
export const GATES: Record<'west' | 'east', Gate> = {
  west: { id: 'west', x: -69.6, z: -28.7, ry: -Math.PI / 2, label: 'Tunnel gate (station)', room: ROOMS.gate_west, foot: { x: ROOMS.gate_west.x0, z: ROOMS.gate_west.z, ry: Math.PI / 2 } },
  east: { id: 'east', x: 95.2, z: -83, ry: 0, label: 'Tunnel gate (museum)', room: ROOMS.gate_east, foot: { x: ROOMS.gate_east.x1, z: ROOMS.gate_east.z, ry: -Math.PI / 2 } },
};

// ================= UBIN =================
/** 0 = dinding, 1 = pintu, 2 = ruangan */
const tiles = new Uint8Array(TX * TZ);
/** ubin yang boleh diinjak hantu: semua lantai kecuali ruang aman dan pintunya */
const haunted = new Uint8Array(TX * TZ);
for (const R of ROOM_LIST) for (let j = R.j; j < R.j + R.h; j++) for (let i = R.i; i < R.i + R.w; i++) {
  if (tiles[j * TX + i]) throw new Error(`ruangan ${R.id} bertumpuk`);
  tiles[j * TX + i] = 2;
  haunted[j * TX + i] = R.safe ? 0 : 1;
}
for (const d of DOORS) for (const k of [0, 1]) {
  const t = (d.j + (d.dx ? k : 0)) * TX + d.i + (d.dz ? k : 0);
  tiles[t] = 1;
  haunted[t] = ROOMS[d.a].safe || ROOMS[d.b].safe ? 0 : 1;
}

export const tileKind = (i: number, j: number): number => (i < 0 || j < 0 || i >= TX || j >= TZ ? 0 : tiles[j * TX + i]);
export const tileOf = (x: number, z: number): [number, number] => [Math.floor((x - TUNNEL_X0) / TILE), Math.floor((z - TUNNEL_Z0) / TILE)];
export const tileX = (i: number): number => TUNNEL_X0 + (i + 0.5) * TILE;
export const tileZ = (j: number): number => TUNNEL_Z0 + (j + 0.5) * TILE;
export const openAt = (x: number, z: number): boolean => tileKind(...tileOf(x, z)) > 0;
/** hantu bisa berada di (x,z) */
export function hauntedAt(x: number, z: number): boolean {
  const [i, j] = tileOf(x, z);
  return tileKind(i, j) > 0 && haunted[j * TX + i] === 1;
}

export function roomAt(x: number, z: number): Room | null {
  return ROOM_LIST.find((R) => x > R.x0 - 0.5 && x < R.x1 + 0.5 && z > R.z0 - 0.5 && z < R.z1 + 0.5) ?? null;
}
/**
 * Nomor bagian peta jelajah: satu per ruangan (pintu ke aula ikut aula).
 * Mulai dari 528 supaya tidak tercampur dengan catatan labirin lama (0–526) di progres pemain.
 */
export function cellOf(x: number, z: number): number {
  let best = 0, bd = Infinity;
  ROOM_LIST.forEach((R, k) => {
    const d = Math.hypot(Math.max(R.x0 - x, 0, x - R.x1), Math.max(R.z0 - z, 0, z - R.z1)) - (R.id === 'statues' ? 0.1 : 0);
    if (d < bd) { bd = d; best = k; }
  });
  return 528 + best;
}

/** jarak jalan kaki (dalam ubin) dari (x,z) ke semua ubin; -1 = tidak terjangkau. `ghost` = hanya lewat ubin yang boleh diinjak hantu */
export function distanceField(x: number, z: number, ghost = false, out = new Int16Array(TX * TZ)): Int16Array {
  out.fill(-1);
  const [si, sj] = tileOf(x, z), pass = ghost ? haunted : tiles;
  if (!tileKind(si, sj) || !pass[sj * TX + si]) return out;
  const q = [sj * TX + si];
  out[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const a = q[h], d = out[a];
    for (const n of [a + 1, a - 1, a + TX, a - TX]) if (pass[n] && out[n] < 0) { out[n] = d + 1; q.push(n); }
  }
  return out;
}

/** garis lurus bebas dinding antara dua titik; `ghost` = juga tidak melewati ruang aman */
export function canSee(ax: number, az: number, bx: number, bz: number, ghost = false): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5), ok = ghost ? hauntedAt : openAt;
  for (let k = 1; k < n; k++) if (!ok(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false;
  return true;
}

const H = ROOMS.statues;
/** tempat lilin untuk menyalakan ulang lilin: sudut tiap ruangan + di antara pilar aula */
export const STANDS: { x: number; z: number }[] = [];
for (const R of ROOM_LIST) {
  if (R === H) continue;
  STANDS.push({ x: R.x0 + 1, z: R.z0 + 1 });
  if (R.w * R.h >= 64) STANDS.push({ x: R.x1 - 1, z: R.z1 - 1 });
}
for (const [dx, s] of [[-27.5, -1], [-5.5, -1], [16.5, -1], [-16.5, 1], [5.5, 1], [27.5, 1]]) STANDS.push({ x: H.x + dx, z: H.z + s * 7 });

/** titik tempat hantu muncul dan berkeliling */
export const HAUNT_SPOTS: { x: number; z: number }[] = ROOM_LIST.filter((R) => !R.safe && R !== H).map((R) => ({ x: R.x, z: R.z }));
for (let dx = -33; dx <= 33; dx += 11) for (const dz of [-10.5, 0, 10.5]) HAUNT_SPOTS.push({ x: H.x + dx, z: H.z + dz });
