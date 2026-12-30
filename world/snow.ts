import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GEO, WorldBuilder, roofGeo, trs, type PartOptions } from '../engine/builder';
import { only } from '../engine/cine';
import { curve, patchCurved, sharedMaterials, time } from '../engine/materials';
import { palette } from '../engine/palette';
import { createWaterMaterial } from './environment';
import { buildFoliage, nearFade } from './foliage';
import type { Ride, RideRun } from './funfair';
import {
  BRIDGES, CAVE, GONDOLA, HOUSES, ISLAND, LAKE2, NODES, PINES, RIVER2, ROWBOAT, SAFE, SKI_GATES, SKI_HALF, SKI_JUMPS, SKI_LEN, SNOW, SNOW_WATER,
  bridgeArc, lakeDist, pathDist, riverDist2, skiAt, skiNear, slopeAt, snowGrid, snowHeight,
} from './snowMap';
import { mkGroup, type WestCtx } from './westside';

/**
 * PEGUNUNGAN SALJU: pegunungan, hutan, sungai, danau, dan desa. Denah & tinggi tanahnya di snowMap.ts.
 * Gondola dan perahu memakai jadwal jam (Date.now), jadi semua pemain melihatnya di tempat yang sama.
 */
const S = {
  snow: '#f3f8fc', shade: '#e2edf5', path: '#dbe4ec', piste: '#fbfdff', rock: '#8e98a6', rock2: '#76808f', bed: '#7fa9bd', ice: '#cfeaf5',
  wood: '#a8774e', woodDark: '#77513a', dark: '#1d1a22', white: '#f6f3ea', red: '#c1121f', metal: '#9aa3ab', stone: '#a8a293', fire: '#ff9f1c', gold: '#ffd166',
};
const clock = () => Date.now() / 1000;
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** dua kendaraan bolak-balik di dua lajur; `at` = ujung tempat ia singgah */
function plan(lane: 0 | 1, now: number, dwell: number, travel: number): { u: number; at: 0 | 1 | null; back: boolean; left: number } {
  const half = dwell + travel, p = mod(now + lane * half, 2 * half), back = p >= half, q = back ? p - half : p;
  if (q < dwell) return { u: back ? 1 : 0, at: back ? 1 : 0, back, left: dwell - q };
  const e = smooth((q - dwell) / travel);
  return { u: back ? 1 - e : e, at: null, back, left: half - q };
}
interface Shuttle { id: string; name: string; nameId: [string, string]; dwell: number; travel: number; spots: [THREE.Vector3, THREE.Vector3]; pos: (lane: 0 | 1, u: number, out?: THREE.Vector3) => THREE.Vector3; yaw: number; seat: number }
/** wahana antar-jemput: naik di satu ujung, turun di ujung lainnya */
const shuttle = (o: Shuttle): Ride[] => ([0, 1] as const).map((end) => ({
  id: o.id, name: o.name, nameId: o.nameId[end], spot: o.spots[end],
  wait() {
    const now = clock(), s = ([0, 1] as const).map((l) => plan(l, now, o.dwell, o.travel));
    return s.some((x) => x.at === end) ? 0 : Math.ceil(Math.min(...s.filter((x) => (x.back ? 0 : 1) === end).map((x) => x.left)));
  },
  start(): RideRun {
    const t0 = clock(), lane: 0 | 1 = plan(0, t0, o.dwell, o.travel).at === end ? 0 : 1, leave = t0 + plan(lane, t0, o.dwell, o.travel).left, arrive = leave + o.travel;
    return {
      seat() {
        const now = clock(), pos = o.pos(lane, now >= arrive ? 1 - end : now < leave ? end : plan(lane, now, o.dwell, o.travel).u).clone();
        return { pos: pos.setY(pos.y + o.seat), yaw: o.yaw + (end ? Math.PI : 0) };
      },
      done: () => clock() >= arrive,
      locked: () => clock() >= leave,
      get exit() { return o.spots[clock() >= arrive ? (1 - end) as 0 | 1 : end]; },
    };
  },
}));

const G = { dx: GONDOLA.end[0] - GONDOLA.top[0], dz: GONDOLA.end[1] - GONDOLA.top[1] }, G_LEN = Math.hypot(G.dx, G.dz), HANG = 4.3;
export function gondolaAt(lane: 0 | 1, u: number, out = new THREE.Vector3()): THREE.Vector3 {
  const s = u * G_LEN, k = (lane ? 1 : -1) * GONDOLA.lane;
  const y = GONDOLA.topY + (GONDOLA.endY - GONDOLA.topY) * u + 9 * smooth(s / 18) * smooth((1 - u) * 1.6);
  return out.set(GONDOLA.top[0] + G.dx * u + (G.dz / G_LEN) * k, y, GONDOLA.top[1] + G.dz * u - (G.dx / G_LEN) * k);
}
const boatPos = (lane: 0 | 1, u: number, out = new THREE.Vector3()) => out.set(ROWBOAT.shore[0] + (ROWBOAT.isle[0] - ROWBOAT.shore[0]) * u, ROWBOAT.y, ROWBOAT.shore[1] + (lane ? 1 : -1) * ROWBOAT.lane);

/** sepasang papan ski + tongkat; ditempelkan ke tokoh yang sedang meluncur */
export function makeSkis(): THREE.Group {
  return mkGroup((w) => {
    for (const s of [-1, 1]) {
      w.box(s * 0.13, 0, 0.1, 0.11, 0.035, 1.7, '#e63946');
      w.add(GEO.box, '#e63946', trs(s * 0.13, 0.09, 1.05, 0, 0.11, 0.035, 0.3, -0.6));
      w.box(s * 0.13, 0.035, 0, 0.12, 0.05, 0.32, S.dark);
      w.add(GEO.cyl6, S.dark, trs(s * 0.42, 0.52, -0.1, 0, 0.018, 1.05, 0.018, -0.75));
      w.add(GEO.cyl10, S.gold, trs(s * 0.42, 0.2, -0.42, 0, 0.07, 0.02, 0.07, -0.75));
    }
  });
}

export function buildSnow(ctx: WestCtx): { rides: Ride[]; update: (t: number) => void } {
  const { group, signs, spots, rect, building } = ctx;
  const b = new WorldBuilder(), root = new THREE.Group();
  b.leaves = [];
  root.name = 'pegunungan-salju';
  group.add(root);
  const rng = (() => { let s = 77123; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const H = snowHeight;

  // ================= TANAH =================
  {
    const { h, nx, nz } = snowGrid(), pos: number[] = [], nor: number[] = [], uv: number[] = [];
    const at = (i: number, j: number) => h[Math.min(nz, Math.max(0, j)) * (nx + 1) + Math.min(nx, Math.max(0, i))], X = (i: number) => SNOW.x0 + i * SNOW.step, Z = (j: number) => SNOW.z0 + j * SNOW.step;
    const normal = (i: number, j: number) => { const a = at(i - 1, j) - at(i + 1, j), c = at(i, j - 1) - at(i, j + 1), k = 2 * SNOW.step, d = Math.hypot(a, c, k); return [a / d, k / d, c / d]; };
    const tri = (...p: [number, number][]) => {
      const ys = p.map(([i, j]) => at(i, j)), cx = (X(p[0][0]) + X(p[1][0]) + X(p[2][0])) / 3, cz = (Z(p[0][1]) + Z(p[1][1]) + Z(p[2][1])) / 3, y = (ys[0] + ys[1] + ys[2]) / 3;
      const n = p.map(([i, j]) => normal(i, j)), up = (n[0][1] + n[1][1] + n[2][1]) / 3, ski = skiNear(cx, cz).d, stripe = Math.sin(cx * 0.31 + cz * 0.17) * 0.05;
      const rocky = ski > SKI_HALF + 2 && y > 3 && up < (y > 66 ? 0.4 : 0.55) + stripe * 1.4 + Math.sin(cx * 0.11) * Math.cos(cz * 0.13) * 0.06;
      const col = y < SNOW_WATER - 0.4 ? S.bed : ski < SKI_HALF ? S.piste : rocky ? (up < 0.44 ? S.rock2 : S.rock) : pathDist(cx, cz) < 1.7 ? S.path : up < 0.84 ? S.shade : S.snow;
      const [u, v] = palette.uv(col, 'plain');
      // batu bersudut tajam, salju halus
      const a = [X(p[1][0]) - X(p[0][0]), ys[1] - ys[0], Z(p[1][1]) - Z(p[0][1])], c = [X(p[2][0]) - X(p[0][0]), ys[2] - ys[0], Z(p[2][1]) - Z(p[0][1])];
      const f = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], fl = Math.hypot(...f);
      if (rocky) for (const q of n) for (let k = 0; k < 3; k++) q[k] = f[k] / fl;
      p.forEach(([i, j], k) => { pos.push(X(i), ys[k], Z(j)); nor.push(...n[k]); uv.push(u, v); });
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { tri([i, j], [i, j + 1], [i + 1, j]); tri([i + 1, j], [i, j + 1], [i + 1, j + 1]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, sharedMaterials.world);
    m.receiveShadow = true;
    m.frustumCulled = false;
    group.add(m);
    ctx.b.addCollider(g, new THREE.Matrix4());
  }

  // ================= SUNGAI & DANAU =================
  {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], st = 4, ids = new Map<string, number>();
    const vert = (x: number, z: number) => { const k = `${x},${z}`; let i = ids.get(k); if (i === undefined) { i = pos.length / 3; pos.push(x, 0, z); nor.push(0, 1, 0); ids.set(k, i); } return i; };
    for (let x = -400; x < -212; x += st) for (let z = -24; z < 116; z += st) {
      const near = Math.min(riverDist2(x + 2, z + 2), Math.max(lakeDist(x + 2, z + 2), -30));
      if (near > 9 || ![[0, 0], [st, 0], [0, st], [st, st], [2, 2]].some(([a, c]) => H(x + a, z + c) < SNOW_WATER + 0.25)) continue;
      const a = vert(x, z), c = vert(x, z + st), d = vert(x + st, z), e = vert(x + st, z + st);
      idx.push(a, c, d, d, c, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    const mat = createWaterMaterial('#5ea9c9', '#9ed3e6', '#ffffff'), water = new THREE.Mesh(g, mat);
    water.position.y = SNOW_WATER;
    water.frustumCulled = false;
    root.add(water);
    // air terjun di hulu: pita air menuruni tebing
    const fall: number[] = [], fi: number[] = [];
    for (let k = 0; k <= 12; k++) { const x = -404 + k * 2, z = -6 + Math.sin(k * 0.8) * 0.8 + (k / 12) * 2; for (const s of [-1, 0, 1]) fall.push(x, Math.max(SNOW_WATER + 0.03, H(x, z) + 0.45 - Math.abs(s) * 0.35), z + s * (1.6 + k * 0.12)); if (k) for (const q of [0, 1]) { const o = (k - 1) * 3 + q; fi.push(o, o + 1, o + 3, o + 3, o + 1, o + 4); } }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fall, 3));
    fg.setIndex(fi);
    fg.computeVertexNormals();
    const fm = createWaterMaterial('#bfe6f4', '#e6f7fd', '#ffffff');
    fm.side = THREE.DoubleSide;
    const falls = new THREE.Mesh(fg, fm);
    falls.frustumCulled = false;
    root.add(falls);
    // bongkahan es & batu bersalju di tepi
    for (let k = 0; k < 46; k++) {
      const a = rng() * 6.28, q = 0.55 + rng() * 0.38, x = LAKE2.x + Math.cos(a) * LAKE2.rx * q, z = LAKE2.z + Math.sin(a) * LAKE2.rz * q;
      if (Math.abs(z - ROWBOAT.shore[1]) < 5.5 || Math.hypot(x - ISLAND.x, z - ISLAND.z) < ISLAND.r + 4) continue;
      const r = 0.7 + rng() * 1.6;
      b.add(GEO.cyl6, S.ice, trs(x, SNOW_WATER + 0.04, z, a, r, 0.22, r * 0.75), { outline: false, castShadow: false });
      b.add(GEO.cyl6, S.snow, trs(x, SNOW_WATER + 0.17, z, a, r * 0.86, 0.08, r * 0.62), { outline: false, castShadow: false });
    }
    const rockAt = (x: number, z: number) => { const y = H(x, z), r = 0.45 + rng() * 0.75; b.sphere(x, y + r * 0.15, z, r, rng() > 0.5 ? S.rock : S.rock2, { detail: 0, sy: 0.75, collide: true }); b.sphere(x, y + r * 0.5, z, r * 0.8, S.snow, { detail: 0, sy: 0.45, outline: false }); };
    for (let k = 0; k < 60; k++) { const a = (k / 60) * 6.283, x = LAKE2.x + Math.cos(a) * (LAKE2.rx + 3.4 + rng()), z = LAKE2.z + Math.sin(a) * (LAKE2.rz + 3.4 + rng()); if (riverDist2(x, z) > 3 && Math.abs(z - 72) > 7 && pathDist(x, z) > 2.4) rockAt(x, z); }
    for (let k = 1; k < RIVER2.length; k++) for (const s of [-1, 1]) for (const t of [0.2, 0.65]) {
      const [ax, az] = RIVER2[k - 1], [bx, bz] = RIVER2[k], l = Math.hypot(bx - ax, bz - az), x = ax + (bx - ax) * t + ((bz - az) / l) * s * 9.4, z = az + (bz - az) * t - ((bx - ax) / l) * s * 9.4;
      if (!BRIDGES.some((q) => Math.hypot(x - q.x, z - q.z) < 17) && pathDist(x, z) > 2.4 && lakeDist(x, z) > 3 && riverDist2(x, z) > 2.5) rockAt(x, z);
    }
  }

  // ================= HUTAN =================
  const caps: THREE.BufferGeometry[] = [];
  const GREEN = ['#4b985a', '#5ea867', '#4b985a'];
  const pine = (x: number, z: number, s: number) => {
    const y = H(x, z);
    b.cyl(x, y - 0.4, z, 0.24 * s, 3.2 * s, '#6b4a33', { surf: 'bark', seg: 6, collide: true });
    [[1.95, 1.75, 2.3], [3.3, 1.38, 2.1], [4.55, 0.95, 1.9]].forEach(([h, r, l], k) => {
      b.cone(x, y + h * s, z, r * s, l * s, GREEN[k], 6);
      caps.push(GEO.cone6.clone().applyMatrix4(trs(x, y + (h + l * 0.66) * s, z, 0, r * 0.8 * s, l * 0.78 * s, r * 0.8 * s)));
    });
  };
  for (const p of PINES) pine(p.x, p.z, p.s);
  // semak, tunggul, dan batang tumbang di dalam hutan
  for (let k = 0; k < 130; k++) {
    const x = -430 + rng() * 210, z = -64 + rng() * 186, y = H(x, z);
    if (y < 0 || y > 9 || pathDist(x, z) < 2.6 || riverDist2(x, z) < 4 || lakeDist(x, z) < 5 || skiNear(x, z).d < 10 || SAFE.some((q) => Math.hypot(x - q.x, z - q.z) < Math.min(q.r, 13))) continue;
    if (k % 4 === 0) { b.cyl(x, y - 0.2, z, 0.38, 0.75, '#6b4a33', { surf: 'bark', collide: true }); b.cyl(x, y + 0.55, z, 0.4, 0.1, S.snow, { outline: false }); }
    else if (k % 9 === 0) { const a = rng() * 3; b.add(GEO.cyl10, '#6b4a33', trs(x, y + 0.28, z, a, 0.32, 4, 0.32, Math.PI / 2), { surf: 'bark', collide: true }); b.add(GEO.box, S.snow, trs(x, y + 0.6, z, a, 0.36, 0.08, 3.7), { outline: false }); }
    else { b.sphere(x, y + 0.25, z, 0.55 + rng() * 0.35, S.snow, { detail: 0, sy: 0.7 }); }
  }
  // puncak-puncak es kecil di atas tebing
  for (let k = 0; k < 90; k++) {
    const x = -450 + rng() * 270, z = -150 + rng() * 270, y = H(x, z);
    if (y < 14 || slopeAt(x, z) < 0.5 || skiNear(x, z).d < 12) continue;
    const r = 0.8 + rng() * 1.8;
    b.sphere(x, y, z, r, k % 2 ? S.rock : S.rock2, { detail: 0, sy: 0.8 });
    b.sphere(x, y + r * 0.5, z, r * 0.8, S.snow, { detail: 0, sy: 0.45, outline: false });
  }

  // ================= ALAT BERSAMA =================
  /** bagian-bagian di sekitar satu titik yang diputar */
  const local = (x: number, y: number, z: number, ry: number) => {
    const m = trs(x, y, z, ry);
    return {
      box: (lx: number, ly: number, lz: number, w: number, h: number, d: number, col: string, o: PartOptions & { rx?: number; rz?: number } = {}) => b.add(GEO.box, col, m.clone().multiply(trs(lx, ly + h / 2, lz, 0, w, h, d, o.rx ?? 0, o.rz ?? 0)), { ...o, collide: false }) ?? (o.collide && ctx.b.addCollider(GEO.box, m.clone().multiply(trs(lx, ly + h / 2, lz, 0, w, h, d, o.rx ?? 0, o.rz ?? 0)))),
      sign: (t: string, lx: number, ly: number, lz: number, a: number, w: number, bg: string) => signs.add(t, m.clone().multiply(trs(lx, ly, lz, a)), w, bg),
      m,
    };
  };
  const flames: THREE.Object3D[] = [];
  const campfire = (x: number, z: number) => {
    const y = H(x, z);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283; b.sphere(x + Math.cos(a) * 0.75, y + 0.08, z + Math.sin(a) * 0.75, 0.24, S.rock2, { detail: 0 }); }
    for (let k = 0; k < 3; k++) b.add(GEO.cyl6, '#6b4a33', trs(x, y + 0.2, z, (k / 3) * 3.14, 0.1, 1.1, 0.1, 1.35), { outline: false });
    ctx.b.addCollider(GEO.cyl6, trs(x, y + 0.4, z, 0, 0.8, 0.8, 0.8));
    const f = mkGroup((w) => { w.cone(0, 0, 0, 0.42, 1.1, S.fire, 6, { outline: false }); w.cone(0.05, 0, 0.05, 0.25, 0.75, '#ffe08a', 6, { outline: false }); });
    f.position.set(x, y + 0.2, z);
    root.add(f);
    flames.push(f);
    for (const [dx, dz, r] of [[1.9, 0, 0], [-1.9, 0.3, 0.3]]) b.add(GEO.cyl10, '#8a5a3c', trs(x + dx, H(x + dx, z + dz) + 0.25, z + dz, r, 0.26, 1.8, 0.26, Math.PI / 2), { surf: 'bark', collide: true });
  };
  const post = (x: number, z: number, ry: number, lines: [string, string][]) => {
    const l = local(x, H(x, z), z, ry);
    l.box(0, -0.2, 0, 0.16, 1.2 + lines.length * 0.62, 0.16, S.woodDark, { collide: true });
    lines.forEach(([t, bg], k) => { const y = 0.95 + (lines.length - 1 - k) * 0.6; l.box(0, y - 0.24, 0.12, 2.5, 0.5, 0.08, bg); l.sign(t, 0, y, 0.18, 0, 2.3, bg); });
    l.box(0, 0.95 + lines.length * 0.6 - 0.2, 0.05, 0.7, 0.1, 0.4, S.snow, { outline: false });
  };
  const snowman = (x: number, z: number, ry: number, hat = S.red) => {
    const y = H(x, z), l = local(x, y, z, ry);
    b.sphere(x, y + 0.5, z, 0.62, S.snow, { collide: true }); b.sphere(x, y + 1.35, z, 0.45, S.snow); b.sphere(x, y + 1.98, z, 0.32, S.snow);
    b.add(GEO.cone6, '#f4722b', l.m.clone().multiply(trs(0, 1.98, 0.42, 0, 0.06, 0.36, 0.06, Math.PI / 2)), { outline: false });
    for (const s of [-1, 1]) { l.box(s * 0.12, 2.05, 0.28, 0.06, 0.06, 0.06, S.dark, { outline: false }); l.box(s * 0.62, 1.4, 0, 0.7, 0.05, 0.05, '#6b4a33', { outline: false, rz: s * 0.5 }); }
    for (const q of [1.2, 1.45]) l.box(0, q, 0.42, 0.07, 0.07, 0.07, S.dark, { outline: false });
    b.cyl(x, y + 2.22, z, 0.36, 0.06, hat); b.cyl(x, y + 2.26, z, 0.22, 0.34, hat);
  };
  const lamp = (x: number, z: number) => {
    const y = H(x, z);
    b.cyl(x, y - 0.2, z, 0.09, 3.6, S.dark, { seg: 6, collide: true });
    b.box(x, y + 3.3, z, 0.46, 0.46, 0.46, '#ffe9a8', { outline: false });
    b.box(x, y + 3.76, z, 0.62, 0.1, 0.62, S.dark); b.box(x, y + 3.86, z, 0.56, 0.12, 0.56, S.snow, { outline: false });
  };

  // ================= GERBANG DARI SEKOLAH, KEBUN BINATANG & TAMAN BUNGA =================
  for (const [z, text] of [[1.5, 'SNOWY MOUNTAINS'], [-77, 'SNOWY MOUNTAINS'], [58.5, 'SNOWY MOUNTAINS']] as [number, string][]) {
    for (const s of [-1, 1]) { b.box(-152.3, -0.3, z + s * 2.7, 0.9, 4.6, 0.9, '#5a7fa8', { collide: true }); b.sphere(-152.3, 4.55, z + s * 2.7, 0.62, S.snow, { detail: 0, sy: 0.6 }); }
    b.box(-152.3, 3.4, z, 0.5, 0.9, 5.4, '#3a6ea5', { collide: true }); b.box(-152.3, 4.3, z, 0.7, 0.2, 5.6, S.snow, { outline: false });
    for (const a of [1, -1]) signs.add(text, trs(-152.3 + a * 0.27, 3.85, z, a * Math.PI / 2), 4.6, '#3a6ea5');
    for (let k = -4; k <= 4; k++) b.cone(-152.3, 2.95, z + k * 0.55, 0.08, -0.5, S.ice, 6, { outline: false, leaf: false });
  }
  post(-157, 5.6, 1.35, [['VILLAGE ↑', '#3a6ea5'], ['BEWARE: WILD ANIMALS', S.red]]);

  // ================= DESA =================
  HOUSES.forEach((h, i) => {
    const y = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, c]) => H(h.x + (a * h.w) / 2, h.z + (c * h.d) / 2))), top = H(h.x, h.z);
    building({ x: h.x, y: top - 0.02, z: h.z, w: h.w, d: h.d, h: h.h, color: h.color, face: h.face, sign: h.sign, signBg: h.signBg, roof: 'gable', roofColor: S.snow, label: h.label });
    if (top - y > 0.05) b.box(h.x, y - 0.6, h.z, h.w + 0.3, top - y + 0.6, h.d + 0.3, S.stone, { collide: false });
    const turn = h.face === 'e' || h.face === 'w', cx = h.x + (turn ? 0.8 : h.w * 0.27), cz = h.z + (turn ? h.d * 0.27 : 0.8);
    b.box(cx, top + h.h + 0.6, cz, 0.9, 2.5, 0.9, '#9c5a45'); b.box(cx, top + h.h + 3.1, cz, 1.1, 0.16, 1.1, S.snow, { outline: false });
    // gundukan salju di kaki dinding
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.78 + i, sx = h.x + Math.sign(Math.cos(a)) * (h.w / 2 + 0.1), sz = h.z + Math.sign(Math.sin(a)) * (h.d / 2 + 0.1); b.sphere(sx, H(sx, sz) + 0.05, sz, 0.75, S.snow, { detail: 0, sy: 0.6, outline: false }); }
  });
  for (const [x, z] of [[-160, 4.6], [-160, -2.4], [-175, 4.8], [-189, -5], [-213, -4], [-222, 8], [-199, 20], [-191, -26], [-221, 66], [-218, 80], [-256, 124]]) lamp(x, z);
  // plaza: api unggun besar, pohon berhias, bangku
  campfire(-195, 6.2);
  {
    const x = -194, z = -6;
    b.cyl(x, 0, z, 2.1, 0.45, S.stone, { seg: 16, collide: true });
    pine(x, z, 1.5);
    for (let k = 0; k < 26; k++) { const a = k * 2.4, q = k / 26, r = 2.5 * (1 - q) + 0.25; b.sphere(x + Math.cos(a) * r, 3.2 + q * 5.6, z + Math.sin(a) * r, 0.17, ['#e63946', '#ffd166', '#4ea8de', '#9b5de5'][k % 4], { detail: 0, outline: false }); }
    b.add(GEO.ico0, '#ffd60a', trs(x, 10, z, 0, 0.5, 0.5, 0.5));
  }
  snowman(-187.5, 7.4, 0.4); snowman(-163, -5, 1.2, '#2a6f97'); snowman(-214, 7.5, -0.4, '#6d597a'); snowman(-222, 63, -1.2);
  // kereta luncur & tumpukan kayu bakar
  for (const [x, z] of [[-176.5, -13], [-200, 10.8], [-296, -41], [-363, 101]]) { const y = H(x, z); for (let k = 0; k < 6; k++) b.add(GEO.cyl6, k % 2 ? '#8a5a3c' : '#a4693a', trs(x, y + 0.2 + (k > 2 ? (k > 4 ? 0.6 : 0.3) : 0), z + (k % 3 - 1) * 0.36 + (k > 2 ? 0.18 : 0), 0, 0.17, 1.4, 0.17, 0, Math.PI / 2)); b.box(x, y + 0.98, z + 0.15, 1.45, 0.1, 0.7, S.snow, { outline: false }); }
  // rak papan ski di depan tempat sewa
  for (let k = 0; k < 6; k++) b.add(GEO.box, ['#e63946', '#ffd166', '#2a9d8f'][k % 3], trs(-187.8 + k * 0.3, 1.0, -7.2, 0, 0.12, 1.9, 0.05, -0.15));
  b.box(-187, 0.9, -7.35, 2.2, 0.1, 0.1, S.woodDark);
  // sudut kota lama menuju papan arah
  post(-220, 9, 1.57, [['BRIDGE · FOREST ←', '#40916c'], ['LAKE · BOAT ←', '#2a6f97'], ['SKI FINISH →', S.red]]);
  post(-263, 25.5, 1.57, [['FOREST →', '#40916c'], ['TIGER VALLEY ↑', S.red]]);
  post(-313, -19, 0.3, [['CABIN →', '#40916c'], ['BEAR CAVE ←', S.red]]);
  post(-372, 78, 1.3, [['TIGERS! KEEP OUT', S.red], ['CAMP ←', '#40916c']]);
  post(-257, 124.6, 0, [['GONDOLA TO SUMMIT', '#5a189a']]);

  // ================= JEMBATAN MELENGKUNG =================
  for (const q of BRIDGES) {
    const l = local(q.x, 0, q.z, q.ry), n = 18, y = (s: number) => bridgeArc(q, s);
    for (let k = 0; k < n; k++) {
      const a = -q.len / 2 + (k / n) * q.len, c = a + q.len / n, ya = y(a), yc = y(c), run = Math.hypot(c - a, yc - ya), rx = -Math.atan2(yc - ya, c - a), my = (ya + yc) / 2, mz = (a + c) / 2;
      const seg = (lx: number, dy: number, w: number, h: number, col: string, o: PartOptions = {}) => { const m = l.m.clone().multiply(trs(lx, my + dy, mz, 0, w, h, run + 0.06, rx)); b.add(GEO.box, col, m, { ...o, collide: false }); if (o.collide) ctx.b.addCollider(GEO.box, m); };
      seg(0, -0.13, q.w, 0.26, k % 2 ? S.wood : '#b5835a', { collide: true });
      seg(0, -0.5, q.w * 0.8, 0.5, S.stone, { outline: false });
      for (const s of [-1, 1]) {
        seg(s * (q.w / 2 - 0.06), 0.95, 0.16, 0.14, S.red); seg(s * (q.w / 2 - 0.06), 0.45, 0.1, 0.1, S.red, { outline: false });
        seg(s * (q.w / 2 - 0.06), 1.05, 0.2, 0.08, S.snow, { outline: false });
        ctx.b.addCollider(GEO.box, l.m.clone().multiply(trs(s * (q.w / 2), my + 0.6, mz, 0, 0.2, 1.3, run + 0.1, rx)));
        l.box(s * (q.w / 2 - 0.06), ya - 0.1, a, 0.2, 1.25, 0.2, S.red);
      }
    }
    for (const e of [-1, 1]) for (const s of [-1, 1]) { l.box(s * (q.w / 2 - 0.06), -0.2, (e * q.len) / 2, 0.42, 2.0, 0.42, S.red); l.box(s * (q.w / 2 - 0.06), 1.8, (e * q.len) / 2, 0.5, 0.16, 0.5, S.snow, { outline: false }); }
    // tumpuan batu di tepi sungai
    for (const e of [-1, 1]) l.box(0, -4, e * q.len * 0.31, q.w * 0.78, 4 + y(q.len * 0.31) - 0.5, 1.5, S.stone, { surf: 'stone' });
    const hw = q.ry ? q.len / 2 : q.w / 2, hd = q.ry ? q.w / 2 : q.len / 2;
    rect(q.x - hw, q.z - hd, q.x + hw, q.z + hd, '#d64545', 'pier', q.name);
  }

  // ================= LINTASAN SKI =================
  for (const [i, g] of SKI_GATES.entries()) {
    const p = skiAt(g.s), col = i % 2 ? '#2a6fdb' : '#e63946';
    for (const s of [-1, 1]) {
      const side = g.side + s * 1.9, x = p.x - p.dz * side, z = p.z + p.dx * side, y = H(x, z);
      b.cyl(x, y - 0.1, z, 0.05, 1.9, col, { seg: 6 });
      b.add(GEO.box, col, trs(x, y + 1.5, z, Math.atan2(p.dx, p.dz), 0.75, 0.5, 0.04));
    }
  }
  for (const s of SKI_JUMPS) {
    const p = skiAt(s), ry = Math.atan2(p.dx, p.dz), l = local(p.x, H(p.x, p.z), p.z, ry);
    l.box(0, -0.35, 0, 4.4, 0.8, 3.2, S.ice, { rx: -0.2 }); l.box(0, -0.27, 0.05, 4.2, 0.8, 3.1, S.piste, { rx: -0.2, outline: false });
    for (const q of [-1, 1]) l.box(q * 2.3, 0, 1.3, 0.12, 1.5, 0.12, '#f4722b');
  }
  // pagar oranye di tikungan
  for (let s = 14; s < SKI_LEN - 16; s += 7) {
    const p = skiAt(s), q = skiAt(s + 7), turn = p.dx * q.dz - p.dz * q.dx;
    if (Math.abs(turn) < 0.2) continue;
    const side = -Math.sign(turn) * (SKI_HALF + 1), x = p.x - p.dz * side, z = p.z + p.dx * side, x2 = q.x - q.dz * side, z2 = q.z + q.dx * side, y = H(x, z), y2 = H(x2, z2), len = Math.hypot(x2 - x, z2 - z, y2 - y);
    b.cyl(x, y - 0.2, z, 0.06, 1.4, S.dark, { seg: 6, outline: false });
    b.add(GEO.box, '#f4722b', trs((x + x2) / 2, (y + y2) / 2 + 0.75, (z + z2) / 2, Math.atan2(x2 - x, z2 - z), 0.05, 0.6, len, -Math.asin((y2 - y) / len)), { outline: false });
  }
  const arch = (s: number, text: string, col: string) => {
    const p = skiAt(s), l = local(p.x, H(p.x, p.z), p.z, Math.atan2(p.dx, p.dz));
    for (const q of [-1, 1]) l.box(q * 5, -0.4, 0, 0.5, 5.2, 0.5, col, { collide: true });
    l.box(0, 4, 0, 10.5, 1.1, 0.4, col); l.box(0, 5.1, 0, 10.6, 0.16, 0.6, S.snow, { outline: false });
    for (const a of [0, Math.PI]) l.sign(text, 0, 4.55, a ? -0.22 : 0.22, a, 6, col);
  };
  arch(3, 'SKI START', S.red); arch(SKI_LEN - 5, 'FINISH', '#2a6fdb');
  rect(-396, -108, -388, -100, S.red, 'building', 'Ski Start');
  rect(-200, -55, -192, -49, '#2a6fdb', 'building', 'Ski Finish');

  // ================= GONDOLA =================
  const yaw = Math.atan2(G.dx, G.dz);
  const station = ([x, z]: [number, number], deck: number, out: 1 | -1, title: string) => {
    const l = local(x, deck, z, yaw), hw = 4.6;
    l.box(0, -1.2, -out * 2.6, hw * 2, 1.2, 7.6, '#cfc6b3', { collide: true });
    for (const s of [-1, 1]) {
      l.box(s * (hw + 0.9), -0.62, -out * 2.6, 2.1, 0.5, 4.4, '#bdb4a0', { collide: true, rz: -s * 0.24 });
      for (const q of [-out * 5.8, -out * 0.2]) l.box(s * (hw - 0.4), 0, q, 0.3, 6, 0.3, S.metal, { collide: true });
      l.box(s * (hw - 0.4), 0, -out * 6.1, 0.2, 1, 0.2, S.dark);
    }
    l.box(0, -0.55, -out * 6.9, 5.4, 0.5, 2.1, '#bdb4a0', { collide: true, rx: -out * 0.24 });
    b.add(roofGeo, S.snow, l.m.clone().multiply(trs(0, 6, -out * 3, 0, hw * 2 + 1, 2.2, 8)), {});
    l.box(0, 5.6, -out * 3, hw * 2, 0.4, 7.6, '#3d5a80');
    b.add(GEO.cyl16, '#e63946', l.m.clone().multiply(trs(0, HANG + 0.05, -out * 3, 0, GONDOLA.lane, 0.22, GONDOLA.lane)));
    for (const s of [out, -out]) l.sign(title, 0, 5.8, s === out ? out * 0.86 : -out * 6.86, s > 0 ? 0 : Math.PI, 6.4, '#5a189a');
    rect(x - 5, z - 5, x + 5, z + 5, '#9b5de5', 'building', out > 0 ? 'Summit Station' : 'Lake Gondola');
  };
  station(GONDOLA.top, GONDOLA.topY - 0.05, 1, 'SUMMIT · PUNCAK'); station(GONDOLA.end, GONDOLA.endY - 0.05, -1, 'SNOW GONDOLA');
  {
    const p = new THREE.Vector3(), q = new THREE.Vector3(), n = 64;
    for (const lane of [0, 1] as const) for (let i = 0; i < n; i++) {
      gondolaAt(lane, i / n, p); gondolaAt(lane, (i + 1) / n, q);
      const len = p.distanceTo(q);
      b.add(GEO.box, S.dark, trs((p.x + q.x) / 2, (p.y + q.y) / 2 + HANG, (p.z + q.z) / 2, yaw, 0.09, 0.09, len + 0.05, -Math.asin((q.y - p.y) / len)), { outline: false });
    }
    for (const u of [0.085, 0.285, 0.6, 0.9]) {
      const x = GONDOLA.top[0] + G.dx * u, z = GONDOLA.top[1] + G.dz * u, y0 = H(x, z), top = gondolaAt(0, u, p).y + HANG;
      b.cyl(x, y0 - 1.5, z, 1, 2, S.stone, { collide: true }); b.cyl(x, y0, z, 0.42, top - y0, S.metal, { collide: true });
      b.add(GEO.box, '#e63946', trs(x, top + 0.35, z, yaw, GONDOLA.lane * 2 + 1.2, 0.35, 0.5));
      for (const lane of [0, 1] as const) { gondolaAt(lane, u, p); b.box(p.x, top + 0.02, p.z, 0.2, 0.22, 0.6, S.dark, { outline: false, ry: yaw }); }
    }
    for (let i = 1; i < 60; i++) { const x = GONDOLA.top[0] + (G.dx * i) / 60, z = GONDOLA.top[1] + (G.dz * i) / 60; rect(x - 0.7, z - 0.9, x + 0.7, z + 0.9, '#9b5de5', 'plaza'); }
  }
  const cabins = (['#e63946', '#2a6fdb'] as const).map((col) => {
    const g = mkGroup((w) => {
      w.box(0, -0.12, 0, 2.1, 0.12, 3.0, S.dark);
      for (const s of [-1, 1]) {
        w.box(s * 1.0, 0, 0, 0.1, 0.8, 3.0, col); w.box(0, 0, s * 1.45, 2.1, 0.8, 0.1, col);
        for (const z of [-1.45, 1.45]) w.box(s * 1.0, 0.8, z, 0.1, 1.3, 0.1, S.white, { outline: false });
      }
      w.box(0, 2.1, 0, 2.3, 0.18, 3.2, col); w.box(0, 2.28, 0, 2.2, 0.12, 3.1, S.snow, { outline: false });
      w.box(0, 0, 0, 1.6, 0.42, 0.5, S.wood); w.box(0, 2.28, 0, 0.14, HANG - 2.2, 0.14, S.dark); w.box(0, HANG - 0.12, 0, 0.3, 0.3, 1.0, S.metal);
    });
    g.rotation.y = yaw;
    root.add(g);
    return g;
  });

  // ================= DERMAGA, PERAHU & PULAU =================
  const pier = (x0: number, x1: number, z: number, label: string) => {
    b.slab(x0, x1, z - 0.95, z + 0.95, 0.05, 0.3, S.wood, { outline: true }); ctx.b.addCollider(GEO.box, trs((x0 + x1) / 2, 0.1, z, 0, x1 - x0, 0.4, 1.9));
    for (let x = x0 + 0.5; x < x1; x += 0.8) b.slab(x - 0.03, x + 0.03, z - 0.95, z + 0.95, 0.3, 0.31, S.woodDark, { outline: false });
    for (const s of [-1, 1]) for (const x of [x0 + 0.2, (x0 + x1) / 2, x1 - 0.2]) { b.cyl(x, -3.5, z + s * 0.98, 0.12, 4.5, S.woodDark, { seg: 6 }); b.sphere(x, 1.02, z + s * 0.98, 0.17, S.snow, { detail: 0, outline: false }); }
    rect(x0, z - 1.5, x1, z + 1.5, S.wood, 'pier', label);
  };
  pier(-232, -220.5, 72, 'Boat Dock'); pier(-285, -272.6, 72, 'Island Dock');
  post(-219, 75.4, 1.57, [['ROWING BOAT', '#2a6f97'], ['TO THE ISLAND ←', '#2a6f97']]);
  const boats = (['#c1440e', '#2a9d8f'] as const).map((col) => {
    const oars: THREE.Object3D[] = [];
    const g = mkGroup((w) => {
      w.box(0, -0.28, 0, 1.0, 0.16, 2.9, S.woodDark);
      for (const s of [-1, 1]) { w.add(GEO.box, col, trs(s * 0.58, 0.02, 0, 0, 0.1, 0.62, 2.9, 0, -s * 0.2)); w.add(GEO.box, col, trs(s * 0.3, 0.04, 1.75, s * -0.72, 0.1, 0.6, 1.0)); }
      w.box(0, -0.25, -1.45, 1.15, 0.6, 0.1, col); w.box(0, 0.06, -0.5, 1.1, 0.08, 0.36, S.wood); w.box(0, 0.06, 0.7, 1.05, 0.08, 0.3, S.wood);
      w.cyl(0, 0.0, 1.9, 0.05, 0.8, S.woodDark, { seg: 6 }); w.box(0, 0.75, 1.9, 0.26, 0.3, 0.26, '#ffe08a');
    });
    for (const s of [-1, 1]) { const o = mkGroup((w) => { w.box(s * 0.75, -0.03, 0, 1.9, 0.06, 0.06, S.wood); w.box(s * 1.75, -0.06, 0, 0.5, 0.05, 0.2, S.wood); }); o.position.set(s * 0.6, 0.36, 0.05); g.add(o); oars.push(o); }
    root.add(g);
    return { g, oars };
  });
  // menara lentera di pulau
  {
    const { x, z } = ISLAND, y = H(x, z);
    b.cyl(x, y - 0.4, z, 3.2, 0.7, S.stone, { seg: 16, collide: true });
    b.cyl(x, y + 0.3, z, 1.7, 5.2, '#e8eef4', { rTop: 1.2, seg: 10, collide: true, surf: 'stone' });
    b.cyl(x, y + 5.5, z, 1.7, 0.25, S.dark, { seg: 16 }); b.cyl(x, y + 5.75, z, 0.85, 1.3, '#ffe08a', { outline: false }); b.cone(x, y + 7.05, z, 1.6, 1.5, S.snow, 8, { leaf: false });
    b.box(x + 1.62, y + 0.3, z, 0.12, 1.9, 1.0, '#5b4636', { outline: false });
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283, q = 6.6; if (Math.cos(a) > 0.8) continue; const px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; b.cyl(px, H(px, pz) - 0.1, pz, 0.12, 0.9, S.stone, { seg: 6 }); b.sphere(px, H(px, pz) + 0.95, pz, 0.22, '#ffd98a', { detail: 0, outline: false }); }
    snowman(x + 6, z + 7, 0.8, '#2a9d8f');
    rect(x - 2, z - 2, x + 2, z + 2, S.gold, 'building', 'Lantern Island');
  }

  // ================= HUTAN: GUA BERUANG, POS API UNGGUN, PERKEMAHAN =================
  campfire(-296, -36); campfire(-368, 108); campfire(-384, -104); campfire(-266, 124.5);
  {
    const [x, z] = CAVE, y = H(x, z);
    for (const [dx, dz, r, h] of [[-3.4, 0, 2.6, 1.3], [3.4, -0.2, 2.7, 1.2], [0, -4.2, 4.4, 1.0], [-2.2, -2.6, 3, 1.5], [2.4, -2.8, 3, 1.4]]) b.sphere(x + dx, y + 0.6, z + dz, r, dx > 0 ? S.rock : S.rock2, { detail: 0, sy: h, collide: true });
    b.sphere(x, y + 3.9, z - 1.4, 3.4, S.rock2, { detail: 0, sy: 0.45, collide: true }); b.sphere(x, y + 4.6, z - 2, 3.9, S.snow, { detail: 0, sy: 0.35, outline: false });
    b.add(GEO.cyl16, S.dark, trs(x, y + 1.2, z - 0.35, 0, 1.65, 0.3, 1.65, Math.PI / 2), { outline: false });
    for (const [dx, dz] of [[-2, 3], [1.6, 3.6], [2.6, 2.2]]) b.add(GEO.cyl6, S.white, trs(x + dx, H(x + dx, z + dz) + 0.08, z + dz, dx, 0.06, 0.7, 0.06, 1.57), { outline: false });
    rect(x - 4, z - 4, x + 4, z + 2, S.rock2, 'building', 'Bear Cave');
    spots.snow_cave = { id: 'snow_cave', x, y: H(x, z + 4), z: z + 4, r: 4.5, label: 'Bear cave' };
  }
  for (const [x, z, ry, col] of [[-374, 103, 0.7, '#e76f51'], [-373, 110.5, 1.9, '#2a9d8f']] as const) {
    const l = local(x, H(x, z) - 0.1, z, ry);
    for (const s of [-1, 1]) l.box(s * 0.85, 0.75, 0, 0.1, 2.5, 3, col, { rz: s * 0.62, surf: 'fabric' });
    l.box(0, 2.05, 0, 0.3, 0.14, 3.1, S.snow, { outline: false }); l.box(0, 0, -1.4, 2.6, 0.9, 0.1, col); ctx.b.addCollider(GEO.box, l.m.clone().multiply(trs(0, 0.8, 0, 0, 2.4, 1.6, 3)));
  }
  rect(-376, 101, -362, 112, '#e76f51', 'plaza', 'West Camp');
  // igloo dekat lembah harimau
  { const x = -352, z = 116, y = H(x, z); b.sphere(x, y, z, 2.3, S.ice, { collide: true }); b.add(GEO.cyl10, S.snow, trs(x + 2, y + 0.3, z, 0, 0.95, 1.6, 0.95, 0, Math.PI / 2), { collide: true }); b.add(GEO.cyl10, S.dark, trs(x + 2.8, y + 0.3, z, 0, 0.7, 0.06, 0.7, 0, Math.PI / 2), { outline: false }); }

  const place = (id: string, x: number, z: number, r: number, label: string) => { spots[id] = { id, x, y: Math.max(0, H(x, z)), z, r, label }; };
  place('snow_island', ISLAND.x + 3.4, ISLAND.z, 4.5, 'Lantern tower'); place('snow_camp', NODES.camp[0], NODES.camp[1], 6, 'West Camp'); place('snow_cabin', -300, -40, 5, 'Forest cabin');
  place('snow_bridge', NODES.b2n[0], NODES.b2n[1], 5, 'Forest Bridge'); place('snow_igloo', -347, 116, 4.5, 'Igloo');

  // ================= GABUNG =================
  const built = b.build(sharedMaterials.world, sharedMaterials.outline);
  root.add(built.group);
  const low = built.group.getObjectByName('daun-lowpoly');
  if (low) only.flat.push(low);
  root.add(buildFoliage(b.leaves, true));
  const capMesh = new THREE.Mesh(mergeGeometries(caps)!, nearFade(patchCurved(new THREE.MeshToonMaterial({ color: S.snow, gradientMap: (sharedMaterials.world as THREE.MeshToonMaterial).gradientMap }))));
  capMesh.castShadow = capMesh.receiveShadow = true;
  capMesh.frustumCulled = false;
  root.add(capMesh);
  ctx.b.addCollider(built.collider, new THREE.Matrix4());

  // ================= SALJU TURUN =================
  const flakes = (() => {
    const n = 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = rng();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: time },
      vertexShader: /* glsl */ `
        uniform float uTime; varying float vA;
        void main() {
          vec3 box = vec3(44.0, 24.0, 44.0), p = position * box;
          p.y -= uTime * (1.3 + fract(position.x * 91.0) * 1.2);
          p.xz += vec2(sin(uTime * 0.7 + position.y * 30.0), cos(uTime * 0.5 + position.x * 30.0)) * 0.7 + vec2(uTime * 0.8, 0.0);
          p = mod(p - cameraPosition, box) - box * 0.5 + cameraPosition;
          vec4 v = viewMatrix * vec4(p, 1.0);
          vA = smoothstep(22.0, 12.0, -v.z) * smoothstep(0.6, 2.0, -v.z);
          gl_Position = projectionMatrix * v;
          gl_PointSize = clamp((26.0 + fract(position.z * 57.0) * 34.0) / max(0.5, -v.z), 1.5, 9.0);
        }`,
      fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vec3(1.0), vA * 0.85 * smoothstep(0.5, 0.2, d)); }',
    });
    const m = new THREE.Points(g, mat);
    m.frustumCulled = false; m.renderOrder = 8; m.userData.noComicEdge = true;
    group.add(m);
    return m;
  })();

  const bob = (k: number, t: number) => Math.sin(t * 1.2 + k * 2) * 0.05;
  const topSpot = new THREE.Vector3(), endSpot = new THREE.Vector3();
  topSpot.set(GONDOLA.top[0] - Math.sin(yaw) * 2.6, GONDOLA.topY - 0.05, GONDOLA.top[1] - Math.cos(yaw) * 2.6);
  endSpot.set(GONDOLA.end[0] + Math.sin(yaw) * 2.6, GONDOLA.endY - 0.05, GONDOLA.end[1] + Math.cos(yaw) * 2.6);
  const s0 = skiAt(1.5), fin = skiAt(SKI_LEN);
  return {
    rides: [
      ...shuttle({ id: 'snowgondola', name: 'Snow Gondola', nameId: ['Gondola ke Ujung Danau', 'Gondola ke Puncak Gunung'], dwell: GONDOLA.dwell, travel: GONDOLA.travel, spots: [topSpot, endSpot], pos: gondolaAt, yaw, seat: 0.45 }),
      ...shuttle({ id: 'snowboat', name: 'Rowing Boat', nameId: ['Perahu Kecil ke Pulau', 'Perahu Kecil ke Desa'], dwell: ROWBOAT.dwell, travel: ROWBOAT.travel, spots: [new THREE.Vector3(-227.8, 0.3, 72), new THREE.Vector3(-277.2, 0.3, 72)], pos: boatPos, yaw: -Math.PI / 2, seat: 0.36 }),
      // papan ski dikemudikan sendiri oleh pemain: lihat game/ski.ts
      { id: 'ski', name: 'Ski Slope', nameId: 'Papan Ski', spot: new THREE.Vector3(s0.x, s0.y, s0.z), start: () => ({ seat: () => ({ pos: new THREE.Vector3(fin.x, fin.y + 0.45, fin.z), yaw: 0 }), done: () => true, exit: new THREE.Vector3(fin.x, fin.y + 0.2, fin.z) }) },
    ],
    update: (t) => {
      const now = clock(), c = curve.uCurveCenter.value;
      root.visible = c.x < 60;
      flakes.visible = c.x < -150 && c.y > -4;
      if (!root.visible) return;
      for (const l of [0, 1] as const) {
        gondolaAt(l, plan(l, now, GONDOLA.dwell, GONDOLA.travel).u, cabins[l].position);
        const s = plan(l, now, ROWBOAT.dwell, ROWBOAT.travel), { g, oars } = boats[l];
        boatPos(l, s.u, g.position);
        g.position.y += bob(l, t);
        g.rotation.set(0, -Math.PI / 2 + (s.back ? Math.PI : 0), Math.sin(t * 0.9 + l) * 0.02);
        const w = s.at === null ? t * 3 : 0;
        oars.forEach((o, k) => o.rotation.set(0, Math.sin(w) * 0.45 * (k ? -1 : 1), (k ? -1 : 1) * (s.at === null ? 0.22 + Math.cos(w) * 0.12 : -0.1)));
      }
      flames.forEach((f, k) => { f.scale.set(1 + Math.sin(t * 11 + k) * 0.1, 1 + Math.sin(t * 8 + k * 2) * 0.18, 1 + Math.cos(t * 9 + k) * 0.1); f.rotation.y = t * 1.5 + k; });
    },
  };
}
