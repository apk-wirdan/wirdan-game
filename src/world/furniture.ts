import * as THREE from 'three';
import { trs, type PartOptions } from '../engine/builder';
import type { Surface } from '../engine/surfaces';
import { rounded } from './vehicleShapes';

/**
 * PERABOT HIGH-POLY: sofa berbantal empuk, kursi kerja beroda, meja bersudut halus, rak buku, ranjang, bangku taman, dst.
 * Semua digambar terhadap satu matriks (y = 0 di lantai, depan = +Z). Hanya gambar: tabrakan tetap kotak sederhana
 * di tempat lama. Pemanggilnya menampilkan versi ini di dekat pemain saja (lihat `lod.ts`).
 */
export type AddPart = (geo: THREE.BufferGeometry, color: string, m: THREE.Matrix4, opts?: PartOptions) => void;
type V = [number, number, number];
interface Turn { ry?: number; rx?: number; rz?: number }

const cache = new Map<string, THREE.BufferGeometry>();
const once = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, g = f()); return g; };
const key = (...a: (number | string)[]) => a.map((v) => (typeof v === 'number' ? v.toFixed(3) : v)).join(',');
/** bantal: kotak bulat yang menggembung di tengah */
const pillow = (w: number, h: number, d: number, r: number, puff: number) => once(key('b', w, h, d, r, puff), () => {
  const q = new THREE.BoxGeometry(w, h, d, 12, 4, 10), a = q.getAttribute('position');
  // titik kotak dirapatkan ke kotak bulat, lalu digembungkan
  const hx = w / 2, hy = h / 2, hz = d / 2, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i); c.set(THREE.MathUtils.clamp(v.x, -hx + r, hx - r), THREE.MathUtils.clamp(v.y, -hy + r, hy - r), THREE.MathUtils.clamp(v.z, -hz + r, hz - r));
    v.sub(c).normalize().multiplyScalar(r).add(c);
    v.y += Math.sign(v.y) * puff * Math.max(0, 1 - (v.x / hx) ** 2) * Math.max(0, 1 - (v.z / hz) ** 2);
    a.setXYZ(i, v.x, v.y, v.z);
  }
  return smooth(q);
});
/** normal halus melewati jahitan titik yang berimpit */
function smooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeVertexNormals();
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), acc = new Map<string, THREE.Vector3>(), k = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(n, i); const e = acc.get(k(i)); if (e) e.add(v); else acc.set(k(i), v.clone()); }
  for (let i = 0; i < p.count; i++) { v.copy(acc.get(k(i))!).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

export class Maker {
  constructor(private add: AddPart, private m: THREE.Matrix4) {}
  /** anak dengan letak & putaran sendiri */
  sub(x: number, y: number, z: number, ry = 0): Maker { return new Maker(this.add, this.m.clone().multiply(trs(x, y, z, ry))); }
  put(g: THREE.BufferGeometry, col: string, x: number, y: number, z: number, surf: Surface, o: Turn = {}, outline = true, s: V = [1, 1, 1]): void { this.add(g, col, this.m.clone().multiply(trs(x, y, z, o.ry ?? 0, ...s, o.rx ?? 0, o.rz ?? 0)), { surf, outline }); }
  /** (x, y, z) = tengah */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: string, surf: Surface = 'plain', r = 0.02, o: Turn = {}, seg = 2): void { this.put(rounded(w, h, d, r, seg), col, x, y, z, surf, o, Math.min(w, h, d) > 0.03); }
  cushion(x: number, y: number, z: number, w: number, h: number, d: number, col: string, o: Turn = {}, puff = 0.03, surf: Surface = 'fabric'): void { this.put(pillow(w, h, d, Math.min(w, h, d) * 0.42, puff), col, x, y, z, surf, o); }
  cyl(x: number, y: number, z: number, r: number, h: number, col: string, surf: Surface = 'plain', rTop = r, o: Turn = {}, n = 24): void { this.put(once(key('c', r, h, rTop, n), () => new THREE.CylinderGeometry(rTop, r, h, n)), col, x, y, z, surf, o, r > 0.03); }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, col: string, surf: Surface = 'plain', o: Turn = {}): void { this.put(once('s', () => new THREE.SphereGeometry(1, 18, 12)), col, x, y, z, surf, o, false, [rx, ry, rz]); }
  /** bentuk bubutan: [jari-jari, tinggi] dari bawah ke atas */
  turn(x: number, y: number, z: number, prof: [number, number][], col: string, surf: Surface = 'plain', o: Turn = {}, n = 24): void { this.put(once(key('l', n, ...prof.flat()), () => new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(prof.length * 3), n)), col, x, y, z, surf, o); }
  ring(x: number, y: number, z: number, r: number, t: number, col: string, surf: Surface = 'metal', o: Turn = {}): void { this.put(once(key('r', r, t), () => new THREE.TorusGeometry(r, t, 8, 30)), col, x, y, z, surf, o, false); }
  tube(p: V[], r: number, col: string, surf: Surface = 'metal', n = 14): void { this.put(once(key('t', r, n, ...p.flat()), () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)), false, 'centripetal'), n, r, 8)), col, 0, 0, 0, surf, {}, r > 0.02); }
}

const DARK = '#26272d', STEEL = '#b9bfc6', WOOD = '#a8774e';

/** sofa dua dudukan: rangka, bantal duduk & sandaran, lengan membulat, bantal kecil, kaki kayu */
export function sofa(k: Maker, col: string, accent = '#f6f3ea'): void {
  k.box(0, 0.22, 0, 1.86, 0.2, 0.74, col, 'fabric', 0.07, {}, 3);
  for (const s of [-1, 1]) {
    k.cushion(s * 0.385, 0.4, 0.05, 0.76, 0.19, 0.62, col, {}, 0.035); k.cushion(s * 0.385, 0.67, -0.245, 0.76, 0.2, 0.46, col, { rx: Math.PI / 2 - 0.16 }, 0.035);
    k.box(s * 0.86, 0.4, 0.01, 0.17, 0.4, 0.76, col, 'fabric', 0.08, {}, 3); k.cushion(s * 0.86, 0.61, 0.01, 0.2, 0.11, 0.78, col, {}, 0.012);
    for (const z of [-0.29, 0.29]) k.turn(s * 0.8, 0, z, [[0.014, 0], [0.018, 0.02], [0.03, 0.11], [0.032, 0.13]], '#6b4a33', 'wood', {}, 12);
    k.cushion(s * 0.6, 0.6, -0.04, 0.36, 0.1, 0.34, accent, { rx: Math.PI / 2 - 0.42, ry: -s * 0.3 }, 0.045);
  }
  k.box(0, 0.56, -0.34, 1.76, 0.6, 0.1, col, 'fabric', 0.045, {}, 3);
  for (const s of [-1, 0, 1]) k.tube([[s * 0.765, 0.33, 0.37], [s * 0.765, 0.4, 0.375]], 0.006, col, 'fabric', 4);
}
/** kursi makan: dudukan cekung, sandaran melengkung, empat kaki miring */
export function chair(k: Maker, col: string): void {
  k.cushion(0, 0.45, 0, 0.45, 0.07, 0.44, col, {}, 0.012); k.box(0, 0.415, 0, 0.42, 0.025, 0.41, WOOD, 'wood', 0.012);
  const g = once('sandar', () => {
    const w = 12, h = 6, b = new THREE.BoxGeometry(0.44, 0.4, 0.03, w, h, 1), p = b.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const e = 1 - 0.18 * Math.max(0, (Math.abs(y) - 0.1) / 0.1) ** 2; p.setXYZ(i, x * e, y, p.getZ(i) + x * x * 0.9 - (y + 0.2) * 0.12); }
    return smooth(b);
  });
  k.put(g, col, 0, 0.74, -0.225, 'fabric');
  for (const s of [-1, 1]) {
    k.tube([[s * 0.165, 0.42, 0.16], [s * 0.2, 0, 0.21]], 0.016, WOOD, 'wood', 4); k.tube([[s * 0.21, 0, -0.24], [s * 0.175, 0.42, -0.18], [s * 0.17, 0.6, -0.215], [s * 0.16, 0.86, -0.265]], 0.016, WOOD, 'wood', 10);
    k.tube([[s * 0.183, 0.2, 0.183], [s * 0.19, 0.2, -0.205]], 0.009, WOOD, 'wood', 4);
  }
  k.tube([[-0.186, 0.2, 0], [0.186, 0.2, 0]], 0.009, WOOD, 'wood', 4);
}
/** kursi kerja: kaki bintang lima beroda, tabung gas, sandaran jaring, sandaran tangan */
export function officeChair(k: Maker, col: string): void {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.tube([[c * 0.03, 0.13, s * 0.03], [c * 0.16, 0.115, s * 0.16], [c * 0.27, 0.075, s * 0.27]], 0.019, STEEL, 'metal', 6); for (const e of [-1, 1]) k.cyl(c * 0.27 - s * e * 0.017, 0.03, s * 0.27 + c * e * 0.017, 0.03, 0.018, DARK, 'plain', 0.03, { ry: -a, rx: Math.PI / 2 }, 12); }
  k.cyl(0, 0.24, 0, 0.026, 0.24, DARK, 'metal'); k.cyl(0, 0.35, 0, 0.018, 0.1, STEEL, 'metal'); k.box(0, 0.395, 0, 0.24, 0.035, 0.26, DARK, 'plain', 0.012);
  k.cushion(0, 0.455, 0.01, 0.49, 0.1, 0.48, col, {}, 0.018); k.cushion(0, 0.79, -0.235, 0.45, 0.075, 0.52, col, { rx: Math.PI / 2 - 0.12 }, 0.018); k.cushion(0, 1.12, -0.285, 0.28, 0.07, 0.14, col, { rx: Math.PI / 2 - 0.12 }, 0.012);
  k.tube([[0, 0.39, -0.12], [0, 0.42, -0.27], [0, 0.7, -0.285], [0, 1.1, -0.325]], 0.02, DARK, 'plain', 12);
  for (const s of [-1, 1]) { k.tube([[s * 0.12, 0.395, 0], [s * 0.28, 0.42, 0], [s * 0.29, 0.62, -0.02]], 0.013, DARK, 'plain', 10); k.box(s * 0.29, 0.645, 0.01, 0.055, 0.035, 0.27, DARK, 'fabric', 0.016); }
}
/** meja kerja: daun meja berbibir bulat, rangka baja, laci, layar, papan ketik, tetikus, lampu, cangkir */
export function desk(k: Maker, col = WOOD, screen = '#5cc8e0'): void {
  k.box(0, 0.735, 0, 1.6, 0.045, 0.75, col, 'wood', 0.018, {}, 3);
  for (const s of [-1, 1]) { k.tube([[s * 0.74, 0.71, 0.3], [s * 0.74, 0.03, 0.32], [s * 0.74, 0.03, -0.32], [s * 0.74, 0.71, -0.3]], 0.02, DARK, 'metal', 22); }
  k.tube([[-0.74, 0.62, -0.31], [0.74, 0.62, -0.31]], 0.014, DARK, 'metal', 4);
  k.box(-0.52, 0.4, -0.02, 0.36, 0.56, 0.6, '#d9d4c7', 'plain', 0.015); for (let i = 0; i < 3; i++) { k.box(-0.52, 0.215 + i * 0.185, 0.29, 0.335, 0.17, 0.02, '#f1ece0', 'plain', 0.008); k.tube([[-0.6, 0.23 + i * 0.185, 0.31], [-0.57, 0.23 + i * 0.185, 0.325], [-0.47, 0.23 + i * 0.185, 0.325], [-0.44, 0.23 + i * 0.185, 0.31]], 0.005, STEEL, 'metal', 8); }
  computer(k, 0, 0.757, screen);
  // lampu meja
  k.cyl(0.62, 0.766, -0.2, 0.075, 0.018, DARK, 'metal'); k.tube([[0.62, 0.77, -0.2], [0.66, 1.0, -0.24], [0.52, 1.17, -0.1]], 0.009, STEEL, 'metal', 12); k.turn(0.5, 1.09, -0.08, [[0.075, 0], [0.055, 0.045], [0.022, 0.08], [0.012, 0.1]], '#e9b824', 'plain', { rz: 0.25 }, 18); k.ball(0.505, 1.1, -0.08, 0.026, 0.026, 0.026, '#fff1b8');
  k.turn(0.42, 0.757, 0.2, [[0.0, 0.004], [0.03, 0.002], [0.036, 0.03], [0.037, 0.085], [0.033, 0.086], [0.031, 0.02], [0.0, 0.016]], '#f6f3ea', 'plain', {}, 18); k.ring(0.463, 0.8, 0.2, 0.021, 0.005, '#f6f3ea', 'plain');
}
/** layar tipis, papan ketik bertombol, tetikus */
export function computer(k: Maker, x: number, y: number, screen = '#5cc8e0'): void {
  k.box(x, y + 0.36, -0.16, 0.78, 0.46, 0.022, DARK, 'plain', 0.01); k.box(x, y + 0.368, -0.147, 0.745, 0.415, 0.004, screen, 'plain', 0.002, {}, 0); k.ball(x, y + 0.36, -0.18, 0.2, 0.13, 0.03, DARK);
  for (const [w, h] of [[0.3, 0.13], [0.42, 0.07], [0.22, 0.0], [0.36, -0.06]]) k.box(x - 0.33 + w / 2, y + 0.38 + h, -0.144, w, 0.022, 0.002, '#eafaff', 'plain', 0.001, {}, 0);
  k.tube([[x, y + 0.3, -0.19], [x, y + 0.1, -0.21], [x, y + 0.01, -0.2]], 0.016, STEEL, 'metal', 8); k.box(x, y + 0.008, -0.18, 0.26, 0.014, 0.18, STEEL, 'metal', 0.006);
  k.box(x - 0.03, y + 0.012, 0.15, 0.46, 0.018, 0.15, '#e6e4dd', 'plain', 0.007); for (let r = 0; r < 4; r++) k.box(x - 0.03, y + 0.024, 0.097 + r * 0.035, 0.43, 0.009, 0.026, '#ffffff', 'plain', 0.004, {}, 1);
  k.ball(x + 0.29, y + 0.012, 0.16, 0.033, 0.021, 0.052, '#f6f3ea');
}
/** meja bundar berkaki tunggal */
export function roundTable(k: Maker, r: number, h: number, top: string): void {
  k.turn(0, 0, 0, [[r * 0.52, 0], [r * 0.5, 0.018], [r * 0.2, 0.035], [0.045, 0.07], [0.034, 0.2], [0.034, h - 0.12], [0.06, h - 0.05], [0.16, h - 0.03]], DARK, 'metal', {}, 28);
  k.turn(0, h - 0.035, 0, [[0.02, 0], [r - 0.03, 0], [r, 0.014], [r, 0.028], [r - 0.012, 0.042], [r * 0.5, 0.043], [0.001, 0.043]], top, 'stone', {}, 40);
  // cangkir + tatakan, vas kecil
  for (const s of [-1, 1]) { k.turn(s * r * 0.5, h + 0.008, 0.08, [[0.001, 0.002], [0.06, 0.004], [0.078, 0.014], [0.074, 0.016], [0.03, 0.009]], '#f6f3ea', 'plain', {}, 20); k.turn(s * r * 0.5, h + 0.016, 0.08, [[0.001, 0.002], [0.024, 0.002], [0.036, 0.03], [0.041, 0.06], [0.037, 0.06], [0.03, 0.05], [0.001, 0.048]], '#f6f3ea', 'plain', {}, 20); k.cyl(s * r * 0.5, h + 0.067, 0.08, 0.034, 0.002, '#5b3a22', 'plain', 0.034, {}, 16); }
  k.turn(0, h + 0.008, -0.1, [[0.001, 0.001], [0.03, 0.001], [0.042, 0.04], [0.024, 0.09], [0.022, 0.12], [0.028, 0.13]], '#2a9d8f', 'plain', {}, 18); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.tube([[0, h + 0.1, -0.1], [Math.cos(a) * 0.05, h + 0.24, -0.1 + Math.sin(a) * 0.05]], 0.004, '#4b985a', 'plain', 4); k.ball(Math.cos(a) * 0.052, h + 0.25, -0.1 + Math.sin(a) * 0.052, 0.026, 0.02, 0.026, ['#f2a7c1', '#ffd166', '#f6f3ea'][i]); }
}
/** payung kafe: kain bergelombang di antara delapan rusuk + rumbai */
export function parasol(k: Maker, y: number, r: number, h: number, col: string, pole0 = 0.7): void {
  k.cyl(0, (pole0 + y + h) / 2, 0, 0.026, y + h - pole0, '#e9e4d6', 'wood'); k.ball(0, y + h + 0.03, 0, 0.045, 0.06, 0.045, WOOD, 'wood');
  const N = 8, seg = 64, rows = 8, mk = () => {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const t = j / rows, a = (i / seg) * Math.PI * 2, f = Math.abs(Math.cos((a * N) / 2)), R = r * t * (0.93 + 0.07 * f); pos.push(Math.cos(a) * R, h * (1 - t ** 1.25) - (1 - f) * 0.07 * t, Math.sin(a) * R); }
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, f = Math.abs(Math.cos((a * N) / 2)), R = r * (0.93 + 0.07 * f) + 0.01; pos.push(Math.cos(a) * R, -(1 - f) * 0.07 - 0.13 - 0.04 * Math.abs(Math.sin(a * N * 1.5)), Math.sin(a) * R); }
    for (let j = 0; j <= rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    // sisi bawah kain: salinan dengan arah terbalik
    const n = g.getAttribute('normal'), P = [...pos, ...pos], Q = [...(n.array as Float32Array), ...Array.from(n.array as Float32Array, (v) => -v)], c = pos.length / 3, front = Array.from(g.getIndex()!.array), out = [...front]; for (let i = 0; i < front.length; i += 3) out.push(front[i] + c, front[i + 2] + c, front[i + 1] + c);
    const d = new THREE.BufferGeometry(); d.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); d.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); d.setIndex(out); return d;
  };
  k.put(once(key('payung', r, h), mk), col, 0, y, 0, 'fabric', {}, false);
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.tube([[0, y + h - 0.03, 0], [c * r * 0.5, y + h * 0.56, s * r * 0.5], [c * r * 0.98, y - 0.02, s * r * 0.98]], 0.008, '#e9e4d6', 'wood', 6); k.tube([[c * 0.03, y - 0.15, s * 0.03], [c * r * 0.45, y + h * 0.58, s * r * 0.45]], 0.006, '#e9e4d6', 'wood', 3); }
}
/** meja layanan: panel berbingkai, pelat kaki, daun meja batu berbibir bulat */
export function counter(k: Maker, len: number, col: string): void {
  k.box(0, 0.53, 0, len, 0.94, 0.58, col, 'plain', 0.02); k.box(0, 0.05, 0.02, len - 0.06, 0.1, 0.58, DARK, 'metal', 0.01);
  k.box(0, 1.04, 0, len + 0.12, 0.07, 0.72, '#f6f3ea', 'stone', 0.03, {}, 3); k.box(0, 0.985, 0, len + 0.04, 0.03, 0.62, '#b08d57', 'metal', 0.01);
  const n = Math.max(2, Math.round(len / 0.75)), w = (len - 0.1) / n;
  for (let i = 0; i < n; i++) { const x = -len / 2 + 0.05 + (i + 0.5) * w; for (const s of [-1, 1]) { k.box(x, 0.54 + s * 0.35, 0.298, w - 0.08, 0.035, 0.022, col, 'plain', 0.01); k.box(x + s * (w / 2 - 0.057), 0.54, 0.298, 0.035, 0.73, 0.022, col, 'plain', 0.01); } for (let j = -2; j <= 2; j++) k.box(x + (j * (w - 0.18)) / 5, 0.54, 0.292, 0.03, 0.62, 0.014, col, 'plain', 0.007, {}, 1); }
}
/** rak buku: papan bersudut halus, buku bervariasi tinggi/tebal/miring, hiasan */
export function shelf(k: Maker, len: number): void {
  for (const s of [-1, 1]) k.box(s * (len / 2 - 0.02), 1.0, 0.05, 0.04, 2.0, 0.42, WOOD, 'wood', 0.012);
  k.box(0, 1.0, -0.14, len - 0.04, 1.98, 0.025, WOOD, 'wood', 0.006, {}, 1); for (const y of [0.06, 0.68, 1.33, 1.98]) k.box(0, y, 0.05, len - 0.03, 0.04, 0.4, WOOD, 'wood', 0.012);
  k.box(0, 2.02, 0.05, len + 0.05, 0.035, 0.46, WOOD, 'wood', 0.015);
  const C = ['#e63946', '#457b9d', '#e9c46a', '#2a9d8f', '#6d597a', '#f4a261', '#3d405b']; let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (const y of [0.08, 0.7, 1.35]) {
    let x = -len / 2 + 0.07; const gap = -len / 2 + len * (0.35 + rnd() * 0.4);
    while (x < len / 2 - 0.1) {
      if (x > gap && x < gap + 0.02 + 0.05) { k.turn(x + 0.13, y, 0.07, [[0.001, 0], [0.05, 0.002], [0.08, 0.08], [0.045, 0.17], [0.035, 0.2], [0.045, 0.21]], C[Math.floor(rnd() * 7)], 'plain', {}, 20); x += 0.3; continue; }
      const t = 0.028 + rnd() * 0.035, h = 0.3 + rnd() * 0.15, d = 0.2 + rnd() * 0.06, c = C[Math.floor(rnd() * 7)], tilt = rnd() > 0.88 ? 0.12 : 0;
      k.box(x + t / 2, y + h / 2, 0.07, t, h, d, c, 'plain', 0.006, { rz: tilt }, 1); k.box(x + t / 2 - tilt * 0.05, y + h * 0.82, 0.07 + d / 2 + 0.001, t * 0.8, 0.012, 0.002, '#f6f3ea', 'plain', 0.001, {}, 0);
      x += t + 0.004 + tilt * 0.4;
    }
  }
}
const leafGeo = () => once('daun', () => {
  const nu = 4, nv = 9, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = i / nu - 0.5, w = Math.sin(Math.min(1, v * 1.04) ** 0.75 * Math.PI) * 0.2; pos.push(u * 2 * w, v - v * v * v * 0.42 - Math.abs(u) * w * -0.5, v * v * 0.75); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.getAttribute('normal').array as Float32Array, c = pos.length / 3, d = new THREE.BufferGeometry();
  d.setAttribute('position', new THREE.Float32BufferAttribute([...pos, ...pos], 3)); d.setAttribute('normal', new THREE.Float32BufferAttribute([...n, ...Array.from(n, (v) => -v)], 3));
  d.setIndex([...idx, ...idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]] + c)]); return d;
});
/** tanaman hias: pot bubutan dengan bibir, tanah, dan daun melengkung satu per satu */
export function plant(k: Maker): void {
  k.turn(0, 0, 0, [[0.001, 0], [0.16, 0.002], [0.175, 0.03], [0.225, 0.36], [0.25, 0.38], [0.255, 0.43], [0.24, 0.45], [0.215, 0.43], [0.21, 0.4]], '#b5653f', 'plaster', {}, 32); k.cyl(0, 0.4, 0, 0.212, 0.01, '#4a3526', 'dirt');
  for (let i = 0; i < 22; i++) { const a = i * 2.4, q = i / 22, s = 0.52 + 0.34 * (1 - q) + (i % 3) * 0.05; k.put(leafGeo(), ['#4b985a', '#5ea867', '#3f8450'][i % 3], Math.cos(-a) * 0.03, 0.4 + q * 0.16, Math.sin(-a) * 0.03, 'plain', { ry: a, rx: 0.75 - q * 0.75 }, false, [s, s, s]); }
}
/** papan tulis: bingkai, baki spidol, kaki beroda, coretan */
export function board(k: Maker): void {
  k.box(0, 1.4, 0, 2.2, 1.2, 0.03, '#f6f3ea', 'plain', 0.008); for (const s of [-1, 1]) { k.box(0, 1.4 + s * 0.6, 0, 2.26, 0.05, 0.055, STEEL, 'metal', 0.02); k.box(s * 1.11, 1.4, 0, 0.05, 1.22, 0.055, STEEL, 'metal', 0.02); k.tube([[s * 0.9, 0.8, 0], [s * 0.9, 0.09, 0]], 0.022, STEEL, 'metal', 4); k.tube([[s * 0.9, 0.07, -0.26], [s * 0.9, 0.1, 0], [s * 0.9, 0.07, 0.26]], 0.02, STEEL, 'metal', 8); for (const z of [-0.26, 0.26]) k.ball(s * 0.9, 0.035, z, 0.035, 0.035, 0.035, DARK); }
  k.box(0, 0.775, 0.06, 1.6, 0.02, 0.1, STEEL, 'metal', 0.008); ['#e63946', '#457b9d', '#2a9d8f'].forEach((c, i) => k.cyl(-0.4 + i * 0.17, 0.797, 0.065, 0.011, 0.13, c, 'plain', 0.011, { rz: Math.PI / 2 }, 10)); k.box(0.35, 0.805, 0.065, 0.16, 0.04, 0.06, DARK, 'fabric', 0.012);
  const line = (y: number, x0: number, x1: number, c: string, w = 0.02) => k.tube(Array.from({ length: 9 }, (_, i) => [x0 + ((x1 - x0) * i) / 8, y + Math.sin(i * 2.3) * w, 0.018] as V), 0.006, c, 'plain', 20);
  line(1.75, -0.9, 0.05, '#e63946'); line(1.58, -0.9, 0.7, '#457b9d', 0.012); line(1.44, -0.9, 0.3, '#457b9d', 0.012); k.ring(0.62, 1.22, 0.018, 0.17, 0.006, '#2a9d8f', 'plain'); line(1.22, -0.8, 0.4, '#2a9d8f', 0.05);
}
/** ranjang hotel: kepala ranjang berkancing, kasur, selimut menjuntai, bantal */
export function bed(k: Maker, col: string): void {
  k.box(0, 0.24, 0, 1.66, 0.2, 2.1, WOOD, 'wood', 0.03); for (const x of [-0.74, 0.74]) for (const z of [-0.95, 0.95]) k.turn(x, 0, z, [[0.025, 0], [0.03, 0.03], [0.045, 0.12], [0.045, 0.15]], '#6b4a33', 'wood', {}, 14);
  k.cushion(0, 0.47, 0, 1.56, 0.27, 2.02, '#f6f3ea', {}, 0.02); k.cushion(0, 0.53, -0.32, 1.66, 0.24, 1.36, col, {}, 0.03); k.cushion(0, 0.635, 0.3, 1.64, 0.09, 0.3, '#ffffff', {}, 0.012);
  for (const s of [-1, 1]) k.cushion(s * 0.38, 0.69, 0.72, 0.66, 0.17, 0.42, '#ffffff', { rx: -0.12 }, 0.05); k.cushion(0, 0.76, 0.5, 0.42, 0.13, 0.36, col, { rx: -0.5 }, 0.05);
  k.box(0, 0.66, 1.08, 1.74, 1.2, 0.09, WOOD, 'wood', 0.04, {}, 3); for (let i = -2; i <= 2; i++) for (const y of [0.78, 1.06]) { k.cushion(i * 0.32, y, 1.025, 0.31, 0.06, 0.27, col, { rx: Math.PI / 2 }, 0.015); }
}
/** nakas + lampu tidur */
export function nightstand(k: Maker): void {
  k.box(0, 0.29, 0, 0.45, 0.4, 0.42, WOOD, 'wood', 0.02); k.box(0, 0.5, 0, 0.49, 0.03, 0.46, WOOD, 'wood', 0.013); for (const y of [0.2, 0.38]) { k.box(0, y, -0.215, 0.4, 0.16, 0.02, WOOD, 'wood', 0.01); k.ball(0, y, -0.235, 0.016, 0.016, 0.016, '#b08d57', 'metal'); }
  for (const x of [-0.18, 0.18]) for (const z of [-0.16, 0.16]) k.cyl(x, 0.05, z, 0.013, 0.1, '#6b4a33', 'wood', 0.02, {}, 10);
  k.turn(0, 0.515, 0, [[0.001, 0], [0.075, 0.002], [0.07, 0.015], [0.03, 0.03], [0.055, 0.09], [0.04, 0.15], [0.012, 0.18], [0.01, 0.24]], '#2a9d8f', 'plain', {}, 24); k.turn(0, 0.7, 0, [[0.165, 0], [0.15, 0.06], [0.115, 0.2]], '#fff1b8', 'fabric', {}, 32); k.turn(0, 0.7, 0, [[0.112, 0.2], [0.147, 0.06], [0.162, 0]], '#fff1b8', 'fabric', {}, 32);
}
/** meja rapat / meja bersama: daun meja lonjong dan dua kaki palang */
export function longTable(k: Maker, len: number, d: number, h = 0.76): void {
  k.box(0, h - 0.03, 0, len, 0.06, d, WOOD, 'wood', 0.028, {}, 3); k.box(0, h - 0.08, 0, len - 0.3, 0.05, d - 0.3, '#6b4a33', 'wood', 0.015);
  for (const s of [-1, 1]) { const x = s * (len / 2 - 0.45); k.box(x, 0.36, 0, 0.09, 0.62, 0.16, DARK, 'metal', 0.02); k.box(x, 0.035, 0, 0.12, 0.07, d * 0.72, DARK, 'metal', 0.03); k.box(x, h - 0.12, 0, 0.1, 0.05, d * 0.66, DARK, 'metal', 0.02); }
  k.box(0, 0.3, 0, len - 0.9, 0.06, 0.05, DARK, 'metal', 0.02);
  for (let i = -1; i <= 1; i++) { k.box(i * len * 0.28, h + 0.008, i % 2 ? 0.2 : -0.2, 0.22, 0.012, 0.3, '#ffffff', 'plain', 0.003, { ry: i * 0.2 }, 1); k.cyl(i * len * 0.28 + 0.16, h + 0.012, i % 2 ? 0.2 : -0.2, 0.006, 0.15, '#457b9d', 'plain', 0.006, { rx: Math.PI / 2 }, 8); }
}
/** mesin espreso: dua kepala seduh, tuas, manometer, rak cangkir */
export function espresso(k: Maker): void {
  k.box(0, 0.2, 0, 0.62, 0.3, 0.44, '#c62f2f', 'paint', 0.05, {}, 3); k.box(0, 0.03, 0.03, 0.62, 0.05, 0.5, STEEL, 'metal', 0.015); k.box(0, 0.37, 0, 0.6, 0.02, 0.42, STEEL, 'metal', 0.008);
  for (const s of [-1, 1]) { k.cyl(s * 0.14, 0.2, 0.25, 0.042, 0.06, STEEL, 'metal'); k.tube([[s * 0.14, 0.165, 0.27], [s * 0.14, 0.155, 0.42]], 0.014, DARK, 'plain', 4); k.cyl(s * 0.14, 0.155, 0.26, 0.036, 0.03, STEEL, 'metal'); k.tube([[s * 0.27, 0.25, 0.22], [s * 0.29, 0.16, 0.27], [s * 0.29, 0.07, 0.27]], 0.007, STEEL, 'metal', 8); }
  k.cyl(0, 0.29, 0.226, 0.04, 0.012, '#f6f3ea', 'plain', 0.04, { rx: Math.PI / 2 }); k.ring(0, 0.29, 0.232, 0.04, 0.005, STEEL);
  for (let i = 0; i < 8; i++) k.turn(-0.22 + (i % 4) * 0.145, 0.38, i < 4 ? -0.09 : 0.08, [[0.001, 0.002], [0.026, 0.002], [0.04, 0.03], [0.044, 0.065], [0.039, 0.065], [0.001, 0.02]], '#f6f3ea', 'plain', {}, 16);
}
/** rak server: pintu berlubang, unit berjajar, kipas, lampu */
export function serverRack(k: Maker, lamp: string): void {
  k.box(0, 1.05, 0, 0.8, 2.1, 1.6, DARK, 'metal', 0.025); for (const z of [-0.4, 0.4]) { k.box(0.405, 1.05, z, 0.02, 1.96, 0.74, '#33353c', 'metal', 0.01);
    for (let i = 0; i < 11; i++) { k.box(0.418, 0.18 + i * 0.172, z, 0.012, 0.145, 0.66, '#1b1c21', 'metal', 0.006, {}, 1); for (let j = 0; j < 3; j++) k.box(0.426, 0.18 + i * 0.172, z - 0.2 + j * 0.09, 0.004, 0.09, 0.07, '#3a3d44', 'metal', 0.002, {}, 0); for (let j = 0; j < 3; j++) k.ball(0.427, 0.18 + i * 0.172, z + 0.18 + j * 0.045, 0.004, 0.009, 0.009, (i + j) % 3 ? lamp : '#52b788'); }
    k.tube([[0.42, 0.9, z + 0.34], [0.445, 0.95, z + 0.34], [0.445, 1.15, z + 0.34], [0.42, 1.2, z + 0.34]], 0.01, STEEL, 'metal', 10); }
}
/** bangku taman: bilah kayu melengkung mengikuti badan, dua kaki besi tuang berlengan */
export function parkBench(k: Maker, col: string): void {
  for (let i = 0; i < 5; i++) k.box(0, 0.47 - Math.sin((i / 4) * Math.PI) * 0.015, 0.21 - i * 0.098, 1.8, 0.035, 0.082, col, 'wood', 0.014);
  for (let i = 0; i < 4; i++) k.box(0, 0.6 + i * 0.105, -0.245 - i * 0.022, 1.8, 0.082, 0.032, col, 'wood', 0.014, { rx: -0.2 });
  for (const s of [-1, 1]) {
    const x = s * 0.75; k.tube([[x, 0.02, 0.25], [x, 0.22, 0.17], [x, 0.44, 0.2], [x, 0.44, -0.2], [x, 0.7, -0.29], [x, 0.97, -0.345]], 0.024, DARK, 'metal', 26); k.tube([[x, 0.02, -0.3], [x, 0.24, -0.17], [x, 0.44, -0.12]], 0.024, DARK, 'metal', 10); k.tube([[x, 0.15, 0.19], [x, 0.2, 0], [x, 0.15, -0.21]], 0.014, DARK, 'metal', 10);
    k.tube([[x, 0.45, 0.2], [x, 0.6, 0.24], [x, 0.7, 0.18], [x, 0.7, -0.1], [x, 0.68, -0.27]], 0.02, DARK, 'metal', 20); k.ring(x, 0.57, 0.02, 0.07, 0.01, DARK, 'metal', { ry: Math.PI / 2 }); for (const z of [0.25, -0.3]) k.cyl(x, 0.012, z, 0.045, 0.024, DARK, 'metal', 0.032, {}, 14);
  }
}
/** bangku tanpa sandaran (aula Sea World) */
export function hallBench(k: Maker, len: number, d: number, col: string, leg: string): void {
  k.cushion(0, 0.45, 0, len, 0.12, d, col, {}, 0.015); k.box(0, 0.375, 0, len - 0.06, 0.05, d - 0.06, WOOD, 'wood', 0.02);
  for (const s of [-1, 1]) for (const z of [-1, 1]) k.tube([[s * (len / 2 - 0.35), 0.36, z * d * 0.32], [s * (len / 2 - 0.22), 0.02, z * d * 0.4]], 0.026, leg, 'metal', 4); k.tube([[-len / 2 + 0.3, 0.2, 0], [len / 2 - 0.3, 0.2, 0]], 0.016, leg, 'metal', 4);
}
