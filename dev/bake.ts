/**
 * LIGHT BAKING: cahaya langit + satu pantulan matahari untuk seluruh kota, disimpan sebagai
 * volume 3D (`VOLUME` di src/engine/cine.ts). Sekaligus mencari letak rumpun rumput.
 * Dijalankan oleh `node dev/bake.mjs`; ulangi setiap kali bangunan kota berubah.
 */
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { buildCity } from '../src/world/city';
import { palette } from '../src/engine/palette';
import { sharedMaterials } from '../src/engine/materials';
import { SUN_DIR, VOLUME as V } from '../src/engine/cine';
import { SURFACES } from '../src/engine/surfaces';

const city = buildCity();
city.group.updateMatrixWorld(true);
const pos: number[] = [], uv: number[] = [];
const skip = new Set(['daun-cutout', 'matte-painting', 'rumput']);
const v = new THREE.Vector3();
const walk = (o: THREE.Object3D) => {
  if (skip.has(o.name)) return;
  const m = o as THREE.Mesh;
  if (m.isMesh && m.material === sharedMaterials.world && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh) {
    const g = m.geometry, p = g.getAttribute('position'), t = g.getAttribute('uv'), ix = g.getIndex(), n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i++) { const k = ix ? ix.getX(i) : i; v.fromBufferAttribute(p, k).applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); uv.push(t.getX(k), t.getY(k)); }
  }
  o.children.forEach(walk);
};
walk(city.group);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
const bvh = new MeshBVH(geo, { indirect: true } as never);
const px = palette.canvas.getContext('2d')!.getImageData(0, 0, 512, 512).data, sf = palette.surface.image.data as Uint8Array;
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cell = (face: number) => { const x = Math.floor(uv[face * 6] * 512), y = Math.floor(uv[face * 6 + 1] * 512); return { i: (y * 512 + x) * 4, s: sf[(Math.floor(y / 16) * 32 + Math.floor(x / 16)) * 4] }; };

const ray = new THREE.Ray(), sun = new THREE.Ray(new THREE.Vector3(), SUN_DIR.clone());
const N = 40, dirs = Array.from({ length: N }, (_, i) => { const y = 1 - ((i + 0.5) / N) * 2, h = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * h, y, Math.sin(a) * h); });
const quat = new THREE.Quaternion();

/** kembalikan RGBA (pantulan rgb, langit) untuk irisan z0..z1; alfa 255 pada `solid` = titik di dalam benda */
function slice(z0: number, z1: number): { rgba: number[]; solid: number[] } {
  const rgba: number[] = [], solid: number[] = [];
  for (let z = z0; z < z1; z++) for (let y = 0; y < V.ny; y++) for (let x = 0; x < V.nx; x++) {
    const p = new THREE.Vector3(V.x0 + ((x + 0.5) / V.nx) * V.sx, V.y0 + V.sy * (y / (V.ny - 1)) ** V.pow, V.z0 + ((z + 0.5) / V.nz) * V.sz);
    quat.setFromEuler(new THREE.Euler(((x * 73 + z * 31) % 17) * 0.02, ((x * 37 + z * 59 + y * 11) % 64) * 0.098, ((x * 19 + y * 43) % 13) * 0.02));
    let sky = 0, tot = 0, r = 0, g = 0, b = 0, back = 0;
    for (const d0 of dirs) {
      ray.direction.copy(d0).applyQuaternion(quat); ray.origin.copy(p);
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, 60), w = Math.max(0, 0.35 + ray.direction.y * 0.65);
      tot += w;
      if (!hit) { sky += w; continue; }
      const n = hit.face!.normal;
      if (n.dot(ray.direction) > 0) { back++; continue; }
      const { i } = cell(hit.faceIndex!), nl = n.dot(SUN_DIR);
      let lit = 0.10 + 0.08 * Math.max(0, n.y);
      if (nl > 0.02) { sun.origin.copy(hit.point).addScaledVector(n, 0.03); if (!bvh.raycastFirst(sun, THREE.DoubleSide, 0, 70)) lit += nl * 1.05; }
      const k = lit / (1 + hit.distance * 0.03);
      r += lin(px[i]) * k; g += lin(px[i + 1]) * k; b += lin(px[i + 2]) * k;
    }
    const q = (c: number) => Math.round(Math.min(1, (c / N) * 1.0) * 255);
    rgba.push(q(r), q(g), q(b), Math.round((sky / tot) * 255)); solid.push(back > N * 0.3 ? 1 : 0);
  }
  return { rgba, solid };
}

/** rumpun rumput: sinar dari atas harus lebih dulu mengenai permukaan rumput yang cukup datar */
function grass(): number[] {
  const out: number[] = [], g = SURFACES.indexOf('grass'); let s = 5;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ray.direction.set(0, -1, 0);
  for (let z = -99; z < 67; z += 0.62) for (let x = -151; x < 151; x += 0.62) {
    ray.origin.set(x + r() * 0.6, 26, z + r() * 0.6);
    const h = bvh.raycastFirst(ray, THREE.DoubleSide);
    if (!h || Math.abs(h.face!.normal.y) < 0.7 || h.point.y < -0.4 || h.point.y > 13 || cell(h.faceIndex!).s !== g) continue;
    out.push(Math.round(h.point.x * 100), Math.round(h.point.y * 100), Math.round(h.point.z * 100));
  }
  return out;
}
Object.assign(window, { bake: { V, slice, grass, tris: pos.length / 9 } });
