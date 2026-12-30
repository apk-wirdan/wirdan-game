import * as THREE from 'three';
import { DANCES, danceClip } from './dance';
import { palette } from './palette';
import { computeOutlineNormals, sharedMaterials } from './materials';
import { HEAD_C, HEAD_R, headPoint, thetaAt } from './head';
import { FaceRig, farFaceMaterial, faceStyleFor, FACE_K, FACE_SPLIT, type FaceRange } from './faces';
import { dome, onProfile, profile, shell, smooth01, sweep, type Profile, type Ring, type V3 } from './shapes';

/**
 * Karakter prosedural dengan rig tulang (SkinnedMesh) dan klip animasi
 * bernama Idle, Walk, Run, Jump, Interact (+ Sit, TaiChi, Talk).
 *
 * Badan, lengan, dan kaki berupa tabung halus yang tumpang-tindih; bobot kulit
 * dibagi ke dua tulang di siku, lutut, pinggang, dan leher, sehingga sendi
 * melentur tanpa celah. Nama tulang sama dengan model .glb dari Blender
 * (`models.ts`), yang menggantikan geometri modul ini setelah selesai dimuat.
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
  /** motif baju */
  pattern?: { type: 'stripes' | 'batik' | 'dots'; color: string };
  /** gaya wajah khusus */
  face?: { iris?: string; calm?: boolean };
}

const BONES = ['root', 'hips', 'spine', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR'] as const;
type BoneName = (typeof BONES)[number];
/** tulang lentur: diayun pegas di `motion.ts`, tidak dipakai klip animasi */
const SOFT = { hair: 'head', bag: 'spine', puff: 'head' } as const;

const SHOULDER_Y = 1.325, ELBOW_Y = 1.075, KNEE_Y = 0.46, HIP_X = 0.09;
const JOINT: Record<string, V3> = {
  root: [0, 0, 0], hips: [0, 0.86, 0], spine: [0, 0.94, 0], head: [0, 1.44, 0],
  armL: [0.19, SHOULDER_Y, 0], foreL: [0.19, ELBOW_Y, 0], armR: [-0.19, SHOULDER_Y, 0], foreR: [-0.19, ELBOW_Y, 0],
  thighL: [HIP_X, 0.84, 0], shinL: [HIP_X, KNEE_Y, 0], thighR: [-HIP_X, 0.84, 0], shinR: [-HIP_X, KNEE_Y, 0],
  hair: [0, 1.66, -0.1], bag: [0, 1.33, -0.1], puff: [0, 1.63, 0.005],
};
export const jointsFor = (sx: number): Record<string, V3> => ({
  ...JOINT, armL: [sx, SHOULDER_Y, 0], foreL: [sx, ELBOW_Y, 0], armR: [-sx, SHOULDER_Y, 0], foreR: [-sx, ELBOW_Y, 0],
});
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

/** poros ayun benda di punggung: tali di atas bahu, bukan pinggang */
const PIVOT: Record<string, V3> = { bag_messenger: [0, 1.36, 0], bag_backpack: JOINT.bag, bag_cape: [0, 1.38, -0.05], bag_wings: [0, 1.25, -0.1], parcel_back: JOINT.bag };

const M = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** ukuran kepala lama → kepala oval (topi, hiasan rambut) */
const fitHead = (k = 1) => new THREE.Matrix4().makeTranslation(HEAD_C.x, HEAD_C.y, HEAD_C.z).multiply(new THREE.Matrix4().makeScale(0.86 * k, k, 0.95 * k)).multiply(new THREE.Matrix4().makeTranslation(-HEAD_C.x, -HEAD_C.y, -HEAD_C.z));

const G = {
  sphere: new THREE.SphereGeometry(1, 16, 12),
  sphereLo: new THREE.SphereGeometry(1, 10, 7),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 20),
  cone: new THREE.ConeGeometry(1, 1, 12),
  halfSphere: new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2),
};

// ---------- kepala anime parametrik ----------
/** titik bola unit (phi = π/2 menghadap depan/+Z) */
function unitPoint(phi: number, theta: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
}
interface SurfOpts {
  nu: number; nv: number; phi0: number; phi1: number;
  theta: (phi: number, v: number) => number;
  radial: number; deform: boolean;
  /** bentuk wajah lebih ramping */
  fem?: boolean;
  /** tambalan wajah: UV 0–1 di dalam tile + lekuk hidung */
  face?: boolean;
}
/** permukaan parametrik di sekitar kepala (kepala, tambalan wajah, cangkang rambut) */
function headSurface(o: SurfOpts): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const p = new THREE.Vector3(), a = new THREE.Vector3(), bq = new THREE.Vector3(), c = new THREE.Vector3();
  const world = (phi: number, th: number, out: THREE.Vector3) => {
    if (o.deform) headPoint(phi, th, !!o.fem, false, out); else unitPoint(phi, th, out);
    return out.multiplyScalar(o.radial).multiply(HEAD_R).add(HEAD_C);
  };
  const e = 1e-3;
  for (let j = 0; j <= o.nv; j++) {
    for (let i = 0; i <= o.nu; i++) {
      let phi = o.phi0 + ((o.phi1 - o.phi0) * i) / o.nu;
      if (o.face) { const t = (2 * i) / o.nu - 1; phi = (o.phi0 + o.phi1) / 2 + ((o.phi1 - o.phi0) / 2) * Math.sign(t) * Math.abs(t) ** 1.5; } // lebih rapat di hidung
      const v = j / o.nv;
      const th = Math.min(Math.PI - 1e-3, Math.max(1e-3, o.theta(phi, v)));
      world(phi, th, p);
      if (o.face) {
        // bentuk menonjol, tetapi normal tetap halus agar bayangan wajah bersih
        headPoint(phi, th, !!o.fem, true, p).multiplyScalar(o.radial).multiply(HEAD_R).add(HEAD_C);
      }
      else if (o.deform && o.radial === 1) {
        // kepala dasar masuk sedikit di balik tambalan wajah supaya rongga mata tidak tertutup
        const k = smooth01((1.22 - Math.abs(phi - Math.PI / 2)) / 0.3) * smooth01((th - 0.74) / 0.25) * smooth01((2.7 - th) / 0.2);
        p.z -= 0.03 * k;
      }
      pos.push(p.x, p.y, p.z);
      // normal dari turunan numerik (sama persis untuk kepala & tambalan wajah)
      world(phi + e, th, a).sub(world(phi - e, th, c));
      world(phi, th + e, bq).sub(world(phi, th - e, c));
      const n = new THREE.Vector3().crossVectors(bq, a).normalize();
      if (n.dot(c.copy(p).sub(HEAD_C)) < 0) n.negate();
      if (o.deform) {
        // normal bagian depan diratakan ke arah kamera-atas: bayangan toon tidak memotong wajah
        const k = 0.72 * smooth01((n.z + 0.05) / 0.75);
        n.set(n.x * (1 - k * 0.5), n.y * (1 - k) + 0.34 * k, n.z * (1 - k) + 0.9 * k).normalize();
      }
      nor.push(n.x, n.y, n.z);
      if (o.face) {
        headPoint(phi, th, !!o.fem, false, c);
        uv.push(0.5 + c.x * FACE_K, 0.5 + c.y * FACE_K);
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
const headDir = (phi: number, theta: number, r = 1.0) =>
  unitPoint(phi, theta, new THREE.Vector3()).multiplyScalar(r).multiply(HEAD_R).add(HEAD_C);

/** helai rambut: pita meruncing yang memeluk kepala dari (phi0, th0) ke (phi1, th1) */
interface Lock { a: [number, number]; b: [number, number]; w: number; r0?: number; r1?: number; thick?: number; bow?: number; lift?: number }
function lockGeometry(l: Lock): THREE.BufferGeometry {
  const rings: Ring[] = [], ups: V3[] = [], N = 5;
  for (let i = 0; i <= N; i++) {
    const t = i / N, phi = l.a[0] + (l.b[0] - l.a[0]) * t + (l.bow ?? 0) * Math.sin(Math.PI * t), th = l.a[1] + (l.b[1] - l.a[1]) * t;
    const p = headDir(phi, th, (l.r0 ?? 1.04) + ((l.r1 ?? 1.1) - (l.r0 ?? 1.04)) * t + (l.lift ?? 0.03) * Math.sin(Math.PI * t));
    const w = l.w * Math.min(1, 0.55 + t * 1.6) * Math.pow(1 - t, 0.62) + 0.0012;
    rings.push({ p: [p.x, p.y, p.z], w, h: w * (l.thick ?? 0.42) });
    const n = p.clone().sub(HEAD_C).normalize();
    ups.push([n.x, n.y, n.z]);
  }
  const g = sweep(rings, { seg: 6, sub: 1, up: (i) => ups[i] });
  // normal condong ke arah kepala: rambut tampak sebagai satu massa, bukan pecahan kaca
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), n = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    o.fromBufferAttribute(pos, i).sub(HEAD_C).normalize();
    n.fromBufferAttribute(nor, i).lerp(o, 0.68).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}
/** helai bebas (kuncir, rambut panjang): kurva lewat titik-titik */
function strandGeometry(pts: V3[], w: number, thick = 0.6, up: V3 = [0, 0, 1]): THREE.BufferGeometry {
  const n = pts.length - 1;
  return sweep(pts.map((p, i) => { const t = i / n, k = w * Math.min(1, 0.6 + t * 1.8) * Math.pow(1 - t, 0.55) + 0.0015; return { p, w: k, h: k * thick }; }), { seg: 8, sub: 2, up });
}
/** lidah topi melengkung mengikuti dahi */
function brim(len: number): THREE.BufferGeometry {
  const r: Ring[] = [], ups: V3[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10 - 0.5) * 2.1, L = len * Math.pow(Math.max(0, Math.cos(a * 1.42)), 0.55) + 0.004;
    r.push({ p: [Math.sin(a) * (0.212 + L / 2), -0.03 * (1 - Math.cos(a)) * 2 - L * 0.12, Math.cos(a) * (0.214 + L / 2)], w: L / 2 + 0.006, h: 0.0075 });
    ups.push([0, 1, 0]);
  }
  return sweep(r, { seg: 8, sub: 1, up: (i) => ups[i] });
}
/** kotak bersudut tumpul (ransel, tas) */
function softBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const r: Ring[] = [];
  for (const [t, k] of [[-0.5, 0.02], [-0.5, 0.72], [-0.47, 0.88], [-0.4, 0.97], [0, 1], [0.38, 0.97], [0.46, 0.86], [0.5, 0.66], [0.5, 0.02]]) r.push({ p: [0, t * h, 0], w: (w / 2) * k, h: (d / 2) * k });
  return sweep(r, { seg: 20, sub: 1, pow: 4.5 });
}

// ---------- pembagian bobot kulit ----------
type Weights = [bone: string, w: number][];
type WeightFn = (x: number, y: number, z: number) => Weights;
const mix = (a: string, b: string, t: number): Weights => [[a, 1 - t], [b, t]];
/** badan: pinggul → punggung → leher */
export const torsoWeights: WeightFn = (_x, y) => (y > 1.4 ? mix('spine', 'head', smooth01((y - 1.405) / 0.07)) : mix('hips', 'spine', smooth01((y - 0.89) / 0.13)));
export const armWeights = (side: 'L' | 'R', sx: number): WeightFn => (x, y) => {
  const bend = smooth01((ELBOW_Y + 0.055 - y) / 0.11), out = y > 1.27 ? smooth01((Math.abs(x) - (sx - 0.07)) / 0.07) : 1;
  return [['spine', 1 - out], ['arm' + side, out * (1 - bend)], ['fore' + side, out * bend]];
};
export const legWeights = (side: 'L' | 'R'): WeightFn => (_x, y) => {
  const bend = smooth01((KNEE_Y + 0.065 - y) / 0.13), out = smooth01((0.925 - y) / 0.09);
  return [['hips', 1 - out], ['thigh' + side, out * (1 - bend)], ['shin' + side, out * bend]];
};
/** rok & jas panjang: atas ikut pinggul, bawah ikut kedua paha (dan sedikit betis) */
export const skirtWeights: WeightFn = (x, y) => {
  const t = smooth01((0.9 - y) / 0.22) * 0.92, l = smooth01((x + 0.13) / 0.26), k = smooth01((0.5 - y) / 0.12) * 0.85;
  return [['hips', 1 - t], ['thighL', t * l * (1 - k)], ['thighR', t * (1 - l) * (1 - k)], [l > 0.5 ? 'shinL' : 'shinR', t * k]];
};
/** rambut: makin jauh dari kulit kepala makin lentur */
export const hairWeights: WeightFn = (_x, y, z) => mix('head', 'hair', smooth01((1.7 - y) / 0.32) * smooth01((0.1 - z) / 0.16));

interface Acc { pos: number[]; nor: number[]; onr: number[]; uv: number[]; ink: number[]; si: number[]; sw: number[]; idx: number[] }
interface PartOpts { outline?: number; slot?: string; face?: 'eyes' | 'mouth'; weight?: WeightFn; /** bahan: 0 kulit (tanpa garis tinta), 1 kain, 2 rambut, 3 karet & plastik, 4 logam */ ink?: number }

export class CharacterBuilder {
  private a: Acc = { pos: [], nor: [], onr: [], uv: [], ink: [], si: [], sw: [], idx: [] };
  private faceIdx: number[] = [];
  private faceBase: number[] = [];
  private faceLower: number[] = [];
  private faceStart = -1;
  slots: Record<string, [number, number][]> = {};
  boneIndex: Record<string, number> = {};
  boneNames: string[] = [];
  /** transformasi tambahan (dipakai untuk menyesuaikan topi ke kepala baru) */
  pre: THREE.Matrix4 | null = null;

  /** `skin` = warna kulit; bagian berwarna ini tidak diberi garis tinta dalam */
  constructor(extras = false, private skin = '', private hair = '') {
    this.boneNames = [...BONES, ...Object.keys(SOFT), ...(extras ? Object.keys(EXTRA) : [])];
    this.boneNames.forEach((n, i) => (this.boneIndex[n] = i));
  }

  part(geo: THREE.BufferGeometry, color: string | null, m: THREE.Matrix4 | null, bone: string, opts: PartOpts = {}): void {
    const g = geo.clone();
    if (m) g.applyMatrix4(m);
    if (this.pre) g.applyMatrix4(this.pre);
    const outline = opts.outline ?? 1, smooth = !!g.userData.smooth || outline === 0;
    if (!smooth) computeOutlineNormals(g, outline);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const onr = smooth ? nor : g.getAttribute('outlineNormal'), k = smooth ? outline : 1;
    const guv = g.getAttribute('uv');
    const base = this.a.pos.length / 3;
    const [u, v] = color ? palette.uv(color) : [0, 0];
    const ink = opts.ink ?? (opts.face || color === this.skin ? 0 : color === this.hair ? 2 : 1);
    if (opts.face && this.faceStart < 0) this.faceStart = base;
    for (let i = 0; i < pos.count; i++) {
      this.a.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.a.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      this.a.onr.push(onr.getX(i) * k, onr.getY(i) * k, onr.getZ(i) * k);
      this.a.uv.push(u, v);
      this.a.ink.push(ink);
      if (opts.face) { this.faceBase.push(guv.getX(i), guv.getY(i)); this.faceLower.push(opts.face === 'mouth' ? 1 : 0); }
      const w = opts.weight?.(pos.getX(i), pos.getY(i), pos.getZ(i)) ?? [[bone, 1]];
      for (let j = 0; j < 4; j++) { this.a.si.push(w[j] ? this.boneIndex[w[j][0]] : 0); this.a.sw.push(w[j]?.[1] ?? 0); }
    }
    const target = opts.face ? this.faceIdx : this.a.idx;
    const index = g.getIndex();
    if (index) for (let i = 0; i < index.count; i++) target.push(base + index.getX(i));
    else for (let i = 0; i < pos.count; i++) target.push(base + i);
    if (opts.slot) (this.slots[opts.slot] ??= []).push([base, pos.count]);
    g.dispose();
  }

  /** bagian dari model .glb yang sudah berbobot; `names` = nama tulang di berkas asalnya */
  skinned(geo: THREE.BufferGeometry, color: string | null, names: string[], opts: PartOpts = {}): void {
    const si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight');
    const rows: Weights[] = [];
    for (let i = 0; i < si.count; i++) {
      const r: Weights = [];
      for (let j = 0; j < 4; j++) {
        const w = sw.getComponent(i, j), n = names[si.getComponent(i, j)];
        // ujung lengan (handL/R) tidak ada di rig game: ikut lengan bawah
        if (w > 0) r.push([this.boneIndex[n] !== undefined ? n : 'fore' + n.slice(-1), w]);
      }
      rows.push(r);
    }
    const g = geo.clone();
    g.userData.smooth = true; // garis tepi memakai normal model
    let k = 0;
    this.part(g, color, null, 'root', { ...opts, weight: () => rows[k++] });
    g.dispose();
  }

  get face(): FaceRange {
    return { start: this.faceStart, count: this.faceLower.length, base: new Float32Array(this.faceBase), lower: new Uint8Array(this.faceLower) };
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.a.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.a.nor, 3));
    g.setAttribute('outlineNormal', new THREE.Float32BufferAttribute(this.a.onr, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.a.uv, 2));
    g.setAttribute('ink', new THREE.Uint8BufferAttribute(this.a.ink, 1));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.a.si, 4));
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
      b.part(G.halfSphere, color, M(0, 1.64, -0.005, 0.226, 0.24, 0.23), bone, o);
      b.part(brim(0.13), color, M(0, 1.678, 0, 1, 1, 1, 0.06), bone, o);
      b.part(G.sphereLo, color, M(0, 1.88, -0.005, 0.018, 0.012, 0.018), bone, { ...o, outline: 0 });
      break;
    case 'police':
      b.part(G.cyl, color, M(0, 1.77, 0, 0.215, 0.12, 0.215), bone, o);
      b.part(G.cyl, color, M(0, 1.84, 0.01, 0.25, 0.05, 0.25), bone, o);
      b.part(brim(0.1), '#1b1b22', M(0, 1.735, 0, 0.98, 1, 0.98, 0.1), bone);
      b.part(G.box, '#e9c46a', M(0, 1.78, 0.215, 0.06, 0.06, 0.01), bone, { outline: 0 });
      break;
    case 'captain':
      b.part(G.cyl, '#ffffff', M(0, 1.77, 0, 0.215, 0.12, 0.215), bone, o);
      b.part(G.cyl, '#ffffff', M(0, 1.84, 0.01, 0.25, 0.05, 0.25), bone, o);
      b.part(G.cyl, '#1d3557', M(0, 1.735, 0, 0.222, 0.04, 0.222), bone, o);
      b.part(brim(0.1), '#1b1b22', M(0, 1.735, 0, 0.98, 1, 0.98, 0.1), bone, o);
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
      b.part(G.cyl, '#ffffff', M(0, 1.83, 0, 0.208, 0.24, 0.212), bone, o);
      b.part(G.sphere, '#ffffff', M(0, 1.98, 0, 0.245, 0.12, 0.245), bone, o);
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
  /** warna slot yang sedang dipakai; dipasang ulang saat geometri diganti model .glb */
  colors: Record<string, string>;
  look: Look;
  face: FaceRig;
  disposed?: boolean;
}

/** rambut anime: cangkang dengan garis rambut halus + helai-helai yang memeluk kepala */
function addHair(b: CharacterBuilder, look: Look, hatted = false) {
  const H = look.hair, F = Math.PI / 2; // F = arah depan
  const style = look.hairStyle;
  const lite = lighten(H, 0.035), w = { weight: hairWeights };
  const shellOf = (front: number, side: number, back: number, radial: number) =>
    b.part(headSurface({ nu: 36, nv: 10, phi0: 0, phi1: Math.PI * 2, theta: hairline(front, side, back, 0, 9), radial, deform: false }), H, null, 'head', w);
  const lock = (l: Lock, c = H) => b.part(lockGeometry(l), c, null, 'head', w);
  const fem = ['long', 'bun', 'ponytail', 'pigtails'].includes(style);
  const r = hatted ? 1.015 : 1.055;
  if (style === 'shaggy') shellOf(0.95, 1.5, 2.1, r);
  else if (fem) shellOf(0.86, 1.5, 2.12, r);
  else shellOf(0.84, 1.36, 1.98, r);

  // poni: disisir dari belahan rambut ke samping
  const bangs: Lock[] = [];
  const top = hatted ? 1.0 : 0.34;
  if (style === 'shaggy') for (const [a, th, w0, d] of [[-0.95, 1.4, 0.05, -0.2], [-0.62, 1.32, 0.06, -0.16], [-0.3, 1.38, 0.066, -0.06], [0.04, 1.28, 0.062, 0.05], [0.36, 1.36, 0.064, 0.14], [0.68, 1.3, 0.058, 0.2], [0.98, 1.42, 0.05, 0.2]])
    bangs.push({ a: [F + a * 0.55, top], b: [F + a + d, th], w: w0, r0: 1.03, r1: 1.1, lift: 0.05, bow: d * 0.4 });
  else if (fem && style !== 'pigtails') for (const [a, d, th, w0] of [[0.1, 0.62, 1.12, 0.06], [0.16, 0.98, 1.34, 0.058], [0.06, 0.3, 0.98, 0.05], [-0.02, -0.42, 1.06, 0.058], [-0.06, -0.86, 1.3, 0.06], [-0.12, -1.12, 1.46, 0.052]])
    bangs.push({ a: [F + a, top - 0.04], b: [F + d, th], w: w0, r0: 1.03, r1: 1.08, lift: 0.05, bow: (d - a) * 0.22 });
  else if (style === 'pigtails') for (const a of [-0.8, -0.48, -0.16, 0.16, 0.48, 0.8])
    bangs.push({ a: [F + a * 0.6, top], b: [F + a, 1.2 + Math.abs(a) * 0.12], w: 0.054, r0: 1.03, r1: 1.075, lift: 0.04 });
  else for (const [a, d, th, w0] of [[-0.55, 0.16, 1.02, 0.052], [-0.28, 0.2, 1.06, 0.056], [0, 0.24, 1.04, 0.058], [0.3, 0.24, 1.08, 0.055], [0.6, 0.26, 1.16, 0.05], [-0.85, 0.06, 1.18, 0.046]])
    bangs.push({ a: [F + a * 0.8, top], b: [F + a + d, th], w: w0, r0: 1.03, r1: style === 'spiky' ? 1.13 : 1.07, lift: 0.06, bow: d * 0.35 });
  bangs.forEach((l, i) => lock(hatted ? { ...l, r0: 0.99, r1: 1.05, lift: 0.01, w: l.w * 0.8, b: [l.b[0], Math.max(l.b[1], 1.22)] } : l, i % 3 === 1 ? lite : H));

  // samping & tengkuk
  for (const s of [-1, 1]) {
    lock({ a: [F + s * 1.15, 0.8], b: [F + s * 1.3, fem ? 2.05 : 1.72], w: fem ? 0.04 : 0.036, r0: 1.02, r1: fem ? 1.08 : 1.03, lift: 0.03 });
    lock({ a: [F + s * 1.5, 0.75], b: [F + s * 1.72, fem ? 2.0 : 1.75], w: 0.052, r1: 1.05 });
    lock({ a: [F + s * 1.95, 0.7], b: [F + s * 2.12, 2.02], w: 0.062, r1: 1.05 });
    lock({ a: [F + s * 2.45, 0.65], b: [F + s * 2.55, 2.18], w: 0.066, r1: 1.05 }, lite);
    lock({ a: [F + s * 2.95, 0.6], b: [F + s * 2.92, 2.26], w: 0.066, r1: 1.05 });
  }
  if (!hatted && style === 'spiky') {
    // rambut berdiri: jumput melengkung ke atas-belakang
    for (const [p, th, len, w0] of [[0, 0.62, 0.15, 0.052], [0.5, 0.6, 0.14, 0.05], [-0.5, 0.6, 0.15, 0.05], [0.25, 0.3, 0.16, 0.055], [-0.3, 0.28, 0.17, 0.055], [1.1, 0.7, 0.12, 0.048], [-1.1, 0.7, 0.12, 0.048], [1.8, 0.45, 0.14, 0.052], [-1.8, 0.45, 0.14, 0.052], [3.1, 0.5, 0.14, 0.055], [2.5, 0.8, 0.12, 0.05], [-2.5, 0.8, 0.12, 0.05]]) {
      const a = headDir(F + p, th, 0.98), n = a.clone().sub(HEAD_C).normalize(), at = (k: number, up: number): V3 => [a.x + n.x * len * k, a.y + n.y * len * k + up * len, a.z + n.z * len * k];
      b.part(strandGeometry([a.toArray() as V3, at(0.45, 0.06), at(0.85, 0.3)], w0, 0.6, [n.x, 0.2, n.z + 0.01]), Math.abs(p) === 0.5 ? lite : H, null, 'head', w);
    }
  } else if (!hatted && !fem) {
    // jambul di ubun-ubun: pendek rapi, spiky berdiri, shaggy acak
    const up = style === 'shaggy' ? 0.13 : 0.075;
    for (const [p, th, d, w0] of [[0, 0.5, 0.25, 0.062], [0.75, 0.55, 0.35, 0.058], [-0.75, 0.55, -0.1, 0.058], [1.6, 0.6, 0.4, 0.058], [-1.6, 0.6, -0.2, 0.058], [2.5, 0.6, 0.3, 0.062], [-2.5, 0.6, -0.3, 0.062], [3.1, 0.35, 0.2, 0.06], [0.3, 0.12, 0.5, 0.06]])
      lock({ a: [F + p, Math.max(0.05, th - 0.35)], b: [F + p + d, th + 0.42], w: w0, r0: 1.0, r1: 1.05 + up, lift: up * 0.35, thick: 0.55 }, p > 0.5 && p < 2 ? lite : H);
  }
  b.pre = fitHead();
  const S = (pts: V3[], w0: number, thick = 0.6, c = H) => b.part(strandGeometry(pts, w0, thick), c, null, 'head', w);
  if (style === 'long') {
    for (let k = -3; k <= 3; k++) {
      const a = k * 0.42, x = Math.sin(a) * 0.19, z = -Math.cos(a) * 0.185;
      S([[x * 0.9, 1.66, z * 0.95], [x * 1.12, 1.52, z * 1.06], [x * 1.05, 1.36, z * 0.98 - 0.02], [x * 1.0 + k * 0.004, 1.2 + Math.abs(k) * 0.012, z * 0.8 - 0.045], [x * 0.85, 1.1 + Math.abs(k) * 0.02, z * 0.75 - 0.04]], 0.066, 0.5, k % 3 === 1 ? lite : H);
    }
  }
  if (style === 'bun') { b.part(G.sphere, H, M(0, 1.85, -0.1, 0.082, 0.074, 0.08), 'head'); b.part(new THREE.TorusGeometry(0.05, 0.014, 6, 16), look.trim ?? lighten(H, 0.3), M(0, 1.8, -0.08, 1.2, 1.2, 1, 1.1), 'head', { outline: 0 }); }
  if (style === 'ponytail') {
    b.part(new THREE.TorusGeometry(0.034, 0.015, 6, 14), look.trim ?? '#d9566b', M(0, 1.735, -0.225, 1, 1, 1, 0.9), 'head', { outline: 0 });
    S([[0, 1.745, -0.19], [0, 1.74, -0.275], [0.004, 1.62, -0.33], [0.01, 1.46, -0.31], [0.018, 1.3, -0.27]], 0.066, 0.85);
    S([[0.02, 1.74, -0.2], [0.034, 1.7, -0.28], [0.05, 1.56, -0.31], [0.052, 1.4, -0.28]], 0.038, 0.8, lite);
  }
  if (style === 'pigtails') for (const s of [-1, 1]) {
    b.part(new THREE.TorusGeometry(0.03, 0.014, 6, 14), look.trim ?? '#e8505b', M(s * 0.212, 1.7, -0.06, 1, 1, 1, 0, Math.PI / 2, 0), 'head', { outline: 0 });
    S([[s * 0.18, 1.7, -0.055], [s * 0.27, 1.69, -0.065], [s * 0.315, 1.58, -0.075], [s * 0.3, 1.45, -0.07], [s * 0.27, 1.35, -0.06]], 0.056, 0.85);
  }
  b.pre = null;
}

/** bentuk badan: [y, setengah lebar, setengah tebal, geser z] */
const BODY: Record<'m' | 'f' | 'k', [number, number, number, number?][]> = {
  m: [[0.84, 0.158, 0.108], [0.9, 0.16, 0.11], [0.98, 0.157, 0.107, 0.002], [1.08, 0.168, 0.112, 0.004], [1.19, 0.186, 0.12, 0.006], [1.275, 0.19, 0.113, 0.002], [1.335, 0.176, 0.096, -0.004], [1.378, 0.126, 0.076, -0.008], [1.41, 0.064, 0.058, -0.008], [1.45, 0.064, 0.062, -0.006], [1.5, 0.076, 0.074, -0.004]],
  f: [[0.84, 0.162, 0.114], [0.9, 0.156, 0.11], [0.98, 0.136, 0.098, 0.002], [1.06, 0.137, 0.099, 0.006], [1.17, 0.156, 0.12, 0.016], [1.25, 0.162, 0.113, 0.01], [1.325, 0.144, 0.088, -0.002], [1.372, 0.095, 0.068, -0.007], [1.408, 0.054, 0.05, -0.008], [1.45, 0.054, 0.053, -0.006], [1.5, 0.064, 0.064, -0.004]],
  k: [[0.84, 0.145, 0.112], [0.9, 0.148, 0.114, 0.004], [0.98, 0.146, 0.114, 0.006], [1.08, 0.148, 0.11, 0.004], [1.19, 0.155, 0.108, 0.002], [1.275, 0.156, 0.102], [1.335, 0.138, 0.088, -0.004], [1.378, 0.092, 0.068, -0.007], [1.41, 0.054, 0.052, -0.007], [1.45, 0.052, 0.051, -0.005], [1.5, 0.058, 0.058, -0.004]],
};
const isFem = (l: Look) => !!(l.skirt || l.hijab || ['bun', 'long', 'ponytail', 'pigtails'].includes(l.hairStyle));
const isKid = (l: Look) => (l.width ?? 1) <= 0.9 || (l.scale ?? 1) < 0.86;
export const shoulderX = (l: Look) => (isKid(l) ? 0.155 : isFem(l) ? 0.16 : 0.186) * (1 + ((l.width ?? 1) - 1) * 0.6);

/** tabung badan dari profil, `off` = kelonggaran kain */
function tube(pr: Profile, y0: number, y1: number, off: number, n = 12, seg = 28): THREE.BufferGeometry {
  const r: Ring[] = [];
  for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * (1 - (1 - i / n) ** 1.6), q = pr(y); r.push({ p: [0, y, q.z], w: q.w + off, h: q.h + off }); }
  return sweep(r, { seg, sub: 1, pow: 2.25 });
}

function addClothes(b: CharacterBuilder, look: Look, pr: Profile, sx: number) {
  const S = look.skin, T = look.top, st = look.topStyle, wd = look.width ?? 1;
  const trim = look.trim ?? '#f1ece0', torso = { weight: torsoWeights };
  const loose = { tshirt: 0.008, shirt: 0.008, hoodie: 0.018, jacket: 0.014, suit: 0.012, coat: 0.014, raincoat: 0.018 }[st];
  const flat = (geo: THREE.BufferGeometry, c: string, slot?: string, weight: WeightFn = torsoWeights) => b.part(geo, c, null, 'spine', { outline: 0, slot, weight });
  const front = (y0: number, y1: number, a: number, c: string, off: number, slot?: string, phi0 = 0) => flat(shell(pr, y0, y1, () => [phi0 - a, phi0 + a], loose + off + 0.0035, 4, 20), c, slot);

  // leher (kulit) lalu baju dalam satu tabung utuh dari pinggul sampai kerah
  b.part(tube(pr, 1.33, 1.5, -0.002, 6, 16), S, null, 'spine', torso);
  b.part(tube(pr, 0.862, st === 'tshirt' ? 1.392 : 1.402, loose, 20), T, null, 'spine', { ...torso, slot: 'top' });
  const ringAt = (y: number, off: number, tubeR: number, c: string, slot?: string) => {
    const q = pr(y);
    b.part(new THREE.TorusGeometry(1, tubeR / q.w, 8, 22), c, M(0, y, q.z, q.w + off, q.h + off, q.w, Math.PI / 2), 'spine', { outline: 0, slot, weight: torsoWeights });
  };

  // motif baju
  if (look.pattern?.type === 'stripes') for (const y of [0.94, 1.02, 1.1, 1.18, 1.26]) flat(tube(pr, y, y + 0.028, loose + 0.0025, 2, 24), look.pattern.color);
  else if (look.pattern) for (let r = 0; r < 6; r++) for (let k = 0; k < 9; k++) {
    const y = 0.93 + r * 0.066, phi = ((k + (r % 2) * 0.5) / 9) * Math.PI * 2, d = look.pattern.type === 'batik' ? 0.019 : 0.011;
    const p = onProfile(pr, y, phi, loose + 0.003), n = p.clone().setY(0).normalize();
    b.part(new THREE.CircleGeometry(d, look.pattern.type === 'batik' ? 4 : 10), look.pattern.color, M(p.x, p.y, p.z, 0.8, 1.15, 1, 0, Math.atan2(n.x, n.z), 0), 'spine', { outline: 0, weight: torsoWeights, ink: 1 });
  }

  // jas / jaket terbuka: kemeja dalam + kerah lipat
  const open = st === 'suit' || st === 'coat';
  if (open) {
    const v = (t: number) => 0.62 * Math.pow(1 - t, 0.8) + 0.02;
    flat(shell(pr, 1.1, 1.4, (t) => [-v(t), v(t)], loose + 0.009, 10, 18), st === 'coat' ? trim : '#f6f3ea');
    for (const s of [-1, 1]) flat(shell(pr, 1.1, 1.385, (t) => { const a = v(t) * s, c = s * (v(t) + 0.36 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) + 0.02); return s > 0 ? [a, c] : [c, a]; }, loose + 0.0145, 5, 18), darken(T, 0.14), 'top-');
    for (const y of [1.05, 0.98]) { const p = onProfile(pr, y, 0.05, loose + 0.008); b.part(G.sphereLo, '#2b2a33', M(p.x, p.y, p.z, 0.011, 0.011, 0.006), 'spine', { outline: 0 }); }
    front(0.87, 1.09, 0.012, darken(T, 0.3), 0.003);
  }
  if (look.tie) {
    const w = (t: number) => (t < 0.12 ? 0.13 - t * 0.5 : 0.09 + t * 0.12);
    flat(shell(pr, open ? 1.1 : 1.02, 1.385, (t) => [-w(t), w(t)], loose + 0.014, 4, 16), look.tie);
  }
  if (st === 'jacket' || st === 'raincoat') {
    front(0.872, 1.375, 0.05, trim, 0.004, 'trim');
    if (st === 'jacket') { flat(tube(pr, 0.862, 0.905, loose + 0.004, 2), darken(T, 0.14), 'top-'); for (const s of [-1, 1]) front(0.97, 1.03, 0.012, darken(T, 0.34), 0.004, undefined, s * 0.72); }
    else for (const y of [0.95, 1.07, 1.19]) { const p = onProfile(pr, y, 0.16, loose + 0.004); b.part(G.sphereLo, darken(T, 0.35), M(p.x, p.y, p.z, 0.012, 0.012, 0.007), 'spine', { outline: 0 }); }
  }
  if (st === 'shirt' && !look.apron) {
    front(0.866, 1.37, 0.055, lighten(T, 0.12), 0.002);
    for (let k = 0; k < 5; k++) { const p = onProfile(pr, 0.93 + k * 0.095, 0, loose + 0.007); b.part(G.sphereLo, trim, M(p.x, p.y, p.z, 0.008, 0.008, 0.005), 'spine', { outline: 0 }); }
    front(1.17, 1.25, 0.2, darken(T, 0.08), 0.003, undefined, 0.62);
  }
  // kerah
  if (st === 'tshirt') ringAt(1.392, 0.004, 0.011, trim);
  else if (st === 'shirt' || st === 'jacket' || open) {
    const cp = profile([[1.36, 0.085, 0.078, -0.004], [1.395, 0.074, 0.07, -0.004], [1.435, 0.062, 0.062, -0.004]]);
    b.part(shell(cp, 1.365, 1.436, (t) => [0.16 + t * 0.34, Math.PI * 2 - 0.16 - t * 0.34], (_u, v) => 0.004 + v * 0.026 * wd, 22, 4, 2), st === 'coat' || st === 'suit' ? '#f6f3ea' : T, null, 'spine', { ...torso, slot: open ? undefined : 'top', outline: 0 });
  }
  if (st === 'hoodie' || st === 'raincoat') {
    // tudung terlipat: melingkar dari dada, naik ke bahu, menggantung di punggung
    const pts: [number, number, number, number, number][] = [[-0.012, 1.31, 0.118, 0.016, 0.012], [-0.062, 1.355, 0.098, 0.03, 0.022], [-0.112, 1.392, 0.03, 0.036, 0.026], [-0.102, 1.402, -0.062, 0.05, 0.036], [0, 1.385, -0.12, 0.074, 0.046], [0.102, 1.402, -0.062, 0.05, 0.036], [0.112, 1.392, 0.03, 0.036, 0.026], [0.062, 1.355, 0.098, 0.03, 0.022], [0.012, 1.31, 0.118, 0.016, 0.012]];
    b.part(sweep(pts.map(([x, y, z, w, h]) => ({ p: [x * (0.9 + 0.1 * wd), y, z] as V3, w: h, h: w })), { seg: 12, sub: 3, up: [0, 1, 0] }), T, null, 'spine', { slot: 'top', weight: (_x, y) => mix('spine', 'head', 0.12 * smooth01((y - 1.36) / 0.05)) });
  }
  if (st === 'hoodie') {
    for (const s of [-1, 1]) {
      const at = (y: number, x: number): V3 => { const p = onProfile(pr, y, x * s, loose + 0.01); return [p.x, p.y, p.z]; };
      b.part(sweep([{ p: at(1.32, 0.24), w: 0.006, h: 0.006 }, { p: at(1.24, 0.28), w: 0.006, h: 0.006 }, { p: at(1.165, 0.26), w: 0.006, h: 0.006 }], { seg: 6, sub: 2 }), trim, null, 'spine', { outline: 0, slot: 'trim', weight: torsoWeights });
      const e = at(1.155, 0.26);
      b.part(G.sphereLo, '#c9c3b5', M(e[0], e[1], e[2], 0.0085, 0.016, 0.0085), 'spine', { outline: 0 });
    }
    const pk = (t: number) => 0.52 + 0.4 * smooth01(t * 1.6);
    flat(shell(pr, 0.925, 1.06, (t) => [-pk(t), pk(t)], loose + 0.012, 10, 5), darken(T, 0.14), 'top-');
    b.part(tube(pr, 0.856, 0.905, loose + 0.002, 3), darken(T, 0.14), null, 'spine', { slot: 'top-', ...torso });
  }
  if (st === 'suit' || st === 'coat' || st === 'raincoat') {
    // bagian bawah jas, melebar lembut dan ikut ayunan paha
    const end = st === 'suit' ? 0.74 : 0.56, q = pr(0.9), n = 7, r: Ring[] = [];
    for (let i = 0; i <= n; i++) { const t = i / n; r.push({ p: [0, 0.93 + (end - 0.93) * t, q.z], w: q.w + loose + 0.005 + t * (st === 'suit' ? 0.02 : 0.055), h: q.h + loose + 0.005 + t * (st === 'suit' ? 0.02 : 0.06) }); }
    const z = r[n]; r.push({ p: [z.p[0], z.p[1] + 0.012, z.p[2]], w: z.w * 0.4, h: z.h * 0.4 }); // tutup bagian dalam
    b.part(sweep(r, { seg: 24, sub: 1, pow: 2.2 }), T, null, 'hips', { slot: 'top', weight: skirtWeights });
  }
  if (look.apron) {
    const a = look.apron, w = (t: number) => (t < 0.32 ? 0.5 + t * 0.4 : 0.95 + 0.1 * t);
    b.part(shell(pr, 0.9, 1.29, (t) => [-w(t), w(t)], loose + 0.009, 12, 12), a, null, 'spine', { ...torso, outline: 0 });
    const low = profile([[0.5, 0.235, 0.2, 0.01], [0.7, 0.205, 0.165, 0.01], [0.84, 0.176, 0.132], [0.93, pr(0.93).w, pr(0.93).h, 0]]);
    b.part(shell(low, 0.52, 0.93, () => [-1.0, 1.0], 0.022, 12, 8), a, null, 'hips', { weight: skirtWeights, outline: 0 });
    flat(tube(pr, 0.925, 0.957, loose + 0.021, 2), darken(a, 0.18));
    b.part(shell(low, 0.7, 0.82, () => [-0.42, 0.42], 0.027, 6, 3), darken(a, 0.1), null, 'hips', { weight: skirtWeights, outline: 0 });
    for (const s of [-1, 1]) { const p = onProfile(pr, 1.285, 0.46 * s, loose + 0.008); b.part(sweep([{ p: [p.x, p.y, p.z], w: 0.011, h: 0.004 }, { p: [s * 0.088, 1.375, 0.045], w: 0.011, h: 0.004 }, { p: [s * 0.08, 1.4, -0.03], w: 0.011, h: 0.004 }], { seg: 6, sub: 2 }), a, null, 'spine', { outline: 0 }); }
  }
  if (look.scarf) {
    const c = look.scarf;
    b.part(new THREE.TorusGeometry(0.076, 0.034, 10, 22), c, M(0, 1.402, -0.002, 1.12, 1.06, 1, Math.PI / 2 - 0.12), 'spine');
    b.part(sweep([{ p: [0.045, 1.385, 0.09], w: 0.026, h: 0.016 }, { p: [0.062, 1.3, 0.145], w: 0.034, h: 0.012 }, { p: [0.066, 1.2, 0.15], w: 0.036, h: 0.01 }, { p: [0.068, 1.12, 0.146], w: 0.034, h: 0.008 }], { seg: 10, sub: 2 }), c, null, 'spine');
    b.part(G.box, darken(c, 0.25), M(0.068, 1.135, 0.148, 0.07, 0.016, 0.02), 'spine', { outline: 0 });
  }

  // ---------- lengan: satu tabung menerus dari dalam bahu sampai pergelangan ----------
  const kid = isKid(look), fem = isFem(look), k = kid ? 0.88 : fem ? 0.87 : 1;
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1, x = s * sx, w = { weight: armWeights(side, sx) };
    const arm = (add: number, y1: number, end = 0): Ring[] => {
      const rows: [number, number, number][] = [[SHOULDER_Y - 0.03, 0.06, 0.062], [1.25, 0.055, 0.057], [1.17, 0.049, 0.05], [ELBOW_Y + 0.03, 0.045, 0.045], [ELBOW_Y - 0.02, 0.045, 0.046], [1.0, 0.045, 0.045], [0.92, 0.039, 0.038], [0.852, 0.032, 0.03]];
      const r: Ring[] = dome(x, SHOULDER_Y - 0.03, 0, (0.061 + add) * k, (0.063 + add) * k, true, 0.03);
      r.forEach((c, i) => { c.p[0] -= s * [0.046, 0.026, 0.009][i]; }); // puncak bahu condong ke leher
      for (const [y, a, c] of rows) if (y > y1) r.push({ p: [x + s * 0.004, y, y < ELBOW_Y ? (ELBOW_Y - y) * 0.05 : 0], w: (a + add) * k, h: (c + add) * k });
      const l = r[r.length - 1];
      r.push({ p: [l.p[0], y1, l.p[2]], w: l.w - end, h: l.h - end });
      return r;
    };
    if (st === 'tshirt') {
      b.part(sweep(arm(0, 0.845), { seg: 12, sub: 2 }), S, null, 'arm' + side, w);
      b.part(sweep(arm(0.011, 1.165), { seg: 14, sub: 2 }), T, null, 'arm' + side, { ...w, slot: 'top' });
      b.part(new THREE.TorusGeometry(1, 0.1, 6, 16), look.trim ?? darken(T, 0.14), M(x + s * 0.004, 1.168, 0, 0.0605 * k, 0.0615 * k, 0.06, Math.PI / 2), 'arm' + side, { outline: 0 });
    } else {
      const puff = { hoodie: 0.013, jacket: 0.011, raincoat: 0.014, coat: 0.01, suit: 0.007, shirt: 0.006 }[st];
      b.part(sweep(arm(puff, 0.868, 0.002), { seg: 14, sub: 2 }), T, null, 'arm' + side, { ...w, slot: 'top' });
      const cw = (0.0345 + puff) * k;
      b.part(sweep([{ p: [x + s * 0.004, 0.888, 0.009], w: cw + 0.001, h: cw }, { p: [x + s * 0.004, 0.882, 0.009], w: cw + 0.005, h: cw + 0.004 }, { p: [x + s * 0.004, 0.858, 0.01], w: cw + 0.003, h: cw + 0.002 }, { p: [x + s * 0.004, 0.852, 0.01], w: cw * 0.6, h: cw * 0.6 }], { seg: 14, sub: 1 }), st === 'suit' ? '#f6f3ea' : darken(T, 0.14), null, 'fore' + side, { outline: 0, slot: st === 'suit' ? undefined : 'top-' });
    }
    // tangan: telapak, empat jari menekuk santai, ibu jari
    const hx = x + s * 0.004, hz = 0.011, q = kid ? 0.92 : 1.04;
    const H = (p: V3): V3 => [hx + s * p[0] * q, 0.862 + p[1] * q, hz + p[2] * q];
    b.part(sweep([{ p: H([0, 0.012, 0]), w: 0.022 * q, h: 0.024 * q }, { p: H([0, -0.014, 0.001]), w: 0.019 * q, h: 0.029 * q }, { p: H([-0.002, -0.044, 0.002]), w: 0.017 * q, h: 0.035 * q }, { p: H([-0.004, -0.068, 0.002]), w: 0.014 * q, h: 0.032 * q }, { p: H([-0.005, -0.078, 0.002]), w: 0.004, h: 0.02 * q }], { seg: 10, sub: 1 }), S, null, 'fore' + side);
    for (const [z, l] of [[0.026, 0.05], [0.009, 0.057], [-0.008, 0.054], [-0.024, 0.043]])
      b.part(sweep([{ p: H([-0.003, -0.062, z]), w: 0.0092 * q, h: 0.0095 * q }, { p: H([-0.006, -0.066 - l * 0.45, z * 1.02]), w: 0.0088 * q, h: 0.009 * q }, { p: H([-0.014, -0.066 - l * 0.85, z * 0.98]), w: 0.0076 * q, h: 0.008 * q }, { p: H([-0.019, -0.066 - l, z * 0.96]), w: 0.002, h: 0.002 }], { seg: 6, sub: 1 }), S, null, 'fore' + side, { outline: 0.6 });
    b.part(sweep([{ p: H([-0.004, -0.014, 0.02]), w: 0.011 * q, h: 0.012 * q }, { p: H([-0.012, -0.036, 0.04]), w: 0.0105 * q, h: 0.011 * q }, { p: H([-0.019, -0.06, 0.047]), w: 0.0085 * q, h: 0.009 * q }, { p: H([-0.022, -0.074, 0.046]), w: 0.002, h: 0.002 }], { seg: 6, sub: 1 }), S, null, 'fore' + side, { outline: 0.6 });
  }
}

function addLegs(b: CharacterBuilder, look: Look) {
  const B = look.bottom, wd = look.width ?? 1, fem = isFem(look), kid = isKid(look), g = 1 + (wd - 1) * 0.6;
  const w0 = (kid ? 0.142 : 0.156) * g, h0 = (fem ? 0.113 : 0.107) * g;
  // pinggul
  b.part(sweep([{ p: [0, 0.735, 0], w: 0.05, h: 0.06 }, { p: [0, 0.752, -0.002], w: w0 * 0.72, h: h0 * 0.84 }, { p: [0, 0.79, -0.004], w: w0 * 0.98, h: h0 }, { p: [0, 0.85, -0.003], w: w0 * 0.98, h: h0 * 0.98 }, { p: [0, 0.91, 0], w: w0 * 0.9, h: h0 * 0.9 }, { p: [0, 0.95, 0], w: w0 * 0.88, h: h0 * 0.86 }], { seg: 20, sub: 2, pow: 2.2 }), B, null, 'hips', { slot: 'bottom' });
  const long = !!look.skirt && (!!look.hijab || new THREE.Color(look.hair).r > 0.5);
  if (look.skirt) {
    const hem = long ? 0.13 : 0.44, top: V3 = [0, 0.95, 0], n = 10, r: Ring[] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, f = Math.pow(t, 1.1); r.push({ p: [0, top[1] + (hem - top[1]) * t, 0], w: w0 * 0.92 + f * (long ? 0.09 : 0.115), h: h0 * 0.92 + f * (long ? 0.1 : 0.115) }); }
    const z = r[n]; r.push({ p: [0, hem + 0.012, 0], w: z.w * 0.4, h: z.h * 0.4 });
    b.part(sweep(r, { seg: 40, sub: 1, shape: (p, a, t) => { const k = 1 + 0.045 * Math.cos(a * 10) * smooth01(t * 1.2); p.x *= k; p.z *= k; } }), B, null, 'hips', { slot: 'bottom', weight: skirtWeights });
  }
  const bare = !!look.skirt && !long;
  for (const side of ['L', 'R'] as const) {
    const x = side === 'L' ? HIP_X : -HIP_X, s = Math.sign(x), bone = 'shin' + side, w = legWeights(side);
    const leg = (add: number, y1: number, rows: [number, number, number, number][]): Ring[] => [
      ...dome(x, 0.83, 0, (0.082 + add) * g, (0.088 + add) * g, true, 0.07),
      ...rows.filter(([y]) => y > y1).map(([y, a, c, z]) => ({ p: [x * (0.9 + 0.1 * Math.min(1, y / 0.8)), y, z] as V3, w: (a + add) * g, h: (c + add) * g })),
    ];
    const skinRows: [number, number, number, number][] = [[0.83, 0.082, 0.088, 0], [0.7, 0.075, 0.082, 0.002], [0.58, 0.064, 0.068, 0.002], [0.49, 0.054, 0.057, 0.002], [0.43, 0.051, 0.053, 0], [0.34, 0.052, 0.056, -0.01], [0.24, 0.044, 0.047, -0.01], [0.15, 0.034, 0.037, -0.006], [0.08, 0.033, 0.036, -0.004]];
    const pants: [number, number, number, number][] = look.cuffs
      ? [[0.83, 0.09, 0.1, 0], [0.7, 0.088, 0.104, 0.002], [0.58, 0.086, 0.103, 0.005], [0.49, 0.087, 0.106, 0.006], [0.42, 0.089, 0.11, 0], [0.37, 0.082, 0.1, -0.004], [0.345, 0.058, 0.064, -0.004], [0.335, 0.046, 0.05, -0.004]]
      : [[0.83, 0.084, 0.09, 0], [0.7, 0.079, 0.086, 0.002], [0.58, 0.071, 0.076, 0.003], [0.49, 0.064, 0.067, 0.003], [0.43, 0.062, 0.065, 0], [0.34, 0.062, 0.066, -0.006], [0.24, 0.059, 0.063, -0.006], [0.14, 0.057, 0.062, -0.002], [0.095, 0.058, 0.065, 0.004], [0.085, 0.045, 0.05, 0.004]];
    if (bare) b.part(sweep(leg(0, 0, skinRows), { seg: 14, sub: 2 }), look.skin, null, bone, { weight: w });
    else b.part(sweep(leg(0, 0, pants), { seg: 16, sub: 2 }), B, null, bone, { weight: w, slot: 'bottom' });
    if (look.cuffs) {
      b.part(sweep([{ p: [x * 0.95, 0.36, -0.005], w: 0.054, h: 0.06 }, { p: [x * 0.95, 0.35, -0.005], w: 0.06, h: 0.065 }, { p: [x * 0.94, 0.295, -0.004], w: 0.057, h: 0.062 }, { p: [x * 0.94, 0.288, -0.004], w: 0.03, h: 0.03 }], { seg: 14, sub: 1 }), darken(B, 0.14), null, bone, { slot: 'bottom-', outline: 0 });
      b.part(G.cyl, look.skin, M(x * 0.93, 0.27, -0.006, 0.041, 0.07, 0.045), bone, { outline: 0.7 });
      b.part(G.cyl, '#1c1c22', M(x * 0.93, 0.2, -0.008, 0.044, 0.11, 0.048), bone, { outline: 0.7 });
    }
    // sepatu: badan membulat di atas sol, sedikit mengarah keluar
    const big = look.shoeStyle === 'hightop', fx = x * 0.93, toe = s * 0.012, len = big ? 1.14 : fem || kid ? 0.86 : 0.93;
    const inner = b.pre;
    if (big) b.pre = new THREE.Matrix4().makeTranslation(fx, 0, 0).multiply(new THREE.Matrix4().makeScale(1.2, 1.18, 1)).multiply(new THREE.Matrix4().makeTranslation(-fx, 0, 0));
    const shoe = (rows: [number, number, number, number][], y0: number, add = 0): Ring[] => rows.map(([z, wx, h]) => ({ p: [fx + toe * Math.max(0, z / 0.16), y0 + h / 2, z * len], w: Math.max(0.002, wx + add), h: h / 2 }));
    const last: [number, number, number, number][] = look.shoeStyle === 'hightop'
      ? [[-0.078, 0.008, 0.05, 0], [-0.07, 0.034, 0.1, 0], [-0.03, 0.046, 0.128, 0], [0.02, 0.049, 0.112, 0], [0.065, 0.052, 0.082, 0], [0.11, 0.053, 0.066, 0], [0.146, 0.044, 0.055, 0], [0.168, 0.022, 0.038, 0], [0.174, 0.004, 0.02, 0]]
      : [[-0.074, 0.008, 0.045, 0], [-0.066, 0.032, 0.085, 0], [-0.03, 0.042, 0.098, 0], [0.02, 0.045, 0.086, 0], [0.065, 0.048, 0.068, 0], [0.11, 0.049, 0.056, 0], [0.146, 0.04, 0.046, 0], [0.166, 0.02, 0.032, 0], [0.172, 0.004, 0.016, 0]];
    b.part(sweep(shoe(last, 0.016), { seg: 12, sub: 2, up: [0, 1, 0], pow: 2.3 }), look.shoes, null, bone, { slot: 'shoes' });
    const sole = last.map(([z, wx], i) => ({ p: [fx + toe * Math.max(0, z / 0.16), 0.014, z * len * 1.03] as V3, w: wx + (big ? 0.007 : 0.004), h: (i === 0 || i === last.length - 1 ? 0.011 : 0.0145) * (big ? 1.25 : 1) }));
    for (const e of [sole[0], sole[sole.length - 1]]) { const c = { p: [...e.p] as V3, w: 0.0005, h: 0.0005 }; if (e === sole[0]) sole.unshift(c); else sole.push(c); }
    b.part(sweep(sole, { seg: 12, sub: 2, up: [0, 1, 0], pow: 3.5 }), '#f6f3ea', null, bone, { slot: 'sole', outline: 0 });
    for (let i = 0; i < 3; i++) b.part(G.box, '#f6f3ea', M(fx + toe * 0.3, 0.103 - i * 0.012 + (look.shoeStyle ? 0.016 : 0), (0.034 + i * 0.022) * len, 0.05, 0.006, 0.009, 0.55), bone, { outline: 0 });
    if (look.shoeStyle === 'hightop') {
      b.part(sweep([{ p: [fx, 0.095, -0.012], w: 0.047, h: 0.056 }, { p: [fx, 0.13, -0.014], w: 0.046, h: 0.053 }, { p: [fx, 0.158, -0.014], w: 0.048, h: 0.054 }, { p: [fx, 0.162, -0.014], w: 0.036, h: 0.04 }], { seg: 14, sub: 1 }), look.shoes, null, bone, { slot: 'shoes' });
      for (const e of [-1, 1]) for (const k of [0, 1]) b.part(sweep([{ p: [fx + e * 0.0465, 0.1 - k * 0.028, -0.042 + k * 0.012], w: 0.007, h: 0.004 }, { p: [fx + e * 0.0535, 0.078 - k * 0.026, 0.004 + k * 0.016], w: 0.008, h: 0.004 }, { p: [fx + e * 0.0545, 0.052 - k * 0.018, 0.05 + k * 0.018], w: 0.006, h: 0.003 }], { seg: 5, sub: 2, up: [e, 0, 0] }), '#1c1c22', null, bone, { outline: 0 });
    }
    b.pre = inner;
  }
}

/** tas, topi, paket: dipakai rig prosedural maupun model .glb */
function addExtras(b: CharacterBuilder, look: Look, pr: Profile, extras: boolean, glb: boolean) {
  const hatPre = fitHead(1.07);
  const thick = look.topStyle === 'hoodie', loose = thick ? 0.044 : 0.026;
  const strap = (pts: V3[], w: number, bone: string, c = '#3a3340') => b.part(sweep(pts.map((p) => ({ p, w, h: 0.007 })), { seg: 6, sub: 3, up: (i) => { const p = pts[Math.min(pts.length - 1, Math.floor(i))]; return p[1] > 1.36 ? [0, 1, 0] : [p[0] * 0.4, 0, Math.sign(p[2]) || 1]; } }), c, null, bone, { outline: 0 });
  const at = (y: number, phi: number, off = loose): V3 => { const p = onProfile(pr, y, phi, off); return [p.x, p.y, p.z]; };
  const addBag = (type: 'messenger' | 'backpack' | 'laptop', color: string, bone: string, slot?: string) => {
    if (type === 'backpack') {
      // ransel membulat: badan, saku depan, ritsleting melengkung, pegangan, saku samping, label, tali lebar empuk
      const cz = -pr(1.15).h - loose - 0.05, dy = thick ? 0 : 0.05, dk = '#1c1b1e', metal = '#b9bcc4', P = 2.9;
      const R: [number, number, number][] = [[0.862, 0.09, 0.036], [0.872, 0.122, 0.055], [0.9, 0.142, 0.068], [0.97, 0.152, 0.077], [1.08, 0.155, 0.08], [1.18, 0.149, 0.076], [1.25, 0.134, 0.067], [1.3, 0.106, 0.053], [1.328, 0.07, 0.035], [1.338, 0.02, 0.012]];
      const row = (y: number) => { let i = 0; while (i < R.length - 2 && y > R[i + 1][0]) i++; const t = Math.min(1, Math.max(0, (y - R[i][0]) / (R[i + 1][0] - R[i][0]))); return [R[i][1] + (R[i + 1][1] - R[i][1]) * t, R[i][2] + (R[i + 1][2] - R[i][2]) * t]; };
      /** titik di permukaan ransel; a = 0 tepat di belakang */
      const on = (y: number, a: number, off = 0): V3 => { const [w, h] = row(y), s = Math.sin(a), c = Math.cos(a); return [Math.sign(s) * Math.abs(s) ** (2 / P) * (w + off), y + dy, cz - Math.sign(c) * Math.abs(c) ** (2 / P) * (h + off)]; };
      const tube = (pts: V3[], w: number, h: number, c: string, o: PartOpts = {}) => b.part(sweep(pts.map((p) => ({ p, w, h })), { seg: 6, sub: 3, pow: 2.6, up: (i) => { const p = pts[Math.min(pts.length - 1, Math.round(i))]; return [p[0] * 2.2, (p[1] - dy - 1.1) * 0.6, p[2] - cz]; } }), c, null, bone, { outline: 0, ...o });
      b.part(sweep(R.map(([y, w, h]) => ({ p: [0, y + dy, cz] as V3, w, h })), { seg: 36, sub: 3, pow: P }), color, null, bone, { slot });
      // saku depan menonjol
      b.part(sweep(([[0.884, 0.08, 0.02], [0.896, 0.108, 0.034], [0.95, 0.12, 0.04], [1.03, 0.122, 0.04], [1.075, 0.114, 0.034], [1.092, 0.09, 0.02]] as const).map(([y, w, h]) => ({ p: [0, y + dy, cz - 0.058] as V3, w, h })), { seg: 28, sub: 3, pow: 3.2 }), color, null, bone, { slot, outline: 0.6 });
      const arch: V3[] = [];
      for (let k = 0; k <= 16; k++) { const t = -1 + k / 8, e = Math.abs(t); arch.push(e > 0.5 ? on(1.0 + (1 - e) * 0.42, Math.sign(t) * 0.98, 0.002) : on(1.21 + 0.075 * Math.cos(t * Math.PI), Math.sign(t) * (0.98 * Math.sin(e * Math.PI)), 0.002)); }
      tube(arch, 0.0052, 0.0034, dk, { ink: 3 });
      tube([[-0.092, 1.05 + dy, cz - 0.0955], [-0.045, 1.052 + dy, cz - 0.099], [0.045, 1.052 + dy, cz - 0.099], [0.092, 1.05 + dy, cz - 0.0955]], 0.0045, 0.003, dk, { ink: 3 });
      b.part(G.box, metal, M(0.075, 1.037 + dy, cz - 0.1, 0.007, 0.026, 0.005), bone, { outline: 0, ink: 4 });
      b.part(G.box, '#c9b79a', M(0.066, 0.925 + dy, cz - 0.0985, 0.036, 0.018, 0.004, 0.04), bone, { outline: 0, ink: 3 });
      // jahitan panel samping
      for (const e of [-1, 1]) tube([0.89, 0.97, 1.08, 1.18, 1.26].map((y) => on(y, e * 1.42, 0.001)), 0.003, 0.0022, dk);
      for (const e of [-1, 1]) b.part(sweep([[0.88, 0.012, 0.03], [0.9, 0.02, 0.045], [0.98, 0.023, 0.05], [1.03, 0.02, 0.048], [1.036, 0.012, 0.04]].map(([y, w, h]) => ({ p: [e * 0.148, y + dy, cz] as V3, w, h })), { seg: 16, sub: 2, pow: 2.6 }), color, null, bone, { slot, outline: 0.6 });
      tube([[-0.03, 1.318 + dy, cz + 0.018], [-0.026, 1.355 + dy, cz + 0.012], [0, 1.366 + dy, cz + 0.01], [0.026, 1.355 + dy, cz + 0.012], [0.03, 1.318 + dy, cz + 0.018]], 0.0085, 0.005, dk);
      for (const e of [-1, 1]) {
        const top: V3[] = thick ? [[e * 0.168, 1.378, 0.075], [e * 0.186, 1.404, -0.01], [e * 0.172, 1.36, -0.115]] : [[e * 0.108, 1.374, 0.05], [e * 0.112, 1.398, -0.01], [e * 0.105, 1.36, -0.085]];
        const pts: V3[] = [at(1.04, e * 1.2), at(1.12, e * 1.0), at(1.2, e * 0.86), at(1.29, e * 0.8), ...top, at(1.24, e * 2.5)];
        const up = (i: number): V3 => { const q = pts[Math.min(pts.length - 1, Math.floor(i))]; return q[1] > 1.37 ? [0, 1, 0] : [q[0] * 0.5, 0, Math.sign(q[2]) || 1]; };
        b.part(sweep(pts.map((q, i) => ({ p: q, w: i === 0 ? 0.02 : 0.033, h: 0.0125 })), { seg: 12, sub: 4, pow: 3, up }), color, null, bone, { slot });
        b.part(sweep(pts.slice(1).map((q) => ({ p: [q[0] * 1.022, q[1] + (q[1] > 1.37 ? 0.004 : 0), q[2] * 1.022] as V3, w: 0.012, h: 0.0125 })), { seg: 8, sub: 4, pow: 3, up: (i) => up(i + 1) }), dk, null, bone, { outline: 0 }); // pita di tengah tali
        strap([at(0.95, e * 2.4, loose + 0.006), at(0.965, e * 1.8, loose + 0.006), at(1.0, e * 1.4, loose + 0.006), at(1.05, e * 1.19)], 0.011, bone, dk); // tali bawah
        const g = at(1.045, e * 1.2, loose + 0.012), yaw = Math.atan2(g[0], g[2] * 1.4);
        b.part(softBox(0.046, 0.026, 0.012), dk, M(g[0], g[1], g[2], 1, 1, 1, 0, yaw, 0), bone, { outline: 0, ink: 3 });
      }
    } else {
      const big = type === 'messenger', bx = -(pr(0.9).w + (thick ? 0.075 : 0.055)), low = loose + (thick ? 0.02 : 0); // di atas lipatan hoodie
      strap([[0.1, 1.392, -0.01], [0.085, 1.35, 0.078], at(1.24, 0.3), at(1.12, -0.3, low), at(1.03, -0.85, low), [bx + 0.012, 0.98, 0.05]], 0.017, bone);
      strap([[0.1, 1.392, -0.01], [0.08, 1.35, -0.09], at(1.24, 2.85), at(1.12, 3.45, low), at(1.03, 4.0, low), [bx + 0.012, 0.98, -0.05]], 0.017, bone);
      b.part(softBox(0.3, big ? 0.23 : 0.24, big ? 0.095 : 0.06), color, M(bx, 0.885, 0.01, 1, 1, 1, 0, Math.PI / 2, 0), bone, { slot });
      if (big) { b.part(softBox(0.31, 0.14, 0.03), color, M(bx - 0.045, 0.935, 0.01, 1, 1, 1, 0, Math.PI / 2, 0), bone, { slot }); b.part(G.box, '#c9c3b5', M(bx - 0.062, 0.875, 0.01, 0.008, 0.026, 0.03), bone, { outline: 0 }); }
    }
  };
  b.pre = hatPre;
  if (look.hat && !extras && !glb) addHat(b, look.hat.type, look.hat.color, 'head');
  if (extras) {
    for (const t of ['cap', 'beanie', 'bucket', 'straw'] as const) addHat(b, t, '#e9b824', 'hat_' + t, 'hat');
    addHat(b, 'captain', '#ffffff', 'hat_captain');
    for (const t of ['chef', 'beret', 'headband', 'police', 'sunhat', 'songkok', 'crown', 'cat', 'halo'] as const) addHat(b, t, '#ffffff', 'hat_' + t, 'hat');
  }
  b.pre = null;
  if (look.headphones) {
    // headphone besar: pita lebar berbantalan, batang geser logam, garpu engsel, cangkup bercincin
    const hb = extras ? 'phones' : 'head', c = look.headphones, metal = '#b98f7c', pad = '#1f1e22', lit = '#fbf8f2';
    const arc = (rx: number, ry: number, a0: number, n = 14): V3[] => Array.from({ length: n + 1 }, (_, i) => { const a = -a0 + (2 * a0 * i) / n; return [Math.sin(a) * rx, 1.64 + Math.cos(a) * ry, -0.012]; });
    const band = (pts: V3[], w: number, h: number, col: string, ink = 1) => b.part(sweep(pts.map((q, i) => { const k = Math.sin((Math.PI * (i + 1.5)) / (pts.length + 2)); return { p: q, w: w * (0.72 + 0.28 * k), h }; }), { seg: 10, sub: 2, pow: 3, up: (i) => { const q = pts[Math.min(pts.length - 1, Math.round(i))]; return [q[0], q[1] - 1.64, 0]; } }), col, null, hb, { outline: ink, ink: ink ? 3 : 1 });
    band(arc(0.232, 0.277, 1.42), 0.04, 0.011, c);
    band(arc(0.222, 0.265, 0.85, 10), 0.03, 0.01, pad, 0);
    for (const s of [-1, 1]) {
      const cy = 1.585, cz = -0.008;
      // cangkang geser di ujung pita, batang logam, garpu yang menjepit cangkup
      b.part(softBox(0.026, 0.075, 0.066), c, M(s * 0.232, 1.69, -0.012, 1, 1, 1, 0, 0, s * 0.08), hb, { ink: 3 });
      b.part(G.box, metal, M(s * 0.236, 1.658, -0.012, 0.01, 0.06, 0.034), hb, { outline: 0, ink: 4 });
      const fork: V3[] = [[s * 0.242, cy - 0.01, cz + 0.104], [s * 0.244, cy + 0.045, cz + 0.092], [s * 0.244, cy + 0.088, cz + 0.045], [s * 0.244, cy + 0.098, cz], [s * 0.244, cy + 0.088, cz - 0.045], [s * 0.244, cy + 0.045, cz - 0.092], [s * 0.242, cy - 0.01, cz - 0.104]];
      b.part(sweep(fork.map((p) => ({ p, w: 0.011, h: 0.0085 })), { seg: 8, sub: 3, pow: 3, up: [s, 0, 0] }), c, null, hb, { outline: 0.7, ink: 3 });
      const disc = (rows: [number, number][], col: string, o: PartOpts = {}) => b.part(sweep(rows.map(([x, r]) => ({ p: [s * x, cy, cz] as V3, w: r * 0.93, h: r })), { seg: 36, sub: 2, up: [0, 1, 0] }), col, null, hb, { ink: 3, ...o });
      disc([[0.158, 0.06], [0.16, 0.088], [0.172, 0.104], [0.194, 0.107], [0.21, 0.1], [0.213, 0.05]], pad, { outline: 0.7 }); // bantalan telinga tebal
      disc([[0.206, 0.06], [0.207, 0.097], [0.216, 0.103], [0.238, 0.102], [0.253, 0.092], [0.261, 0.074], [0.262, 0.03]], c);
      disc([[0.259, 0.03], [0.26, 0.071], [0.264, 0.071], [0.264, 0.066], [0.262, 0.03]], metal, { outline: 0, ink: 4 });
      disc([[0.26, 0.02], [0.261, 0.062], [0.267, 0.058], [0.27, 0.04], [0.271, 0.004]], lit, { outline: 0 });
      b.part(new THREE.TorusGeometry(0.099, 0.0028, 6, 40), metal, M(s * 0.222, cy, cz, 0.93, 1.03, 1, 0, Math.PI / 2, 0), hb, { outline: 0, ink: 4 });
      b.part(G.sphereLo, metal, M(s * 0.271, cy, cz, 0.003, 0.011, 0.011), hb, { outline: 0, ink: 4 });
    }
  }
  if (extras) {
    addBag('messenger', '#8a5a3c', 'bag_messenger', 'bag');
    addBag('backpack', '#8a5a3c', 'bag_backpack', 'bag');
    // jubah bergelombang: lembar luar + dalam
    for (const inner of [false, true]) {
      const cp = profile([[0.5, 0.34, 0.27, -0.05], [0.8, 0.29, 0.22, -0.03], [1.1, 0.24, 0.175, -0.01], [1.3, 0.21, 0.13, 0], [1.38, 0.13, 0.1, 0]]);
      const g = shell(cp, 0.52, 1.385, () => [Math.PI - 1.35, Math.PI + 1.35], (u, v) => (inner ? 0.006 : 0.012) + 0.016 * v * Math.cos(u * Math.PI * 9), 30, 12, 2);
      if (inner) { const ix = g.getIndex()!, n = g.getAttribute('normal'); for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
      b.part(g, '#c1121f', null, 'bag_cape', { slot: 'bag', outline: 0, weight: (_x, y) => mix('spine', 'bag_cape', 0.001 + 0.999 * smooth01((1.42 - y) / 0.05)) });
    }
    b.part(new THREE.TorusGeometry(0.12, 0.026, 8, 20), '#c1121f', M(0, 1.385, -0.01, 1.1, 0.95, 1, Math.PI / 2), 'bag_cape', { slot: 'bag' });
    // sayap: tiga helai bulu di tiap sisi
    for (const s of [-1, 1]) for (const [len, tilt, y] of [[0.34, 1.0, 1.3], [0.28, 1.5, 1.2], [0.2, 2.0, 1.12]])
      b.part(G.sphere, '#ffffff', M(s * (0.07 + Math.sin(tilt) * len * 0.8), y + Math.cos(tilt) * len * 0.8, -0.19, 0.07, len, 0.028, 0, 0, -s * tilt), 'bag_wings', { slot: 'bag' });
    b.part(softBox(0.3, 0.26, 0.2), '#c99a5b', M(0, 1.16, -0.29), 'parcel_back');
    b.part(softBox(0.06, 0.266, 0.206), '#e9d8a6', M(0, 1.16, -0.29), 'parcel_back', { outline: 0 });
    b.part(softBox(0.32, 0.24, 0.26), '#c99a5b', M(0, 1.1, 0.41), 'parcel_front');
    b.part(softBox(0.06, 0.246, 0.266), '#e9d8a6', M(0, 1.1, 0.41), 'parcel_front', { outline: 0 });
  } else if (look.bag) addBag(look.bag.type, look.bag.color, 'bag');
}

/** kepala, wajah, rambut, baju, dan kaki: bagian yang digantikan model .glb */
function addBody(b: CharacterBuilder, look: Look, pr: Profile, sx: number) {
  const S = look.skin;
  // kepala + dua tambalan wajah bertekstur (mata | mulut), bertemu di garis FACE_SPLIT
  const fem = isFem(look), F = Math.PI / 2, split = thetaAt(FACE_SPLIT);
  b.part(headSurface({ nu: 28, nv: 20, phi0: 0, phi1: Math.PI * 2, theta: (_p, v) => v * Math.PI, radial: 1, deform: true, fem }), S, null, 'head');
  const patch = (t0: number, t1: number, nv: number, pw = 1) => headSurface({ nu: 24, nv, phi0: F - 1.25, phi1: F + 1.25, theta: (_p, v) => t0 + (1 - (1 - v) ** pw) * (t1 - t0), radial: 1.006, deform: true, face: true, fem });
  b.part(patch(0.72, split, 18, 1.35), null, null, 'head', { face: 'eyes', outline: 0 });
  b.part(patch(split, 2.74, 11), null, null, 'head', { face: 'mouth', outline: 0 });
  if (!look.hijab) for (const s of [-1, 1]) {
    b.part(G.sphereLo, S, M(s * 0.174, 1.6, -0.012, 0.018, 0.046, 0.028, 0.12, s * 0.35, s * 0.1), 'head', { outline: 0.5 });
    b.part(G.sphereLo, darken(S, 0.22), M(s * 0.183, 1.602, 0.0, 0.011, 0.028, 0.016, 0.12, s * 0.35, 0), 'head', { outline: 0, ink: 0 });
  }

  if (look.hijab) addHijab(b, look.hijab, pr);
  else if (look.hairStyle !== 'bald') addHair(b, look, !!look.hat);
  else b.part(headSurface({ nu: 40, nv: 4, phi0: 0, phi1: Math.PI * 2, theta: (phi, v) => { const f = Math.abs(Math.sin((phi - F) / 2)); return f < 0.6 ? 0.001 : 1.35 + v * (0.55 * f); }, radial: 1.03, deform: false }), look.hair, null, 'head');
  if (look.beard) {
    // janggut mengikuti rahang + kumis dua sisi
    const th = (d: number, v: number) => { const t0 = 2.52 - 0.86 * smooth01((Math.abs(d) - 0.3) / 0.75); return t0 + v * (3.0 - t0); };
    b.part(headSurface({ nu: 24, nv: 6, phi0: F - 1.2, phi1: F + 1.2, theta: (p, v) => th(p - F, v), radial: 1.05, deform: true }), look.beard, null, 'head', { outline: 0.5 });
    for (const s of [-1, 1]) b.part(sweep([{ p: [s * 0.002, 1.505, 0.196], w: 0.009, h: 0.007 }, { p: [s * 0.022, 1.503, 0.19], w: 0.0095, h: 0.007 }, { p: [s * 0.044, 1.488, 0.174], w: 0.002, h: 0.002 }], { seg: 6, sub: 2 }), look.beard, null, 'head', { outline: 0 });
  }
  if (look.glasses) {
    const c = look.glasses;
    for (const s of [-1, 1]) {
      b.part(new THREE.TorusGeometry(1, 0.1, 6, 24), c, M(s * 0.066, 1.612, 0.187, 0.044, 0.038, 0.04, 0, s * 0.26, 0), 'head', { outline: 0 });
      if (!look.hijab) b.part(sweep([{ p: [s * 0.108, 1.622, 0.172], w: 0.004, h: 0.004 }, { p: [s * 0.158, 1.624, 0.11], w: 0.004, h: 0.004 }, { p: [s * 0.18, 1.62, 0.01], w: 0.004, h: 0.004 }], { seg: 5, sub: 2, up: [0, 1, 0] }), c, null, 'head', { outline: 0 });
    }
    b.part(sweep([{ p: [-0.025, 1.616, 0.197], w: 0.004, h: 0.004 }, { p: [0, 1.622, 0.205], w: 0.004, h: 0.004 }, { p: [0.025, 1.616, 0.197], w: 0.004, h: 0.004 }], { seg: 5, sub: 2, up: [0, 1, 0] }), c, null, 'head', { outline: 0 });
  }
  addClothes(b, look, pr, sx);
  addLegs(b, look);
  if (look.held === 'cane') { b.part(G.cyl, '#6b4a33', M(-sx - 0.005, 0.41, 0.045, 0.014, 0.8, 0.014), 'foreR'); b.part(new THREE.TorusGeometry(0.035, 0.014, 6, 12, Math.PI), '#6b4a33', M(-sx - 0.005, 0.81, 0.01, 1, 1, 1, 0, Math.PI / 2, 0), 'foreR'); }
  if (look.held === 'brush') { b.part(G.cyl, '#c8553d', M(-sx, 0.785, 0.09, 0.008, 0.24, 0.008, 1.2), 'foreR'); b.part(G.sphereLo, '#2b7fb8', M(-sx, 0.83, 0.21, 0.013, 0.013, 0.028, -0.36), 'foreR', { outline: 0 }); }
  if (look.held === 'binoculars') for (const s of [-1, 1]) b.part(G.cyl, '#2b2a33', M(s * 0.035, 1.17, pr(1.17).h + 0.05, 0.028, 0.09, 0.028, Math.PI / 2), 'spine');
}

function addHijab(b: CharacterBuilder, c: string, pr: Profile) {
  const F = Math.PI / 2;
  const theta = (phi: number, v: number) => {
    const d = Math.abs(((phi - F + Math.PI * 3) % (Math.PI * 2)) - Math.PI), t = smooth01((d - 0.52) / 0.6);
    return v * (1.0 + (2.78 - 1.0) * t);
  };
  b.part(headSurface({ nu: 56, nv: 14, phi0: 0, phi1: Math.PI * 2, theta, radial: 1.085, deform: false }), c, null, 'head');
  // bingkai wajah tebal menyambung ke bawah dagu, mengikuti permukaan kepala
  const edge: Ring[] = [], ups: V3[] = [], q0 = new THREE.Vector3();
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 2 + Math.PI / 2, x = Math.cos(a), y = Math.sin(a);
    headPoint(F - Math.asin(Math.max(-1, Math.min(1, Math.sign(x) * Math.abs(x) ** 0.8 * 0.94))), thetaAt(-0.1 + (y > 0 ? y * 0.68 : y * 0.77)), true, false, q0).multiply(HEAD_R).add(HEAD_C);
    edge.push({ p: [q0.x * 1.03, q0.y - (y < -0.6 ? 0.012 : 0), q0.z + 0.004], w: 0.021, h: 0.014 });
    ups.push([q0.x, q0.y - 1.6, 0.12]);
  }
  b.part(sweep(edge, { seg: 8, sub: 1, up: (i) => ups[i] }), c, null, 'head', { outline: 0.5 });
  // kain menutup leher, bahu, dan dada dengan lipatan
  const r: Ring[] = [];
  const q = pr(1.22);
  for (const [y, w, h, z] of [[1.5, 0.12, 0.125, -0.015], [1.44, 0.112, 0.12, -0.006], [1.4, 0.13, 0.12, -0.004], [1.37, q.w + 0.03, q.h + 0.014, -0.002], [1.325, q.w + 0.088, q.h + 0.034, 0], [1.25, q.w + 0.098, q.h + 0.044, 0.002], [1.17, q.w + 0.09, q.h + 0.05, 0.006], [1.1, q.w + 0.08, q.h + 0.054, 0.008], [1.092, q.w + 0.07, q.h + 0.044, 0.008]]) r.push({ p: [0, y, z], w, h });
  b.part(sweep(r, { seg: 40, sub: 2, shape: (p, a, t) => { const k = 1 + 0.026 * Math.cos(a * 7 + 0.6) * smooth01((t - 0.35) * 2); p.x *= k; p.z *= k; p.y -= 0.03 * smooth01((t - 0.5) * 2) * Math.max(0, p.z) / 0.15; } }), c, null, 'spine', { weight: (_x, y) => mix('spine', 'head', smooth01((y - 1.37) / 0.08) * 0.85) });
}

/** profil badan untuk sebuah tampilan (dipakai juga oleh tas & topi di atas model .glb) */
export function bodyProfile(look: Look): Profile {
  const wd = look.width ?? 1, belly = Math.max(0, wd - 1) * 0.28;
  return profile(BODY[isKid(look) ? 'k' : isFem(look) ? 'f' : 'm'].map(([y, w, h, z = 0]) => {
    const k = y > 1.4 ? 1 : isKid(look) ? 1 : wd, bl = belly * Math.exp(-(((y - 1.02) / 0.13) ** 2));
    return [y, w * k, h * k + bl, z + bl * 0.8];
  }));
}

/** geometri + slot + wajah untuk satu tampilan. `body` menggantikan tubuh prosedural (model .glb). */
export function buildParts(look: Look, extras: boolean, body?: (b: CharacterBuilder) => void): { b: CharacterBuilder; sx: number } {
  const b = new CharacterBuilder(extras, look.skin, look.hair), pr = bodyProfile(look), sx = shoulderX(look);
  if (body) body(b); else addBody(b, look, pr, sx);
  addExtras(b, look, pr, extras, !!body); // topi NPC sudah termasuk di model .glb-nya
  return { b, sx };
}

export function buildCharacter(look: Look, extras = false): BuiltCharacter {
  const { b, sx } = buildParts(look, extras);
  // tulang
  const joints = jointsFor(sx);
  const bones: Record<string, THREE.Bone> = {};
  const world: Record<string, THREE.Vector3> = {};
  for (const name of b.boneNames) {
    const bone = new THREE.Bone();
    bone.name = name;
    bones[name] = bone;
  }
  for (const name of b.boneNames) {
    const parentName = (PARENT as Record<string, BoneName | null>)[name] ?? (SOFT as Record<string, BoneName>)[name] ?? EXTRA[name] ?? null;
    const jw = new THREE.Vector3(...(joints[name] ?? PIVOT[name] ?? joints[parentName as string]));
    world[name] = jw;
    if (parentName) {
      bones[parentName].add(bones[name]);
      bones[name].position.copy(jw).sub(world[parentName]);
    } else bones[name].position.copy(jw);
  }
  bones.root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(b.boneNames.map((n) => bones[n]));
  const geo = b.geometry();
  const mesh = new THREE.SkinnedMesh(geo, [sharedMaterials.character, farFaceMaterial]);
  mesh.castShadow = true;
  const outline = new THREE.SkinnedMesh(geo, [sharedMaterials.characterOutline, HIDDEN]);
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
  // proporsi: kepala orang dewasa ±1/6 tinggi badan, anak-anak lebih besar
  bones.head.scale.setScalar(look.headScale ?? (isKid(look) ? 0.8 : 0.69));
  bones.head.position.y += isKid(look) ? 0.025 : 0.038;
  root.scale.setScalar(look.scale ?? 1);
  return { root, mesh, outline, bones, slots: b.slots, colors: {}, look, face: new FaceRig(mesh, b.face, faceStyleFor(look)) };
}

const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });

/** Ganti warna satu "slot" (mis. jaket) dengan menggeser UV ke sel palet lain. */
export function recolorSlot(ch: BuiltCharacter, slot: string, color: string): void {
  ch.colors[slot] = color;
  if (!slot.endsWith('-') && ch.slots[slot + '-']) recolorSlot(ch, slot + '-', darken(color, 0.14)); // karet, kerah, saku
  const ranges = ch.slots[slot];
  if (!ranges) return;
  const uvAttr = ch.mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
  const [u, v] = palette.uv(color);
  for (const [start, count] of ranges) for (let i = start; i < start + count; i++) uvAttr.setXY(i, u, v);
  uvAttr.needsUpdate = true;
}

/** Ganti tubuh karakter yang sudah tampil dengan model .glb, tanpa membuat ulang tulang atau animasinya. */
export function attachBody(ch: BuiltCharacter, extras: boolean, body: (b: CharacterBuilder) => void, joints: Record<string, THREE.Vector3>): void {
  const { b } = buildParts(ch.look, extras, body);
  const { bones, mesh, outline } = ch, sk = mesh.skeleton;
  // pose istirahat model → arah tulang baku (lengan lurus ke bawah), agar klip yang sama bisa dipakai
  const I = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const turn: Record<string, THREE.Quaternion> = {};
  for (const [bone, end] of [['armL', 'foreL'], ['foreL', 'handL'], ['armR', 'foreR'], ['foreR', 'handR']])
    // jaket tebal: lengan menggantung sedikit lebih jauh dari badan
    turn[bone] = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3((ch.look.topStyle === 'hoodie' ? -0.07 : 0) * (bone.endsWith('L') ? 1 : -1), -1, 0).normalize(), joints[end].clone().sub(joints[bone]).normalize());
  for (const [n, p] of [['armL', 'spine'], ['foreL', 'armL'], ['armR', 'spine'], ['foreR', 'armR'], ['thighL', 'hips'], ['shinL', 'thighL'], ['thighR', 'hips'], ['shinR', 'thighR']])
    bones[n].position.copy(joints[n]).sub(joints[p]).applyQuaternion((turn[p] ?? I).clone().invert());
  b.boneNames.forEach((n, i) => { if (joints[n]) sk.boneInverses[i].compose(joints[n], turn[n] ?? I, one).invert(); });
  const old = mesh.geometry;
  mesh.geometry = outline.geometry = b.geometry();
  old.dispose();
  ch.slots = b.slots;
  ch.face.rebind(b.face);
  for (const [slot, c] of Object.entries(ch.colors)) if (!slot.endsWith('-')) recolorSlot(ch, slot, c);
}

export function disposeCharacter(ch: BuiltCharacter): void {
  ch.disposed = true;
  ch.face.dispose();
  ch.mesh.geometry.dispose();
  ch.mesh.skeleton.dispose();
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

function gait(period: number, amp: { thigh: number; back: number; knee: number; arm: number; fore: number; open: number; pump?: number; lean: number; bob: number; base: number; toe?: number; plant?: boolean }): Key[] {
  const a = amp, off = a.toe ?? 0.35;
  /** tinggi pinggul supaya titik terendah telapak (tumit / ujung) tepat di tanah */
  const reach = ([t, k]: number[]) => { const s = t + k; return 0.02 + 0.38 * Math.cos(t) + 0.46 * Math.cos(s) + Math.max(0.2 * Math.sin(s), -0.1 * Math.sin(s)); };
  const k = (t: number, phase: 0 | 1 | 2 | 3): Key => {
    const L = phase === 0 ? [-a.thigh, 0.1] : phase === 1 ? [0, 0.05] : phase === 2 ? [a.back, off] : [-0.15, a.knee];
    const R = phase === 0 ? [a.back, off] : phase === 1 ? [-0.15, a.knee] : phase === 2 ? [-a.thigh, 0.1] : [0, 0.05];
    const arm = phase === 0 ? a.arm : phase === 2 ? -a.arm : 0;
    // lengan terbuka dari badan; saat terayun ke depan siku lebih menekuk dan tangan sedikit ke dalam
    const pump = a.pump ?? 0, f = arm / (a.arm || 1), mid = -pump * 0.35;
    const armP = (s: 1 | -1, g: number): [number, number, number] => [mid + g * a.arm, s * Math.min(0, g) * pump * 0.7, s * (a.open + pump * 0.12 * Math.max(0, g))];
    return {
      t,
      hy: a.plant ? Math.max(reach(L), reach(R)) : a.base + (phase % 2 ? a.bob : 0),
      p: full({
        thighL: [L[0], 0, 0.02], shinL: [L[1], 0, 0], thighR: [R[0], 0, -0.02], shinR: [R[1], 0, 0],
        armL: armP(1, f), armR: armP(-1, -f), foreL: [a.fore + f * pump, 0, 0], foreR: [a.fore - f * pump, 0, 0],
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
    Walk: clip('Walk', gait(0.9, { thigh: 0.45, back: 0.4, knee: 0.95, arm: 0.42, fore: -0.35, open: 0.23, lean: 0.06, bob: 0.035, base: 0.845, toe: 0.45, plant: true })),
    Run: clip('Run', gait(0.6, { thigh: 0.9, back: 0.65, knee: 1.6, arm: 0.95, fore: -1.3, open: 0.56, pump: 0.3, lean: 0.24, bob: 0.052, base: 0.82 })),
    Jump: clip('Jump', [
      { t: 0, p: full({ thighL: [-0.9, 0, 0.05], shinL: [1.2, 0, 0], thighR: [0.15, 0, -0.05], shinR: [0.7, 0, 0], armL: [-0.6, 0, 0.7], armR: [-0.4, 0, -0.7], foreL: [-0.6, 0, 0], foreR: [-0.6, 0, 0], spine: [0.12, 0, 0] }), hy: 0.88 },
      { t: 0.5, p: full({ thighL: [-0.7, 0, 0.05], shinL: [0.9, 0, 0], thighR: [0.05, 0, -0.05], shinR: [0.5, 0, 0], armL: [-0.3, 0, 0.9], armR: [-0.2, 0, -0.9], foreL: [-0.4, 0, 0], foreR: [-0.4, 0, 0], spine: [0.05, 0, 0] }), hy: 0.88 },
    ]),
    Interact: clip('Interact', [{ t: 0, p: idleA }, { t: 0.35, p: give }, { t: 0.8, p: give }, { t: 1.15, p: idleA }]),
    Sit: clip('Sit', [{ t: 0, p: sitP(0), hy: 0.52, hz: 0.05 }, { t: 1.6, p: sitP(0.05), hy: 0.52, hz: 0.05 }, { t: 3.2, p: sitP(0), hy: 0.52, hz: 0.05 }]),
    Drive: clip('Drive', [0, 1.6, 3.2].map((t, i) => ({ t, hy: 0.52, hz: 0.05, p: { ...sitP(i % 2 ? 0.1 : 0.07), armL: [-0.95, 0, -0.04], armR: [-0.95, 0, 0.04], foreL: [-0.45, 0, 0], foreR: [-0.45, 0, 0] } as Pose }))),
    // meluncur: lutut menekuk, badan condong, tangan memegang tongkat ski di samping
    Ski: clip('Ski', [0, 0.7, 1.4].map((t, i) => ({ t, hy: i % 2 ? 0.76 : 0.785, hz: -0.12, p: full({
      spine: [i % 2 ? 0.62 : 0.55, 0, 0], head: [-0.42, 0, 0], thighL: [-0.78, 0, 0.09], thighR: [-0.78, 0, -0.09], shinL: [0.8, 0, -0.03], shinR: [0.8, 0, 0.03],
      armL: [-0.75, 0, 0.42], armR: [-0.75, 0, -0.42], foreL: [-0.95, 0, 0], foreR: [-0.95, 0, 0],
    }) }))),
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
    ...Object.fromEntries(DANCES.map((d) => [d.id, danceClip(d)])),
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
    if (!this.actions[name]) name = 'Idle'; // gerakan dari versi game yang lebih baru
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

  /** dipanggil sebelum klip dihitung (RigLayer mengembalikan putaran asli) */
  before: (() => void) | null = null;

  update(dt: number): void { this.before?.(); this.mixer.update(dt); }
}
