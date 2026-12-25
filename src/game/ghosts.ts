import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import { CORRIDORS, ROOMS, ROOM_LIST, TILE, TUNNEL_Y, TX, TZ, canSee, distanceField, openAt, roomAt, tileOf, tileX, tileZ } from '../world/tunnelMap';

/**
 * HANTU TROWONGAN. Setiap jenis punya cara menakuti sendiri:
 *  - pocong      : melompat mendekat hanya saat TIDAK dilihat; membeku bila disorot pandangan
 *  - kuntilanak  : tak terlihat, lalu muncul menjerit dan melesat ke arah pemain
 *  - tuyul       : berlari cepat, mencuri lilin, lalu kabur sambil terkikik
 *  - genderuwo   : berpatroli dan mengejar (lebih cepat dari jalan, lebih lambat dari lari)
 *  - suster      : merayap pelan tetapi tidak pernah menyerah
 *  - muka rata   : berdiri membelakangi; berbalik bila didekati
 * Hantu hanya ada di layar masing-masing pemain dan tidak dikirim ke server.
 */
export type GhostKind = 'pocong' | 'kunti' | 'tuyul' | 'genderuwo' | 'suster' | 'rata';
export const GHOST_NAME: Record<GhostKind, [string, string]> = {
  pocong: ['Pocong, the wrapped ghost', 'Pocong'],
  kunti: ['Kuntilanak, the screaming lady', 'Kuntilanak'],
  tuyul: ['Tuyul, the little thief', 'Tuyul'],
  genderuwo: ['Genderuwo, the hairy giant', 'Genderuwo'],
  suster: ['The crawling nurse', 'Suster Ngesot'],
  rata: ['The faceless student', 'Hantu Muka Rata'],
};

export type GhostEvent =
  /** pemain tertangkap: dikembalikan ke tempat lilin terakhir */
  | { t: 'catch'; ghost: Ghost }
  /** hanya mengagetkan: lilin tertiup padam sebentar */
  | { t: 'boo'; ghost: Ghost }
  | { t: 'steal'; ghost: Ghost }
  | { t: 'sound'; s: 'hop' | 'growl' | 'step' | 'scrape' | 'giggle' | 'shriek'; vol: number };

interface Model {
  root: THREE.Group;
  /** tinggi wajah dari lantai, untuk adegan kejutan */ faceY: number;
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
    return { root, faceY: 1.56, parts: { body, head } };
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
    return { root, faceY: 1.63, parts: { body, head, armL: arm(-1), armR: arm(1) } };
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
    return { root, faceY: 0.92, parts: { body, head, armL: limb(-0.17, 0.64, 0.3, 0.035), armR: limb(0.17, 0.64, 0.3, 0.035), legL: limb(-0.075, 0.32, 0.29, 0.045), legR: limb(0.075, 0.32, 0.29, 0.045) } };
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
    return { root, faceY: 2.05, parts: { body, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) } };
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
    return { root, faceY: 0.65, parts: { body, head, armL: arm(-1), armR: arm(1) } };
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
    // mulut baru muncul saat ia berbalik dan menjerit
    const mouth = part(head, 0, 0, 0, (put) => maw(put, 0.115, 0.168, 0.09, 0.085, 9));
    mouth.visible = false;
    return { root, faceY: 1.42, parts: { body, head, mouth } };
  },
};

const HOP = 0.62;
/** satu hantu di labirin */
export class Ghost {
  readonly model: Model;
  readonly pos = new THREE.Vector3(0, TUNNEL_Y, 0);
  yaw = 0;
  state: 'idle' | 'hunt' | 'flee' | 'turn' | 'gone' = 'gone';
  /** waktu di keadaan sekarang; saat 'gone' = hitung mundur muncul lagi */
  timer = 0;
  private phase = Math.random() * 9;
  private stepT = 0;
  private route: Int16Array | null = null;
  private routeT = 0;

  /** berapa lama pocong ditatap (detik) */
  private stared = 0;

  constructor(readonly kind: GhostKind, scene: THREE.Object3D) {
    this.model = MODELS[kind]();
    this.model.root.visible = false;
    scene.add(this.model.root);
  }

  spawn(x: number, z: number, yaw: number): void {
    this.pos.set(x, TUNNEL_Y, z);
    this.yaw = yaw;
    this.state = 'idle';
    this.stared = 0;
    this.timer = 0;
    this.route = null;
    if (this.model.parts.mouth) this.model.parts.mouth.visible = false;
  }

  /** dibaca ulang setelah `emit`, karena penerima bisa menghilangkan hantu ini */
  get gone(): boolean { return this.state === 'gone'; }

  vanish(seconds: number): void { this.state = 'gone'; this.timer = seconds; this.model.root.visible = false; }

  /** melangkah ke ubin tetangga yang jaraknya lebih kecil di `field`; false bila sudah sampai / buntu */
  private follow(field: Int16Array, speed: number, dt: number): boolean {
    const [i, j] = tileOf(this.pos.x, this.pos.z);
    let best = field[j * TX + i], bi = i, bj = j;
    if (best <= 0) return false;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const d = field[(j + dj) * TX + i + di];
      if (d >= 0 && d < best) { best = d; bi = i + di; bj = j + dj; }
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
    this.face(Math.atan2(dx, dz), dt, 8);
  }

  private face(yaw: number, dt: number, k: number): void {
    const d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += d * Math.min(1, dt * k);
  }

  /**
   * @param field  jarak jalan kaki dari pemain
   * @param look   arah pandang kamera (mendatar, panjang 1)
   * @param canHit false = jangan menakuti dulu (baru saja ada kejutan, atau pemain di ruang aman)
   */
  update(dt: number, player: THREE.Vector3, field: Int16Array, look: THREE.Vector3, canHit: boolean, emit: (e: GhostEvent) => void): void {
    const root = this.model.root;
    if (this.state === 'gone') return;
    this.timer += dt;
    this.phase += dt;
    const dx = player.x - this.pos.x, dz = player.z - this.pos.z, d = Math.hypot(dx, dz);
    const [i, j] = tileOf(this.pos.x, this.pos.z);
    const steps = field[j * TX + i], path = steps < 0 ? Infinity : steps * TILE;
    const sees = d < 20 && canSee(this.pos.x, this.pos.z, player.x, player.z);
    const toPlayer = Math.atan2(dx, dz);
    const vol = THREE.MathUtils.clamp(1 - path / 26, 0, 1);
    const hunt = (speed: number) => { if (sees && d < 5) this.toward(player.x, player.z, speed, dt); else this.follow(field, speed, dt); };
    let show = d < 26;
    let lift = 0;
    const P = this.model.parts;

    switch (this.kind) {
      case 'pocong': {
        // dilihat = ada di depan kamera dan tidak terhalang dinding
        const watched = sees && (-dx * look.x - dz * look.z) / Math.max(d, 0.01) > 0.45;
        if (this.state === 'idle' && canHit && path < 20) { this.state = 'hunt'; this.timer = 0; }
        if (this.state === 'hunt' && (path > 34 || !canHit)) this.state = 'idle';
        if (this.state === 'hunt' && !watched) {
          this.stepT += dt;
          const k = (this.stepT % HOP) / HOP;
          if (k > 0.25) { hunt(3.6); lift = Math.sin(((k - 0.25) / 0.75) * Math.PI) * 0.34; }
          if (this.stepT >= HOP) { this.stepT -= HOP; emit({ t: 'sound', s: 'hop', vol }); }
        } else if (sees) this.face(toPlayer, dt, 5);
        // kalah bila ditatap terus dari dekat: jalan terbuka lagi, tidak perlu menerobosnya
        this.stared = watched && d < 11 ? this.stared + dt : Math.max(0, this.stared - dt);
        if (this.stared > 3.5) { this.vanish(25); emit({ t: 'sound', s: 'scrape', vol: 0.6 }); return; }
        P.head.rotation.z = watched ? Math.sin(this.phase * 1.3) * 0.22 : 0;
        root.rotation.x = lift * 0.25;
        if (canHit && d < 1.15) emit({ t: 'catch', ghost: this });
        break;
      }
      case 'kunti': {
        lift = 0.28 + Math.sin(this.phase * 2) * 0.1;
        if (this.state === 'idle') {
          show = false;
          if (canHit && sees && d < 7.5) { this.state = 'hunt'; this.timer = 0; this.yaw = toPlayer; emit({ t: 'sound', s: 'shriek', vol: 1 }); }
        } else {
          this.face(toPlayer, dt, 20);
          // menggantung sejenak, lalu melesat
          if (this.timer > 0.55) this.toward(player.x, player.z, 9.5, dt);
          if (this.timer > 3.5) this.vanish(45);
          else if (d < 1.3) emit({ t: 'boo', ghost: this });
        }
        for (const [k, s] of [['armL', 1], ['armR', -1]] as const) P[k].rotation.set(-0.15 + Math.sin(this.phase * 5 + s) * 0.12, s * 0.18, 0);
        P.head.rotation.z = Math.sin(this.phase * 1.7) * 0.18;
        break;
      }
      case 'tuyul': {
        const run = Math.sin(this.phase * 17);
        if (this.state === 'idle') { if (canHit && sees && d < 13) { this.state = 'hunt'; this.timer = 0; emit({ t: 'sound', s: 'giggle', vol: 0.8 }); } }
        else if (this.state === 'hunt') {
          hunt(7.8);
          if (d < 1.1) { emit({ t: 'steal', ghost: this }); this.state = 'flee'; this.timer = 0; this.route = null; }
          else if (this.timer > 9 || !canHit) { this.state = 'flee'; this.timer = 0; this.route = null; }
        } else if (this.state === 'flee') {
          if (!this.route) { const far = randomCorridor((k) => { const [a, b] = tileOf(k.x, k.z), v = field[b * TX + a]; return v < 0 || v > 14; }); this.route = distanceField(far.x, far.z); }
          if (!this.follow(this.route, 8.5, dt) || (this.timer > 2.5 && d > 15)) this.vanish(50);
        }
        const moving = this.state !== 'idle';
        P.legL.rotation.x = moving ? run : 0; P.legR.rotation.x = moving ? -run : 0;
        P.armL.rotation.x = moving ? -1.6 - run * 0.5 : 0; P.armR.rotation.x = moving ? -1.6 + run * 0.5 : 0;
        P.head.rotation.z = Math.sin(this.phase * 3) * 0.15;
        lift = moving ? Math.abs(run) * 0.06 : 0;
        break;
      }
      case 'genderuwo': {
        let speed = 1.5;
        if (this.state === 'idle') {
          this.routeT -= dt;
          if (!this.route || this.routeT <= 0) { const k = CORRIDORS[Math.floor(Math.random() * CORRIDORS.length)]; this.route = distanceField(k.x, k.z); this.routeT = 40; }
          if (!this.walkable(this.route, speed, dt)) this.route = null;
          if (canHit && ((sees && d < 13) || path < 9)) { this.state = 'hunt'; this.timer = 0; emit({ t: 'sound', s: 'growl', vol: 1 }); }
        } else {
          speed = 4.7;
          hunt(speed);
          if (path > 30 || this.timer > 16 || !canHit) { this.state = 'idle'; this.route = null; }
        }
        const s = Math.sin(this.phase * speed * 1.9);
        this.stepT += dt * speed;
        if (this.stepT > 1.65) { this.stepT = 0; emit({ t: 'sound', s: 'step', vol }); }
        P.legL.rotation.x = s * 0.55; P.legR.rotation.x = -s * 0.55;
        const reach = this.state === 'hunt' ? -1.25 : 0;
        P.armL.rotation.x = reach - s * 0.45; P.armR.rotation.x = reach + s * 0.45;
        P.body.rotation.z = s * 0.05;
        if (canHit && d < 1.5) emit({ t: 'catch', ghost: this });
        break;
      }
      case 'suster': {
        if (this.state === 'idle' && canHit && path < 18) { this.state = 'hunt'; this.timer = 0; }
        if (this.state === 'hunt' && (path > 32 || !canHit)) this.state = 'idle';
        const s = Math.sin(this.phase * 4.2);
        if (this.state === 'hunt') {
          hunt(1.2 + Math.max(0, s) * 1.9);
          this.stepT += dt;
          if (this.stepT > 1.5) { this.stepT = 0; emit({ t: 'sound', s: 'scrape', vol }); }
          P.armL.rotation.x = s * 0.55; P.armR.rotation.x = -s * 0.55;
          P.body.rotation.y = s * 0.08;
        }
        P.head.rotation.set(-0.25, Math.sin(this.phase * 0.9) * 0.2, Math.sin(this.phase * 2.3) * 0.25);
        if (canHit && d < 1.15) emit({ t: 'catch', ghost: this });
        break;
      }
      case 'rata': {
        if (this.state === 'idle') {
          P.head.rotation.z = Math.sin(this.phase * 0.7) * 0.08;
          if (canHit && sees && d < 3) { this.state = 'turn'; this.timer = 0; }
        } else {
          // kepala berputar lebih dulu, tubuh menyusul
          this.face(toPlayer, dt, this.timer < 0.35 ? 2 : 10);
          P.head.rotation.y = this.timer < 0.35 ? Math.min(2.6, this.timer * 8) : THREE.MathUtils.damp(P.head.rotation.y, 0, 9, dt);
          if (this.timer > 0.75) { P.mouth.visible = true; P.head.rotation.y = 0; emit({ t: 'boo', ghost: this }); }
        }
        break;
      }
    }
    if (this.gone) return;
    root.visible = show;
    root.position.set(this.pos.x, this.pos.y + lift, this.pos.z);
    root.rotation.y = this.yaw;
  }

  /** seperti follow, tetapi hantu patroli tidak masuk ruang aman */
  private walkable(field: Int16Array, speed: number, dt: number): boolean {
    const ox = this.pos.x, oz = this.pos.z;
    if (!this.follow(field, speed, dt)) return false;
    if (roomAt(this.pos.x, this.pos.z)?.safe && !roomAt(ox, oz)?.safe) { this.pos.x = ox; this.pos.z = oz; return false; }
    return true;
  }
}

const randomCorridor = (ok: (k: (typeof CORRIDORS)[number]) => boolean) => {
  for (let n = 0; n < 60; n++) { const k = CORRIDORS[Math.floor(Math.random() * CORRIDORS.length)]; if (ok(k)) return k; }
  return CORRIDORS[0];
};

/** jumlah hantu tiap jenis di seluruh labirin */
export const GHOST_COUNT: Record<GhostKind, number> = { pocong: 6, kunti: 7, tuyul: 4, genderuwo: 3, suster: 4, rata: 5 };
/** ruangan kesukaan: minimal satu hantu jenis itu selalu ada di sini saat pemain masuk trowongan */
const HAUNTS: Partial<Record<GhostKind, { room: keyof typeof ROOMS; dx: number; dz: number; yaw: number }[]>> = {
  pocong: [{ room: 'crypt', dx: 0, dz: 0, yaw: 0 }],
  suster: [{ room: 'clinic', dx: 3, dz: 2.5, yaw: 0 }],
  rata: [{ room: 'classroom', dx: 0, dz: -6.4, yaw: Math.PI }, { room: 'statues', dx: 0, dz: -4, yaw: Math.PI }],
  kunti: [{ room: 'well', dx: 0, dz: -1, yaw: 0 }, { room: 'prison', dx: 0, dz: 0, yaw: 0 }],
  tuyul: [{ room: 'depot', dx: 6, dz: 0, yaw: 0 }],
};

export class Ghosts {
  readonly list: Ghost[] = [];
  private field = new Int16Array(TX * TZ);
  private fieldT = 0;
  /** jeda setelah kejutan, supaya pemain sempat bernapas */
  calm = 6;

  constructor(parent: THREE.Object3D) {
    for (const kind of Object.keys(GHOST_COUNT) as GhostKind[]) for (let n = 0; n < GHOST_COUNT[kind]; n++) this.list.push(new Ghost(kind, parent));
  }

  /** sebar ulang semua hantu, dipanggil tiap pemain memasuki trowongan */
  scatter(player: THREE.Vector3): void {
    distanceField(player.x, player.z, Infinity, this.field);
    const n: Partial<Record<GhostKind, number>> = {};
    for (const g of this.list) {
      const k = (n[g.kind] = (n[g.kind] ?? 0) + 1) - 1, h = HAUNTS[g.kind]?.[k];
      if (h && Math.hypot(ROOMS[h.room].x - player.x, ROOMS[h.room].z - player.z) > 14) g.spawn(ROOMS[h.room].x + h.dx, ROOMS[h.room].z + h.dz, h.yaw);
      else this.place(g, player, 11);
    }
    this.calm = 7;
  }

  private place(g: Ghost, player: THREE.Vector3, minSteps: number): void {
    const k = randomCorridor((c) => {
      const [i, j] = tileOf(c.x, c.z), v = this.field[j * TX + i];
      return (v < 0 || v >= minSteps) && Math.hypot(c.x - player.x, c.z - player.z) > 13
        && ROOM_LIST.every((R) => !R.safe || Math.hypot(R.x - c.x, R.z - c.z) > 12)
        && this.list.every((o) => o === g || o.state === 'gone' || Math.hypot(o.pos.x - c.x, o.pos.z - c.z) > 9);
    });
    // berdiri menghadap dinding (muka rata) atau menghadap jalan (yang lain)
    const [dx, dz] = k.exits[0];
    g.spawn(k.x, k.z, Math.atan2(dx, dz) + (g.kind === 'rata' ? Math.PI : 0));
  }

  update(dt: number, player: THREE.Vector3, look: THREE.Vector3, emit: (e: GhostEvent) => void): void {
    this.calm -= dt;
    this.fieldT -= dt;
    if (this.fieldT <= 0) { this.fieldT = 0.25; distanceField(player.x, player.z, 40, this.field); }
    const canHit = this.calm <= 0 && !roomAt(player.x, player.z)?.safe;
    for (const g of this.list) {
      if (g.state === 'gone') { g.timer -= dt; if (g.timer <= 0) this.place(g, player, 14); continue; }
      g.update(dt, player, this.field, look, canHit && this.calm <= 0, emit);
      if (!g.gone && !openAt(g.pos.x, g.pos.z)) this.place(g, player, 14);
    }
  }

  /** jarak lurus ke hantu terdekat yang sedang terlihat atau mengejar */
  nearest(player: THREE.Vector3): number {
    let d = Infinity;
    for (const g of this.list) if (g.state !== 'gone') d = Math.min(d, Math.hypot(g.pos.x - player.x, g.pos.z - player.z));
    return d;
  }
}
