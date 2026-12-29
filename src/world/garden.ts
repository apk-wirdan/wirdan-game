import * as THREE from 'three';
import { GEO, trs, type WorldBuilder } from '../engine/builder';
import { createWaterMaterial } from './environment';
import type { Ride, RideRun } from './funfair';
import { mkGroup, type WestCtx } from './westside';

/**
 * TAMAN BUNGA (x -152…-100, z 12,5…68): hamparan bunga, rumah kaca, kincir angin, dan
 * danau dengan perahu angsa. Tiga perahu berkeliling pulau dan bergiliran singgah di dermaga.
 * Jadwal memakai jam (Date.now) agar semua pemain melihat perahu di tempat yang sama.
 */
export const LAKE = { x: -131, z: 38, rx: 16, rz: 13.5 };
export const BOAT = { n: 3, dwell: 10, travel: 50, rx: 11, rz: 9, y: -0.42 };
const PERIOD = BOAT.dwell + BOAT.travel;
const clock = () => Date.now() / 1000;
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** keadaan perahu k pada detik `now`; sudut 0 = di dermaga (timur) */
export function boatAt(k: number, now: number): { angle: number; docked: boolean; left: number } {
  const p = mod(now + (k * PERIOD) / BOAT.n, PERIOD);
  if (p < BOAT.dwell) return { angle: 0, docked: true, left: BOAT.dwell - p };
  return { angle: smooth((p - BOAT.dwell) / BOAT.travel) * Math.PI * 2, docked: false, left: PERIOD - p };
}
const boatPos = (a: number, out: THREE.Vector3) => out.set(LAKE.x + Math.cos(a) * BOAT.rx, BOAT.y, LAKE.z + Math.sin(a) * BOAT.rz);
const boatYaw = (a: number) => Math.atan2(-Math.sin(a) * BOAT.rx, Math.cos(a) * BOAT.rz);

const F = { grass: '#93cb7f', path: '#efdcb8', wood: '#a8774e', woodDark: '#77513a', stone: '#a8a293', stone2: '#8c8678', white: '#f6f3ea', dark: '#1d1a22', leaf: '#5ea867', soil: '#8a5a3c' };
const PETALS = ['#e63946', '#ffd166', '#f15bb5', '#ffffff', '#9b5de5', '#ff8fab', '#f4a261'];

export function buildGarden(ctx: WestCtx): { rides: Ride[]; update: (t: number) => void } {
  const { b, group, signs, spots, rect, building, tree, lamp, bench } = ctx;
  const X0 = -152, X1 = -100, Z0 = 12.5, Z1 = 67.6;

  // ================= TANAH + LUBANG DANAU =================
  // empat lempeng mengelilingi kotak danau, lalu cincin halus dari tepi elips ke kotak itu
  const bx0 = LAKE.x - LAKE.rx - 2, bx1 = LAKE.x + LAKE.rx + 2, bz0 = LAKE.z - LAKE.rz - 2, bz1 = LAKE.z + LAKE.rz + 2;
  for (const [x0, x1, z0, z1] of [[X0, X1, Z0, bz0], [X0, X1, bz1, Z1], [X0, bx0, bz0, bz1], [bx1, X1, bz0, bz1]]) b.slab(x0, x1, z0, z1, -6, 0, F.grass, { collide: true, outline: false });
  rect(X0, Z0, X1, Z1, F.grass, 'grass');
  {
    const hx = (bx1 - bx0) / 2, hz = (bz1 - bz0) / 2;
    // sudut dibagi rata + sudut kotak yang tepat, supaya tidak ada celah
    const corner = Math.atan2(hz, hx);
    const angles = [...Array.from({ length: 56 }, (_, i) => (i / 56) * Math.PI * 2), corner, Math.PI - corner, Math.PI + corner, 2 * Math.PI - corner].sort((a, c) => a - c);
    const top: number[] = [], wall: number[] = [], ti: number[] = [], wi: number[] = [];
    const R = 3;
    for (const a of angles) {
      const c = Math.cos(a), s = Math.sin(a);
      const e = 1 / Math.hypot(c / LAKE.rx, s / LAKE.rz), q = Math.min(hx / Math.max(1e-6, Math.abs(c)), hz / Math.max(1e-6, Math.abs(s)));
      for (let k = 0; k <= R; k++) { const r = e + ((q - e) * k) / R; top.push(LAKE.x + c * r, 0, LAKE.z + s * r); }
      wall.push(LAKE.x + c * e, 0, LAKE.z + s * e, LAKE.x + c * e, -2.2, LAKE.z + s * e);
    }
    const n = angles.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      for (let k = 0; k < R; k++) { const p = i * (R + 1) + k, q = j * (R + 1) + k; ti.push(p, q, p + 1, p + 1, q, q + 1); }
      wi.push(i * 2, i * 2 + 1, j * 2, j * 2, i * 2 + 1, j * 2 + 1);
    }
    const mk = (pos: number[], idx: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    b.add(mk(top, ti), F.grass, new THREE.Matrix4(), { collide: true, outline: false });
    b.add(mk(wall, wi), F.soil, new THREE.Matrix4(), { collide: true, outline: false });
    b.slab(bx0, bx1, bz0, bz1, -2.4, -2.2, '#4f8f8a', { collide: true, outline: false });
    // peta: elips dari beberapa pita
    for (let k = 0; k < 9; k++) {
      const z = LAKE.z - LAKE.rz + ((k + 0.5) / 9) * LAKE.rz * 2, h = LAKE.rz / 9;
      const w = LAKE.rx * Math.sqrt(Math.max(0, 1 - ((z - LAKE.z) / LAKE.rz) ** 2));
      rect(LAKE.x - w, z - h, LAKE.x + w, z + h, '#6cc5d4', 'water', k === 6 ? 'Flower Lake' : undefined);
    }
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(LAKE.rx * 2 + 1, LAKE.rz * 2 + 1, 10, 10).rotateX(-Math.PI / 2), createWaterMaterial('#3c9fb5', '#6cc5d4', '#e9fbff', 0.38));
  water.position.set(LAKE.x, -0.55, LAKE.z);
  group.add(water);
  // batu tepi danau + pagar tak terlihat (celah di dermaga)
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2, x = LAKE.x + Math.cos(a) * (LAKE.rx + 0.25), z = LAKE.z + Math.sin(a) * (LAKE.rz + 0.25);
    if (Math.cos(a) > 0 && Math.abs(z - LAKE.z) < 2) continue;
    b.sphere(x, 0.05, z, 0.62 + (k % 3) * 0.12, k % 2 ? F.stone : F.stone2, { detail: 0, sy: 0.6 });
    b.addCollider(GEO.box, trs(x, 0.45, z, -a, 0.3, 0.9, 1.75));
    if (k % 5 === 0) for (let j = 0; j < 3; j++) { // alang-alang & teratai
      const r = 0.88 - j * 0.03;
      b.cyl(LAKE.x + Math.cos(a + j * 0.04) * LAKE.rx * r, -0.7, LAKE.z + Math.sin(a + j * 0.04) * LAKE.rz * r, 0.04, 1.1 + j * 0.2, F.leaf, { seg: 6, outline: false });
    }
    if (k % 8 === 3) {
      const lx = LAKE.x + Math.cos(a) * LAKE.rx * 0.86, lz = LAKE.z + Math.sin(a) * LAKE.rz * 0.86;
      b.cyl(lx, -0.49, lz, 0.55, 0.05, '#52b788', { seg: 10, outline: false });
      b.sphere(lx + 0.1, -0.33, lz, 0.17, '#ff8fab', { detail: 0, outline: false });
    }
  }
  // pulau kecil dengan gazebo
  b.cyl(LAKE.x, -2.2, LAKE.z, 5.2, 2.2, F.grass, { seg: 16, collide: true, outline: false });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.cyl(LAKE.x + Math.cos(a) * 2.2, 0, LAKE.z + Math.sin(a) * 2.2, 0.11, 2.5, F.white, { seg: 6 }); }
  b.cone(LAKE.x, 2.5, LAKE.z, 3.1, 1.6, '#ff8fab', 6);
  for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; b.sphere(LAKE.x + Math.cos(a) * 4.2, 0.22, LAKE.z + Math.sin(a) * 4.2, 0.28, PETALS[k % PETALS.length], { detail: 0, outline: false, leaf: 'flower' }); }

  // ================= DERMAGA =================
  const dx0 = LAKE.x + BOAT.rx + 1.25, dx1 = LAKE.x + LAKE.rx + 1.6;
  b.slab(dx0, dx1, LAKE.z - 1.5, LAKE.z + 1.5, -0.12, 0.14, F.wood, { collide: true });
  for (let x = dx0 + 0.4; x < dx1; x += 0.8) b.slab(x - 0.03, x + 0.03, LAKE.z - 1.5, LAKE.z + 1.5, 0.14, 0.15, F.woodDark, { outline: false });
  for (const s of [-1, 1]) {
    for (const x of [dx0 + 0.15, (dx0 + dx1) / 2, dx1 - 0.15]) b.cyl(x, -2.2, LAKE.z + s * 1.42, 0.12, 3.3, F.woodDark, { seg: 6 });
    b.slab(dx0, dx1, LAKE.z + s * 1.42 - 0.05, LAKE.z + s * 1.42 + 0.05, 0.9, 1.0, F.wood);
    b.addCollider(GEO.box, trs((dx0 + dx1) / 2, 0.6, LAKE.z + s * 1.45, 0, dx1 - dx0, 1.1, 0.12));
  }
  rect(dx0, LAKE.z - 1.5, dx1, LAKE.z + 1.5, F.wood, 'pier', 'Boat Dock');
  for (const s of [-1, 1]) b.box(dx1 + 0.4, 0, LAKE.z + s * 2.4, 0.14, 3, 0.14, F.woodDark, { collide: true });
  b.box(dx1 + 0.4, 2.4, LAKE.z, 0.16, 1.2, 5, '#1d4e89');
  signs.add('SWAN BOATS · PERAHU', trs(dx1 + 0.5, 3, LAKE.z, Math.PI / 2), 4.4, '#1d4e89');

  // ================= JALAN SETAPAK =================
  const path = (x0: number, x1: number, z0: number, z1: number, y = 0.06) => { b.slab(x0, x1, z0, z1, 0, y, F.path, { outline: false }); rect(x0, z0, x1, z1, F.path, 'plaza'); };
  path(dx1, X1, 35.5, 40.5);
  path(-107.5, X1, 28.6, 34, 0.063); // dari gerbang
  path(-111.5, -107.5, 16.5, 63, 0.064);
  path(-149, -111.5, 16.5, 20, 0.063);
  path(-149, -111.5, 57.5, 61, 0.063);
  path(-128, -124, Z0, 16.5, 0.064);

  // ================= HAMPARAN BUNGA =================
  const tulip = (x: number, z: number, col: string, h = 0.5) => {
    b.box(x, 0.12, z, 0.05, h, 0.05, F.leaf, { outline: false, castShadow: false });
    b.sphere(x, 0.18 + h, z, 0.17, col, { leaf: 'flower', detail: 0, sy: 1.25, outline: false, castShadow: false });
  };
  const bed = (x0: number, x1: number, z0: number, z1: number, cols: string[], label?: string) => {
    b.slab(x0, x1, z0, z1, 0, 0.14, F.soil, { outline: false });
    for (const [a, c, d, e] of [[x0, x1, z0, z0 + 0.15], [x0, x1, z1 - 0.15, z1], [x0, x0 + 0.15, z0, z1], [x1 - 0.15, x1, z0, z1]]) b.slab(a, c, d, e, 0, 0.26, F.white, { outline: false });
    rect(x0, z0, x1, z1, cols[0], 'grass', label);
    let row = 0;
    for (let z = z0 + 0.5; z < z1 - 0.3; z += 0.75, row++) for (let x = x0 + 0.5 + (row % 2) * 0.3; x < x1 - 0.3; x += 0.75) tulip(x, z, cols[row % cols.length], 0.4 + ((row * 7 + Math.round(x * 3)) % 4) * 0.06);
  };
  bed(-148, -141, 62.2, 66.4, ['#e63946', '#ff8fab']);
  bed(-139, -131, 62.2, 66.4, ['#ffd166', '#f4a261']);
  bed(-129, -121, 62.2, 66.4, ['#9b5de5', '#c8b6ff']);
  bed(-119, -113, 62.2, 66.4, ['#f15bb5', '#ffffff']);
  bed(-106, -102, 43.5, 52, ['#e63946', '#ffd166', '#f15bb5'], 'Tulips');
  bed(-106, -102, 54, 62.5, ['#ffffff', '#ff8fab']);
  bed(-106, -102, 23, 27.6, ['#9b5de5', '#ffd166']);
  bed(-146, -138, 13.4, 15.8, ['#ffffff', '#ffd166']);
  // gerbang lengkung bunga
  for (const z of [27, 50]) {
    for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI; b.sphere(-109.5 + Math.cos(a) * 2.4, 0.5 + Math.sin(a) * 2.9, z, 0.42, k % 2 ? F.leaf : PETALS[(k / 2) % PETALS.length], { detail: 0, leaf: k % 2 ? 'bush' : 'flower' }); }
  }

  // ================= RUMAH KACA & KINCIR ANGIN =================
  building({ x: -104.5, z: 17.6, w: 7, d: 5, h: 3.6, color: '#cfeee6', face: 's', sign: 'GREENHOUSE', signBg: '#2d6a4f', roof: 'gable', roofColor: '#9ed8c6', trim: F.white, label: 'Greenhouse' });
  const mill = { x: -148, z: 26 };
  b.add(new THREE.CylinderGeometry(1.5, 2.3, 7, 10), F.white, trs(mill.x, 3.5, mill.z), { collide: true });
  b.cone(mill.x, 7, mill.z, 2, 1.7, '#c8553d', 8);
  b.box(mill.x + 2.0, 0, mill.z, 0.5, 2.1, 1.1, F.woodDark, { outline: false });
  rect(mill.x - 2.3, mill.z - 2.3, mill.x + 2.3, mill.z + 2.3, '#c8553d', 'building', 'Windmill');
  const blades = mkGroup((w: WorldBuilder) => {
    for (let k = 0; k < 4; k++) w.add(GEO.box, k % 2 ? '#fdf6e3' : '#ff8fab', trs(0, 0, 0, 0, 0.12, 3.4, 0.8, (k * Math.PI) / 2).multiply(trs(0, 0.55, 0)));
    w.sphere(0, 0, 0, 0.3, F.woodDark, { detail: 0 });
  });
  blades.position.set(mill.x + 2.0, 6.6, mill.z);
  group.add(blades);

  // pagar tanaman di utara (celah ke Kebun Binatang) + bangku, lampu, pohon
  for (const [x0, x1] of [[-152, -130], [-122, -100]]) {
    b.slab(x0, x1, Z0 - 0.35, Z0 + 0.35, 0, 1.3, F.leaf, { collide: true });
    for (let x = x0 + 1; x < x1; x += 2) b.sphere(x, 1.35, Z0, 0.2, PETALS[Math.abs(Math.round(x)) % PETALS.length], { detail: 0, outline: false, leaf: 'flower' });
  }
  for (const [x, z, r] of [[-112.4, 45, -Math.PI / 2], [-112.4, 31, -Math.PI / 2], [-131, 56.4, Math.PI], [-122, 56.4, Math.PI], [-136, 21.2, 0], [-120, 21.2, 0]] as number[][]) bench(x, z, r);
  for (const [x, z] of [[-112.3, 34.4], [-112.3, 41.6], [-127, 21.3], [-141, 56.3], [-115, 56.3], [-141, 21.3], [-106.6, 41.8]]) lamp(x, z);
  for (const [x, z] of [[-150.4, 17], [-150.4, 34], [-150.4, 43], [-150.4, 52], [-150.4, 61], [-113.5, 25], [-113.5, 52.5], [-117, 15], [-133, 15]]) tree(x, z, 0.85);
  spots.boat_dock = { id: 'boat_dock', x: dx1 + 1, y: 0, z: LAKE.z, r: 3, label: 'Boat dock' };
  spots.windmill = { id: 'windmill', x: mill.x + 4.6, y: 0, z: mill.z - 1, r: 2.6, label: 'Windmill' };

  // ================= PERAHU ANGSA =================
  const boats = ['#ffffff', '#ffc8dd', '#bde0fe'].map((col) => {
    const g = mkGroup((w) => {
      w.box(0, -0.25, 0, 1.5, 0.35, 2.6, col);
      for (const s of [-1, 1]) {
        w.box(s * 0.72, 0.1, 0, 0.14, 0.4, 2.6, col);
        w.add(GEO.ico1, col, trs(s * 0.88, 0.32, -0.25, 0, 0.16, 0.42, 1.0)); // sayap
        w.box(s * 0.62, 0.4, -0.55, 0.07, 1.65, 0.07, F.woodDark, { outline: false });
      }
      w.box(0, 0.1, -1.25, 1.5, 0.45, 0.14, col);
      w.add(GEO.cone6, col, trs(0, 0.55, -1.5, 0, 0.45, 0.9, 0.3, -0.7)); // ekor
      w.box(0, 0.1, -0.3, 1.25, 0.32, 0.5, F.wood);                       // bangku
      w.box(0, 2.05, -0.5, 1.6, 0.1, 1.4, '#ff8fab');                      // atap
      w.add(GEO.ico1, col, trs(0, 0.15, 1.3, 0, 0.7, 0.42, 0.5));         // dada
      w.add(GEO.cyl10, col, trs(0, 0.95, 1.55, 0, 0.17, 1.5, 0.17, 0.12));
      w.sphere(0, 1.75, 1.7, 0.29, col);
      w.add(GEO.cone6, '#f4a261', trs(0, 1.7, 2.1, 0, 0.12, 0.45, 0.1, Math.PI / 2));
      for (const s of [-1, 1]) w.sphere(s * 0.2, 1.85, 1.87, 0.05, F.dark, { detail: 0, outline: false });
    });
    group.add(g);
    return g;
  });

  const spot = new THREE.Vector3(dx0 + 0.9, 0.14, LAKE.z);
  const ride: Ride = {
    id: 'boat', name: 'Swan Boat', nameId: 'Perahu Angsa', spot,
    wait() {
      const now = clock(), s = boats.map((_, k) => boatAt(k, now));
      return s.some((x) => x.docked) ? 0 : Math.ceil(Math.min(...s.map((x) => x.left)));
    },
    start(): RideRun {
      const t0 = clock();
      const k = Math.max(0, boats.findIndex((_, i) => boatAt(i, t0).docked));
      const depart = t0 + boatAt(k, t0).left, arrive = depart + BOAT.travel;
      const p = new THREE.Vector3();
      return {
        seat(t) {
          const now = clock(), a = now >= arrive ? 0 : boatAt(k, now).angle, yaw = boatYaw(a);
          boatPos(a, p);
          return { pos: new THREE.Vector3(p.x - Math.sin(yaw) * 0.3, p.y + 0.4 + bob(k, t), p.z - Math.cos(yaw) * 0.3), yaw };
        },
        done: () => clock() >= arrive,
        locked: () => clock() >= depart,
        exit: new THREE.Vector3(dx0 + 1.3, 0.14, LAKE.z),
      };
    },
  };
  const bob = (k: number, t: number) => Math.sin(t * 1.3 + k * 2) * 0.05;

  return {
    rides: [ride],
    update: (t) => {
      const now = clock();
      boats.forEach((g, k) => {
        const a = boatAt(k, now).angle;
        boatPos(a, g.position);
        g.position.y += bob(k, t);
        g.rotation.y = boatYaw(a);
      });
      blades.rotation.x = t * 0.5;
    },
  };
}
