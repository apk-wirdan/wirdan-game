import * as THREE from 'three';
import { palette } from './palette';
import { computeOutlineNormals, sharedMaterials } from './materials';
import { faces, faceMaterial, faceStyleFor, FACE_K } from './faces';

/**
 * Karakter low-poly prosedural dengan rig tulang (SkinnedMesh) dan klip animasi
 * bernama Idle, Walk, Run, Jump, Interact (+ Sit, TaiChi, Talk).
 * Nama tulang & klip sengaja dibuat sama dengan konvensi file .glb dari Blender,
 * sehingga model hasil Blender nanti tinggal menggantikan modul ini.
 */

export type HatType = 'cap' | 'beanie' | 'bucket' | 'straw' | 'captain' | 'chef' | 'beret' | 'headband' | 'police' | 'sunhat' | 'songkok' | 'crown' | 'cat' | 'halo';
export type HairStyle = 'short' | 'spiky' | 'long' | 'bun' | 'pigtails' | 'bald' | 'ponytail' | 'shaggy';
export type TopStyle = 'jacket' | 'shirt' | 'tshirt' | 'suit' | 'hoodie' | 'coat' | 'raincoat';

export interface Look {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  top: string;
  topStyle: TopStyle;
  trim?: string;
  bottom: string;
  shoes: string;
  skirt?: boolean;
  hat?: { type: HatType; color: string };
  hijab?: string;
  glasses?: string;
  beard?: string;
  scarf?: string;
  apron?: string;
  tie?: string;
  headphones?: string;
  bag?: { type: 'messenger' | 'backpack' | 'laptop'; color: string };
  held?: 'cane' | 'binoculars' | 'brush';
  scale?: number;
  width?: number;
  /** sepatu bertangkai tinggi (high-top) bergaris */
  shoeStyle?: 'hightop';
  /** celana jogger dengan manset di pergelangan kaki */
  cuffs?: boolean;
  /** skala kepala (proporsi lebih remaja bila < 1) */
  headScale?: number;
  /** gaya wajah khusus */
  face?: { iris?: string; calm?: boolean };
}

const BONES = ['root', 'hips', 'spine', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR'] as const;
type BoneName = (typeof BONES)[number];

const JOINT: Record<BoneName, [number, number, number]> = {
  root: [0, 0, 0], hips: [0, 0.86, 0], spine: [0, 0.94, 0], head: [0, 1.44, 0],
  armL: [0.27, 1.36, 0], foreL: [0.27, 1.08, 0], armR: [-0.27, 1.36, 0], foreR: [-0.27, 1.08, 0],
  thighL: [0.1, 0.84, 0], shinL: [0.1, 0.46, 0], thighR: [-0.1, 0.84, 0], shinR: [-0.1, 0.46, 0],
};
const PARENT: Record<BoneName, BoneName | null> = {
  root: null, hips: 'root', spine: 'hips', head: 'spine', armL: 'spine', foreL: 'armL', armR: 'spine', foreR: 'armR',
  thighL: 'hips', shinL: 'thighL', thighR: 'hips', shinR: 'thighR',
};

/** tulang tambahan untuk item kustomisasi yang bisa disembunyikan (scale 0) */
const EXTRA: Record<string, BoneName> = {
  hat_cap: 'head', hat_beanie: 'head', hat_bucket: 'head', hat_straw: 'head', hat_captain: 'head',
  hat_chef: 'head', hat_beret: 'head', hat_headband: 'head', hat_police: 'head', hat_sunhat: 'head',
  hat_songkok: 'head', hat_crown: 'head', hat_cat: 'head', hat_halo: 'head',
  bag_messenger: 'spine', bag_backpack: 'spine', bag_cape: 'spine', bag_wings: 'spine', parcel_back: 'spine', parcel_front: 'spine', phones: 'head',
};

const M = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// Geometri dasar karakter (lebih halus untuk tampilan anime)
const G = {
  sphere: new THREE.SphereGeometry(1, 16, 12),
  sphereLo: new THREE.SphereGeometry(1, 12, 8),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
  cone: new THREE.ConeGeometry(1, 1, 10),
  capTorso: new THREE.CapsuleGeometry(0.165, 0.22, 6, 16),
  capThigh: new THREE.CapsuleGeometry(0.084, 0.25, 4, 12),
  capShin: new THREE.CapsuleGeometry(0.066, 0.27, 4, 12),
  capUpper: new THREE.CapsuleGeometry(0.058, 0.18, 4, 12),
  capFore: new THREE.CapsuleGeometry(0.05, 0.16, 4, 12),
  halfSphere: new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  strand: new THREE.ConeGeometry(1, 1, 8),
};

// ---------- kepala anime parametrik ----------
const HEAD_C = new THREE.Vector3(0, 1.63, 0.005);
const HEAD_R = new THREE.Vector3(0.212, 0.226, 0.205);

/** titik bola unit (phi = π/2 menghadap depan/+Z) */
function unitPoint(phi: number, theta: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
}
/** dagu runcing ala anime: bagian bawah kepala menyempit & sedikit memanjang */
function jaw(p: THREE.Vector3): THREE.Vector3 {
  if (p.y < 0) {
    const t = -p.y;
    p.x *= 1 - 0.3 * Math.pow(t, 1.6);
    p.z *= 1 - 0.1 * t * t;
    p.y *= 1 + 0.07 * t;
  }
  return p;
}

interface SurfOpts {
  nu: number; nv: number; phi0: number; phi1: number;
  theta: (phi: number, v: number) => number;
  radial: number; deform: boolean;
  faceUV?: [number, number, number];
}
/** permukaan parametrik di sekitar kepala (kepala, tambalan wajah, cangkang rambut) */
function headSurface(o: SurfOpts): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const p = new THREE.Vector3(), a = new THREE.Vector3(), bq = new THREE.Vector3(), c = new THREE.Vector3();
  const world = (phi: number, th: number, out: THREE.Vector3) => {
    unitPoint(phi, th, out);
    if (o.deform) jaw(out);
    return out.multiplyScalar(o.radial).multiply(HEAD_R).add(HEAD_C);
  };
  const e = 1e-3;
  for (let j = 0; j <= o.nv; j++) {
    for (let i = 0; i <= o.nu; i++) {
      const phi = o.phi0 + ((o.phi1 - o.phi0) * i) / o.nu;
      const v = j / o.nv;
      const th = Math.min(Math.PI - 1e-3, Math.max(1e-3, o.theta(phi, v)));
      world(phi, th, p);
      pos.push(p.x, p.y, p.z);
      // normal dari turunan numerik (sama persis untuk kepala & tambalan wajah)
      world(phi + e, th, a).sub(world(phi - e, th, c));
      world(phi, th + e, bq).sub(world(phi, th - e, c));
      const n = new THREE.Vector3().crossVectors(bq, a).normalize();
      if (n.dot(c.copy(p).sub(HEAD_C)) < 0) n.negate();
      nor.push(n.x, n.y, n.z);
      if (o.faceUV) {
        unitPoint(phi, th, c);
        if (o.deform) jaw(c);
        const [u0, v0, s] = o.faceUV;
        uv.push(u0 + (0.5 + c.x * FACE_K) * s, v0 + (0.5 + c.y * FACE_K) * s);
      } else uv.push(0, 0);
    }
  }
  const row = o.nu + 1;
  for (let j = 0; j < o.nv; j++) for (let i = 0; i < o.nu; i++) {
    const a0 = j * row + i, a1 = a0 + 1, b0 = a0 + row, b1 = b0 + 1;
    idx.push(a0, b0, a1, a1, b0, b1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const smooth01 = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/** batas bawah rambut (theta) menurut arah: depan = poni, samping = cambang, belakang = tengkuk */
function hairline(front: number, side: number, back: number, bangAmp: number, bangK: number) {
  return (phi: number, v: number) => {
    let d = Math.abs(((phi - Math.PI / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI); // 0 depan … π belakang
    const f = d / Math.PI;
    let tMax = f < 0.5 ? front + (side - front) * smooth01(f / 0.5) : side + (back - side) * smooth01((f - 0.5) / 0.5);
    if (f < 0.32) {
      const tri = 1 - Math.abs(2 * (((phi * bangK) / (Math.PI * 2)) % 1) - 1);
      tMax += bangAmp * tri * (1 - f / 0.32);
    }
    return v * tMax;
  };
}

const lighten = (c: string, k: number) => '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString();
const darken = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(1 - k).getHexString();
/** matriks helai rambut: kerucut pipih dari titik `from` mengarah ke `dir` */
function strandM(from: THREE.Vector3, dir: THREE.Vector3, len: number, w: number, thick = 0.45, twist = 0): THREE.Matrix4 {
  const d = dir.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d);
  if (twist) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), twist));
  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI); // ujung kerucut ke bawah
  q.multiply(flip);
  const center = from.clone().addScaledVector(d, len / 2);
  return new THREE.Matrix4().compose(center, q, new THREE.Vector3(w, len, w * thick));
}
const headDir = (phi: number, theta: number, r = 1.0) =>
  unitPoint(phi, theta, new THREE.Vector3()).multiplyScalar(r).multiply(HEAD_R).add(HEAD_C);

interface Acc { pos: number[]; nor: number[]; onr: number[]; uv: number[]; si: number[]; sw: number[]; idx: number[] }

export class CharacterBuilder {
  private a: Acc = { pos: [], nor: [], onr: [], uv: [], si: [], sw: [], idx: [] };
  private faceIdx: number[] = [];
  slots: Record<string, [number, number][]> = {};
  boneIndex: Record<string, number> = {};
  boneNames: string[] = [];
  /** transformasi tambahan (dipakai untuk menyesuaikan topi ke kepala baru) */
  pre: THREE.Matrix4 | null = null;

  constructor(extras = false) {
    BONES.forEach((n, i) => (this.boneIndex[n] = i));
    this.boneNames = [...BONES];
    if (extras) for (const k of Object.keys(EXTRA)) { this.boneIndex[k] = this.boneNames.length; this.boneNames.push(k); }
  }

  part(geo: THREE.BufferGeometry, color: string | null, m: THREE.Matrix4, bone: string, opts: { outline?: number; slot?: string; face?: boolean } = {}): void {
    const mm = this.pre ? this.pre.clone().multiply(m) : m;
    const g = geo.clone().applyMatrix4(mm);
    computeOutlineNormals(g, opts.outline ?? 1);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const onr = g.getAttribute('outlineNormal');
    const guv = g.getAttribute('uv');
    const base = this.a.pos.length / 3;
    const [u, v] = color ? palette.uv(color) : [0, 0];
    const bi = this.boneIndex[bone];
    for (let i = 0; i < pos.count; i++) {
      this.a.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.a.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      this.a.onr.push(onr.getX(i), onr.getY(i), onr.getZ(i));
      if (opts.face) this.a.uv.push(guv.getX(i), guv.getY(i));
      else this.a.uv.push(u, v);
      this.a.si.push(bi, 0, 0, 0);
      this.a.sw.push(1, 0, 0, 0);
    }
    const target = opts.face ? this.faceIdx : this.a.idx;
    const index = g.getIndex();
    if (index) for (let i = 0; i < index.count; i++) target.push(base + index.getX(i));
    else for (let i = 0; i < pos.count; i++) target.push(base + i);
    if (opts.slot) (this.slots[opts.slot] ??= []).push([base, pos.count]);
    g.dispose();
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.a.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.a.nor, 3));
    g.setAttribute('outlineNormal', new THREE.Float32BufferAttribute(this.a.onr, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.a.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.a.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.a.sw, 4));
    g.setIndex([...this.a.idx, ...this.faceIdx]);
    g.addGroup(0, this.a.idx.length, 0);
    g.addGroup(this.a.idx.length, this.faceIdx.length, 1);
    g.computeBoundingSphere();
    return g;
  }
}

function addHat(b: CharacterBuilder, type: HatType, color: string, bone: string, slot?: string) {
  const o = { slot };
  switch (type) {
    case 'cap':
      b.part(G.halfSphere, color, M(0, 1.66, -0.005, 0.226, 0.21, 0.226), bone, o);
      b.part(G.box, color, M(0, 1.69, 0.21, 0.26, 0.025, 0.2, 0.12), bone, o);
      break;
    case 'police':
      b.part(G.cyl, color, M(0, 1.77, 0, 0.215, 0.12, 0.215), bone, o);
      b.part(G.cyl, color, M(0, 1.84, 0.01, 0.25, 0.05, 0.25), bone, o);
      b.part(G.box, '#1b1b22', M(0, 1.72, 0.2, 0.26, 0.025, 0.16, 0.25), bone);
      b.part(G.box, '#e9c46a', M(0, 1.78, 0.215, 0.06, 0.06, 0.01), bone, { outline: 0 });
      break;
    case 'captain':
      b.part(G.cyl, '#ffffff', M(0, 1.77, 0, 0.215, 0.12, 0.215), bone, o);
      b.part(G.cyl, '#ffffff', M(0, 1.84, 0.01, 0.25, 0.05, 0.25), bone, o);
      b.part(G.cyl, '#1d3557', M(0, 1.735, 0, 0.222, 0.04, 0.222), bone, o);
      b.part(G.box, '#1b1b22', M(0, 1.72, 0.2, 0.26, 0.025, 0.16, 0.25), bone, o);
      break;
    case 'beanie':
      b.part(G.halfSphere, color, M(0, 1.66, -0.01, 0.232, 0.27, 0.232), bone, o);
      b.part(G.cyl, color, M(0, 1.68, -0.01, 0.235, 0.06, 0.235), bone, o);
      break;
    case 'bucket':
      b.part(G.cyl, color, M(0, 1.8, 0, 0.2, 0.16, 0.2), bone, o);
      b.part(G.cyl, color, M(0, 1.72, 0, 0.31, 0.02, 0.31), bone, o);
      break;
    case 'sunhat':
      b.part(G.cyl, color, M(0, 1.8, 0, 0.2, 0.14, 0.2), bone, o);
      b.part(G.cyl, color, M(0, 1.73, 0, 0.39, 0.02, 0.39), bone, o);
      b.part(G.cyl, '#e76f51', M(0, 1.76, 0, 0.205, 0.04, 0.205), bone, { outline: 0 });
      break;
    case 'straw':
      b.part(G.cone, color, M(0, 1.84, 0, 0.46, 0.24, 0.46), bone, o);
      break;
    case 'chef':
      b.part(G.cyl, '#ffffff', M(0, 1.83, 0, 0.19, 0.24, 0.19), bone, o);
      b.part(G.sphere, '#ffffff', M(0, 1.98, 0, 0.23, 0.12, 0.23), bone, o);
      break;
    case 'beret':
      b.part(G.sphere, color, M(0.03, 1.8, -0.01, 0.24, 0.08, 0.24, 0, 0, -0.2), bone, o);
      break;
    case 'headband':
      b.part(G.cyl, color, M(0, 1.71, 0, 0.222, 0.05, 0.222), bone, o);
      break;
    case 'songkok':
      b.part(G.cyl, color, M(0, 1.79, -0.005, 0.212, 0.17, 0.222), bone, o);
      break;
    case 'crown':
      b.part(new THREE.CylinderGeometry(0.215, 0.2, 0.1, 20), color, M(0, 1.83, 0), bone, o);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        b.part(G.cone, color, M(Math.sin(a) * 0.18, 1.93, Math.cos(a) * 0.18, 0.05, 0.14, 0.05), bone, o);
        b.part(G.sphereLo, k % 2 ? '#3a86ff' : '#e63946', M(Math.sin(a) * 0.21, 1.83, Math.cos(a) * 0.21, 0.024, 0.024, 0.024), bone, { outline: 0 });
      }
      break;
    case 'cat':
      for (const s of [-1, 1]) {
        b.part(G.cone, color, M(s * 0.13, 1.9, 0, 0.075, 0.17, 0.045, 0, 0, -s * 0.28), bone, o);
        b.part(G.cone, '#f7a8c4', M(s * 0.13, 1.888, 0.03, 0.045, 0.11, 0.025, 0, 0, -s * 0.28), bone, { outline: 0 });
      }
      break;
    case 'halo':
      b.part(new THREE.TorusGeometry(0.17, 0.02, 8, 28), color, M(0, 2.02, -0.02, 1, 1, 1, Math.PI / 2 - 0.12), bone, o);
      break;
  }
}

export interface BuiltCharacter {
  root: THREE.Group;
  mesh: THREE.SkinnedMesh;
  outline: THREE.SkinnedMesh;
  bones: Record<string, THREE.Bone>;
  slots: Record<string, [number, number][]>;
}

/** rambut anime: cangkang dengan poni runcing + helai sesuai gaya */
function addHair(b: CharacterBuilder, look: Look, hatted = false) {
  const H = look.hair;
  const style = look.hairStyle;
  const I = new THREE.Matrix4();
  const shell = (front: number, side: number, back: number, amp: number, k: number, radial = 1.07) =>
    b.part(headSurface({ nu: 56, nv: 12, phi0: 0, phi1: Math.PI * 2, theta: hairline(front, side, back, amp, k), radial, deform: false }), H, I, 'head');
  const fem = ['long', 'bun', 'ponytail', 'pigtails'].includes(style);
  const r = hatted ? 1.025 : 1;
  if (style === 'shaggy') shell(1.16, 1.66, 2.2, 0.3, 13, hatted ? r : 1.09);
  else if (style === 'spiky') shell(0.92, 1.5, 2.05, 0.34, 9, hatted ? r : 1.08);
  else if (fem) shell(0.98, 1.62, 2.15, 0.28, 11, hatted ? r : 1.07);
  else shell(0.88, 1.45, 1.98, 0.26, 10, hatted ? r : 1.065);
  // kilau rambut (angel ring)
  if (!hatted) b.part(headSurface({ nu: 24, nv: 1, phi0: Math.PI / 2 - 1.15, phi1: Math.PI / 2 + 1.15, theta: (_p, v) => 0.5 + v * 0.08, radial: 1.085, deform: false }), lighten(H, 0.38), I, 'head', { outline: 0 });
  if (style === 'spiky' && !hatted) {
    const spikes: [number, number, number, number][] = [
      [Math.PI / 2, 0.15, 0.2, 0.09], [Math.PI / 2 + 0.7, 0.35, 0.19, 0.08], [Math.PI / 2 - 0.7, 0.35, 0.19, 0.08],
      [-Math.PI / 2, 0.55, 0.22, 0.09], [-Math.PI / 2 + 0.8, 0.75, 0.2, 0.08], [-Math.PI / 2 - 0.8, 0.75, 0.2, 0.08],
      [Math.PI / 2 + 1.5, 0.7, 0.17, 0.07], [Math.PI / 2 - 1.5, 0.7, 0.17, 0.07], [-Math.PI / 2, 1.1, 0.18, 0.08],
    ];
    for (const [phi, th, len, w] of spikes) {
      const base = headDir(phi, th, 0.98);
      const out = base.clone().sub(HEAD_C).normalize();
      const dir = out.add(new THREE.Vector3(0, 0.35, -0.55)).normalize();
      b.part(G.strand, H, strandM(base, dir, len, w, 0.6), 'head');
    }
  }
  if (style === 'shaggy' && !hatted) {
    // rambut acak-acakan: jumput di ubun-ubun, samping, dan tengkuk
    const tufts: [number, number, number, number, number, number, number][] = [
      // phi, theta, panjang, lebar, arah (dx, dy, dz): jumput lembut yang jatuh ke bawah
      [Math.PI / 2 + 0.3, 0.3, 0.1, 0.08, 0.35, 0.25, 0.5], [-Math.PI / 2 + 0.25, 0.35, 0.11, 0.08, 0.2, 0.2, -0.9],
      [-Math.PI / 2 - 0.45, 0.8, 0.13, 0.08, -0.35, -0.45, -0.8], [-Math.PI / 2 + 0.55, 0.9, 0.13, 0.08, 0.4, -0.5, -0.75],
      [-Math.PI / 2, 1.25, 0.13, 0.09, 0, -1, -0.35], [-Math.PI / 2 + 0.45, 1.35, 0.12, 0.08, 0.25, -1, -0.3], [-Math.PI / 2 - 0.45, 1.35, 0.12, 0.08, -0.25, -1, -0.3],
      [Math.PI / 2 + 1.3, 1.05, 0.13, 0.07, 0.55, -0.85, 0.05], [Math.PI / 2 - 1.3, 1.05, 0.13, 0.07, -0.55, -0.85, 0.05],
      [Math.PI / 2 + 1.75, 1.3, 0.12, 0.07, 0.4, -0.9, -0.15], [Math.PI / 2 - 1.75, 1.3, 0.12, 0.07, -0.4, -0.9, -0.15],
    ];
    for (const [phi, th, len, w, dx, dy, dz] of tufts) {
      const base = headDir(phi, th, 1.0);
      b.part(G.strand, H, strandM(base, new THREE.Vector3(dx, dy, dz), len + 0.06, w, 0.5), 'head');
    }
    // poni panjang menutupi dahi, ujung miring ke samping
    for (const [a, len, tilt] of [[-0.55, 0.2, -0.35], [-0.25, 0.24, -0.15], [0.05, 0.26, 0.05], [0.32, 0.23, 0.25], [0.6, 0.2, 0.4]] as number[][]) {
      const phi = Math.PI / 2 + a;
      const from = headDir(phi, 0.5, 1.09);
      const to = headDir(phi + tilt * 0.6, 1.28, 1.12);
      b.part(G.strand, H, strandM(from, to.clone().sub(from), from.distanceTo(to) + len * 0.15, 0.075, 0.4), 'head');
    }
  }
  // poni depan ekstra (beberapa helai menjuntai)
  const bangs = hatted || style === 'shaggy' ? [] : style === 'spiky' ? [-0.42, 0, 0.42] : [-0.5, -0.17, 0.17, 0.5];
  for (const a of bangs) {
    const phi = Math.PI / 2 + a;
    const from = headDir(phi, hatted ? 0.85 : 0.55, 1.08);
    const to = headDir(phi, style === 'spiky' ? 1.08 : 1.15, 1.1);
    b.part(G.strand, H, strandM(from, to.clone().sub(from), from.distanceTo(to), 0.06, 0.4), 'head');
  }
  // cambang / helai samping
  for (const s of [-1, 1]) {
    const from = headDir(Math.PI / 2 + s * 1.25, 1.05, 1.06);
    const len = fem ? 0.3 : 0.16;
    b.part(G.strand, H, strandM(from, new THREE.Vector3(s * 0.05, -1, 0.08), len, fem ? 0.06 : 0.05, 0.45), 'head');
  }
  if (style === 'long') {
    b.part(new THREE.CylinderGeometry(0.2, 0.25, 0.48, 20, 1, true, Math.PI / 2 + 0.25, Math.PI - 0.5), H, M(0, 1.42, -0.04), 'head');
    for (let k = -2; k <= 2; k++) b.part(G.strand, H, strandM(new THREE.Vector3(k * 0.08, 1.3, -0.17 - Math.abs(k) * 0.005), new THREE.Vector3(k * 0.05, -1, -0.15), 0.18, 0.07, 0.4), 'head');
  }
  if (style === 'bun') b.part(G.sphere, H, M(0, 1.84, -0.12, 0.1, 0.1, 0.1), 'head');
  if (style === 'ponytail') {
    b.part(G.sphere, H, M(0, 1.72, -0.2, 0.06, 0.06, 0.06), 'head');
    b.part(G.strand, H, strandM(new THREE.Vector3(0, 1.72, -0.22), new THREE.Vector3(0, -1, -0.45), 0.42, 0.11, 0.7), 'head');
  }
  if (style === 'pigtails') {
    for (const s of [-1, 1]) {
      b.part(G.sphere, H, M(s * 0.2, 1.66, -0.06, 0.055, 0.055, 0.055), 'head');
      b.part(G.strand, H, strandM(new THREE.Vector3(s * 0.22, 1.66, -0.07), new THREE.Vector3(s * 0.3, -1, -0.15), 0.36, 0.1, 0.7), 'head');
    }
  }
}

export function buildCharacter(look: Look, extras = false): BuiltCharacter {
  const b = new CharacterBuilder(extras);
  const S = look.skin;
  const topSleeve = look.topStyle === 'tshirt' ? S : look.top;
  const wd = look.width ?? 1;

  // kepala (bentuk anime) + tambalan wajah bertekstur
  b.part(headSurface({ nu: 28, nv: 20, phi0: 0, phi1: Math.PI * 2, theta: (_p, v) => v * Math.PI, radial: 1, deform: true }), S, new THREE.Matrix4(), 'head');
  const ft = faces.tile(faceStyleFor(look));
  b.part(headSurface({ nu: 22, nv: 20, phi0: Math.PI / 2 - 1.25, phi1: Math.PI / 2 + 1.25, theta: (_p, v) => 0.72 + v * 1.85, radial: 1.006, deform: true, faceUV: ft }), null, new THREE.Matrix4(), 'head', { face: true, outline: 0 });
  // telinga kecil
  if (!look.hijab) for (const s of [-1, 1]) b.part(G.sphereLo, S, M(s * 0.205, 1.6, -0.01, 0.03, 0.05, 0.035), 'head', { outline: 0.5 });

  // rambut / hijab
  if (look.hijab) {
    // hijab dengan bukaan wajah oval: menutup dahi, sisi pipi, dan dagu bawah
    const hijabTheta = (phi: number, v: number) => {
      const d = Math.abs(((phi - Math.PI / 2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      const t = smooth01((d - 0.5) / 0.48);
      return v * (0.88 + (2.75 - 0.88) * t);
    };
    b.part(headSurface({ nu: 48, nv: 14, phi0: 0, phi1: Math.PI * 2, theta: hijabTheta, radial: 1.1, deform: false }), look.hijab, new THREE.Matrix4(), 'head');
    b.part(new THREE.CylinderGeometry(0.15, 0.32, 0.26, 24), look.hijab, M(0, 1.31, -0.01), 'spine');
    b.part(headSurface({ nu: 24, nv: 1, phi0: Math.PI / 2 - 1.0, phi1: Math.PI / 2 + 1.0, theta: (_p, v) => 0.45 + v * 0.07, radial: 1.115, deform: false }), lighten(look.hijab, 0.3), new THREE.Matrix4(), 'head', { outline: 0 });
  } else if (look.hairStyle !== 'bald') addHair(b, look, !!look.hat);
  else {
    // sisa rambut tipis di samping & belakang
    b.part(headSurface({ nu: 40, nv: 4, phi0: 0, phi1: Math.PI * 2, theta: (phi, v) => { const f = Math.abs(Math.sin((phi - Math.PI / 2) / 2)); return f < 0.6 ? 0.001 : 1.35 + v * (0.55 * f); }, radial: 1.04, deform: false }), look.hair, new THREE.Matrix4(), 'head');
  }
  if (look.beard) {
    // jenggot dagu tipis + kumis ramping
    b.part(G.sphere, look.beard, M(0, 1.43, 0.075, 0.085, 0.05, 0.085), 'head', { outline: 0.5 });
    b.part(G.sphere, look.beard, M(0, 1.515, 0.188, 0.06, 0.012, 0.012), 'head', { outline: 0 });
  }
  if (look.glasses) {
    // bingkai saja (lensa bening) agar mata anime tetap terlihat
    const fr = (x: number, y: number, w: number, h: number) => b.part(G.box, look.glasses!, M(x, y, 0.214, w, h, 0.012), 'head', { outline: 0 });
    for (const x of [0.085, -0.085]) {
      fr(x, 1.652, 0.096, 0.012);
      fr(x, 1.588, 0.096, 0.01);
      fr(x - 0.046, 1.62, 0.01, 0.064);
      fr(x + 0.046, 1.62, 0.01, 0.064);
    }
    fr(0, 1.632, 0.03, 0.009);
  }
  if (look.headphones) {
    const hb = extras ? 'phones' : 'head';
    b.part(new THREE.TorusGeometry(0.262, 0.026, 8, 28, Math.PI), look.headphones, M(0, 1.63, -0.01, 1, 1.02, 1.2), hb);
    b.part(new THREE.TorusGeometry(0.262, 0.012, 6, 28, Math.PI), '#8d8a84', M(0, 1.63, -0.01, 0.97, 1.0, 1.2), hb, { outline: 0 });
    for (const s of [-1, 1]) {
      b.part(G.cyl, look.headphones, M(s * 0.255, 1.6, 0, 0.088, 0.06, 0.1, 0, 0, Math.PI / 2), hb);
      b.part(G.cyl, '#3a3a40', M(s * 0.222, 1.6, 0, 0.075, 0.03, 0.086, 0, 0, Math.PI / 2), hb, { outline: 0.5 });
      b.part(G.cyl, '#b8b5ae', M(s * 0.288, 1.6, 0, 0.05, 0.012, 0.06, 0, 0, Math.PI / 2), hb, { outline: 0 });
    }
  }
  const hatPre = new THREE.Matrix4().makeTranslation(0, 1.63, 0).multiply(new THREE.Matrix4().makeScale(1.07, 1.07, 1.07)).multiply(new THREE.Matrix4().makeTranslation(0, -1.63, 0));
  b.pre = hatPre;
  if (look.hat) addHat(b, look.hat.type, look.hat.color, 'head');
  b.pre = null;

  // leher & badan (lebih ramping)
  b.part(G.cyl, S, M(0, 1.44, 0, 0.052, 0.14, 0.05), 'spine');
  b.part(G.capTorso, look.top, M(0, 1.12, 0, 1.18 * wd, 1, 0.74 * wd), 'spine', { slot: 'top' });
  const trim = look.trim ?? '#f1ece0';
  if (look.topStyle === 'jacket' || look.topStyle === 'raincoat' || look.topStyle === 'hoodie') {
    if (look.topStyle !== 'hoodie') b.part(G.box, trim, M(0, 1.11, 0.122 * wd, 0.022, 0.42, 0.012), 'spine', { outline: 0, slot: 'trim' });
    // kerah
    b.part(new THREE.CylinderGeometry(0.105, 0.13, 0.07, 18, 1, true), look.top, M(0, 1.385, -0.005), 'spine', { slot: 'top' });
  } else {
    b.part(new THREE.TorusGeometry(0.085, 0.014, 6, 18), trim, M(0, 1.37, 0.005, 1.15, 1, 1, Math.PI / 2), 'spine', { outline: 0 });
  }
  if (look.topStyle === 'hoodie' || look.topStyle === 'raincoat') {
    // tudung tergulung di belakang leher
    b.part(G.sphere, look.top, M(0, 1.39, -0.125, 0.17, 0.11, 0.095), 'spine', { slot: 'top' });
    b.part(new THREE.TorusGeometry(0.11, 0.035, 8, 20), look.top, M(0, 1.39, -0.01, 1.15, 1, 1.05, Math.PI / 2), 'spine', { slot: 'top' });
  }
  if (look.topStyle === 'hoodie') {
    // tali hoodie + ujung logam, saku kanguru, karet bawah
    for (const s of [-1, 1]) {
      b.part(G.box, trim, M(s * 0.045, 1.27, 0.128 * wd, 0.014, 0.16, 0.012, 0, 0, s * 0.05), 'spine', { outline: 0 });
      b.part(G.box, '#c9c3b5', M(s * 0.049, 1.185, 0.13 * wd, 0.02, 0.03, 0.016), 'spine', { outline: 0 });
    }
    b.part(G.box, darken(look.top, 0.14), M(0, 0.98, 0.112 * wd, 0.24, 0.12, 0.03), 'spine', { outline: 0, slot: 'top' });
    b.part(G.box, darken(look.top, 0.3), M(0, 1.04, 0.128 * wd, 0.2, 0.008, 0.008), 'spine', { outline: 0 });
    b.part(new THREE.CylinderGeometry(0.205 * wd, 0.2 * wd, 0.06, 20), darken(look.top, 0.12), M(0, 0.9, 0, 1, 1, 0.66), 'spine', { slot: 'top' });
  }
  if (look.topStyle === 'suit' || look.topStyle === 'coat' || look.topStyle === 'raincoat')
    b.part(new THREE.CylinderGeometry(0.19 * wd, 0.23 * wd, 0.28, 18), look.top, M(0, 0.86, 0, 1, 1, 0.72), 'hips', { slot: 'top' });
  if (look.topStyle === 'suit') b.part(G.box, '#f6f3ea', M(0, 1.28, 0.115, 0.11, 0.14, 0.02), 'spine', { outline: 0 });
  if (look.tie) b.part(G.box, look.tie, M(0, 1.2, 0.13, 0.045, 0.24, 0.012), 'spine', { outline: 0 });
  if (look.apron) {
    b.part(G.box, look.apron, M(0, 1.02, 0.124 * wd, 0.32, 0.54, 0.02), 'spine');
    b.part(G.box, look.apron, M(0, 0.82, 0.12, 0.32, 0.2, 0.02), 'hips');
  }
  if (look.scarf) {
    b.part(G.cyl, look.scarf, M(0, 1.39, 0, 0.12, 0.08, 0.11), 'spine');
    b.part(G.box, look.scarf, M(0.07, 1.25, 0.12, 0.07, 0.2, 0.03, 0, 0, 0.1), 'spine');
  }

  // pinggul & kaki (lebih jenjang dan halus)
  b.part(G.sphere, look.bottom, M(0, 0.88, 0, 0.19 * wd, 0.12, 0.13 * wd), 'hips', { slot: 'bottom' });
  if (look.skirt) b.part(new THREE.CylinderGeometry(0.18, 0.31, 0.5, 20), look.bottom, M(0, 0.66, 0), 'hips', { slot: 'bottom' });
  const shinCol = look.skirt ? look.skin : look.bottom;
  for (const [side, x] of [['L', 0.095], ['R', -0.095]] as const) {
    b.part(G.capThigh, look.bottom, M(x, 0.66, 0, wd, 1, wd), 'thigh' + side, { slot: 'bottom' });
    b.part(G.sphereLo, shinCol, M(x, 0.46, 0, 0.07, 0.07, 0.07), 'shin' + side, { slot: look.skirt ? undefined : 'bottom' });
    b.part(G.capShin, shinCol, M(x, 0.27, 0), 'shin' + side, { slot: look.skirt ? undefined : 'bottom' });
    if (look.cuffs) {
      // manset jogger + kaus kaki
      b.part(G.cyl, darken(look.bottom, 0.25), M(x, 0.2, 0, 0.076, 0.07, 0.076), 'shin' + side, { slot: 'bottom' });
      b.part(G.cyl, '#1c1c22', M(x, 0.14, 0, 0.06, 0.06, 0.06), 'shin' + side, { outline: 0 });
    }
    if (look.shoeStyle === 'hightop') {
      // sepatu high-top: badan, kerah tinggi, garis hitam, tali, sol putih tebal
      b.part(G.sphere, look.shoes, M(x, 0.065, 0.045, 0.08, 0.068, 0.145), 'shin' + side, { slot: 'shoes' });
      b.part(G.cyl, look.shoes, M(x, 0.12, -0.005, 0.072, 0.1, 0.08), 'shin' + side, { slot: 'shoes' });
      for (const s of [-1, 1]) {
        b.part(G.box, '#1c1c22', M(x + s * 0.074, 0.075, 0.03, 0.01, 0.025, 0.15, 0.25), 'shin' + side, { outline: 0 });
        b.part(G.box, '#1c1c22', M(x + s * 0.072, 0.115, -0.005, 0.01, 0.02, 0.1, 0.25), 'shin' + side, { outline: 0 });
      }
      for (let k = 0; k < 3; k++) b.part(G.box, '#f6f3ea', M(x, 0.1 + k * 0.025, 0.1 - k * 0.03, 0.06, 0.008, 0.012, -0.6), 'shin' + side, { outline: 0 });
      b.part(G.cyl, '#f6f3ea', M(x, 0.014, 0.045, 0.083, 0.03, 0.148), 'shin' + side, { outline: 0, slot: 'sole' });
    } else {
      // sepatu membulat
      b.part(G.sphere, look.shoes, M(x, 0.06, 0.04, 0.075, 0.062, 0.135), 'shin' + side, { slot: 'shoes' });
      b.part(G.cyl, '#f6f3ea', M(x, 0.012, 0.04, 0.077, 0.024, 0.137), 'shin' + side, { outline: 0, slot: 'sole' });
    }
  }
  // lengan + bahu + tangan kecil
  for (const [side, x] of [['L', 0.255 * wd], ['R', -0.255 * wd]] as const) {
    b.part(G.sphereLo, look.top, M(x, 1.33, 0, 0.068, 0.068, 0.068), 'arm' + side, { slot: 'top' });
    b.part(G.capUpper, look.top, M(x, 1.22, 0), 'arm' + side, { slot: 'top' });
    b.part(G.capFore, topSleeve, M(x, 0.96, 0), 'fore' + side, { slot: look.topStyle === 'tshirt' ? undefined : 'top' });
    if (look.topStyle !== 'tshirt') b.part(G.cyl, darken(look.top, 0.12), M(x, 0.86, 0, 0.056, 0.03, 0.056), 'fore' + side, { outline: 0, slot: 'top' });
    b.part(G.sphere, S, M(x, 0.8, 0.008, 0.05, 0.062, 0.045), 'fore' + side);
    b.part(G.sphereLo, S, M(x + (x > 0 ? -0.03 : 0.03), 0.82, 0.03, 0.018, 0.03, 0.018), 'fore' + side, { outline: 0 });
  }
  if (look.held === 'cane') b.part(G.cyl, '#6b4a33', M(-0.27, 0.42, 0.06, 0.022, 0.8, 0.022), 'foreR');
  if (look.held === 'brush') b.part(G.cyl, '#c8553d', M(-0.255, 0.74, 0.1, 0.014, 0.25, 0.014, 1.2), 'foreR');
  if (look.held === 'binoculars') {
    b.part(G.cyl, '#2b2a33', M(0.05, 1.22, 0.16, 0.035, 0.1, 0.035, Math.PI / 2), 'spine');
    b.part(G.cyl, '#2b2a33', M(-0.05, 1.22, 0.16, 0.035, 0.1, 0.035, Math.PI / 2), 'spine');
  }

  // tas
  const addBag = (type: 'messenger' | 'backpack' | 'laptop', color: string, bone: string, slot?: string) => {
    if (type === 'backpack') {
      b.part(G.box, color, M(0, 1.15, -0.2, 0.3, 0.38, 0.15), bone, { slot });
      b.part(G.box, color, M(0, 1.06, -0.285, 0.22, 0.15, 0.05), bone, { slot });
      for (const x of [0.11, -0.11]) b.part(G.box, '#3a3340', M(x, 1.2, 0.0, 0.035, 0.34, 0.29), bone, { outline: 0 });
    } else {
      const strapC = '#3a3340';
      b.part(G.box, strapC, M(0, 1.13, 0.13, 0.045, 0.6, 0.018, 0, 0, 0.72), bone, { outline: 0 });
      b.part(G.box, strapC, M(0, 1.13, -0.13, 0.045, 0.6, 0.018, 0, 0, -0.72), bone, { outline: 0 });
      const big = type === 'messenger';
      b.part(G.box, color, M(-0.24, 0.9, 0.02, big ? 0.1 : 0.07, big ? 0.26 : 0.3, big ? 0.32 : 0.38), bone, { slot });
      if (big) b.part(G.box, color, M(-0.29, 0.95, 0.02, 0.02, 0.17, 0.33), bone, { slot });
    }
  };
  if (extras) {
    b.pre = hatPre;
    addHat(b, 'cap', '#e9b824', 'hat_cap', 'hat');
    addHat(b, 'beanie', '#e9b824', 'hat_beanie', 'hat');
    addHat(b, 'bucket', '#e9b824', 'hat_bucket', 'hat');
    addHat(b, 'straw', '#e9b824', 'hat_straw', 'hat');
    addHat(b, 'captain', '#ffffff', 'hat_captain');
    for (const t of ['chef', 'beret', 'headband', 'police', 'sunhat', 'songkok', 'crown', 'cat', 'halo'] as const) addHat(b, t, '#ffffff', 'hat_' + t, 'hat');
    b.pre = null;
    addBag('messenger', '#8a5a3c', 'bag_messenger', 'bag');
    addBag('backpack', '#8a5a3c', 'bag_backpack', 'bag');
    // jubah: lembaran melengkung di punggung + kerah
    b.part(new THREE.CylinderGeometry(0.21, 0.36, 0.82, 16, 1, true, Math.PI - 1.15, 2.3), '#c1121f', M(0, 0.96, -0.03, 1, 1, 0.8), 'bag_cape', { slot: 'bag' });
    // sisi dalam (dicerminkan agar terlihat dari depan)
    b.part(new THREE.CylinderGeometry(0.21, 0.36, 0.82, 16, 1, true, Math.PI - 1.15, 2.3), '#c1121f', M(0, 0.96, -0.03, -0.98, 1, 0.78), 'bag_cape', { slot: 'bag', outline: 0 });
    b.part(new THREE.TorusGeometry(0.15, 0.03, 8, 20), '#c1121f', M(0, 1.38, -0.01, 1.2, 1, 1, Math.PI / 2), 'bag_cape', { slot: 'bag' });
    // sayap: tiga helai bulu di tiap sisi
    for (const s of [-1, 1]) for (const [len, tilt, y] of [[0.34, 1.0, 1.3], [0.28, 1.5, 1.2], [0.2, 2.0, 1.12]])
      b.part(G.sphere, '#ffffff', M(s * (0.07 + Math.sin(tilt) * len * 0.8), y + Math.cos(tilt) * len * 0.8, -0.2, 0.07, len, 0.028, 0, 0, -s * tilt), 'bag_wings', { slot: 'bag' });
    b.part(G.box, '#c99a5b', M(0, 1.16, -0.28, 0.3, 0.26, 0.2), 'parcel_back');
    b.part(G.box, '#e9d8a6', M(0, 1.16, -0.28, 0.06, 0.265, 0.205), 'parcel_back', { outline: 0 });
    b.part(G.box, '#c99a5b', M(0, 1.1, 0.41, 0.32, 0.24, 0.26), 'parcel_front');
    b.part(G.box, '#e9d8a6', M(0, 1.1, 0.41, 0.06, 0.245, 0.265), 'parcel_front', { outline: 0 });
  } else if (look.bag) addBag(look.bag.type, look.bag.color, 'spine');

  // tulang
  const bones: Record<string, THREE.Bone> = {};
  const world: Record<string, THREE.Vector3> = {};
  for (const name of b.boneNames) {
    const bone = new THREE.Bone();
    bone.name = name;
    bones[name] = bone;
    const parentName = (PARENT as Record<string, BoneName | null>)[name] ?? EXTRA[name] ?? null;
    const jw = new THREE.Vector3(...(JOINT as Record<string, [number, number, number]>)[name] ?? JOINT[parentName as BoneName]);
    world[name] = jw;
    if (parentName) {
      bones[parentName].add(bone);
      bone.position.copy(jw).sub(world[parentName]);
    } else bone.position.copy(jw);
  }
  bones.root.updateMatrixWorld(true);
  const headScale = look.headScale ?? 1;
  const skeleton = new THREE.Skeleton(b.boneNames.map((n) => bones[n]));
  const geo = b.geometry();
  const mesh = new THREE.SkinnedMesh(geo, [sharedMaterials.character, faceMaterial]);
  mesh.castShadow = true;
  const outline = new THREE.SkinnedMesh(geo, [sharedMaterials.outline, HIDDEN]);
  // batas pandang tetap agar karakter jauh / di belakang kamera tidak dirender
  const bs = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 2.4);
  mesh.boundingSphere = bs;
  outline.boundingSphere = bs;
  const root = new THREE.Group();
  root.add(bones.root);
  root.add(mesh);
  root.add(outline);
  mesh.bind(skeleton);
  outline.bind(skeleton, mesh.bindMatrix);
  bones.head.scale.setScalar(headScale);
  const s = look.scale ?? 1;
  root.scale.setScalar(s);
  return { root, mesh, outline, bones, slots: b.slots };
}

const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });

/** Ganti warna satu "slot" (mis. jaket) dengan menggeser UV ke sel palet lain. */
export function recolorSlot(ch: BuiltCharacter, slot: string, color: string): void {
  const ranges = ch.slots[slot];
  if (!ranges) return;
  const uvAttr = ch.mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
  const [u, v] = palette.uv(color);
  for (const [start, count] of ranges) for (let i = start; i < start + count; i++) uvAttr.setXY(i, u, v);
  uvAttr.needsUpdate = true;
}

// ================= KLIP ANIMASI =================
type Pose = Partial<Record<BoneName, [number, number, number]>>;
interface Key { t: number; p: Pose; hy?: number; hz?: number }

function clip(name: string, keys: Key[]): THREE.AnimationClip {
  const used = new Set<BoneName>();
  keys.forEach((k) => Object.keys(k.p).forEach((n) => used.add(n as BoneName)));
  const times = keys.map((k) => k.t);
  const tracks: THREE.KeyframeTrack[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const bone of used) {
    const vals: number[] = [];
    for (const k of keys) {
      const r = k.p[bone] ?? [0, 0, 0];
      q.setFromEuler(e.set(r[0], r[1], r[2]));
      vals.push(q.x, q.y, q.z, q.w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, vals));
  }
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, keys.flatMap((k) => [0, k.hy ?? 0.86, k.hz ?? 0])));
  return new THREE.AnimationClip(name, keys[keys.length - 1].t, tracks);
}

const ALL: BoneName[] = ['spine', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR'];
const full = (p: Pose): Pose => { const o: Pose = {}; for (const n of ALL) o[n] = p[n] ?? [0, 0, 0]; return o; };

function gait(period: number, amp: { thigh: number; back: number; knee: number; arm: number; fore: number; lean: number; bob: number; base: number }): Key[] {
  const a = amp;
  const k = (t: number, phase: 0 | 1 | 2 | 3): Key => {
    const L = phase === 0 ? [-a.thigh, 0.1] : phase === 1 ? [0, 0.05] : phase === 2 ? [a.back, 0.35] : [-0.15, a.knee];
    const R = phase === 0 ? [a.back, 0.35] : phase === 1 ? [-0.15, a.knee] : phase === 2 ? [-a.thigh, 0.1] : [0, 0.05];
    const arm = phase === 0 ? a.arm : phase === 2 ? -a.arm : 0;
    return {
      t,
      hy: a.base + (phase % 2 ? a.bob : 0),
      p: full({
        thighL: [L[0], 0, 0.02], shinL: [L[1], 0, 0], thighR: [R[0], 0, -0.02], shinR: [R[1], 0, 0],
        armL: [arm, 0, 0.1], armR: [-arm, 0, -0.1], foreL: [a.fore, 0, 0], foreR: [a.fore, 0, 0],
        spine: [a.lean, phase === 0 ? 0.07 : phase === 2 ? -0.07 : 0, 0], head: [-a.lean * 0.6, 0, 0],
      }),
    };
  };
  return [k(0, 0), k(period * 0.25, 1), k(period * 0.5, 2), k(period * 0.75, 3), k(period, 0)];
}

export const CLIPS: Record<string, THREE.AnimationClip> = (() => {
  const idleA = full({ spine: [0.02, 0, 0], armL: [0.02, 0, 0.1], armR: [0.02, 0, -0.1], foreL: [-0.15, 0, 0], foreR: [-0.15, 0, 0] });
  const idleB = full({ spine: [0.05, 0, 0], head: [0.04, 0.12, 0], armL: [0.04, 0, 0.13], armR: [0.04, 0, -0.13], foreL: [-0.2, 0, 0], foreR: [-0.2, 0, 0] });
  const sitP = (br: number): Pose => full({
    spine: [br, 0, 0], thighL: [-1.5, 0, 0.06], thighR: [-1.5, 0, -0.06], shinL: [1.5, 0, 0], shinR: [1.5, 0, 0],
    armL: [-0.35, 0, 0.08], armR: [-0.35, 0, -0.08], foreL: [-0.8, 0, 0], foreR: [-0.8, 0, 0],
  });
  const give = full({ spine: [0.15, 0, 0], armL: [-1.25, 0, 0.05], armR: [-1.25, 0, -0.05], foreL: [-0.25, 0, 0], foreR: [-0.25, 0, 0], head: [0.1, 0, 0] });
  const tai = (aL: [number, number, number], fL: number, bend: number): Pose => full({
    armL: aL, armR: [aL[0], -aL[1], -aL[2]], foreL: [fL, 0, 0], foreR: [fL, 0, 0],
    thighL: [-bend, 0, 0.12], thighR: [-bend, 0, -0.12], shinL: [bend * 1.8, 0, 0], shinR: [bend * 1.8, 0, 0], spine: [0.05, 0, 0],
  });
  return {
    Idle: clip('Idle', [{ t: 0, p: idleA }, { t: 1.4, p: idleB, hy: 0.855 }, { t: 2.8, p: idleA }]),
    Walk: clip('Walk', gait(0.9, { thigh: 0.45, back: 0.4, knee: 0.95, arm: 0.38, fore: -0.3, lean: 0.06, bob: 0.035, base: 0.845 })),
    Run: clip('Run', gait(0.6, { thigh: 0.9, back: 0.65, knee: 1.6, arm: 0.95, fore: -1.25, lean: 0.24, bob: 0.07, base: 0.82 })),
    Jump: clip('Jump', [
      { t: 0, p: full({ thighL: [-0.9, 0, 0.05], shinL: [1.2, 0, 0], thighR: [0.15, 0, -0.05], shinR: [0.7, 0, 0], armL: [-0.6, 0, 0.7], armR: [-0.4, 0, -0.7], foreL: [-0.6, 0, 0], foreR: [-0.6, 0, 0], spine: [0.12, 0, 0] }), hy: 0.88 },
      { t: 0.5, p: full({ thighL: [-0.7, 0, 0.05], shinL: [0.9, 0, 0], thighR: [0.05, 0, -0.05], shinR: [0.5, 0, 0], armL: [-0.3, 0, 0.9], armR: [-0.2, 0, -0.9], foreL: [-0.4, 0, 0], foreR: [-0.4, 0, 0], spine: [0.05, 0, 0] }), hy: 0.88 },
    ]),
    Interact: clip('Interact', [{ t: 0, p: idleA }, { t: 0.35, p: give }, { t: 0.8, p: give }, { t: 1.15, p: idleA }]),
    Sit: clip('Sit', [{ t: 0, p: sitP(0), hy: 0.52, hz: 0.05 }, { t: 1.6, p: sitP(0.05), hy: 0.52, hz: 0.05 }, { t: 3.2, p: sitP(0), hy: 0.52, hz: 0.05 }]),
    Drive: clip('Drive', [0, 1.6, 3.2].map((t, i) => ({ t, hy: 0.52, hz: 0.05, p: { ...sitP(i % 2 ? 0.1 : 0.07), armL: [-0.95, 0, -0.04], armR: [-0.95, 0, 0.04], foreL: [-0.45, 0, 0], foreR: [-0.45, 0, 0] } as Pose }))),
    TaiChi: clip('TaiChi', [
      { t: 0, p: tai([-0.3, 0, 0.3], -0.3, 0.2), hy: 0.83 },
      { t: 1.5, p: tai([-1.3, 0, 0.15], -0.5, 0.3), hy: 0.8 },
      { t: 3, p: tai([-0.5, 0.3, 1.2], -0.2, 0.35), hy: 0.79 },
      { t: 4.5, p: tai([-1.0, 0, 0.6], -0.9, 0.25), hy: 0.81 },
      { t: 6, p: tai([-0.3, 0, 0.3], -0.3, 0.2), hy: 0.83 },
    ]),
    Talk: clip('Talk', [
      { t: 0, p: idleA },
      { t: 0.5, p: full({ ...idleA, armR: [-0.7, 0, -0.35], foreR: [-1.0, 0, 0], head: [0.05, -0.1, 0] }) },
      { t: 1.1, p: idleA },
      { t: 1.6, p: full({ ...idleA, armL: [-0.6, 0, 0.35], foreL: [-1.1, 0, 0], head: [0, 0.1, 0.04] }) },
      { t: 2.2, p: idleA },
    ]),
  };
})();

/** Pengendali animasi: crossfade antar klip lewat AnimationMixer. */
export class Animator {
  mixer: THREE.AnimationMixer;
  current = '';
  private actions: Record<string, THREE.AnimationAction> = {};

  constructor(root: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const [name, c] of Object.entries(CLIPS)) {
      const a = this.mixer.clipAction(c);
      if (name === 'Jump' || name === 'Interact') {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      this.actions[name] = a;
    }
  }

  play(name: string, fade = 0.2, restart = false): void {
    if (name === this.current && !restart) return;
    const next = this.actions[name];
    const prev = this.actions[this.current];
    next.reset().setEffectiveWeight(1).play();
    if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
    this.current = name;
  }

  speed(s: number): void {
    const a = this.actions[this.current];
    if (a) a.timeScale = s;
  }

  update(dt: number): void { this.mixer.update(dt); }
}
