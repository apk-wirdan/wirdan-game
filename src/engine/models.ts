import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { attachBody, type BuiltCharacter, type CharacterBuilder } from './character';

/**
 * Model .glb buatan Blender (`dev/blender/buat_karakter.py`) untuk Wira dan NPC penting.
 *
 * Karakter selalu dibuat dulu dengan rig prosedural, jadi game langsung tampil;
 * berkas .glb dimuat di belakang layar lalu geometrinya ditukar di tempat. Tulang,
 * klip animasi, topi, tas, dan warna Lemari tetap sama. Bila berkas gagal dimuat,
 * karakter prosedural tetap dipakai.
 */
export const MODEL_URL: Record<string, string> = {
  wira: new URL('../assets/models/wira.glb', import.meta.url).href,
  sari: new URL('../assets/models/sari.glb', import.meta.url).href,
  budi: new URL('../assets/models/budi.glb', import.meta.url).href,
};

interface ModelPart { name: string; color: string; outline: number; geo: THREE.BufferGeometry; bones: string[] }
export interface CharacterModel {
  parts: ModelPart[];
  /** letak sendi pada pose asli model (boleh pose A / T) */
  joints: Record<string, THREE.Vector3>;
}

/** warna dari material dengan nama ini ikut Lemari (`recolorSlot`) */
const SLOTS = new Set(['top', 'top-', 'trim', 'bottom', 'bottom-', 'shoes', 'sole']);

/** berkas biasa, atau data URI bila seluruh halaman dibungkus jadi satu file (pratinjau `dev/`) */
const open3d = (url: string) => url.startsWith('data:')
  ? new GLTFLoader().parseAsync(Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer, '')
  : new GLTFLoader().loadAsync(url);

const cache = new Map<string, Promise<CharacterModel>>();
const ready = new Map<string, CharacterModel>();
export function loadModel(id: string): Promise<CharacterModel> {
  let p = cache.get(id);
  if (!p) {
    p = open3d(MODEL_URL[id]).then((gltf) => {
      const parts: ModelPart[] = [], joints: Record<string, THREE.Vector3> = {};
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        if ((o as THREE.Bone).isBone) joints[o.name] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        const mat = m.material as THREE.MeshStandardMaterial;
        // tempatkan ke ruang model: VRoid / berkas terkuantisasi menyimpan skala di matriks tulangnya
        const geo = new THREE.BufferGeometry();
        for (const [n, a] of Object.entries(m.geometry.attributes)) {
          if (n === 'skinIndex') { geo.setAttribute(n, a); continue; }
          const f = new Float32Array(a.count * a.itemSize); // bilangan bulat → pecahan
          for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = (a as THREE.BufferAttribute).getComponent(i, j);
          geo.setAttribute(n, new THREE.BufferAttribute(f, a.itemSize));
        }
        geo.setIndex(m.geometry.index);
        geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m.skeleton.bones[0].matrixWorld, m.skeleton.boneInverses[0]));
        // glTF menghitung V dari atas, tekstur wajah dari bawah
        const uv = geo.getAttribute('uv');
        if (uv) for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
        parts.push({ name: mat.name, color: '#' + mat.color.getHexString(), outline: Number(mat.userData.outline ?? 1), geo, bones: m.skeleton.bones.map((b) => b.name) });
      });
      for (const b of ['hips', 'spine', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'thighR', 'shinR']) if (!joints[b]) throw new Error(`Model ${id}: tulang "${b}" tidak ada`);
      if (!parts.some((x) => x.name === 'face_eyes') || !parts.some((x) => x.name === 'face_mouth')) throw new Error(`Model ${id}: material face_eyes / face_mouth tidak ada`);
      const model = { parts, joints };
      ready.set(id, model);
      return model;
    });
    p.catch(() => cache.delete(id)); // boleh dicoba lagi nanti
    cache.set(id, p);
  }
  return p;
}

/** bahan menurut nama material (lihat `ink` di character.ts) */
const KIND: Record<string, number> = { hair: 2, beard: 2, shoes: 3, sole: 3, stripe: 3, groove: 3, glasses: 3, button: 3, badge: 3, metal: 4 };
const fill = (model: CharacterModel) => (b: CharacterBuilder) => {
  for (const p of model.parts) {
    const face = p.name === 'face_eyes' ? 'eyes' as const : p.name === 'face_mouth' ? 'mouth' as const : undefined;
    b.skinned(p.geo, face ? null : p.color, p.bones, { outline: p.name === 'hair' ? p.outline * 0.35 : p.outline, slot: SLOTS.has(p.name) ? p.name : undefined, face, ink: face || p.name.startsWith('skin') || p.name === 'hair_lite' ? 0 : KIND[p.name] ?? 1 });
  }
};

/** pasang model yang sudah selesai dimuat; false bila belum ada */
export function upgradeNow(ch: BuiltCharacter, id: string, extras = false): boolean {
  const model = ready.get(id);
  if (!model || ch.disposed) return false;
  attachBody(ch, extras, fill(model), model.joints);
  return true;
}

/** muat model `id` lalu pasang ke karakter yang sudah tampil; mengembalikan false bila gagal */
export async function upgradeCharacter(ch: BuiltCharacter, id: string, extras = false): Promise<boolean> {
  try {
    await loadModel(id);
    return upgradeNow(ch, id, extras);
  } catch (e) {
    console.warn('Model 3D tidak dimuat, memakai karakter prosedural:', e);
    return false;
  }
}
