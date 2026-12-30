import * as THREE from 'three';

/**
 * Joget Wira. Setiap gaya ditulis sebagai fungsi waktu (dalam ketukan), lalu direkam
 * menjadi klip animasi biasa. Kaki memakai IK: tulis saja letak telapaknya, lutut dan
 * paha dihitung sendiri sehingga sepatu tetap menapak saat pinggul bergoyang.
 */
type R3 = [number, number, number];
interface Move {
  /** geser pinggul dari posisi berdiri (meter) + putaran pinggul */
  hip?: R3; hipR?: R3;
  spine?: R3; head?: R3;
  armL?: R3; foreL?: R3; armR?: R3; foreR?: R3;
  /** letak telapak [x, tinggi, z]; bawaan: berdiri biasa */
  footL?: R3; footR?: R3;
  /** putaran seluruh badan */
  turn?: number;
}
export interface Dance { id: string; name: string; note: string; beats: number; bpm: number; move: (b: number) => Move }

const PI = Math.PI, sin = Math.sin, cos = Math.cos;
const s01 = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const wave = (b: number, per = 2, ph = 0) => sin((b / per + ph) * PI * 2);
/** 0→1→0 tiap ketukan (hentakan turun) */
const hit = (b: number) => (1 - cos(b * PI * 2)) / 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** daftar pose yang ditahan; `snap` = bagian ketukan untuk berpindah (kecil = patah-patah) */
function poses(list: Move[], every: number, snap: number): (b: number) => Move {
  return (b) => {
    const n = list.length, i = Math.floor(b / every) % n, t = s01((b % every) / (every * snap));
    const p = list[(i + n - 1) % n], q = list[i], out: Move = {};
    for (const k of ['hip', 'hipR', 'spine', 'head', 'armL', 'foreL', 'armR', 'foreR', 'footL', 'footR'] as const) {
      const base: R3 = k === 'footL' ? STAND.L : k === 'footR' ? STAND.R : [0, 0, 0];
      const x = p[k] ?? base, y = q[k] ?? base;
      out[k] = [mix(x[0], y[0], t), mix(x[1], y[1], t), mix(x[2], y[2], t)];
    }
    return out;
  };
}
const STAND = { L: [0.12, 0, 0] as R3, R: [-0.12, 0, 0] as R3 };

export const DANCES: Dance[] = [
  { id: 'Goyang', name: 'Goyang Santai', note: 'melangkah kiri kanan', beats: 4, bpm: 104, move: (b) => {
    const w = wave(b, 4), h = hit(b), l = Math.max(0, wave(b, 4, 0.25)), r = Math.max(0, -wave(b, 4, 0.25));
    return { hip: [w * 0.11, -0.05 - h * 0.035, 0], hipR: [0, w * 0.18, -w * 0.09], spine: [0.06 + h * 0.05, -w * 0.2, w * 0.12], head: [h * 0.12, w * 0.2, w * 0.08],
      armL: [-0.55 - w * 0.55, 0, 0.35], foreL: [-1.35 - h * 0.2, 0, 0], armR: [-0.55 + w * 0.55, 0, -0.35], foreR: [-1.35 - h * 0.2, 0, 0],
      footL: [0.17, l * 0.09, 0.02], footR: [-0.17, r * 0.09, 0.02] };
  } },
  { id: 'HipHop', name: 'Hip-Hop', note: 'hentak dan silang tangan', beats: 8, bpm: 98, move: (b) => {
    const h = hit(b), side = b % 8 < 4 ? 1 : -1, k = s01((b % 4) / 0.4) * s01((4 - (b % 4)) / 0.4), cross = b % 2 < 1 ? s01((b % 1) / 0.3) : 1 - s01((b % 1) / 0.3);
    return { hip: [side * 0.07 * k, -0.09 - h * 0.06, 0], hipR: [0.08, side * 0.25 * k, 0], spine: [0.16 + h * 0.12, side * 0.18 * k, -side * 0.1 * k], head: [-0.05 + h * 0.18, side * 0.15 * k, side * 0.08],
      armL: [-1.15 + h * 0.2, mix(0.25, -0.75, cross), 0.3], foreL: [-1.15 - h * 0.35, 0, 0], armR: [-1.15 + h * 0.2, mix(-0.25, 0.75, cross), -0.3], foreR: [-1.15 - h * 0.35, 0, 0],
      footL: [0.22, side > 0 ? Math.max(0, sin((b % 2) * PI)) * 0.07 * k : 0, 0.05], footR: [-0.22, side < 0 ? Math.max(0, sin((b % 2) * PI)) * 0.07 * k : 0, 0.05] };
  } },
  { id: 'Robot', name: 'Robot', note: 'gerak patah-patah', beats: 8, bpm: 112, move: poses([
    { armL: [0, 0, 1.45], foreL: [-1.57, 0, 0], armR: [0, 0, -1.45], foreR: [0, 0, 0], head: [0, 0.5, 0], hip: [0, -0.02, 0] },
    { armL: [0, 0, 1.45], foreL: [0, 0, 0], armR: [0, 0, -1.45], foreR: [-1.57, 0, 0], head: [0, -0.5, 0], hip: [0, -0.05, 0] },
    { armL: [0, 0, 0.9], foreL: [-1.2, 0, 0], armR: [0, 0, -0.9], foreR: [-1.2, 0, 0], head: [0, 0, -0.3], spine: [0, 0, 0.15], footR: [-0.14, 0.12, 0.1] },
    { armL: [-1.57, 0, 0.05], foreL: [-0.05, 0, 0], armR: [-0.1, 0, -0.1], foreR: [-1.57, 0, 0], spine: [0, -0.4, 0], head: [0, 0.4, 0], hip: [0, -0.02, 0] },
    { armL: [-0.1, 0, 0.1], foreL: [-1.57, 0, 0], armR: [-1.57, 0, -0.05], foreR: [-0.05, 0, 0], spine: [0, 0.4, 0], head: [0, -0.4, 0], hip: [0, -0.02, 0] },
    { armL: [-1.57, 0.5, 0], foreL: [-1.57, 0, 0], armR: [-1.57, -0.5, 0], foreR: [-1.57, 0, 0], spine: [0.45, 0, 0], head: [-0.2, 0, 0], hip: [0, -0.08, -0.05] },
    { armL: [0, 0, 0.9], foreL: [-1.2, 0, 0], armR: [0, 0, -0.9], foreR: [-1.2, 0, 0], head: [0, 0, 0.3], spine: [0, 0, -0.15], footL: [0.14, 0.12, 0.1] },
    { armL: [0, 0, 2.5], foreL: [-0.4, 0, 0], armR: [0, 0, -2.5], foreR: [-0.4, 0, 0], head: [-0.2, 0, 0], hip: [0, -0.01, 0] },
  ], 1, 0.22) },
  { id: 'Shuffle', name: 'Shuffle', note: 'lari di tempat', beats: 2, bpm: 126, move: (b) => {
    const foot = (p: number): R3 => { p = ((p % 2) + 2) % 2; return p < 1 ? [0, 0, mix(0.24, -0.26, s01(p))] : [0, sin((p - 1) * PI) * 0.26, mix(-0.26, 0.24, s01(p - 1))]; };
    const l = foot(b), r = foot(b + 1), w = wave(b, 2), h = hit(b);
    return { hip: [0, -0.07 + h * 0.03, 0], hipR: [0, w * 0.12, 0], spine: [0.17, -w * 0.22, 0], head: [-0.08, w * 0.1, 0],
      armL: [-0.35 - w * 0.85, 0, 0.18], foreL: [-1.5, 0, 0], armR: [-0.35 + w * 0.85, 0, -0.18], foreR: [-1.5, 0, 0], footL: [0.11, l[1], l[2]], footR: [-0.11, r[1], r[2]] };
  } },
  { id: 'Floss', name: 'Floss', note: 'ayun lengan lurus', beats: 4, bpm: 116, move: (b) => {
    // lengan mengayun bersama ke satu sisi, pinggul ke sisi sebaliknya; bergantian depan / belakang badan
    const w = cos(b * PI), front = b % 4 < 2 ? 1 : -1, f = front * s01(Math.min(b % 2, 2 - (b % 2)) / 0.35);
    return { hip: [-w * 0.12, -0.035, 0], hipR: [0, 0, w * 0.13], spine: [0.05, 0, -w * 0.16], head: [0, 0, w * 0.05],
      armL: [-0.32 * f, 0, 0.12 + w * 0.62], foreL: [-0.08, 0, 0], armR: [0.32 * f, 0, -0.12 + w * 0.62], foreR: [-0.08, 0, 0], footL: [0.19, 0, 0], footR: [-0.19, 0, 0] };
  } },
  { id: 'Disko', name: 'Disko', note: 'tunjuk langit lalu berputar', beats: 8, bpm: 116, move: (b) => {
    const h = hit(b), up = b < 6 ? (b % 2 < 1 ? s01((b % 1) / 0.45) : 1 - s01((b % 1) / 0.45)) : 0, spin = s01((b - 6) / 1.8), t = b >= 6 ? sin(spin * PI) : 0;
    return { hip: [mix(0.08, -0.06, up), -0.04 - h * 0.035 + t * 0.02, 0], hipR: [0, 0, mix(-0.12, 0.1, up)], spine: [0.03, mix(-0.35, 0.3, up), mix(0.1, -0.12, up)], head: [mix(0.15, -0.3, up), mix(-0.3, 0.35, up), 0], turn: spin * PI * 2,
      armR: [mix(-0.75, -0.25, up), 0, mix(0.35, -2.55, up) * (1 - t) - 0.6 * t], foreR: [mix(-0.35, -0.05, up) - t, 0, 0], armL: [0.25, 0, 0.75 - 0.2 * t], foreL: [-1.75, 0, 0], footL: [0.2 - t * 0.08, t * 0.03, 0.02], footR: [-0.2 + t * 0.08, t * 0.07, 0] };
  } },
  { id: 'Ombak', name: 'Ombak', note: 'gelombang dari tangan ke tangan', beats: 4, bpm: 92, move: (b) => {
    const p = (d: number) => sin((b / 4 - d) * PI * 2), h = hit(b);
    return { hip: [p(0.35) * 0.07, -0.06 - h * 0.02, 0], hipR: [0, 0, -p(0.35) * 0.08], spine: [0.04, 0, p(0.3) * 0.14], head: [0, p(0.3) * 0.25, p(0.3) * 0.1],
      armL: [-0.15, 0, 1.45 + p(0.1) * 0.45], foreL: [0, 0, -p(0) * 0.75], armR: [-0.15, 0, -1.45 - p(0.5) * 0.45], foreR: [0, 0, p(0.6) * 0.75], footL: [0.18, 0, 0], footR: [-0.18, 0, 0] };
  } },
  { id: 'Nusantara', name: 'Nusantara', note: 'mendak, lambaian tangan, berputar pelan', beats: 16, bpm: 96, move: (b) => {
    const w = wave(b, 4), s = wave(b, 8), h = hit(b / 2), turn = s01((b - 11.5) / 4) * PI * 2, k = (x: number) => Math.max(0, x);
    return { hip: [w * 0.07, -0.12 - h * 0.03, 0], hipR: [0, w * 0.12, 0], spine: [0.08, -w * 0.12, -w * 0.13], head: [0.02, w * 0.38, w * 0.12], turn,
      armL: [-0.75 - k(s) * 0.35, 0.15, 0.75 + k(s) * 0.55], foreL: [-1.0 + k(s) * 0.45, 0, 0.3 * wave(b, 2)], armR: [-0.75 - k(-s) * 0.35, -0.15, -0.75 - k(-s) * 0.55], foreR: [-1.0 + k(-s) * 0.45, 0, -0.3 * wave(b, 2)],
      footL: [0.16, k(-w) * 0.07, 0.06], footR: [-0.16, k(w) * 0.07, -0.02] };
  } },
];

const IDS = new Set(DANCES.map((d) => d.id));
export const isDance = (clip: string) => IDS.has(clip);

const HIP_Y = 0.86, DROP = 0.02, THIGH = 0.38, SHIN = 0.46, SIDE = 0.09;
const X = new THREE.Vector3(1, 0, 0);
/** paha + betis supaya telapak berada di `foot`, lutut selalu menekuk ke depan */
function leg(foot: R3, side: number, hip: THREE.Vector3, hipQ: THREE.Quaternion): [THREE.Quaternion, THREE.Quaternion] {
  const v = new THREE.Vector3(...foot).sub(new THREE.Vector3(side * SIDE, -DROP, 0).applyQuaternion(hipQ).add(hip)).applyQuaternion(hipQ.clone().invert());
  const d = Math.min(THIGH + SHIN - 0.0015, Math.max(0.3, v.length()));
  const bend = PI - Math.acos((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN)), lift = Math.asin((SHIN * sin(bend)) / d);
  const r = Math.asin(Math.min(1, Math.max(-1, v.x / Math.max(v.length(), 0.3)))), p = Math.atan2(-v.z, -v.y);
  const thigh = new THREE.Quaternion().setFromEuler(new THREE.Euler(p, 0, r)).multiply(new THREE.Quaternion().setFromAxisAngle(X, -lift));
  return [thigh, new THREE.Quaternion().setFromAxisAngle(X, bend)];
}

/** rekam satu gaya menjadi AnimationClip (8 bingkai per ketukan) */
export function danceClip(d: Dance): THREE.AnimationClip {
  const n = d.beats * 8, times: number[] = [], pos: number[] = [], rot: Record<string, number[]> = {};
  const put = (bone: string, q: THREE.Quaternion) => {
    const a = (rot[bone] ??= []), k = a.length;
    if (k && a[k - 4] * q.x + a[k - 3] * q.y + a[k - 2] * q.z + a[k - 1] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); // jalur terpendek
    a.push(q.x, q.y, q.z, q.w);
  };
  const euler = (r: R3 = [0, 0, 0]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
  for (let i = 0; i <= n; i++) {
    const m = d.move(i === n ? 0 : i / 8), hip = new THREE.Vector3(...(m.hip ?? [0, 0, 0])).add(new THREE.Vector3(0, HIP_Y, 0)), hq = euler(m.hipR);
    times.push((i / 8) * (60 / d.bpm));
    pos.push(hip.x, hip.y, hip.z);
    put('hips', hq);
    put('root', euler([0, m.turn ?? 0, 0]));
    for (const b of ['spine', 'head', 'armL', 'foreL', 'armR', 'foreR'] as const) put(b, euler(m[b]));
    for (const [sd, s] of [['L', 1], ['R', -1]] as const) { const [t, k] = leg(m[`foot${sd}`] ?? STAND[sd], s, hip, hq); put('thigh' + sd, t); put('shin' + sd, k); }
  }
  const tracks: THREE.KeyframeTrack[] = Object.entries(rot).map(([b, v]) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v));
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, pos));
  return new THREE.AnimationClip(d.id, times[n], tracks);
}
