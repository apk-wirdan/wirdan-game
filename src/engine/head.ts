import * as THREE from 'three';

/**
 * Bentuk kepala bersama semua karakter (rig prosedural; `dev/blender/buat_karakter.py`
 * memakai tabel yang sama). Bukan bola: penampangnya oval, melebar di tulang pipi, lalu
 * menyempit lewat sudut rahang ke dagu; dari samping terlihat dahi, pangkal hidung,
 * ujung hidung, bibir, dan dagu.
 *
 * Satuan "unit kepala": x, y, z dikali HEAD_R lalu digeser ke HEAD_C.
 */
export const HEAD_C = new THREE.Vector3(0, 1.63, 0.005);
export const HEAD_R = new THREE.Vector3(0.172, 0.226, 0.195);

//      cosθ    tinggi  lebar(m) lebar(f) poros z depan  belakang
const TABLE = [
  [-1.0, -0.88, 0.7, 0.64, 0.34, 0.9, 0.8],
  [-0.94, -0.89, 0.8, 0.7, 0.29, 1.05, 0.78],
  [-0.87, -0.84, 0.84, 0.75, 0.23, 1.06, 0.76],
  [-0.75, -0.725, 0.89, 0.83, 0.15, 1.0, 0.74],
  [-0.6, -0.585, 0.93, 0.88, 0.08, 0.96, 0.78],
  [-0.4, -0.395, 0.96, 0.95, 0.03, 0.96, 0.9],
  [-0.2, -0.2, 0.99, 0.99, 0, 0.94, 0.98],
  [0, 0, 1, 1, 0, 0.94, 1.01],
  [0.3, 0.3, 1, 1, 0, 0.985, 1.02],
  [0.7, 0.7, 1, 1, 0, 1, 1.01],
  [1, 1, 1, 1, 0, 1, 1],
];
/** interpolasi kubik (Hermite) pada tabel */
function row(u: number, k: number): number {
  let i = 0;
  while (i < TABLE.length - 2 && u > TABLE[i + 1][0]) i++;
  const T = TABLE, a = T[i], b = T[i + 1], h = b[0] - a[0], t = Math.min(1, Math.max(0, (u - a[0]) / h));
  const slope = (j: number) => { const p = T[Math.max(0, j - 1)], q = T[Math.min(T.length - 1, j + 1)]; return (q[k] - p[k]) / (q[0] - p[0]); };
  const t2 = t * t, t3 = t2 * t;
  return a[k] * (2 * t3 - 3 * t2 + 1) + slope(i) * h * (t3 - 2 * t2 + t) + b[k] * (3 * t2 - 2 * t3) + slope(i + 1) * h * (t3 - t2);
}
const g = (x: number, s: number) => Math.exp(-(x * x) / (s * s));
const s01 = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/** titik kepala (unit kepala) untuk arah phi (π/2 = depan) & theta (0 = ubun-ubun); `relief` = hidung, mata, bibir, dagu */
export function headPoint(phi: number, theta: number, fem: boolean, relief: boolean, out: THREE.Vector3): THREE.Vector3 {
  const u = Math.cos(theta), s = Math.sin(theta), c = Math.sin(phi);
  const x = -Math.cos(phi) * s * row(u, fem ? 3 : 2), y = row(u, 1);
  let z = row(u, 4) + s * c * row(u, c > 0 ? 5 : 6);
  if (relief && c > 0) {
    const ax = Math.abs(x), k = Math.min(1, c * 2.5);
    z += k * (0.035 * g(ax - 0.4, 0.26) * g(y - 0.17, 0.11) // tulang alis
      - 0.06 * g(ax - 0.37, 0.2) * g(y + 0.08, 0.13) // rongga mata
      + 0.03 * g(ax - 0.52, 0.22) * g(y + 0.32, 0.17) // tulang pipi
      + (fem ? 0.17 : 0.2) * g(x, 0.075 + 0.05 * s01((-0.1 - y) / 0.3)) * s01((0.04 - y) / 0.43) * s01((y + 0.495) / 0.085) // batang → ujung hidung
      + 0.045 * g(ax - 0.12, 0.06) * g(y + 0.405, 0.055) // cuping
      + 0.014 * g(x, 0.2) * g(y + 0.605, 0.045) + 0.009 * g(x, 0.17) * g(y + 0.685, 0.04) // bibir
      - 0.012 * g(x, 0.24) * g(y + 0.75, 0.035) // lekuk di atas dagu
      + (fem ? 0.035 : 0.045) * g(x, 0.24) * g(y + 0.835, 0.06)); // dagu
  }
  return out.set(x, y, z);
}

/** theta tempat permukaan depan kepala berada di ketinggian y (unit kepala) */
export function thetaAt(y: number): number {
  let a = 0, b = Math.acos(-0.94);
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (row(Math.cos(m), 1) > y) a = m; else b = m; }
  return (a + b) / 2;
}
