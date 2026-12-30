import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import type { SignAtlas } from './signs';
import type { BOpts, MapRect, Spot } from './city';
import { parkedGeometry, parkedSize, type Kind, type Parked } from './vehicles';
import { addLod, outdoor } from './lod';
import { chair as fineChair, longTable, Maker, parasol } from './furniture';

/**
 * SISI BARAT KOTA (x -152…-100), dari utara ke selatan:
 *  - SEKOLAH & LAPANGAN OLAHRAGA (z -100…-42.4) — dibangun di berkas ini.
 *  - KEBUN BINATANG (z -42…12.5) — zoo.ts, masuk dari Main Street.
 *  - TAMAN BUNGA & DANAU (z 12.5…67.6) — garden.ts, masuk dari Sea Road.
 * Stasiun kereta gantung berada di sudut barat laut Pusat Kota — cablecar.ts.
 */
export interface WestCtx {
  b: WorldBuilder;
  group: THREE.Group;
  signs: SignAtlas;
  spots: Record<string, Spot>;
  rect: (x0: number, z0: number, x1: number, z1: number, color: string, kind: MapRect['kind'], label?: string) => void;
  road: (x0: number, z0: number, x1: number, z1: number, label?: string) => void;
  building: (o: BOpts) => void;
  stairs: (x: number, z: number, dir: 'x+' | 'x-' | 'z+' | 'z-', width: number, y0: number, rise: number, run: number, color?: string, rails?: boolean) => void;
  tree: (x: number, z: number, s?: number, kind?: 'round' | 'pine' | 'palm') => void;
  lamp: (x: number, z: number) => void;
  bench: (x: number, z: number, ry: number) => void;
}

const W = {
  grass: '#8cc27e', field: '#6fb35f', line: '#f6f3ea', pave: '#d8d0bf', pave2: '#e4dccb', path: '#d6c7a1',
  court: '#d9773f', ballast: '#9c9488', rail: '#6b6f78', sleeper: '#77513a', plat: '#cfc6b3', edge: '#ffd166',
  stone: '#a8a293', dark: '#1d1a22', white: '#f6f3ea', metal: '#9aa3ab',
};

export const mkGroup = (fn: (b: WorldBuilder) => void): THREE.Group => {
  const wb = new WorldBuilder();
  fn(wb);
  return wb.build(sharedMaterials.world, sharedMaterials.outline).group;
};

export function buildSchool(ctx: WestCtx): void {
  const { b, signs, spots, rect, building, tree, lamp, bench } = ctx;
  const X0 = -152, X1 = -100;

  // ---------- perabot: meja + 4 kursi (opsional payung) ----------
  const tableSet = (x: number, z: number, ry = 0, top = '#a8774e', chair = '#e76f51', umbrella?: string) => {
    const R = (lx: number, lz: number): [number, number] => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
    b.addCollider(GEO.box, trs(x, 0.76, z, ry, 1.5, 0.08, 0.9));
    b.addCollider(GEO.box, trs(x, 0.4, z, ry, 1.5, 0.8, 0.9));
    const seats = ([[-0.42, -0.85], [0.42, -0.85], [-0.42, 0.85], [0.42, 0.85]] as const).map(([lx, lz]) => ({ at: R(lx, lz), ry: ry + (lz > 0 ? Math.PI : 0) }));
    outdoor(x, z, (add) => {
      add(GEO.box, '#5c5a55', trs(x, 0.36, z, 0, 0.12, 0.72, 0.12), { outline: false }); add(GEO.box, top, trs(x, 0.76, z, ry, 1.5, 0.08, 0.9));
      for (const s of seats) { const m = trs(s.at[0], 0, s.at[1], s.ry); add(GEO.box, chair, m.clone().multiply(trs(0, 0.225, 0, 0, 0.42, 0.45, 0.42))); add(GEO.box, chair, m.clone().multiply(trs(0, 0.675, -0.19, 0, 0.42, 0.45, 0.06)), { outline: false }); }
      if (umbrella) { add(GEO.cyl6, '#5c5a55', trs(x, 1.6, z, 0, 0.04, 1.6, 0.04), { outline: false }); add(GEO.cone8, umbrella, trs(x, 2.45, z, 0, 1.4, 0.5, 1.4)); }
    }, (add) => {
      longTable(new Maker(add, trs(x, 0, z, ry)), 1.5, 0.9, 0.8);
      for (const s of seats) fineChair(new Maker(add, trs(s.at[0], 0, s.at[1], s.ry)), chair);
      if (umbrella) parasol(new Maker(add, trs(x, 0, z, ry)), 2.2, 1.4, 0.5, umbrella, 0.8);
    });
  };
  // ---------- parkir: garis petak + kendaraan ----------
  const CAR_COLS = ['#e63946', '#457b9d', '#f6f3ea', '#2a9d8f', '#6d597a', '#3d405b', '#f4a261', '#9aa3ab'];
  let carK = 0;
  /** satu petak parkir: digambar sekaligus (halus di dekat pemain, ringkas dari jauh) */
  const parkLot = (list: Parked[]) => {
    for (const v of list) { const [w, h, l] = parkedSize(v.kind); b.addCollider(GEO.box, trs(v.x, h / 2, v.z, v.ry, w, h, l)); }
    const lo = parkedGeometry(list, 0);
    ctx.group.add(lo);
    addLod({ x: list.reduce((a, v) => a + v.x, 0) / list.length, z: list.reduce((a, v) => a + v.z, 0) / list.length, near: 24, far: 150, hi: () => parkedGeometry(list, 1), parent: ctx.group, lo });
  };
  const motoRow = (x0: number, z: number, n: number, ry: number) => {
    b.slab(x0 - 0.8, x0 + (n - 1) * 1.1 + 0.8, z - 1.1, z + 1.1, 0.03, 0.04, '#c9c3b5', { outline: false });
    parkLot(Array.from({ length: n }, (_, i) => i).filter((i) => i % 4 !== 2).map((i) => ({ kind: 'moto', color: CAR_COLS[(i * 3 + 1) % CAR_COLS.length], x: x0 + i * 1.1, z, ry })));
  };
  // ---------- pagar besi (dengan celah) ----------
  const fenceX = (x: number, z0: number, z1: number, col = '#3d405b', h = 1.5) => {
    const n = Math.max(1, Math.round((z1 - z0) / 2));
    for (let i = 0; i <= n; i++) b.box(x, 0, z0 + ((z1 - z0) * i) / n, 0.14, h, 0.14, col, { outline: false });
    for (const y of [0.25, h - 0.15]) b.slab(x - 0.04, x + 0.04, z0, z1, y, y + 0.08, col, { outline: false });
    for (let z = z0 + 0.25; z < z1; z += 0.25) b.slab(x - 0.02, x + 0.02, z - 0.02, z + 0.02, 0.25, h - 0.1, col, { outline: false, castShadow: false });
    b.addCollider(GEO.box, trs(x, h / 2, (z0 + z1) / 2, 0, 0.2, h, z1 - z0));
  };
  const gateArch = (x: number, zc: number, half: number, text: string, col: string) => {
    for (const s of [-1, 1]) {
      b.box(x, 0, zc + s * half, 0.9, 4.2, 0.9, col, { collide: true });
      b.box(x, 4.2, zc + s * half, 1.2, 0.3, 1.2, '#e9c46a');
    }
    b.box(x, 3.5, zc, 0.5, 0.8, half * 2, col);
    signs.add(text, trs(x + 0.27, 3.9, zc, Math.PI / 2), Math.min(half * 2 - 1, 6), col);
    signs.add(text, trs(x - 0.27, 3.9, zc, -Math.PI / 2), Math.min(half * 2 - 1, 6), col);
  };

  // ================================================================
  // SEKOLAH (School & Sports)
  // ================================================================
  {
    const Z0 = -100, Z1 = -42.4;
    b.slab(X0, X1, Z0, Z1, -6, 0, W.grass, { collide: true, outline: false });
    rect(X0, Z0, X1, Z1, W.grass, 'grass');
    // halaman depan sekolah (tersambung ke Taman Bukit lewat celah di x -101, z -84…-76)
    b.slab(-150, X1, -86, -73.5, 0, 0.03, W.pave2, { outline: false });
    rect(-150, -86, X1, -73.5, W.pave2, 'plaza', 'Schoolyard');
    // jalan setapak dari gerbang Kebun Binatang ke halaman
    b.slab(-128, -124, -73.5, Z1, 0, 0.03, W.path, { outline: false });
    rect(-128, -73.5, -124, Z1, W.path, 'plaza');

    building({ x: -126, z: -92, w: 34, d: 9, h: 8.5, color: '#f4d58d', face: 's', sign: 'SUNRISE SCHOOL', signBg: '#1d4e89', columns: true, trim: '#ffffff', label: 'Sunrise School' });
    // tiang bendera merah-putih
    {
      const fx = -118, fz = -79;
      b.slab(fx - 0.9, fx + 0.9, fz - 0.9, fz + 0.9, 0, 0.35, W.stone, { collide: true });
      b.cyl(fx, 0.35, fz, 0.08, 7.4, '#d9d4c7', { seg: 6, collide: true });
      b.sphere(fx, 7.8, fz, 0.14, '#e9c46a');
      b.box(fx + 0.7, 6.75, fz, 1.3, 0.38, 0.04, '#d62828', { outline: false });
      b.box(fx + 0.7, 6.37, fz, 1.3, 0.38, 0.04, W.white, { outline: false });
    }
    // kantin
    // kantin di samping timur gedung sekolah (jalan masuk dari Taman Bukit di z -84…-76 tetap lapang)
    building({ x: -104.5, z: -92.5, w: 6.5, d: 7, h: 3.6, color: '#ffd6a5', face: 's', sign: 'CANTEEN', signBg: '#e76f51', awning: ['#e76f51', '#fff3e0'], label: 'Canteen' });
    for (const [x, z] of [[-113, -83.8], [-119.5, -83.8]]) {
      b.box(x, 0, z, 2.4, 0.75, 0.9, '#a8774e', { collide: true });
      bench(x, z - 1.0, Math.PI);
      bench(x, z + 1.0, 0);
    }
    // papan pengumuman
    b.box(-136, 0, -86.4, 0.12, 2.2, 0.12, W.dark, { outline: false });
    b.box(-132, 0, -86.4, 0.12, 2.2, 0.12, W.dark, { outline: false });
    b.box(-134, 1.2, -86.4, 4.2, 1.2, 0.12, '#2d6a4f');
    signs.add('ENGLISH TEST: TOMORROW!', trs(-134, 1.8, -86.32), 3.8, '#2d6a4f');

    // ---- lapangan sepak bola (sejajar sumbu z) ----
    {
      const fx0 = -150, fx1 = -131, fz0 = -70, fz1 = -49;
      b.slab(fx0, fx1, fz0, fz1, 0, 0.035, W.field, { outline: false });
      rect(fx0, fz0, fx1, fz1, W.field, 'grass', 'Football Field');
      const L = (x0: number, x1: number, z0: number, z1: number) => b.slab(x0, x1, z0, z1, 0.035, 0.05, W.line, { outline: false });
      L(fx0 + 0.8, fx1 - 0.8, fz0 + 0.8, fz0 + 0.95);
      L(fx0 + 0.8, fx1 - 0.8, fz1 - 0.95, fz1 - 0.8);
      L(fx0 + 0.8, fx0 + 0.95, fz0 + 0.8, fz1 - 0.8);
      L(fx1 - 0.95, fx1 - 0.8, fz0 + 0.8, fz1 - 0.8);
      L(fx0 + 0.8, fx1 - 0.8, -59.57, -59.43);
      const cx = (fx0 + fx1) / 2;
      b.add(new THREE.RingGeometry(2.8, 3.0, 36, 1).rotateX(-Math.PI / 2), W.line, trs(cx, 0.05, -59.5), { outline: false });
      // gawang
      for (const [gz, s] of [[fz0 + 1.1, 1], [fz1 - 1.1, -1]] as [number, number][]) {
        for (const dx of [-2.2, 2.2]) b.cyl(cx + dx, 0, gz, 0.07, 2.2, W.white, { seg: 6, collide: true });
        b.box(cx, 2.15, gz, 4.5, 0.12, 0.12, W.white, { outline: false });
        b.box(cx, 0, gz - s * 0.9, 4.4, 2.1, 0.03, '#e8e4da', { outline: false });
      }
    }
    // ---- lapangan basket ----
    {
      const x0 = -121, x1 = -104, z0 = -70, z1 = -52;
      b.slab(x0, x1, z0, z1, 0, 0.035, W.court, { outline: false });
      rect(x0, z0, x1, z1, W.court, 'plaza', 'Basketball Court');
      const L = (a: number, c: number, d: number, e: number) => b.slab(a, c, d, e, 0.035, 0.05, W.line, { outline: false });
      L(x0 + 0.6, x1 - 0.6, z0 + 0.6, z0 + 0.75); L(x0 + 0.6, x1 - 0.6, z1 - 0.75, z1 - 0.6);
      L(x0 + 0.6, x0 + 0.75, z0 + 0.6, z1 - 0.6); L(x1 - 0.75, x1 - 0.6, z0 + 0.6, z1 - 0.6);
      L(x0 + 0.6, x1 - 0.6, -61.07, -60.93);
      const cx = (x0 + x1) / 2;
      for (const [hz, s] of [[z0 + 0.9, 1], [z1 - 0.9, -1]] as [number, number][]) {
        b.cyl(cx, 0, hz, 0.1, 3.4, W.metal, { seg: 6, collide: true });
        b.box(cx, 2.9, hz + s * 0.25, 1.8, 1.1, 0.08, W.white);
        b.add(new THREE.TorusGeometry(0.24, 0.03, 6, 16).rotateX(Math.PI / 2), '#e63946', trs(cx, 3.05, hz + s * 0.6), { outline: false });
      }
    }
    // gerbang sekolah dari Kebun Binatang
    for (const gx of [-128.2, -123.8]) { b.box(gx, 0, -43, 0.8, 3.6, 0.8, '#1d4e89', { collide: true }); b.sphere(gx, 3.9, -43, 0.4, '#e9c46a'); }
    b.box(-126, 3.2, -43, 5.2, 0.7, 0.4, '#1d4e89');
    signs.add('SCHOOL', trs(-126, 3.55, -42.78), 3.2, '#1d4e89');
    signs.add('SCHOOL', trs(-126, 3.55, -43.22, Math.PI), 3.2, '#1d4e89');
    // pohon & lampu
    // ---- dinding batas Sekolah–Taman Bukit (gerbang + jembatan kayu di z -84…-76) ----
    for (const [z0, z1] of [[-100, -84.4], [-75.6, -42.4]]) {
      b.slab(-100.9, -100.2, z0, z1, 0, 2.2, '#e9d8a6', { collide: true });
      b.slab(-101.0, -100.1, z0, z1, 2.2, 2.4, '#c8553d');
      for (let z = z0 + 4; z < z1 - 1; z += 4) b.box(-100.55, 0, z, 0.9, 2.5, 0.9, '#d4a373');
    }
    gateArch(-100.55, -80, 4.4, 'SUNRISE SCHOOL', '#1d4e89');
    // ---- parkir guru & sepeda motor ----
    b.slab(-148.5, -136.5, -85.6, -74.4, 0.03, 0.035, '#c9c3b5', { outline: false });
    rect(-148.5, -85.6, -136.5, -74.4, '#c9c3b5', 'plaza', 'Teachers\' Parking');
    const lot: Parked[] = [];
    for (const [x, kinds] of [[-145.5, ['car', 'car', null, 'car']], [-139.5, ['car', 'moto', 'car', 'angkot']]] as [number, (Kind | null)[]][]) {
      for (let i = 0; i < 4; i++) {
        const z = -84 + i * 2.7;
        b.slab(x - 2.4, x + 2.4, z - 1.4, z - 1.3, 0.035, 0.045, W.line, { outline: false });
        const k = kinds[i];
        if (k) lot.push({ kind: k, color: k === 'angkot' ? '#2a9d8f' : CAR_COLS[carK++ % CAR_COLS.length], x, z, ry: x < -142 ? Math.PI / 2 : -Math.PI / 2 });
      }
    }
    parkLot(lot);
    motoRow(-121.5, -46.6, 10, Math.PI);
    // ---- taman belajar (meja & kursi) di sisi barat gedung ----
    for (const [x, z] of [[-147.5, -89.5], [-147.5, -94.5]]) tableSet(x, z, Math.PI / 2, '#f6f3ea', '#1d4e89', '#e9c46a');
    for (const [x, z] of [[-116, -49.6], [-110, -49.6]]) tableSet(x, z, 0, '#a8774e', '#2a9d8f');
    for (let x = -148; x < -100; x += 7) tree(x, -98.6, 1.0, 'round');
    for (const [x, z] of [[-150, -80], [-150, -74], [-104, -48], [-131.5, -45], [-104, -72], [-148, -45.5], [-142, -45], [-137, -46]]) tree(x, z, 0.9);
    for (const [x, z] of [[-130, -74], [-122, -74], [-110, -86], [-140, -74]]) lamp(x, z);
    spots.school_gate = { id: 'school_gate', x: -126, y: 0, z: -45, r: 3, label: 'School gate' };
  }

  // ================================================================
  // PAGAR & GERBANG Kebun Binatang (Main Street) dan Taman Bunga (Sea Road)
  // ================================================================
  for (const [z0, z1] of [[-42, 3.5], [8.5, 28.2], [34.4, 67.4]]) fenceX(-100.5, z0, z1);
  // keduanya di samping jalan layang, bukan di kolongnya, supaya tidak terhalang tiang
  gateArch(-100.5, 6, 2.5, 'ZOO · KEBUN BINATANG', '#2d6a4f');
  gateArch(-100.5, 31.3, 3.1, 'FLOWER GARDEN', '#b5446e');
}
