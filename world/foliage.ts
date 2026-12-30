import * as THREE from 'three';
import { GEO, WorldBuilder, type Leaf } from '../engine/builder';
import { TEX, only, picture } from '../engine/cine';
import { curve, patchCurved, sharedMaterials, time } from '../engine/materials';

/**
 * ALPHA CUTOUT: tajuk pohon, cemara, pelepah kelapa, semak, bunga, dan rumput.
 * Setiap kartu memakai satu petak `daun.webp`; piksel transparan dibuang (alphaTest),
 * jadi tidak perlu diurutkan dan tetap memberi bayangan berbentuk daun.
 */
const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

class Cards {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; sway: number[] = []; idx: number[] = [];
  /** petak 0–7; p = 4 titik (kiri bawah, kanan bawah, kanan atas, kiri atas) */
  quad(tile: number, p: THREE.Vector3[], n: THREE.Vector3[], c: THREE.Color, sway: number[], u0 = 0, u1 = 1, v0 = 0, v1 = 1): void {
    const b = this.pos.length / 3, tx = tile % 4, ty = tile < 4 ? 1 : 0, e = 0.004;
    const U = (u: number) => (tx + e + u * (1 - 2 * e)) / 4, V = (v: number) => (ty + e + v * (1 - 2 * e)) / 2;
    p.forEach((q, i) => { this.pos.push(q.x, q.y, q.z); const m = n[i % n.length]; this.nor.push(m.x, m.y, m.z); this.col.push(c.r, c.g, c.b); this.sway.push(sway[i]); });
    this.uv.push(U(u0), V(v0), U(u1), V(v0), U(u1), V(v1), U(u0), V(v1));
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  mesh(mat: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry(), f = (a: number[], k: number) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('color', f(this.col, 3)); g.setAttribute('aSway', f(this.sway, 1)); g.setIndex(this.idx);
    g.computeBoundingSphere();
    return new THREE.Mesh(g, mat);
  }
}

/** menerawang bila sangat dekat dengan kamera, supaya pemain tetap terlihat di hutan yang rapat */
export function nearFade<T extends THREE.Material>(mat: T): T {
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
      { float nd = length( vViewPosition ); if ( nd < 7.0 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) > smoothstep( 3.0, 7.0, nd ) ) discard; }`);
  };
  mat.customProgramCacheKey = () => key.call(mat) + '-near';
  return mat;
}

let map: THREE.Texture | null = null;
function leafMaterial(grass: boolean): THREE.MeshToonMaterial {
  map ??= picture(TEX.leaf);
  const mat = new THREE.MeshToonMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, alphaToCoverage: true });
  mat.userData.leaf = true;
  patchCurved(mat);
  const base = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway;\nuniform float uTime;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      {
        float g = sin( uTime * 0.7 + position.x * 0.13 + position.z * 0.09 ) * 0.5 + 0.6;
        vec2 w = vec2( sin( uTime * 1.9 + position.x * 0.9 + position.y ), cos( uTime * 1.6 + position.z * 0.8 ) );
        ${grass ? 'float k = smoothstep( 30.0, 44.0, distance( position.xz, uCurveCenter.xz ) ); transformed.y -= aSway * k; transformed.xz += ( w * 0.16 + 0.1 ) * g * aSway * ( 1.0 - k );'
          : 'transformed.xz += w * g * aSway; transformed.y += w.x * w.y * aSway * 0.6;'}
      }`);
  };
  mat.customProgramCacheKey = () => key.call(mat) + (grass ? '-grass' : '-leaves');
  return mat;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildFoliage(leaves: Leaf[], fade = false): THREE.Group {
  const group = new THREE.Group(), r = rng(4711), cards = new Cards(), core = new WorldBuilder('grass');
  group.name = 'daun-cutout';
  const c = new THREE.Color(), p = V(0, 0, 0), q = new THREE.Quaternion(), s = V(0, 0, 0), up = V(0, 1, 0);
  const rot = new THREE.Quaternion(), e = new THREE.Euler();
  const shade = (hex: string, lo: number, hi: number, warm = 0.08) => { c.set(hex); const k = lo + r() * (hi - lo); return new THREE.Color(c.r * k * (1 + (r() - 0.5) * warm * 2), c.g * k, c.b * k * (1 - r() * warm)); };
  for (const l of leaves) {
    l.m.decompose(p, q, s);
    if (l.kind === 'round' || l.kind === 'bush') {
      const R = (s.x + s.z) / 2, n = Math.round(l.kind === 'round' ? THREE.MathUtils.clamp(9 + R * 9, 14, 44) : THREE.MathUtils.clamp(5 + R * 10, 5, 12));
      if (R > 0.55) core.add(GEO.ico1, '#33502f', new THREE.Matrix4().compose(p, q, V(s.x * 0.74, s.y * 0.74, s.z * 0.74)), { outline: false });
      const start = r() * 6.3;
      for (let i = 0; i < n; i++) {
        const y = 1 - ((i + 0.5) / n) * 1.86, a = start + i * 2.39996 + r() * 0.5, h = Math.sqrt(Math.max(0, 1 - y * y));
        const d = V(Math.cos(a) * h, y, Math.sin(a) * h), at = V(p.x + d.x * s.x * 0.8, p.y + d.y * s.y * 0.8, p.z + d.z * s.z * 0.8);
        // kartu menghadap ke luar lalu dimiringkan acak supaya tajuk tampak berlapis
        rot.setFromUnitVectors(V(0, 0, 1), d).multiply(new THREE.Quaternion().setFromEuler(e.set((r() - 0.5) * 1.5, (r() - 0.5) * 1.5, r() * 6.3)));
        const k = Math.min(R, 2.6) * (l.kind === 'round' ? 0.62 + r() * 0.24 : 1.05 + r() * 0.3), pts = [[-k, -k], [k, -k], [k, k], [-k, k]].map(([x, w]) => V(x, w, 0).applyQuaternion(rot).add(at));
        const nn = pts.map((v) => v.clone().sub(p).divide(s).normalize().addScaledVector(up, 0.25).normalize());
        const sw = (l.kind === 'round' ? 0.05 : 0.02) * Math.min(1.4, R);
        cards.quad(l.kind === 'round' ? (r() < 0.6 ? 0 : 7) : 5, pts, nn, shade(l.color, 0.55 + 0.3 * (d.y * 0.5 + 0.5), 1.15), [sw, sw, sw, sw]);
      }
    } else if (l.kind === 'pine') {
      const R = s.x * 1.3, H = s.y * 1.28, y0 = p.y - s.y * 0.62, turn = r() * 3.14;
      for (let k = 0; k < 5; k++) {
        const a = turn + (k / 5) * Math.PI, dx = Math.cos(a) * R, dz = Math.sin(a) * R, side = V(-Math.sin(a) * 0.5, 0.45, Math.cos(a) * 0.5), n = [V(-dx, R * 0.6, -dz), V(dx, R * 0.6, dz), V(dx * 0.4, R, dz * 0.4), V(-dx * 0.4, R, -dz * 0.4)].map((v) => v.normalize().addScaledVector(side, 0.4).normalize());
        cards.quad(1, [V(p.x - dx, y0, p.z - dz), V(p.x + dx, y0, p.z + dz), V(p.x + dx, y0 + H, p.z + dz), V(p.x - dx, y0 + H, p.z - dz)], n, shade(l.color, 0.5, 0.85, 0.03), [0.03, 0.03, 0.05, 0.05]);
      }
      core.add(GEO.cone8, '#24402a', new THREE.Matrix4().compose(p, q, V(s.x * 0.5, s.y * 0.95, s.z * 0.5)), { outline: false });
    } else if (l.kind === 'palm') {
      // pelepah: dua sisi terlipat di tulang daun, melengkung ke bawah
      const N = 4, col = shade(l.color, 0.7, 1.05), at = (x: number, z: number, drop: number) => V(x, 0, z).applyMatrix4(l.m).add(V(0, drop, 0));
      for (const side of [1, -1]) for (let i = 0; i < N; i++) {
        const a = i / N, b = (i + 1) / N, dr = (t: number) => 0.35 * Math.sin(t * 2.2) * s.x * 0.4 - t * t * t * s.x * 0.34, w = 1.35 * side, fold = -s.x * 0.13;
        const pts = [at(a * 1.15 - 0.5, 0, dr(a)), at(b * 1.15 - 0.5, 0, dr(b)), at(b * 1.15 - 0.5, w, dr(b) + fold), at(a * 1.15 - 0.5, w, dr(a) + fold)];
        const n = V(0, 1, side * 0.5).transformDirection(l.m).normalize();
        if (n.y < 0) n.negate();
        cards.quad(2, pts, [n], col, [a * 0.12, b * 0.16, b * 0.18, a * 0.14], a, b, 0.5, side > 0 ? 1 : 0);
      }
    } else {
      const R = Math.max(s.x, 0.12) * 1.35;
      for (let k = 0; k < 2; k++) {
        const a = r() * 6.3, tilt = 0.5 + r() * 0.5; rot.setFromEuler(e.set(-Math.PI / 2 + tilt * (k ? -1 : 1), 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(up, a));
        const pts = [[-R, -R], [R, -R], [R, R], [-R, R]].map(([x, w]) => V(x, w, 0).applyQuaternion(rot).add(V(p.x, p.y + k * 0.03, p.z)));
        cards.quad(4, pts, [V(0, 1, 0)], shade(l.color, 0.85, 1.25, 0.04), [0.02, 0.02, 0.02, 0.02]);
      }
    }
  }
  const mesh = cards.mesh(fade ? nearFade(leafMaterial(false)) : leafMaterial(false));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const inner = core.build(sharedMaterials.world, sharedMaterials.outline).group;
  if (fade) inner.visible = false; // inti gelap akan menutupi pandangan
  inner.children.forEach((o) => { if ((o as THREE.Mesh).material === sharedMaterials.outline) o.visible = false; });
  group.add(mesh, inner);
  only.cine.push(group);
  return group;
}

const CELL = 32;
/** rumpun rumput; letaknya hasil `dev/bake` (x, y, z dalam cm) */
export class Grass {
  group = new THREE.Group();
  private chunks: { m: THREE.Mesh; x: number; z: number }[] = [];
  private loading = false;
  /** jarak tampil; 0 = mati */
  range = 46;
  constructor() { this.group.name = 'rumput'; only.cine.push(this.group); }
  async load(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      const res = await fetch(TEX.grass); if (!res.ok) throw new Error('rumput');
      const d = new Int16Array(await res.arrayBuffer()), r = rng(99), cells = new Map<string, Cards>(), mat = leafMaterial(true), up = [V(0, 1, 0)];
      for (let i = 0; i + 2 < d.length; i += 3) {
        const x = d[i] / 100 + (r() - 0.5) * 0.5, y = d[i + 1] / 100 - 0.03, z = d[i + 2] / 100 + (r() - 0.5) * 0.5, key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
        let c = cells.get(key); if (!c) cells.set(key, (c = new Cards()));
        const h = 0.13 + r() * r() * 0.3, a = r() * 3.14, k = 0.75 + r() * 0.45, col = new THREE.Color(0.30 * k * (1 + r() * 0.3), 0.40 * k, 0.11 * k);
        for (let j = 0; j < 2; j++) { const w = 0.34 + r() * 0.12, dx = Math.cos(a + j * 1.57) * w, dz = Math.sin(a + j * 1.57) * w; c.quad(3, [V(x - dx, y, z - dz), V(x + dx, y, z + dz), V(x + dx, y + h, z + dz), V(x - dx, y + h, z - dz)], up, col, [0, 0, h, h]); }
      }
      for (const [k, c] of cells) { const [x, z] = k.split(',').map(Number), m = c.mesh(mat); m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); this.chunks.push({ m, x: (x + 0.5) * CELL, z: (z + 0.5) * CELL }); }
    } catch (e) { console.warn('Rumput tidak dimuat:', e); }
  }
  update(): void { const p = curve.uCurveCenter.value; for (const c of this.chunks) c.m.visible = Math.max(Math.abs(c.x - p.x), Math.abs(c.z - p.z)) < this.range + CELL / 2 - 4; }
}
