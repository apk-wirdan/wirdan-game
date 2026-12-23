import * as THREE from 'three';
import { GEO, trs, type WorldBuilder } from '../engine/builder';
import { curve } from '../engine/materials';
import { mkGroup, type WestCtx } from './westside';

/**
 * KEBUN BINATANG (x -152…-100, z -42…12): enam kandang di sepanjang jalan
 * berbentuk salib. Masuk dari Main Street, Sekolah, atau Taman Bunga.
 */
const P = { grass: '#8cc27e', path: '#e4d3a6', sand: '#e3c58d', wood: '#a8774e', woodDark: '#77513a', white: '#f6f3ea', dark: '#1d1a22', rock: '#a8a293', rock2: '#8c8678', leaf: '#5ea867' };

/** kaki empat sederhana */
const legs = (w: WorldBuilder, dx: number, dz: number, h: number, r: number, col: string) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.cyl(sx * dx, 0, sz * dz, r, h, col, { seg: 6 });
};
const eyes = (w: WorldBuilder, x: number, y: number, z: number, r = 0.05) => {
  for (const s of [-1, 1]) w.sphere(s * x, y, z, r, P.dark, { detail: 0, outline: false });
};

const ANIMALS = {
  elephant: (w: WorldBuilder) => {
    const c = '#8d99ae';
    legs(w, 0.45, 0.7, 1.0, 0.24, c);
    w.add(GEO.ico1, c, trs(0, 1.6, 0, 0, 0.95, 0.9, 1.35));
    w.sphere(0, 2.0, 1.5, 0.62, c);
    for (const s of [-1, 1]) {
      w.add(GEO.ico1, '#a5afc0', trs(s * 0.72, 2.05, 1.3, s * 0.4, 0.48, 0.58, 0.1));
      w.add(GEO.cone6, P.white, trs(s * 0.26, 1.55, 2.05, 0, 0.07, 0.5, 0.07, Math.PI / 2 + 0.3));
    }
    for (let k = 0; k < 5; k++) w.add(GEO.cyl10, c, trs(0, 1.75 - k * 0.27, 2.05 + Math.sin(k * 0.7) * 0.14, 0, 0.2 - k * 0.025, 0.34, 0.2 - k * 0.025));
    eyes(w, 0.4, 2.2, 1.95, 0.07);
    w.box(0, 1.2, -1.4, 0.07, 0.7, 0.07, c);
  },
  giraffe: (w: WorldBuilder) => {
    const c = '#f0c05a', s2 = '#a4693a';
    legs(w, 0.3, 0.55, 1.7, 0.11, c);
    w.add(GEO.ico1, c, trs(0, 2.0, 0, 0, 0.5, 0.52, 0.95));
    w.add(GEO.cyl10, c, trs(0, 3.1, 0.95, 0, 0.17, 2.4, 0.17, 0.25));
    w.add(GEO.ico1, c, trs(0, 4.35, 1.45, 0, 0.22, 0.24, 0.42));
    for (const s of [-1, 1]) { w.cyl(s * 0.1, 4.5, 1.25, 0.03, 0.3, s2, { seg: 6 }); w.sphere(s * 0.1, 4.83, 1.25, 0.06, s2, { detail: 0 }); }
    eyes(w, 0.19, 4.42, 1.6);
    for (const [x, y, z] of [[0.45, 2.1, 0.3], [0.45, 2.2, -0.35], [-0.45, 2.1, 0.2], [-0.45, 2.15, -0.45], [0, 2.5, 0], [0, 2.45, -0.5]]) w.sphere(x, y, z, 0.17, s2, { detail: 0, outline: false });
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) w.sphere(s * 0.14, 2.6 + k * 0.42, 0.83 + k * 0.11, 0.09, s2, { detail: 0, outline: false });
  },
  lion: (w: WorldBuilder) => {
    const c = '#e0a458';
    legs(w, 0.22, 0.45, 0.6, 0.1, c);
    w.add(GEO.ico1, c, trs(0, 0.85, 0, 0, 0.36, 0.36, 0.75));
    w.add(GEO.ico1, '#9c5a2b', trs(0, 1.2, 0.72, 0, 0.5, 0.52, 0.34));
    w.sphere(0, 1.22, 0.95, 0.29, c);
    w.sphere(0, 1.12, 1.2, 0.12, P.white, { detail: 0 });
    w.sphere(0, 1.18, 1.31, 0.05, P.dark, { detail: 0, outline: false });
    eyes(w, 0.13, 1.32, 1.2);
    w.add(GEO.box, c, trs(0, 1.0, -0.95, 0, 0.06, 0.06, 0.6, 0.5));
    w.sphere(0, 1.18, -1.2, 0.12, '#9c5a2b', { detail: 0 });
  },
  orangutan: (w: WorldBuilder) => {
    const c = '#c65d21';
    w.add(GEO.ico1, c, trs(0, 0.62, 0, 0, 0.42, 0.52, 0.36));
    w.sphere(0, 1.25, 0.08, 0.3, c);
    w.add(GEO.ico1, '#e8b48a', trs(0, 1.2, 0.27, 0, 0.21, 0.2, 0.13));
    eyes(w, 0.08, 1.28, 0.39, 0.035);
    for (const s of [-1, 1]) {
      w.add(GEO.cyl10, c, trs(s * 0.5, 0.65, 0.1, 0, 0.1, 1.0, 0.1, 0, s * 0.25));
      w.sphere(s * 0.62, 0.15, 0.1, 0.12, '#e8b48a', { detail: 0 });
      w.sphere(s * 0.22, 0.14, 0.2, 0.17, c, { detail: 0 });
    }
  },
  penguin: (w: WorldBuilder) => {
    w.add(GEO.ico1, '#2b2d42', trs(0, 0.42, 0, 0, 0.25, 0.4, 0.23));
    w.add(GEO.ico1, P.white, trs(0, 0.38, 0.08, 0, 0.19, 0.31, 0.18), { outline: false });
    w.sphere(0, 0.85, 0.02, 0.18, '#2b2d42');
    w.add(GEO.cone6, '#f4a261', trs(0, 0.84, 0.24, 0, 0.05, 0.16, 0.05, Math.PI / 2));
    eyes(w, 0.08, 0.91, 0.17, 0.03);
    for (const s of [-1, 1]) {
      w.add(GEO.box, '#2b2d42', trs(s * 0.26, 0.45, 0, 0, 0.05, 0.42, 0.16, 0, s * 0.3));
      w.box(s * 0.1, 0, 0.08, 0.12, 0.05, 0.2, '#f4a261');
    }
  },
  komodo: (w: WorldBuilder) => {
    const c = '#6b705c';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.box(sx * 0.32, 0, sz * 0.5, 0.18, 0.28, 0.2, c);
    w.add(GEO.ico1, c, trs(0, 0.38, 0, 0, 0.32, 0.24, 0.85));
    w.add(GEO.ico1, c, trs(0, 0.48, 0.98, 0, 0.17, 0.15, 0.4));
    w.add(GEO.cone6, c, trs(0, 0.32, -1.35, 0, 0.18, 1.5, 0.14, -Math.PI / 2));
    w.box(0, 0.43, 1.42, 0.05, 0.02, 0.25, '#e63946', { outline: false });
    eyes(w, 0.13, 0.57, 1.15, 0.035);
  },
};
type Animal = keyof typeof ANIMALS;

export function buildZoo(ctx: WestCtx): { update: (t: number) => void } {
  const { b, group, signs, spots, rect, building, tree, lamp, bench } = ctx;
  b.slab(-152, -100, -42, 12.5, -6, 0, P.grass, { collide: true, outline: false });
  rect(-152, -42, -100, 12.5, P.grass, 'grass');
  const path = (x0: number, x1: number, z0: number, z1: number, y = 0.06) => { b.slab(x0, x1, z0, z1, 0, y, P.path, { outline: false }); rect(x0, z0, x1, z1, P.path, 'plaza'); };
  path(-149, -100, -4, 4);
  path(-130, -122, -42.4, 12.5, 0.064);

  // ---------- kandang: pagar + papan nama + hewan yang berjalan pelan ----------
  const actors: { g: THREE.Group; cx: number; cz: number; rx: number; rz: number; speed: number; phase: number; hop: number }[] = [];
  const put = (kind: Animal, cx: number, cz: number, rx: number, rz: number, speed: number, phase: number, hop = 0.04, scale = 1) => {
    const g = mkGroup(ANIMALS[kind]);
    g.scale.setScalar(scale);
    group.add(g);
    actors.push({ g, cx, cz, rx, rz, speed, phase, hop });
  };
  const pen = (x0: number, x1: number, z0: number, z1: number, ground: string, sign: string, signSide: 'n' | 's', label: string) => {
    b.slab(x0, x1, z0, z1, 0, 0.05, ground, { outline: false });
    rect(x0, z0, x1, z1, ground, 'building', label);
    const side = (xa: number, za: number, xb: number, zb: number) => {
      const len = Math.hypot(xb - xa, zb - za), n = Math.round(len / 2);
      for (let i = 0; i <= n; i++) b.box(xa + ((xb - xa) * i) / n, 0, za + ((zb - za) * i) / n, 0.18, 1.35, 0.18, P.woodDark, { outline: false });
      for (const y of [0.45, 0.95]) b.slab(Math.min(xa, xb) - 0.05, Math.max(xa, xb) + 0.05, Math.min(za, zb) - 0.05, Math.max(za, zb) + 0.05, y, y + 0.14, P.wood);
      b.addCollider(GEO.box, trs((xa + xb) / 2, 0.9, (za + zb) / 2, 0, Math.abs(xb - xa) + 0.2, 1.8, Math.abs(zb - za) + 0.2));
    };
    side(x0, z0, x1, z0); side(x0, z1, x1, z1); side(x0, z0, x0, z1); side(x1, z0, x1, z1);
    const sz = signSide === 's' ? z1 + 0.15 : z0 - 0.15, cx = (x0 + x1) / 2;
    b.box(cx, 0.9, sz, 3.5, 1.0, 0.12, P.woodDark);
    signs.add(sign, trs(cx, 1.4, sz + (signSide === 's' ? 0.08 : -0.08), signSide === 's' ? 0 : Math.PI), 3.3, '#2d6a4f');
  };
  const boulder = (x: number, z: number, r: number, h = 0.7) => b.sphere(x, r * h * 0.3, z, r, r > 1 ? P.rock : P.rock2, { sy: h, detail: 0 });
  const pool = (x: number, z: number, rx: number, rz: number) => {
    b.add(GEO.cyl16, P.rock, trs(x, 0.06, z, 0, rx + 0.3, 0.1, rz + 0.3), { outline: false });
    b.add(GEO.cyl16, '#6cc5d4', trs(x, 0.09, z, 0, rx, 0.1, rz), { outline: false });
  };

  pen(-149, -132, -39, -24, P.sand, 'ELEPHANTS · GAJAH', 's', 'Elephants');
  pool(-145, -35.5, 2.6, 1.9);
  boulder(-134.5, -37, 1.3);
  put('elephant', -140, -31, 4.6, 3.2, 0.09, 0);
  put('elephant', -139.5, -31, 5, 3.6, 0.09, 2.6, 0.05, 0.6);

  pen(-149, -132, -20, -6, '#cdbb72', 'GIRAFFES · JERAPAH', 's', 'Giraffes');
  tree(-146, -17.5, 1.1);
  put('giraffe', -140, -13, 5, 3.4, 0.1, 1);
  put('giraffe', -140, -13, 5, 3.4, 0.1, 4, 0.05, 0.75);

  pen(-120, -103, -39, -24, P.sand, 'LIONS · SINGA', 's', 'Lions');
  for (const [x, z, r] of [[-106, -36, 2.2], [-108.6, -37, 1.5], [-104.6, -33.6, 1.2]]) boulder(x, z, r, 0.8);
  put('lion', -112.5, -31, 4.6, 3.6, 0.14, 0);
  put('lion', -112.5, -31, 4.6, 3.6, 0.14, 3, 0.04, 0.8);

  pen(-120, -103, -20, -6, '#9ccf87', 'ORANGUTANS', 's', 'Orangutans');
  // panggung panjat
  for (const [x, z] of [[-115, -15], [-108, -15], [-111.5, -10.5]]) { b.cyl(x, 0, z, 0.2, 3.2, P.woodDark, { seg: 6 }); b.cyl(x, 3.2, z, 1.2, 0.2, P.wood, { seg: 10 }); }
  b.box(-111.5, 3.0, -15, 7, 0.12, 0.12, P.wood);
  tree(-105.3, -17.8, 0.9);
  b.sphere(-111.5, 3.9, -10.5, 0.3, '#ffd166', { detail: 0 });
  put('orangutan', -112, -8.6, 4, 1.0, 0.25, 0, 0.18);
  put('orangutan', -111.5, -13, 2.6, 1.0, 0.3, 2, 0.18, 0.75);

  pen(-149, -132, 5.2, 11.4, '#dfeaf0', 'PENGUINS · PINGUIN', 'n', 'Penguins');
  pool(-145, 8.6, 2.8, 1.9);
  for (const [x, z, r] of [[-134, 10, 1.1], [-148, 10.6, 0.8]]) b.sphere(x, 0.2, z, r, '#ffffff', { detail: 0, sy: 0.7 });
  for (let k = 0; k < 4; k++) put('penguin', -137.6, 8.4, 2.6, 1.5, 0.28, k * 1.5, 0.09, k === 3 ? 0.75 : 1);

  pen(-120, -109, 5.2, 11.4, '#c9b27c', 'KOMODO DRAGONS', 'n', 'Komodo Dragons');
  boulder(-118, 10, 1.1, 0.6);
  put('komodo', -114, 8.4, 3.4, 1.5, 0.1, 0, 0);

  // ---------- loket, kios, bangku, lampu ----------
  building({ x: -104.6, z: 8.8, w: 5, d: 4, h: 3.1, color: '#ffd166', face: 'n', sign: 'ZOO TICKETS', signBg: '#2d6a4f', awning: ['#2d6a4f', '#fdf6e3'], label: 'Zoo Tickets' });
  for (const [x, z, r] of [[-131, -22, Math.PI / 2], [-121, -22, -Math.PI / 2], [-131, 1.8, 0], [-116, 3.4, Math.PI]] as number[][]) bench(x, z, r);
  for (const [x, z] of [[-130.6, -5], [-121.4, -5], [-130.6, -30], [-121.4, -30], [-106, 4.6]]) lamp(x, z);
  for (const [x, z] of [[-150.6, -41], [-150.6, -22], [-150.6, -2], [-101.8, -22], [-101.8, -40], [-131, 11.6]]) tree(x, z, 0.9);
  spots.elephants = { id: 'elephants', x: -140.5, y: 0, z: -22, r: 3.2, label: 'Elephant House' };

  return {
    update: (t) => {
      const c = curve.uCurveCenter.value;
      for (const a of actors) {
        // hewan yang jauh tidak digambar (hemat di HP)
        a.g.visible = Math.hypot(a.cx - c.x, a.cz - c.z) < 95;
        if (!a.g.visible) continue;
        const u = t * a.speed + a.phase;
        a.g.position.set(a.cx + Math.sin(u) * a.rx, 0.05 + Math.abs(Math.sin(t * 4 + a.phase)) * a.hop, a.cz + Math.cos(u) * a.rz);
        a.g.rotation.y = Math.atan2(Math.cos(u) * a.rx, -Math.sin(u) * a.rz);
      }
    },
  };
}
