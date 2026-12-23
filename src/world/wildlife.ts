import * as THREE from 'three';
import { GEO, trs, type WorldBuilder } from '../engine/builder';
import { curve } from '../engine/materials';
import { bodyGeo, buildRig, buildSwarm, finGeo, type Swarm } from './critters';
import { LAKE } from './garden';

/**
 * SATWA LIAR: burung di atas kota & dermaga, ikan koi di danau Taman Bunga,
 * lumba-lumba yang meloncat di sisi dermaga, dan seekor hiu besar yang berkeliling.
 * Semua gerakan dihitung dari jam, jadi semua pemain melihat hal yang sama tanpa bantuan server.
 */
const TAU = Math.PI * 2;
const SEA_Y = -1.5;
const clock = () => Date.now() / 1000;
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** angka acak tetap 0…1 dari nomor hewan */
const rnd = (i: number, k = 0) => mod(Math.sin(i * 127.1 + k * 311.7) * 43758.5453, 1);
const nearPlayer = (x: number, z: number, d: number) => Math.hypot(x - curve.uCurveCenter.value.x, z - curve.uCurveCenter.value.z) < d;
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

interface Flock { kind: number; n: number; x: number; y: number; z: number; rx: number; rz: number; speed: number; size: number }

function buildBirds(group: THREE.Group): (t: number) => void {
  // [badan, sayap, ujung sayap/ekor, paruh]
  const kinds: [string, string, string, string][] = [
    ['#fdfdf8', '#dfe5ea', '#3b4252', '#f4a261'], // camar
    ['#4a5568', '#66748a', '#2b2d42', '#e9c46a'], // merpati
    ['#e63946', '#2a9d8f', '#ffd166', '#1d1a22'], // nuri
  ];
  const flocks: Flock[] = [
    { kind: 1, n: 12, x: 0, y: 17, z: 0, rx: 50, rz: 34, speed: 7, size: 1.5 },       // Pusat Kota
    { kind: 0, n: 9, x: -30, y: 7.5, z: 82, rx: 24, rz: 17, speed: 6, size: 1.7 },     // dermaga feri
    { kind: 0, n: 9, x: 52, y: 9, z: 82, rx: 36, rz: 18, speed: 6.5, size: 1.7 },      // dermaga & mercusuar
    { kind: 1, n: 8, x: -46, y: 21, z: -74, rx: 32, rz: 17, speed: 6, size: 1.5 },     // Taman Bukit
    { kind: 2, n: 8, x: -126, y: 9, z: 4, rx: 19, rz: 36, speed: 6, size: 1.4 },       // Kebun Binatang & Taman Bunga
    { kind: 1, n: 8, x: 126, y: 12, z: 8, rx: 19, rz: 42, speed: 6.5, size: 1.5 },     // Kampung
    { kind: 0, n: 10, x: 0, y: 25, z: 0, rx: 135, rz: 78, speed: 11, size: 2 },        // berkeliling seluruh kota
  ];
  const swarms = kinds.map(([body, wing, tip, beak], k) => {
    const w = (s: number) => (b: WorldBuilder) => {
      b.add(finGeo([[0, 0.17], [0, -0.17], [s * 0.45, -0.15], [s * 0.45, 0.2]], 0.03).rotateX(Math.PI / 2), wing, trs(0, 0, 0));
      b.add(finGeo([[s * 0.45, 0.2], [s * 0.45, -0.15], [s * 0.85, -0.14]], 0.03).rotateX(Math.PI / 2), tip, trs(0, 0, 0));
    };
    const s = buildSwarm(flocks.reduce((sum, f) => sum + (f.kind === k ? f.n : 0), 0), [
      (b) => {
        b.add(bodyGeo([[-0.34, 0], [-0.2, 0.07], [0, 0.12], [0.16, 0.1], [0.28, 0]], 7), body, trs(0, 0, 0));
        b.sphere(0, 0.05, 0.27, 0.085, body, { detail: 0 });
        b.add(GEO.cone6, beak, trs(0, 0.04, 0.38, 0, 0.03, 0.12, 0.03, Math.PI / 2), { outline: false });
        b.add(finGeo([[-0.04, 0], [0.04, 0], [0.11, 0.24], [-0.11, 0.24]], 0.03).rotateX(-Math.PI / 2), tip, trs(0, 0, -0.26));
      },
      w(1), w(-1),
    ]);
    group.add(s.group);
    return s;
  });
  const m = new THREE.Matrix4(), wing = new THREE.Matrix4();
  return () => {
    const now = clock(), next = kinds.map(() => 0);
    flocks.forEach((f, fi) => {
      const R = (f.rx + f.rz) / 2, dir = fi % 2 ? -1 : 1;
      for (let i = 0; i < f.n; i++) {
        // formasi V longgar: makin belakang makin ke samping
        const rank = Math.ceil(i / 2), side = i % 2 ? 1 : -1, id = fi * 20 + i;
        const u = dir * mod((now * f.speed - rank * 2.1 * f.size) / R, TAU) + fi;
        const off = side * rank * 1.3 * f.size + Math.sin(now * 0.4 + id) * 0.8;
        const x = f.x + Math.cos(u) * (f.rx + off), z = f.z + Math.sin(u) * (f.rz + off);
        const y = f.y + Math.sin(now * 0.35 + fi * 2) * 1.6 + Math.sin(now * 0.9 + id * 1.7) * 0.4;
        const yaw = Math.atan2(-Math.sin(u) * f.rx * dir, Math.cos(u) * f.rz * dir);
        m.copy(trs(x, y, z, yaw, f.size, f.size, f.size, 0, dir * 0.28));
        const s = swarms[f.kind], k = next[f.kind]++;
        s.set(0, k, m);
        // mengepak beberapa kali, lalu melayang
        const beat = smooth(Math.sin(now * 0.7 + id * 1.3) * 1.6 + 0.9);
        const flap = 0.12 + Math.sin(now * (8 + rnd(id) * 2) + id) * 0.75 * beat;
        s.set(1, k, wing.copy(m).multiply(trs(0.08, 0.05, 0.02, 0, 1, 1, 1, 0, flap)));
        s.set(2, k, wing.copy(m).multiply(trs(-0.08, 0.05, 0.02, 0, 1, 1, 1, 0, -flap)));
      }
    });
    for (const s of swarms) s.commit();
  };
}

function buildFish(group: THREE.Group): () => void {
  const schools: [string, string, number][] = [['#f3722c', '#fdf6e3', 11], ['#fdf6e3', '#e63946', 9], ['#ffd166', '#f3722c', 8]];
  const swarms = schools.map(([col, spot, n]) => {
    const s = buildSwarm(n, [
      (b) => {
        b.add(bodyGeo([[-0.4, 0.03], [-0.15, 0.13], [0.12, 0.17], [0.34, 0.1], [0.42, 0]], 7), col, trs(0, 0, 0, 0, 0.85, 1, 1));
        b.add(GEO.ico1, spot, trs(0, 0.1, 0.08, 0, 0.11, 0.09, 0.15), { outline: false });
        for (const e of [-1, 1]) {
          b.sphere(e * 0.09, 0.07, 0.31, 0.03, '#1d1a22', { detail: 0, outline: false });
          b.add(finGeo([[0, 0.06], [0, -0.06], [e * 0.2, -0.12]], 0.02).rotateX(Math.PI / 2), spot, trs(e * 0.1, -0.02, 0.12), { outline: false });
        }
      },
      (b) => b.add(finGeo([[0, 0], [-0.17, -0.32], [0, -0.22], [0.17, -0.32]], 0.03).rotateX(Math.PI / 2), spot, trs(0, 0, 0)),
    ]);
    group.add(s.group);
    return s;
  });
  const m = new THREE.Matrix4(), tail = new THREE.Matrix4();
  return () => {
    const seen = nearPlayer(LAKE.x, LAKE.z, 75);
    for (const s of swarms) s.group.visible = seen;
    if (!seen) return;
    const now = clock();
    schools.forEach(([, , n], k) => {
      for (let i = 0; i < n; i++) {
        const id = k * 30 + i, dir = (k + (i >> 2)) % 2 ? 1 : -1;
        const r = 0.5 + rnd(id) * 0.32, speed = 0.05 + rnd(id, 1) * 0.05;
        const pos = (time: number): [number, number] => {
          const u = dir * time * speed + id * 1.9, q = r + Math.sin(time * 0.23 + id) * 0.05;
          return [LAKE.x + Math.cos(u) * LAKE.rx * q, LAKE.z + Math.sin(u) * LAKE.rz * q];
        };
        const [x, z] = pos(now), [x2, z2] = pos(now + 0.2);
        // sesekali meloncat kecil ke permukaan
        const cycle = 17 + rnd(id, 2) * 16, j = mod(now + id * 3.1, cycle) / 0.9, jump = j < 1 ? Math.sin(j * Math.PI) : 0;
        const pitch = j < 1 ? -Math.cos(j * Math.PI) * 0.9 : 0;
        const wag = Math.sin(now * (5 + rnd(id, 3) * 3) + id), size = 1.15 + rnd(id, 4) * 0.5;
        m.copy(trs(x, -0.86 + jump * 1.1, z, Math.atan2(x2 - x, z2 - z) + wag * 0.1, size, size, size, pitch));
        swarms[k].set(0, i, m);
        swarms[k].set(1, i, tail.copy(m).multiply(trs(0, 0, -0.36, wag * -0.5)));
      }
      swarms[k].commit();
    });
  };
}

/** cincin buih yang melebar lalu hilang */
const foamPart = (b: WorldBuilder) => {
  b.add(new THREE.TorusGeometry(1, 0.16, 5, 14).rotateX(Math.PI / 2).scale(1, 0.4, 1), '#f4fdff', trs(0, 0, 0), { outline: false });
};
const dropPart = (b: WorldBuilder) => {
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; b.sphere(Math.cos(a) * 0.75, (k % 3) * 0.18, Math.sin(a) * 0.75, 0.11 + (k % 2) * 0.05, '#f4fdff', { detail: 0, outline: false }); }
};
const splash = (foam: Swarm, i: number, x: number, z: number, age: number, size: number) => {
  if (age < 0 || age > 1.3) { foam.set(0, i, HIDDEN); foam.set(1, i, HIDDEN); return; }
  const g = (0.4 + age * 1.3) * size, thin = Math.max(0.01, 1 - age / 1.3);
  foam.set(0, i, trs(x, SEA_Y + 0.13, z, 0, g, thin, g));
  const up = age / 0.8;
  if (up < 1) { const s = size * (0.6 + up * 0.7); foam.set(1, i, trs(x, SEA_Y + Math.sin(up * Math.PI) * 1.2 * size, z, i, s, s * (1.2 - up * 0.5), s)); } else foam.set(1, i, HIDDEN);
};

/** kawanan: jalur elips di air terbuka di sebelah dermaga */
const PODS = [
  { n: 6, x: -9.5, z: 82, rx: 12, rz: 8.5, dir: 1 },    // antara dermaga feri & dermaga nelayan
  { n: 5, x: 52, z: 79.5, rx: 16.5, rz: 8, dir: -1 },        // antara dermaga nelayan & mercusuar
];
const LEAP = 3.6; // detik per loncatan
const AIR = 0.42; // bagian waktu di udara

function buildDolphins(group: THREE.Group): () => void {
  const total = PODS.reduce((s, p) => s + p.n, 0);
  const back = '#5b7c99', belly = '#e8f1f5';
  const pod = buildSwarm(total, [
    (b) => {
      const prof: [number, number][] = [[-0.95, 0.09], [-0.5, 0.24], [0, 0.36], [0.45, 0.35], [0.8, 0.22], [0.95, 0.1], [1.25, 0.05], [1.28, 0]];
      b.add(bodyGeo(prof), back, trs(0, 0, 0));
      b.add(bodyGeo(prof), belly, trs(0, -0.07, 0.02, 0, 0.86, 0.9, 0.97), { outline: false });
      b.add(finGeo([[0.22, 0], [-0.24, 0], [-0.34, 0.4], [-0.1, 0.26]], 0.07).rotateY(-Math.PI / 2), back, trs(0, 0.3, 0));
      for (const s of [-1, 1]) {
        b.add(finGeo([[0, 0.15], [0, -0.13], [s * 0.5, -0.32]], 0.05).rotateX(Math.PI / 2), back, trs(s * 0.26, -0.16, 0.36, 0, 1, 1, 1, 0, s * -0.4));
        b.sphere(s * 0.23, 0.06, 0.74, 0.045, '#1d1a22', { detail: 0, outline: false });
      }
    },
    (b) => { // ekor
      b.add(bodyGeo([[-0.42, 0.03], [0, 0.1]], 8), back, trs(0, 0, 0));
      b.add(finGeo([[0, 0.12], [-0.5, -0.24], [0, -0.1], [0.5, -0.24]], 0.06).rotateX(Math.PI / 2), back, trs(0, 0, -0.4));
    },
  ]);
  const foam = buildSwarm(total * 2, [foamPart, dropPart]);
  group.add(pod.group, foam.group);
  const m = new THREE.Matrix4(), tail = new THREE.Matrix4();
  return () => {
    const seen = nearPlayer(10, 82, 190);
    pod.group.visible = foam.group.visible = seen;
    if (!seen) return;
    const now = clock();
    let k = 0;
    PODS.forEach((p, pi) => {
      const speed = (p.dir * 4.2) / ((p.rx + p.rz) / 2);
      for (let i = 0; i < p.n; i++, k++) {
        const lane = 1 - (i % 3) * 0.13;
        const place = (time: number): [number, number] => {
          const u = mod(time * speed, TAU) - p.dir * i * 0.24;
          return [p.x + Math.cos(u) * p.rx * lane, p.z + Math.sin(u) * p.rz * lane];
        };
        const phase = now - i * 0.42 - pi * 1.7, n = Math.floor(phase / LEAP), f = mod(phase, LEAP) / LEAP;
        const high = 2.1 + rnd(k, mod(n, 97)) * 1.5, air = f < AIR;
        const q = air ? f / AIR : (f - AIR) / (1 - AIR);
        const y = air ? SEA_Y - 0.45 + Math.sin(q * Math.PI) * high : SEA_Y - 0.45 - Math.sin(q * Math.PI) * 1.1;
        const slope = air ? (Math.cos(q * Math.PI) * Math.PI * high) / (AIR * LEAP) : (-Math.cos(q * Math.PI) * Math.PI * 1.1) / ((1 - AIR) * LEAP);
        const [x, z] = place(now), [x2, z2] = place(now + 0.1);
        // kadang berputar seperti gasing di udara
        const spin = air && rnd(k, mod(n, 89) + 100) > 0.68 ? smooth(q) * TAU : 0;
        m.copy(trs(x, y, z, Math.atan2(x2 - x, z2 - z), 1.5, 1.5, 1.5, -Math.atan2(slope, 4.2), spin));
        pod.set(0, k, m);
        pod.set(1, k, tail.copy(m).multiply(trs(0, 0, -0.93, 0, 1, 1, 1, Math.sin(now * 9 + k) * (air ? 0.25 : 0.5))));
        // buih saat keluar dan saat masuk air
        const out = f * LEAP, into = (f - AIR) * LEAP;
        const [ox, oz] = place(now - out), [ix, iz] = place(now - into);
        splash(foam, k * 2, ox, oz, out, 0.65);
        splash(foam, k * 2 + 1, ix, iz, into, 0.95);
      }
    });
    pod.commit();
    foam.commit();
  };
}

/** Hiu berpatroli di luar ujung dermaga dan mercusuar; pemain tidak bisa sampai ke sana. */
const SHARK = { x: 14, z: 107, rx: 66, rz: 9, speed: 3.8, every: 26, breach: 2.8, size: 1.3 };

function buildShark(group: THREE.Group): () => void {
  const back = '#55616e', belly = '#eef1f1', dark = '#1d1a22';
  const vfin = (pts: [number, number][], thick: number) => finGeo(pts, thick).rotateY(-Math.PI / 2); // titik = [ke depan, ke atas]
  const { group: g, bones } = buildRig([
    { name: 'body', pivot: [0, 0, 0], build: (w) => {
      const prof: [number, number][] = [[-1.2, 0.78], [0, 1.05], [1.4, 1.02], [2.6, 0.72], [3.5, 0.32], [3.8, 0]];
      w.add(bodyGeo(prof, 12), back, trs(0, 0, 0));
      w.add(bodyGeo(prof, 12), belly, trs(0, -0.14, 0, 0, 0.93, 0.92, 0.98), { outline: false });
      w.add(vfin([[0.7, 0], [-0.75, 0], [-1.05, 1.6], [-0.7, 1.65]], 0.16), back, trs(0, 0.88, 0));
      for (const s of [-1, 1]) {
        w.add(finGeo([[0, 0.5], [0, -0.45], [s * 1.9, -1.1], [s * 1.7, -0.6]], 0.12).rotateX(Math.PI / 2), back, trs(s * 0.8, -0.35, 1.1, 0, 1, 1, 1, 0, s * -0.3));
        w.sphere(s * 0.56, 0.22, 2.75, 0.1, dark, { detail: 0, outline: false });
        for (let k = 0; k < 4; k++) w.box(s * (0.99 - k * 0.015), -0.25, 1.35 + k * 0.2, 0.06, 0.6, 0.05, dark, { outline: false });
      }
    } },
    { name: 'jaw', parent: 'body', pivot: [0, -0.35, 2.1], build: (w) => {
      w.add(GEO.ico1, belly, trs(0, -0.42, 2.6, 0, 0.5, 0.2, 0.62));
      w.add(GEO.ico1, '#c1121f', trs(0, -0.32, 2.62, 0, 0.42, 0.14, 0.52), { outline: false });
      for (let k = 0; k < 9; k++) { const a = -1.2 + (k / 8) * 2.4; w.add(GEO.cone4, '#ffffff', trs(Math.sin(a) * 0.42, -0.2, 2.62 + Math.cos(a) * 0.5, a, 0.07, 0.2, 0.04), { outline: false }); }
    } },
    { name: 'tail', parent: 'body', pivot: [0, 0, -1.2], build: (w) => {
      w.add(bodyGeo([[-3, 0.2], [-2, 0.5], [-1.15, 0.8]], 12), back, trs(0, 0, 0));
      w.add(bodyGeo([[-3, 0.16], [-2, 0.44], [-1.15, 0.72]], 12), belly, trs(0, -0.13, 0), { outline: false });
      w.add(vfin([[0.3, 0], [-0.3, 0], [-0.5, 0.45]], 0.1), back, trs(0, 0.42, -2.1));
    } },
    { name: 'fluke', parent: 'tail', pivot: [0, 0, -2.9], build: (w) => {
      w.add(vfin([[0.3, 0], [-0.75, 1.75], [-1.1, 1.8], [-0.5, 0.1], [-0.85, -1], [-0.5, -1]], 0.14), back, trs(0, 0, -3));
    } },
  ]);
  const wake = buildSwarm(10, [foamPart, dropPart]);
  g.scale.setScalar(SHARK.size);
  group.add(g, wake.group);
  const R = (SHARK.rx + SHARK.rz) / 2;
  const place = (time: number): [number, number] => { const u = mod((time * SHARK.speed) / R, TAU); return [SHARK.x + Math.cos(u) * SHARK.rx, SHARK.z + Math.sin(u) * SHARK.rz]; };
  return () => {
    const now = clock();
    const [x, z] = place(now), [x2, z2] = place(now + 0.15);
    const seen = nearPlayer(x, z, 200);
    g.visible = wake.group.visible = seen;
    if (!seen) return;
    const b = mod(now, SHARK.every), air = b < SHARK.breach, q = b / SHARK.breach;
    // biasanya punggung & sirip di permukaan; sesekali melompat besar
    const cruise = SEA_Y - 0.5 + Math.sin(now * 0.5) * 0.35;
    g.position.set(x, air ? cruise + Math.sin(q * Math.PI) * 5.2 : cruise, z);
    g.rotation.set(air ? -Math.cos(q * Math.PI) * 0.75 : 0, Math.atan2(x2 - x, z2 - z), Math.sin(now * 0.8) * 0.06, 'YXZ');
    const swing = Math.sin(now * 3.2);
    bones.body.rotation.y = swing * -0.06;
    bones.tail.rotation.y = swing * 0.24;
    bones.fluke.rotation.y = Math.sin(now * 3.2 - 0.9) * 0.45;
    bones.jaw.rotation.x = air ? Math.sin(q * Math.PI) * 0.7 : 0.05;
    // buih di belakang sirip + percikan besar saat melompat
    for (let i = 0; i < 8; i++) {
      const age = mod(now, 0.25) + i * 0.25, [wx, wz] = place(now - age);
      const s = 0.5 + age * 0.75;
      wake.set(0, i, air ? HIDDEN : trs(wx, SEA_Y + 0.12, wz, 0, s, Math.max(0.01, 1 - age / 2.1), s));
      wake.set(1, i, HIDDEN);
    }
    const into = b - SHARK.breach * 0.95, [ox, oz] = place(now - b), [ix, iz] = place(now - into);
    splash(wake, 8, ox, oz, b, 2.4);
    splash(wake, 9, ix, iz, into, 3);
    wake.commit();
  };
}

export function buildWildlife(group: THREE.Group): { update: (t: number) => void } {
  const parts = [buildBirds(group), buildFish(group), buildDolphins(group), buildShark(group)];
  return { update: (t) => { for (const f of parts) f(t); } };
}
