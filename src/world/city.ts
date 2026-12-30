import * as THREE from 'three';
import { WorldBuilder, GEO, roofGeo, trs } from '../engine/builder';
import { curve, sharedMaterials } from '../engine/materials';
import { palette } from '../engine/palette';
import { SignAtlas } from './signs';
import { createWaterMaterial, waters } from './environment';
import { buildFoliage, Grass } from './foliage';
import { buildMatte } from './matte';
import { only } from '../engine/cine';
import { wallOf, type Surface } from '../engine/surfaces';
import { buildWildlife } from './wildlife';
import { buildSchool } from './westside';
import { buildZoo } from './zoo';
import { buildGarden } from './garden';
import { buildCableCar } from './cablecar';
import { buildSnow } from './snow';
import { SNOW, inSnow, snowHeight } from './snowMap';
import { buildFlyover, FLY } from './flyover';
import { buildSignals } from './junctions';
import { buildCrossings } from './crossingArt';
import { EAST, WEST, buildViaducts, underEast } from './viaduct';
import { buildInteriors, type Lift } from './interiors';
import { outdoor, placeOutdoor, updateLod } from './lod';
import { Maker, parasol, parkBench, roundTable } from './furniture';
import { buildSeaWorld, type SeaWorldParts } from './seaworld';
import { SEA_HOLES } from './seaMap';
import { buildTunnel, buildTunnelGates, type Tunnel } from './tunnel';
import { buildFunfair, type ActivitySpots, type Ride, type Slide, type Trampoline } from './funfair';

export { ZONES, zoneAt, type ZoneId } from './zones';

export type Face = 's' | 'n' | 'e' | 'w';
export interface BOpts {
  x: number; y?: number; z: number; w: number; d: number; h: number; color: string; face: Face;
  sign?: string; signBg?: string; roof?: 'flat' | 'gable'; roofColor?: string;
  awning?: [string, string]; tower?: boolean; trim?: string; columns?: boolean; label?: string; door?: boolean;
  /** hanya papan nama, tenda, tiang, dan jejak peta; dinding & isinya dibuat interiors.ts */
  shell?: boolean;
}

export interface Spot { id: string; x: number; y: number; z: number; r: number; label: string; /** di dalam gedung: pemain harus berada di lantai ini */ floor?: boolean }
export interface MapRect { x0: number; z0: number; x1: number; z1: number; color: string; kind: 'building' | 'road' | 'water' | 'grass' | 'pier' | 'plaza'; label?: string }

export interface City {
  group: THREE.Group;
  collider: THREE.BufferGeometry;
  spots: Record<string, Spot>;
  map: MapRect[];
  heightAt: (x: number, z: number) => number;
  update: (t: number) => void;
  benches: Record<string, { x: number; z: number; ry: number }>;
  /** semua wahana & kendaraan yang bisa dinaiki dengan tombol bicara */
  rides: Ride[];
  funfair: { slide: Slide; trampoline: Trampoline; spots: ActivitySpots };
  /** lift di dalam gedung bertingkat */
  lifts: Lift[];
  /** gambar perabot hanya di gedung yang dekat dengan (x, z) */
  showNear: (x: number, y: number, z: number) => void;
  /** trowongan bawah tanah; grupnya terpisah dari kota karena hanya salah satu yang digambar */
  tunnel: Tunnel;
  /** akuarium bawah laut di bawah pelabuhan; digambar terpisah dari kota */
  seaworld: SeaWorldParts;
  /** rumput alpha cutout (gaya Sinematik) */
  grass: Grass;
}

/** bundaran tengah kota */
export const ROUNDABOUT = { inner: 7.8, outer: 14, lane: 10.7 };
const groundH = (x: number, z: number) => (x < -152 && inSnow(x, z) ? snowHeight(x, z) : Math.hypot(x, z) < ROUNDABOUT.inner - 0.2 ? 0.2 : terrainHeight(x, z));

// ---------- palet warna kota ----------
const C = {
  pave: '#d8d0bf', pave2: '#e4dccb', plaza: '#ece2cc', road: '#5b6270', line: '#f4f1e6',
  stone: '#a8a293', stoneDark: '#8c8678', grass: '#8cc27e', grass2: '#7bb46f', grassHi: '#a6d18a',
  dirt: '#d6b47c', sand: '#e9d49b', wood: '#a8774e', woodDark: '#77513a', trunk: '#8a5a3c',
  leaf1: '#5ea867', leaf2: '#4b985a', leaf3: '#7cbd68', window: '#bfe0ec', windowDark: '#7d9fbd',
  door: '#5b4636', white: '#f6f3ea', black: '#2b2a33', metal: '#9aa3ab',
};

// RNG deterministik
let seed = 1234567;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a: number, b: number) => a + rnd() * (b - a);

// ---------- bukit (heightfield) ----------
const HILL = { x: -55, z: -76, r: 30, h: 12 };
const POND = { x: -18, z: -74, r: 9, d: 1.7 };
const PATH: [number, number][] = [
  [-28, -53], [-36, -59], [-46, -58], [-58, -60], [-68, -66], [-70, -76], [-64, -86], [-55, -84], [-55, -79],
];

function smooth(t: number) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }

/**
 * SUNGAI HUTAN: ujung barat kanal berbelok ke utara masuk ke hutan Taman Bukit,
 * lalu mengalir ke gorong-gorong di tepi utara peta.
 */
export const RIVER = { z0: -49.6, z1: -100, depth: -2.6, bank: 2.2 };
export function riverCenter(z: number): number {
  if (z >= -54) return -92;
  const t = smooth((-54 - z) / 12);
  return -92 - 2 * t + 0.7 * Math.sin((z + 66) / 6) * smooth((-60 - z) / 8);
}
export function riverHalf(z: number): number { return z >= -54 ? 4 : 4 - 0.8 * smooth((-54 - z) / 6); }
/** jarak dari tepi air (negatif = di dalam air) */
export function riverDist(x: number, z: number): number {
  if (z > -49 || z < -101 || x < -102 || x > -84) return 99;
  return Math.abs(x - riverCenter(z)) - riverHalf(z);
}

export function terrainHeight(x: number, z: number): number {
  if (x > 0 || z > -52 || x < -100 || z < -100) return 0;
  const dh = Math.hypot(x - HILL.x, z - HILL.z);
  let h = dh < HILL.r ? HILL.h * Math.pow(0.5 + 0.5 * Math.cos((dh / HILL.r) * Math.PI), 1.1) : 0;
  const dp = Math.hypot(x - POND.x, z - POND.z);
  if (dp < POND.r + 2) h -= POND.d * smooth(1 - (dp - 1) / (POND.r + 1));
  const edge = smooth(Math.min(-x, z + 100, -52 - z, x + 100) / 6);
  h *= edge;
  // alur sungai (setelah perataan tepi, agar tetap dalam sampai batas peta)
  const rd = riverDist(x, z);
  if (rd < RIVER.bank) h = Math.min(h, RIVER.depth * (rd <= 0 ? 1 : 1 - smooth(rd / RIVER.bank)));
  return h;
}

function distToPath(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < PATH.length - 1; i++) {
    const [ax, az] = PATH[i];
    const [bx, bz] = PATH[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

export function buildCity(): City {
  seed = 1234567;
  const b = new WorldBuilder();
  b.leaves = [];
  const signs = new SignAtlas();
  const map: MapRect[] = [];
  const spots: Record<string, Spot> = {};
  const benches: City['benches'] = {};
  const group = new THREE.Group();
  const animated: ((t: number) => void)[] = [];

  const rect = (x0: number, z0: number, x1: number, z1: number, color: string, kind: MapRect['kind'], label?: string) =>
    map.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), color, kind, label });

  // ================= TANAH =================
  // tanah kota, dilubangi di dua tangga Sea World (di ujung barat dan timur pelabuhan)
  {
    const xs = [-100, ...new Set(SEA_HOLES.flatMap((h) => [h.x0, h.x1])), 100].sort((p, q) => p - q);
    const zs = [-42, ...new Set(SEA_HOLES.flatMap((h) => [h.z0, h.z1])), 68].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) {
      const mid = (xs[i - 1] + xs[i]) / 2, h = SEA_HOLES.find((o) => mid > o.x0 && mid < o.x1);
      // semua lajur dipotong di z yang sama, supaya tidak ada celah saat dunia melengkung
      for (let j = 1; j < zs.length; j++) if (!h || zs[j] <= h.z0 || zs[j - 1] >= h.z1) b.slab(xs[i - 1], xs[i], zs[j - 1], zs[j], -6, 0, C.pave, { collide: true, outline: false });
    }
  }
  rect(-100, -42, 100, 68, C.pave, 'plaza');
  // kanal
  // kanal berakhir di x -96 dan berbelok ke utara (muara sungai hutan di x -96…-88)
  b.slab(-96, 100, -50, -42, -6, -2.6, C.stoneDark, { collide: true, outline: false });
  b.slab(-96, -88, -52, -50, -6, -2.6, C.stoneDark, { collide: true, outline: false });
  b.slab(-100, -96.4, -52, -42, -6, 0, C.pave, { collide: true, outline: false });       // daratan ujung barat
  b.slab(-96.4, -96, -52, -42, -2.6, 0.12, C.stone, { collide: true });                 // dinding barat kanal + muara
  // bibir kanal terpotong di bawah jembatan & putaran jalan layang, supaya permukaannya tidak berundak
  for (const [z0, z1, from] of [[-42.4, -42, -96], [-50, -49.6, -88]]) {
    b.slab(from, 100, z0, z1, -2.6, -0.02, C.stone, { collide: true });
    for (const [x0, x1] of [[-86, -64], [-60, -30], [-26, -5], [5, 50], [54, 100]]) b.slab(x0, x1, z0, z1, -0.02, 0.12, C.stone, { collide: true });
  }
  b.slab(-88, -87.6, -52, -50.8, -2.6, 0.12, C.stone, { collide: true });               // dinding timur muara
  // sedikit menyusup di bawah heightfield (z -52.6) agar sambungan tidak retak saat dunia melengkung
  b.slab(-87.6, 0, -52, -49.6, -6, 0, C.grass, { collide: true, outline: false });
  b.slab(-87.6, 0, -52.6, -52, -6, -0.03, C.grass, { outline: false });
  b.slab(0, 100, -100, -49.6, -6, 0, C.pave2, { collide: true, outline: false });
  rect(0, -100, 100, -50, C.pave2, 'plaza');
  rect(-100, -100, 0, -50, C.grass, 'grass');
  rect(-96, -50, 100, -42, '#5fb0cc', 'water');
  // dinding dermaga + dasar laut
  b.slab(-100, 100, 67.6, 68.1, -5, 0.15, C.stone, { collide: true });
  b.slab(-150, 160, 68, 200, -7, -5, '#c9b98a', { outline: false });
  rect(-100, 68, 100, 110, '#5fb0cc', 'water');

  // ---- heightfield bukit ----
  {
    const x0 = -100, x1 = 0, z0 = -100, z1 = -52, step = 1.25;
    const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
    // langkah dihitung ulang agar grid berakhir TEPAT di tepi (48/1.25 tidak bulat →
    // dulu baris terakhir berhenti di z -52.5 dan meninggalkan celah 0.5 m di tepi kanal)
    const stepX = (x1 - x0) / nx, stepZ = (z1 - z0) / nz;
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [], dirt: number[] = [];
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    const tri = (a: number[], bb: number[], c: number[]) => {
      vA.set(a[0], a[1], a[2]); vB.set(bb[0], bb[1], bb[2]); vC.set(c[0], c[1], c[2]);
      e1.subVectors(vB, vA); e2.subVectors(vC, vA);
      const n = e1.cross(e2).normalize();
      const cx = (a[0] + bb[0] + c[0]) / 3, cz = (a[2] + bb[2] + c[2]) / 3;
      let col = C.grass;
      const dp = Math.hypot(cx - POND.x, cz - POND.z);
      const rdc = riverDist(cx, cz);
      if (dp < POND.r + 0.8) col = C.sand;
      else if (rdc < -0.6) col = C.stoneDark;
      else if (rdc < 1.3) col = C.sand;
      else if (distToPath(cx, cz) < 1.5) col = C.dirt;
      // variasi rumput dilukis di shader (bercak), bukan per ubin
      const [u, v] = palette.uv(col);
      for (const p of [a, bb, c]) { pos.push(p[0], p[1], p[2]); nor.push(n.x, n.y, n.z); uv.push(u, v); dirt.push(11.5 - Math.min(9, distToPath(p[0], p[2]))); }
    };
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const xa = x0 + i * stepX, xb = x0 + (i + 1) * stepX, za = z0 + j * stepZ, zb = z0 + (j + 1) * stepZ;
        const p00 = [xa, terrainHeight(xa, za), za], p10 = [xb, terrainHeight(xb, za), za];
        const p01 = [xa, terrainHeight(xa, zb), zb], p11 = [xb, terrainHeight(xb, zb), zb];
        tri(p00, p01, p10);
        tri(p10, p01, p11);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aPath', new THREE.Float32BufferAttribute(dirt, 1));
    const terrain = new THREE.Mesh(g, sharedMaterials.world);
    // UV sudah per-face → pakai langsung, tanpa melewati palet ulang
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    terrain.receiveShadow = true;
    terrain.frustumCulled = false;
    group.add(terrain);
    b.addCollider(g, new THREE.Matrix4());
  }

  // ================= JALAN =================
  const road = (x0: number, z0: number, x1: number, z1: number, label?: string) => {
    // dipecah memanjang per ≤2 m: dengan dunia melengkung, permukaan lebar tanpa
    // titik di tengah akan "melendut" dan tertembus rumput/tanah di bawahnya
    {
      const wide = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const a0 = wide ? Math.min(z0, z1) : Math.min(x0, x1), a1 = wide ? Math.max(z0, z1) : Math.max(x0, x1);
      const n = Math.max(1, Math.ceil((a1 - a0) / 2));
      for (let i = 0; i < n; i++) {
        const s0 = a0 + ((a1 - a0) * i) / n, s1 = a0 + ((a1 - a0) * (i + 1)) / n;
        if (wide) b.slab(x0, x1, s0, s1, 0, 0.04, C.road, { outline: false });
        else b.slab(s0, s1, z0, z1, 0, 0.04, C.road, { outline: false });
      }
    }
    rect(x0, z0, x1, z1, C.road, 'road', label);
    const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    if (horiz) {
      const zc = (z0 + z1) / 2;
      for (let x = Math.min(x0, x1) + 2; x < Math.max(x0, x1) - 2; x += 6) b.slab(x, x + 3, zc - 0.12, zc + 0.12, 0.04, 0.055, C.line, { outline: false });
    } else {
      const xc = (x0 + x1) / 2;
      for (let z = Math.min(z0, z1) + 2; z < Math.max(z0, z1) - 2; z += 6) b.slab(xc - 0.12, xc + 0.12, z, z + 3, 0.04, 0.055, C.line, { outline: false });
    }
  };
  // Main Street, Canal Road & Sea Road berhenti di kaki jalan layang (world/viaduct.ts): di kolongnya tidak ada aspal
  road(WEST.x0, -4, -13, 4, 'Main Street');
  road(13, -4, EAST.x0, 4);
  road(-4, -42, 4, -13);
  road(-4, 13, 4, 34, 'Harbor Road');
  road(-100, -40, EAST.x0, -32, 'Canal Road');
  road(WEST.x0, 34, EAST.x0, 42, 'Sea Road');
  road(-60, -32, -52, -4);
  road(-60, 4, -52, 34);
  road(44, -32, 52, -4);
  road(44, 4, 52, 34);
  road(-4, -100, 4, -52, 'Park Road');
  // ================= BUNDARAN & AIR MANCUR =================
  // jalan melingkar menyambung Main Street & Harbor Road; air mancur di pulau tengah
  {
    const RB = ROUNDABOUT;
    b.add(new THREE.RingGeometry(RB.inner, RB.outer, 72, 1).rotateX(-Math.PI / 2), C.road, trs(0, 0.032, 0), { outline: false });
    // garis putus-putus di tengah jalan lingkar
    for (let k = 0; k < 40; k += 2) {
      const a = (k / 40) * Math.PI * 2;
      b.add(GEO.box, C.line, trs(Math.cos(a) * RB.lane, 0.04, Math.sin(a) * RB.lane, -a - Math.PI / 2, 1.1, 0.015, 0.22), { outline: false });
    }
    // pulau: tepi trotoar, rumput, lantai di sekitar air mancur
    b.cyl(0, 0, 0, RB.inner, 0.2, C.stone, { seg: 16, collide: true });
    b.add(GEO.cyl16, '#a6d18a', trs(0, 0.2, 0, 0, RB.inner - 0.35, 0.015, RB.inner - 0.35), { outline: false });
    b.add(GEO.cyl16, C.plaza, trs(0, 0.21, 0, 0, 5.0, 0.015, 5.0), { outline: false });
    rect(-13, -13, 13, 13, C.plaza, 'plaza', 'Fountain');
  }
  b.cyl(0, 0, 0, 3.4, 0.7, C.stone, { seg: 16, collide: true });
  b.cyl(0, 0.7, 0, 0.6, 2.2, C.white, { seg: 10, collide: true });
  b.cyl(0, 2.2, 0, 1.4, 0.35, C.stone, { seg: 16 });
  b.cyl(0, 2.55, 0, 0.35, 0.9, C.white, { seg: 10 });
  b.sphere(0, 3.55, 0, 0.35, '#e9c46a');
  {
    const wm = createWaterMaterial('#3aa3c4', '#66c6dc', '#ffffff');
    const basin = new THREE.Mesh(new THREE.CircleGeometry(3.05, 24).rotateX(-Math.PI / 2), wm);
    basin.position.y = 0.62;
    group.add(basin);
    const bowl = new THREE.Mesh(new THREE.CircleGeometry(1.25, 16).rotateX(-Math.PI / 2), wm);
    bowl.position.y = 2.57;
    group.add(bowl);
  }
  const bench = (x: number, z: number, ry: number, id?: string, color = C.wood) => {
    const m = trs(x, groundH(x, z), z, ry);
    const part = (lx: number, ly: number, lz: number, w: number, h: number, d: number) => m.clone().multiply(trs(lx, ly + h / 2, lz, 0, w, h, d));
    b.addCollider(GEO.box, part(0, 0.42, 0, 1.8, 0.08, 0.5));
    outdoor(x, z, (add) => {
      add(GEO.box, color, part(0, 0.42, 0, 1.8, 0.08, 0.5)); add(GEO.box, color, part(0, 0.55, -0.24, 1.8, 0.4, 0.07));
      for (const s of [-0.75, 0.75]) add(GEO.box, C.black, part(s, 0, 0, 0.1, 0.42, 0.45));
    }, (add) => parkBench(new Maker(add, m), color));
    if (id) benches[id] = { x, z, ry };
  };
  // bangku di pulau bundaran (menghadap ke air mancur)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const x = Math.sin(a) * 5.9, z = Math.cos(a) * 5.9;
    bench(x, z, a + Math.PI, i === 3 ? 'harun' : undefined);
  }

  // ================= POHON & PROPERTI =================
  const tree = (x: number, z: number, s = 1, kind: 'round' | 'pine' | 'palm' = 'round') => {
    const y = groundH(x, z);
    if (kind === 'palm') {
      let px = x, py = y, pz = z;
      const lean = rr(0, Math.PI * 2);
      for (let k = 0; k < 5; k++) {
        b.cyl(px, py, pz, 0.22 * s, 1.3 * s, C.trunk, { surf: 'bark', seg: 6, collide: k < 2 });
        py += 1.25 * s;
        px += Math.cos(lean) * 0.18 * k * s;
        pz += Math.sin(lean) * 0.18 * k * s;
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        b.add(GEO.box, k % 2 ? C.leaf1 : C.leaf3, trs(px + Math.cos(a) * 1.3 * s, py - 0.2 * s, pz + Math.sin(a) * 1.3 * s, -a, 2.8 * s, 0.12, 0.7 * s, 0, 0.35), { leaf: 'palm' });
      }
      b.sphere(px, py, pz, 0.35 * s, '#7a5536', { detail: 0 });
      return;
    }
    b.cyl(x, y - 0.2, z, 0.25 * s, 2.4 * s, C.trunk, { surf: 'bark', seg: 6, collide: true });
    if (kind === 'pine') {
      b.cone(x, y + 1.4 * s, z, 1.8 * s, 2.6 * s, C.leaf2, 6);
      b.cone(x, y + 2.8 * s, z, 1.3 * s, 2.2 * s, C.leaf1, 6);
      return;
    }
    const col = [C.leaf1, C.leaf2, C.leaf3][Math.floor(rnd() * 3)];
    b.sphere(x, y + 3.0 * s, z, 1.7 * s, col, { detail: 0 });
    b.sphere(x + 0.9 * s, y + 2.5 * s, z + 0.4 * s, 1.1 * s, col, { detail: 0 });
    b.sphere(x - 0.7 * s, y + 2.6 * s, z - 0.5 * s, 1.2 * s, col, { detail: 0 });
  };
  const lamp = (x: number, z: number) => {
    b.cyl(x, 0, z, 0.09, 4.2, C.black, { seg: 6, collide: true });
    b.box(x, 4.1, z, 0.5, 0.35, 0.5, '#fff1b8');
    b.box(x, 4.45, z, 0.65, 0.12, 0.65, C.black);
  };
  const bin = (x: number, z: number, color = '#3f7f5f') => b.cyl(x, 0, z, 0.35, 0.9, color, { seg: 10, collide: true });
  const planter = (x: number, z: number) => {
    // pot tanaman hias
    b.box(x, 0, z, 1.4, 0.6, 1.4, C.stone, { collide: true });
    b.sphere(x, 0.9, z, 0.6, C.leaf3, { detail: 0 });
    for (let k = 0; k < 4; k++) b.sphere(x + rr(-0.5, 0.5), 1.2, z + rr(-0.5, 0.5), 0.14, ['#e76f51', '#f4a261', '#e9c46a', '#f2a7c1'][k], { detail: 0, outline: false, leaf: 'flower' });
  };
  for (const [x, z] of [[0, 5.6], [0, -5.6], [5.6, 0], [-5.6, 0]]) tree(x, z, 0.7);
  for (const [x, z] of [[-24, -7], [22, -7], [22, 7], [-24, 7]]) planter(x, z);
  for (let x = -92; x <= 92; x += 16) {
    if (Math.abs(x) < 14) continue;
    if (x !== -28) lamp(x, -5.2);
    lamp(x + 8, 5.2);
  }

  // ================= BANGUNAN =================
  const faceRot: Record<Face, number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
  const building = (o: BOpts) => {
    const ry = faceRot[o.face];
    const base = trs(o.x, o.y ?? 0, o.z, ry);
    const P = (lx: number, ly: number, lz: number, w: number, h: number, d: number, col: string, opt: { outline?: boolean; collide?: boolean; surf?: Surface } = {}) =>
      b.add(GEO.box, col, base.clone().multiply(trs(lx, ly + h / 2, lz, 0, w, h, d)), opt);
    const { w, d, h } = o;
    const trim = o.trim ?? C.white;
    if (!o.shell) {
    P(0, 0, 0, w, h, d, o.color, { collide: true, surf: wallOf(o.color, o.tower) });
    // plint + lis atap
    P(0, 0, 0, w + 0.1, 0.5, d + 0.1, C.stoneDark, { outline: false });
    }
    if (o.shell) { /* atap datar yang bisa diinjak: interiors.ts */ } else if (o.roof !== 'gable') {
      P(0, h, 0, w + 0.3, 0.35, d + 0.3, trim);
      P(-w / 4, h + 0.35, -d / 5, 1.6, 0.9, 1.2, C.metal);
      if (w > 9) b.add(GEO.cyl10, '#d9d4c7', base.clone().multiply(trs(w / 4, h + 0.35 + 0.8, d / 6, 0, 0.8, 1.6, 0.8)), {});
    } else {
      b.add(roofGeo, o.roofColor ?? '#c8553d', base.clone().multiply(trs(0, h, 0, 0, w + 0.8, 2.6, d + 0.8)), {});
    }
    // pintu
    if (o.door !== false && !o.shell) {
      P(0, 0, d / 2, 1.8, 2.5, 0.12, C.door, { outline: false });
      P(0, 2.5, d / 2, 2.1, 0.15, 0.18, trim, { outline: false });
    }
    // jendela
    const floors = Math.max(1, Math.floor((h - 1) / 3.2));
    for (let f = 0; f < floors && !o.shell; f++) {
      const y = 1.2 + f * 3.2;
      if (o.tower) {
        if (f === 0) continue;
        for (const side of [1, -1]) {
          P(0, y, (side * d) / 2, w - 1, 1.6, 0.1, C.windowDark, { outline: false });
          b.add(GEO.box, C.windowDark, base.clone().multiply(trs((side * w) / 2, y + 0.8, 0, 0, 0.1, 1.6, d - 1)), { outline: false });
        }
        continue;
      }
      const nWin = Math.max(1, Math.floor(w / 3));
      for (let k = 0; k < nWin; k++) {
        const lx = -w / 2 + (k + 0.5) * (w / nWin);
        if (f === 0 && Math.abs(lx) < 1.6) continue;
        P(lx, y, d / 2, 1.3, f === 0 ? 1.6 : 1.4, 0.1, f === 0 ? C.window : C.windowDark, { outline: false });
        P(lx, y - 0.12, d / 2 + 0.05, 1.5, 0.12, 0.2, trim, { outline: false });
        P(lx, y, -d / 2, 1.2, 1.3, 0.1, C.windowDark, { outline: false });
      }
      const nSide = Math.max(1, Math.floor(d / 3.5));
      for (let k = 0; k < nSide; k++) {
        const lz = -d / 2 + (k + 0.5) * (d / nSide);
        b.add(GEO.box, C.windowDark, base.clone().multiply(trs(w / 2, y + 0.7, lz, 0, 0.1, 1.3, 1.1)), { outline: false });
        b.add(GEO.box, C.windowDark, base.clone().multiply(trs(-w / 2, y + 0.7, lz, 0, 0.1, 1.3, 1.1)), { outline: false });
      }
    }
    if (o.columns) for (let k = -2; k <= 2; k++) if (k || !o.shell) P(k * (w / 5.2), 0, d / 2 + 0.6, 0.6, Math.min(h - 0.4, 7), 0.6, trim);
    // tenda (awning) bergaris
    if (o.awning) {
      const n = 8;
      for (let k = 0; k < n; k++) {
        const lx = -w / 2 + 0.3 + ((k + 0.5) * (w - 0.6)) / n;
        b.add(GEO.box, o.awning[k % 2], base.clone().multiply(trs(lx, 3.05, d / 2 + 0.75, 0, (w - 0.6) / n, 0.12, 1.6, -0.35)), { surf: 'fabric', outline: k === 0 || k === n - 1 });
      }
    }
    // papan nama
    if (o.sign) {
      const sw = Math.min(w - 1, 7.5);
      const sy = o.tower ? 4.4 : Math.min(h - 1.1, o.awning ? 4.3 : 3.6);
      P(0, sy - sw / 8 - 0.12, d / 2 + 0.05, sw + 0.3, sw / 4 + 0.24, 0.2, C.black);
      signs.add(o.sign, base.clone().multiply(trs(0, sy, d / 2 + 0.17)), sw, o.signBg ?? '#2f4858');
    }
    // jejak di peta
    const ww = o.face === 'e' || o.face === 'w' ? d : w;
    const dd = o.face === 'e' || o.face === 'w' ? w : d;
    rect(o.x - ww / 2, o.z - dd / 2, o.x + ww / 2, o.z + dd / 2, o.color, 'building', o.label ?? o.sign);
  };

  // ---------- PUSAT KOTA ----------
  building({ x: -16, z: -16, w: 14, d: 10, h: 9, color: '#e07a5f', face: 's', sign: 'POST OFFICE', signBg: '#28507a', columns: false });
  b.box(-11.5, 0, -10.4, 0.7, 1.1, 0.6, '#d64545', { collide: true });
  b.box(-11.5, 1.1, -10.4, 0.8, 0.2, 0.7, '#b83232');
  building({ x: -38, z: -18, w: 12, d: 12, h: 8, color: '#8fb3d9', face: 's', sign: 'LIBRARY', signBg: '#3b3f6b', columns: true });
  building({ x: 16, z: -15, w: 10, d: 8, h: 6, color: '#f6cf74', face: 's', sign: 'BAKERY', signBg: '#8c3b2a', awning: ['#e63946', '#fdf6e3'] });
  building({ x: 32, z: -15, w: 12, d: 10, h: 6, color: '#79c7a8', face: 's', sign: 'MINIMARKET', signBg: '#1f6f5c', awning: ['#2a9d8f', '#fdf6e3'] });
  building({ x: 24, z: -27.5, w: 34, d: 6, h: 13, color: '#efd9b4', face: 's', door: true, label: 'Apartments' });
  building({ x: -16, z: -28, w: 14, d: 6, h: 11, color: '#c9b6e4', face: 's', label: 'Apartments' });
  building({ x: -42, z: 13, w: 8, d: 8, h: 5, color: '#f4a7b9', face: 'n', sign: 'FLOWER SHOP', signBg: '#a83e6a', awning: ['#f28cb1', '#fff5f8'] });
  for (let k = 0; k < 5; k++) b.cyl(-45 + k * 1.5, 0, 8.2, 0.3, 0.5, '#b5653f', { seg: 6 }), b.sphere(-45 + k * 1.5, 0.75, 8.2, 0.35, ['#e63946', '#f4a261', '#f2a7c1', '#ffd166', '#c77dff'][k], { detail: 0, leaf: 'flower' });
  building({ x: 16, z: 15, w: 10, d: 8, h: 6, color: '#f3f1ea', face: 'n', sign: 'PHARMACY', signBg: '#2e9e5b' });
  b.box(21.4, 3.2, 11, 0.25, 1.4, 0.4, '#2e9e5b');
  b.box(21.4, 3.65, 11, 0.25, 0.4, 1.4, '#2e9e5b');
  building({ x: 32, z: 24, w: 14, d: 10, h: 8, color: '#f0a35e', face: 'n', sign: 'SCHOOL', signBg: '#6b3f1f' });
  building({ x: 10, z: 28, w: 8, d: 8, h: 10, color: '#a9d6e5', face: 'n', label: 'Flats' });
  building({ x: -44, z: 28, w: 8, d: 8, h: 6, color: '#9ccfd8', face: 'n', roof: 'gable', roofColor: '#c8553d', label: 'House' });
  building({ x: -31, z: 30, w: 8, d: 7, h: 6, color: '#f2b880', face: 'n', roof: 'gable', roofColor: '#4f6d7a', label: 'House' });
  // pasar: tenda-tenda
  {
    const cols = ['#e76f51', '#2a9d8f', '#e9c46a', '#f4a261', '#90be6d', '#577590'];
    let i = 0;
    for (const zz of [15, 22]) {
      for (const xx of [-30, -22, -14]) {
        const col = cols[i++ % cols.length];
        for (const [dx, dz] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) b.cyl(xx + dx, 0, zz + dz, 0.07, 2.3, C.woodDark, { seg: 6, collide: true });
        b.add(roofGeo, col, trs(xx, 2.3, zz, 0, 3.8, 0.9, 3.0), { surf: 'fabric' });
        b.box(xx, 0, zz - 0.6, 3.0, 0.9, 1.0, C.wood, { collide: true });
        for (let k = 0; k < 5; k++) b.sphere(xx - 1.2 + k * 0.6, 1.05, zz - 0.6, 0.2, ['#e63946', '#ffb703', '#8ac926', '#fb8500', '#6a4c93'][(k + i) % 5], { detail: 0, outline: false });
      }
    }
    // gapura pasar
    b.box(-27.5, 0, 8.5, 0.6, 4.4, 0.6, C.woodDark, { collide: true });
    b.box(-16.5, 0, 8.5, 0.6, 4.4, 0.6, C.woodDark, { collide: true });
    b.box(-22, 4.2, 8.5, 12, 0.5, 0.8, C.woodDark);
    b.box(-22, 3.2, 8.5, 5.6, 1.0, 0.25, C.black);
    signs.add('MARKET', trs(-22, 3.7, 8.4, Math.PI), 5.2, '#c1440e');
    rect(-33, 12, -11, 26, '#e9c46a', 'building', 'Market');
  }
  // halte bus
  {
    b.box(30, 0, 7.6, 6, 0.1, 2.2, C.stone);
    b.box(27.2, 0, 8.5, 0.12, 2.6, 0.12, C.black, { collide: true });
    b.box(32.8, 0, 8.5, 0.12, 2.6, 0.12, C.black, { collide: true });
    b.box(30, 0, 8.6, 5.8, 2.5, 0.08, '#cfe8ef', { outline: false });
    b.box(30, 2.6, 7.8, 6.4, 0.15, 2.4, '#e9b824');
    bench(30, 8.1, Math.PI);
    b.box(33.6, 0, 6.6, 0.1, 3.2, 0.1, C.black, { collide: true });
    b.box(33.6, 2.6, 6.6, 1.5, 0.45, 0.1, '#1d3557');
    signs.add('BUS STOP', trs(33.6, 2.83, 6.54, Math.PI), 1.4, '#1d3557');
    rect(27, 6.5, 33, 9, '#e9b824', 'building', 'Bus Stop');
  }
  // tong sampah biru besar di belakang perpustakaan + kucing
  b.box(-35.2, 0, -29, 1.6, 1.4, 1.1, '#2b6cb0', { collide: true });
  b.box(-35.2, 1.4, -29, 1.7, 0.15, 1.2, '#1e4e86');
  {
    const cx = -38, cz = -28.6, cat = '#f08a24';
    b.box(cx, 0.2, cz, 0.6, 0.3, 0.3, cat);
    b.box(cx + 0.34, 0.42, cz, 0.28, 0.28, 0.28, cat);
    b.cone(cx + 0.38, 0.7, cz - 0.08, 0.06, 0.12, cat, 4);
    b.cone(cx + 0.38, 0.7, cz + 0.08, 0.06, 0.12, cat, 4);
    b.add(GEO.box, cat, trs(cx - 0.38, 0.5, cz, 0, 0.08, 0.5, 0.08, 0, 0.4), {});
    for (const [lx, lz] of [[-0.2, -0.1], [0.2, -0.1], [-0.2, 0.1], [0.2, 0.1]]) b.box(cx + lx, 0, cz + lz, 0.08, 0.2, 0.08, cat);
    spots.cat = { id: 'cat', x: cx, y: 0, z: cz, r: 3.5, label: 'behind the library' };
  }
  spots.library = { id: 'library', x: -38, y: 0, z: -10, r: 4.5, label: 'Library door' };
  // rambu penunjuk arah di plaza
  {
    const px = 11, pz = -11;
    b.cyl(px, 0, pz, 0.08, 3.6, C.black, { seg: 6, collide: true });
    const arrows: [string, number, number, string][] = [
      ['HARBOR ↓', 0, 3.2, '#3d8fc4'], ['CITY PARK ↑', Math.PI, 2.7, '#4f9d5a'], ['TECH HUB →', -Math.PI / 2, 2.2, '#8a5a44'],
    ];
    for (const [t, ry, y, col] of arrows) {
      b.add(GEO.box, col, trs(px, y, pz, ry, 1.6, 0.42, 0.08).multiply(trs(0.6, 0, 0)), {});
      signs.add(t, trs(px, y, pz, ry).multiply(trs(0.6 * 1.6, 0, 0.05)), 1.6, col);
      signs.add(t, trs(px, y, pz, ry + Math.PI).multiply(trs(-0.6 * 1.6, 0, 0.05)), 1.6, col);
    }
  }

  // ---------- PERUMAHAN BARAT (blok utaranya dipakai stasiun kereta gantung) ----------
  const houseCols = ['#f2b880', '#9ccfd8', '#e5989b', '#b5e48c', '#ffd6a5', '#cdb4db', '#a0c4ff', '#f6bd60'];
  let hc = 0;
  for (const xx of [-70, -84]) {
    for (const [zz, face] of [[12, 'n'], [24, 's']] as [number, Face][]) {
      building({ x: xx, z: zz, w: 9, d: 8, h: 5 + (hc % 3), color: houseCols[hc % houseCols.length], face, roof: 'gable', roofColor: ['#c8553d', '#4f6d7a', '#6d597a'][hc % 3], label: 'House' });
      hc++;
    }
  }
  building({ x: -94, z: 12, w: 8, d: 7, h: 5, color: '#ffcb69', face: 'e', sign: 'NOODLE SHOP', signBg: '#9d0208', awning: ['#d00000', '#fff3e0'] });

  // ---------- PELABUHAN ----------
  b.slab(-100, 100, 60, 67.6, 0, 0.04, C.wood, { outline: false });
  rect(-100, 60, 100, 67.6, C.wood, 'pier');
  for (let x = -96; x <= 96; x += 2.4) b.slab(x, x + 0.08, 60, 67.6, 0.04, 0.05, C.woodDark, { outline: false });
  building({ x: -26, z: 52, w: 10, d: 7, h: 5, color: '#5aa9d6', face: 'n', sign: 'FERRY TICKETS', signBg: '#1d3557' });
  b.box(-23, 0, 48.2, 2.2, 1.1, 0.5, C.white, { collide: true });
  // pasar ikan (los terbuka)
  {
    const x = 22, z = 52, w = 16, d = 10;
    for (const dx of [-w / 2, -w / 6, w / 6, w / 2]) for (const dz of [-d / 2, d / 2]) b.cyl(x + dx, 0, z + dz, 0.18, 4.4, C.white, { seg: 6, collide: true });
    b.add(roofGeo, '#3d8fc4', trs(x, 4.4, z, 0, w + 1.5, 1.8, d + 1.5), {});
    for (const dx of [-4.5, 0, 4.5]) {
      b.box(x + dx, 0, z, 3.2, 0.9, 1.6, C.white, { collide: true });
      b.box(x + dx, 0.9, z, 3.0, 0.15, 1.4, '#a8dadc', { outline: false });
      for (let k = 0; k < 4; k++) b.add(GEO.box, ['#adb5bd', '#e5989b', '#90a4ae', '#ffb4a2'][k], trs(x + dx - 1.1 + k * 0.7, 1.1, z, 0.4, 0.5, 0.12, 0.2), { outline: false });
    }
    b.box(x, 4.0, z - d / 2 - 0.3, 6.6, 1.0, 0.2, C.black);
    signs.add('FISH MARKET', trs(x, 4.5, z - d / 2 - 0.42, Math.PI), 6.2, '#14506e');
    rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2, '#3d8fc4', 'building', 'Fish Market');
  }
  building({ x: 58, z: 53, w: 18, d: 12, h: 8, color: '#c4774f', face: 'n', sign: 'WAREHOUSE', signBg: '#3d2c22', door: false });
  b.box(58, 0, 46.9, 6, 5, 0.2, '#8c6a52', { outline: false });
  // kontainer + peti untuk dipanjat
  const container = (x: number, y: number, z: number, col: string) => {
    b.box(x, y, z, 2.6, 2.6, 6, col, { collide: true });
    for (let k = -2; k <= 2; k++) b.box(x, y + 0.2, z + k * 1.15, 2.7, 2.2, 0.12, col === '#e76f2a' ? '#c95a1c' : '#1f5f8b', { outline: false });
  };
  container(78, 0, 46, '#e76f2a');
  container(78, 2.6, 46, '#2f7fb8');
  container(81, 0, 52, '#e76f2a');
  container(84.5, 0, 46, '#2f7fb8');
  b.box(74.8, 0, 44, 1.2, 1.0, 1.2, C.wood, { collide: true });
  b.box(75.2, 0, 45.4, 1.2, 1.9, 1.2, C.wood, { collide: true });
  rect(76.7, 43, 85.8, 55, '#e76f2a', 'building', 'Containers');
  // pagar dermaga (kecuali di ujung pier)
  const gaps: [number, number][] = [[-34.2, -25.8], [5.8, 12.2], [71.8, 78.2]];
  for (let x = -100; x < 100; x += 2) {
    const mid = x + 1;
    if (gaps.some(([a, bb]) => mid > a && mid < bb)) continue;
    b.box(mid, 0.15, 67.8, 2, 0.08, 0.08, C.white);
    b.box(x + 0.05, 0.15, 67.8, 0.1, 1.0, 0.1, C.white, { collide: true });
    b.box(mid, 1.1, 67.8, 2, 0.1, 0.12, C.white, { collide: true });
  }
  // penghalang di antara dermaga; jalan masuk ke tiap dermaga dibiarkan terbuka
  [-100, ...gaps.flat(), 100].forEach((x0, i, xs) => {
    if (i % 2 === 0) b.addCollider(GEO.box, trs((x0 + xs[i + 1]) / 2, 0.15 + 0.5, 67.8, 0, xs[i + 1] - x0, 1.0, 0.1));
  });
  for (let x = -96; x <= 96; x += 12) if (!gaps.some(([a, bb]) => x > a - 2 && x < bb + 2)) b.cyl(x, 0, 66.5, 0.25, 0.6, C.black, { seg: 6, collide: true });
  for (let x = -90; x <= 90; x += 20) lamp(x, 59);
  for (const x of [-80, -60, -50, 0, 35, 90]) tree(x, 44.5, 1.1, 'palm');
  for (const x of [-70, -45, 30, 70]) bench(x, 61.2, 0);
  // pier kayu
  const pier = (x0: number, x1: number, z1: number, col = C.wood, y = 0.15) => {
    b.slab(x0, x1, 67.6, z1, -0.3, y, col, { collide: true });
    for (let z = 69; z < z1; z += 3) for (const xx of [x0 + 0.3, x1 - 0.3]) b.cyl(xx, -3.5, z, 0.2, 3.4, C.woodDark, { seg: 6 });
    rect(x0, 67.6, x1, z1, col, 'pier');
  };
  pier(-34, -26, 92);
  pier(6, 12, 86);
  pier(72, 78, 88, C.stone, 0.4);
  // tanjakan landai ke dermaga batu yang lebih tinggi (y 0,04 → 0,4)
  b.add(GEO.box, C.stone, trs(75, 0.17, 66.85, 0, 6, 0.1, Math.hypot(1.6, 0.36), -Math.atan2(0.36, 1.6)), { collide: true });
  // mercusuar
  {
    const x = 75, z = 93;
    b.cyl(x, -3, z, 5.5, 3.4, C.stone, { seg: 16, collide: true });
    for (let k = 0; k < 6; k++) b.cyl(x, 0.4 + k * 2.3, z, 2.4 - k * 0.1, 2.3, k % 2 ? C.white : '#d62828', { seg: 16, collide: k === 0 });
    b.addCollider(GEO.cyl10, trs(x, 0.4 + 7, z, 0, 2.3, 14, 2.3));
    b.cyl(x, 14.2, z, 2.6, 0.3, C.black, { seg: 16 });
    b.cyl(x, 14.5, z, 1.4, 1.6, '#ffe8a3', { seg: 10 });
    b.cone(x, 16.1, z, 1.8, 1.6, '#d62828', 10);
    b.box(x, 0.4, z - 2.3, 1.2, 2.2, 0.3, C.door, { outline: false });
    signs.add('LIGHTHOUSE', trs(x, 3.4, z - 2.5, Math.PI), 2.4, '#7a1c1c');
    rect(x - 5.5, z - 5.5, x + 5.5, z + 5.5, '#d62828', 'building', 'Lighthouse');
    spots.lighthouse = { id: 'lighthouse', x, y: 0.4, z: 88.2, r: 4.5, label: 'Lighthouse' };
  }
  // tiang tambat & peti di pelabuhan
  for (const [x, z] of [[-20, 62], [-18, 62.5], [40, 62], [44, 60.5]]) b.box(x, 0, z, 1, 1, 1, C.wood, { collide: true });

  // ---------- KANAL & JEMBATAN ----------
  {
    const canal = new THREE.Mesh(new THREE.PlaneGeometry(196, 7.6, 40, 2).rotateX(-Math.PI / 2), createWaterMaterial('#2f8fa8', '#4fb0c4'));
    canal.position.set(2, -1.5, -46);
    canal.frustumCulled = false;
    group.add(canal);
    const bridges: [number, number, string, string][] = [
      [-62, 4, '#d64545', 'Red Bridge'], [-28, 4, '#3fa34d', 'Green Bridge'], [0, 10, '#9aa0a6', 'Road Bridge'], [52, 4, '#e9b824', 'Yellow Bridge'],
    ];
    for (const [x, w, col, label] of bridges) {
      // permukaannya rata dengan jalan & trotoar di kedua ujung (tanpa undakan)
      if (w > 6) b.slab(x - w / 2, x + w / 2, -52, -42, -0.35, 0.04, C.road, { outline: false }); else b.slab(x - w / 2, x + w / 2, -52, -40, -0.35, 0.05, C.wood);
      b.addCollider(GEO.box, trs(x, -0.2, -46, 0, w, 0.4, 12));
      b.slab(x - w / 2 + 0.4, x + w / 2 - 0.4, -49, -43, -1.6, 0, C.stone, { outline: false });
      for (const side of [-1, 1]) {
        const rx = x + (side * w) / 2;
        b.slab(rx - 0.12, rx + 0.12, -52, -40, 1.0, 1.15, col, { collide: true });
        for (let z = -51.5; z <= -40.5; z += 1.5) b.box(rx, 0, z, 0.14, 1.05, 0.14, col);
        b.addCollider(GEO.box, trs(rx, 0.6, -46, 0, 0.25, 1.2, 12));
        b.box(rx, 0, -52, 0.45, 1.5, 0.45, col);
        b.box(rx, 0, -40, 0.45, 1.5, 0.45, col);
      }
      rect(x - w / 2, -52, x + w / 2, -40, col, 'pier', label);
    }
    // pagar kanal (dengan celah di jembatan)
    for (const zEdge of [-41.8, -49.8]) {
      for (let x = -97; x < 99; x += 2) {
        if (bridges.some(([bx, w]) => Math.abs(x + 1 - bx) < w / 2 + 1.2)) continue;
        if (x < FLY.x0 + 10) continue; // putaran & kaki jalan layang (punya pembatas sendiri)
        b.box(x + 1, 0.12, zEdge, 2, 0.08, 0.08, C.black, { outline: false });
        b.box(x + 1, 0.9, zEdge, 2, 0.08, 0.08, C.black, { outline: false });
        b.box(x, 0.12, zEdge, 0.08, 0.9, 0.08, C.black, { outline: false });
        b.addCollider(GEO.box, trs(x + 1, 0.6, zEdge, 0, 2, 1.2, 0.2));
      }
    }
  }

  // ---------- SUNGAI HUTAN (lanjutan kanal ke utara) ----------
  {
    // pagar di ujung barat kanal & dinding muara
    for (const [x, z0, z1] of [[-96.2, -51.8, -42.2], [-87.8, -51.8, -50.9]] as number[][]) {
      for (let z = z0; z < z1 - 0.1; z += 2) {
        const z2 = Math.min(z + 2, z1);
        b.box(x, 0.12, (z + z2) / 2, 0.08, 0.08, z2 - z, C.black, { outline: false });
        b.box(x, 0.9, (z + z2) / 2, 0.08, 0.08, z2 - z, C.black, { outline: false });
        b.box(x, 0.12, z, 0.08, 0.9, 0.08, C.black, { outline: false });
      }
      b.addCollider(GEO.box, trs(x, 0.6, (z0 + z1) / 2, 0, 0.2, 1.2, z1 - z0));
    }
    // permukaan air mengikuti alur
    const pos: number[] = [];
    const idx: number[] = [];
    let row = 0;
    for (let z = RIVER.z0 + 0.4; z >= RIVER.z1 - 1; z -= 1) {
      const c = riverCenter(z), hw = riverHalf(z) + 1.0;
      pos.push(c - hw, 0, z, c + hw, 0, z);
      if (row > 0) { const a = (row - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } // menghadap ke atas
      row++;
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rg.setIndex(idx);
    rg.computeVertexNormals();
    const river = new THREE.Mesh(rg, createWaterMaterial('#2f8fa8', '#4fb0c4'));
    river.position.y = -1.5;
    river.frustumCulled = false;
    group.add(river);
    for (let z = -50; z > -100; z -= 5) {
      const c = riverCenter(z - 2.5), hw = riverHalf(z - 2.5);
      rect(c - hw, z - 5, c + hw, z, '#5fb0cc', 'water', z === -70 ? 'Forest River' : undefined);
    }
    // gorong-gorong di tepi utara peta
    {
      const c = riverCenter(-100);
      b.slab(-100, -84, -100.8, -99.6, -3, 1.0, C.stone, { collide: true });
      b.box(c, -2.0, -99.55, riverHalf(-100) * 2 - 0.6, 2.4, 0.08, '#1d1a22', { outline: false });
      b.slab(-100, -84, -99.9, -99.6, 1.0, 1.25, C.stoneDark);
    }
    // jembatan kayu ke gerbang Sekolah (z -83…-77)
    {
      const z0 = -83, z1 = -77, xa = -100.6, xb = -87.4;
      b.slab(xa, xb, z0, z1, -0.12, 0.18, C.wood, { collide: true });
      for (let x = xa + 0.6; x < xb; x += 0.9) b.slab(x - 0.04, x + 0.04, z0, z1, 0.18, 0.19, C.woodDark, { outline: false });
      for (const zz of [z0 + 0.1, z1 - 0.1]) {
        b.slab(xa + 0.6, xb - 0.4, zz - 0.07, zz + 0.07, 1.0, 1.12, C.woodDark);
        for (let x = xa + 0.8; x <= xb - 0.3; x += 2.2) b.box(x, 0.18, zz, 0.14, 0.9, 0.14, C.woodDark);
        b.addCollider(GEO.box, trs((xa + xb) / 2, 0.7, zz, 0, xb - xa - 1, 1.2, 0.2));
      }
      rect(xa, z0, xb, z1, C.wood, 'pier', 'School Bridge');
    }
  }

  // ---------- TAMAN BUKIT ----------
  {
    // gazebo puncak
    const gx = HILL.x, gz = HILL.z, gy = terrainHeight(gx, gz);
    b.cyl(gx, gy - 0.6, gz, 4.2, 0.9, C.stone, { seg: 10, collide: true });
    for (let k = 1; k <= 4; k++) b.cyl(gx, gy - 1.9, gz, 4.2 + k * 0.42, 2.2 - k * 0.24, k % 2 ? C.stoneDark : C.stone, { seg: 10 }); // anak tangga keliling
    b.addCollider(new THREE.CylinderGeometry(4.15, 7.15, 2.5, 20), trs(gx, gy - 0.95, gz)); // bidang miring supaya bisa dinaiki tanpa melompat
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      b.cyl(gx + Math.cos(a) * 3.4, gy + 0.3, gz + Math.sin(a) * 3.4, 0.16, 2.8, C.white, { seg: 6, collide: true });
    }
    b.cone(gx, gy + 3.0, gz, 4.8, 2.3, '#c8553d', 6);
    b.sphere(gx, gy + 5.4, gz, 0.25, '#e9c46a', { detail: 0 });
    spots.gazebo = { id: 'gazebo', x: gx, y: gy + 0.3, z: gz, r: 3, label: 'Hilltop gazebo' };
    rect(gx - 4.5, gz - 4.5, gx + 4.5, gz + 4.5, '#c8553d', 'building', 'Gazebo');
    // kolam
    const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 0.6, 28).rotateX(-Math.PI / 2), createWaterMaterial('#3c9fb5', '#6cc5d4'));
    pond.position.set(POND.x, -0.5, POND.z);
    group.add(pond);
    rect(POND.x - POND.r, POND.z - POND.r, POND.x + POND.r, POND.z + POND.r, '#6cc5d4', 'water', 'Pond');
    // jembatan kayu di kolam
    b.slab(POND.x - 11, POND.x + 11, POND.z - 1.2, POND.z + 1.2, -0.3, 0.3, C.wood, { collide: true });
    for (const side of [-1, 1]) {
      b.slab(POND.x - 10, POND.x + 10, POND.z + side * 1.2 - 0.08, POND.z + side * 1.2 + 0.08, 1.0, 1.1, C.woodDark);
      for (let x = -10; x <= 10; x += 2.5) b.box(POND.x + x, 0.3, POND.z + side * 1.2, 0.12, 0.75, 0.12, C.woodDark);
      b.addCollider(GEO.box, trs(POND.x, 0.8, POND.z + side * 1.2, 0, 20, 1.0, 0.2));
    }
    // pohon beringin raksasa
    const bx = -86, bz = -60, by = terrainHeight(bx, bz);
    b.cyl(bx, by - 0.3, bz, 1.4, 6, C.trunk, { surf: 'bark', seg: 10, collide: true });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      b.sphere(bx + Math.cos(a) * 4.2, by + 7 + rr(-0.5, 1), bz + Math.sin(a) * 4.2, rr(2.8, 3.6), [C.leaf1, C.leaf2][k % 2], { detail: 0 });
      b.cyl(bx + Math.cos(a) * 4.5, by - 0.2, bz + Math.sin(a) * 4.5, 0.07, 5.5, '#6b4a33', { seg: 6, outline: false });
    }
    b.sphere(bx, by + 9.5, bz, 4.2, C.leaf3, { detail: 0 });
    rect(bx - 6, bz - 6, bx + 6, bz + 6, C.leaf2, 'grass', 'Banyan Tree');
    // bangku taman
    bench(-30.6, -74, Math.PI / 2, 'yoga');
    bench(-80, -53.5, Math.PI, undefined, C.woodDark);
    // easel pelukis
    {
      const ex = -10.5, ez = -64;
      b.add(GEO.box, C.woodDark, trs(ex, 0.8, ez, 0.4, 0.08, 1.7, 0.08, 0.15), {});
      b.add(GEO.box, C.woodDark, trs(ex + 0.5, 0.8, ez - 0.2, 0.4, 0.08, 1.7, 0.08, -0.15), {});
      b.add(GEO.box, C.white, trs(ex + 0.25, 1.3, ez - 0.05, 0.4, 0.9, 0.7, 0.05, 0.12), {});
      b.add(GEO.box, '#5aa9d6', trs(ex + 0.25, 1.3, ez - 0.02, 0.4, 0.6, 0.35, 0.04, 0.12), { outline: false });
    }
    // papan taman
    b.box(-24, 0, -55.2, 0.15, 2.6, 0.15, C.woodDark, { collide: true });
    b.box(-24, 2.0, -55.2, 3.2, 0.9, 0.15, '#2d6a4f');
    signs.add('CITY PARK', trs(-24, 2.45, -55.1), 3.0, '#2d6a4f');
    // bunga
    for (let k = 0; k < 60; k++) {
      const x = rr(-46, -8), z = rr(-60, -53);
      if (Math.abs(x + 28) < 4 || distToPath(x, z) < 2) continue;
      b.sphere(x, terrainHeight(x, z) + 0.2, z, 0.18, ['#e63946', '#ffd166', '#f2a7c1', '#ffffff', '#c77dff'][k % 5], { detail: 0, outline: false, leaf: 'flower' });
    }
    // pepohonan
    let placed = 0;
    for (let k = 0; k < 400 && placed < 70; k++) {
      const x = rr(-97, -3), z = rr(-97, -55);
      if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 3.5) continue;
      if (distToPath(x, z) < 3) continue;
      if (riverDist(x, z) < 3.5 || (x < -84 && z > -86 && z < -74)) continue;
      if (Math.hypot(x - HILL.x, z - HILL.z) < 8) continue;
      if (Math.hypot(x - bx, z - bz) < 9) continue;
      if (Math.abs(x + 28) < 5 && z > -66) continue;
      if (Math.abs(x + 62) < 4 && z > -60) continue;
      if (Math.abs(x + 10) < 4 && Math.abs(z + 63) < 4) continue;
      if (Math.abs(x + 51) < 3 && Math.abs(z + 73) < 3) continue;
      tree(Math.min(x, -7), z, rr(0.8, 1.25), rnd() < 0.3 ? 'pine' : 'round'); // dahannya tidak boleh menjorok ke Park Road
      placed++;
    }
  }

  // ---------- DISTRIK KAFE & KANTOR ----------
  building({ x: 62, z: -9.3, w: 10, d: 8, h: 5, color: '#8a5a44', face: 'w', sign: 'KOPI CORNER', signBg: '#3b2418', awning: ['#e9c46a', '#8a5a44'], trim: '#f1e3c8', shell: true });
  for (const [x, z, col] of [[54.5, -11, '#e76f51'], [54.5, -6, '#2a9d8f'], [54.5, -15.6, '#e9c46a']] as [number, number, string][]) {
    b.addCollider(GEO.cyl10, trs(x, 0.375, z, 0, 0.6, 0.75, 0.6));
    outdoor(x, z, (add) => { add(GEO.cyl10, C.white, trs(x, 0.375, z, 0, 0.6, 0.75, 0.6)); add(GEO.cyl6, C.black, trs(x, 1.55, z, 0, 0.05, 1.6, 0.05)); add(GEO.cone8, col, trs(x, 2.5, z, 0, 1.6, 0.6, 1.6)); },
      (add) => { const k = new Maker(add, trs(x, 0, z)); roundTable(k, 0.6, 0.76, C.white); parasol(k, 2.2, 1.6, 0.6, col, 0.76); });
  }
  building({ x: 82, z: -12, w: 14, d: 14, h: 28, color: '#5a7fb5', face: 'w', sign: 'TECH HUB', signBg: '#14213d', tower: true, shell: true });
  building({ x: 68, z: 18, w: 14, d: 12, h: 12, color: '#d9d3c7', face: 'w', sign: 'CITY BANK', signBg: '#264653', columns: true, shell: true });
  building({ x: 88, z: 22, w: 12, d: 10, h: 10, color: '#d1495b', face: 's', sign: 'CINEMA', signBg: '#2b2d42' });
  building({ x: 66, z: -26, w: 12, d: 8, h: 18, color: '#9fb4c7', face: 'n', tower: true, label: 'Office' });
  building({ x: 92, z: -26, w: 10, d: 8, h: 22, color: '#b8c4a8', face: 'n', tower: true, label: 'Office' });
  building({ x: 92, z: 11, w: 10, d: 10, h: 16, color: '#e0c9a6', face: 'w', sign: 'GRAND HOTEL', signBg: '#7a1c1c', tower: true, label: 'Hotel', shell: true });
  for (const z of [-20, 8, 30]) tree(55, z, 0.9);
  // Balai kota + tangga
  {
    building({ x: 50, z: -80, w: 24, d: 14, h: 11, color: '#f1ece0', face: 's', sign: 'CITY HALL', signBg: '#6b4226', columns: true, trim: '#d9cbb0' });
    b.sphere(50, 11, -80, 4, '#7fb7be', { sy: 0.8 });
    b.slab(37, 63, -73, -69.5, 0, 1.5, C.pave, { collide: true });
    for (let k = 0; k < 4; k++) b.slab(37, 63, -69.5 + k * 0.9, -68.6 + k * 0.9, 0, 1.5 - (k + 1) * 0.3, C.stone);
    // collider landai tak terlihat di atas tangga
    const ramp = new THREE.PlaneGeometry(26, Math.hypot(4.5, 1.5)).rotateX(-Math.PI / 2 + Math.atan2(1.5, 4.5));
    b.addCollider(ramp, trs(50, 0.75, -67.25));
    b.cyl(50, 0, -56, 1.6, 1.2, C.stone, { seg: 10, collide: true });
    b.cyl(50, 1.2, -56, 0.5, 3.2, '#b08d57', { seg: 6 });
    b.sphere(50, 4.8, -56, 0.8, '#b08d57', { detail: 0 });
    for (const x of [40, 60]) tree(x, -60, 1);
  }
  building({ x: 84, z: -84, w: 14, d: 12, h: 9, color: '#c9a97c', face: 's', sign: 'MUSEUM', signBg: '#4a3728', columns: true });
  building({ x: 84, z: -60, w: 12, d: 10, h: 8, color: '#7fb7be', face: 's', sign: 'CO-WORKING', signBg: '#1b4965', shell: true });
  // lapangan basket
  {
    b.slab(14, 30, -92, -68, 0, 0.04, '#e08e45', { outline: false });
    b.slab(15, 29, -91, -69, 0.04, 0.05, '#2f9e6e', { outline: false });
    for (const z of [-90, -70]) {
      b.cyl(22, 0, z, 0.12, 3.2, C.black, { seg: 6, collide: true });
      b.box(22, 3.0, z + (z < -80 ? 0.3 : -0.3), 1.6, 1.0, 0.1, C.white);
    }
    rect(14, -92, 30, -68, '#e08e45', 'grass', 'Court');
  }
  for (const [x, z] of [[10, -60], [34, -60], [62.5, -89.5], [97, -70], [9, -88]]) tree(x, z, 1.1);
  bin(56.5, -13);
  bin(10.1, -12.6, '#2b6cb0');

  // ================= TANGGA (helper) =================
  // Anak tangga visual + collider landai (agar kapsul pemain mulus naik/turun)
  // + dinding samping tak terlihat. (x,z) = kaki tangga, dir = arah naik.
  const quadCollider = (pts: number[][]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    b.addCollider(g, new THREE.Matrix4());
  };
  const stairs = (x: number, z: number, dir: 'x+' | 'x-' | 'z+' | 'z-', width: number, y0: number, rise: number, run: number, color = C.stone, rails = true) => {
    const n = Math.max(2, Math.round(rise / 0.25));
    const tread = run / n, h = rise / n;
    const ux = dir === 'x+' ? 1 : dir === 'x-' ? -1 : 0, uz = dir === 'z+' ? 1 : dir === 'z-' ? -1 : 0;
    const px = uz !== 0 ? 1 : 0, pz = ux !== 0 ? 1 : 0; // arah melintang
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5) * tread, top = y0 + (i + 1) * h;
      const sw = ux ? tread + 0.02 : width, sd = ux ? width : tread + 0.02;
      b.box(x + ux * c, y0, z + uz * c, sw, top - y0, sd, i % 2 ? color : '#b9b3a4', { outline: i === n - 1 });
    }
    const hw = width / 2, e = h / 2;
    const P = (along: number, side: number, y: number) => [x + ux * along + px * side, y, z + uz * along + pz * side];
    quadCollider([P(-0.2, -hw, y0 + e * 0.5), P(-0.2, hw, y0 + e * 0.5), P(run, hw, y0 + rise + e), P(run, -hw, y0 + rise + e)]);
    for (const sd of [-hw, hw]) {
      quadCollider([P(0, sd, y0 - 0.5), P(run, sd, y0 - 0.5), P(run, sd, y0 + rise + 1.4), P(0, sd, y0 + 1.4)]);
      if (rails) {
        // tiang & pegangan tangan miring
        for (let k = 0; k <= 3; k++) {
          const a = (k / 3) * run, y = y0 + (a / run) * rise;
          b.box(x + ux * a + px * sd, y, z + uz * a + pz * sd, 0.08, 1.0, 0.08, C.black, { outline: false });
        }
        const len = Math.hypot(run, rise), ang = Math.atan2(rise, run);
        const mx = x + ux * run / 2 + px * sd, mz = z + uz * run / 2 + pz * sd, my = y0 + rise / 2 + 1.0;
        const tilt = (ux || uz) > 0 ? ang : -ang;
        if (ux) b.add(GEO.box, C.black, trs(mx, my, mz, 0, len, 0.07, 0.07, 0, tilt), { outline: false });
        else b.add(GEO.box, C.black, trs(mx, my, mz, 0, 0.07, 0.07, len, -tilt, 0), { outline: false });
      }
    }
  };

  // ================= JEMBATAN PENYEBERANGAN (Main Street) =================
  {
    const X = -30, Y = 5.3, W2 = 1.3, Z0 = -8.6, Z1 = 8.6;
    b.slab(X - W2, X + W2, Z0, Z1, Y - 0.35, Y, '#c9c3b5', { collide: true });
    b.slab(X - W2, X + W2, Z0, Z1, Y - 0.45, Y - 0.35, '#7f8a94');
    for (const zz of [Z0 + 0.6, Z1 - 0.6, -5.2, 5.2]) for (const xx of [X - W2 + 0.25, X + W2 - 0.25]) b.cyl(xx, 0, zz, 0.18, Y - 0.45, '#8d97a0', { seg: 6, collide: true });
    // pagar pengaman di kedua sisi (sisi barat terbuka di ujung selatan untuk tangga)
    const rail = (xx: number, za: number, zb: number) => {
      b.slab(xx - 0.05, xx + 0.05, za, zb, Y + 1.0, Y + 1.1, '#2f6e8f');
      for (let zz = za; zz <= zb + 0.01; zz += 1.2) b.box(xx, Y, zz, 0.08, 1.0, 0.08, '#2f6e8f', { outline: false });
      b.slab(xx - 0.03, xx + 0.03, za, zb, Y + 0.45, Y + 0.5, '#2f6e8f', { outline: false });
      b.addCollider(GEO.box, trs(xx, Y + 0.6, (za + zb) / 2, 0, 0.12, 1.2, zb - za));
    };
    rail(X + W2, Z0, Z1);
    rail(X - W2, Z0, 6.3);
    b.addCollider(GEO.box, trs(X, Y + 0.6, Z1, 0, W2 * 2, 1.2, 0.12)); // ujung selatan tertutup
    b.slab(X - W2, X + W2, Z1 - 0.05, Z1 + 0.05, Y + 1.0, Y + 1.1, '#2f6e8f');
    // atap ringan
    for (const zz of [Z0 + 0.6, 0, Z1 - 0.6]) for (const xx of [X - W2 + 0.1, X + W2 - 0.1]) b.box(xx, Y, zz, 0.1, 2.6, 0.1, C.metal, { outline: false });
    b.slab(X - W2 - 0.3, X + W2 + 0.3, Z0 - 0.3, Z1 + 0.3, Y + 2.6, Y + 2.72, '#3d7ea6');
    // papan nama di sisi jembatan
    for (const [xx, ry] of [[X + W2 + 0.08, Math.PI / 2], [X - W2 - 0.08, -Math.PI / 2]] as [number, number][]) {
      b.add(GEO.box, '#1d3557', trs(xx, Y - 0.15, 0, ry, 5.4, 0.9, 0.08), {});
      signs.add('MAIN STREET', trs(xx + (ry > 0 ? 0.05 : -0.05), Y - 0.15 + 0.45, 0, ry), 5, '#1d3557');
    }
    // tangga utara & selatan (lurus mengikuti jembatan)
    stairs(X, Z0 - 9.4, 'z+', W2 * 2 - 0.1, 0, Y, 9.4, C.stone);
    // tangga selatan berbelok ke barat (pasar ada di selatan)
    stairs(X - W2 - 9.4, 7.5, 'x+', 2.1, 0, Y, 9.4, C.stone);
    rect(X - W2, Z0 - 9.4, X + W2, Z1, '#2f6e8f', 'pier', 'Footbridge');
    rect(X - W2 - 9.4, 6.45, X - W2, 8.55, '#2f6e8f', 'pier');
  }

  // ================= KAMPUNG WARGA (timur) =================
  {
    const K0 = 100, K1 = 152, KZ0 = -42, KZ1 = 67.6;
    const gangCol = '#cdc3ad';
    b.slab(K0, K1, KZ0, KZ1, -6, 0, gangCol, { collide: true, outline: false });
    rect(K0, KZ0, K1, KZ1, gangCol, 'plaza');
    b.slab(K0, K1, 67.6, 68.1, -5, 0.15, C.stone, { collide: true });
    // tembok keliling kampung
    // tembok keliling (celah di x 124.4–127.6 = gerbang ke Taman Ria)
    for (const [x0, z0, x1, z1] of [[K0, KZ0, 124.4, KZ0 + 0.4], [127.6, KZ0, K1, KZ0 + 0.4], [K1 - 0.4, KZ0, K1, KZ1]] as number[][]) b.slab(x0, x1, z0, z1, 0, 2.2, '#d9b38c', { collide: true });
    for (const gx of [124.1, 127.9]) { b.box(gx, 0, KZ0 + 0.2, 0.7, 3.2, 0.7, '#f15bb5', { collide: true }); b.sphere(gx, 3.5, KZ0 + 0.2, 0.4, '#e9c46a'); }
    for (let z = -38; z < 66; z += 7) tree(156, z + rr(-1, 1), rr(1, 1.4), rnd() > 0.5 ? 'round' : 'palm');

    // gapura masuk: di utara jalan layang, supaya tidak terhalang tiangnya
    {
      const gx = 101.5, gc = -7;
      for (const gz of [gc - 2.7, gc + 2.7]) {
        b.box(gx, 0, gz, 1.0, 4.6, 1.0, '#f1e3c8', { collide: true });
        b.box(gx, 4.6, gz, 1.3, 0.4, 1.3, '#c8553d');
      }
      b.box(gx, 4.0, gc, 0.6, 0.9, 5.8, '#c8553d');
      signs.add('KAMPUNG WARGA', trs(gx - 0.32, 4.45, gc, -Math.PI / 2), 4.6, '#7a2e1f');
      signs.add('KAMPUNG WARGA', trs(gx + 0.32, 4.45, gc, Math.PI / 2), 4.6, '#7a2e1f');
    }

    // ---- teras atas (dataran tinggi) + tangga naik ----
    const TX0 = 132, TX1 = 151.6, TZ0 = 47, TZ1 = 67.6, TY = 3.4;
    b.slab(TX0, TX1, TZ0, TZ1, 0, TY, '#cdbf9f', { collide: true });
    // pagar teras dengan bukaan untuk dua tangga (x 138.8–141.2 dan z 58.9–61.1)
    b.slab(TX0 - 0.1, 138.8, TZ0 - 0.1, TZ0 + 0.3, TY, TY + 0.9, '#d9b38c', { collide: true });
    b.slab(141.2, TX1, TZ0 - 0.1, TZ0 + 0.3, TY, TY + 0.9, '#d9b38c', { collide: true });
    b.slab(TX0 - 0.1, TX0 + 0.3, TZ0, 58.9, TY, TY + 0.9, '#d9b38c', { collide: true });
    b.slab(TX0 - 0.1, TX0 + 0.3, 61.1, TZ1, TY, TY + 0.9, '#d9b38c', { collide: true });
    rect(TX0, TZ0, TX1, TZ1, '#cdbf9f', 'plaza', 'Upper Terrace');
    stairs(140, TZ0 - 7.4, 'z+', 2.2, 0, TY, 7.4, '#c2b8a3');
    // bukaan di pagar teras untuk tangga
    stairs(TX0 - 6.6, 60, 'x+', 2.0, 0, TY, 6.6, '#c2b8a3');

    // ---- rumah-rumah rapat dengan gang sempit ----
    const kCols = ['#f2d0a4', '#e9c46a', '#a8dadc', '#f4a7b9', '#b5e48c', '#ffd6a5', '#cdb4db', '#f6bd60', '#e5989b', '#9ccfd8', '#ffe8d6', '#d4a373'];
    const roofs = ['#c8553d', '#a44a3f', '#4f6d7a', '#6d597a', '#8d6e63'];
    const free = (x0: number, z0: number, x1: number, z1: number) => {
      // area yang harus tetap kosong (gang lebar, tangga, lapangan, teras)
      const keep: number[][] = [
        [K0, -2.2, K1, 2.2],            // gang utama (lanjutan Main Street)
        [K0, 35, K1, 41],               // gang laut
        [124.4, KZ0, 127.6, KZ1],       // gang utara-selatan
        [137.8, 36, 142.2, 47.2],       // kaki tangga teras
        [118, 14, 124, 26],             // lapangan kecil
        [124.5, 56, 132, 63.5],         // tangga samping teras
        [K0, -6, 106, 6], [K0, 30, 106, 46], // jalan masuk
        [109.4, -10, 116.6, -2.6],       // warung + Bu Imah
        [118.8, 2.8, 123.4, 7.8],        // pos ronda + Mbah Darmo
        [127.2, 22.2, 134.8, 29.8],      // musala
      ];
      return !keep.some(([a, c, bb, d]) => x0 < bb && x1 > a && z0 < d && z1 > c);
    };
    let hcol = 0;
    const house = (x: number, z: number, w: number, d: number, face: Face, y = 0) => {
      const fw = face === 'e' || face === 'w' ? d : w, fd = face === 'e' || face === 'w' ? w : d;
      // di bawah jalan layang: rumah satu lantai; baris paling utara di bawah ruas Canal Road dikosongkan.
      // Angka acaknya tetap dipakai supaya rumah & pohon lain tidak bergeser.
      const low = !y && underEast(x - fw / 2, z - fd / 2, x + fw / 2, z + fd / 2), empty = low && z < -35;
      const h = rr(3.2, 3.8) + (rnd() > 0.72 && !low ? 2.8 : 0);
      const gable = rnd() > 0.35;
      if (!empty) building({ x, y, z, w, d, h, color: kCols[hcol % kCols.length], face, roof: gable ? 'gable' : 'flat', roofColor: roofs[hcol % roofs.length], trim: '#f6f3ea', label: 'House' });
      hcol++;
      // pot tanaman di depan pintu
      const fx = face === 'e' ? 1 : face === 'w' ? -1 : 0, fz = face === 's' ? 1 : face === 'n' ? -1 : 0;
      if (rnd() > 0.45) {
        const sx = fx ? 0 : 1.3, sz = fz ? 0 : 1.3;
        const off = (face === 'e' || face === 'w') ? w / 2 : d / 2;
        const px = x + fx * (off + 0.35) + sx, pz = z + fz * (off + 0.35) + sz;
        if (empty) { rnd(); return; }
        b.cyl(px, y, pz, 0.22, 0.35, '#b5653e', { seg: 6 });
        b.sphere(px, y + 0.55, pz, 0.3, rnd() > 0.5 ? C.leaf1 : C.leaf3, { detail: 0, outline: false });
      }
    };
    // blok rumah: kolom tetap dengan gang sempit 1.4–1.6 m di antaranya
    const cols: [number, number][] = [[106.6, 111.6], [113.1, 118.1], [119.6, 124.2], [127.8, 132.6], [134.1, 138.9], [140.4, 145.2], [146.7, 151.4]];
    for (const [x0, x1] of cols) {
      for (let z = KZ0 + 1.6; z < KZ1 - 1; ) {
        const d = rr(4.6, 5.6);
        const z0 = z, z1 = z + d;
        const onTerrace = x0 >= TX0 + 0.6 && z0 >= TZ0 + 0.6;
        if (z1 < KZ1 - 0.6 && (free(x0 - 0.2, z0 - 0.2, x1 + 0.2, z1 + 0.2) || onTerrace)) {
          if (!(!onTerrace && x1 > TX0 - 0.2 && z1 > TZ0 - 0.2)) {
            const cz = (z0 + z1) / 2;
            const face: Face = Math.abs(cz) < 6 ? (cz < 0 ? 's' : 'n') : (rnd() > 0.5 ? 'e' : 'w');
            const w = x1 - x0;
            const ww = face === 'e' || face === 'w' ? d : w, dd = face === 'e' || face === 'w' ? w : d;
            house((x0 + x1) / 2, cz, ww, dd, face, onTerrace ? TY : 0);
          }
        }
        z = z1 + rr(1.4, 1.7);
      }
    }

    // ---- warung, pos ronda, musala kecil, lapangan ----
    building({ x: 113, z: -7.2, w: 6, d: 4.6, h: 3.4, color: '#ffcb69', face: 's', sign: 'WARUNG', signBg: '#2a9d8f', awning: ['#2a9d8f', '#fdf6e3'], label: 'Warung' });
    {
      // pos ronda (gardu jaga terbuka)
      const px = 121, pz = 4.6;
      b.slab(px - 1.6, px + 1.6, pz - 1.2, pz + 1.2, 0, 0.6, C.wood, { collide: true });
      for (const [dx, dz] of [[-1.5, -1.1], [1.5, -1.1], [-1.5, 1.1], [1.5, 1.1]]) b.box(px + dx, 0.6, pz + dz, 0.15, 2.1, 0.15, C.woodDark, { collide: true });
      b.add(roofGeo, '#a44a3f', trs(px, 2.7, pz, 0, 3.6, 1.1, 2.8), {});
      b.add(GEO.cyl10, '#8a5a3c', trs(px + 1.3, 1.9, pz - 1.1, 0, 0.18, 0.5, 0.18, Math.PI / 2), {});
      signs.add('POS RONDA', trs(px, 2.25, pz - 1.25, Math.PI), 2.4, '#6b3f1f');
      rect(px - 1.6, pz - 1.2, px + 1.6, pz + 1.2, C.wood, 'building', 'Pos Ronda');
    }
    building({ x: 131, z: 26, w: 7, d: 7, h: 4.2, color: '#f6f3ea', face: 'w', sign: 'MUSALA', signBg: '#2d6a4f', trim: '#2d6a4f', label: 'Musala' });
    b.sphere(131, 4.6, 26, 2.2, '#52b788', { sy: 0.75 });
    {
      // lapangan kecil + tandon air
      b.slab(118.4, 123.6, 14.4, 25.6, 0, 0.04, '#b7c99a', { outline: false });
      rect(118.4, 14.4, 123.6, 25.6, '#b7c99a', 'grass', 'Lapangan');
      for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) b.box(122.4 + dx, 0, 24 + dz, 0.15, 4.5, 0.15, C.metal, { collide: true });
      b.cyl(122.4, 4.5, 24, 1.2, 1.6, '#2b6cb0', { seg: 10 });
      tree(119.5, 16, 1.0);
      bench(120.8, 18.8, Math.PI / 2);
    }
    spots.water_tower = { id: 'water_tower', x: 121.6, y: 0, z: 22.4, r: 4, label: 'Water tower (small field)' };
    // jemuran melintang gang & tiang listrik
    for (const [x, z0, z1] of [[125.5, -14, -10], [125.5, 30, 33], [125.5, 50, 53]] as number[][]) {
      b.box(x - 1.3, 0, z0, 0.08, 2.9, 0.08, C.woodDark, { outline: false });
      b.box(x + 1.3, 0, z0, 0.08, 2.9, 0.08, C.woodDark, { outline: false });
      b.box(x, 2.8, z0, 2.6, 0.03, 0.03, C.black, { outline: false });
      for (let k = 0; k < 4; k++) b.box(x - 0.9 + k * 0.6, 2.25, z0, 0.42, 0.55, 0.04, ['#e63946', '#f1faee', '#457b9d', '#ffb703'][k], { outline: false });
      void z1;
    }
    for (let x = 108; x < 150; x += 12) {
      b.cyl(x, 0, 1.9, 0.12, 6.5, '#8d8a84', { seg: 6, collide: true });
      b.box(x, 6.2, 1.9, 1.2, 0.1, 0.1, '#5c5a55', { outline: false });
      if (x + 12 < 150) b.box(x + 6, 6.0, 1.9, 12, 0.03, 0.03, C.black, { outline: false });
    }
    for (const [x, z] of [[114, 1.9], [146, -1.9], [126, 44], [116, 39.5]]) lamp(x, z);
    for (const [x, z] of [[104.5, 12], [104.5, 28], [104.5, -20]]) tree(x, z, 0.9);
  }

  // ================= TAMAN RIA (sudut timur laut) =================
  const funfair = buildFunfair({ b, group, signs, rect, stairs, tree, lamp, bench: (x, z, ry) => bench(x, z, ry) });
  animated.push(funfair.update);

  // ================= SEKOLAH, KEBUN BINATANG, TAMAN BUNGA (sisi barat) & KERETA GANTUNG =================
  const ctx = { b, group, signs, spots, rect, road, building, stairs, tree, lamp, bench: (x: number, z: number, ry: number) => bench(x, z, ry) };
  buildSchool(ctx);
  const zoo = buildZoo(ctx), garden = buildGarden(ctx), cable = buildCableCar(ctx);
  const snow = buildSnow(ctx); // Pegunungan Salju, di balik gerbang barat
  animated.push(zoo.update, garden.update, cable.update, snow.update);
  buildFlyover(ctx);
  buildViaducts(ctx);
  buildSignals(ctx);
  buildCrossings(ctx); // zebra cross & tiang lampu penyeberangan (nyalanya di game/traffic.ts)
  const interiors = buildInteriors(ctx, { kopi: '#8a5a44', tech: '#5a7fb5', bank: '#d9d3c7', hotel: '#e0c9a6', cowork: '#7fb7be' });
  buildTunnelGates(ctx);
  const tunnel = buildTunnel(ctx);
  const seaworld = buildSeaWorld(ctx);
  // tembok batas sekolah–kebun binatang (gerbang di x -127.6…-124.4)
  for (const [x0, x1] of [[-152, -128.6], [-123.4, -100]]) b.slab(x0, x1, -43.2, -42.8, 0, 1.6, '#d9b38c', { collide: true });

  // ---------- BATAS PETA ----------
  for (let z = -96; z < 60; z += 7) {
    if (z > -52 && z < -40) continue;
    // celah ke Sekolah (z -84…-76) dan ke Kebun Binatang & Taman Bunga (Main Street & Sea Road)
    if (!(z > -88 && z < -72) && !(z > -12 && z < 10) && !(z > 28 && z < 48) && z < 47 && riverDist(-97.5, z) > 2.5) tree(-97.5, z + rr(-1, 1), rr(0.9, 1.3), z < -50 ? 'pine' : 'round');
    if (z > -40 && z < 47 && !(z > -12 && z < 10) && !(z > 28 && z < 48)) tree(97.5, z + rr(-1, 1), rr(0.9, 1.3));
  }
  for (let x = -90; x < 100; x += 8) if (x > 4) { const s = rr(1, 1.4); if (x < 75) tree(x, -99.7, s * 0.4, 'pine'); else tree(x, -97.5, s, 'pine'); } // di tepi Hall Road pohonnya kecil
  const wall = (x: number, z: number, w: number, d: number) => b.addCollider(GEO.box, trs(x, 2, z, 0, w, 20, d));
  // tepi barat kota lama: celah ke Sekolah (z -84…-76) & Kebun Binatang/Taman Bunga (gerbang z 4…8 dan z 28,6…34)
  for (const [z0, z1] of [[-136, -84], [-76, -4], [8.6, 28.4], [42, 104]]) wall(-101, (z0 + z1) / 2, 2, z1 - z0);
  // di kolong jalan layang: pagar rendah saja, supaya kendaraan di atasnya bisa lewat
  for (const [z0, z1] of [[-4, 3.6], [34.2, 42]]) b.addCollider(GEO.box, trs(-101, 1.5, (z0 + z1) / 2, 0, 1, 3, z1 - z0));
  // tepi luar Pegunungan Salju; ke Sekolah, Kebun Binatang & Taman Bunga lewat tiga gerbang
  const cliff = (x: number, z: number, w: number, d: number) => b.addCollider(GEO.box, trs(x, 50, z, 0, w, 130, d));
  cliff(SNOW.x0 + 5, -12, 2, 300); cliff(-306, SNOW.z0 + 5, 312, 2); cliff(-306, SNOW.z1 - 5, 312, 2);
  cliff(-155, -129, 2, 58); cliff(-155, 102, 2, 68);
  wall(-139.8, -43, 24.4, 2); // batas sekolah–kebun binatang (gerbang di tengah)
  wall(-112.2, -43, 24.4, 2);
  wall(-126, -101, 54, 2);    // tepi utara sekolah
  wall(-126, 69, 52, 2);      // tepi laut Taman Bunga
  wall(101, -84.7, 2, 36.6);  // tepi barat Taman Ria (celah gerbang z -61.6…-66.4)
  wall(101, -52.3, 2, 18.6);
  wall(101, 85, 2, 34);       // tepi timur di laut
  wall(112.2, -43, 24.4, 2);  // tembok utara kampung (gerbang Taman Ria di tengah)
  wall(139.8, -43, 24.4, 2);
  wall(153, -72, 2, 60);      // tepi timur Taman Ria
  wall(126, -101, 54, 2);     // tepi utara Taman Ria
  wall(153, 13, 2, 114);      // tembok timur kampung
  wall(126, 69, 52, 2);       // tepi laut kampung
  wall(0, -101, 204, 2);
  wall(0, 101, 204, 2);
  // tanggul di luar tembok barat & timur: tempat pohon tepi berpijak
  for (const [x0, x1] of [[152.6, 160]]) b.slab(x0, x1, -101, 68.1, -6, -0.02, C.grass, { outline: false });
  for (const [x0, x1] of [[160, 160.5]]) b.slab(x0, x1, -101, 68.1, -6, 0.3, C.stone);
  // tembok laut: bagian bawah batu, bagian atas lis putih
  const seaWall = (x0: number, x1: number, z0: number, z1: number, y = 0) => {
    b.slab(x0, x1, z0, z1, y - 6, y + 1.25, C.stone, { collide: true });
    b.slab(x0 - 0.08, x1 + 0.08, z0 - 0.08, z1 + 0.08, y + 1.25, y + 1.4, C.white);
  };
  for (const [z0, z1] of [[-100.6, -79.7], [-74.3, -1.2], [4.2, 55.8], [61.2, 68.1]]) seaWall(-152.6, -152, z0, z1); // barat: berlubang di tiga gerbang Pegunungan Salju
  seaWall(152, 152.6, -100.6, -42.4);             // timur Taman Ria (kampung sudah bertembok)
  seaWall(-152, -100, -100.6, -100);                   // utara Sekolah
  for (let x = -84; x < 0; x += 4) seaWall(x, x + 4, -100.6, -100, Math.max(terrainHeight(x, -100), terrainHeight(x + 4, -100))); // utara Taman Bukit
  seaWall(0, 152, -100.6, -100);                       // utara Distrik Kantor & Taman Ria
  seaWall(-152, -100, 67.6, 68.1);                     // selatan Taman Bunga
  seaWall(100, 132, 67.6, 68.1);                       // selatan kampung
  // pemandangan jauh: pegunungan & pulau yang muncul dari laut
  const far = new WorldBuilder();
  const mountain = (x: number, y: number, z: number, r: number, h: number, col: string) => {
    const ry = rnd();
    far.cone(x, y, z, r, h, col, 6, { ry });
    // kaki gunung: kemiringan yang sama diteruskan ke bawah permukaan laut
    const deep = 32;
    far.add(new THREE.CylinderGeometry(1, 1 + deep / h, 1, 6), col, trs(x, y - deep / 2, z, ry, r, deep, r));
  };
  for (let k = 0; k < 14; k++) {
    const a = -Math.PI * 0.95 + (k / 13) * Math.PI * 0.9;
    const d = rr(200, 250);
    if (Math.cos(a) * d < -95) { rr(0, 1); rr(0, 1); rnd(); continue; } // di sana kini ada Pegunungan Salju
    mountain(Math.cos(a) * d, -14, Math.sin(a) * d - 20, rr(28, 48), rr(30, 55), k % 2 ? '#6f9e7c' : '#5d8c6e');
  }
  for (const [x, z, r] of [[-140, 210, 30], [60, 240, 40], [170, 190, 26]]) mountain(x, -16, z, r, r * 0.9, '#6f9e7c');
  const farBuilt = far.build(sharedMaterials.world, sharedMaterials.outline);
  group.add(farBuilt.group);
  only.flat.push(farBuilt.group);  // gaya Sinematik memakai matte painting
  group.add(buildMatte());
  {
    // Laut & kota melengkung tanpa batas. Pegunungan tetap terlihat di cakrawala karena
    // lengkungannya ditahan di jarak 110 m: kelebihan turunnya dikembalikan di sini.
    const HOLD = 110 * 110;
    const geos = new Set(farBuilt.group.children.map((m) => (m as THREE.Mesh).geometry));
    const parts = [...geos].map((g) => ({ pos: g.getAttribute('position') as THREE.BufferAttribute, y0: Float32Array.from({ length: g.getAttribute('position').count }, (_, i) => g.getAttribute('position').getY(i)) }));
    animated.push(() => {
      const c = curve.uCurveCenter.value, k = curve.uCurvature.value;
      for (const { pos, y0 } of parts) {
        for (let i = 0; i < pos.count; i++) pos.setY(i, y0[i] + Math.max(0, (pos.getX(i) - c.x) ** 2 + (pos.getZ(i) - c.z) ** 2 - HOLD) * k);
        pos.needsUpdate = true;
      }
    });
  }

  // ---------- PERAHU (bergoyang) ----------
  const boat = (x: number, z: number, len: number, wid: number, hull: string, cabin: string | null, rotY = 0) => {
    const bb = new WorldBuilder();
    bb.box(0, -0.8, 0, wid, 1.4, len, hull);
    bb.box(0, 0.55, 0, wid + 0.1, 0.12, len + 0.1, C.white);
    bb.box(0, -0.8, len / 2 + 0.6, wid * 0.6, 1.2, 1.2, hull, { ry: 0 });
    if (cabin) {
      bb.box(0, 0.6, -len * 0.15, wid * 0.7, len > 15 ? 2.6 : 1.3, len * 0.35, cabin);
      if (len > 15) {
        bb.box(0, 3.2, -len * 0.15, wid * 0.6, 1.6, len * 0.25, C.white);
        bb.cyl(0, 4.8, -len * 0.2, 0.5, 2, '#e63946', { seg: 10 });
      }
    }
    const { group: g } = bb.build(sharedMaterials.world, sharedMaterials.outline);
    g.position.set(x, -1.2, z);
    g.rotation.y = rotY;
    group.add(g);
    const ph = rnd() * 6;
    animated.push((t) => {
      g.position.y = -1.2 + Math.sin(t * 1.1 + ph) * 0.12;
      g.rotation.z = Math.sin(t * 0.9 + ph) * 0.03;
      g.rotation.x = Math.cos(t * 0.7 + ph) * 0.02;
    });
  };
  boat(-41, 81, 22, 7, C.white, '#3d8fc4');
  // geladak kapal feri bisa diinjak + papan titian
  b.addCollider(GEO.box, trs(-41, 0.0, 81, 0, 7, 0.6, 22));
  b.add(GEO.box, C.woodDark, trs(-35.9, 0.35, 80, 0, 4.2, 0.12, 1.4, 0, 0.12), { collide: true });
  rect(-44.5, 70, -37.5, 92, C.white, 'building', 'Ferry');
  boat(15.5, 78, 6, 2.4, '#3fa34d', '#f1faee');
  boat(2.5, 82, 6, 2.4, '#d64545', null);
  boat(28, 88, 7, 2.6, '#e9b824', '#f1faee', 0.6);

  // ---------- AIR LAUT ----------
  // mengelilingi seluruh daratan (daratannya dilubangi), cukup luas sampai lewat cakrawala
  const steps = (cuts: number[]) => {
    const out = [cuts[0]];
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1], b1 = cuts[i], n = Math.ceil((b1 - a) / (Math.max(Math.abs(a), Math.abs(b1)) > 300 ? 20 : 8));
      for (let k = 1; k <= n; k++) out.push(a + ((b1 - a) * k) / n);
    }
    return out;
  };
  const LAND = { x0: -160.2, x1: 160.2, z0: -100.3, z1: 67.8 };
  /** daratan bersalju: laut berhenti di bawah lerengnya */
  const WHITE = { x0: SNOW.x0 + 4, x1: -156, z0: SNOW.z0 + 4, z1: SNOW.z1 - 4 };
  const sx = steps([-900, -600, WHITE.x0, -300, LAND.x0, WHITE.x1, LAND.x1, 300, 600]), sz = steps([-600, -300, WHITE.z0, LAND.z0, LAND.z1, WHITE.z1, 300, 600]);
  const seaPos: number[] = [], seaIdx: number[] = [];
  for (const z of sz) for (const x of sx) seaPos.push(x, 0, z);
  for (let j = 0; j < sz.length - 1; j++) {
    for (let i = 0; i < sx.length - 1; i++) {
      const cx = (sx[i] + sx[i + 1]) / 2, cz = (sz[j] + sz[j + 1]) / 2;
      if (cx > LAND.x0 && cx < LAND.x1 && cz > LAND.z0 && cz < LAND.z1 || cx > WHITE.x0 && cx < WHITE.x1 && cz > WHITE.z0 && cz < WHITE.z1) continue;
      const a = j * sx.length + i, c = a + sx.length;
      seaIdx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  const seaGeo = new THREE.BufferGeometry();
  seaGeo.setAttribute('position', new THREE.Float32BufferAttribute(seaPos, 3));
  seaGeo.setAttribute('normal', new THREE.Float32BufferAttribute(seaPos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  seaGeo.setIndex(seaIdx);
  const sea = new THREE.Mesh(seaGeo, createWaterMaterial());
  sea.position.y = -1.5;
  sea.frustumCulled = false;
  group.add(sea);

  // ---------- BURUNG, IKAN, LUMBA-LUMBA, HIU ----------
  animated.push(buildWildlife(group).update);

  // ---------- GABUNG ----------
  const built = b.build(sharedMaterials.world, sharedMaterials.outline);
  group.add(built.group);
  placeOutdoor(group);
  const low = built.group.getObjectByName('daun-lowpoly');
  if (low) only.flat.push(low);
  group.add(buildFoliage(b.leaves));
  const grass = new Grass();
  group.add(grass.group);
  group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (m?.uniforms?.uShallow) waters.push(o); });
  group.add(signs.build());
  console.info(`[city] ${Math.round(b.tris)} segitiga statis`);

  return {
    group,
    collider: built.collider,
    spots,
    map,
    heightAt: groundH,
    rides: [...funfair.rides, ...garden.rides, ...cable.rides, ...snow.rides],
    funfair: { slide: funfair.slide, trampoline: funfair.trampoline, spots: funfair.spots },
    benches,
    lifts: interiors.lifts,
    showNear: updateLod,
    tunnel,
    seaworld,
    grass,
    update: (t) => animated.forEach((f) => f(t)),
  };
}
