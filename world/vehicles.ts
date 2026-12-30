import * as THREE from 'three';
import { WorldBuilder, GEO, trs, type PartOptions } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import type { Grip } from '../engine/grip';
import type { VehicleDef } from '../game/data/vehicles';

/**
 * Model kendaraan low-poly (mobil, taksi, angkot, motor). Dipakai lalu lintas yang
 * bergerak (grup sendiri) dan kendaraan parkir (digabung ke builder kota + collider).
 */
interface VB {
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, opts?: PartOptions & { ry?: number }): void;
  add(geo: THREE.BufferGeometry, color: string, m: THREE.Matrix4, opts?: PartOptions): void;
  sphere(x: number, y: number, z: number, r: number, color: string, opts?: PartOptions & { sy?: number; detail?: 0 | 1 }): void;
}

export type Kind = 'car' | 'taxi' | 'angkot' | 'moto';

const wheel = (b: VB, x: number, z: number, r = 0.32, w = 0.22) => {
  b.add(GEO.cyl16, '#2b2a33', trs(x, r, z, 0, r, w, r, 0, Math.PI / 2), {});
  b.add(GEO.cyl10, '#c9c3b5', trs(x + Math.sign(x) * 0.02, r, z, 0, r * 0.45, w + 0.02, r * 0.45, 0, Math.PI / 2), { outline: false });
};
/** Gambar kendaraan ke builder `b` (koordinat lokal: depan = +Z). `rider` = pengendara motor. */
function drawVehicle(b: VB, kind: Kind, color: string, rider = true): void {
  if (kind === 'moto') {
    const jacket = ['#e63946', '#2a9d8f', '#3d405b', '#f4a261', '#6d597a'][Math.floor(Math.random() * 5)];
    {
      wheel(b, 0, 0.6, 0.3, 0.12);
      wheel(b, 0, -0.6, 0.3, 0.12);
      b.box(0, 0.35, 0, 0.32, 0.38, 1.0, color);
      b.box(0, 0.72, -0.2, 0.3, 0.1, 0.62, '#2b2a33');                       // jok
      b.box(0, 0.62, 0.5, 0.36, 0.5, 0.2, color);                             // tameng depan
      b.box(0, 1.05, 0.5, 0.7, 0.05, 0.05, '#2b2a33', { outline: false });   // setang
      b.box(0, 0.8, 0.62, 0.18, 0.12, 0.05, '#fff1b8', { outline: false });  // lampu
      if (!rider) return;
      // pengendara
      b.box(0, 0.8, -0.25, 0.4, 0.55, 0.28, jacket);
      for (const s of [-1, 1]) {
        b.add(GEO.box, jacket, trs(s * 0.24, 1.05, 0.1, 0, 0.1, 0.1, 0.55, -0.35), {});
        b.add(GEO.box, '#2f4858', trs(s * 0.13, 0.62, -0.05, 0, 0.13, 0.13, 0.55, 0.2), {});
      }
      b.sphere(0, 1.55, -0.22, 0.2, '#d9a074');
      b.sphere(0, 1.6, -0.24, 0.23, ['#ffd166', '#e63946', '#f6f3ea', '#118ab2'][Math.floor(Math.random() * 4)], { sy: 0.95 }); // helm
      b.box(0, 1.56, -0.03, 0.3, 0.12, 0.04, '#2b3a4a', { outline: false });   // kaca helm
    }
    return;
  }
  const L = kind === 'angkot' ? 4.2 : 3.9, W = 1.75;
  {
    for (const z of [L / 2 - 0.75, -L / 2 + 0.75]) { wheel(b, W / 2 - 0.08, z); wheel(b, -W / 2 + 0.08, z); }
    b.box(0, 0.3, 0, W, 0.55, L, color);
    if (kind === 'angkot') {
      b.box(0, 0.85, -0.25, W - 0.05, 1.05, L - 0.9, color);
      b.box(0, 1.92, -0.25, W, 0.08, L - 0.8, '#f6f3ea');
      for (const s of [-1, 1]) b.box(s * (W / 2 - 0.01), 1.15, -0.4, 0.04, 0.45, L - 1.6, '#7d9fbd', { outline: false });
      b.box(0, 1.2, L / 2 - 0.68, W - 0.2, 0.5, 0.05, '#7d9fbd', { outline: false });
      b.box(0, 0.62, 0, W + 0.02, 0.1, L - 0.2, '#f6f3ea', { outline: false });
    } else {
      b.box(0, 0.85, -0.25, W - 0.15, 0.6, L * 0.5, color);
      b.box(0, 0.98, L * 0.25 - 0.24, W - 0.3, 0.42, 0.05, '#7d9fbd', { outline: false });
      b.box(0, 0.98, -L * 0.25 - 0.27, W - 0.3, 0.42, 0.05, '#7d9fbd', { outline: false });
      for (const s of [-1, 1]) b.box(s * (W / 2 - 0.07), 0.98, -0.25, 0.04, 0.4, L * 0.46, '#7d9fbd', { outline: false });
      if (kind === 'taxi') {
        b.box(0, 1.45, -0.25, 0.6, 0.2, 0.3, '#f6f3ea');
        b.box(0, 0.62, 0, W + 0.02, 0.08, L - 0.4, '#2b2a33', { outline: false });
      }
    }
    for (const s of [-1, 1]) {
      b.box(s * 0.58, 0.42, L / 2, 0.32, 0.16, 0.05, '#fff1b8', { outline: false });
      b.box(s * 0.62, 0.45, -L / 2, 0.28, 0.14, 0.05, '#e63946', { outline: false });
    }
    b.box(0, 0.12, L / 2 + 0.03, W - 0.1, 0.18, 0.08, '#9aa3ab', { outline: false });
    b.box(0, 0.12, -L / 2 - 0.03, W - 0.1, 0.18, 0.08, '#9aa3ab', { outline: false });
  }
}

/** kendaraan bergerak: grup terpisah */
export function makeVehicle(kind: Kind, color: string): THREE.Group {
  const b = new WorldBuilder('paint');
  drawVehicle(b, kind, color);
  return b.build(sharedMaterials.world, sharedMaterials.outline).group;
}

/** kendaraan parkir: digabung ke builder kota (hemat draw call) dan diberi collider */
export function parkVehicle(city: WorldBuilder, kind: Kind, color: string, x: number, z: number, ry: number): void {
  const base = trs(x, 0, z, ry);
  const proxy: VB = {
    box: (bx, by, bz, w, h, d, col, opts = {}) => city.add(GEO.box, col, base.clone().multiply(trs(bx, by + h / 2, bz, opts.ry ?? 0, w, h, d)), opts),
    add: (geo, col, m, opts = {}) => city.add(geo, col, base.clone().multiply(m), opts),
    sphere: (sx, sy, sz, r, col, opts = {}) => city.add(opts.detail === 0 ? GEO.ico0 : GEO.ico1, col, base.clone().multiply(trs(sx, sy, sz, 0, r, r * (opts.sy ?? 1), r)), opts),
  };
  drawVehicle(proxy, kind, color, false);
  const [w, h, l] = kind === 'moto' ? [0.5, 1.1, 1.5] : kind === 'angkot' ? [1.8, 2.0, 4.3] : [1.8, 1.4, 4.0];
  city.addCollider(GEO.box, trs(x, h / 2, z, ry, w, h, l));
}

// setang ditekuk ke arah pengemudi; setir miring menghadap pengemudi
const BAR = { x: 0.34, y: 1.105, z: 0.24 };
const WHEEL = { x: -0.4, y: 0.64, z: 0.13, r: 0.19, tilt: -1.1 };
const carFloor = (def: VehicleDef) => (def.model === 'jeep' ? 0.42 : 0.26);

/** tempat tangan pengemudi (`seat` < 0) atau penumpang; null = tidak memegang apa-apa */
export function gripFor(def: VehicleDef, seat = -1): Grip | null {
  if (def.kind === 'car') {
    if (seat >= 0) return null;
    // jam 10 dan jam 2 pada lingkar setir
    const y = carFloor(def) + WHEEL.y, up = WHEEL.r * 0.35, dx = WHEEL.r * 0.94;
    const at = (s: number): THREE.Vector3Tuple => [WHEEL.x + s * dx, y + up * Math.sin(-WHEEL.tilt), WHEEL.z + up * Math.cos(WHEEL.tilt)];
    return { hands: [at(1), at(-1)], lean: 0.16, out: 0.8, down: 1, palm: 0.5 };
  }
  if (seat < 0) { const at = (s: number): THREE.Vector3Tuple => [s * BAR.x, BAR.y, BAR.z]; return { hands: [at(1), at(-1)], lean: def.model === 'sport' ? 0.3 : 0.2, out: 1, down: 0.8, palm: 1.4 }; }
  // penumpang berpegangan di pinggang pengemudi
  const d = def.seat, at = (s: number): THREE.Vector3Tuple => [d.x + s * 0.16, d.y + 0.68, d.z - 0.02];
  return { hands: [at(1), at(-1)], lean: 0.16, out: 1, down: 0.7, palm: 0.1 };
}

/** kendaraan yang dikemudikan pemain (tanpa pengendara; Wira duduk di `def.seat`) */
export function makePlayerVehicle(def: VehicleDef): THREE.Group {
  const b = new WorldBuilder('paint'), col = def.color, D = '#2b2a33', M = '#9aa3ab', G = '#7d9fbd', L = '#fff1b8', R = '#e63946';
  const p = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, rx = 0, outline = true) => b.add(GEO.box, c, trs(x, y + h / 2, z, 0, w, h, d, rx), { outline });
  if (def.kind === 'moto') {
    const sport = def.model === 'sport';
    wheel(b, 0, 0.68, 0.32, sport ? 0.14 : 0.11);
    wheel(b, 0, -0.68, 0.32, sport ? 0.18 : 0.12);
    p(0, 0.3, -0.42, 0.34, 0.42, 0.62, col);                            // badan belakang
    p(0, 0.72, -0.42, 0.3, 0.1, 0.78, D);                               // jok
    p(0, 0.55, -0.86, 0.28, 0.12, 0.2, col); p(0, 0.56, -0.97, 0.22, 0.09, 0.03, R, 0, false);
    if (sport) { p(0, 0.32, 0.12, 0.26, 0.42, 0.6, D); p(0, 0.66, 0.16, 0.28, 0.2, 0.42, col); p(0, 0.62, 0.52, 0.36, 0.34, 0.3, col, -0.35); p(0, 0.95, 0.48, 0.28, 0.22, 0.04, G, -0.6, false); p(0.2, 0.25, -0.45, 0.1, 0.12, 0.7, M); }
    else { p(0, 0.26, 0.08, 0.32, 0.1, 0.5, D); p(0, 0.3, 0.38, 0.44, 0.62, 0.1, col, -0.18); p(0, 0.5, 0.62, 0.2, 0.08, 0.4, col); }
    p(0, 0.85, 0.44, 0.08, 0.28, 0.08, D, -0.25, false);
    p(0, 1.08, 0.38, 0.3, 0.05, 0.05, D);
    for (const s of [-1, 1]) {
      const x = s * 0.2, z = (0.38 + BAR.z) / 2; // dari tengah setang ke pangkal pegangan
      b.add(GEO.box, D, trs(x, BAR.y, z, Math.atan2(0.38 - BAR.z, s * 0.13), 0.2, 0.045, 0.045), {});
      b.add(GEO.cyl10, '#e9b824', trs(s * (BAR.x + 0.005), BAR.y, BAR.z, 0, 0.026, 0.17, 0.026, 0, Math.PI / 2), {});
      p(s * 0.3, 1.14, 0.42, 0.03, 0.14, 0.03, D, 0, false); p(s * 0.32, 1.26, 0.42, 0.13, 0.08, 0.03, G, 0, false); }
    p(0, 0.82, sport ? 0.7 : 0.48, 0.2, 0.13, 0.08, L, 0, false);
  } else {
    const jeep = def.model === 'jeep', W = 1.7, r = jeep ? 0.42 : 0.33, y0 = carFloor(def), H = 0.55;
    for (const z of [1.22, -1.22]) for (const s of [-1, 1]) wheel(b, s * (W / 2 - 0.04), z, r, 0.26);
    p(0, y0, 0, W - 0.1, 0.12, 3.7, D);                                // lantai
    p(0, y0 + 0.05, 1.28, W, H, 1.2, col);                             // kap mesin
    p(0, y0 + 0.05, -1.76, W, H + (jeep ? 0.05 : 0), 0.24, col);       // pintu belakang
    for (const s of [-1, 1]) { p(s * 0.4, y0 + 0.16, -1.26, 0.6, 0.18, 0.46, '#8a5a3c'); p(s * 0.4, y0 + 0.29, -1.56, 0.6, 0.56, 0.12, '#8a5a3c', -0.1); } // bangku penumpang belakang
    for (const s of [-1, 1]) { p(s * (W / 2 - 0.05), y0 + 0.05, -0.48, 0.1, H, 2.34, col); p(s * (W / 2 + 0.01), y0 + 0.42, -0.35, 0.03, 0.05, 0.2, M, 0, false); }
    p(0, y0 + H + 0.05, 0.62, W - 0.12, 0.42, 0.05, G, -0.35);         // kaca depan
    p(0, y0 + 0.35, 0.55, W - 0.2, 0.25, 0.22, D, 0, false);           // dasbor
    for (const s of [-1, 1]) { p(s * 0.4, y0 + 0.12, -0.45, 0.6, 0.18, 0.55, '#8a5a3c'); p(s * 0.4, y0 + 0.25, -0.78, 0.6, 0.6, 0.14, '#8a5a3c', -0.12); }
    b.add(GEO.cyl16, D, trs(WHEEL.x, y0 + WHEEL.y, WHEEL.z, 0, WHEEL.r, 0.04, WHEEL.r, WHEEL.tilt), {});
    p(WHEEL.x, y0 + 0.47, 0.32, 0.06, 0.06, 0.36, D, 0.47, false);          // batang setir  // setir (pengemudi di kanan)
    for (const s of [-1, 1]) { p(s * 0.58, y0 + 0.28, 1.89, 0.3, 0.2, 0.05, L, 0, false); p(s * 0.62, y0 + 0.3, -1.89, 0.26, 0.15, 0.04, R, 0, false); }
    p(0, y0 - 0.02, 1.93, W, 0.18, 0.1, M); p(0, y0 - 0.02, -1.93, W, 0.18, 0.1, M);
    if (jeep) {
      for (const s of [-1, 1]) p(s * 0.76, y0 + H, -0.98, 0.09, 1.15, 0.09, D);
      p(0, y0 + H + 1.1, -0.98, 1.61, 0.09, 0.09, D);
      b.add(GEO.cyl16, D, trs(0, y0 + 0.5, -2.05, 0, 0.36, 0.2, 0.36, Math.PI / 2), {});
      b.add(GEO.cyl10, M, trs(0, y0 + 0.5, -2.16, 0, 0.16, 0.05, 0.16, Math.PI / 2), { outline: false });
    } else for (const s of [-1, 1]) p(s * 0.4, y0 + H + 0.05, 1.28, 0.16, 0.02, 1.2, '#f6f3ea', 0, false);
  }
  const g = b.build(sharedMaterials.world, sharedMaterials.outline).group;
  g.traverse((o) => { o.frustumCulled = false; });
  g.rotation.order = 'YXZ';
  return g;
}
export function disposeVehicle(g: THREE.Group): void { g.removeFromParent(); g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
