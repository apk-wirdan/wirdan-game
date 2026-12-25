import * as THREE from 'three';
import { GEO, trs } from '../engine/builder';
import type { WestCtx } from './westside';

/**
 * JALAN LAYANG penyambung jalan buntu:
 *  - TIMUR (Kampung Warga): ujung Canal Road, Main Street, dan Sea Road naik lalu bertemu di atas
 *    gang utara–selatan kampung (simpang tiga di tengah).
 *  - BARAT (Kebun Binatang & Taman Bunga): ujung Main Street dan Sea Road disambung jembatan melengkung.
 * Rumah, kandang, dan taman di bawahnya tetap bisa dilewati pejalan kaki.
 *
 * `s` = jarak (m) dari awal rute; `o` = geser ke KANAN arah rute.
 */
interface Piece { len: number; k: number }
export interface RoutePoint { x: number; z: number; y: number; tx: number; tz: number }

/** tanjakan dengan lengkung halus di kedua ujungnya */
const ease = (t: number): number => {
  const w = 0.14;
  t = Math.min(1, Math.max(0, t));
  if (t < w) return (t * t) / (2 * w * (1 - w));
  if (t > 1 - w) return 1 - ((1 - t) * (1 - t)) / (2 * w * (1 - w));
  return (t - w / 2) / (1 - w);
};
const range = (a: number, b: number, step = 2): number[] => {
  const n = Math.max(1, Math.ceil((b - a) / step - 1e-6));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
};

export class Route {
  readonly len: number;
  /** `h0` = arah awal (0 = timur, π/2 = selatan); `down` 0 = ujungnya tetap tinggi */
  constructor(private x0: number, private z0: number, private h0: number, private pieces: Piece[], readonly h: number, readonly up: number, readonly down: number) {
    this.len = pieces.reduce((n, p) => n + p.len, 0);
  }
  at(s: number): RoutePoint {
    const y = 0.05 + (this.h - 0.05) * Math.min(ease(s / this.up), this.down ? ease((this.len - s) / this.down) : 1);
    let x = this.x0, z = this.z0, h = this.h0, left = s;
    for (const [i, p] of this.pieces.entries()) {
      const d = i === this.pieces.length - 1 ? left : Math.min(left, p.len), h1 = h + p.k * d;
      if (p.k) { x += (Math.sin(h1) - Math.sin(h)) / p.k; z += (Math.cos(h) - Math.cos(h1)) / p.k; } else { x += Math.cos(h) * d; z += Math.sin(h) * d; }
      h = h1; left -= d;
      if (left <= 0) break;
    }
    return { x, z, y, tx: Math.cos(h), tz: Math.sin(h) };
  }
  /** garis tengah [x, z, y] untuk jalur kendaraan */
  path(s0 = 0, s1 = this.len): [number, number, number][] { return range(s0, s1).map((s) => { const p = this.at(s); return [p.x, p.z, p.y]; }); }
}

const Q = Math.PI / 2;
/** TIMUR: sumbu gang utara–selatan kampung, tinggi lantai (di atas atap rumah satu lantai) */
export const EAST = { x0: 56, x: 126, h: 7.6, z: [-36, 0, 38] as const, r: 12, ramp: 48 };
const EL = EAST.x - EAST.r - EAST.x0;
export const eastRing = new Route(EAST.x0, EAST.z[0], 0, [
  { len: EL, k: 0 }, { len: EAST.r * Q, k: 1 / EAST.r }, { len: EAST.z[2] - EAST.z[0] - 2 * EAST.r, k: 0 }, { len: EAST.r * Q, k: 1 / EAST.r }, { len: EL, k: 0 },
], EAST.h, EAST.ramp, EAST.ramp);
/** kaki tengah: Main Street sampai tepi jalan layang utama */
export const eastMain = new Route(EAST.x0, 0, 0, [{ len: EAST.x - 3.5 - EAST.x0, k: 0 }], EAST.h, EAST.ramp, 0);
/** jarak s di eastRing untuk titik (x=126, z) di ruas lurus */
const ringS = (z: number) => EL + EAST.r * Q + z - (EAST.z[0] + EAST.r);

/** BARAT: Main Street → melengkung di atas kebun binatang, taman bunga, dan tepi danau → Sea Road */
export const WEST = { x0: -62, xTurn: -104, h: 6.4, r: 19 };
const WL = WEST.x0 - WEST.xTurn;
export const westArc = new Route(WEST.x0, 0, Math.PI, [{ len: WL, k: 0 }, { len: WEST.r * Math.PI, k: -1 / WEST.r }, { len: WL, k: 0 }], WEST.h, WL, WL);

const HALF = 3.5, ROAD = 3.3, T = 0.5;
/** potongan sudut di simpang tiga, supaya kendaraan leluasa berbelok */
const CHAMFER = 4.5;

/** kotak (x0,z0)-(x1,z1) berada di bawah lantai jalan layang timur? (rumah di situ dibuat satu lantai) */
export function underEast(x0: number, z0: number, x1: number, z1: number): boolean {
  const hit = (r: Route) => range(0, r.len, 1).some((s) => { const p = r.at(s), m = HALF + 0.5; return p.x > x0 - m && p.x < x1 + m && p.z > z0 - m && p.z < z1 + m; });
  return hit(eastRing) || hit(eastMain);
}

// ================= JALUR LALU LINTAS =================
type P3 = [number, number, number?];
const J: P3 = [EAST.x, 0, EAST.h];
const mainOut = eastMain.path(0, eastMain.len - 7), toJ = eastRing.path(0, ringS(-10)), fromJ = eastRing.path(ringS(10), eastRing.len);
const rev = (p: P3[]) => [...p].reverse();
/** putaran kendaraan yang memakai jalan layang penyambung (garis tengah; kendaraan memakai lajur kiri) */
export const VIADUCT_LOOPS: P3[][] = [
  [[48, -36], ...toJ, J, ...rev(mainOut), [48, 0]],
  [[48, 0], ...mainOut, J, ...fromJ, [48, 38]],
  [[48, 38], ...rev(eastRing.path()), [48, -36]],
  [[-56, 0], ...westArc.path(), [-56, 38]],
  [[-56, 38], ...rev(westArc.path()), [-56, 0]],
];

export function buildViaducts(ctx: WestCtx): void {
  const { b, signs, rect } = ctx;
  const C = { road: '#5b6270', line: '#f4f1e6', concrete: '#c9c3b5', dark: '#a8a293', yellow: '#e9b824', black: '#2b2a33', pole: '#8d97a0' };
  const ID = new THREE.Matrix4();
  const mesh = (pos: number[], color: string | null, opt: { collide?: boolean; outline?: boolean } = {}) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    if (color) b.add(g, color, ID, opt); else b.addCollider(g, ID);
  };

  const deck = (R: Route, barrier: { left: [number, number][]; right: [number, number][] }, pillars: number[], gates: number[]) => {
    const L = R.len;
    /** balok mengikuti jalan: melintang o0…o1, tinggi y0…y1 relatif permukaan (`floor` = dasarnya di tanah) */
    const sweep = (s0: number, s1: number, o0: number, o1: number, y0: number, y1: number, color: string | null, opt: { collide?: boolean; outline?: boolean; floor?: boolean } = {}) => {
      const pos: number[] = [];
      const ring = range(s0, s1).map((s) => {
        const p = R.at(s), lo = opt.floor ? -0.1 : p.y + y0, hi = Math.max(lo + 0.01, p.y + y1);
        const at = (o: number, y: number) => [p.x - p.tz * o, y, p.z + p.tx * o];
        return [at(o0, lo), at(o0, hi), at(o1, hi), at(o1, lo)];
      });
      const quad = (a: number[], c: number[], d: number[], e: number[]) => pos.push(...a, ...c, ...d, ...a, ...d, ...e);
      for (let i = 1; i < ring.length; i++) for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; quad(ring[i - 1][k], ring[i - 1][j], ring[i][j], ring[i][k]); }
      const a = ring[0], z = ring[ring.length - 1];
      quad(a[3], a[2], a[1], a[0]);
      quad(z[0], z[1], z[2], z[3]);
      mesh(pos, color, opt);
    };
    /** matriks di titik s, geser `o` ke kanan; sumbu X lokal = arah jalan */
    const place = (s: number, o: number, dy: number, sx: number, sy: number, sz: number) => {
      const p = R.at(s);
      return trs(p.x - p.tz * o, p.y + dy, p.z + p.tx * o, Math.atan2(-p.tz, p.tx), sx, sy, sz);
    };

    sweep(0, L, -HALF, HALF, -T, 0, C.concrete, { collide: true });
    for (const [o0, o1] of [[-ROAD, 0], [0, ROAD]]) sweep(0, L, o0, o1, 0, 0.02, C.road, { outline: false });
    for (let s = 3; s < L - 4; s += 6) sweep(s, s + 3, -0.1, 0.1, 0.02, 0.05, C.line, { outline: false });
    // bagian rendah: dinding penuh sampai tanah, supaya tidak ada yang terjepit di kolong tanjakan
    const low = range(0, L, 0.5).filter((s) => R.at(s).y - T < 2.5);
    sweep(0, low.filter((s) => s < R.up).pop()!, -HALF, HALF, 0, -T + 0.01, C.dark, { collide: true, floor: true });
    if (R.down) sweep(low.find((s) => s > L - R.down)!, L, -HALF, HALF, 0, -T + 0.01, C.dark, { collide: true, floor: true });
    // pembatas: beton rendah + jalur kuning; collider sedikit lebih tinggi agar tidak mudah terlompati
    for (const [side, spans] of [[-1, barrier.left], [1, barrier.right]] as const) for (const [s0, s1] of spans) {
      const o0 = side < 0 ? -HALF : ROAD, o1 = side < 0 ? -ROAD : HALF;
      sweep(s0, s1, o0, o1, 0, 0.75, C.concrete);
      sweep(s0, s1, o0, o1, 0, 1.3, null);
      for (let s = s0 + 2; s < s1 - 2; s += 8) sweep(s, s + 2, o0 - 0.02, o1 + 0.02, 0.4, 0.6, C.yellow, { outline: false });
    }
    for (const s of pillars) {
      const p = R.at(s), under = p.y - T;
      b.cyl(p.x, 0, p.z, 0.5, under - 0.6, C.concrete, { seg: 10, collide: true });
      b.cyl(p.x, 0, p.z, 0.7, 0.35, C.dark, { seg: 10, collide: true });
      b.add(GEO.box, C.dark, place(s, 0, -T - 0.3, 1.0, 0.6, 5.6), { collide: true });
    }
    for (let s = 16; s < L - 8; s += 22) {
      if (!barrier.left.some(([a, z]) => s > a && s < z)) continue;
      b.add(GEO.cyl6, C.black, place(s, -3.4, 2.4, 0.07, 3.4, 0.07));
      b.add(GEO.box, C.black, place(s, -2.8, 4.1, 0.12, 0.1, 1.4));
      b.add(GEO.box, '#fff1b8', place(s, -2.4, 3.98, 0.35, 0.16, 0.7));
    }
    // gerbang di kaki tanjakan, tulisannya menghadap kendaraan yang mau naik
    for (const s of gates) {
      for (const o of [-3.4, 3.4]) b.add(GEO.box, C.pole, place(s, o, 2.35, 0.22, 4.7, 0.22), { collide: true });
      b.add(GEO.box, '#1d5c3f', place(s, 0, 4.6, 0.16, 1.3, 7.0));
      const p = R.at(s), f = s > L / 2 ? 1 : -1;
      signs.add('FLYOVER · JALAN LAYANG', trs(p.x + p.tx * f * 0.1, p.y + 4.6, p.z + p.tz * f * 0.1, Math.atan2(p.tx * f, p.tz * f)), 5, '#1d5c3f');
    }
    for (const s of range(1.5, L - 1.5, 2)) { const p = R.at(s); rect(p.x - 3.4, p.z - 3.4, p.x + 3.4, p.z + 3.4, '#8a93a3', 'road'); }
  };

  // ---------- TIMUR ----------
  const cut = HALF + CHAMFER, xs = (x: number) => x - EAST.x0;
  deck(eastRing, { left: [[0, eastRing.len]], right: [[0, ringS(-cut)], [ringS(cut), eastRing.len]] }, [
    xs(84), xs(97), xs(110), EL + EAST.r * 0.26, EL + EAST.r * 1.2, ringS(-17), ringS(-7), ringS(8), ringS(19), ringS(27.5),
    eastRing.len - EL - EAST.r * 0.42, eastRing.len - xs(106), eastRing.len - xs(96), eastRing.len - xs(84),
  ], [7, eastRing.len - 7]);
  const mEnd = eastMain.len - CHAMFER;
  deck(eastMain, { left: [[0, mEnd]], right: [[0, mEnd]] }, [xs(84), xs(97), xs(111), xs(117)], [7]);
  // sudut simpang tiga: lantai segitiga + pembatas miring
  const xe = EAST.x - HALF, y1 = EAST.h, y0 = y1 - T;
  for (const f of [-1, 1]) {
    const A = [xe - CHAMFER, f * HALF], B = [xe, f * HALF], D = [xe, f * cut];
    const v = (p: number[], y: number) => [p[0], y, p[1]];
    const tri = (y: number, up: boolean) => ((f > 0) === up ? [...v(A, y), ...v(D, y), ...v(B, y)] : [...v(A, y), ...v(B, y), ...v(D, y)]);
    mesh([...tri(y1, true), ...tri(y0, false)], C.concrete, { collide: true, outline: false });
    mesh(tri(y1 + 0.015, true), C.road, { outline: false });
    const len = CHAMFER * Math.SQRT2, m = (h: number, w: number) => trs((A[0] + D[0]) / 2, y1 + h / 2, (A[1] + D[1]) / 2, -f * Math.PI / 4, len, h, w);
    b.add(GEO.box, C.concrete, m(0.75, 0.2));
    b.addCollider(GEO.box, m(1.3, 0.25));
    b.add(GEO.box, C.concrete, trs((A[0] + D[0]) / 2, y1 - T / 2, (A[1] + D[1]) / 2, -f * Math.PI / 4, len, T, 0.2));
  }

  // ---------- BARAT ----------
  const a = (deg: number) => WL + (WEST.r * deg * Math.PI) / 180;
  deck(westArc, { left: [[0, westArc.len]], right: [[0, westArc.len]] }, [WL - 24, WL - 10, a(22), a(64), a(90), a(112), a(150), a(180) + 2, a(180) + 10, a(180) + 24], [7, westArc.len - 7]);
}
