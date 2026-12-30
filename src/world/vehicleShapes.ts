import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { gridGeometry, sweep, type Ring, type SweepOpts } from '../engine/shapes';
import { trs } from '../engine/builder';
import { PartBuilder, pbrMaterials, pbrMesh, type Finish } from '../engine/pbr';

/**
 * Alat bentuk kendaraan: bodi berlekuk (loft), kotak bersudut bulat, pipa, roda, dan
 * `Kit` yang memisahkan bagian bergerak ke simpulnya sendiri. Depan = +Z, y = 0 di aspal.
 */
type Table = [x: number, y: number][];
/** kurva mulus melewati titik-titik tabel tanpa melampaui nilainya (kubik monoton) */
export function curveOf(t: Table): (x: number) => number {
  const n = t.length, d = t.slice(1).map((b, i) => (b[1] - t[i][1]) / (b[0] - t[i][0]));
  const m = t.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => {
    if (x <= t[0][0]) return t[0][1];
    if (x >= t[n - 1][0]) return t[n - 1][1];
    let i = 0; while (x > t[i + 1][0]) i++;
    const h = t[i + 1][0] - t[i][0], s = (x - t[i][0]) / h, q = s * s, c = q * s;
    return (2 * c - 3 * q + 1) * t[i][1] + (c - 2 * q + s) * h * m[i] + (3 * q - 2 * c) * t[i + 1][1] + (c - q) * h * m[i + 1];
  };
}
export interface HullSpec {
  z: [number, number];
  top: Table; half: Table; bot: number | Table;
  /** jari-jari sudut atas, lengkung atap/kap, cembung sisi, condong ke dalam per meter tinggi */
  r?: number; crown?: number; barrel?: number; lean?: number;
  /** panjang & dalam pembulatan ujung [belakang, depan] */
  round?: [number, number]; inset?: number;
  /** lengkung roda: pusat z, y dan jari-jari */
  arches?: [z: number, y: number, r: number][];
  /** garis pahatan di sisi: tinggi & kedalamannya */
  crease?: [y: number, depth: number];
}
/** Bodi: penampang kotak-bulat yang berubah sepanjang z. v = 0 tengah atas, ±0.4…0.7 sudut, ±1 tepi bawah. */
export class Hull {
  private top: (z: number) => number; private half: (z: number) => number; private bot: (z: number) => number;
  constructor(readonly s: HullSpec) {
    this.top = curveOf(s.top); this.half = curveOf(s.half);
    const b = typeof s.bot === 'number' ? () => s.bot as number : curveOf(s.bot);
    this.bot = (z) => { let y = b(z); for (const [c, cy, r] of s.arches ?? []) { const d = Math.abs(z - c); if (d < r) y = Math.max(y, cy + Math.sqrt(r * r - d * d)); } return y; };
  }
  private at(z: number): { W: number; T: number; B: number; r: number } {
    const { s } = this, [z0, z1] = s.z, [e0, e1] = s.round ?? [0.14, 0.14], k = z - z0 < e0 ? 1 - (z - z0) / e0 : z1 - z < e1 ? 1 - (z1 - z) / e1 : 0;
    const i = (s.inset ?? 0.09) * (1 - Math.sqrt(Math.max(0, 1 - k * k)));
    const T = this.top(z) - i * 0.8, B = Math.min(T - 0.004, this.bot(z) + i * 0.5), W = this.half(z) - i;
    return { W, T, B, r: Math.min(s.r ?? 0.1, W * 0.8, (T - B) * 0.8) };
  }
  point(z: number, v: number): THREE.Vector3 {
    const { s } = this, { W, T, B, r } = this.at(z), a = Math.min(1, Math.abs(v)), crown = s.crown ?? 0.03;
    let x: number, y: number, k = 1;
    if (a < 0.4) { x = ((W - r) * a) / 0.4; y = T; }
    else if (a < 0.7) { const t = ((a - 0.4) / 0.3) * Math.PI * 0.5; x = W - r + r * Math.sin(t); y = T - r + r * Math.cos(t); }
    else { const t = (a - 0.7) / 0.3; x = W; y = T - r - (T - r - B) * t; k = 1 - t; }
    y -= Math.min(crown, (T - B) * 0.3) * (x / W) ** 2 * k;
    const h = (y - B) / Math.max(0.05, T - B);
    x -= (s.barrel ?? 0) * (h - 0.55) ** 2 * 4 * (x / W) + (s.lean ?? 0) * Math.max(0, y - B) * (x / W);
    if (s.crease) x -= s.crease[1] * Math.exp(-(((y - s.crease[0]) / 0.075) ** 2)) * (x / W) ** 6;
    return new THREE.Vector3(Math.sign(v) * x, y, z);
  }
  /** v pada sisi untuk ketinggian y, atau pada atap untuk jarak x dari tengah */
  vy(z: number, y: number): number { const { T, B, r } = this.at(z); return 0.7 + 0.3 * THREE.MathUtils.clamp((T - r - y) / Math.max(0.01, T - r - B), 0, 1); }
  vx(z: number, x: number): number { const { W, r } = this.at(z); return (0.4 * x) / (W - r); }
  /** potongan z: merata, rapat di ujung yang bulat dan di lengkung roda */
  cuts(n: number, a = this.s.z[0], b = this.s.z[1], q = 1): number[] {
    const out = new Set<number>(), [z0, z1] = this.s.z, [e0, e1] = this.s.round ?? [0.14, 0.14], m = q ? 5 : 2, add = (z: number) => { if (z >= a - 1e-6 && z <= b + 1e-6) out.add(+Math.min(b, Math.max(a, z)).toFixed(4)); };
    for (let i = 0; i <= n; i++) add(a + ((b - a) * i) / n);
    for (let i = 0; i <= m; i++) { const k = 1 - Math.sin((i / m) * Math.PI * 0.5); add(z0 + e0 * k); add(z1 - e1 * k); }
    for (const [c, , r] of this.s.arches ?? []) { const w = q ? 14 : 6; for (let i = 0; i <= w; i++) add(c - r * Math.cos((i / w) * Math.PI)); add(c - r - 0.004); add(c + r + 0.004); }
    const s = [...out].sort((x, y) => x - y);
    return s.filter((z, i) => !i || z - s[i - 1] > 0.0015);
  }
  /** lembaran permukaan; `v` boleh bergantung pada z. `off` = diangkat dari bodi */
  patch(zs: number[], v: number[] | ((z: number) => number[]), off = 0): THREE.BufferGeometry {
    const rows = zs.map((z) => (typeof v === 'function' ? v(z) : v).slice().sort((a, b) => b - a)), pts = zs.flatMap((z, i) => rows[i].map((a) => this.point(z, a)));
    const g = gridGeometry(pts, rows[0].length, zs.length, false);
    if (off) { const p = g.getAttribute('position'), n = g.getAttribute('normal'); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * off, p.getY(i) + n.getY(i) * off, p.getZ(i) + n.getZ(i) * off); }
    return g;
  }
  /** lembaran di sisi `s` (±1) antara dua ketinggian */
  side(s: number, zs: number[], y0: number | ((z: number) => number), y1: number | ((z: number) => number), off = 0.006, n = 3): THREE.BufferGeometry {
    const f = (y: number | ((z: number) => number), z: number) => (typeof y === 'number' ? y : y(z));
    return this.patch(zs, (z) => Array.from({ length: n + 1 }, (_, i) => s * this.vy(z, f(y0, z) + ((f(y1, z) - f(y0, z)) * i) / n)), off);
  }
  /** tutup datar di ujung */
  cap(front: boolean, n = 17): THREE.BufferGeometry {
    const z = this.s.z[front ? 1 : 0], c = new THREE.Vector3(), ring = Array.from({ length: n }, (_, i) => this.point(z, 1 - (2 * i) / (n - 1)));
    for (const p of ring) c.addScaledVector(p, 1 / n);
    const pos: number[] = [], nor: number[] = [], idx: number[] = [];
    for (const p of [c, ...ring]) { pos.push(p.x, p.y, z); nor.push(0, 0, front ? 1 : -1); }
    for (let i = 0; i < n; i++) { const a = i + 1, b = ((i + 1) % n) + 1; idx.push(0, front ? a : b, front ? b : a); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return g;
  }
}
export const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** baris v simetris: rapat di sudut */
export const vAll = (q: number, a = 1) => { const h = q === 2 ? [0, 0.12, 0.25, 0.4, 0.46, 0.52, 0.58, 0.64, 0.7, 0.75, 0.8, 0.86, 0.93, 1] : q ? [0, 0.2, 0.4, 0.475, 0.55, 0.625, 0.7, 0.8, 0.9, 1] : [0, 0.4, 0.55, 0.7, 1]; const p = h.filter((v) => v <= a + 1e-6); return [...p.slice(1).map((v) => -v).reverse(), ...p]; };

const cache = new Map<string, THREE.BufferGeometry>();
const once = (k: string, f: () => THREE.BufferGeometry) => { let g = cache.get(k); if (!g) cache.set(k, g = f()); return g; };
export const rounded = (w: number, h: number, d: number, r: number, seg: number) => {
  const R = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  return once(`rb${[w, h, d, R].map((v) => v.toFixed(3))},${seg}`, () => (seg ? new RoundedBoxGeometry(w, h, d, seg, R) : new THREE.BoxGeometry(w, h, d)));
};

type Vec = [number, number, number];
interface Pose { ry?: number; rx?: number; rz?: number }
/** penggambar yang terikat pada satu simpul; semua koordinat tetap koordinat kendaraan */
export class Pen {
  constructor(readonly b: PartBuilder, readonly q: number) {}
  geo(g: THREE.BufferGeometry, col: string, fin: Finish, m?: THREE.Matrix4): void { this.b.add(g, col, fin, m); }
  /** kotak bersudut bulat (x, y, z = tengah) */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: string, fin: Finish, r = 0.03, o: Pose = {}): void {
    this.b.add(rounded(w, h, d, r, Math.max(w, h, d) > 0.25 ? this.q : Math.min(this.q, 1)), col, fin, trs(x, y, z, o.ry ?? 0, 1, 1, 1, o.rx ?? 0, o.rz ?? 0));
  }
  /** silinder; `axis` = arah sumbunya */
  cyl(x: number, y: number, z: number, r: number, h: number, axis: 'x' | 'y' | 'z', col: string, fin: Finish, rTop = r): void {
    const n = [8, 14, 24][this.q];
    this.b.add(once(`cy${(rTop / r).toFixed(3)},${n}`, () => new THREE.CylinderGeometry(rTop / r, 1, 1, n)), col, fin, trs(x, y, z, 0, r, h, r, axis === 'z' ? Math.PI / 2 : 0, axis === 'x' ? -Math.PI / 2 : 0));
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, col: string, fin: Finish, o: Pose = {}): void {
    const n = [7, 12, 18][this.q];
    this.b.add(once('sp' + n, () => new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7))), col, fin, trs(x, y, z, o.ry ?? 0, rx, ry, rz, o.rx ?? 0, o.rz ?? 0));
  }
  ring(x: number, y: number, z: number, r: number, t: number, col: string, fin: Finish, o: Pose = {}, arc = Math.PI * 2): void {
    this.b.add(new THREE.TorusGeometry(r, t, [4, 6, 10][this.q], [10, 20, 36][this.q], arc), col, fin, trs(x, y, z, o.ry ?? 0, 1, 1, 1, o.rx ?? 0, o.rz ?? 0));
  }
  /** pipa melewati titik-titik */
  tube(p: Vec[], r: number, col: string, fin: Finish, n = 6): void {
    const c = new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)), false, 'centripetal');
    this.b.add(new THREE.TubeGeometry(c, Math.max(p.length, Math.round(n * [0.5, 1, 1.6][this.q])), r, [4, 6, 9][this.q], false), col, fin);
  }
  /** bodi lunak berpenampang elips di sepanjang jalur; ujungnya ditutup membulat */
  flow(r: [p: Vec, w: number, h: number][], col: string, fin: Finish, o: SweepOpts = {}): void {
    const R: Ring[] = r.map(([p, w, h]) => ({ p, w, h })), end = (a: Ring, b: Ring, flip: boolean): Ring[] => {
      const d = new THREE.Vector3(...a.p).sub(new THREE.Vector3(...b.p)).normalize().multiplyScalar(Math.min(a.w, a.h) * 0.8), k = [0.55, 0.86, 1].map((s) => ({ p: [a.p[0] + d.x * s, a.p[1] + d.y * s, a.p[2] + d.z * s] as Vec, w: Math.max(5e-4, a.w * Math.sqrt(1 - s * s)), h: Math.max(5e-4, a.h * Math.sqrt(1 - s * s)) }));
      return flip ? k.reverse() : k;
    };
    this.b.add(sweep([...end(R[0], R[1], true), ...R, ...end(R[R.length - 1], R[R.length - 2], false)], { up: [0, 1, 0], pow: 2.6, ...o, seg: o.seg ?? [7, 12, 18][this.q], sub: [1, 2, 3][this.q] }), col, fin);
  }
}
/** Rakitan: tiap simpul = satu bagian bergerak. `flat` = semuanya disatukan (kendaraan jauh / parkir). */
export class Kit {
  readonly root = new THREE.Group();
  private nodes = new Map<string, { o: THREE.Object3D; rest: THREE.Matrix4; pen: Pen; glass: PartBuilder }>();
  private one: PartBuilder | null;
  constructor(readonly q: number, flat = false) { this.one = flat ? new PartBuilder() : null; this.nodes.set('', { o: this.root, rest: new THREE.Matrix4(), pen: new Pen(this.one ?? new PartBuilder(), q), glass: new PartBuilder() }); }
  /** simpul baru, titik putarnya di (x, y, z) terhadap induk */
  node(name: string, parent = '', x = 0, y = 0, z = 0, rx = 0): Pen {
    const p = this.nodes.get(parent)!, o = new THREE.Object3D(), m = trs(x, y, z, 0, 1, 1, 1, rx), rest = p.rest.clone().multiply(m), inv = rest.clone().invert();
    o.name = name; o.position.set(x, y, z); o.rotation.x = rx; o.userData.inv = inv.toArray();
    p.o.add(o);
    const n = { o, rest, pen: new Pen(this.one ?? new PartBuilder(inv), this.q), glass: new PartBuilder(inv) };
    this.nodes.set(name, n);
    return n.pen;
  }
  pen(name: string): Pen { return this.nodes.get(name)!.pen; }
  /** kaca bening (kaca depan); versi jauh memakai kaca gelap */
  glass(name: string, g: THREE.BufferGeometry): void { if (this.one) this.one.add(g, '#5d7f96', 'glass'); else this.nodes.get(name)!.glass.add(g, '#cfe6f2', 'glass'); }
  /** lampu menyala: lembaran bercahaya di atas lampu, hanya tampil saat dipakai */
  lamp(name: 'rem' | 'seinL' | 'seinR', parent: string, draw: (p: Pen) => void): void {
    if (this.one) return;
    const n = this.nodes.get(parent)!, b = new PartBuilder(n.rest.clone().invert());
    draw(new Pen(b, Math.min(this.q, 1)));
    const m = pbrMesh(b.geometry(), name === 'rem' ? pbrMaterials().brake : pbrMaterials().turn, false);
    m.name = name; m.visible = false; m.userData.noComicEdge = true; n.o.add(m);
  }
  finish(): THREE.Group {
    if (this.one) { this.root.clear(); this.root.add(pbrMesh(this.one.geometry())); return this.root; }
    for (const { o, pen, glass } of this.nodes.values()) {
      if (!pen.b.empty) o.add(pbrMesh(pen.b.geometry()));
      if (!glass.empty) { const m = pbrMesh(glass.geometry(), pbrMaterials().clear, false); m.renderOrder = 5; o.add(m); }
    }
    return this.root;
  }
}

export interface WheelLook { rim?: number; spokes?: number; /** sisi velg yang terlihat */ out?: number; knob?: boolean; col?: string; fin?: Finish; disc?: boolean; thin?: boolean }
/** ban + velg pada pusat (x, y, z), poros sejajar X. `out` = sisi velg yang terlihat */
export function wheel(p: Pen, x: number, y: number, z: number, r: number, w: number, o: WheelLook = {}): void {
  const { q } = p, rr = r * (o.rim ?? 0.66), out = o.out ?? 0, m = trs(x, y, z, 0, 1, 1, 1, 0, -Math.PI / 2), n = [12, 24, 36][q], col = o.col ?? '#b9bfc6', fin = o.fin ?? 'steel';
  const L = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n);
  const h = w / 2, tire: [number, number][] = q ? [[rr - 0.01, h * 0.7], [rr + 0.012, h * 0.9], [r * 0.84, h], [r * 0.93, h * 0.94], [r * 0.985, h * 0.76], [r, h * 0.5], [r, 0.022 * (w / 0.2)], [r - 0.012, 0.014 * (w / 0.2)], [r - 0.012, -0.014 * (w / 0.2)], [r, -0.022 * (w / 0.2)], [r, -h * 0.5], [r * 0.985, -h * 0.76], [r * 0.93, -h * 0.94], [r * 0.84, -h], [rr + 0.012, -h * 0.9], [rr - 0.01, -h * 0.7]] : [[rr - 0.01, h * 0.8], [r * 0.9, h], [r, h * 0.6], [r, -h * 0.6], [r * 0.9, -h], [rr - 0.01, -h * 0.8]];
  p.geo(L(tire.reverse()), '#1c1c20', 'rubber', m);
  p.geo(L([[rr * 0.86, -h * 0.78], [rr + 0.004, -h * 0.84], [rr * 0.93, -h * 0.6], [rr * 0.9, 0], [rr * 0.93, h * 0.6], [rr + 0.004, h * 0.84], [rr * 0.86, h * 0.78]]), col, fin, m);
  p.geo(L([[rr * 0.86, h * 0.78], [rr * 0.84, h * 0.5], [rr * 0.84, -h * 0.5], [rr * 0.86, -h * 0.78]]), '#2e3036', 'steel', m);
  const s = o.spokes ?? 5, face = out * h * 0.55;
  if (o.disc !== false) p.cyl(x - out * h * 0.1, y, z, rr * 0.66, 0.018, 'x', '#8c9299', 'steel');
  if (!o.thin) p.cyl(x - out * h * 0.35, y, z, rr * 0.9, 0.02, 'x', '#1a1b1f', 'plastic');
  for (let i = 0; i < s; i++) {
    const a = (i / s) * Math.PI * 2, t = o.thin ? 0.022 : rr * 0.2, l = rr * 0.86;
    p.b.add(rounded(o.thin ? w * 0.3 : 0.035, l, t, t * 0.4, q ? Math.min(2, q) : 0), col, fin, new THREE.Matrix4().makeTranslation(x + face, y, z).multiply(trs(0, 0, 0, 0, 1, 1, 1, a)).multiply(trs(0, l / 2, 0, 0, 1, 1, 1, 0, -out * 0.12)));
  }
  p.cyl(x + face * 1.05, y, z, rr * 0.2, o.thin ? w * 0.9 : 0.05, 'x', o.thin ? '#3a3d44' : col, fin);
  if (o.knob && q) for (let i = 0; i < 22; i++) for (const e of [-1, 1]) {
    const a = ((i + (e > 0 ? 0.5 : 0)) / 22) * Math.PI * 2;
    p.b.add(rounded(h * 0.72, 0.03, r * 0.17, 0.006, 0), '#1c1c20', 'rubber', new THREE.Matrix4().makeTranslation(x + e * h * 0.58, y, z).multiply(trs(0, 0, 0, 0, 1, 1, 1, a)).multiply(trs(0, r + 0.004, 0)));
  }
}
