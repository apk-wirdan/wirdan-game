import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import type { SignAtlas } from './signs';

/**
 * TAMAN RIA (sudut timur laut kota): bianglala, komidi putar, ayunan terbang,
 * perosotan & trampolin. Bagian statis digabung ke builder kota; bagian yang
 * berputar dibuat sebagai grup terpisah dan diperbarui tiap frame.
 */

export interface RideSeat { pos: THREE.Vector3; yaw: number }
export interface RideRun { seat(t: number): RideSeat; done(t: number): boolean; readonly exit: THREE.Vector3;
  /** true = sedang di tengah perjalanan, belum boleh turun */ locked?(): boolean }
export interface Ride {
  id: string;
  name: string;
  nameId: string;
  spot: THREE.Vector3;
  /** detik sampai kendaraan berikutnya datang (0 = bisa naik sekarang); tanpa ini selalu bisa naik */
  wait?(): number;
  start(t: number): RideRun;
}
export interface Slide { x0: number; x1: number; z0: number; z1: number; dir: THREE.Vector3; top: number }
export interface Trampoline { x: number; z: number; r: number; top: number }

export interface FunfairCtx {
  b: WorldBuilder;
  group: THREE.Group;
  signs: SignAtlas;
  rect: (x0: number, z0: number, x1: number, z1: number, color: string, kind: 'building' | 'road' | 'water' | 'grass' | 'pier' | 'plaza', label?: string) => void;
  stairs: (x: number, z: number, dir: 'x+' | 'x-' | 'z+' | 'z-', width: number, y0: number, rise: number, run: number, color?: string, rails?: boolean) => void;
  tree: (x: number, z: number, s?: number, kind?: 'round' | 'pine' | 'palm') => void;
  lamp: (x: number, z: number) => void;
  bench: (x: number, z: number, ry: number) => void;
}

const mkGroup = (fn: (b: WorldBuilder) => void): THREE.Group => {
  const wb = new WorldBuilder();
  fn(wb);
  return wb.build(sharedMaterials.world, sharedMaterials.outline).group;
};

const FUN = ['#e63946', '#f4a261', '#e9c46a', '#2a9d8f', '#457b9d', '#9b5de5', '#f15bb5', '#00bbf9'];

/** titik tujuan tiap wahana (untuk kompas & peta misi) */
export type ActivitySpots = Record<string, { x: number; z: number; label: string }>;

export function buildFunfair(ctx: FunfairCtx): { rides: Ride[]; slide: Slide; trampoline: Trampoline; spots: ActivitySpots; update: (t: number) => void } {
  const { b, group, signs, rect, stairs, tree, lamp, bench } = ctx;
  const X0 = 100, X1 = 152, Z0 = -100, Z1 = -42.4;
  const updates: ((t: number) => void)[] = [];

  // ---------- tanah, jalur, pagar ----------
  b.slab(X0, X1, Z0, Z1, -6, 0, '#e6d6b0', { collide: true, outline: false });
  rect(X0, Z0, X1, Z1, '#e6d6b0', 'plaza');
  b.slab(X0, X1, -66, -62, 0, 0.03, '#d4a373', { outline: false }); // jalur utama barat-timur
  b.slab(124, 128, Z0 + 2, Z1, 0, 0.031, '#d4a373', { outline: false }); // jalur utara-selatan
  // pagar keliling (tiang + palang warna-warni)
  const fence = (xa: number, za: number, xb: number, zb: number, skip?: (x: number, z: number) => boolean) => {
    const len = Math.hypot(xb - xa, zb - za), n = Math.ceil(len / 2.2);
    for (let i = 0; i <= n; i++) {
      const x = xa + ((xb - xa) * i) / n, z = za + ((zb - za) * i) / n;
      if (skip?.(x, z)) continue;
      b.box(x, 0, z, 0.15, 1.3, 0.15, '#f6f3ea', { outline: false });
      if (i < n && !skip?.(x + (xb - xa) / n / 2, z + (zb - za) / n / 2)) {
        const mx = (x + xa + ((xb - xa) * (i + 1)) / n) / 2, mz = (z + za + ((zb - za) * (i + 1)) / n) / 2;
        b.box(mx, 1.0, mz, Math.abs(xb - xa) > 0.1 ? len / n : 0.08, 0.12, Math.abs(zb - za) > 0.1 ? len / n : 0.08, FUN[i % FUN.length], { outline: false });
      }
    }
  };
  fence(X0 + 0.6, Z0 + 0.6, X1 - 0.6, Z0 + 0.6);
  fence(X1 - 0.6, Z0 + 0.6, X1 - 0.6, Z1);
  fence(X0 + 0.6, Z0 + 0.6, X0 + 0.6, Z1, (_x, z) => z > -66.5 && z < -61.5);

  // ---------- gerbang masuk (dari Distrik Kantor) ----------
  {
    const gx = 101.5;
    for (const gz of [-66.6, -61.4]) {
      b.cyl(gx, 0, gz, 0.45, 6, '#f15bb5', { seg: 10, collide: true });
      b.sphere(gx, 6.3, gz, 0.6, '#e9c46a');
    }
    b.box(gx, 5.0, -64, 0.6, 1.3, 6.4, '#9b5de5');
    signs.add('TAMAN RIA', trs(gx - 0.32, 5.65, -64, -Math.PI / 2), 5.6, '#5a189a');
    signs.add('TAMAN RIA', trs(gx + 0.32, 5.65, -64, Math.PI / 2), 5.6, '#5a189a');
  }
  // tali bendera segitiga (sisi timur kosong: jalur kereta gantung)
  const bunting = (xa: number, za: number, xb: number, zb: number, y: number) => {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, sag = Math.sin(t * Math.PI) * 0.8;
      const x = xa + (xb - xa) * t, z = za + (zb - za) * t;
      const ry = Math.atan2(xb - xa, zb - za) + Math.PI / 2;
      b.add(GEO.cone4, FUN[i % FUN.length], trs(x, y - sag - 0.3, z, ry, 0.25, 0.5, 0.03, Math.PI), { outline: false });
    }
    b.add(GEO.box, '#2b2a33', trs((xa + xb) / 2, y - 0.4, (za + zb) / 2, Math.atan2(xb - xa, zb - za) + Math.PI / 2, Math.hypot(xb - xa, zb - za), 0.03, 0.03), { outline: false });
  };
  for (const [x, z] of [[104, -62], [112, -62], [120, -62]]) b.cyl(x, 0, z, 0.1, 5.2, '#f6f3ea', { seg: 6, collide: true });
  for (const [xa, xb] of [[104, 112], [112, 120]]) bunting(xa, -62, xb, -62, 5.1);

  // ======================================================
  // BIANGLALA (Ferris wheel) — roda di bidang X-Y, menghadap selatan
  // ======================================================
  const FW = { x: 138, z: -86, cy: 11.2, R: 9, n: 8, period: 40 };
  {
    // kaki A di depan & belakang roda
    for (const dz of [-1.4, 1.4]) {
      for (const dx of [-5.2, 5.2]) {
        const len = Math.hypot(dx, FW.cy), ang = Math.atan2(dx, FW.cy);
        b.add(GEO.cyl10, '#f6f3ea', trs(FW.x + dx / 2, FW.cy / 2, FW.z + dz, 0, 0.22, len, 0.22, 0, ang), {});
        b.addCollider(GEO.cyl10, trs(FW.x + dx, 1, FW.z + dz, 0, 0.3, 2, 0.3));
      }
    }
    b.add(GEO.cyl16, '#7f8a94', trs(FW.x, FW.cy, FW.z, 0, 0.5, 3.2, 0.5, Math.PI / 2), {});
    // peron naik
    b.slab(FW.x - 3, FW.x + 3, FW.z + 1.5, FW.z + 5.5, 0, 0.25, '#c9c3b5', { collide: true });
    signs.add('FERRIS WHEEL · BIANGLALA', trs(FW.x, 2.6, FW.z + 5.6), 4.6, '#c1121f');
    b.box(FW.x - 2.4, 0, FW.z + 5.6, 0.12, 2.3, 0.12, '#2b2a33', { outline: false });
    b.box(FW.x + 2.4, 0, FW.z + 5.6, 0.12, 2.3, 0.12, '#2b2a33', { outline: false });
    rect(FW.x - 9.5, FW.z - 2, FW.x + 9.5, FW.z + 5.5, '#f6f3ea', 'building', 'Ferris Wheel');
  }
  const wheel = mkGroup((w) => {
    for (const dz of [-0.7, 0.7]) {
      w.add(new THREE.TorusGeometry(FW.R, 0.13, 6, 48), '#f15bb5', trs(0, 0, dz), {});
      w.add(new THREE.TorusGeometry(FW.R * 0.55, 0.08, 6, 32), '#f6f3ea', trs(0, 0, dz), { outline: false });
    }
    for (let k = 0; k < FW.n * 2; k++) {
      const a = (k / (FW.n * 2)) * Math.PI * 2;
      for (const dz of [-0.7, 0.7]) w.add(GEO.box, '#f6f3ea', trs(Math.sin(a) * FW.R / 2, -Math.cos(a) * FW.R / 2, dz, 0, 0.08, FW.R, 0.08, 0, a), { outline: false });
    }
    for (let k = 0; k < FW.n; k++) {
      const a = (k / FW.n) * Math.PI * 2;
      w.add(GEO.box, '#e9c46a', trs(Math.sin(a) * FW.R, -Math.cos(a) * FW.R, 0, 0, 0.12, 0.12, 1.6), { outline: false });
    }
  });
  wheel.position.set(FW.x, FW.cy, FW.z);
  group.add(wheel);
  const cabins: THREE.Group[] = [];
  for (let k = 0; k < FW.n; k++) {
    const col = FUN[k % FUN.length];
    const cab = mkGroup((w) => {
      w.box(0, -1.9, 0, 1.6, 0.12, 1.3, col);                // lantai
      w.box(0, -1.78, -0.6, 1.6, 0.6, 0.1, col);             // dinding belakang bawah
      w.box(-0.75, -1.78, 0, 0.1, 0.6, 1.3, col);
      w.box(0.75, -1.78, 0, 0.1, 0.6, 1.3, col);
      w.box(0, -1.78, 0.6, 1.6, 0.35, 0.1, col);
      w.box(0, -1.6, -0.35, 1.3, 0.1, 0.5, '#f6f3ea');        // bangku
      for (const [dx, dz] of [[-0.72, -0.57], [0.72, -0.57], [-0.72, 0.57], [0.72, 0.57]]) w.box(dx, -1.2, dz, 0.06, 1.0, 0.06, '#2b2a33', { outline: false });
      w.add(GEO.cone4, col, trs(0, -0.2, 0, Math.PI / 4, 1.2, 0.5, 1.2), {});
      w.box(0, -0.05, 0, 0.1, 0.3, 0.1, '#2b2a33', { outline: false });
    });
    group.add(cab);
    cabins.push(cab);
  }
  const fwAngle = (t: number) => (t / FW.period) * Math.PI * 2;
  const cabinPos = (k: number, t: number, out: THREE.Vector3) => {
    const a = fwAngle(t) + (k / FW.n) * Math.PI * 2;
    return out.set(FW.x + Math.sin(a) * FW.R, FW.cy - Math.cos(a) * FW.R, FW.z);
  };
  updates.push((t) => {
    wheel.rotation.z = fwAngle(t);
    for (let k = 0; k < FW.n; k++) cabinPos(k, t, cabins[k].position);
  });

  // ======================================================
  // KOMIDI PUTAR (carousel)
  // ======================================================
  const CR = { x: 114, z: -84, r: 5.2, period: 16, n: 8 };
  {
    b.cyl(CR.x, 0, CR.z, CR.r + 0.3, 0.3, '#c9c3b5', { seg: 16, collide: true });
    b.cyl(CR.x, 0.3, CR.z, 0.35, 5.0, '#e9c46a', { seg: 10, collide: true });
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      b.box(CR.x + Math.sin(a) * (CR.r + 0.15), 0.3, CR.z + Math.cos(a) * (CR.r + 0.15), 0.12, 0.5, 0.12, '#f6f3ea', { outline: false });
    }
    signs.add('CAROUSEL · KOMIDI PUTAR', trs(CR.x, 6.9, CR.z + CR.r + 0.9), 4.4, '#7b2cbf');
    rect(CR.x - CR.r, CR.z - CR.r, CR.x + CR.r, CR.z + CR.r, '#f4a261', 'building', 'Carousel');
  }
  const carTop = mkGroup((w) => {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      w.add(GEO.cone4, k % 2 ? '#f15bb5' : '#f6f3ea', trs(Math.sin(a) * 2.6, 5.3, Math.cos(a) * 2.6, a, 1.3, 1.6, 2.9, -0.55), {});
    }
    w.add(GEO.cyl16, '#9b5de5', trs(0, 5.0, 0, 0, CR.r + 0.4, 0.5, CR.r + 0.4), {});
    w.sphere(0, 7.1, 0, 0.5, '#e9c46a');
    w.add(GEO.cyl16, '#f6f3ea', trs(0, 0.32, 0, 0, CR.r, 0.06, CR.r), { outline: false });
  });
  carTop.position.set(CR.x, 0, CR.z);
  group.add(carTop);
  const horses: THREE.Group[] = [];
  for (let k = 0; k < CR.n; k++) {
    const col = ['#f6f3ea', '#e9c46a', '#8d6e63', '#f4a7b9'][k % 4];
    const h = mkGroup((w) => {
      w.add(GEO.cyl10, '#e9c46a', trs(0, -0.6, 0, 0, 0.05, 4.4, 0.05), { outline: false }); // tiang
      w.sphere(0, 0, 0, 0.45, col, { sy: 0.55 });
      w.add(GEO.box, col, trs(0, 0.3, 0.45, 0, 0.22, 0.5, 0.22, -0.5), {});                       // leher
      w.sphere(0, 0.55, 0.62, 0.17, col, { sy: 1.3 });                                         // kepala
      for (const [dx, dz] of [[-0.15, 0.25], [0.15, 0.25], [-0.15, -0.25], [0.15, -0.25]]) w.add(GEO.box, col, trs(dx, -0.45, dz, 0, 0.08, 0.5, 0.08, dz > 0 ? -0.4 : 0.4), {});
      w.add(GEO.box, '#c1121f', trs(0, 0.25, 0, 0, 0.35, 0.05, 0.4), { outline: false });     // pelana
      w.add(GEO.box, '#2b2a33', trs(0, 0.45, 0.5, 0, 0.05, 0.25, 0.4, -0.5), { outline: false }); // surai
    });
    group.add(h);
    horses.push(h);
  }
  const crAngle = (t: number) => (t / CR.period) * Math.PI * 2;
  const horsePos = (k: number, t: number, out: THREE.Vector3) => {
    const a = crAngle(t) + (k / CR.n) * Math.PI * 2;
    return out.set(CR.x + Math.sin(a) * 3.6, 1.25 + Math.sin(t * 2.2 + k * 1.7) * 0.22, CR.z + Math.cos(a) * 3.6);
  };
  updates.push((t) => {
    carTop.rotation.y = crAngle(t);
    for (let k = 0; k < CR.n; k++) {
      horsePos(k, t, horses[k].position);
      horses[k].rotation.y = crAngle(t) + (k / CR.n) * Math.PI * 2 + Math.PI / 2;
    }
  });

  // ======================================================
  // AYUNAN TERBANG (swing ride) — berputar hanya saat dinaiki
  // ======================================================
  const SW = { x: 114, z: -53, top: 8.4, ringR: 2.4, chain: 7.6, n: 12 };
  {
    b.cyl(SW.x, 0, SW.z, 1.4, 0.4, '#c9c3b5', { seg: 16, collide: true });
    b.cyl(SW.x, 0.4, SW.z, 0.4, SW.top - 0.4, '#457b9d', { seg: 10, collide: true });
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2;
      b.box(SW.x + Math.sin(a) * 9, 0, SW.z + Math.cos(a) * 9, 0.12, 1.0, 0.12, '#f6f3ea', { outline: false });
    }
    signs.add('SWING RIDE · AYUNAN TERBANG', trs(SW.x + 0.42, 3.2, SW.z, Math.PI / 2), 3.6, '#1d3557');
    rect(SW.x - 9, SW.z - 9, SW.x + 9, SW.z + 9, '#bde0fe', 'grass', 'Swing Ride');
  }
  const swTop = mkGroup((w) => {
    w.add(GEO.cyl16, '#00bbf9', trs(0, 0, 0, 0, SW.ringR + 0.6, 0.5, SW.ringR + 0.6), {});
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      w.add(GEO.cone4, k % 2 ? '#f6f3ea' : '#f15bb5', trs(Math.sin(a) * 1.5, 0.7, Math.cos(a) * 1.5, a, 1.1, 1.0, 1.7, -0.5), {});
    }
  });
  swTop.position.set(SW.x, SW.top, SW.z);
  group.add(swTop);
  const chairs: THREE.Group[] = [];
  for (let k = 0; k < SW.n; k++) {
    const col = FUN[k % FUN.length];
    const ch = mkGroup((w) => {
      w.add(GEO.box, '#2b2a33', trs(-0.25, SW.chain / 2, 0, 0, 0.03, SW.chain, 0.03), { outline: false });
      w.add(GEO.box, '#2b2a33', trs(0.25, SW.chain / 2, 0, 0, 0.03, SW.chain, 0.03), { outline: false });
      w.box(0, -0.05, 0, 0.6, 0.08, 0.5, col);
      w.box(0, 0, -0.24, 0.6, 0.55, 0.06, col);
    });
    group.add(ch);
    chairs.push(ch);
  }
  let swStart = -1e9;
  const SW_DUR = 26;
  const swState = (t: number) => {
    const e = t - swStart;
    if (e < 0 || e > SW_DUR) return { spin: 0, ang: 0 };
    const ramp = Math.min(1, e / 5, (SW_DUR - e) / 5);
    // sudut = integral kecepatan (perkiraan halus)
    const ang = e * 1.6 - (e < 5 ? (5 - e) * 1.6 * 0.5 * (1 - e / 5) : 0);
    return { spin: ramp, ang };
  };
  const chairPos = (k: number, t: number, out: THREE.Vector3) => {
    const { spin, ang } = swState(t);
    const tilt = 0.8 * spin * spin;
    const a = ang + (k / SW.n) * Math.PI * 2;
    const r = SW.ringR + Math.sin(tilt) * SW.chain;
    const y = SW.top - Math.cos(tilt) * SW.chain;
    return { pos: out.set(SW.x + Math.sin(a) * r, y, SW.z + Math.cos(a) * r), a, tilt };
  };
  updates.push((t) => {
    swTop.rotation.y = swState(t).ang;
    for (let k = 0; k < SW.n; k++) {
      const c = chairPos(k, t, chairs[k].position);
      chairs[k].rotation.set(0, 0, 0);
      chairs[k].rotation.y = c.a + Math.PI / 2;
      chairs[k].rotateZ(-c.tilt);
    }
  });

  // ======================================================
  // PEROSOTAN (slide) & TRAMPOLIN
  // ======================================================
  const SL = { x: 136, z: -54, h: 3.4 };
  {
    // menara + tangga naik dari selatan
    b.slab(SL.x - 1.2, SL.x + 1.2, SL.z - 1.2, SL.z + 1.2, SL.h - 0.2, SL.h, '#ffb703', { collide: true });
    for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) b.cyl(SL.x + dx, 0, SL.z + dz, 0.1, SL.h + 1.0, '#e63946', { seg: 6, collide: true });
    b.add(GEO.cone4, '#e63946', trs(SL.x, SL.h + 1.0, SL.z, Math.PI / 4, 2.2, 1.2, 2.2), {});
    // pagar menara (terbuka di selatan untuk tangga & di timur untuk luncuran)
    b.slab(SL.x - 1.2, SL.x + 1.2, SL.z - 1.25, SL.z - 1.15, SL.h, SL.h + 0.9, '#219ebc', { collide: true });
    b.slab(SL.x - 1.25, SL.x - 1.15, SL.z - 1.2, SL.z + 1.2, SL.h, SL.h + 0.9, '#219ebc', { collide: true });
    stairs(SL.x, SL.z + 1.2 + 5.8, 'z-', 1.4, 0, SL.h, 5.8, '#8ecae6');
    // luncuran ke timur
    const len = 8, drop = SL.h - 0.25, ang = Math.atan2(drop, len), L = Math.hypot(len, drop);
    const cx = SL.x + 1.2 + len / 2, cy = 0.25 + drop / 2;
    b.add(GEO.box, '#fb8500', trs(cx, cy - 0.06, SL.z, 0, L, 0.1, 1.3, 0, -ang), {});
    for (const s of [-1, 1]) b.add(GEO.box, '#ffb703', trs(cx, cy + 0.2, SL.z + s * 0.68, 0, L, 0.45, 0.08, 0, -ang), {});
    const p = (x: number, y: number, z: number) => [x, y, z];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...p(SL.x + 1.1, SL.h, SL.z - 0.62), ...p(SL.x + 1.1, SL.h, SL.z + 0.62), ...p(SL.x + 1.2 + len + 0.6, 0.2, SL.z + 0.62), ...p(SL.x + 1.2 + len + 0.6, 0.2, SL.z - 0.62)].flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    b.addCollider(g, new THREE.Matrix4());
    for (const s of [-1, 1]) b.addCollider(GEO.box, trs(cx, cy + 0.4, SL.z + s * 0.72, 0, L, 1.2, 0.1, 0, -ang));
    signs.add('SLIDE · PEROSOTAN', trs(SL.x, 1.6, SL.z + 1.3), 2.2, '#fb8500');
    rect(SL.x - 1.2, SL.z - 1.2, SL.x + 1.2 + len, SL.z + 1.2, '#ffb703', 'building', 'Slide');
  }
  const slide: Slide = { x0: SL.x + 1.0, x1: SL.x + 1.2 + 8.4, z0: SL.z - 0.7, z1: SL.z + 0.7, dir: new THREE.Vector3(1, 0, 0), top: SL.h };

  const TR = { x: 146, z: -72, r: 1.8, top: 0.55 };
  {
    b.cyl(TR.x, 0, TR.z, TR.r + 0.25, TR.top, '#219ebc', { seg: 16, collide: true });
    b.cyl(TR.x, TR.top, TR.z, TR.r, 0.03, '#2b2a33', { seg: 16, outline: false });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      b.box(TR.x + Math.sin(a) * (TR.r + 0.12), TR.top, TR.z + Math.cos(a) * (TR.r + 0.12), 0.06, 0.04, 0.06, '#f6f3ea', { outline: false });
    }
    signs.add('TRAMPOLINE', trs(TR.x, 1.4, TR.z + TR.r + 0.6), 2.2, '#219ebc');
    b.box(TR.x - 0.9, 0, TR.z + TR.r + 0.6, 0.08, 1.4, 0.08, '#2b2a33', { outline: false });
    b.box(TR.x + 0.9, 0, TR.z + TR.r + 0.6, 0.08, 1.4, 0.08, '#2b2a33', { outline: false });
    rect(TR.x - TR.r, TR.z - TR.r, TR.x + TR.r, TR.z + TR.r, '#219ebc', 'grass', 'Trampoline');
  }
  const trampoline: Trampoline = { x: TR.x, z: TR.z, r: TR.r, top: TR.top };

  // ---------- jajanan, balon, bangku, pohon, lampu ----------
  const stall = (x: number, z: number, text: string, col: string) => {
    b.box(x, 0, z, 3.2, 1.0, 1.4, '#f6f3ea', { collide: true });
    for (const [dx, dz] of [[-1.5, -0.6], [1.5, -0.6], [-1.5, 0.6], [1.5, 0.6]]) b.box(x + dx, 1.0, z + dz, 0.08, 1.4, 0.08, '#2b2a33', { outline: false });
    for (let k = 0; k < 6; k++) b.box(x - 1.5 + 0.25 + k * 0.5, 2.4, z, 0.5, 0.12, 1.7, k % 2 ? col : '#f6f3ea', {});
    signs.add(text, trs(x, 2.85, z + 0.86), 2.8, col);
  };
  stall(106, -95, 'ICE CREAM', '#f15bb5');
  stall(112, -95, 'COTTON CANDY', '#9b5de5');
  stall(146, -94, 'POPCORN', '#e63946');
  stall(108, -70, 'TICKETS', '#2a9d8f');
  for (const [x, z] of [[106.5, -93.5], [112.5, -93.6]]) {
    for (let k = 0; k < 4; k++) {
      const bx = x + (k - 1.5) * 0.35, by = 3.2 + (k % 2) * 0.4;
      b.add(GEO.box, '#2b2a33', trs(bx, 2.4 + (by - 2.4) / 2, z, 0, 0.015, by - 2.4, 0.015), { outline: false });
      b.sphere(bx, by + 0.2, z, 0.22, FUN[(k + 2) % FUN.length], { sy: 1.2 });
    }
  }
  for (const [x, z, ry] of [[120, -68, 0], [130, -68, 0], [140, -68, 0], [124, -96, 0], [134, -96, 0]] as number[][]) bench(x, z, ry);
  for (const [x, z] of [[104, -88], [104, -76], [150, -54], [128, -76], [104, -48], [140, -46]]) tree(x, z, 0.9);
  for (const [x, z] of [[110, -66], [122, -66], [132, -69], [126, -50], [126, -90]]) lamp(x, z);

  const tmp = new THREE.Vector3();
  const rides: Ride[] = [
    {
      id: 'ferris', name: 'Ferris Wheel', nameId: 'Bianglala', spot: new THREE.Vector3(FW.x, 0.25, FW.z + 3.6),
      start(t0) {
        // pilih kabin yang paling dekat ke bawah saat ini
        let best = 0, bestY = 1e9;
        for (let k = 0; k < FW.n; k++) { const y = cabinPos(k, t0, tmp).y; if (y < bestY) { bestY = y; best = k; } }
        const k = best;
        return {
          seat(t) { const c = cabinPos(k, t, new THREE.Vector3()); return { pos: c.add(new THREE.Vector3(0, -1.55, -0.3)), yaw: 0 }; },
          done: (t) => t - t0 > FW.period,
          exit: new THREE.Vector3(FW.x, 0.25, FW.z + 4.2),
        };
      },
    },
    {
      id: 'carousel', name: 'Carousel', nameId: 'Komidi Putar', spot: new THREE.Vector3(CR.x, 0, CR.z + CR.r + 1.2),
      start(t0) {
        let best = 0, bestD = 1e9;
        for (let k = 0; k < CR.n; k++) { const d = horsePos(k, t0, tmp).distanceTo(this.spot); if (d < bestD) { bestD = d; best = k; } }
        const k = best;
        return {
          seat(t) { const p = horsePos(k, t, new THREE.Vector3()); return { pos: p.add(new THREE.Vector3(0, 0.28, 0)), yaw: crAngle(t) + (k / CR.n) * Math.PI * 2 + Math.PI / 2 }; },
          done: (t) => t - t0 > CR.period * 1.5,
          exit: new THREE.Vector3(CR.x, 0, CR.z + CR.r + 1.4),
        };
      },
    },
    {
      id: 'swing', name: 'Swing Ride', nameId: 'Ayunan Terbang', spot: new THREE.Vector3(SW.x, 0, SW.z + 3.6),
      start(t0) {
        swStart = t0;
        const k = 0;
        return {
          seat(t) { const c = chairPos(k, t, new THREE.Vector3()); return { pos: c.pos.add(new THREE.Vector3(0, 0.05, 0)), yaw: c.a + Math.PI }; },
          done: (t) => t - t0 > SW_DUR,
          exit: new THREE.Vector3(SW.x, 0, SW.z + 3.8),
        };
      },
    },
  ];
  const spots: ActivitySpots = {
    slide: { x: SL.x, z: SL.z + 1.2 + 5.8 + 0.8, label: 'Slide stairs' },
    trampoline: { x: TR.x, z: TR.z + TR.r + 1.2, label: 'Trampoline' },
  };
  for (const r of rides) spots[r.id] = { x: r.spot.x, z: r.spot.z, label: r.name };
  return { rides, slide, trampoline, spots, update: (t) => updates.forEach((f) => f(t)) };
}
