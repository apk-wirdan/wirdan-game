/**
 * DENAH TROWONGAN BAWAH TANAH (tanpa Three.js: dipakai juga oleh misi, NPC, Worker, dan uji otomatis).
 *
 * TIGA AULA BESAR berderet dari gerbang stasiun ke gerbang museum: Aula Ritual, Balai Manekin, dan Aula Cermin.
 * Ruangan misi menempel di sisi utara dan selatan aula; pintunya langsung terbuka ke aula. Tiga ruangan rahasia
 * terkunci sampai teka-tekinya terpecahkan. Denahnya sama untuk semua pemain.
 * Ruangan memakai sel 6 m = 2 ubin (4 m) + 1 ubin batas (2 m).
 */
export const TUNNEL_Y = -40;

export const TILE = 2;
export const COLS = 31, ROWS = 14;
export const TX = COLS * 3 + 1, TZ = ROWS * 3 + 1;
export const TUNNEL_X0 = -88, TUNNEL_Z0 = -99;
/** tinggi ambang pintu, langit-langit ruangan, dan langit-langit aula */
export const CORRIDOR_H = 3.8, ROOM_H = 5, HALL_H = 7.6;

export type RoomId = 'gate_west' | 'library' | 'prison' | 'clinic' | 'crypt' | 'well' | 'classroom' | 'depot' | 'statues' | 'music' | 'chapel' | 'gate_east' | HallId | SecretId;
export type HallId = 'ritual' | 'mannequins' | 'mirrors';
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
  gate_west: mk('gate_west', 1, 6, 3, 2, 'WEST GATE', 'Gerbang Stasiun', true),
  // tiga aula besar
  ritual: mk('ritual', 4, 4, 8, 6, 'RITUAL HALL', 'Aula Ritual'),
  mannequins: mk('mannequins', 12, 4, 8, 6, 'HALL OF MANNEQUINS', 'Balai Manekin'),
  mirrors: mk('mirrors', 20, 4, 9, 6, 'HALL OF MIRRORS', 'Aula Cermin'),
  // sisi utara
  prison: mk('prison', 4, 1, 4, 3, 'PRISON', 'Penjara'),
  crypt: mk('crypt', 9, 1, 4, 3, 'CRYPT', 'Ruang Makam'),
  classroom: mk('classroom', 16, 1, 3, 3, 'CLASSROOM', 'Ruang Kelas'),
  well: mk('well', 20, 1, 3, 3, 'THE WELL', 'Ruang Sumur'),
  music: mk('music', 24, 1, 3, 3, 'MUSIC ROOM', 'Ruang Musik', true),
  // sisi selatan
  library: mk('library', 2, 10, 4, 3, 'OLD LIBRARY', 'Perpustakaan Tua', true),
  clinic: mk('clinic', 9, 10, 3, 3, 'CLINIC', 'Klinik'),
  chapel: mk('chapel', 13, 10, 2, 2, 'CANDLE ROOM', 'Ruang Lilin', true),
  depot: mk('depot', 18, 10, 5, 2, 'TRAIN DEPOT', 'Depo Kereta'),
  statues: mk('statues', 24, 10, 3, 3, 'STATUE HALL', 'Aula Patung'),
  gate_east: mk('gate_east', 29, 6, 2, 2, 'EAST GATE', 'Gerbang Museum', true),
  // ruangan rahasia
  study: mk('study', 6, 10, 2, 2, 'SECRET STUDY', 'Ruang Kerja Rahasia', true),
  vault: mk('vault', 13, 1, 2, 2, 'HIDDEN VAULT', 'Brankas Tersembunyi', true),
  watchroom: mk('watchroom', 15, 10, 2, 2, "WATCHMAN'S ROOM", 'Kamar Penjaga Malam', true),
};
export const ROOM_LIST: Room[] = Object.values(ROOMS);
export const HALLS: Room[] = [ROOMS.ritual, ROOMS.mannequins, ROOMS.mirrors];
export const isHall = (R: Room): boolean => HALLS.includes(R);
export const heightOf = (R: Room): number => (isHall(R) ? HALL_H : ROOM_H);

/** dua gerbang di permukaan; (x,z) = pusat bangunan, `ry` = arah hadap pintu (0 = selatan) */
export interface Gate { id: 'west' | 'east'; x: number; z: number; ry: number; label: string; room: Room; /** kaki tangga di bawah tanah */ foot: { x: number; z: number; ry: number } }
export const GATES: Record<'west' | 'east', Gate> = {
  west: { id: 'west', x: -69.6, z: -28.7, ry: -Math.PI / 2, label: 'Tunnel gate (station)', room: ROOMS.gate_west, foot: { x: ROOMS.gate_west.x0, z: ROOMS.gate_west.z, ry: Math.PI / 2 } },
  east: { id: 'east', x: 95.2, z: -83, ry: 0, label: 'Tunnel gate (museum)', room: ROOMS.gate_east, foot: { x: ROOMS.gate_east.x1, z: ROOMS.gate_east.z, ry: -Math.PI / 2 } },
};

// ================= PINTU =================
/** 0 = dinding, 1 = lorong & ambang pintu, 2 = ruangan */
const tiles = new Uint8Array(TX * TZ);
/** ubin batu di sekeliling ruangan */
const ring = new Uint8Array(TX * TZ);
for (const R of ROOM_LIST) for (let j = 3 * R.r; j <= 3 * (R.r + R.h); j++) for (let i = 3 * R.c; i <= 3 * (R.c + R.w); i++) {
  const edge = i === 3 * R.c || i === 3 * (R.c + R.w) || j === 3 * R.r || j === 3 * (R.r + R.h);
  if (edge ? tiles[j * TX + i] : tiles[j * TX + i] || ring[j * TX + i]) throw new Error(`ruangan ${R.id} bertumpuk`);
  if (edge) ring[j * TX + i] = 1; else tiles[j * TX + i] = 2;
}
/** pintu ruangan: titik di ambangnya dan arah ke dalam ruangan; `from` = aula di seberangnya */
export interface Door { room: Room; from: Room; x: number; z: number; dx: number; dz: number }
type Side = 'n' | 's' | 'e' | 'w';
/** pintu selebar 2 ubin di sisi `side`, di kolom/baris sel `k` */
const openDoor = (room: Room, side: Side, k: number): Omit<Door, 'from'> => {
  const across = side === 'n' || side === 's', line = side === 'n' ? 3 * room.r : side === 's' ? 3 * (room.r + room.h) : side === 'w' ? 3 * room.c : 3 * (room.c + room.w);
  for (const o of [1, 2]) tiles[across ? line * TX + 3 * k + o : (3 * k + o) * TX + line] = 1;
  const a = 6 * k + 4, b = (line + 0.5) * TILE;
  return { room, x: TUNNEL_X0 + (across ? a : b), z: TUNNEL_Z0 + (across ? b : a), dx: side === 'w' ? 1 : side === 'e' ? -1 : 0, dz: side === 'n' ? 1 : side === 's' ? -1 : 0 };
};

/** ruangan rahasia: pintunya batu yang turun setelah teka-teki di ruangan `host` terpecahkan. `x,z` = tengah pintu, dilihat dari host ke arah +X */
export interface Secret { id: SecretId; host: Room; room: Room; x: number; z: number }
const secret = (id: SecretId, host: Room, row: number): Secret => { const d = openDoor(host, 'e', row); return { id, host, room: ROOMS[id], x: d.x, z: d.z }; };
export const SECRETS: Record<SecretId, Secret> = {
  study: secret('study', ROOMS.library, 11),
  vault: secret('vault', ROOMS.crypt, 2),
  watchroom: secret('watchroom', ROOMS.chapel, 10),
};

// ================= PINTU AULA & BENDA BESAR =================
/** tiap ruangan punya minimal dua pintu (kecuali Ruang Lilin dan gerbang), jadi tidak ada jalan buntu */
export const DOORS: Door[] = ([
  ['gate_west', 'e', 6, 'ritual'], ['gate_west', 'e', 7, 'ritual'], ['gate_east', 'w', 6, 'mirrors'], ['gate_east', 'w', 7, 'mirrors'],
  ['mannequins', 'w', 5, 'ritual'], ['mannequins', 'w', 8, 'ritual'], ['mirrors', 'w', 5, 'mannequins'], ['mirrors', 'w', 8, 'mannequins'],
  ['prison', 's', 4, 'ritual'], ['prison', 's', 7, 'ritual'], ['crypt', 's', 9, 'ritual'], ['crypt', 's', 12, 'mannequins'],
  ['classroom', 's', 16, 'mannequins'], ['classroom', 's', 18, 'mannequins'], ['well', 's', 20, 'mirrors'], ['well', 's', 22, 'mirrors'],
  ['music', 's', 24, 'mirrors'], ['music', 's', 26, 'mirrors'],
  ['library', 'n', 4, 'ritual'], ['library', 'n', 5, 'ritual'], ['clinic', 'n', 9, 'ritual'], ['clinic', 'n', 11, 'ritual'], ['chapel', 'n', 13, 'mannequins'],
  ['depot', 'n', 18, 'mannequins'], ['depot', 'n', 21, 'mirrors'], ['statues', 'n', 24, 'mirrors'], ['statues', 'n', 26, 'mirrors'],
] as [RoomId, Side, number, HallId][]).map(([id, side, k, from]) => ({ ...openDoor(ROOMS[id], side, k), from: ROOMS[from] }));

/** benda berdiri di aula: (x,z) = tengah ubin, `yaw` = arah hadap */
export interface Prop { x: number; z: number; yaw: number }
const ring8 = (R: Room, n: number, r: number, turn = 0): Prop[] => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * Math.PI * 2 + turn;
  return { x: R.x + Math.sin(a) * r, z: R.z + Math.cos(a) * r, yaw: a + Math.PI };
});
/** AULA RITUAL: altar di pusat, sosok berjubah mengelilinginya, tungku api, dan batu berdiri bersimbol */
export const ALTAR = { x: ROOMS.ritual.x, z: ROOMS.ritual.z };
export const CULTISTS = ring8(ROOMS.ritual, 10, 7.2, Math.PI / 10);
export const BRAZIERS: Prop[] = [[-11, -8], [11, -8], [-11, 8], [11, 8]].map(([x, z]) => ({ x: ALTAR.x + x, z: ALTAR.z + z, yaw: 0 }));
export const MONOLITHS: Prop[] = [[-16, -4], [-16, 4], [16, -4], [16, 4], [-5, -13], [5, -13], [-5, 13], [5, 13]].map(([x, z]) => ({ x: ALTAR.x + x, z: ALTAR.z + z, yaw: Math.atan2(-x, -z) }));
/** BALAI MANEKIN: podium berderet di empat baris, menghadap lorong tengah; satu patung raksasa di pusatnya */
export const GIANT = { x: ROOMS.mannequins.x, z: ROOMS.mannequins.z };
export const PODIUMS: Prop[] = [-10, -4, 4, 10].flatMap((z) => [-18, -12, -6, 0, 6, 12, 18].filter((x) => x || Math.abs(z) > 4).map((x) => ({ x: GIANT.x + x, z: GIANT.z + z, yaw: z < 0 ? 0 : Math.PI })));
/** AULA CERMIN: dua baris cermin tinggi dua sisi, dan cermin di dinding utara & selatan di antara pintu */
export const MIRROR_ROWS = [-6, 6].map((z) => ROOMS.mirrors.z + z);
export const MIRROR_X = [-19, -15, -11, -7, -3, 3, 7, 11, 15, 19].map((x) => ROOMS.mirrors.x + x);
const cellX = (k: number) => TUNNEL_X0 + (3 * k + 2) * TILE;
export const WALL_MIRRORS = { north: [21, 23, 25, 27, 28].map(cellX), south: [20, 22, 23, 25, 27, 28].map(cellX) };

/** ubin yang tertutup benda besar: panah misi dan hantu mengitarinya */
const blocked = new Uint8Array(TX * TZ);
for (const p of [ALTAR, { x: ALTAR.x - 2, z: ALTAR.z }, { x: ALTAR.x + 2, z: ALTAR.z }, ...CULTISTS, ...BRAZIERS, ...MONOLITHS, ...PODIUMS,
  ...[-2, 0, 2].flatMap((x) => [-2, 0, 2].map((z) => ({ x: GIANT.x + x, z: GIANT.z + z }))), ...MIRROR_ROWS.flatMap((z) => MIRROR_X.map((x) => ({ x, z })))]) {
  blocked[Math.floor((p.z - TUNNEL_Z0) / TILE) * TX + Math.floor((p.x - TUNNEL_X0) / TILE)] = 1;
}
export const isBlocked = (i: number, j: number): boolean => blocked[j * TX + i] === 1;

export const tileKind = (i: number, j: number): number => (i < 0 || j < 0 || i >= TX || j >= TZ ? 0 : tiles[j * TX + i]);
export const tileOf = (x: number, z: number): [number, number] => [Math.floor((x - TUNNEL_X0) / TILE), Math.floor((z - TUNNEL_Z0) / TILE)];
export const tileX = (i: number): number => TUNNEL_X0 + (i + 0.5) * TILE;
export const tileZ = (j: number): number => TUNNEL_Z0 + (j + 0.5) * TILE;
export const openAt = (x: number, z: number): boolean => tileKind(...tileOf(x, z)) > 0;

export function roomAt(x: number, z: number): Room | null {
  return ROOM_LIST.find((R) => x > R.x0 - 0.5 && x < R.x1 + 0.5 && z > R.z0 - 0.5 && z < R.z1 + 0.5) ?? null;
}
/** sel denah di (x,z), untuk peta jelajah */
export function cellOf(x: number, z: number): number {
  const c = Math.min(COLS - 1, Math.max(0, Math.floor((x - TUNNEL_X0 - 1) / 6))), r = Math.min(ROWS - 1, Math.max(0, Math.floor((z - TUNNEL_Z0 - 1) / 6)));
  return r * COLS + c;
}

/** tempat hantu boleh muncul & berpatroli: aula dan ruangan yang tidak aman. `yaw` = arah hadap awal */
export const HAUNTED: { x: number; z: number; yaw: number }[] = [];
for (const R of ROOM_LIST) if (!R.safe) for (let r = 0; r < R.h; r++) for (let c = 0; c < R.w; c++) {
  const x = R.x0 + 1 + c * 6, z = R.z0 + 1 + r * 6;
  if (!isBlocked(...tileOf(x, z))) HAUNTED.push({ x, z, yaw: 0 });
}

/** jarak jalan kaki (dalam ubin) dari (x,z) ke semua ubin; -1 = tidak terjangkau, di luar batas, atau tertutup benda besar */
export function distanceField(x: number, z: number, max = Infinity, out = new Int16Array(TX * TZ)): Int16Array {
  out.fill(-1);
  const [si, sj] = tileOf(x, z);
  if (!tileKind(si, sj)) return out;
  const q = [sj * TX + si];
  out[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const a = q[h], d = out[a];
    if (d >= max) break;
    for (const n of [a + 1, a - 1, a + TX, a - TX]) if (tiles[n] && !blocked[n] && out[n] < 0) { out[n] = d + 1; q.push(n); }
  }
  return out;
}

/** garis pandang bebas dinding antara dua titik */
export function canSee(ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
  for (let k = 1; k < n; k++) if (!openAt(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false;
  return true;
}

/** bisa dilewati lurus dari a ke b tanpa menyenggol dinding atau benda besar (selebar badan pemain) */
export function walkable(ax: number, az: number, bx: number, bz: number): boolean {
  const L = Math.hypot(bx - ax, bz - az) || 1, sx = ((bz - az) / L) * 0.5, sz = (-(bx - ax) / L) * 0.5, n = Math.ceil(L / 0.4);
  for (let k = 1; k <= n; k++) for (const e of [-1, 1]) {
    const x = ax + ((bx - ax) * k) / n + e * sx, z = az + ((bz - az) * k) / n + e * sz;
    if (!openAt(x, z) || isBlocked(...tileOf(x, z))) return false;
  }
  return true;
}

/** tempat lilin untuk menyalakan ulang lilin: sudut ruangan yang jauh dari pintu, dan dinding utara & selatan aula di antara pintu */
export const STANDS: { x: number; z: number }[] = [];
for (const R of ROOM_LIST) {
  if (isHall(R)) {
    for (const k of [R.c + 2, R.c + R.w / 2 | 0, R.c + R.w - 2]) for (const z of [R.z0 + 1, R.z1 - 1]) STANDS.push({ x: tileX(3 * k), z });
    continue;
  }
  const z = R.r > 8 ? R.z1 - 1 : R.z0 + 1;
  STANDS.push({ x: R.x0 + 1, z });
  if (R.w * R.h >= 9) STANDS.push({ x: R.x1 - 1, z });
}

/** lempeng bergambar di depan pintu rahasia Perpustakaan, urut: bulan, bintang, matahari, mata */
export const PLATES: { x: number; z: number }[] = [1.5, 4.4, -4.4, -1.5].map((dz) => ({ x: ROOMS.library.x1 - 3.2, z: ROOMS.library.z + dz }));
export const PLATE_R = 0.85;
