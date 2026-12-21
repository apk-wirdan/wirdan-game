import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { sharedMaterials, curve } from '../engine/materials';
import { ROUNDABOUT } from '../world/city';

/**
 * Lalu lintas: mobil, angkot, taksi, dan motor berjalan di LAJUR KIRI (seperti di
 * Indonesia) dan memutari bundaran searah jarum jam. Kendaraan berhenti bila
 * Wira (atau kendaraan lain) menghalangi, lalu membunyikan klakson dengan marah.
 */

type V2 = [number, number];
const LANE = 1.9;

function arc(a0: number, a1: number, r: number): V2[] {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.12));
  const out: V2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

/** geser poligon tertutup ke kiri arah jalan (miter) */
function offsetLeft(p: V2[], d: number): V2[] {
  const n = p.length;
  const left = (a: V2, b: V2): V2 => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; };
  return p.map((v, i) => {
    const n1 = left(p[(i - 1 + n) % n], v), n2 = left(v, p[(i + 1) % n]);
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1];
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml; mz /= ml;
    const k = d / Math.max(0.35, mx * n1[0] + mz * n1[1]);
    return [v[0] + mx * k, v[1] + mz * k];
  });
}

/** tikungan dibulatkan (kurva kuadratik) agar kendaraan berbelok mulus */
function fillet(p: V2[], r: number): V2[] {
  const n = p.length, out: V2[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], v = p[i], c = p[(i + 1) % n];
    const la = Math.hypot(v[0] - a[0], v[1] - a[1]), lc = Math.hypot(c[0] - v[0], c[1] - v[1]);
    const da: V2 = [(v[0] - a[0]) / la, (v[1] - a[1]) / la], dc: V2 = [(c[0] - v[0]) / lc, (c[1] - v[1]) / lc];
    if (da[0] * dc[0] + da[1] * dc[1] > 0.985) { out.push(v); continue; }
    const rr = Math.min(r, la / 2.05, lc / 2.05);
    const p0: V2 = [v[0] - da[0] * rr, v[1] - da[1] * rr], p2: V2 = [v[0] + dc[0] * rr, v[1] + dc[1] * rr];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * v[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * v[1] + t * t * p2[1]]);
    }
  }
  return out;
}

class Path {
  pts: THREE.Vector3[] = [];
  cum: number[] = [];
  total = 0;
  constructor(center: V2[]) {
    const lane = fillet(offsetLeft(center, LANE), 5);
    for (let i = 0; i < lane.length; i++) {
      const v = new THREE.Vector3(lane[i][0], 0.03, lane[i][1]);
      if (i) this.total += v.distanceTo(this.pts[i - 1]);
      this.cum.push(this.total);
      this.pts.push(v);
    }
    this.total += this.pts[0].distanceTo(this.pts[this.pts.length - 1]);
  }
  at(s: number, pos: THREE.Vector3, dir: THREE.Vector3): void {
    s = ((s % this.total) + this.total) % this.total;
    let lo = 0, hi = this.cum.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.cum[m] <= s) lo = m; else hi = m - 1; }
    const a = this.pts[lo], b = this.pts[(lo + 1) % this.pts.length];
    const segEnd = lo + 1 < this.cum.length ? this.cum[lo + 1] : this.total;
    const t = (s - this.cum[lo]) / Math.max(1e-6, segEnd - this.cum[lo]);
    pos.lerpVectors(a, b, t);
    dir.subVectors(b, a).normalize();
  }
}

// ---------- model kendaraan (low-poly, palet kota) ----------
type Kind = 'car' | 'taxi' | 'angkot' | 'moto';
const build = (fn: (b: WorldBuilder) => void) => { const b = new WorldBuilder(); fn(b); return b.build(sharedMaterials.world, sharedMaterials.outline).group; };
const wheel = (b: WorldBuilder, x: number, z: number, r = 0.32, w = 0.22) => {
  b.add(GEO.cyl16, '#2b2a33', trs(x, r, z, 0, r, w, r, 0, Math.PI / 2), {});
  b.add(GEO.cyl10, '#c9c3b5', trs(x + Math.sign(x) * 0.02, r, z, 0, r * 0.45, w + 0.02, r * 0.45, 0, Math.PI / 2), { outline: false });
};
function makeVehicle(kind: Kind, color: string): THREE.Group {
  if (kind === 'moto') {
    const jacket = ['#e63946', '#2a9d8f', '#3d405b', '#f4a261', '#6d597a'][Math.floor(Math.random() * 5)];
    return build((b) => {
      wheel(b, 0, 0.6, 0.3, 0.12);
      wheel(b, 0, -0.6, 0.3, 0.12);
      b.box(0, 0.35, 0, 0.32, 0.38, 1.0, color);
      b.box(0, 0.72, -0.2, 0.3, 0.1, 0.62, '#2b2a33');                       // jok
      b.box(0, 0.62, 0.5, 0.36, 0.5, 0.2, color);                             // tameng depan
      b.box(0, 1.05, 0.5, 0.7, 0.05, 0.05, '#2b2a33', { outline: false });   // setang
      b.box(0, 0.8, 0.62, 0.18, 0.12, 0.05, '#fff1b8', { outline: false });  // lampu
      // pengendara
      b.box(0, 0.8, -0.25, 0.4, 0.55, 0.28, jacket);
      for (const s of [-1, 1]) {
        b.add(GEO.box, jacket, trs(s * 0.24, 1.05, 0.1, 0, 0.1, 0.1, 0.55, -0.35), {});
        b.add(GEO.box, '#2f4858', trs(s * 0.13, 0.62, -0.05, 0, 0.13, 0.13, 0.55, 0.2), {});
      }
      b.sphere(0, 1.55, -0.22, 0.2, '#d9a074');
      b.sphere(0, 1.6, -0.24, 0.23, ['#ffd166', '#e63946', '#f6f3ea', '#118ab2'][Math.floor(Math.random() * 4)], { sy: 0.95 }); // helm
      b.box(0, 1.56, -0.03, 0.3, 0.12, 0.04, '#2b3a4a', { outline: false });   // kaca helm
    });
  }
  const L = kind === 'angkot' ? 4.2 : 3.9, W = 1.75;
  return build((b) => {
    for (const z of [L / 2 - 0.75, -L / 2 + 0.75]) { wheel(b, W / 2 - 0.08, z); wheel(b, -W / 2 + 0.08, z); }
    b.box(0, 0.3, 0, W, 0.55, L, color);
    if (kind === 'angkot') {
      b.box(0, 0.85, -0.25, W - 0.05, 1.05, L - 0.9, color);
      b.box(0, 1.92, -0.25, W, 0.08, L - 0.8, '#f6f3ea');
      for (const s of [-1, 1]) b.box(s * (W / 2 - 0.01), 1.15, -0.4, 0.04, 0.45, L - 1.6, '#7d9fbd', { outline: false });
      b.box(0, 1.2, L / 2 - 0.68, W - 0.2, 0.5, 0.05, '#7d9fbd', { outline: false });
      b.box(0, 0.62, 0, W + 0.02, 0.1, L - 0.2, '#f6f3ea', { outline: false });
    } else {
      b.box(0, 0.85, -0.25, W - 0.15, 0.6, L * 0.5, color);
      b.box(0, 0.98, L * 0.25 - 0.24, W - 0.3, 0.42, 0.05, '#7d9fbd', { outline: false });
      b.box(0, 0.98, -L * 0.25 - 0.27, W - 0.3, 0.42, 0.05, '#7d9fbd', { outline: false });
      for (const s of [-1, 1]) b.box(s * (W / 2 - 0.07), 0.98, -0.25, 0.04, 0.4, L * 0.46, '#7d9fbd', { outline: false });
      if (kind === 'taxi') {
        b.box(0, 1.45, -0.25, 0.6, 0.2, 0.3, '#f6f3ea');
        b.box(0, 0.62, 0, W + 0.02, 0.08, L - 0.4, '#2b2a33', { outline: false });
      }
    }
    for (const s of [-1, 1]) {
      b.box(s * 0.58, 0.42, L / 2, 0.32, 0.16, 0.05, '#fff1b8', { outline: false });
      b.box(s * 0.62, 0.45, -L / 2, 0.28, 0.14, 0.05, '#e63946', { outline: false });
    }
    b.box(0, 0.12, L / 2 + 0.03, W - 0.1, 0.18, 0.08, '#9aa3ab', { outline: false });
    b.box(0, 0.12, -L / 2 - 0.03, W - 0.1, 0.18, 0.08, '#9aa3ab', { outline: false });
  });
}

// ---------- balon teks klakson ----------
function bubbleTexture(lines: string[], bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 200;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.strokeStyle = '#1d1a2b';
  g.lineWidth = 10;
  g.beginPath();
  g.roundRect(8, 8, 496, 150, 28);
  g.fill(); g.stroke();
  g.beginPath(); g.moveTo(230, 156); g.lineTo(256, 194); g.lineTo(282, 156); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = bg; g.fillRect(232, 148, 48, 12);
  g.fillStyle = '#1d1a2b';
  g.textAlign = 'center';
  g.font = '700 64px Kalam, sans-serif';
  g.fillText(lines[0], 256, 80);
  g.font = '700 40px "Patrick Hand", sans-serif';
  g.fillText(lines[1], 256, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface HonkEvent { kind: Kind; dist: number; line: [string, string] }

const ANGRY: [string, string][] = [
  ['BEEP BEEP! 😠', 'Hey! Watch out!'],
  ['TIN TIN! 😤', 'Move, please!'],
  ['HONK! 😡', 'Look both ways!'],
  ['BEEP! 😠', "Don't stand on the road!"],
];

class Vehicle {
  pos = new THREE.Vector3();
  dir = new THREE.Vector3(0, 0, 1);
  speed = 0;
  honkT = 0.6;
  bubbleT = 0;
  blockedByPlayer = false;
  readonly half: [number, number];
  readonly maxSpeed: number;
  constructor(public id: number, public kind: Kind, public path: Path, public s: number, public group: THREE.Group, public bubble: THREE.Sprite, private bubbleMats: THREE.SpriteMaterial[]) {
    this.half = kind === 'moto' ? [0.35, 0.85] : [0.9, kind === 'angkot' ? 2.15 : 2.0];
    this.maxSpeed = kind === 'moto' ? 8.5 : kind === 'angkot' ? 6.5 : 7.5;
    path.at(s, this.pos, this.dir);
  }
  showBubble(): number {
    const i = Math.floor(Math.random() * this.bubbleMats.length);
    this.bubble.material = this.bubbleMats[i];
    this.bubbleT = 1.8;
    return i;
  }
}

export class Traffic {
  readonly group = new THREE.Group();
  /** dibaca oleh alat uji */
  vehicles: Vehicle[] = [];
  private tmpP = new THREE.Vector3();
  private tmpD = new THREE.Vector3();

  constructor() {
    const R = ROUNDABOUT.lane;
    const P = Math.PI;
    const loops: V2[][] = [
      // L1: Main St barat → bundaran (barat→utara) → Harbor Rd utara → Canal Rd → West St
      [[-56, 0], ...arc(P, 1.5 * P, R), [0, -36], [-56, -36]],
      // L2: Harbor Rd utara ke selatan → bundaran (utara→timur) → Main St timur → East St → Canal Rd
      [[0, -36], ...arc(1.5 * P, 2 * P, R), [48, 0], [48, -36]],
      // L3: Sea Rd timur → East St → Main St ke barat → bundaran (timur→selatan) → Harbor Rd selatan
      [[0, 38], [48, 38], [48, 0], ...arc(0, 0.5 * P, R)],
      // L4: Harbor Rd selatan ke utara → bundaran (selatan→barat) → Main St barat → West St → Sea Rd
      [...arc(0.5 * P, P, R), [-56, 0], [-56, 38], [0, 38]],
    ];
    const plan: Kind[][] = [['car', 'moto', 'angkot'], ['taxi', 'moto', 'car'], ['car', 'moto'], ['angkot', 'moto', 'car']];
    const colors = ['#e63946', '#457b9d', '#f6f3ea', '#2a9d8f', '#6d597a', '#3d405b', '#f4a261'];
    const mats = ANGRY.map(([a, b]) => new THREE.SpriteMaterial({ map: bubbleTexture([a, b], '#fffdf5'), depthWrite: false }));
    let id = 0;
    loops.forEach((loop, li) => {
      const path = new Path(loop);
      const kinds = plan[li];
      kinds.forEach((kind, k) => {
        const color = kind === 'taxi' ? '#ffd166' : kind === 'angkot' ? (li % 2 ? '#2a9d8f' : '#4361ee') : colors[(id * 3 + li) % colors.length];
        const g = makeVehicle(kind, color);
        const bubble = new THREE.Sprite(mats[0]);
        bubble.scale.set(2.8, 1.1, 1);
        bubble.visible = false;
        bubble.renderOrder = 25;
        this.group.add(g, bubble);
        this.vehicles.push(new Vehicle(id++, kind, path, (path.total * k) / kinds.length + li * 7, g, bubble, mats));
      });
    });
  }

  /** perbarui kendaraan; dorong pemain keluar bila menabrak badan kendaraan. */
  update(dt: number, player: THREE.Vector3, feetY: number): HonkEvent[] {
    const events: HonkEvent[] = [];
    const onStreet = feetY < 1.2; // di jembatan penyeberangan → tidak menghalangi
    for (const v of this.vehicles) {
      const f = v.dir;
      let target = v.maxSpeed;
      // perlambat di tikungan / bundaran
      v.path.at(v.s + 7, this.tmpP, this.tmpD);
      if (f.dot(this.tmpD) < 0.92) target = Math.min(target, 4.2);
      // pemain di depan?
      v.blockedByPlayer = false;
      if (onStreet) {
        const dx = player.x - v.pos.x, dz = player.z - v.pos.z;
        const along = dx * f.x + dz * f.z, lat = Math.abs(dx * f.z - dz * f.x);
        if (along > -0.2 && along < v.half[1] + 5.5 && lat < v.half[0] + 0.8) { target = 0; v.blockedByPlayer = true; }
      }
      // kendaraan lain di depan (dengan pemecah seri agar tidak saling menunggu)
      for (const o of this.vehicles) {
        if (o === v) continue;
        const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z;
        const along = dx * f.x + dz * f.z;
        if (along <= 0 || along > v.half[1] + o.half[1] + 3.5) continue;
        const lat = Math.abs(dx * f.z - dz * f.x);
        if (lat > v.half[0] + o.half[0] + 0.3) continue;
        const back = -(dx * o.dir.x + dz * o.dir.z); // posisi saya di depan kendaraan lain?
        if (back > 0 && back < 8 && v.id < o.id) continue;
        target = 0;
      }
      const acc = target > v.speed ? 3.5 : 14;
      v.speed += Math.max(-acc * dt, Math.min(acc * dt, target - v.speed));
      v.s += v.speed * dt;
      v.path.at(v.s, v.pos, v.dir);
      v.group.position.copy(v.pos);
      v.group.rotation.y = Math.atan2(v.dir.x, v.dir.z);
      v.group.rotation.z = v.kind === 'moto' ? -Math.min(0.25, Math.max(-0.25, (1 - f.dot(this.tmpD)) * 3)) * Math.sign(f.x * this.tmpD.z - f.z * this.tmpD.x) : 0;

      // klakson marah saat dihalangi pemain
      if (v.blockedByPlayer && v.speed < 1.5) {
        v.honkT -= dt;
        if (v.honkT <= 0) {
          v.honkT = 2.4 + Math.random() * 1.2;
          const i = v.showBubble();
          events.push({ kind: v.kind, dist: v.pos.distanceTo(player), line: ANGRY[i] });
        }
      } else v.honkT = Math.min(v.honkT + dt, 0.6);
      v.bubbleT -= dt;
      v.bubble.visible = v.bubbleT > 0;
      if (v.bubble.visible) {
        const cdx = v.pos.x - curve.uCurveCenter.value.x, cdz = v.pos.z - curve.uCurveCenter.value.z;
        const drop = Math.min(cdx * cdx + cdz * cdz, 12100) * curve.uCurvature.value;
        v.bubble.position.set(v.pos.x, (v.kind === 'moto' ? 2.6 : v.kind === 'angkot' ? 3.0 : 2.5) - drop, v.pos.z);
      }

      // dorong pemain keluar dari badan kendaraan
      if (onStreet) {
        const dx = player.x - v.pos.x, dz = player.z - v.pos.z;
        const lz = dx * f.x + dz * f.z, lx = dx * f.z - dz * f.x;
        const hx = v.half[0] + 0.3, hz = v.half[1] + 0.3;
        if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
          const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
          if (px < pz) { const s = Math.sign(lx) || 1; player.x += f.z * s * px; player.z += -f.x * s * px; }
          else { const s = Math.sign(lz) || 1; player.x += f.x * s * pz; player.z += f.z * s * pz; }
        }
      }
    }
    return events;
  }
}
