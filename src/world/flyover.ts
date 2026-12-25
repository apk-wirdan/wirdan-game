import * as THREE from 'three';
import { GEO, trs } from '../engine/builder';
import type { WestCtx } from './westside';

/**
 * JALAN LAYANG di atas kanal: naik dari ujung barat Canal Road, melintasi kota, berbelok ke utara
 * di timur Balai Kota, lalu turun ke Hall Road (jalan baru di belakang Balai Kota) yang menyambung
 * ke Park Road. Di sisi kanan (selatan/timur) ada jalur pejalan kaki dengan dua tangga dari Canal Road.
 *
 * Posisi memakai `s` = jarak dari kaki tanjakan barat. Semua ukuran dalam meter.
 */
export const FLY = {
  x0: -86, z: -47.3,           // kaki tanjakan barat; garis tengah di atas kanal
  xTurn: 58, r: 12,            // awal belokan ke utara
  z1: -85,                     // kaki tanjakan utara (x = xTurn + r)
  h: 5.4, up: 36, down: 36.5,  // tinggi lantai, panjang tanjakan barat & utara
  road: 3.3, walk0: 3.5, walk1: 5.7, edge: 5.85,
};
/** Hall Road: garis tengah jalan baru di belakang Balai Kota */
export const HALL_ROAD_Z = -95.2;
const X1 = FLY.xTurn + FLY.r;
const L1 = FLY.xTurn - FLY.x0, L2 = (FLY.r * Math.PI) / 2, ZT = FLY.z - FLY.r;
export const FLY_LEN = L1 + L2 + (ZT - FLY.z1);

/** tanjakan lurus dengan lengkung halus di kedua ujungnya */
const ease = (t: number): number => {
  const w = 0.14;
  t = Math.min(1, Math.max(0, t));
  if (t < w) return (t * t) / (2 * w * (1 - w));
  if (t > 1 - w) return 1 - ((1 - t) * (1 - t)) / (2 * w * (1 - w));
  return (t - w / 2) / (1 - w);
};

/** titik di garis tengah; (tx,tz) = arah ke timur/utara. `y` = permukaan jalan. */
export function flyAt(s: number): { x: number; z: number; y: number; tx: number; tz: number } {
  const lo = s < FLY_LEN / 2 ? 0.2 : 0.05; // kaki barat menempel di pelat kanal setinggi 0,2
  const y = lo + (FLY.h - lo) * Math.min(ease(s / FLY.up), ease((FLY_LEN - s) / FLY.down));
  if (s <= L1) return { x: FLY.x0 + s, z: FLY.z, y, tx: 1, tz: 0 };
  if (s >= L1 + L2) return { x: X1, z: ZT - (s - L1 - L2), y, tx: 0, tz: -1 };
  const a = (s - L1) / FLY.r;
  return { x: FLY.xTurn + Math.sin(a) * FLY.r, z: ZT + Math.cos(a) * FLY.r, y, tx: Math.cos(a), tz: -Math.sin(a) };
}

/** titik-titik s: rapat di tikungan dan tanjakan agar mulus dan ikut melengkung */
const range = (a: number, b: number, step = 2): number[] => {
  const n = Math.max(1, Math.ceil((b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
};
/** garis tengah [x, z, y] untuk jalur kendaraan */
export const flyPath = (): [number, number, number][] => range(0, FLY_LEN).map((s) => { const p = flyAt(s); return [p.x, p.z, p.y]; });

export function buildFlyover(ctx: WestCtx): void {
  const { b, signs, rect, road, stairs } = ctx;
  const C = { road: '#5b6270', line: '#f4f1e6', concrete: '#c9c3b5', dark: '#a8a293', walk: '#e4c9a0', rail: '#2f6e8f', yellow: '#e9b824', black: '#2b2a33', pole: '#8d97a0' };
  const ID = new THREE.Matrix4();

  /** balok yang ditarik mengikuti jalan: melintang o0…o1 (kanan = positif), tinggi y0…y1 relatif permukaan */
  const sweep = (s0: number, s1: number, o0: number, o1: number, y0: number | ((y: number) => number), y1: number, color: string | null, opt: { collide?: boolean; outline?: boolean } = {}) => {
    const pos: number[] = [];
    const ring = range(s0, s1).map((s) => {
      const p = flyAt(s), lo = typeof y0 === 'number' ? p.y + y0 : y0(p.y), hi = p.y + y1;
      const at = (o: number, y: number) => [p.x - p.tz * o, y, p.z + p.tx * o];
      return [at(o0, lo), at(o0, hi), at(o1, hi), at(o1, lo)];
    });
    const quad = (a: number[], c: number[], d: number[], e: number[]) => pos.push(...a, ...c, ...d, ...a, ...d, ...e);
    for (let i = 1; i < ring.length; i++) {
      const p = ring[i - 1], q = ring[i];
      for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; quad(p[k], p[j], q[j], q[k]); }
    }
    const a = ring[0], z = ring[ring.length - 1];
    quad(a[3], a[2], a[1], a[0]);
    quad(z[0], z[1], z[2], z[3]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    if (color) b.add(g, color, ID, opt);
    else b.addCollider(g, ID);
  };
  /** matriks di titik s, geser `o` ke kanan, `dy` di atas permukaan; sumbu X lokal = arah jalan */
  const place = (s: number, o: number, dy: number, sx: number, sy: number, sz: number) => {
    const p = flyAt(s);
    return trs(p.x - p.tz * o, p.y + dy, p.z + p.tx * o, Math.atan2(-p.tz, p.tx), sx, sy, sz);
  };

  // ================= LANTAI =================
  const T = 0.5; // tebal lantai
  sweep(0, FLY_LEN, -3.5, FLY.edge, -T, 0, C.concrete, { collide: true });
  sweep(0, FLY_LEN, -FLY.road, 0, 0, 0.02, C.road, { outline: false });
  sweep(0, FLY_LEN, 0, FLY.road, 0, 0.02, C.road, { outline: false });
  sweep(0, FLY_LEN, FLY.walk0, FLY.walk1, 0, 0.03, C.walk, { outline: false });
  for (let s = 3; s < FLY_LEN - 4; s += 6) sweep(s, s + 3, -0.1, 0.1, 0.02, 0.05, C.line, { outline: false });
  for (const o of [-3.05, 3.05]) sweep(1, FLY_LEN - 1, o - 0.06, o + 0.06, 0.02, 0.05, C.line, { outline: false });
  // bagian rendah: dinding penuh sampai tanah, supaya pemain tidak terjepit di kolong tanjakan
  const low = range(0, FLY_LEN, 0.5).filter((s) => flyAt(s).y - T < 2.5);
  const wEnd = low.filter((s) => s < FLY_LEN / 2).pop()!, eStart = low.find((s) => s > FLY_LEN / 2)!;
  sweep(0, wEnd, -3.5, FLY.edge, () => -2.6, -T + 0.01, C.dark, { collide: true });
  sweep(eStart, FLY_LEN, -3.5, FLY.edge, () => -0.1, -T + 0.01, C.dark, { collide: true });

  // ================= PEMBATAS & PAGAR =================
  const STAIRS: { s: number; dir: 'x+' | 'x-' }[] = [{ s: 95, dir: 'x-' }, { s: 50, dir: 'x+' }]; // s = tepi atas tangga
  const LAND = 1.6; // panjang bordes
  const gaps = STAIRS.map(({ s, dir }) => (dir === 'x-' ? [s - LAND, s] : [s, s + LAND])).sort((p, q) => p[0] - q[0]);
  /** pembatas beton antara mobil dan pejalan kaki, serta di tepi utara */
  for (const [o0, o1] of [[-3.5, -3.3], [FLY.road, FLY.walk0]]) {
    sweep(0, FLY_LEN, o0, o1, 0, 0.75, C.concrete);
    for (let s = 2; s < FLY_LEN - 2; s += 8) sweep(s, s + 2, o0 - 0.02, o1 + 0.02, 0.4, 0.6, C.yellow, { outline: false });
    sweep(0, FLY_LEN, o0, o1, 0, 1.3, null); // sedikit lebih tinggi dari yang terlihat: tidak mudah terlompati
  }
  const rail = (s0: number, s1: number) => {
    sweep(s0, s1, FLY.walk1, FLY.edge, 1.0, 1.1, C.rail);
    sweep(s0, s1, FLY.walk1 + 0.04, FLY.edge - 0.04, 0.5, 0.56, C.rail, { outline: false });
    for (const s of range(s0 + 0.05, s1 - 0.05, 1.8)) b.add(GEO.box, C.rail, place(s, 5.775, 0.5, 0.08, 1.0, 0.08), { outline: false });
    sweep(s0, s1, FLY.walk1, FLY.edge, 0, 1.3, null);
  };
  let from = 2.6; // 2,6 m pertama terbuka: jalan masuk pejalan kaki dari trotoar Canal Road
  for (const [a, z] of gaps) { rail(from, a); from = z; }
  rail(from, FLY_LEN - 1);

  // ================= TANGGA PEJALAN KAKI =================
  const zOut = FLY.z + FLY.edge, SW = 1.3, zs = zOut + SW / 2;
  for (const { s, dir } of STAIRS) {
    const top = FLY.x0 + s, u = dir === 'x-' ? 1 : -1, run = 9.4;
    b.slab(Math.min(top, top - u * LAND), Math.max(top, top - u * LAND), zOut - 0.05, zOut + SW, FLY.h - 0.4, FLY.h, C.concrete, { collide: true });
    stairs(top + u * run, zs, dir, SW, 0, FLY.h, run, C.dark);
    // pagar bordes: sisi luar dan ujung
    const xa = top - u * LAND, mid = (top + xa) / 2;
    b.box(mid, FLY.h + 1.0, zOut + SW, LAND, 0.1, 0.1, C.rail);
    b.box(xa, FLY.h + 1.0, zs, 0.1, 0.1, SW, C.rail);
    for (const [x, z] of [[xa, zOut + SW], [top, zOut + SW]]) b.box(x, FLY.h, z, 0.08, 1.0, 0.08, C.rail, { outline: false });
    b.addCollider(GEO.box, trs(mid, FLY.h + 0.65, zOut + SW, 0, LAND, 1.3, 0.1));
    b.addCollider(GEO.box, trs(xa, FLY.h + 0.65, zs, 0, 0.1, 1.3, SW));
    b.cyl(xa + u * 0.2, 0, zOut + SW - 0.2, 0.14, FLY.h - 0.4, C.pole, { seg: 6, collide: true });
    // papan penunjuk di kaki tangga
    const px = top + u * (run + 0.5);
    b.box(px, 0, zs + 0.5, 0.1, 2.9, 0.1, C.black, { collide: true });
    b.box(px, 2.3, zs + 0.5, 0.1, 0.6, 2.3, '#1d3557');
    for (const e of [-1, 1]) signs.add('SKYWALK · PEJALAN KAKI', trs(px + e * 0.07, 2.6, zs + 0.5, (e * Math.PI) / 2), 2.2, '#1d3557');
    rect(Math.min(top, top + u * run), zOut, Math.max(top, top + u * run), zOut + SW, '#2f6e8f', 'pier');
  }

  // ================= TIANG =================
  // satu tiang di tengah kanal; tidak di dekat jembatan (x -62, -28, 0, 52)
  for (const s of [38, 72, 98, 116, 132, L1 + L2 / 2, L1 + L2 + 3]) {
    const p = flyAt(s), foot = p.z > -50 ? -2.7 : 0, under = p.y - T;
    b.cyl(p.x, foot, p.z, 0.75, under - 0.6 - foot, C.concrete, { seg: 10, collide: true });
    b.cyl(p.x, foot, p.z, 1.1, 0.5 + (foot ? 1.2 : 0), C.dark, { seg: 10, collide: true });
    b.add(GEO.box, C.dark, place(s, 1.15, -T - 0.3, 1.1, 0.6, 7.6), { collide: true });
  }
  // lampu jalan di pembatas utara
  for (let s = 14; s < FLY_LEN - 8; s += 22) {
    b.add(GEO.cyl6, C.black, place(s, -3.4, 2.4, 0.07, 3.4, 0.07));
    b.add(GEO.box, C.black, place(s, -2.8, 4.1, 0.12, 0.1, 1.4));
    b.add(GEO.box, '#fff1b8', place(s, -2.4, 3.98, 0.35, 0.16, 0.7));
  }

  // ================= GERBANG DI KEDUA KAKI =================
  for (const [s, facing] of [[7, 0], [FLY_LEN - 7, 1]]) {
    for (const o of [-3.4, 3.4]) b.add(GEO.box, C.pole, place(s, o, 2.35, 0.22, 4.7, 0.22), { collide: true });
    b.add(GEO.box, '#1d5c3f', place(s, 0, 4.6, 0.16, 1.3, 7.0));
    const p = flyAt(s), ry = Math.atan2(-p.tz, p.tx) + (facing ? Math.PI / 2 : -Math.PI / 2);
    const off = facing ? 0.1 : -0.1;
    signs.add('FLYOVER · JALAN LAYANG', trs(p.x + p.tx * off, p.y + 4.6, p.z + p.tz * off, ry), 5, '#1d5c3f');
  }

  // ================= PUTARAN BARAT (pelat di atas ujung kanal → Canal Road) =================
  for (let x = -96; x < FLY.x0 - 0.1; x += 2.5) b.slab(x, x + 2.5, -50.8, -40, -0.3, 0.2, C.road, { outline: false });
  b.addCollider(GEO.box, trs((-96 + FLY.x0) / 2, -0.05, -45.4, 0, FLY.x0 + 96, 0.5, 10.8));
  b.slab(-96, FLY.x0, -50.8, -50.6, -0.6, 0.9, C.concrete, { collide: true });
  b.slab(-96, -95.8, -50.8, -42, -0.6, 0.9, C.concrete, { collide: true });
  // trotoar kecil yang menghubungkan jalur pejalan kaki dengan trotoar Canal Road
  b.slab(FLY.x0, FLY.x0 + 3.6, zOut - 0.02, -40.1, 0, 0.2, C.walk, { collide: true });
  rect(-96, -50.8, FLY.x0, -40, C.road, 'road');

  // ================= HALL ROAD =================
  road(4, HALL_ROAD_Z - 3, X1 + 3.2, HALL_ROAD_Z + 3, 'Hall Road');
  road(X1 - 3.2, HALL_ROAD_Z + 3, X1 + 3.2, FLY.z1);

  // ================= PETA =================
  rect(FLY.x0, FLY.z - 3.5, FLY.xTurn, FLY.z + FLY.walk0, '#8a93a3', 'pier', 'Flyover');
  rect(FLY.x0, FLY.z + FLY.walk0, FLY.xTurn, FLY.z + FLY.edge, C.walk, 'pier');
  for (const s of range(L1, L1 + L2, 1.5)) { const p = flyAt(s); rect(p.x - 3.4, p.z - 3.4, p.x + 3.4, p.z + 3.4, '#8a93a3', 'road'); }
  rect(X1 - 3.5, FLY.z1, X1 + FLY.walk0, ZT, '#8a93a3', 'pier');
  rect(X1 + FLY.walk0, FLY.z1, X1 + FLY.edge, ZT, C.walk, 'pier');
}
