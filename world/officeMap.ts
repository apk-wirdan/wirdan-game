/**
 * Denah gedung Distrik Kafe & Kantor yang bisa dimasuki dan dipanjat sampai atap.
 * Tanpa Three.js supaya bisa dipakai juga oleh data misi, NPC, dan tes.
 *
 * Koordinat lokal: pintu di sisi +z, x ke kiri bila menghadap keluar gedung; tangga di sepanjang dinding belakang (−z).
 */
export type OfficeId = 'kopi' | 'tech' | 'bank' | 'hotel' | 'cowork';
export interface Office {
  id: OfficeId; name: string;
  x: number; z: number; w: number; d: number; face: 's' | 'n' | 'e' | 'w';
  /** tinggi antar lantai & jumlah lantai (atap = lantai ke-`levels`) */
  H: number; levels: number;
  /** panjang mendatar satu tangga */
  run: number;
  /** lift: titik berdiri di depan pintunya */
  lift?: { x: number; z: number };
}

export const OFFICES: Record<OfficeId, Office> = {
  kopi: { id: 'kopi', name: 'Kopi Corner', x: 62, z: -9.3, w: 10, d: 8, face: 'w', H: 5, levels: 1, run: 6.9 },
  tech: { id: 'tech', name: 'Tech Hub', x: 82, z: -12, w: 14, d: 14, face: 'w', H: 4, levels: 7, run: 8, lift: { x: 4.6, z: 1.8 } },
  bank: { id: 'bank', name: 'City Bank', x: 68, z: 18, w: 14, d: 12, face: 'w', H: 4, levels: 3, run: 8 },
  hotel: { id: 'hotel', name: 'Grand Hotel', x: 92, z: 11, w: 10, d: 10, face: 'w', H: 4, levels: 4, run: 6.5, lift: { x: 2.7, z: 1.3 } },
  cowork: { id: 'cowork', name: 'Co-working', x: 84, z: -60, w: 12, d: 10, face: 's', H: 4, levels: 2, run: 8 },
};

/** tebal dinding, lebar tangga */
export const WALL = 0.25, STAIR_W = 1.5;
export const faceYaw: Record<Office['face'], number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };

/** koordinat lokal → dunia [x, z] */
export function toWorld(o: Office, lx: number, lz: number): [number, number] {
  const [dx, dz] = o.face === 's' ? [lx, lz] : o.face === 'n' ? [-lx, -lz] : o.face === 'e' ? [lz, -lx] : [-lz, lx];
  return [o.x + dx, o.z + dz];
}
/** titik di lantai ke-`level` (0 = dasar): [x, z, y] */
export const spotIn = (id: OfficeId, level: number, lx: number, lz: number): [number, number, number] => {
  const o = OFFICES[id];
  return [...toWorld(o, lx, lz), level * o.H + (level ? 0 : 0.04)];
};
/** arah hadap dunia untuk arah lokal `ry` (0 = menghadap pintu) */
export const yawIn = (id: OfficeId, ry = 0): number => faceYaw[OFFICES[id].face] + ry;

export const levelName = (o: Office, level: number): string => (level >= o.levels ? 'Rooftop · Atap' : `Floor ${level + 1} · Lantai ${level + 1}`);

/** gedung & lantai tempat titik ini berada; `y` = tinggi telapak kaki */
export function officeAt(x: number, y: number, z: number): { o: Office; level: number } | null {
  if (y < -1) return null;
  for (const o of Object.values(OFFICES)) {
    const side = o.face === 'e' || o.face === 'w', hx = (side ? o.d : o.w) / 2, hz = (side ? o.w : o.d) / 2;
    if (Math.abs(x - o.x) < hx && Math.abs(z - o.z) < hz && y < o.levels * o.H + 6) return { o, level: Math.min(o.levels, Math.floor((y + 0.6) / o.H)) };
  }
  return null;
}
