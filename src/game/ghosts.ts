import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import { HAUNT_SPOTS, ROOMS, TILE, TUNNEL_Y, TX, TZ, canSee, distanceField, hauntedAt, tileOf, tileX, tileZ } from '../world/tunnelMap';

/**
 * HANTU BAWAH TANAH. Tidak ada kejutan: hantu berkeliling pelan, selalu kelihatan dari jauh, lalu
 * mendekat dan mengejar pemain. Semuanya kalah cepat dari lari; bedanya hanya gaya dan kecepatan:
 *  - pocong      : melompat-lompat
 *  - kuntilanak  : melayang
 *  - tuyul       : berlari kecil sambil terkikik
 *  - genderuwo   : berlari berat, paling gigih
 *  - suster      : merayap pelan
 *  - muka rata   : berjalan kaku
 * Hantu yang menyentuh pemain hanya meredupkan lilin, lalu memudar.
 * Hantu hanya ada di layar masing-masing pemain dan tidak dikirim ke server.
 */
export type GhostKind = 'pocong' | 'kunti' | 'tuyul' | 'genderuwo' | 'suster' | 'rata';
export const GHOST_NAME: Record<GhostKind, [string, string]> = {
  pocong: ['Pocong, the wrapped ghost', 'Pocong'],
  kunti: ['Kuntilanak, the floating lady', 'Kuntilanak'],
  tuyul: ['Tuyul, the little thief', 'Tuyul'],
  genderuwo: ['Genderuwo, the hairy giant', 'Genderuwo'],
  suster: ['The crawling nurse', 'Suster Ngesot'],
  rata: ['The faceless student', 'Hantu Muka Rata'],
};

export type GhostEvent =
  /** hantu menyentuh pemain; ia sendiri langsung memudar */
  | { t: 'touch'; ghost: Ghost }
  | { t: 'sound'; s: 'hop' | 'growl' | 'step' | 'scrape' | 'giggle' | 'whisper'; vol: number };

interface Model {
  root: THREE.Group;
  parts: Record<string, THREE.Object3D>;
}

const eyeMats = new Map<string, THREE.MeshBasicMaterial>();
const glow = (color: string) => { let m = eyeMats.get(color); if (!m) eyeMats.set(color, (m = new THREE.MeshBasicMaterial({ color, fog: false }))); return m; };
const ball = new THREE.SphereGeometry(1, 10, 8);

type Put = (g: THREE.BufferGeometry, col: string, x: number, y: number, z: number, sx: number, sy?: number, sz?: number, rx?: number, rz?: number, ry?: number) => void;
/** satu bagian tubuh dengan titik putar sendiri */
function part(parent: THREE.Object3D, x: number, y: number, z: number, fn: (put: Put) => void): THREE.Group {
  const w = new WorldBuilder();
  fn((g, col, px, py, pz, sx, sy = sx, sz = sx, rx = 0, rz = 0, ry = 0) => w.add(g, col, trs(px, py, pz, ry, sx, sy, sz, rx, rz)));
  const g = w.build(sharedMaterials.world, sharedMaterials.outline).group;
  g.traverse((o) => { o.castShadow = o.receiveShadow = false; o.frustumCulled = true; });
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function eyes(parent: THREE.Object3D, dx: number, y: number, z: number, r: number, color: string): void {
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(ball, glow(color));
    e.position.set(s * dx, y, z);
    e.scale.setScalar(r);
    e.userData.noComicEdge = true;
    parent.add(e);
  }
}
const K = '#0d0b10', PALE = '#c3c8b8', TEETH = '#d9cfae', GUM = '#4a1016';
/** mulut menganga dengan gigi runcing */
const maw = (put: Put, y: number, z: number, w: number, h: number, teeth = 6) => {
  put(ball, GUM, 0, y, z - 0.012, w * 1.12, h * 1.1, 0.03);
  put(ball, K, 0, y, z, w, h, 0.03);
  for (let k = 0; k < teeth; k++) { const u = ((k + 0.5) / teeth) * 2 - 1, e = Math.sqrt(1 - u * u * 0.9); for (const s of [-1, 1]) put(GEO.cone4, TEETH, u * w * 0.86, y + s * h * e * 0.68, z + 0.022, w * 0.13, h * 0.42, 0.012, s > 0 ? Math.PI : 0); }
};
const socket = (put: Put, dx: number, y: number, z: number, rx: number, ry: number) => { for (const s of [-1, 1]) { put(ball, '#4b4148', s * dx, y, z - 0.012, rx * 1.35, ry * 1.35, 0.03); put(ball, K, s * dx, y, z, rx, ry, 0.03); } };

const MODELS: Record<GhostKind, () => Model> = {
  pocong() {
    const root = new THREE.Group(), cloth = '#c9c3ad', dirt = '#a0967c', rope = '#6b5a3c';
    const body = part(root, 0, 0, 0, (put) => {
      put(GEO.cyl10, dirt, 0, 0.16, 0, 0.2, 0.32, 0.17);
      put(GEO.ico1, cloth, 0, 0.5, 0, 0.26, 0.5, 0.22);
      put(GEO.ico1, cloth, 0, 0.98, 0, 0.34, 0.55, 0.25);
      for (const [y, r] of [[0.3, 0.215], [0.78, 0.31], [1.33, 0.215]]) put(GEO.cyl10, rope, 0, y, 0, r, 0.05, r * 0.86);
      // lipatan kain
      for (let k = 0; k < 7; k++) put(GEO.box, k % 2 ? dirt : '#b7b098', Math.sin(k * 0.9 - 2.7) * 0.27, 0.85, Math.cos(k * 0.9 - 2.7) * 0.2, 0.025, 0.75, 0.02, 0, 0.12 * (k - 3) * 0.4);
    });
    const head = part(root, 0, 1.36, 0, (put) => {
      put(GEO.ico1, cloth, 0, 0.22, -0.02, 0.27, 0.31, 0.25);
      put(ball, '#51443a', 0, 0.2, 0.09, 0.185, 0.235, 0.165);       // wajah menghitam di balik kain
      put(ball, '#64564a', 0, 0.12, 0.13, 0.13, 0.12, 0.12);
      socket(put, 0.075, 0.26, 0.235, 0.05, 0.058);
      put(GEO.cone4, '#3a302a', 0, 0.185, 0.25, 0.022, 0.05, 0.02);
      maw(put, 0.075, 0.236, 0.075, 0.062, 5);
      put(GEO.cyl10, rope, 0, 0.5, -0.02, 0.095, 0.05, 0.095);       // ikatan pucuk
      put(GEO.cone8, cloth, 0, 0.6, -0.02, 0.17, 0.24, 0.15, Math.PI);
      for (const s of [-1, 1]) put(GEO.box, dirt, s * 0.12, 0.66, -0.02, 0.13, 0.1, 0.04, 0, s * -0.6);
    });
    eyes(head, 0.075, 0.262, 0.262, 0.015, '#ff3b1f');
    return { root, parts: { body, head } };
  },
  kunti() {
    const root = new THREE.Group(), dress = '#b9bcae', dress2 = '#969a8c', hair = '#17131a';
    const body = part(root, 0, 0, 0, (put) => {
      put(GEO.cone8, dress, 0, 0.78, 0, 0.42, 1.35, 0.34);
      put(GEO.ico1, dress, 0, 1.2, 0, 0.2, 0.32, 0.15);
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; put(GEO.cone4, k % 2 ? dress : dress2, Math.cos(a) * 0.32, 0.12, Math.sin(a) * 0.27, 0.12, 0.42, 0.05, Math.PI, 0, -a + Math.PI / 2); }
      for (const [x, y, z, s] of [[0.06, 1.18, 0.14, 0.07], [-0.04, 1.0, 0.19, 0.05], [0.1, 0.86, 0.21, 0.04]]) put(ball, '#3d3036', x, y, z, s, s * 1.7, 0.02); // noda lumpur
    });
    const head = part(root, 0, 1.42, 0, (put) => {
      put(GEO.cyl6, PALE, 0, 0.02, 0, 0.055, 0.2, 0.055);
      put(ball, PALE, 0, 0.22, 0.02, 0.158, 0.205, 0.165);
      socket(put, 0.066, 0.258, 0.158, 0.044, 0.05);
      for (const s of [-1, 1]) put(ball, '#6d5f66', s * 0.07, 0.165, 0.15, 0.012, 0.06, 0.02);   // jejak air mata
      maw(put, 0.105, 0.147, 0.062, 0.085, 6);
      put(GEO.ico1, hair, 0, 0.29, -0.045, 0.21, 0.205, 0.2);
      // rambut panjang menjuntai: belakang rapat, depan membingkai wajah
      for (let k = 0; k < 15; k++) { const a = Math.PI * (0.94 + (k / 14) * 1.12) , L = 0.95 + ((k * 7) % 5) * 0.09; put(GEO.cone4, hair, Math.cos(a) * 0.185, 0.32 - L / 2, Math.sin(a) * 0.17 - 0.03, 0.055, L, 0.04, Math.PI); }
      for (const [x, L] of [[-0.15, 0.95], [-0.125, 0.7], [0.15, 1.0], [0.13, 0.62], [0.022, 0.34]]) put(GEO.cone4, hair, x, 0.4 - L / 2, x === 0.022 ? 0.185 : 0.125, 0.034, L, 0.022, Math.PI);
    });
    eyes(head, 0.066, 0.258, 0.187, 0.016, '#fff4d6');
    const arm = (s: number) => part(root, s * 0.19, 1.34, 0, (put) => {
      put(GEO.cone8, dress, 0, 0, 0.2, 0.13, 0.42, 0.08, -Math.PI / 2);
      put(GEO.cyl6, PALE, 0, 0, 0.38, 0.032, 0.34, 0.032, Math.PI / 2);
      for (let k = -2; k <= 2; k++) { put(GEO.cone4, PALE, k * 0.023, 0, 0.62, 0.014, 0.17, 0.014, Math.PI / 2 + 0.25, 0, k * 0.12); put(GEO.cone4, K, k * 0.032, -0.025, 0.72, 0.01, 0.08, 0.01, Math.PI / 2 + 0.45, 0, k * 0.12); }
    });
    return { root, parts: { body, head, armL: arm(-1), armR: arm(1) } };
  },
  tuyul() {
    const root = new THREE.Group(), skin = '#8f9c82', skin2 = '#7c8a72';
    const body = part(root, 0, 0, 0, (put) => {
      put(GEO.ico1, skin, 0, 0.52, 0, 0.16, 0.2, 0.13);
      put(GEO.ico1, skin2, 0, 0.44, 0.05, 0.13, 0.11, 0.1);
      put(GEO.cyl10, '#b8ad8c', 0, 0.35, 0, 0.17, 0.13, 0.15);
      for (const s of [-1, 1]) put(GEO.box, '#5d6a56', s * 0.05, 0.6, 0.115, 0.07, 0.012, 0.02, 0, s * 0.2);
    });
    const head = part(root, 0, 0.74, 0, (put) => {
      put(ball, skin, 0, 0.19, 0, 0.225, 0.22, 0.215);
      put(ball, skin2, 0, 0.05, 0.05, 0.15, 0.1, 0.13);
      for (const s of [-1, 1]) { put(GEO.cone4, skin2, s * 0.25, 0.19, 0, 0.06, 0.2, 0.03, 0, -s * 1.1); }
      socket(put, 0.092, 0.2, 0.187, 0.066, 0.075);
      maw(put, 0.052, 0.178, 0.1, 0.045, 8);
    });
    eyes(head, 0.092, 0.205, 0.217, 0.026, '#ffe14a');
    const limb = (x: number, y: number, len: number, r: number) => part(root, x, y, 0, (put) => { put(GEO.cyl6, skin, 0, -len / 2, 0, r, len, r); put(ball, skin2, 0, -len, 0.03, r * 1.3, r, r * 1.9); });
    return { root, parts: { body, head, armL: limb(-0.17, 0.64, 0.3, 0.035), armR: limb(0.17, 0.64, 0.3, 0.035), legL: limb(-0.075, 0.32, 0.29, 0.045), legR: limb(0.075, 0.32, 0.29, 0.045) } };
  },
  genderuwo() {
    const root = new THREE.Group(), fur = '#33262a', fur2 = '#46353a', skin = '#5c4644';
    const tufts = (put: Put, n: number, cx: number, cy: number, rx: number, ry: number, rz: number, L: number) => {
      for (let k = 0; k < n; k++) { const a = k * 2.399, v = 1 - (2 * (k + 0.5)) / n, h = Math.sqrt(1 - v * v); put(GEO.cone4, k % 3 ? fur : fur2, cx + Math.cos(a) * h * rx, cy + v * ry - L * 0.3, Math.sin(a) * h * rz, 0.1, L, 0.07, Math.PI - Math.sin(a) * 0.35, Math.cos(a) * 0.35); }
    };
    const body = part(root, 0, 0, 0, (put) => {
      put(GEO.ico1, fur, 0, 1.45, -0.02, 0.56, 0.6, 0.42);
      put(GEO.ico1, fur2, 0, 1.0, 0.03, 0.45, 0.42, 0.37);
      tufts(put, 46, 0, 1.35, 0.54, 0.7, 0.42, 0.36);
      put(ball, skin, 0, 1.42, 0.33, 0.27, 0.25, 0.1);
    });
    const head = part(root, 0, 1.95, 0.14, (put) => {
      put(GEO.ico1, fur, 0, 0.14, -0.04, 0.29, 0.31, 0.27);
      put(ball, skin, 0, 0.09, 0.11, 0.2, 0.2, 0.16);
      put(GEO.box, fur, 0, 0.22, 0.24, 0.32, 0.06, 0.09);                 // alis tebal
      socket(put, 0.085, 0.145, 0.235, 0.05, 0.036);
      put(ball, '#3f2f2e', 0, 0.065, 0.26, 0.06, 0.04, 0.04);
      maw(put, -0.045, 0.23, 0.125, 0.06, 7);
      for (const s of [-1, 1]) put(GEO.cone6, '#e0d6b4', s * 0.09, 0.0, 0.265, 0.025, 0.15, 0.025);  // taring bawah
      for (let k = 0; k < 14; k++) { const a = (k / 13) * Math.PI * 1.3 - Math.PI * 0.15; put(GEO.cone4, k % 2 ? fur : fur2, Math.cos(a) * 0.27, 0.17 + Math.sin(a) * 0.27, 0.03, 0.08, 0.3, 0.07, 0, a - Math.PI / 2); }
      for (let k = -3; k <= 3; k++) put(GEO.cone4, fur2, k * 0.05, -0.2, 0.17, 0.05, 0.24, 0.04, Math.PI);
    });
    eyes(head, 0.085, 0.147, 0.262, 0.024, '#ff1f12');
    const arm = (s: number) => part(root, s * 0.55, 1.72, 0.04, (put) => {
      put(GEO.ico1, fur, 0, -0.08, 0, 0.21, 0.24, 0.2);
      put(GEO.cyl6, fur, 0, -0.55, 0.05, 0.14, 0.95, 0.14, -0.1);
      for (let k = 0; k < 14; k++) { const a = k * 2.4; put(GEO.cone4, k % 2 ? fur : fur2, Math.cos(a) * 0.14, -0.15 - k * 0.055, 0.03 + Math.sin(a) * 0.14, 0.07, 0.26, 0.05, Math.PI, Math.cos(a) * 0.4); }
      put(ball, skin, 0, -1.08, 0.1, 0.13, 0.13, 0.12);
      for (let k = -2; k <= 2; k++) put(GEO.cone4, '#d2c7a4', k * 0.05, -1.24, 0.15, 0.024, 0.18, 0.024, Math.PI - 0.3);
    });
    const leg = (s: number) => part(root, s * 0.24, 0.85, 0, (put) => { put(GEO.cyl6, fur, 0, -0.38, 0, 0.18, 0.78, 0.18); put(ball, skin, 0, -0.78, 0.1, 0.16, 0.08, 0.26); for (let k = 0; k < 10; k++) { const a = k * 2.4; put(GEO.cone4, k % 2 ? fur : fur2, Math.cos(a) * 0.17, -0.1 - k * 0.06, Math.sin(a) * 0.17, 0.08, 0.26, 0.06, Math.PI, Math.cos(a) * 0.3); } });
    return { root, parts: { body, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) } };
  },
  suster() {
    const root = new THREE.Group(), uni = '#b7bcb6', uni2 = '#8f958f', hair = '#141117';
    const body = part(root, 0, 0, 0, (put) => {
      put(GEO.ico1, uni, 0, 0.34, -0.1, 0.23, 0.17, 0.32, -0.45);
      put(GEO.ico1, uni2, 0, 0.17, -0.55, 0.24, 0.14, 0.36);
      put(GEO.cone8, uni, 0, 0.13, -0.85, 0.28, 0.6, 0.12, Math.PI / 2);
      for (const s of [-1, 1]) { put(GEO.cyl6, PALE, s * 0.12, 0.07, -1.25, 0.045, 0.62, 0.045, Math.PI / 2, 0, s * 0.18); put(ball, '#4a4a4c', s * 0.17, 0.07, -1.58, 0.06, 0.05, 0.1); }
      put(ball, '#4b3a3c', 0.09, 0.42, 0.05, 0.08, 0.07, 0.06);
    });
    const head = part(root, 0, 0.52, 0.2, (put) => {
      put(ball, PALE, 0, 0.12, 0.03, 0.15, 0.185, 0.155);
      socket(put, 0.062, 0.15, 0.155, 0.04, 0.03);
      maw(put, 0.03, 0.152, 0.085, 0.045, 8);
      put(GEO.ico1, hair, 0, 0.17, -0.04, 0.195, 0.19, 0.185);
      for (let k = 0; k < 13; k++) { const a = Math.PI * (0.92 + (k / 12) * 1.16), L = 0.5 + ((k * 5) % 4) * 0.07; put(GEO.cone4, hair, Math.cos(a) * 0.17, 0.2 - L / 2, Math.sin(a) * 0.15 - 0.02, 0.055, L, 0.04, Math.PI); }
      for (const [x, L] of [[-0.13, 0.55], [0.13, 0.6], [-0.045, 0.27]]) put(GEO.cone4, hair, x, 0.3 - L / 2, 0.14, 0.04, L, 0.022, Math.PI);
      put(GEO.box, uni, 0, 0.36, 0.02, 0.24, 0.09, 0.12, -0.2);          // topi perawat
      put(GEO.box, '#46606a', 0, 0.36, 0.085, 0.24, 0.02, 0.01, -0.2);
    });
    eyes(head, 0.062, 0.15, 0.184, 0.014, '#e9f4ff');
    const arm = (s: number) => part(root, s * 0.22, 0.42, 0.08, (put) => {
      put(GEO.cyl6, uni, s * 0.05, -0.08, 0.12, 0.06, 0.34, 0.06, 1.1);
      put(GEO.cyl6, PALE, s * 0.07, -0.26, 0.38, 0.034, 0.4, 0.034, 1.15);
      for (let k = -2; k <= 2; k++) put(GEO.cone4, PALE, s * 0.07 + k * 0.022, -0.37, 0.62, 0.014, 0.15, 0.014, Math.PI / 2, 0, k * 0.15);
    });
    return { root, parts: { body, head, armL: arm(-1), armR: arm(1) } };
  },
  rata() {
    const root = new THREE.Group(), hair = '#1a161c', skin = '#d3cfbe';
    const body = part(root, 0, 0, 0, (put) => {
      for (const s of [-1, 1]) { put(GEO.cyl6, skin, s * 0.08, 0.3, 0, 0.045, 0.55, 0.045); put(GEO.box, K, s * 0.08, 0.05, 0.03, 0.1, 0.09, 0.2); put(GEO.cyl6, '#c6c8c4', s * 0.08, 0.17, 0, 0.052, 0.2, 0.052); }
      put(GEO.cone8, '#4a5366', 0, 0.72, 0, 0.27, 0.6, 0.23);
      put(GEO.ico1, '#bfc2ba', 0, 1.02, 0, 0.18, 0.27, 0.135);
      for (const s of [-1, 1]) { put(GEO.cyl6, '#bfc2ba', s * 0.2, 1.08, 0, 0.055, 0.24, 0.055, 0, s * 0.15); put(GEO.cyl6, skin, s * 0.225, 0.82, 0.01, 0.034, 0.42, 0.034); put(ball, skin, s * 0.23, 0.6, 0.02, 0.04, 0.06, 0.03); }
      put(GEO.cone4, '#5b2730', 0, 1.02, 0.135, 0.04, 0.22, 0.02, Math.PI);
    });
    const head = part(root, 0, 1.24, 0, (put) => {
      put(GEO.cyl6, skin, 0, 0.0, 0, 0.05, 0.12, 0.05);
      put(ball, skin, 0, 0.18, 0.02, 0.15, 0.19, 0.155);                 // wajah polos tanpa mata, hidung, mulut
      for (const s of [-1, 1]) put(ball, '#bdb8a6', s * 0.06, 0.205, 0.155, 0.036, 0.024, 0.018);
      put(GEO.ico1, hair, 0, 0.24, -0.04, 0.19, 0.185, 0.18);
      for (let k = 0; k < 13; k++) { const a = Math.PI * (0.95 + (k / 12) * 1.1), L = 0.62; put(GEO.cone4, hair, Math.cos(a) * 0.17, 0.26 - L / 2, Math.sin(a) * 0.15 - 0.03, 0.055, L, 0.045, Math.PI); }
      for (const x of [-0.13, 0.13]) put(GEO.cone4, hair, x, 0.1, 0.11, 0.036, 0.55, 0.024, Math.PI);
      for (let k = -2; k <= 2; k++) put(GEO.box, hair, k * 0.045, 0.335, 0.13, 0.043, 0.1, 0.03, -0.35);
    });
    return { root, parts: { body, head } };
  },
};

const HOP = 0.62;
/** kecepatan mengejar (m/s). Wira berjalan 3,5 dan berlari 7,4. */
const CHASE: Record<GhostKind, number> = { pocong: 3.1, kunti: 3.9, tuyul: 4.8, genderuwo: 4.4, suster: 2.1, rata: 2.8 };
const STROLL = 1.1;
/** jarak hantu mulai mendekat, dan jarak ia menyerah (meter jalan kaki) */
const NOTICE = 22, GIVE_UP = 40;
/** paling lama mengejar, lalu istirahat (detik) */
const CHASE_TIME = 22, REST = 9;
const FADE = 1.1;

/** satu hantu */
export class Ghost {
  readonly model: Model;
  readonly pos = new THREE.Vector3(0, TUNNEL_Y, 0);
  yaw = 0;
  state: 'wander' | 'chase' | 'fade' | 'gone' = 'gone';
  /** waktu di keadaan sekarang; saat 'gone' = hitung mundur muncul lagi */
  timer = 0;
  private rest = 0;
  private phase = Math.random() * 9;
  private stepT = 0;
  private route: Int16Array | null = null;

  constructor(readonly kind: GhostKind, scene: THREE.Object3D) {
    this.model = MODELS[kind]();
    this.model.root.visible = false;
    scene.add(this.model.root);
  }

  spawn(x: number, z: number): void {
    this.pos.set(x, TUNNEL_Y, z);
    this.yaw = Math.random() * Math.PI * 2;
    this.state = 'wander';
    this.timer = 0;
    this.rest = 0;
    this.route = null;
    this.model.root.scale.setScalar(1);
  }

  /** memudar pelan ke dalam lantai */
  fade(): void { this.state = 'fade'; this.timer = 0; }

  /** melangkah ke ubin tetangga yang jaraknya lebih kecil di `field`; false bila sudah sampai / buntu */
  private follow(field: Int16Array, speed: number, dt: number): boolean {
    const [i, j] = tileOf(this.pos.x, this.pos.z), at = (a: number, b: number) => field[b * TX + a];
    let best = at(i, j), bi = i, bj = j;
    if (best <= 0) return false;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const d = at(i + di, j + dj);
      // serong hanya bila kedua ubin di sampingnya terbuka
      if (d < 0 || d >= best || (di && dj && (at(i + di, j) < 0 || at(i, j + dj) < 0))) continue;
      best = d; bi = i + di; bj = j + dj;
    }
    this.toward(tileX(bi), tileZ(bj), speed, dt);
    return true;
  }

  private toward(x: number, z: number, speed: number, dt: number): void {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.01) return;
    const m = Math.min(d, speed * dt);
    this.pos.x += (dx / d) * m;
    this.pos.z += (dz / d) * m;
    const turn = Math.atan2(dx, dz) - this.yaw;
    this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 5);
  }

  /**
   * @param field    jarak jalan kaki hantu dari pemain (-1 = tidak terjangkau)
   * @param mayChase false = jangan mengejar dulu (pemain di ruang aman, baru tersentuh, atau sudah cukup banyak pengejar)
   */
  update(dt: number, player: THREE.Vector3, field: Int16Array, mayChase: boolean, emit: (e: GhostEvent) => void): void {
    const { root, parts: P } = this.model;
    if (this.state === 'gone') return;
    this.timer += dt;
    this.phase += dt;
    if (this.state === 'fade') {
      const k = Math.min(1, this.timer / FADE);
      root.position.y = this.pos.y - k * 0.6;
      root.scale.set(1 - k * 0.5, Math.max(0.01, 1 - k), 1 - k * 0.5);
      if (k >= 1) { this.state = 'gone'; this.timer = 18 + Math.random() * 12; root.visible = false; }
      return;
    }
    const d = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
    const [i, j] = tileOf(this.pos.x, this.pos.z);
    const steps = field[j * TX + i], path = steps < 0 ? Infinity : steps * TILE;
    const vol = THREE.MathUtils.clamp(1 - d / 26, 0, 1);

    // ---------- berkeliling ↔ mengejar ----------
    if (this.state === 'wander') {
      this.rest -= dt;
      if (mayChase && this.rest <= 0 && path < NOTICE) {
        this.state = 'chase';
        this.timer = 0;
        const s = ({ genderuwo: 'growl', tuyul: 'giggle', kunti: 'whisper' } as const)[this.kind as 'kunti'];
        if (s) emit({ t: 'sound', s, vol: 0.25 + vol * 0.4 });
      }
    } else if (!mayChase || path > GIVE_UP || this.timer > CHASE_TIME) {
      this.state = 'wander';
      this.rest = REST;
      this.route = null;
    }
    const chasing = this.state === 'chase';
    let speed = chasing ? CHASE[this.kind] : STROLL, lift = 0;

    // ---------- gaya bergerak ----------
    const swing = Math.sin(this.phase * (2 + speed * 1.7));
    switch (this.kind) {
      case 'pocong': {
        this.stepT += dt;
        const k = (this.stepT % HOP) / HOP;
        if (this.stepT >= HOP) { this.stepT -= HOP; emit({ t: 'sound', s: 'hop', vol: vol * 0.7 }); }
        lift = k > 0.25 ? Math.sin(((k - 0.25) / 0.75) * Math.PI) * (chasing ? 0.34 : 0.16) : 0;
        speed = k > 0.25 ? speed / 0.75 : 0;
        root.rotation.x = lift * 0.25;
        P.head.rotation.z = Math.sin(this.phase * 1.3) * 0.12;
        break;
      }
      case 'kunti':
        lift = 0.28 + Math.sin(this.phase * 2) * 0.1;
        for (const [k, s] of [['armL', 1], ['armR', -1]] as const) P[k].rotation.set((chasing ? -0.1 : 0.9) + Math.sin(this.phase * 2.4 + s) * 0.1, s * 0.18, 0);
        P.head.rotation.z = Math.sin(this.phase * 1.7) * 0.15;
        break;
      case 'tuyul':
        P.legL.rotation.x = swing; P.legR.rotation.x = -swing;
        P.armL.rotation.x = (chasing ? -1.5 : 0) - swing * 0.5; P.armR.rotation.x = (chasing ? -1.5 : 0) + swing * 0.5;
        P.head.rotation.z = Math.sin(this.phase * 3) * 0.15;
        lift = Math.abs(swing) * 0.05;
        break;
      case 'genderuwo': {
        this.stepT += dt * speed;
        if (this.stepT > 1.65) { this.stepT = 0; emit({ t: 'sound', s: 'step', vol: vol * 0.7 }); }
        P.legL.rotation.x = swing * 0.55; P.legR.rotation.x = -swing * 0.55;
        const reach = chasing ? -1.25 : 0;
        P.armL.rotation.x = reach - swing * 0.45; P.armR.rotation.x = reach + swing * 0.45;
        P.body.rotation.z = swing * 0.05;
        break;
      }
      case 'suster':
        this.stepT += dt;
        if (this.stepT > 1.5) { this.stepT = 0; emit({ t: 'sound', s: 'scrape', vol: vol * 0.7 }); }
        P.armL.rotation.x = swing * 0.55; P.armR.rotation.x = -swing * 0.55;
        P.body.rotation.y = swing * 0.08;
        P.head.rotation.set(-0.25, Math.sin(this.phase * 0.9) * 0.2, Math.sin(this.phase * 1.4) * 0.15);
        break;
      case 'rata':
        root.rotation.z = swing * 0.05;
        P.head.rotation.z = Math.sin(this.phase * 0.7) * 0.15;
        lift = Math.abs(swing) * 0.03;
        break;
    }

    // ---------- melangkah ----------
    if (chasing) {
      if (canSee(this.pos.x, this.pos.z, player.x, player.z, true)) this.toward(player.x, player.z, speed, dt);
      else this.follow(field, speed, dt);
    } else {
      this.route ??= distanceField(...pickSpot((s) => Math.hypot(s.x - this.pos.x, s.z - this.pos.z) > 8), true);
      if (speed && !this.follow(this.route, speed, dt)) this.route = null;
    }
    if (chasing && d < 1.1) { this.fade(); emit({ t: 'touch', ghost: this }); return; }
    root.visible = d < 60;
    root.position.set(this.pos.x, this.pos.y + lift, this.pos.z);
    root.rotation.y = this.yaw;
  }
}

/** titik acak yang memenuhi syarat; bila tidak ada, titik acak mana saja */
function pickSpot(ok: (s: { x: number; z: number }) => boolean): [number, number] {
  const good = HAUNT_SPOTS.filter(ok), from = good.length ? good : HAUNT_SPOTS;
  const s = from[Math.floor(Math.random() * from.length)];
  return [s.x, s.z];
}

/** jumlah hantu tiap jenis */
export const GHOST_COUNT: Record<GhostKind, number> = { pocong: 2, kunti: 2, tuyul: 1, genderuwo: 1, suster: 1, rata: 2 };
/** paling banyak yang mengejar bersamaan */
const MAX_CHASERS = 2;
/** ruangan asal: hantu pertama tiap jenis ada di sini saat pemain masuk */
const HAUNTS: Record<GhostKind, keyof typeof ROOMS> = { pocong: 'crypt', suster: 'clinic', rata: 'classroom', kunti: 'well', tuyul: 'depot', genderuwo: 'prison' };

export class Ghosts {
  readonly list: Ghost[] = [];
  private field = new Int16Array(TX * TZ);
  private fieldT = 0;
  /** jeda sebelum hantu boleh mengejar (lagi), supaya pemain sempat menjauh */
  calm = 6;

  constructor(parent: THREE.Object3D) {
    for (const kind of Object.keys(GHOST_COUNT) as GhostKind[]) for (let n = 0; n < GHOST_COUNT[kind]; n++) this.list.push(new Ghost(kind, parent));
  }

  /** sebar ulang semua hantu, dipanggil tiap pemain masuk */
  scatter(player: THREE.Vector3): void {
    const seen = new Set<GhostKind>();
    for (const g of this.list) {
      const R = ROOMS[HAUNTS[g.kind]];
      if (!seen.has(g.kind) && Math.hypot(R.x - player.x, R.z - player.z) > 14) g.spawn(R.x, R.z);
      else this.place(g, player);
      seen.add(g.kind);
    }
    this.calm = 7;
  }

  /** muncul jauh dari pemain dan di luar pandangannya, tidak pernah tiba-tiba di depan mata */
  private place(g: Ghost, player: THREE.Vector3): void {
    const far = (s: { x: number; z: number }) => Math.hypot(s.x - player.x, s.z - player.z);
    const alone = (s: { x: number; z: number }) => this.list.every((o) => o === g || o.state === 'gone' || Math.hypot(o.pos.x - s.x, o.pos.z - s.z) > 6);
    const hidden = HAUNT_SPOTS.some((s) => far(s) > 18 && alone(s) && !canSee(player.x, player.z, s.x, s.z));
    g.spawn(...pickSpot((s) => alone(s) && (hidden ? far(s) > 18 && !canSee(player.x, player.z, s.x, s.z) : far(s) > 30)));
  }

  update(dt: number, player: THREE.Vector3, emit: (e: GhostEvent) => void): void {
    this.calm -= dt;
    this.fieldT -= dt;
    if (this.fieldT <= 0) { this.fieldT = 0.25; distanceField(player.x, player.z, true, this.field); }
    const reachable = hauntedAt(player.x, player.z);
    let chasers = this.list.filter((g) => g.state === 'chase').length;
    for (const g of this.list) {
      if (g.state === 'gone') { g.timer -= dt; if (g.timer <= 0) this.place(g, player); continue; }
      const was = g.state === 'chase';
      g.update(dt, player, this.field, this.calm <= 0 && reachable && (was || chasers < MAX_CHASERS), emit);
      if (!was && g.state === 'chase') chasers++;
      if (!hauntedAt(g.pos.x, g.pos.z)) this.place(g, player);
    }
  }

  /** jarak lurus ke hantu terdekat */
  nearest(player: THREE.Vector3): number {
    let d = Infinity;
    for (const g of this.list) if (g.state !== 'gone' && g.state !== 'fade') d = Math.min(d, Math.hypot(g.pos.x - player.x, g.pos.z - player.z));
    return d;
  }
}
