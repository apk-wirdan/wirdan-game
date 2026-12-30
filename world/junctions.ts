import * as THREE from 'three';
import { GEO, trs } from '../engine/builder';
import { patchCurved } from '../engine/materials';
import type { WestCtx } from './westside';
import { CAR_LAMP_Y } from './crossingArt';
import { CROSSINGS, crossingPosts } from './crossings';
import { HX, HZ, JUNCTIONS, type CrossingSignal, type Junction, type Light, type Signal } from './signalPlan';

// bentuk lampu lalu lintas; letak persimpangan & giliran nyalanya ada di signalPlan.ts
export { armOf, CrossingSignal, inJunction, JUNCTIONS, Signal, type Walk } from './signalPlan';

/** letak kepala lampu untuk satu lengan: di tiang kiri jalan dan di atas lajur */
export function headsOf(j: Junction, arm: number): { pole: [number, number]; lamps: [number, number, number][] } {
  const hx = HX[arm], hz = HZ[arm], high = j.y > 1;
  // `l` = geser ke KIRI arah laju
  const at = (l: number): [number, number] => [j.x - hx * (j.r[arm] + 0.3) + hz * l, j.z - hz * (j.r[arm] + 0.3) - hx * l];
  const side = j.side?.[arm] ?? (high ? 3.4 : 4.7), base = high ? j.y : 0;
  const [px, pz] = at(side), [ox, oz] = at(1.7);
  return { pole: [px, pz], lamps: [[px, base + 3.0, pz], [ox, base + 5.3, oz]] };
}

/** tiang, kotak lampu, dan garis henti (bagian diam; nyala lampunya di SignalLamps) */
export function buildSignals(ctx: WestCtx): void {
  const { b } = ctx, POLE = '#2b2a33', BOX = '#1f1a1c';
  for (const j of JUNCTIONS) for (const arm of j.arms) {
    const hx = HX[arm], hz = HZ[arm], high = j.y > 1, base = high ? j.y : 0, ry = Math.atan2(-hx, -hz);
    const { pole: [px, pz], lamps } = headsOf(j, arm), [ox, , oz] = lamps[1];
    b.cyl(px, base, pz, 0.1, 5.5, POLE, { seg: 6, collide: !high });
    b.add(GEO.box, POLE, trs((px + ox) / 2, base + 5.45, (pz + oz) / 2, ry, Math.hypot(px - ox, pz - oz) + 0.3, 0.1, 0.1));
    for (const [x, y, z] of lamps) b.add(GEO.box, BOX, trs(x, y, z, ry, 0.5, 1.4, 0.34));
    // garis henti di lajur kiri
    const w = high ? 3.1 : 3.7, c = w / 2 + 0.1, sx = j.x - hx * j.r[arm] + hz * c, sz = j.z - hz * j.r[arm] - hx * c;
    b.add(GEO.box, '#f4f1e6', trs(sx, base + (high ? 0.035 : 0.05), sz, ry, w, 0.02, 0.4), { outline: false });
  }
}

const ON: Record<Light, string> = { r: '#ff3b30', y: '#ffc400', g: '#2ee66b' }, OFF: Record<Light, string> = { r: '#4a1f1f', y: '#4a3d1a', g: '#1a402a' };
const ROWS: Light[] = ['r', 'y', 'g'];

/** semua nyala lampu dalam satu mesh; hanya warnanya yang diganti saat lampu berubah */
export class SignalLamps {
  readonly mesh: THREE.Mesh;
  private slots: { light: () => Light; heads: number; from: number; last: string }[] = [];
  private per: number;
  private col: THREE.BufferAttribute;
  constructor(signals: Signal[], mids: (CrossingSignal | null)[]) {
    const disc = new THREE.CircleGeometry(0.17, 12).toNonIndexed(), src = disc.getAttribute('position'), pos: number[] = [], v = new THREE.Vector3();
    this.per = src.count;
    /** tiap kepala lampu: [x, y, z, arah hadap] */
    const slot = (light: () => Light, heads: [number, number, number, number][]) => {
      this.slots.push({ light, heads: heads.length, from: pos.length / 3, last: '' });
      for (const [x, y, z, ry] of heads) ROWS.forEach((_, k) => {
        const m = trs(x + Math.sin(ry) * 0.19, y + 0.43 - k * 0.43, z + Math.cos(ry) * 0.19, ry);
        for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); }
      });
    };
    for (const s of signals) for (const arm of s.j.arms) slot(() => s.light(arm), headsOf(s.j, arm).lamps.map(([x, y, z]) => [x, y, z, Math.atan2(-HX[arm], -HZ[arm])]));
    mids.forEach((s, i) => { if (s) slot(() => s.light, crossingPosts(CROSSINGS[i]).map((p) => [p.x, CAR_LAMP_Y, p.z, p.ry])); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', this.col = new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, patchCurved(new THREE.MeshBasicMaterial({ vertexColors: true })));
    this.mesh.frustumCulled = false;
    this.update();
  }
  update(): void {
    const c = new THREE.Color();
    for (const q of this.slots) {
      const on = q.light();
      if (on === q.last) continue;
      q.last = on;
      for (let h = 0; h < q.heads; h++) ROWS.forEach((r, k) => {
        c.set(r === on ? ON[r] : OFF[r]);
        for (let i = 0; i < this.per; i++) this.col.setXYZ(q.from + (h * 3 + k) * this.per + i, c.r, c.g, c.b);
      });
      this.col.needsUpdate = true;
    }
  }
}
