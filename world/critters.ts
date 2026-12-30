import type { Surface } from '../engine/surfaces';
import * as THREE from 'three';
import { WorldBuilder } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';

/** Alat bersama untuk hewan bergerak: badan bertulang (kebun binatang, hiu) dan kawanan (burung, ikan, lumba-lumba). */

export interface RigPart {
  name: string;
  /** tulang induk; kosong = menempel ke badan utama */
  parent?: string;
  /** titik engsel, dalam koordinat hewan */
  pivot: [number, number, number];
  build: (w: WorldBuilder) => void;
}
export interface Rig { group: THREE.Group; bones: Record<string, THREE.Bone> }

/** Satu hewan = satu mesh bertulang (bukan satu mesh per kaki), supaya ringan di HP. */
export function buildRig(parts: RigPart[], surf?: Surface): Rig {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], onr: number[] = [], si: number[] = [], sw: number[] = [];
  const outlined: number[] = [], plain: number[] = [];
  const bones: Record<string, THREE.Bone> = {}, at: Record<string, THREE.Vector3> = {};
  const group = new THREE.Group();
  const roots: THREE.Bone[] = [];
  parts.forEach((part, bone) => {
    const o = new THREE.Bone(), p = new THREE.Vector3(...part.pivot);
    bones[part.name] = o;
    at[part.name] = p;
    if (part.parent) { bones[part.parent].add(o); o.position.copy(p).sub(at[part.parent]); } else { roots.push(o); o.position.copy(p); }
    const wb = new WorldBuilder(surf);
    part.build(wb);
    // anak pertama = bagian bergaris tepi, anak ketiga (bila ada) = bagian tanpa garis tepi
    const meshes = wb.build(sharedMaterials.world, sharedMaterials.outline).group.children as THREE.Mesh[];
    for (const [mesh, target] of [[meshes[0], outlined], [meshes[2], plain]] as [THREE.Mesh | undefined, number[]][]) {
      if (!mesh) continue;
      const g = mesh.geometry, base = pos.length / 3, n = g.getAttribute('position').count;
      const copy = (name: string, out: number[]) => { for (const v of g.getAttribute(name).array) out.push(v); };
      copy('position', pos); copy('normal', nor); copy('uv', uv); copy('outlineNormal', onr);
      for (let i = 0; i < n; i++) { si.push(bone, 0, 0, 0); sw.push(1, 0, 0, 0); }
      for (const v of g.getIndex()!.array) target.push(base + v);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('outlineNormal', new THREE.Float32BufferAttribute(onr, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const hullGeo = geo.clone();
  geo.setIndex([...outlined, ...plain]);
  hullGeo.setIndex(outlined);
  for (const r of roots) { group.add(r); r.updateMatrixWorld(true); }
  const skeleton = new THREE.Skeleton(parts.map((p) => bones[p.name]));
  const mesh = new THREE.SkinnedMesh(geo, sharedMaterials.world), hull = new THREE.SkinnedMesh(hullGeo, sharedMaterials.outline);
  mesh.castShadow = true;
  for (const m of [mesh, hull]) { m.frustumCulled = false; group.add(m); }
  mesh.bind(skeleton);
  hull.bind(skeleton, mesh.bindMatrix);
  return { group, bones };
}

export interface Swarm { group: THREE.Group; set: (part: number, i: number, m: THREE.Matrix4) => void; commit: () => void }

/** Banyak hewan kecil yang sama digambar sekaligus; tiap bagian (badan, sayap) bisa bergerak sendiri. */
export function buildSwarm(count: number, parts: ((w: WorldBuilder) => void)[]): Swarm {
  const group = new THREE.Group();
  const layers = parts.map((fn) => {
    const wb = new WorldBuilder();
    fn(wb);
    return wb.build(sharedMaterials.world, sharedMaterials.outline).group.children.map((c) => {
      const src = c as THREE.Mesh, m = new THREE.InstancedMesh(src.geometry, src.material, count);
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(m);
      return m;
    });
  });
  return {
    group,
    set: (part, i, m) => { for (const l of layers[part]) l.setMatrixAt(i, m); },
    commit: () => { for (const l of layers) for (const m of l) m.instanceMatrix.needsUpdate = true; },
  };
}

/** Badan bulat memanjang ke arah +z dari pasangan [z, jari-jari]. */
export function bodyGeo(profile: [number, number][], seg = 10): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([z, r]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2);
}

/** Lempeng tipis (sirip, sayap) dari titik-titik di bidang x-y, tebal di sumbu z. */
export function finGeo(points: [number, number][], thick = 0.06): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2);
}
