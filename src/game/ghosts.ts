import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import { HAUNTED, ROOMS, ROOM_LIST, TILE, TUNNEL_Y, TX, TZ, canSee, distanceField, openAt, roomAt, tileOf, tileX, tileZ } from '../world/tunnelMap';

/**
 * HANTU TROWONGAN. Semua hantu hanya MENGEJAR: tidak ada yang muncul tiba-tiba, menjerit, atau menerkam layar.
 * Yang membedakan hanya cara bergerak, kecepatan, dan seberapa lama ia kuat mengejar (lihat `SPEC`).
 * Semuanya kalah cepat dari pemain yang berlari. Bila menyentuh pemain: lilin meredup dan hantunya menghilang.
 * Hantu hanya ada di layar masing-masing pemain dan tidak dikirim ke server.
 */
export type GhostKind = 'pocong' | 'kunti' | 'tuyul' | 'genderuwo' | 'suster' | 'rata' | 'banaspati' | 'jelangkung' | 'butoijo' | 'tengkorak';
export const GHOST_NAME: Record<GhostKind, [string, string]> = {
  pocong: ['Pocong, the wrapped ghost', 'Pocong'],
  kunti: ['Kuntilanak, the floating lady', 'Kuntilanak'],
  tuyul: ['Tuyul, the little runner', 'Tuyul'],
  genderuwo: ['Genderuwo, the hairy giant', 'Genderuwo'],
  suster: ['The crawling nurse', 'Suster Ngesot'],
  rata: ['The faceless student', 'Hantu Muka Rata'],
  banaspati: ['Banaspati, the fire spirit', 'Banaspati'],
  jelangkung: ['Jelangkung, the haunted doll', 'Jelangkung'],
  butoijo: ['Buto Ijo, the green giant', 'Buto Ijo'],
  tengkorak: ['The walking skeleton', 'Tengkorak Berjalan'],
};

type GhostSound = 'hop' | 'growl' | 'step' | 'scrape' | 'giggle' | 'whisper';
interface Spec {
  /** kecepatan mengejar (m/dtk); pemain berjalan 3,5 dan berlari 7,4 */ speed: number;
  /** mulai mengejar bila jarak jalan kaki kurang dari ini (m) */ notice: number;
  /** lama kuat mengejar (dtk), lalu ia menyerah dan beristirahat */ stamina: number;
  /** jarak sentuh (m) */ reach: number;
  gait: 'hop' | 'float' | 'walk' | 'crawl';
  /** suara pelan tanda ia mulai mengejar */ call: GhostSound;
  count: number;
}
export const SPEC: Record<GhostKind, Spec> = {
  pocong: { speed: 3.4, notice: 18, stamina: 16, reach: 1.1, gait: 'hop', call: 'whisper', count: 3 },
  kunti: { speed: 4.3, notice: 18, stamina: 12, reach: 1.1, gait: 'float', call: 'whisper', count: 2 },
  tuyul: { speed: 5.4, notice: 14, stamina: 7, reach: 0.95, gait: 'walk', call: 'giggle', count: 2 },
  genderuwo: { speed: 3.9, notice: 16, stamina: 14, reach: 1.4, gait: 'walk', call: 'growl', count: 2 },
  suster: { speed: 2.5, notice: 16, stamina: 24, reach: 1.1, gait: 'crawl', call: 'whisper', count: 2 },
  rata: { speed: 3.2, notice: 12, stamina: 16, reach: 1.05, gait: 'walk', call: 'whisper', count: 2 },
  banaspati: { speed: 4.8, notice: 20, stamina: 9, reach: 1.0, gait: 'float', call: 'whisper', count: 2 },
  jelangkung: { speed: 3.7, notice: 15, stamina: 13, reach: 1.0, gait: 'hop', call: 'giggle', count: 2 },
  butoijo: { speed: 3.3, notice: 18, stamina: 18, reach: 1.6, gait: 'walk', call: 'growl', count: 2 },
  tengkorak: { speed: 4.1, notice: 16, stamina: 12, reach: 1.05, gait: 'walk', call: 'whisper', count: 3 },
};
/** paling banyak sekian hantu mengejar bersamaan */
const MAX_HUNTERS = 2;

export type GhostEvent = /** pemain tersentuh */ { t: 'catch'; ghost: Ghost } | { t: 'sound'; s: GhostSound; vol: number };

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
  banaspati() {
    // roh api: tengkorak di dalam bola api; lidah apinya bahan menyala, jadi tampak dari jauh
    const root = new THREE.Group();
    const head = part(root, 0, 1.25, 0, (put) => {
      put(ball, '#3a2018', 0, 0.02, 0, 0.27, 0.3, 0.26);
      put(ball, '#5a3020', 0, -0.14, 0.09, 0.19, 0.15, 0.17);
      socket(put, 0.1, 0.06, 0.235, 0.07, 0.075);
      maw(put, -0.15, 0.245, 0.12, 0.065, 7);
    });
    eyes(head, 0.1, 0.06, 0.27, 0.035, '#fff2a8');
    const fire = new THREE.Group();
    fire.position.y = 1.2;
    root.add(fire);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4, r = 0.2 + (k % 4) * 0.035, m = new THREE.Mesh(GEO.cone6, glow(['#ff5a1c', '#ff8a1f', '#ffc23a', '#e2360f'][k % 4]));
      m.position.set(Math.cos(a) * r, 0.05 + (k % 5) * 0.1, Math.sin(a) * r - 0.09);
      m.scale.set(0.1, 0.5 + (k % 3) * 0.16, 0.1);
      m.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
      m.userData.noComicEdge = true;
      fire.add(m);
    }
    return { root, parts: { body: fire, head, fire } };
  },
  jelangkung() {
    // boneka tempurung kelapa berbaju tua dengan lengan tongkat
    const root = new THREE.Group(), stick = '#6b4a2c', cloth = '#8c2f2f', cloth2 = '#b9a878';
    const body = part(root, 0, 0, 0, (put) => {
      put(GEO.cyl6, stick, 0, 0.7, 0, 0.05, 1.4, 0.05);
      put(GEO.cone8, cloth, 0, 0.78, 0, 0.36, 0.85, 0.24);
      put(GEO.box, cloth, 0, 1.12, 0, 0.62, 0.24, 0.2);
      for (let k = -2; k <= 2; k++) put(GEO.cone4, k % 2 ? cloth : cloth2, k * 0.12, 0.34, 0.03, 0.09, 0.34, 0.05, Math.PI);
      put(GEO.box, cloth2, 0.08, 0.86, 0.19, 0.16, 0.16, 0.02, 0, 0.2);
      for (const y of [0.95, 1.08]) put(ball, K, 0, y, 0.14, 0.025);
    });
    const arm = (e: number) => part(root, e * 0.28, 1.14, 0, (put) => {
      put(GEO.cyl6, stick, e * 0.28, 0, 0, 0.035, 0.62, 0.035, 0, Math.PI / 2);
      put(GEO.box, cloth, e * 0.12, -0.03, 0, 0.3, 0.2, 0.13);
      for (let k = -1; k <= 1; k++) put(GEO.cyl6, stick, e * 0.64, k * 0.05, 0, 0.012, 0.18, 0.012, 0, Math.PI / 2 + k * 0.4);
    });
    const head = part(root, 0, 1.38, 0, (put) => {
      put(ball, '#5b3d24', 0, 0.2, 0, 0.23, 0.22, 0.22);
      put(ball, '#d9c9a0', 0, 0.19, 0.055, 0.2, 0.19, 0.18);
      socket(put, 0.075, 0.23, 0.215, 0.045, 0.05);
      maw(put, 0.1, 0.212, 0.09, 0.03, 6);
      for (let k = 0; k < 9; k++) { const a = Math.PI + (k / 8) * Math.PI; put(GEO.cone4, '#3b2a1a', Math.cos(a) * 0.17, 0.36, Math.sin(a) * 0.1, 0.05, 0.24, 0.03, 0, -Math.cos(a) * 0.7); }
    });
    eyes(head, 0.075, 0.23, 0.245, 0.018, '#7dffb0');
    return { root, parts: { body, head, armL: arm(-1), armR: arm(1) } };
  },
  butoijo() {
    const root = new THREE.Group(), skin = '#4f7a3a', skin2 = '#3e6330', cloth = '#7a2c22';
    const body = part(root, 0, 0, 0, (put) => {
      put(GEO.ico1, skin, 0, 1.55, 0, 0.62, 0.55, 0.42);
      put(ball, skin2, 0, 1.12, 0.08, 0.52, 0.46, 0.44);
      put(GEO.cyl10, cloth, 0, 0.8, 0, 0.45, 0.34, 0.38);
      put(GEO.box, '#c9a23b', 0, 0.96, 0.3, 0.3, 0.14, 0.2);
      for (let k = -2; k <= 2; k++) put(GEO.cone4, cloth, k * 0.17, 0.52, 0.2, 0.13, 0.36, 0.06, Math.PI);
    });
    const head = part(root, 0, 2.0, 0.1, (put) => {
      put(ball, skin, 0, 0.16, 0, 0.3, 0.29, 0.28);
      put(ball, skin2, 0, 0.02, 0.1, 0.25, 0.16, 0.2);
      put(GEO.box, skin2, 0, 0.29, 0.22, 0.42, 0.07, 0.1);
      socket(put, 0.11, 0.2, 0.258, 0.06, 0.05);
      put(ball, skin2, 0, 0.1, 0.3, 0.07, 0.06, 0.06);
      maw(put, -0.02, 0.285, 0.16, 0.05, 8);
      for (const e of [-1, 1]) { put(GEO.cone6, '#e0d6b4', e * 0.12, 0.05, 0.3, 0.03, 0.17, 0.03); put(GEO.cone6, '#d2c7a4', e * 0.2, 0.46, 0, 0.06, 0.26, 0.06, 0, -e * 0.35); put(GEO.cone4, skin2, e * 0.36, 0.17, 0, 0.07, 0.24, 0.04, 0, -e * 1.3); }
      for (let k = 0; k < 11; k++) { const a = Math.PI + (k / 10) * Math.PI; put(GEO.cone4, '#1c1a16', Math.cos(a) * 0.25, 0.24, Math.sin(a) * 0.2 - 0.04, 0.09, 0.5, 0.06, Math.PI); }
    });
    eyes(head, 0.11, 0.2, 0.29, 0.027, '#ffd23a');
    const arm = (e: number) => part(root, e * 0.62, 1.78, 0.03, (put) => {
      put(GEO.ico1, skin, 0, -0.08, 0, 0.24, 0.25, 0.22); put(GEO.cyl6, skin, 0, -0.55, 0.04, 0.16, 0.9, 0.16, -0.08);
      put(GEO.cyl10, '#c9a23b', 0, -0.85, 0.07, 0.18, 0.12, 0.18); put(ball, skin2, 0, -1.08, 0.1, 0.17, 0.17, 0.16);
      for (let k = -1; k <= 1; k++) put(GEO.cone4, '#d2c7a4', k * 0.08, -1.24, 0.16, 0.03, 0.14, 0.03, Math.PI - 0.3);
    });
    const leg = (e: number) => part(root, e * 0.25, 0.75, 0, (put) => { put(GEO.cyl6, skin, 0, -0.34, 0, 0.2, 0.7, 0.2); put(ball, skin2, 0, -0.67, 0.1, 0.19, 0.09, 0.29); });
    return { root, parts: { body, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) } };
  },
  tengkorak() {
    const root = new THREE.Group(), bone = '#d6cdb2', bone2 = '#a89e84';
    const body = part(root, 0, 0, 0, (put) => {
      put(GEO.ico1, bone2, 0, 0.86, 0, 0.18, 0.11, 0.12);
      for (let k = 0; k < 6; k++) put(ball, bone, 0, 0.92 + k * 0.085, -0.03, 0.045, 0.04, 0.045);
      for (let k = 0; k < 5; k++) for (const e of [-1, 1]) { const w = 0.19 - Math.abs(k - 2) * 0.018, y = 1.08 + k * 0.075; put(GEO.cyl6, bone, e * w * 0.55, y, 0.09, 0.016, w, 0.016, 0, Math.PI / 2 + e * 0.18); put(GEO.cyl6, bone2, e * w, y + 0.02, 0.02, 0.016, 0.17, 0.016, Math.PI / 2); }
      put(GEO.box, bone, 0, 1.24, 0.11, 0.05, 0.34, 0.025);
      for (const e of [-1, 1]) put(GEO.cyl6, bone, e * 0.12, 1.42, 0.02, 0.022, 0.26, 0.022, 0, Math.PI / 2);
    });
    const head = part(root, 0, 1.5, 0, (put) => {
      put(GEO.cyl6, bone2, 0, 0, 0, 0.035, 0.12, 0.035);
      put(ball, bone, 0, 0.22, -0.01, 0.165, 0.17, 0.18); put(GEO.box, bone, 0, 0.09, 0.06, 0.18, 0.1, 0.15);
      socket(put, 0.066, 0.21, 0.155, 0.048, 0.05);
      put(GEO.cone4, K, 0, 0.14, 0.165, 0.025, 0.05, 0.02);
      put(GEO.box, K, 0, 0.068, 0.137, 0.15, 0.012, 0.012);
      for (let k = -2; k <= 2; k++) put(GEO.box, K, k * 0.032, 0.07, 0.138, 0.008, 0.06, 0.01);
    });
    eyes(head, 0.066, 0.21, 0.185, 0.017, '#6fd6ff');
    const limb = (x: number, y: number, a: number, b: number) => part(root, x, y, 0, (put) => {
      put(GEO.cyl6, bone, 0, -a / 2, 0, 0.026, a, 0.026); put(ball, bone2, 0, -a, 0, 0.042); put(GEO.cyl6, bone, 0, -a - b / 2, 0.015, 0.022, b, 0.022);
      put(ball, bone2, 0, -a - b, 0.05, 0.045, 0.03, 0.09);
    });
    return { root, parts: { body, head, armL: limb(-0.25, 1.42, 0.3, 0.3), armR: limb(0.25, 1.42, 0.3, 0.3), legL: limb(-0.1, 0.84, 0.4, 0.4), legR: limb(0.1, 0.84, 0.4, 0.4) } };
  },
};

const HOP = 0.62;
/** lama memudar setelah menyentuh pemain (dtk) */
const FADE = 0.8;
/** satu hantu di trowongan */
export class Ghost {
  readonly model: Model;
  readonly spec: Spec;
  readonly pos = new THREE.Vector3(0, TUNNEL_Y, 0);
  yaw = 0;
  /** patroli → mengejar → istirahat → patroli; setelah menyentuh pemain: memudar → hilang sebentar */
  state: 'patrol' | 'hunt' | 'rest' | 'fade' | 'gone' = 'gone';
  /** waktu di keadaan sekarang; saat 'gone' = hitung mundur muncul lagi */
  timer = 0;
  private phase = Math.random() * 9;
  private stepT = 0;
  private route: Int16Array | null = null;
  private routeT = 0;

  constructor(readonly kind: GhostKind, scene: THREE.Object3D) {
    this.model = MODELS[kind]();
    this.spec = SPEC[kind];
    this.model.root.visible = false;
    scene.add(this.model.root);
  }

  spawn(x: number, z: number, yaw: number): void {
    this.pos.set(x, TUNNEL_Y, z);
    this.yaw = yaw;
    this.set('patrol');
    this.model.root.scale.setScalar(1);
  }

  private set(state: Ghost['state']): void { this.state = state; this.timer = 0; this.route = null; }
  /** menghilang perlahan seperti asap */
  fade(): void { this.set('fade'); }

  /** melangkah ke ubin tetangga yang jaraknya lebih kecil di `field`; false bila sudah sampai / buntu */
  private follow(field: Int16Array, speed: number, dt: number): boolean {
    const [i, j] = tileOf(this.pos.x, this.pos.z), here = field[j * TX + i];
    let best = here < 0 ? Infinity : here, bi = i, bj = j;
    if (best === 0) return false;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const d = field[(j + dj) * TX + i + di];
      if (d >= 0 && d < best) { best = d; bi = i + di; bj = j + dj; }
    }
    if (bi === i && bj === j) return false;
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
    this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
  }

  /** @param field jarak jalan kaki dari pemain; @param canHunt pemain boleh dikejar; @param canStart masih ada jatah pengejar baru */
  update(dt: number, player: THREE.Vector3, field: Int16Array, canHunt: boolean, canStart: boolean, emit: (e: GhostEvent) => void): void {
    const root = this.model.root, { speed, notice, stamina, reach, gait, call } = this.spec;
    if (this.state === 'gone') return;
    this.timer += dt;
    this.phase += dt;
    if (this.state === 'fade') {
      const k = Math.min(1, this.timer / FADE);
      root.scale.set(1 - k * 0.7, 1 - k * 0.15, 1 - k * 0.7);
      root.position.y = this.pos.y + k * 1.4;
      if (k >= 1) { this.state = 'gone'; this.timer = 25 + Math.random() * 15; root.visible = false; }
      return;
    }
    const d = Math.hypot(player.x - this.pos.x, player.z - this.pos.z), [i, j] = tileOf(this.pos.x, this.pos.z);
    const steps = field[j * TX + i], sees = d < 14 && canSee(this.pos.x, this.pos.z, player.x, player.z);
    const path = sees ? d : steps < 0 ? Infinity : steps * TILE, vol = THREE.MathUtils.clamp(1 - path / 26, 0, 1);

    // ---------- keputusan ----------
    if (this.state === 'patrol' && canHunt && canStart && path < notice) { this.set('hunt'); emit({ t: 'sound', s: call, vol: 0.35 * vol }); }
    else if (this.state === 'hunt' && (!canHunt || path > notice + 14 || this.timer > stamina)) this.set('rest');
    else if (this.state === 'rest' && this.timer > 7) this.set('patrol');

    // ---------- gerak ----------
    const hunting = this.state === 'hunt', ox = this.pos.x, oz = this.pos.z;
    // lompatan: diam sebentar di tanah, lalu melayang maju
    let pace = hunting ? speed : Math.min(1.5, speed * 0.4), lift = 0;
    this.stepT += dt * (gait === 'hop' ? 1 : pace);
    if (gait === 'hop') {
      const k = (this.stepT % HOP) / HOP;
      lift = k > 0.25 ? Math.sin(((k - 0.25) / 0.75) * Math.PI) * (hunting ? 0.34 : 0.14) : 0;
      pace *= k > 0.25 ? 4 / 3 : 0;
      if (this.stepT >= HOP) { this.stepT -= HOP; emit({ t: 'sound', s: 'hop', vol: vol * 0.7 }); }
    }
    if (hunting) { if (sees && d < 6) this.toward(player.x, player.z, pace, dt); else this.follow(field, pace, dt); }
    else {
      this.routeT -= dt;
      if (!this.route || this.routeT <= 0) { const k = randomSpot(() => true); this.route = distanceField(k.x, k.z); this.routeT = 40; }
      if (pace && !this.follow(this.route, pace, dt)) this.route = null;
    }
    // tidak pernah masuk ruangan aman atau menembus dinding
    if ((roomAt(this.pos.x, this.pos.z)?.safe && !roomAt(ox, oz)?.safe) || (openAt(ox, oz) && !openAt(this.pos.x, this.pos.z))) { this.pos.x = ox; this.pos.z = oz; this.route = null; }
    if (hunting && canHunt && d < reach) emit({ t: 'catch', ghost: this });
    if ((this.state as Ghost['state']) === 'fade') return; // penerima `emit` membuat hantu ini memudar

    // ---------- pose ----------
    const P = this.model.parts, s = Math.sin(this.phase * (gait === 'walk' ? 2.4 + pace * 1.7 : 3.4));
    const armUp = hunting ? -1.25 : 0;
    root.rotation.x = 0;
    P.head.rotation.set(0, Math.sin(this.phase * 0.8) * (hunting ? 0.05 : 0.3), Math.sin(this.phase * 1.7) * 0.1);
    if (gait === 'float') lift = 0.26 + Math.sin(this.phase * 2) * 0.12;
    if (gait === 'hop') root.rotation.x = lift * 0.25;
    if (gait === 'crawl') { P.armL.rotation.x = s * 0.55; P.armR.rotation.x = -s * 0.55; P.body.rotation.y = s * 0.08; P.head.rotation.x = -0.25; if (this.stepT > 3.6) { this.stepT = 0; emit({ t: 'sound', s: 'scrape', vol: vol * 0.7 }); } }
    else if (P.legL) {
      P.legL.rotation.x = s * 0.55; P.legR.rotation.x = -s * 0.55;
      P.armL.rotation.x = armUp - s * 0.4; P.armR.rotation.x = armUp + s * 0.4;
      P.body.rotation.z = s * 0.04;
      const heavy = this.kind === 'genderuwo' || this.kind === 'butoijo';
      if (this.stepT > (heavy ? 1.65 : 1.2)) { this.stepT = 0; if (heavy || this.kind === 'tengkorak') emit({ t: 'sound', s: 'step', vol: vol * (heavy ? 0.8 : 0.35) }); }
    } else if (this.kind === 'kunti') for (const [k, e] of [['armL', 1], ['armR', -1]] as const) P[k].rotation.set((hunting ? -0.1 : 0.9) + Math.sin(this.phase * 3 + e) * 0.12, e * 0.18, 0);
    else if (this.kind === 'jelangkung') { P.armL.rotation.z = Math.sin(this.phase * 6) * 0.4; P.armR.rotation.z = -Math.sin(this.phase * 6 + 1) * 0.4; }
    if (P.fire) { P.fire.rotation.y = this.phase * 2.2; P.fire.scale.set(1, 1 + Math.sin(this.phase * 13) * 0.14 + Math.sin(this.phase * 7.3) * 0.1, 1); }
    root.visible = d < 28;
    root.position.set(this.pos.x, this.pos.y + lift, this.pos.z);
    root.rotation.y = this.yaw;
  }
}

const randomSpot = (ok: (k: (typeof HAUNTED)[number]) => boolean, or = HAUNTED[0]) => {
  for (let n = 0; n < 60; n++) { const k = HAUNTED[Math.floor(Math.random() * HAUNTED.length)]; if (ok(k)) return k; }
  return or;
};

/** ruangan kesukaan: satu hantu jenis itu selalu ada di sini saat pemain masuk trowongan */
const HAUNTS: Partial<Record<GhostKind, keyof typeof ROOMS>> = { pocong: 'crypt', suster: 'clinic', rata: 'classroom', kunti: 'well', tengkorak: 'prison', butoijo: 'depot', jelangkung: 'statues' };

export class Ghosts {
  readonly list: Ghost[] = [];
  private field = new Int16Array(TX * TZ);
  private fieldT = 0;
  /** jeda aman (dtk): baru masuk, atau baru saja tertangkap */
  calm = 6;

  constructor(parent: THREE.Object3D) {
    for (const kind of Object.keys(SPEC) as GhostKind[]) for (let n = 0; n < SPEC[kind].count; n++) this.list.push(new Ghost(kind, parent));
  }

  /** sebar ulang semua hantu, dipanggil tiap pemain memasuki trowongan */
  scatter(player: THREE.Vector3): void {
    distanceField(player.x, player.z, Infinity, this.field);
    const placed = new Set<GhostKind>();
    for (const g of this.list) {
      const home = placed.has(g.kind) ? undefined : HAUNTS[g.kind], R = home && ROOMS[home];
      placed.add(g.kind);
      if (R && Math.hypot(R.x - player.x, R.z - player.z) > 16) g.spawn(R.x0 + 2, R.z, 0);
      else this.place(g, player);
    }
    this.calm = 6;
  }

  /** letakkan di tempat yang jauh dan tidak terlihat pemain, supaya tidak pernah muncul mendadak di depan mata */
  private place(g: Ghost, player: THREE.Vector3): void {
    const far = HAUNTED.reduce((a, c) => (Math.hypot(c.x - player.x, c.z - player.z) > Math.hypot(a.x - player.x, a.z - player.z) ? c : a));
    const k = randomSpot((c) => {
      const [i, j] = tileOf(c.x, c.z), v = this.field[j * TX + i];
      return (v < 0 || v >= 14) && Math.hypot(c.x - player.x, c.z - player.z) > 18 && !canSee(c.x, c.z, player.x, player.z)
        && ROOM_LIST.every((R) => !R.id.startsWith('gate') || Math.hypot(R.x - c.x, R.z - c.z) > 16)
        && this.list.every((o) => o === g || o.state === 'gone' || Math.hypot(o.pos.x - c.x, o.pos.z - c.z) > 8);
    }, far);
    g.spawn(k.x, k.z, k.yaw + (Math.random() < 0.5 ? Math.PI : 0));
  }

  update(dt: number, player: THREE.Vector3, emit: (e: GhostEvent) => void): void {
    this.calm -= dt;
    this.fieldT -= dt;
    if (this.fieldT <= 0) { this.fieldT = 0.25; distanceField(player.x, player.z, 40, this.field); }
    const safe = !!roomAt(player.x, player.z)?.safe;
    let hunters = this.list.filter((g) => g.state === 'hunt').length;
    for (const g of this.list) {
      if (g.state === 'gone') { g.timer -= dt; if (g.timer <= 0) this.place(g, player); continue; }
      const was = g.state;
      g.update(dt, player, this.field, this.calm <= 0 && !safe, hunters < MAX_HUNTERS, emit);
      if (was !== 'hunt' && g.state === 'hunt') hunters++;
    }
  }

  /** jarak lurus ke hantu terdekat */
  nearest(player: THREE.Vector3): number {
    let d = Infinity;
    for (const g of this.list) if (g.state !== 'gone' && g.state !== 'fade') d = Math.min(d, Math.hypot(g.pos.x - player.x, g.pos.z - player.z));
    return d;
  }
}
