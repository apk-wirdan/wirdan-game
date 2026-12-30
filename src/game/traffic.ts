import * as THREE from 'three';
import { curve } from '../engine/materials';
import { ROUNDABOUT } from '../world/city';
import { CROSSINGS, onCrossing } from '../world/crossings';
import { FLY, flyPath, HALL_ROAD_Z } from '../world/flyover';
import { WalkLamps } from '../world/crossingArt';
import { armOf, CrossingSignal, inJunction, JUNCTIONS, Signal, SignalLamps, type Walk } from '../world/junctions';
import { VIADUCT_LOOPS } from '../world/viaduct';

/**
 * Lalu lintas: mobil, angkot, taksi, dan motor berjalan di LAJUR KIRI (seperti di
 * Indonesia) dan memutari bundaran searah jarum jam. Kendaraan berhenti bila
 * Wira (atau kendaraan lain) menghalangi, lalu membunyikan klakson dengan marah.
 * Persimpangan diatur lampu lalu lintas (world/junctions.ts); di bundaran, yang sudah berputar didahulukan.
 * Dua putaran jarak jauh memakai jalan layang (world/flyover.ts), Hall Road, dan Park Road;
 * lima putaran lain memakai jalan layang penyambung Kampung Warga dan Kebun Binatang–Taman Bunga (world/viaduct.ts).
 */

/** [x, z, tinggi] — tinggi hanya diisi di jalan layang */
type V2 = [number, number, number?];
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
    return [v[0] + mx * k, v[1] + mz * k, v[2]];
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
      out.push([u * u * p0[0] + 2 * u * t * v[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * v[1] + t * t * p2[1], v[2]]);
    }
  }
  return out;
}

/** pecah ruas panjang per ≤1,5 m supaya kendaraan mengikuti tanjakan dengan halus */
function subdivide(p: V2[]): V2[] {
  const out: V2[] = [];
  p.forEach((a, i) => {
    const c = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 1.5));
    for (let k = 0; k < n; k++) {
      const t = k / n, x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t, y = (a[2] ?? 0) + ((c[2] ?? 0) - (a[2] ?? 0)) * t;
      out.push([x, z, y]);
    }
  });
  return out;
}

/** ruas jalur di dalam persimpangan `j` (−1 = bundaran), dari garis henti `a` sampai keluar di `b` (b bisa > total) */
interface Crossing { j: number; arm: number; a: number; b: number; ang: number; out: number }
const RING = ROUNDABOUT.outer + 2.8;

class Path {
  crossings: Crossing[] = [];
  /** zebra cross di jalur ini: nomor & jarak tepi awalnya */
  zebras: { i: number; a: number; b: number }[] = [];
  pts: THREE.Vector3[] = [];
  cum: number[] = [];
  total = 0;
  constructor(center: V2[], long = false) {
    let lane = fillet(offsetLeft(center, LANE), 5);
    if (long) lane = subdivide(lane);
    for (let i = 0; i < lane.length; i++) {
      const v = new THREE.Vector3(lane[i][0], 0.03 + (lane[i][2] ?? 0), lane[i][1]);
      if (i) this.total += v.distanceTo(this.pts[i - 1]);
      this.cum.push(this.total);
      this.pts.push(v);
    }
    this.total += this.pts[0].distanceTo(this.pts[this.pts.length - 1]);
    this.findZebras();
    const p = new THREE.Vector3(), d = new THREE.Vector3(), step = 0.25, n = Math.floor(this.total / step);
    for (let j = -1; j < JUNCTIONS.length; j++) {
      const J = JUNCTIONS[j];
      const inside = (i: number) => { this.at(i * step, p, d); return J ? inJunction(J, p.x, p.z) && Math.abs(p.y - J.y) < 2 : Math.hypot(p.x, p.z) < RING && p.y < 2; };
      for (let i = 0; i < n; i++) {
        if (inside(i) || !inside(i + 1)) continue;
        let e = i + 1;
        while (inside(e) && e < i + n) e++;
        this.at(e * step, p, d);
        const out = Math.atan2(p.z, p.x);
        this.at(i * step, p, d);
        this.crossings.push({ j, arm: armOf(d.x, d.z), a: i * step, b: e * step, ang: Math.atan2(p.z, p.x), out });
      }
    }
  }
  private findZebras(): void {
    const p = new THREE.Vector3(), d = new THREE.Vector3(), step = 0.25, n = Math.floor(this.total / step);
    CROSSINGS.forEach((c, i) => {
      const inside = (k: number) => { this.at(k * step, p, d); return p.y < 1 && onCrossing(c, p.x, p.z, 0, 0); };
      for (let k = 0; k < n; k++) if (!inside(k) && inside(k + 1)) { let e = k + 1; while (inside(e) && e < k + n) e++; this.zebras.push({ i, a: k * step, b: e * step }); }
    });
  }
  /** mengisi posisi & arah mendatar; mengembalikan kemiringan (radian, positif = menanjak) */
  at(s: number, pos: THREE.Vector3, dir: THREE.Vector3): number {
    s = ((s % this.total) + this.total) % this.total;
    let lo = 0, hi = this.cum.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.cum[m] <= s) lo = m; else hi = m - 1; }
    const a = this.pts[lo], b = this.pts[(lo + 1) % this.pts.length];
    const segEnd = lo + 1 < this.cum.length ? this.cum[lo + 1] : this.total;
    const t = (s - this.cum[lo]) / Math.max(1e-6, segEnd - this.cum[lo]);
    pos.lerpVectors(a, b, t);
    dir.subVectors(b, a);
    const flat = Math.hypot(dir.x, dir.z), slope = Math.atan2(dir.y, flat);
    dir.setY(0).normalize();
    return slope;
  }
}

// ---------- model kendaraan (low-poly, palet kota) ----------
import type { DriverInfo } from './driving';
import { animateVehicle, makeVehicle, type Kind } from '../world/vehicles';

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
  slope = 0;
  honkT = 0.6;
  /** arah hadap bingkai lalu, untuk menghitung sudut roda depan */
  yaw = NaN;
  steer = 0;
  /** lama menunggu penyeberang di zebra cross */
  yieldT = 0;
  bubbleT = 0;
  blockedByPlayer = false;
  readonly half: [number, number];
  readonly maxSpeed: number;
  constructor(public id: number, public kind: Kind, public path: Path, public s: number, public group: THREE.Group, public bubble: THREE.Sprite, private bubbleMats: THREE.SpriteMaterial[]) {
    this.half = kind === 'moto' ? [0.35, 0.85] : [0.9, kind === 'angkot' ? 2.15 : 2.0];
    this.maxSpeed = kind === 'moto' ? 8.5 : kind === 'angkot' ? 6.5 : 7.5;
    this.slope = path.at(s, this.pos, this.dir);
    group.rotation.order = 'YXZ';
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
  /** jarak (m) kendaraan digambar lengkap dengan bagian bergerak; lebih jauh memakai model ringkas */
  detail = 42;
  /** dibaca oleh alat uji */
  vehicles: Vehicle[] = [];
  private tmpP = new THREE.Vector3();
  private tmpD = new THREE.Vector3();
  private q = new THREE.Vector3();
  private qd = new THREE.Vector3();
  readonly signals = JUNCTIONS.map((j) => new Signal(j));
  /** lampu zebra yang bukan di persimpangan (null = ikut lampu persimpangannya) */
  readonly mids = CROSSINGS.map((c) => (c.j === undefined ? new CrossingSignal() : null));
  private lamps = new SignalLamps(this.signals, this.mids);
  private walkLamps = new WalkLamps((i) => this.walk(i));

  constructor() {
    this.group.add(this.lamps.mesh, this.walkLamps.mesh);
    const R = ROUNDABOUT.lane;
    const P = Math.PI;
    // masuk & keluar bundaran menyerong: tanpa ini jalurnya patah dan kendaraan menyerempet lajur sebelah
    const e = 0.32, M = 17.5, quarter = (k: number): V2[] => {
      const gate = (q: number): V2 => [Math.round(Math.cos(q * P / 2)) * M, Math.round(Math.sin(q * P / 2)) * M];
      return [gate(k), ...arc(k * P / 2 + e, (k + 1) * P / 2 - e, R), gate(k + 1)];
    };
    const loops: V2[][] = [
      // L1: Main St barat → bundaran (barat→utara) → Harbor Rd utara → Canal Rd → West St
      [[-56, 0], ...quarter(2), [0, -36], [-56, -36]],
      // L2: Harbor Rd utara ke selatan → bundaran (utara→timur) → Main St timur → East St → Canal Rd
      [[0, -36], ...quarter(3), [48, 0], [48, -36]],
      // L3: Sea Rd timur → East St → Main St ke barat → bundaran (timur→selatan) → Harbor Rd selatan
      [[0, 38], [48, 38], [48, 0], ...quarter(0)],
      // L4: Harbor Rd selatan ke utara → bundaran (selatan→barat) → Main St barat → West St → Sea Rd
      [...quarter(1), [-56, 0], [-56, 38], [0, 38]],
    ];
    // L5 & L6: Canal Rd barat → putaran → jalan layang → Hall Road → Park Road → Canal Rd, dan arah sebaliknya
    const zc = (FLY.z - 36) / 2, ur = (-36 - FLY.z) / 2;
    const uTurn: V2[] = Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * P; return [FLY.x0 - Math.sin(a) * ur, zc + Math.cos(a) * ur]; });
    const tour: V2[] = [[0, -36], ...uTurn, ...flyPath(), [FLY.xTurn + FLY.r, HALL_ROAD_Z], [0, HALL_ROAD_Z]];
    const short = loops.length;
    loops.push(tour, [...tour].reverse(), ...VIADUCT_LOOPS);
    const plan: Kind[][] = [['car', 'moto', 'angkot'], ['taxi', 'moto', 'car'], ['car', 'moto'], ['angkot', 'moto', 'car'],
      ['car', 'moto', 'angkot', 'moto', 'taxi'], ['moto', 'car', 'taxi', 'moto', 'car'],
      ['car', 'moto', 'taxi'], ['angkot', 'moto', 'car'], ['moto', 'car', 'angkot', 'moto'], ['car', 'moto', 'angkot'], ['taxi', 'moto']];
    const colors = ['#e63946', '#457b9d', '#f6f3ea', '#2a9d8f', '#6d597a', '#3d405b', '#f4a261'];
    const mats = ANGRY.map(([a, b]) => new THREE.SpriteMaterial({ map: bubbleTexture([a, b], '#fffdf5'), depthWrite: false }));
    let id = 0;
    loops.forEach((loop, li) => {
      const path = new Path(loop, li >= short);
      const kinds = plan[li];
      kinds.forEach((kind, k) => {
        const color = kind === 'taxi' ? '#ffd166' : kind === 'angkot' ? (li % 2 ? '#2a9d8f' : '#4361ee') : colors[(id * 3 + li) % colors.length];
        const g = makeVehicle(kind, color, id);
        const bubble = new THREE.Sprite(mats[0]);
        bubble.scale.set(2.8, 1.1, 1);
        bubble.visible = false;
        bubble.renderOrder = 25;
        this.group.add(g, bubble);
        this.vehicles.push(new Vehicle(id++, kind, path, (path.total * k) / kinds.length + li * 7, g, bubble, mats));
      });
    });
  }

  /** lampu orang di zebra ke-`i`: hijau hanya selama lampu kendaraannya merah */
  walk(i: number): Walk { const c = CROSSINGS[i]; return this.mids[i]?.walk ?? this.signals[c.j!].walk(c.arm!); }

  /** persimpangan berikutnya di jalur: `d` = jarak bemper depan ke garis henti (negatif = sudah di dalam) */
  private *near(v: Vehicle): Generator<[Crossing, number]> {
    const L = v.path.total, s = ((v.s % L) + L) % L;
    for (const c of v.path.crossings) {
      let d = c.a - s - v.half[1];
      const len = c.b - c.a + v.half[1] * 2;
      if (d < -len) d += L; else if (d > L - len) d -= L;
      yield [c, d];
    }
  }

  /** kecepatan aman terhadap kendaraan lain yang berada di jalur beberapa meter ke depan */
  private ahead(v: Vehicle): number {
    let best = Infinity;
    const near = this.vehicles.filter((o) => o !== v && Math.abs(o.pos.y - v.pos.y) < 2.5 && o.pos.distanceToSquared(v.pos) < 196);
    if (!near.length) return best;
    for (let d = 0.4; d < 7.5; d += 0.6) {
      v.path.at(v.s + v.half[1] + d, this.q, this.qd);
      for (const o of near) {
        const dx = this.q.x - o.pos.x, dz = this.q.z - o.pos.z, along = this.qd.x * o.dir.x + this.qd.z * o.dir.z;
        const lz = Math.abs(dx * o.dir.x + dz * o.dir.z), lx = Math.abs(dx * o.dir.z - dz * o.dir.x), cross = Math.sqrt(Math.max(0, 1 - along * along));
        if (lx > o.half[0] + v.half[0] * Math.abs(along) + 0.2 || lz > o.half[1] + v.half[0] * cross + 0.2) continue;
        const flow = Math.max(0, along) * o.speed;
        best = Math.min(best, d < 1.4 ? Math.max(0, flow - 1.5) : flow + (d - 1.2) * 1.5);
      }
      if (best < Infinity) break;
    }
    return best;
  }

  /** jarak ke garis tempat kendaraan ini harus berhenti (Infinity = boleh jalan) */
  private stopLine(v: Vehicle): number {
    for (const [c, d] of this.near(v)) {
      if (d < 0 || d > 25) continue;
      if (c.j < 0) { if (d < 9 && this.ringBusy(v, c)) return d; continue; }
      const light = this.signals[c.j].light(c.arm);
      if (light === 'r' || (light === 'y' && d > (v.speed * v.speed) / 12)) return d;
      // jangan masuk bila tempat keluarnya masih penuh
      v.path.at(c.b + v.half[1] + 0.8, this.q, this.qd);
      if (d < 8 && this.vehicles.some((o) => o !== v && o.speed < 2 && Math.abs(o.pos.y - this.q.y) < 2.5 && o.dir.dot(this.qd) > 0.6 && o.pos.distanceTo(this.q) < v.half[1] + o.half[1] + 0.8)) return d;
    }
    return Infinity;
  }

  /** ada kendaraan di bundaran yang akan lewat di depan pintu masuk ini? (berputar searah sudut membesar) */
  private ringBusy(v: Vehicle, c: Crossing): boolean {
    const T = Math.PI * 2, turn = (a: number) => ((a % T) + T) % T;
    for (const o of this.vehicles) {
      if (o === v || o.pos.y > 2 || Math.hypot(o.pos.x, o.pos.z) > RING) continue;
      const a = Math.atan2(o.pos.z, o.pos.x), gap = turn(c.ang + 0.5 - a);
      if (gap > 2.1) continue;
      const own = [...this.near(o)].find(([k, d]) => k.j < 0 && d < 0);
      if (own && turn(own[0].out - a) < gap - 0.3) continue; // keluar sebelum sampai di sini
      return true;
    }
    return false;
  }

  /** jarak ke zebra berikutnya yang sedang diseberangi pemain, atau (tanpa `walked`) yang lampu kendaraannya merah */
  private zebra(v: Vehicle, walked?: Set<number>): number {
    const L = v.path.total, s = ((v.s % L) + L) % L;
    for (const z of v.path.zebras) {
      const light = walked ? 'g' : this.mids[z.i]?.light ?? 'g';
      if (walked ? !walked.has(z.i) : light === 'g') continue;
      let d = z.a - s - v.half[1] - (walked ? 0.5 : 1.2);
      if (d < -L / 2) d += L; else if (d > L / 2) d -= L;
      if (light === 'y' && d < (v.speed * v.speed) / 12) continue; // sudah terlalu dekat: teruskan
      if (d > -0.4 && d < 25) return Math.max(0, d);
    }
    return Infinity;
  }

  private updateSignals(dt: number, player: THREE.Vector3, feetY: number, drv: DriverInfo | null): void {
    const want = JUNCTIONS.map(() => [false, false, false, false]), busy = JUNCTIONS.map(() => false);
    for (const v of this.vehicles) for (const [c, d] of this.near(v)) {
      if (c.j < 0) continue;
      if (d < 0) busy[c.j] = true; else if (d < 22) want[c.j][c.arm] = true;
    }
    // kendaraan pemain juga dihitung, supaya lampunya ikut menjadi hijau
    if (drv) JUNCTIONS.forEach((j, i) => {
      const dx = player.x - j.x, dz = player.z - j.z;
      if (Math.abs(feetY - j.y) > 2 || Math.max(Math.abs(dx), Math.abs(dz)) > 26) return;
      const arm = armOf(-dx, -dz);
      if (inJunction(j, player.x, player.z)) { if (Math.abs(drv.speed) > 0.5) busy[i] = true; }
      else if (Math.min(Math.abs(dx), Math.abs(dz)) < 4) want[i][arm] = true;
    });
    this.signals.forEach((s, i) => s.update(dt, want[i], busy[i]));
    // pemain yang berjalan kaki dan berdiri di ujung zebra meminta giliran menyeberang
    const foot = !drv && feetY > -1 && feetY < 1.2;
    this.mids.forEach((s, i) => s?.update(dt, foot && onCrossing(CROSSINGS[i], player.x, player.z, 3.2, 1), foot && onCrossing(CROSSINGS[i], player.x, player.z)));
    this.lamps.update();
    this.walkLamps.update();
  }

  /** perbarui kendaraan; dorong pemain keluar bila menabrak badan kendaraan. `drv` = pemain sedang mengemudi */
  update(dt: number, player: THREE.Vector3, feetY: number, drv: DriverInfo | null = null): HonkEvent[] {
    const events: HonkEvent[] = [];
    this.updateSignals(dt, player, feetY, drv);
    const walked = new Set<number>();
    if (!drv && feetY > -1 && feetY < 1.2) CROSSINGS.forEach((c, i) => { if (onCrossing(c, player.x, player.z)) walked.add(i); });
    for (const v of this.vehicles) {
      const f = v.dir;
      // hanya bila sama tinggi: pemain di jembatan penyeberangan, atau di bawah jalan layang, tidak menghalangi
      const above = feetY - v.pos.y, onStreet = above > -1.5 && above < 1.2;
      let target = v.maxSpeed;
      // perlambat di tikungan / bundaran
      v.path.at(v.s + 7, this.tmpP, this.tmpD);
      if (f.dot(this.tmpD) < 0.92) target = Math.min(target, 4.2);
      // pemain di depan?
      v.blockedByPlayer = false;
      if (onStreet) {
        const dx = player.x - v.pos.x, dz = player.z - v.pos.z;
        const along = dx * f.x + dz * f.z, lat = Math.abs(dx * f.z - dz * f.x);
        if (drv) {
          // ukuran kendaraan pemain dilihat dari arah kendaraan ini, dan lajunya searah jalan
          const c = Math.cos(drv.yaw) * f.z + Math.sin(drv.yaw) * f.x, s = Math.sqrt(Math.max(0, 1 - c * c));
          const gap = along - v.half[1] - Math.abs(c) * drv.half - s * drv.radius, ahead = Math.max(0, drv.speed * c);
          if (along > 0 && gap < 6 && lat < v.half[0] + Math.abs(c) * drv.radius + s * drv.half + 0.3) { target = Math.min(target, gap < 1.5 ? Math.max(0, ahead - 1) : ahead + (gap - 1.5)); v.blockedByPlayer = ahead < 1 && gap < 3; }
        } else if (along > -0.2 && along < v.half[1] + 5.5 && lat < v.half[0] + 0.8) { target = 0; v.blockedByPlayer = true; }
      }
      // kendaraan lain di jalur yang akan dilewati
      target = Math.min(target, this.ahead(v));
      // lampu merah, simpang yang masih penuh, dan giliran masuk bundaran
      const give = walked.size ? this.zebra(v, walked) : Infinity, stop = Math.min(this.stopLine(v), this.zebra(v), give);
      // mendahulukan penyeberang; klakson hanya bila pemain berlama-lama di zebra
      v.yieldT = give < 1.5 ? v.yieldT + dt : 0;
      if (v.yieldT > 9) v.blockedByPlayer = true;
      if (stop < 40) target = Math.min(target, stop < 0.35 ? 0 : Math.sqrt(9 * (stop - 0.3)));
      const acc = target > v.speed ? 3.5 : 14;
      const braking = target < v.speed - 0.15 || v.speed < 0.2;
      v.speed += Math.max(-acc * dt, Math.min(acc * dt, target - v.speed));
      v.s += v.speed * dt;
      v.slope = v.path.at(v.s, v.pos, v.dir);
      v.group.position.copy(v.pos);
      v.group.visible = v.pos.distanceToSquared(player) < 130 * 130; // yang jauh tertutup kabut: tidak perlu digambar
      const yaw = Math.atan2(v.dir.x, v.dir.z), far = v.pos.distanceToSquared(player) > this.detail * this.detail;
      v.group.rotation.y = yaw;
      v.group.rotation.x = -v.slope;
      v.group.rotation.z = v.kind === 'moto' ? -Math.min(0.25, Math.max(-0.25, (1 - f.dot(this.tmpD)) * 3)) * Math.sign(f.x * this.tmpD.z - f.z * this.tmpD.x) : 0;

      // roda, setang, suspensi, lampu rem & sein (hanya yang dekat; yang jauh memakai model ringkas)
      v.group.children[0].visible = !far; v.group.children[1].visible = far;
      if (v.group.visible && !far) {
        const turn = Number.isNaN(v.yaw) ? 0 : Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw));
        if (v.speed > 0.3) v.steer = THREE.MathUtils.damp(v.steer, Math.atan((turn / dt / v.speed) * v.half[1] * 1.3), 6, dt);
        v.path.at(v.s + 9, this.q, this.qd);
        const bend = f.z * this.qd.x - f.x * this.qd.z;
        animateVehicle(v.group, dt, { speed: v.speed, steer: v.steer, brake: braking, turn: Math.abs(bend) > 0.35 ? Math.sign(bend) : 0 });
      }
      v.yaw = yaw;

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
        const drop = (cdx * cdx + cdz * cdz) * curve.uCurvature.value;
        v.bubble.position.set(v.pos.x, v.pos.y + (v.kind === 'moto' ? 2.6 : v.kind === 'angkot' ? 3.0 : 2.5) - drop, v.pos.z);
      }

      // dorong pemain keluar dari badan kendaraan
      if (onStreet) {
        const dx = player.x - v.pos.x, dz = player.z - v.pos.z;
        const lz = dx * f.x + dz * f.z, lx = dx * f.z - dz * f.x;
        const c = drv ? Math.abs(Math.cos(drv.yaw) * f.z + Math.sin(drv.yaw) * f.x) : 0, s = Math.sqrt(Math.max(0, 1 - c * c));
        const hx = v.half[0] + (drv ? c * drv.radius + s * drv.half : 0.3), hz = v.half[1] + (drv ? c * drv.half + s * drv.radius : 0.3);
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
