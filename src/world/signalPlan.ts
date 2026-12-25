/** TIMUR: sumbu gang utara–selatan kampung, tinggi lantai (di atas atap rumah satu lantai) */
export const EAST = { x0: 56, x: 126, h: 7.6, z: [-36, 0, 38] as const, r: 12, ramp: 48 };

/**
 * LAMPU LALU LINTAS di setiap perempatan & pertigaan. Lengan jalan mendapat hijau SATU PER SATU,
 * jadi arus yang berbelok tidak pernah berpotongan. Lengan yang kosong dilewati.
 *
 * Arah masuk (`arm`) = arah laju kendaraan: 0 timur, 1 selatan, 2 barat, 3 utara.
 */
export interface Junction {
  x: number; z: number; y: number; arms: number[];
  /** jarak garis henti dari titik tengah (m), per arah masuk */
  r: number[];
  /** geseran tiang ke kiri jalan bila bukan jarak biasa, per arah masuk */
  side?: Record<number, number>;
}
/** titik (x,z) berada di antara garis-garis henti? */
export const inJunction = (j: Junction, x: number, z: number): boolean => x > j.x - j.r[0] && x < j.x + j.r[2] && z > j.z - j.r[1] && z < j.z + j.r[3];
export const HX = [1, 0, -1, 0], HZ = [0, 1, 0, -1];
export const armOf = (dx: number, dz: number): number => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 0 : 2) : dz > 0 ? 1 : 3);

const J = (x: number, z: number, arms: number[], o: { y?: number; r?: number; at?: Record<number, number>; side?: Record<number, number> } = {}): Junction =>
  ({ x, z, y: o.y ?? 0, arms, r: [0, 1, 2, 3].map((a) => o.at?.[a] ?? o.r ?? 6.2), side: o.side });
export const JUNCTIONS: Junction[] = [
  // perempatan
  J(-56, 0, [0, 1, 2, 3]), J(48, 0, [0, 1, 2, 3]), 
  J(0, -36, [0, 1, 2, 3], { at: { 1: 4.9 }, side: { 1: 5.7 } }), // tiang utara di luar pagar jembatan Park Road
  // pertigaan
  J(-56, -36, [0, 2, 3], { at: { 0: 9.4 } }), // garis henti barat dimundurkan: mulut Jembatan Merah harus bebas
  J(48, -36, [0, 2, 3]), J(-56, 38, [0, 1, 2]), J(0, 38, [0, 1, 2]), J(48, 38, [0, 1, 2]),
  // simpang tiga di atas Kampung Warga
  J(EAST.x, 0, [0, 1, 3], { y: EAST.h, r: 9 }),
];

export type Light = 'g' | 'y' | 'r';
const GREEN_MIN = 4, GREEN_MAX = 9, YELLOW = 1.6, CLEAR = 0.8;

export class Signal {
  private i = 0;
  private t = 0;
  private phase: Light = 'g';
  readonly j: Junction;
  constructor(j: Junction) { this.j = j; this.i = Math.abs(Math.round(j.x + j.z)) % j.arms.length; }
  light(arm: number): Light { return this.j.arms[this.i] === arm ? this.phase : 'r'; }
  /** `want[arm]` = ada kendaraan menunggu; `busy` = masih ada kendaraan di dalam persimpangan */
  update(dt: number, want: boolean[], busy: boolean): void {
    this.t += dt;
    const { arms } = this.j, now = arms[this.i];
    if (this.phase === 'g') {
      if (this.t > GREEN_MIN && arms.some((a) => a !== now && want[a]) && (!want[now] || this.t > GREEN_MAX)) this.set('y');
    } else if (this.phase === 'y') { if (this.t > YELLOW) this.set('r'); } else if (this.t > CLEAR && !busy) {
      for (let k = 1; k <= arms.length; k++) {
        const n = (this.i + k) % arms.length;
        if (want[arms[n]] || k === arms.length) { this.i = k === arms.length ? (this.i + 1) % arms.length : n; break; }
      }
      this.set('g');
    }
  }
  private set(p: Light): void { this.phase = p; this.t = 0; }
}

