import * as THREE from 'three';
import { palette } from './palette';
import { computeOutlineNormals } from './materials';
import { isLeaf, type Surface } from './surfaces';

export interface PartOptions {
  /** ikut garis tepi (default true) */
  outline?: boolean;
  /** ikut collider fisika (default false) */
  collide?: boolean;
  /** ikut geometri visual (default true) */
  visible?: boolean;
  /** memberi bayangan (default true) */
  castShadow?: boolean;
  /** jenis permukaan untuk texture/normal mapping (bawaan: ditebak dari warnanya) */
  surf?: Surface;
  /** diganti kartu daun / bunga (alpha cutout) pada gaya Sinematik; false = biarkan padat */
  leaf?: LeafKind | false;
}

export type LeafKind = 'round' | 'pine' | 'palm' | 'bush' | 'flower';
/** tajuk daun: matriks bola/kerucut satuan + warna */
export interface Leaf { kind: LeafKind; m: THREE.Matrix4; color: string }

interface Bucket {
  pos: number[];
  nor: number[];
  uv: number[];
  onr: number[];
  idx: number[];
}

const newBucket = (): Bucket => ({ pos: [], nor: [], uv: [], onr: [], idx: [] });

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();

/** Matriks transformasi dari posisi/rotasi(y,x,z)/skala. */
export function trs(
  x: number, y: number, z: number,
  ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0,
): THREE.Matrix4 {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

/**
 * Menggabungkan ribuan primitif low-poly menjadi beberapa mesh besar
 * (sedikit draw call → stabil 60 FPS di ponsel), plus geometri collider.
 */
export class WorldBuilder {
  private outlined = newBucket();
  private plain = newBucket();
  /** daun low-poly: hanya tampil pada gaya Kartun & Klasik */
  private low = newBucket();
  /** isi dengan [] untuk mengumpulkan tajuk daun yang akan dibuat ulang sebagai alpha cutout */
  leaves: Leaf[] | null = null;
  constructor(private surf?: Surface) {}
  private colPos: number[] = [];
  private colIdx: number[] = [];
  tris = 0;

  add(geo: THREE.BufferGeometry, color: string, matrix: THREE.Matrix4, opts: PartOptions = {}): void {
    const { outline = true, collide = false, visible = true } = opts;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const index = geo.getIndex();
    const count = pos.count;
    if (visible) {
      if (!geo.getAttribute('outlineNormal')) computeOutlineNormals(geo, 1);
      const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
      const onr = geo.getAttribute('outlineNormal') as THREE.BufferAttribute;
      let kind = opts.leaf;
      if (this.leaves && kind === undefined && isLeaf(color)) kind = geo === GEO.ico0 || geo === GEO.ico1 ? (matrix.getMaxScaleOnAxis() > 0.9 ? 'round' : 'bush') : geo === GEO.cone6 || geo === GEO.cone8 ? 'pine' : undefined;
      const leafy = this.leaves && kind;
      if (leafy) this.leaves!.push({ kind: kind as LeafKind, m: matrix.clone(), color });
      const b = leafy ? this.low : outline ? this.outlined : this.plain;
      const base = b.pos.length / 3;
      const [u, v] = palette.uv(color, opts.surf ?? (geo === roofGeo ? 'tile' : this.surf));
      _nm.getNormalMatrix(matrix);
      for (let i = 0; i < count; i++) {
        _p.fromBufferAttribute(pos, i).applyMatrix4(matrix);
        b.pos.push(_p.x, _p.y, _p.z);
        _n.fromBufferAttribute(nor, i).applyMatrix3(_nm).normalize();
        b.nor.push(_n.x, _n.y, _n.z);
        _n.fromBufferAttribute(onr, i).applyMatrix3(_nm).normalize();
        b.onr.push(_n.x, _n.y, _n.z);
        b.uv.push(u, v);
      }
      if (index) for (let i = 0; i < index.count; i++) b.idx.push(base + index.getX(i));
      else for (let i = 0; i < count; i++) b.idx.push(base + i);
      this.tris += (index ? index.count : count) / 3;
    }
    if (collide) this.addCollider(geo, matrix);
  }

  addCollider(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const index = geo.getIndex();
    const base = this.colPos.length / 3;
    for (let i = 0; i < pos.count; i++) {
      _p.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      this.colPos.push(_p.x, _p.y, _p.z);
    }
    if (index) for (let i = 0; i < index.count; i++) this.colIdx.push(base + index.getX(i));
    else for (let i = 0; i < pos.count; i++) this.colIdx.push(base + i);
  }

  // ---------- helper primitif ----------
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, opts: PartOptions & { ry?: number } = {}): void {
    const m = trs(x, y + h / 2, z, opts.ry ?? 0, w, h, d);
    // Permukaan lebar dipecah per ~4 m agar ikut melengkung (efek dunia melengkung
    // dihitung per vertex). Collider tetap memakai kotak sederhana.
    const sx = segmentsFor(w), sz = segmentsFor(d);
    if (sx === 1 && sz === 1) { this.add(GEO.box, color, m, opts); return; }
    this.add(segmentedBox(sx, sz), color, m, { ...opts, collide: false });
    if (opts.collide) this.addCollider(GEO.box, m);
  }

  /** kotak dengan batas min/max (tanpa rotasi) — y = dasar */
  slab(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, color: string, opts: PartOptions = {}): void {
    this.box((x0 + x1) / 2, y0, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), color, opts);
  }

  cyl(x: number, y: number, z: number, r: number, h: number, color: string, opts: PartOptions & { seg?: number; rTop?: number } = {}): void {
    const g = opts.seg === 6 ? GEO.cyl6 : opts.seg === 16 ? GEO.cyl16 : GEO.cyl10;
    if (opts.rTop !== undefined) {
      const geo = new THREE.CylinderGeometry(opts.rTop, r, h, opts.seg ?? 10);
      this.add(geo, color, trs(x, y + h / 2, z), opts);
      return;
    }
    this.add(g, color, trs(x, y + h / 2, z, 0, r, h, r), opts);
  }

  cone(x: number, y: number, z: number, r: number, h: number, color: string, seg = 8, opts: PartOptions & { ry?: number } = {}): void {
    const geo = seg === 4 ? GEO.cone4 : seg === 6 ? GEO.cone6 : GEO.cone8;
    this.add(geo, color, trs(x, y + h / 2, z, opts.ry ?? 0, r, h, r), opts);
  }

  sphere(x: number, y: number, z: number, r: number, color: string, opts: PartOptions & { sy?: number; detail?: 0 | 1 } = {}): void {
    const g = opts.detail === 0 ? GEO.ico0 : GEO.ico1;
    this.add(g, color, trs(x, y, z, 0, r, r * (opts.sy ?? 1), r), opts);
  }

  build(material: THREE.Material, outlineMaterial: THREE.Material): {
    group: THREE.Group;
    collider: THREE.BufferGeometry;
  } {
    const group = new THREE.Group();
    group.name = 'world-static';
    const mk = (b: Bucket) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('outlineNormal', new THREE.Float32BufferAttribute(b.onr, 3));
      g.setIndex(b.idx.length > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
      g.computeBoundingSphere();
      return g;
    };
    const gOut = mk(this.outlined);
    const main = new THREE.Mesh(gOut, material);
    main.castShadow = true;
    main.receiveShadow = true;
    main.frustumCulled = false;
    group.add(main);
    const hull = new THREE.Mesh(gOut, outlineMaterial);
    hull.frustumCulled = false;
    group.add(hull);
    if (this.plain.pos.length) {
      const detail = new THREE.Mesh(mk(this.plain), material);
      detail.receiveShadow = true;
      detail.castShadow = true;
      detail.frustumCulled = false;
      group.add(detail);
    }
    if (this.low.pos.length) {
      const g = mk(this.low), low = new THREE.Group(), leaf = new THREE.Mesh(g, material), line = new THREE.Mesh(g, outlineMaterial);
      leaf.castShadow = leaf.receiveShadow = true;
      leaf.frustumCulled = line.frustumCulled = false;
      low.name = 'daun-lowpoly';
      low.add(leaf, line);
      group.add(low);
    }
    const collider = new THREE.BufferGeometry();
    collider.setAttribute('position', new THREE.Float32BufferAttribute(this.colPos, 3));
    collider.setIndex(new THREE.Uint32BufferAttribute(this.colIdx, 1));
    return { group, collider };
  }
}

const SEG_LEN = 4;
const segmentsFor = (len: number) => (Math.abs(len) > 10 ? Math.min(60, Math.ceil(Math.abs(len) / SEG_LEN)) : 1);
const segCache = new Map<string, THREE.BufferGeometry>();
/** Kotak unit dengan bidang X/Z terbagi (untuk lantai/jalan/dinding panjang). */
function segmentedBox(sx: number, sz: number): THREE.BufferGeometry {
  const key = sx + 'x' + sz;
  let g = segCache.get(key);
  if (!g) { g = unit(new THREE.BoxGeometry(1, 1, 1, sx, 1, sz)); segCache.set(key, g); }
  return g;
}

/** Geometri unit yang dipakai ulang (sudah punya outlineNormal). */
function unit<T extends THREE.BufferGeometry>(g: T): T {
  computeOutlineNormals(g, 1);
  return g;
}

export const GEO = {
  box: unit(new THREE.BoxGeometry(1, 1, 1)),
  cyl6: unit(new THREE.CylinderGeometry(1, 1, 1, 6)),
  cyl10: unit(new THREE.CylinderGeometry(1, 1, 1, 10)),
  cyl16: unit(new THREE.CylinderGeometry(1, 1, 1, 16)),
  cone4: unit(new THREE.ConeGeometry(1, 1, 4)),
  cone6: unit(new THREE.ConeGeometry(1, 1, 6)),
  cone8: unit(new THREE.ConeGeometry(1, 1, 8)),
  ico0: unit(new THREE.IcosahedronGeometry(1, 0)),
  ico1: unit(new THREE.IcosahedronGeometry(1, 1)),
};

/** Prisma atap pelana (sepanjang sumbu X), dasar di y=0, lebar 1, tinggi 1. */
export const roofGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0);
  s.lineTo(0.5, 0);
  s.lineTo(0, 1);
  s.lineTo(-0.5, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  g.rotateY(Math.PI / 2);
  return unit(g);
})();

