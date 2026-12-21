import * as THREE from 'three';
import { WorldBuilder, GEO, trs, type PartOptions } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';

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
  const b = new WorldBuilder();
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
