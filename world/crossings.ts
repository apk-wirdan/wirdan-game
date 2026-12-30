import { HX, HZ, JUNCTIONS } from './signalPlan';

/**
 * PENYEBERANGAN PEJALAN KAKI: letak semua zebra cross dan lampu penyeberangannya (berkas murni data, dipakai kota, lalu lintas, dan alat uji).
 * `alongX` = jalannya membujur timur–barat. Kendaraan berhenti bila ada pemain yang menyeberang di zebra.
 */
export interface Crossing {
  x: number; z: number; alongX: boolean;
  /** setengah lebar jalan & setengah lebar zebra (searah jalan) */
  road: number; w: number;
  /** zebra di mulut persimpangan: lengan lampu lalu lintasnya */
  arm?: number; j?: number;
}

const mid = (x: number, z: number, alongX: boolean, road = 4): Crossing => ({ x, z, alongX, road, w: 1.5 });

/** di mulut persimpangan, antara garis henti dan jalan yang memotong (kecuali yang ujungnya pagar jembatan Park Road) */
const atJunctions: Crossing[] = JUNCTIONS.flatMap((j, i) => (j.y > 1 ? [] : j.arms.filter((a) => j.r[a] > 6 && !(j.x === 0 && j.z === -36 && HX[a])).map((arm) => (
  { x: j.x - HX[arm] * 5.05, z: j.z - HZ[arm] * 5.05, alongX: HX[arm] !== 0, road: 4, w: 0.8, arm, j: i }))));

export const CROSSINGS: Crossing[] = [
  // sekitar bundaran
  mid(0, -16, false), mid(0, 16, false), mid(-16, 0, true), mid(16, 0, true),
  // di tengah ruas jalan
  mid(33, 0, true), mid(-36, 38, true), mid(24, 38, true), mid(-28, -36, true), mid(24, -36, true), mid(-80, -36, true),
  mid(-56, -18, false), mid(-56, 19, false), mid(48, -18, false), mid(48, 19, false), mid(0, -72, false),
  ...atJunctions,
];

/** titik (x,z) ada di atas zebra (sedikit dilebihkan ke tepi trotoar) */
export const onCrossing = (c: Crossing, x: number, z: number, side = 0.5, len = 0.2): boolean => {
  const a = Math.abs(c.alongX ? x - c.x : z - c.z), o = Math.abs(c.alongX ? z - c.z : x - c.x);
  return a < c.w + len && o < c.road + side;
};

export interface CrossingPost {
  x: number; z: number;
  /** arah hadap lampu kendaraan (melawan arah datang) */ ry: number;
  /** arah hadap lampu orang (ke seberang jalan) */ face: number;
  /** arah dari tiang ke zebra, sejajar jalan */ ax: number; az: number;
  /** menumpang di tiang lampu lalu lintas */ high?: boolean;
}
/** tiang lampu penyeberangan: satu di kiri jalan untuk tiap arah datang, jadi tiap ujung zebra punya satu */
export function crossingPosts(c: Crossing): CrossingPost[] {
  const side = c.road + 0.7;
  return [1, -1].map((f): CrossingPost => {
    // f = arah laju kendaraan; kiri arah laju = (hz, -hx)
    const hx = c.alongX ? f : 0, hz = c.alongX ? 0 : f, ry = Math.atan2(-hx, -hz), face = Math.atan2(-hz, hx);
    const j = c.j === undefined ? null : JUNCTIONS[c.j];
    if (j && HX[c.arm!] === hx && HZ[c.arm!] === hz) {
      const l = j.side?.[c.arm!] ?? 4.7, r = j.r[c.arm!] + 0.3; // sama dengan letak tiang di junctions.ts
      return { x: j.x - hx * r + hz * l, z: j.z - hz * r - hx * l, ry, face, ax: hx, az: hz, high: true };
    }
    const back = j ? -(c.w + 0.5) : c.w + 0.5, a = j ? -1 : 1; // di simpang, tiangnya sesudah zebra supaya sudut jalan tetap lapang
    return { x: c.x - hx * back + hz * side, z: c.z - hz * back - hx * side, ry, face, ax: hx * a, az: hz * a };
  });
}
