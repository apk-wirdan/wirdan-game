import * as THREE from 'three';
import { GEO, trs } from '../engine/builder';
import { patchCurved } from '../engine/materials';
import { CROSSINGS, warningPosts } from './crossings';
import type { WestCtx } from './westside';

const ON = '#ffb703', OFF = '#5c3f0c';
/** ganti nyala tiap setengah detik (dua lampu bergantian) */
const HALF = 0.5;

/** zebra cross + lampu peringatan kuning berkedip di semua penyeberangan */
export function buildCrossings({ b }: Pick<WestCtx, 'b'>): { group: THREE.Group; update: () => void } {
  const YELLOW = '#e9b824', BLACK = '#1f1a1c';
  /** titik lampu kiri/kanan dan pendarnya, digabung supaya hanya empat gambar untuk seluruh kota */
  const lamps: number[][] = [[], []], halos: number[][] = [[], []], v = new THREE.Vector3();
  const disc = (r: number) => new THREE.CircleGeometry(r, 14).toNonIndexed().getAttribute('position');
  const lampDisc = disc(0.18), haloDisc = disc(0.36);
  const put = (out: number[], src: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, m: THREE.Matrix4) => { for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i).applyMatrix4(m); out.push(v.x, v.y, v.z); } };
  for (const c of CROSSINGS) {
    // belang membujur searah jalan, dari tepi ke tepi
    for (let k = -3; k <= 3; k++) {
      const o = k * 1.12, w = c.alongX ? [c.w, 0.32] : [0.32, c.w], x = c.x + (c.alongX ? 0 : o), z = c.z + (c.alongX ? o : 0);
      b.slab(x - w[0], x + w[0], z - w[1], z + w[1], 0.03, 0.062, '#f4f1e6', { outline: false });
    }
    for (const s of warningPosts(c)) {
      const y = s.high ? 4.3 : 2.95, nx = Math.sin(s.ry), nz = Math.cos(s.ry);
      // tiang belang kuning-hitam (yang `high` menempel di tiang lampu lalu lintas)
      if (!s.high) for (let k = 0; k < 6; k++) b.cyl(s.x, k * 0.45, s.z, 0.08, 0.45, k % 2 ? YELLOW : BLACK, { seg: 6, collide: true });
      const at = (side: number, d: number, back = 0) => trs(s.x + nz * side + nx * d, y, s.z - nx * side + nz * d, s.ry + back * Math.PI);
      b.add(GEO.box, YELLOW, at(0, 0.1).multiply(trs(0, 0, 0, 0, 1.12, 0.6, 0.1)));
      b.add(GEO.box, BLACK, at(0, 0.1).multiply(trs(0, 0, 0, 0, 1.0, 0.48, 0.18)), { outline: false });
      for (const back of s.high ? [0] : [0, 1]) for (const k of [0, 1]) {
        const side = k ? 0.25 : -0.25, d = back ? -1 : 1;
        put(lamps[k], lampDisc, at(side, 0.1 + d * 0.1, back));
        put(halos[k], haloDisc, at(side, 0.1 + d * 0.13, back));
      }
    }
  }
  const group = new THREE.Group();
  const mesh = (pos: number[], mat: THREE.MeshBasicMaterial) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, patchCurved(mat));
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const lit = lamps.map((p) => mesh(p, new THREE.MeshBasicMaterial({ color: OFF })));
  const glow = halos.map((p) => mesh(p, new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.45, depthWrite: false })));
  let last = -1;
  return {
    group,
    update() {
      // jam nyata, bukan waktu game: di perangkat lambat kedipnya tetap normal
      const on = Math.floor(performance.now() / 1000 / HALF) % 2;
      if (on === last) return;
      last = on;
      lit.forEach((m, k) => (m.material as THREE.MeshBasicMaterial).color.set(k === on ? ON : OFF));
      glow.forEach((m, k) => { m.visible = k === on; });
    },
  };
}
