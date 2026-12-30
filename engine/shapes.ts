import * as THREE from 'three';

/**
 * Bentuk organik untuk karakter: tabung berpenampang elips yang mengikuti jalur
 * (gabungan CapsuleGeometry + LatheGeometry). Titik penampang dihaluskan dengan
 * Catmull-Rom dan normalnya dihitung dari permukaan jadi, sehingga tidak ada
 * garis sambungan di sepanjang lengan, kaki, atau badan.
 */
export type V3 = [number, number, number];
export interface Ring {
  /** pusat penampang */
  p: V3;
  /** setengah lebar (sumbu samping) & setengah tebal (sumbu normal) */
  w: number; h: number;
}
export interface SweepOpts {
  /** jumlah sisi penampang */
  seg?: number;
  /** sisipan halus di antara dua cincin */
  sub?: number;
  /** arah "atas" penampang; boleh berbeda per cincin */
  up?: V3 | ((i: number) => V3);
  /** pangkat superelips: 2 = elips, >2 makin mengotak */
  pow?: number;
  /** ubah titik penampang (mis. telapak datar, lipit rok) */
  shape?: (p: THREE.Vector3, ang: number, t: number) => void;
}

const cr = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** haluskan daftar cincin (jalur + lebar) */
export function smoothRings(r: Ring[], sub: number): Ring[] {
  if (sub <= 1) return r;
  const out: Ring[] = [];
  for (let i = 0; i < r.length - 1; i++) {
    const a = r[Math.max(0, i - 1)], b = r[i], c = r[i + 1], d = r[Math.min(r.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub, f = (g: (x: Ring) => number) => cr(g(a), g(b), g(c), g(d), t);
      out.push({ p: [f((x) => x.p[0]), f((x) => x.p[1]), f((x) => x.p[2])], w: Math.max(1e-4, f((x) => x.w)), h: Math.max(1e-4, f((x) => x.h)) });
    }
  }
  out.push(r[r.length - 1]);
  return out;
}

/** grid titik → geometri dengan normal halus; `closed` = kolom terakhir menyambung ke kolom pertama */
export function gridGeometry(pts: THREE.Vector3[], cols: number, rows: number, closed: boolean): THREE.BufferGeometry {
  const pos = new Float32Array(pts.length * 3), nor = new Float32Array(pts.length * 3), idx: number[] = [];
  const at = (i: number, j: number) => pts[j * cols + (closed ? (i + cols) % cols : Math.min(cols - 1, Math.max(0, i)))];
  const du = new THREE.Vector3(), dv = new THREE.Vector3(), n = new THREE.Vector3();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, p = pts[k];
    du.copy(at(i + 1, j)).sub(at(i - 1, j));
    dv.copy(at(i, Math.min(rows - 1, j + 1))).sub(at(i, Math.max(0, j - 1)));
    n.crossVectors(du, dv);
    if (n.lengthSq() < 1e-14 || du.lengthSq() < 1e-7) n.copy(dv).multiplyScalar(j < rows / 2 ? -1 : 1); // kutub / ujung
    n.normalize();
    pos.set([p.x, p.y, p.z], k * 3);
    nor.set([n.x, n.y, n.z], k * 3);
  }
  const span = closed ? cols : cols - 1;
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < span; i++) {
    const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = a + cols, d = b + cols;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.userData.smooth = true;
  return g;
}

/** tabung mengikuti cincin-cincin `r` */
export function sweep(r: Ring[], o: SweepOpts = {}): THREE.BufferGeometry {
  const seg = o.seg ?? 12, sub = o.sub ?? 2, rings = smoothRings(r, sub), e = 2 / (o.pow ?? 2);
  const pts: THREE.Vector3[] = [], t = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), n = new THREE.Vector3();
  const P = rings.map((x) => new THREE.Vector3(...x.p));
  for (let j = 0; j < rings.length; j++) {
    t.copy(P[Math.min(P.length - 1, j + 1)]).sub(P[Math.max(0, j - 1)]);
    if (t.lengthSq() < 1e-12) t.set(0, -1, 0);
    t.normalize();
    up.set(...(typeof o.up === 'function' ? o.up(j / sub) : o.up ?? [0, 0, 1]));
    side.crossVectors(up, t).normalize();
    n.crossVectors(t, side).normalize();
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** e * rings[j].w, y = Math.sign(s) * Math.abs(s) ** e * rings[j].h;
      const p = P[j].clone().addScaledVector(side, x).addScaledVector(n, y);
      o.shape?.(p, a, j / (rings.length - 1));
      pts.push(p);
    }
  }
  return gridGeometry(pts, seg, rings.length, true);
}

/** kubah pembuka/penutup tabung tegak: cincin setengah bola di sekitar (x, y, z) */
export function dome(x: number, y: number, z: number, w: number, h: number, up = true, ry = w): Ring[] {
  const s = up ? 1 : -1, out = [88, 62, 32].map((d) => { const a = (d * Math.PI) / 180; return { p: [x, y + s * Math.sin(a) * ry, z] as V3, w: w * Math.cos(a), h: h * Math.cos(a) }; });
  return up ? out : out.reverse();
}

/** profil tegak (badan): interpolasi lebar, tebal, dan geser depan-belakang menurut y */
export type Profile = (y: number) => { w: number; h: number; z: number };
export function profile(rows: [y: number, w: number, h: number, z?: number][]): Profile {
  return (y) => {
    let i = 0;
    while (i < rows.length - 2 && rows[i + 1][0] < y) i++;
    const a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(rows.length - 1, i + 2)];
    const t = Math.min(1, Math.max(0, (y - b[0]) / (c[0] - b[0])));
    const f = (k: 1 | 2 | 3) => cr(a[k] ?? 0, b[k] ?? 0, c[k] ?? 0, d[k] ?? 0, t);
    return { w: f(1), h: f(2), z: f(3) };
  };
}
/** titik di permukaan profil: phi 0 = depan (+Z), positif ke arah +X */
export function onProfile(pr: Profile, y: number, phi: number, off = 0, pow = 2.25): THREE.Vector3 {
  const q = pr(y), e = 2 / pow, s = Math.sin(phi), c = Math.cos(phi);
  return new THREE.Vector3(Math.sign(s) * Math.abs(s) ** e * (q.w + off), y, q.z + Math.sign(c) * Math.abs(c) ** e * (q.h + off));
}
/** lembaran yang menempel di badan (saku, resleting, celemek, kerah) */
export function shell(pr: Profile, y0: number, y1: number, phi: (v: number) => [number, number], off: number | ((u: number, v: number) => number), nu = 8, nv = 8, pow = 2.25): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const v = j / nv, u = i / nu, [a, b] = phi(v);
    pts.push(onProfile(pr, y1 + (y0 - y1) * v, a + (b - a) * u, typeof off === 'number' ? off : off(u, v), pow));
  }
  const g = gridGeometry(pts, nu + 1, nv + 1, false), n = g.getAttribute('normal') as THREE.BufferAttribute, ix = g.getIndex()!;
  // hadapkan ke luar
  const m = Math.floor(((nv + 1) * (nu + 1)) / 2), p = pts[m], c = pr(p.y);
  if (n.getX(m) * p.x + n.getZ(m) * (p.z - c.z) < 0) {
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); }
  }
  return g;
}

export const smooth01 = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
