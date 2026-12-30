import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { palette } from '../engine/palette';
import { gradientMap, patchCurved, sharedMaterials, time } from '../engine/materials';
import { hallBench, Maker } from './furniture';
import { rounded } from './vehicleShapes';
import { SignAtlas } from './signs';
import type { WestCtx } from './westside';
import { FISH } from '../game/data/fish';
import { BENCHES, DESKS, DOOR_H, LANDING_Y, SEA_DOORS, SEA_GATES, SEA_ROOMS, SEA_ROOM_LIST, SEA_Y, SHAFT, TANKS, type SeaRoom, type SeaRoomId, type Tank } from './seaMap';
import { WATER0, WATER1, buildOcean, buildShoals, type Shoal } from './seaLife';

/**
 * SEA WORLD: bentuk 3D dari denah di seaMap.ts.
 *  - `stairs`: dua gerbang di dermaga beserta tangganya, terlihat dari kota dan dari dalam.
 *  - `halls`: semua ruangan, akuarium, dan laut lepas; hanya digambar saat pemain turun tangga.
 * Hanya ruangan di sekitar pemain yang digambar isinya.
 */
const Y = SEA_Y;
const C = { frame: '#20455c', frame2: '#2f6d8a', white: '#f3f7f7', floor: '#8db4bd', floor2: '#b4c8c8', trim: '#ffd166', sand: '#e8d5a3', sand2: '#d9c28a', rock: '#7c7f86', rock2: '#64676f', wood: '#a8774e', dark: '#152a38', steel: '#8fa7b3', steps: '#c4cfd1', stepEdge: '#ffd166', deck: '#a9785a' };
const CORAL = ['#ff6f61', '#ff9f68', '#f25c8a', '#b86bd6', '#ffd25e', '#5fc9b8', '#7fd36b'];

export interface SeaWorldParts {
  stairs: THREE.Group;
  halls: THREE.Group;
  shoals: Record<string, Shoal>;
  /** gambar & gerakkan hanya yang ada di sekitar ruangan pemain */
  update: (t: number, dt: number, x: number, z: number, room: SeaRoomId | null) => void;
  /** lantai boleh menerima bayangan setelah kota tidak digambar lagi (kota menaungi semuanya) */
  shadows: (on: boolean) => void;
}

let seed = 90210;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a: number, b: number) => a + rnd() * (b - a);
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];

/** pantulan cahaya air yang bergerak di lantai dan dinding */
function causticMaterial(): THREE.MeshToonMaterial {
  const mat = patchCurved(new THREE.MeshToonMaterial({ map: palette.texture, gradientMap }), false, true);
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    base.call(mat, shader, r);
    shader.uniforms.uSeaTime = time;
    shader.fragmentShader = 'uniform float uSeaTime;\n' + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
#include <color_fragment>
{
  float up = smoothstep( 0.5, 0.8, vNy );
  vec2 q = mix( vec2( vCw.x + vCw.z, vCw.y * 1.3 ), vCw.xz, up ) * 1.25, w = q;
  float s = 0.0;
  for ( int i = 1; i < 4; i ++ ) { float f = float( i ); w += vec2( sin( w.y * 1.4 + uSeaTime * 0.55 * f ), cos( w.x * 1.3 - uSeaTime * 0.45 * f ) ) * 0.62; s += abs( sin( w.x + w.y * 0.6 ) ); }
  float c = pow( 1.0 - clamp( s / 3.0, 0.0, 1.0 ), 3.0 );
  diffuseColor.rgb += vec3( 0.55, 0.95, 1.0 ) * smoothstep( 0.03, 0.22, c ) * mix( 0.05, 0.16, up );
  // ubin lantai
  vec2 g = abs( fract( vCw.xz * 0.5 ) - 0.5 );
  if ( vCw.z < 80.2 ) diffuseColor.rgb *= 1.0 - 0.1 * up * step( 0.488, max( g.x, g.y ) );
}`);
  };
  mat.customProgramCacheKey = () => 'wirdan-caustic';
  return mat;
}
/** permukaan laut dilihat dari bawah */
function surfaceMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: time },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec3 vW;
      void main(){ vec2 q = vW.xz * .16; float s = 0.; for (int i=1;i<4;i++){ float f=float(i); q += vec2(sin(q.y*1.5+uTime*.4*f), cos(q.x*1.4-uTime*.3*f))*.5; s += abs(sin(q.x+q.y)); }
        float c = smoothstep(.2,.62,1.-s/3.); float far = smoothstep(18.,95.,distance(vW.xz, cameraPosition.xz));
        vec3 col = mix(vec3(.10,.50,.68), vec3(.72,.97,1.), c*.8); gl_FragColor = vec4(mix(col, vec3(.045,.29,.43), far), 1.); 
        #include <colorspace_fragment>
      }`,
  });
}

const glassMat = patchCurved(new THREE.MeshBasicMaterial({ color: '#a9ecff', transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide }));
const waterMat = patchCurved(new THREE.MeshBasicMaterial({ color: '#1f86b8', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }));

export function buildSeaWorld(ctx: WestCtx): SeaWorldParts {
  seed = 90210;
  const caustic = causticMaterial(), floors: THREE.Mesh[] = [];
  const halls = new THREE.Group(), stairs = new THREE.Group();
  halls.name = 'seaworld'; stairs.name = 'seaworld-stairs';
  const signs = new SignAtlas(2560), gateSigns = new SignAtlas(256);
  const glow: Record<string, number[]> = {};
  const rooms = {} as Record<SeaRoomId, { b: WorldBuilder; group: THREE.Group; glass: number[]; water: number[]; lamp: number[]; mirror: number[] }>;
  for (const r of SEA_ROOM_LIST) rooms[r.id] = { b: new WorldBuilder(), group: new THREE.Group(), glass: [], water: [], lamp: [], mirror: [] };

  /** kotak ke daftar segitiga polos (kaca, air, lampu) */
  const raw = (out: number[], geo: THREE.BufferGeometry, m: THREE.Matrix4) => {
    const g = (geo.getIndex() ? geo.toNonIndexed() : geo), p = g.getAttribute('position'), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(m); out.push(v.x, v.y, v.z); }
  };
  const solid = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => ctx.b.addCollider(GEO.box, trs((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0));
  /** kumpulan segi empat berwarna palet */
  class Quads {
    pos: number[] = []; nor: number[] = []; uv: number[] = [];
    add(n: [number, number, number], color: string, a: number[], b: number[], c: number[], d: number[]) {
      const [u, v] = palette.uv(color);
      const e1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e2 = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      const list = e1.cross(e2).dot(new THREE.Vector3(...n)) > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
      for (const p of list) { this.pos.push(p[0], p[1], p[2]); this.nor.push(...n); this.uv.push(u, v); }
    }
    mesh(mat: THREE.Material) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
      return new THREE.Mesh(g, mat);
    }
  }

  // ================= CANGKANG RUANGAN =================
  const shade = (hex: string, k: number) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
  type Side = 'n' | 's' | 'e' | 'w';
  /** lubang di satu sisi ruangan: [dari, sampai, tinggi, kaca?] */
  const holes = (r: SeaRoom, s: Side): [number, number, number, boolean][] => {
    const at = s === 'n' ? r.z0 : s === 's' ? r.z1 : s === 'w' ? r.x0 : r.x1, axis = s === 'n' || s === 's' ? 'z' : 'x';
    const out: [number, number, number, boolean][] = SEA_DOORS.filter((d) => (d.p === r.id || d.q === r.id) && d.axis === axis && d.at === at).map((d) => [d.a, d.b, d.b - d.a > 5 ? 5.2 : DOOR_H, false]);
    if ((r.id === 'lobby' && s === 'w') || (r.id === 'shop' && s === 'e')) out.push([SHAFT.z1, SHAFT.z2, 3.7, false]);
    if (r.id === 'ocean' && s === 's') out.push([-43.4, -16.4, r.h, true], [16.4, 43.4, r.h, true]);
    if (r.id === 'dome' && s !== 'n') out.push(s === 's' ? [r.x0, r.x1, r.h, true] : [r.z0, r.z1, r.h, true]);
    return out.sort((a, b) => a[0] - b[0]);
  };
  const doneWall = new Set<string>();
  for (const r of SEA_ROOM_LIST) {
    const Q = new Quads(), F = new Quads(), T = Y + r.h, { b, glass, lamp } = rooms[r.id], e = 0.14;
    const [x0, x1, z0, z1] = [r.x0, r.x1, r.z0, r.z1];
    F.add([0, 1, 0], r.light < 0.6 ? '#3a4675' : r.id === 'dome' ? '#79a9b8' : C.floor, [x0, Y, z0], [x1, Y, z0], [x1, Y, z1], [x0, Y, z1]);
    if (r.id !== 'dome') Q.add([0, -1, 0], shade(r.wall, 0.55), [x0, T, z0], [x1, T, z0], [x1, T, z1], [x0, T, z1]);
    for (const s of ['n', 's', 'e', 'w'] as Side[]) {
      const ns = s === 'n' || s === 's', at = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1, inn = s === 'n' || s === 'w' ? 1 : -1;
      const A = ns ? x0 : z0, B = ns ? x1 : z1, n: [number, number, number] = ns ? [0, 0, inn] : [inn, 0, 0];
      const P = (a: number, y: number, off = e) => (ns ? [a, y, at + inn * off] : [at + inn * off, y, a]);
      const piece = (a: number, c: number, lo: number, hi: number) => {
        if (c - a < 0.01 || hi - lo < 0.01) return;
        const cut = (p: number, q: number, col: string, off = e) => { const l = Math.max(lo, Y + p), h = Math.min(hi, Y + q); if (h > l) Q.add(n, col, P(a, l, off), P(c, l, off), P(c, h, off), P(a, h, off)); };
        cut(0, 0.95, shade(r.wall, 0.62)); cut(0.95, 1.07, C.white); cut(1.07, r.h - 0.7, r.wall); cut(r.h - 0.7, r.h - 0.6, C.white); cut(r.h - 0.6, r.h, shade(r.wall, 0.75));
        const key = `${s}${at}:${a}:${c}:${lo.toFixed(2)}`;
        if (!doneWall.has(key)) { doneWall.add(key); if (ns) solid(a, c, at - 0.15, at + 0.15, lo, hi + 1); else solid(at - 0.15, at + 0.15, a, c, lo, hi + 1); }
      };
      let cur = A;
      for (const [a, c, h, win] of holes(r, s)) {
        piece(cur, a, Y, T); piece(a, c, Y + h, T); cur = c;
        if (win) {
          const m = ns ? trs((a + c) / 2, Y + h / 2, at, 0, c - a, h, 0.06) : trs(at, Y + h / 2, (a + c) / 2, 0, 0.06, h, c - a);
          raw(glass, GEO.box, m); ctx.b.addCollider(GEO.box, ns ? trs((a + c) / 2, Y + h / 2, at, 0, c - a, h + 2, 0.4) : trs(at, Y + h / 2, (a + c) / 2, 0, 0.4, h + 2, c - a));
          const cnt = Math.max(1, Math.round((c - a) / 6.7));
          for (let k = 0; k <= cnt; k++) { const q = a + ((c - a) * k) / cnt; b.box(ns ? q : at, Y, ns ? at : q, 0.26, h, 0.26, C.frame, {}); }
          for (const y of [0, h - 0.28]) b.box(ns ? (a + c) / 2 : at, Y + y, ns ? at : (a + c) / 2, ns ? c - a : 0.34, 0.28, ns ? 0.34 : c - a, C.frame, {});
        } else if (!(r.id === 'lobby' && s === 'w') && !(r.id === 'shop' && s === 'e')) {
          // kusen pintu
          for (const q of [a, c]) b.box(ns ? q : at + inn * 0.12, Y, ns ? at + inn * 0.12 : q, ns ? 0.34 : 0.3, h, ns ? 0.3 : 0.34, C.frame2, {});
          b.box(ns ? (a + c) / 2 : at + inn * 0.12, Y + h - 0.1, ns ? at + inn * 0.12 : (a + c) / 2, ns ? c - a + 0.34 : 0.3, 0.34, ns ? 0.3 : c - a + 0.34, C.frame2, {});
          const d = SEA_DOORS.find((q) => (q.p === r.id || q.q === r.id) && q.at === at && q.a === a)!, to = SEA_ROOMS[d.p === r.id ? d.q : d.p];
          const ry = ns ? (inn > 0 ? 0 : Math.PI) : inn > 0 ? Math.PI / 2 : -Math.PI / 2;
          signs.add(to.name, ns ? trs((a + c) / 2, Y + h + 0.68, at + inn * 0.3, ry) : trs(at + inn * 0.3, Y + h + 0.68, (a + c) / 2, ry), 2.9, shade(to.wall, 0.6), '#ffffff');
        }
      }
      piece(cur, B, Y, T);
    }
    // lampu langit-langit
    if (r.id !== 'dome') for (let x = x0 + 4; x < x1 - 2; x += 7) for (let z = z0 + 4.5; z < z1 - 2; z += 7) {
      if (r.light < 0.6) { b.cyl(x, T - 0.12, z, 0.22, 0.12, C.dark, { seg: 10, outline: false }); raw(lamp, GEO.cyl10, trs(x, T - 0.15, z, 0, 0.13, 0.04, 0.13)); } else { b.box(x, T - 0.16, z, 2.7, 0.16, 0.5, C.white, { outline: false }); raw(lamp, GEO.box, trs(x, T - 0.18, z, 0, 2.4, 0.04, 0.32)); }
    }
    const fm = F.mesh(caustic); floors.push(fm); halls.add(fm, Q.mesh(caustic));
    ctx.b.addCollider(GEO.box, trs(r.x, Y - 0.5, r.z, 0, x1 - x0 + 0.4, 1, z1 - z0 + 0.4)); // lantai
    ctx.b.addCollider(GEO.box, trs(r.x, T + 0.25, r.z, 0, x1 - x0, 0.5, z1 - z0));           // langit-langit
  }
  // kubah kaca: atap kaca dengan rusuk baja
  {
    const r = SEA_ROOMS.dome, { b, glass } = rooms.dome, T = Y + r.h;
    raw(glass, GEO.box, trs(r.x, T, r.z, 0, r.x1 - r.x0, 0.06, r.z1 - r.z0));
    for (let x = r.x0; x <= r.x1; x += 8) b.box(x, T - 0.1, r.z, 0.24, 0.24, r.z1 - r.z0, C.frame, {});
    for (const z of [r.z0 + 4.7, r.z0 + 9.3, r.z1]) b.box(r.x, T - 0.1, z, r.x1 - r.x0, 0.24, 0.24, C.frame, {});
    b.cyl(0, Y, 73, 3.4, 0.03, '#2f6d8a', { seg: 16, outline: false }); b.cyl(0, Y + 0.03, 73, 2.9, 0.02, '#ffd166', { seg: 16, outline: false }); b.cyl(0, Y + 0.05, 73, 2.6, 0.02, '#23699a', { seg: 16, outline: false });
    for (let k = 0; k < 8; k++) b.add(GEO.cone4, '#f3f7f7', trs(Math.sin(k * Math.PI / 4) * 1.1, Y + 0.075, 73 + Math.cos(k * Math.PI / 4) * 1.1, k * Math.PI / 4, k % 2 ? 0.2 : 0.34, k % 2 ? 1.5 : 2.2, 0.01, Math.PI / 2), { outline: false });
  }

  // ================= HIASAN DASAR AIR =================
  const deco = (b: WorldBuilder, x: number, y: number, z: number, s: number, kind = Math.floor(rnd() * 5)) => {
    const col = pick(CORAL);
    if (kind === 0) for (let k = 0; k < 5; k++) { const a = rr(-0.5, 0.5), c = rr(-0.5, 0.5); b.add(GEO.cyl6, col, trs(x + a * 0.5 * s, y + 0.3 * s, z + c * 0.3 * s, 0, 0.055 * s, rr(0.5, 0.85) * s, 0.055 * s, c * 0.7, a * -0.9)); b.sphere(x + a * 0.8 * s, y + 0.65 * s, z + c * 0.5 * s, 0.08 * s, col, { detail: 0 }); }
    else if (kind === 1) { b.sphere(x, y + 0.12 * s, z, 0.36 * s, col, { sy: 0.7 }); for (let k = 0; k < 6; k++) b.sphere(x + Math.cos(k) * 0.26 * s, y + 0.25 * s, z + Math.sin(k) * 0.26 * s, 0.05 * s, '#fff2d6', { detail: 0, outline: false }); }
    else if (kind === 2) for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.28, r = 0.17 * s; b.add(GEO.cyl6, col, trs(x + Math.cos(a) * r, y + 0.2 * s, z + Math.sin(a) * r, 0, 0.035 * s, 0.42 * s, 0.035 * s, Math.sin(a) * 0.45, -Math.cos(a) * 0.45), { outline: false }); b.sphere(x + Math.cos(a) * r * 1.6, y + 0.42 * s, z + Math.sin(a) * r * 1.6, 0.05 * s, '#fff2d6', { detail: 0, outline: false }); }
    else if (kind === 3) b.add(GEO.ico0, pick([C.rock, C.rock2]), trs(x, y + 0.15 * s, z, rnd() * 6, 0.5 * s, 0.4 * s, 0.38 * s));
    else weed(b, x, y, z, 1.3 * s);
  };
  const weed = (b: WorldBuilder, x: number, y: number, z: number, h: number, col = pick(['#3f8f5b', '#5fae57', '#2f7a6a'])) => { for (let k = 0; k < 4; k++) { const n = 4, a = rr(-0.18, 0.18), H = h * rr(0.6, 1); for (let j = 0; j < n; j++) b.add(GEO.box, col, trs(x + a + Math.sin(j * 1.4 + k) * 0.07, y + (H * (j + 0.5)) / n, z + rr(-0.1, 0.1), k + j * 0.3, 0.11, H / n + 0.04, 0.03, 0, Math.cos(j * 1.4 + k) * 0.25), { outline: false }); } };

  // ================= AKUARIUM =================
  const faceYaw = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
  const plate = (t: Tank, x: number, y: number, z: number, w: number) => signs.add(FISH[t.id].name.toUpperCase(), trs(x, y, z, faceYaw[t.face]), w, '#123a52', '#ffe9b0');
  for (const t of TANKS) {
    const R = rooms[t.room], b = R.b, r = SEA_ROOMS[t.room], dark = r.light < 0.6;
    const fx = t.face === 'e' ? 1 : t.face === 'w' ? -1 : 0, fz = t.face === 's' ? 1 : t.face === 'n' ? -1 : 0;
    if (t.kind === 'window') {
      // papan informasi berdiri di samping kaca
      const px = t.vx + (t.room === 'ocean' ? 3 : 0), pz = t.vz + (t.room === 'ocean' ? 0.6 : fz * 0.4), ry = t.room === 'dome' && t.x ? (t.x < 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI;
      b.cyl(px, Y, pz, 0.06, 1.05, C.steel, { seg: 6 }); b.add(GEO.box, C.frame, trs(px, Y + 1.18, pz, ry, 1.75, 0.07, 0.55, 0.75)); solid(px - 0.3, px + 0.3, pz - 0.3, pz + 0.3, Y, Y + 1.2);
      signs.add(FISH[t.id].name.toUpperCase(), trs(px + Math.sin(ry) * 0.03, Y + 1.235, pz + Math.cos(ry) * 0.03, ry, 1, 1, 1, 0.75 - Math.PI / 2), 1.6, '#123a52', '#ffe9b0');
      continue;
    }
    const w = t.w, d = t.d, x0 = t.x - w / 2, x1 = t.x + w / 2, z0 = t.z - d / 2, z1 = t.z + d / 2;
    if (t.kind === 'pool') {
      b.box(t.x, Y, t.z, w, 0.16, d, C.sand, { outline: false });
      for (const [a, c, e2, f] of [[t.x, z0, w, 0.3], [t.x, z1, w, 0.3], [x0, t.z, 0.3, d], [x1, t.z, 0.3, d]]) { b.box(a, Y, c, e2, 0.72, f, '#f3ead6', {}); b.box(a, Y + 0.72, c, e2 + (f === 0.3 ? 0.16 : 0.12), 0.1, f + 0.12, '#2a9d8f', {}); }
      solid(x0 - 0.15, x1 + 0.15, z0 - 0.15, z1 + 0.15, Y, Y + 1.3);
      for (let k = 0; k < 9; k++) deco(b, rr(x0 + 0.7, x1 - 0.7), Y + 0.12, rr(z0 + 0.6, z1 - 0.6), 0.55, pick([0, 1, 2, 3]));
      raw(R.water, GEO.box, trs(t.x, Y + 0.64, t.z, 0, w - 0.3, 0.02, d - 0.3));
      // batu tempat papan nama
      b.box(t.x - fx, Y + 0.7, t.z - fz * (d / 2 - 0.2), 2.6, 0.9, 0.16, C.frame, {}); plate(t, t.x, Y + 1.18, t.z - fz * (d / 2 - 0.2) + fz * 0.1, 2.4);
      continue;
    }
    const W0 = Y + WATER0, W1 = Y + WATER1, top = Y + r.h;
    if (t.kind === 'cyl') {
      const q = w / 2;
      b.cyl(t.x, Y, t.z, q + 0.12, WATER0, dark ? '#2b2f55' : C.frame2, { seg: 16 }); b.cyl(t.x, Y + WATER0 - 0.08, t.z, q + 0.2, 0.1, dark ? '#6d63c9' : C.trim, { seg: 16, outline: false });
      b.cyl(t.x, W1, t.z, q + 0.12, top - W1, dark ? '#2b2f55' : C.frame2, { seg: 16 }); b.cyl(t.x, W0, t.z, q - 0.04, 0.09, dark ? '#4d5aa0' : C.sand, { seg: 16, outline: false });
      raw(R.glass, new THREE.CylinderGeometry(q, q, W1 - W0, 24, 1, true), trs(t.x, (W0 + W1) / 2, t.z)); raw(R.water, new THREE.CylinderGeometry(q - 0.05, q - 0.05, W1 - W0, 24, 1, true), trs(t.x, (W0 + W1) / 2, t.z));
      raw(R.lamp, GEO.cyl16, trs(t.x, W1 - 0.03, t.z, 0, q - 0.25, 0.04, q - 0.25)); raw(R.lamp, new THREE.TorusGeometry(q + 0.03, 0.035, 5, 24).rotateX(Math.PI / 2), trs(t.x, W0 + 0.03, t.z));
      ctx.b.addCollider(GEO.cyl10, trs(t.x, Y + 2.8, t.z, 0, q + 0.15, 5.6, q + 0.15));
      if (!dark) for (let k = 0; k < 6; k++) deco(b, t.x + Math.cos(k) * q * rr(0, 0.6), W0 + 0.05, t.z + Math.sin(k) * q * rr(0, 0.6), 0.7);
      for (const s of [1, -1]) { b.box(t.x + s * fx * (q + 0.2), Y + 0.3, t.z + s * fz * (q + 0.2), fx ? 0.12 : 1.9, 0.48, fx ? 1.9 : 0.12, C.dark, { outline: false }); signs.add(FISH[t.id].name.toUpperCase(), trs(t.x + s * fx * (q + 0.28), Y + 0.54, t.z + s * fz * (q + 0.28), faceYaw[t.face] + (s < 0 ? Math.PI : 0)), 1.8, '#123a52', '#ffe9b0'); }
      continue;
    }
    // akuarium dinding: alas, atap, tiga sisi kaca, latar biru di belakang
    const base = dark ? '#1f2947' : shade(r.wall, 0.45), bg = dark ? '#0a1330' : t.room === 'rivers' ? '#3c5b3a' : t.room === 'lab' ? '#3b93b5' : '#1c6f9e';
    b.box(t.x, Y, t.z, w, WATER0, d, base, {}); b.box(t.x, W1, t.z, w, top - W1, d, base, {});
    b.box(t.x, Y + WATER0 - 0.07, t.z, w + 0.1, 0.12, d + 0.1, dark ? '#5a6bd0' : C.trim, { outline: false }); b.box(t.x, W1 - 0.05, t.z, w + 0.1, 0.12, d + 0.1, dark ? '#5a6bd0' : C.trim, { outline: false });
    for (const px of [x0, x1]) for (const pz of [z0, z1]) b.box(px, W0, pz, 0.14, W1 - W0, 0.14, C.frame, {});
    const long = Math.abs(fz) === 1, back = long ? t.z - fz * (d / 2 - 0.1) : t.x - fx * (w / 2 - 0.1);
    const Bq = new Quads(), bn: [number, number, number] = [fx, 0, fz], mid = (W0 + W1) / 2;
    for (const [lo, hi, col] of [[W0, mid - 0.7, shade(bg, 0.6)], [mid - 0.7, mid + 0.6, bg], [mid + 0.6, W1, shade(bg, 1.35)]] as [number, number, string][]) long ? Bq.add(bn, col, [x0, lo, back], [x1, lo, back], [x1, hi, back], [x0, hi, back]) : Bq.add(bn, col, [back, lo, z0], [back, lo, z1], [back, hi, z1], [back, hi, z0]);
    R.group.add(Bq.mesh(caustic));
    b.box(t.x, W0, t.z, w - 0.1, 0.1, d - 0.1, dark ? '#27324f' : t.room === 'rivers' ? '#a58d5e' : C.sand, { outline: false });
    raw(R.glass, GEO.box, trs(t.x, mid, t.z, 0, w, W1 - W0, d)); raw(R.water, GEO.box, trs(t.x, mid, t.z, 0, w - 0.2, W1 - W0, d - 0.2));
    raw(R.lamp, GEO.box, trs(t.x + fx * (w / 2 - 0.35), W1 - 0.08, t.z + fz * (d / 2 - 0.35), 0, long ? w - 0.8 : 0.16, 0.05, long ? 0.16 : d - 0.8));
    solid(x0, x1, z0, z1, Y, top);
    const n = Math.round((w + d) * 1.1);
    for (let k = 0; k < n; k++) {
      const u = rr(-0.46, 0.46), v = rr(-0.42, 0.12); // sebagian besar di belakang, supaya hewannya tidak tertutup
      const px = long ? t.x + u * w : t.x + fx * v * w, pz = long ? t.z + fz * v * d : t.z + u * d;
      if (dark) b.add(GEO.ico0, pick(['#2b3658', '#222b49', '#34406a']), trs(px, W0 + 0.15, pz, rnd() * 6, rr(0.25, 0.6), rr(0.2, 0.7), rr(0.25, 0.5)));
      else if (t.room === 'rivers') { if (k % 3) weed(b, px, W0 + 0.05, pz, rr(1, 2.6)); else b.add(GEO.cyl6, '#6b4a2f', trs(px, W0 + 0.35, pz, rnd() * 6, 0.13, rr(1.2, 2.4), 0.13, 1.2)); }
      else if (t.room === 'lab') { if (k % 3 === 0) deco(b, px, W0 + 0.05, pz, 0.6, 3); }
      else deco(b, px, W0 + 0.05, pz, t.id === 'lobster' || t.id === 'octopus' ? 0.75 : 1, t.id === 'seahorse' ? pick([4, 4, 0]) : t.id === 'moray' ? 3 : undefined);
    }
    if (t.id === 'octopus' || t.id === 'moray') for (let k = 0; k < 3; k++) { const px = long ? t.x + (k - 1) * w * 0.33 : back + fx * 0.6, pz = long ? back + fz * 0.6 : t.z + (k - 1) * d * 0.33; b.add(new THREE.TorusGeometry(0.62, 0.3, 6, 10), pick([C.rock, C.rock2, '#8a6f6a']), trs(px, W0 + 0.75, pz, faceYaw[t.face])); }
    if (t.id === 'turtle' || t.id === 'arapaima') b.add(new THREE.TorusGeometry(1.2, 0.28, 6, 12, Math.PI), t.id === 'turtle' ? '#c98f6a' : '#6b4a2f', trs(long ? t.x - 4 : back + fx, W0, long ? t.z - fz * 0.8 : t.z + 3, long ? 0 : Math.PI / 2));
    plate(t, t.x + fx * (w / 2 + 0.03), (W1 + Math.min(top, W1 + 1.2)) / 2 + 0.05, t.z + fz * (d / 2 + 0.03), Math.min(3.8, (long ? w : d) * 0.8));
  }

  // ================= PERABOT TIAP RUANGAN =================
  for (const [x, z, w, d] of DESKS) solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2, Y, Y + 1.2);
  const desk = (b: WorldBuilder, [x, z, w, d]: number[], col: string, top: string) => { b.add(rounded(w, 0.95, d, 0.06, 3), col, trs(x, Y + 0.475, z)); b.add(rounded(w + 0.2, 0.09, d + 0.2, 0.04, 3), top, trs(x, Y + 0.995, z)); };
  const bench = (b: WorldBuilder, x: number, z: number) => { hallBench(new Maker((g, c, m, o) => b.add(g, c, m, o), trs(x, Y, z)), 3, 0.8, '#2f9bb8', C.frame); solid(x - 1.5, x + 1.5, z - 0.4, z + 0.4, Y, Y + 0.5); };
  /** lukisan paus/ikan sederhana di dinding */
  const L = rooms.lobby.b;
  desk(L, DESKS[0], '#1f7fa6', '#f3f7f7');
  for (let k = 0; k < 9; k++) L.add(GEO.cone8, '#f3f7f7', trs(-68.2 + k * 0.55, Y + 0.55, 50.83, 0, 0.27, 0.3, 0.03), { outline: false });
  signs.add('WELCOME', trs(-66, Y + 0.3, 50.86), 1.4, '#1f7fa6', '#ffffff');
  L.box(-67.4, Y + 1.04, 50.1, 0.5, 0.4, 0.08, C.dark, {}); L.box(-67.4, Y + 1.04, 50.2, 0.35, 0.03, 0.2, C.dark, { outline: false });
  for (let k = 0; k < 5; k++) L.box(-65 + k * 0.28, Y + 1.04, 50.15, 0.2, 0.26, 0.05, pick(CORAL), { outline: false });
  // paus gantung di lobi & jejak kaki warna di lantai
  for (const [s, x] of [[1, -71], [0.6, -66.6]]) { const y = Y + 4.35; L.sphere(x, y, 58, 0.8 * s, '#3a86c8', { sy: 0.65 }); L.add(GEO.ico1, '#3a86c8', trs(x - 0.9 * s, y + 0.05, 58, 0, 1.1 * s, 0.35 * s, 0.4 * s)); L.add(GEO.ico1, '#e8f1f5', trs(x + 0.05, y - 0.16 * s, 58, 0, 0.75 * s, 0.4 * s, 0.62 * s), { outline: false }); for (const q of [-1, 1]) { L.add(GEO.ico0, '#3a86c8', trs(x - 1.95 * s, y + 0.15, 58 + q * 0.3 * s, q * 0.7, 0.3 * s, 0.08, 0.42 * s)); L.sphere(x + 0.58 * s, y + 0.06, 58 + q * 0.5 * s, 0.05, C.dark, { detail: 0, outline: false }); } L.cyl(x, y + 0.4, 58, 0.015, r2(y), C.steel, { seg: 6, outline: false }); }
  function r2(y: number) { return Y + 5.6 - y - 0.4; }
  const arrow = (b: WorldBuilder, x: number, z: number, ry: number, col: string) => { b.add(GEO.cone4, col, trs(x, Y + 0.015, z, ry, 0.45, 0.8, 0.01, Math.PI / 2), { outline: false }); b.add(GEO.box, col, trs(x - Math.sin(ry) * 0.6, Y + 0.012, z - Math.cos(ry) * 0.6, ry, 0.22, 0.01, 0.6), { outline: false }); };
  for (const [id, xs] of [['lobby', [-76, -66]], ['reef', [-58.6, -47.4]], ['ocean', [-38, -26, -12, 12, 26, 38]], ['turtle', [48, 58]], ['shop', [66]]] as [SeaRoomId, number[]][]) for (const x of xs) arrow(rooms[id].b, x, id === 'lobby' && x === -76 ? 61.5 : 56, Math.PI / 2, '#ffd166');
  arrow(rooms.shop.b, 76.5, 63.6, Math.PI / 2, '#ffd166');
  // aula samudra: bangku, lampu gantung ubur-ubur, pilar
  const O = rooms.ocean.b;
  for (const [x, z] of BENCHES) bench(O, x, z);
  for (let x = -33; x <= 33; x += 11) for (let k = 0; k < 3; k++) { const z = 52 + k * 4.6, y = Y + 6.1 - (k % 2) * 0.4; O.cyl(x, y + 0.3, z, 0.012, Y + 7.4 - y - 0.3, C.steel, { seg: 6, outline: false }); raw(rooms.ocean.lamp, new THREE.SphereGeometry(0.42, 12, 6, 0, 6.283, 0, 1.6), trs(x, y, z)); for (let j = 0; j < 6; j++) O.add(GEO.cone4, '#bfeaf7', trs(x + Math.cos(j) * 0.28, y - 0.4, z + Math.sin(j) * 0.28, 0, 0.025, 0.8, 0.025, Math.PI), { outline: false }); }
  for (const x of [-16.2, 16.2]) O.box(x, Y, 65.6, 1.1, 7.4, 1, C.frame2, {});
  signs.add('GLASS DOME', trs(0, Y + 5.95, 65.55, Math.PI), 5, '#123a52', '#ffffff');
  for (const [x, t] of [[-34, 'OCEAN WINDOW'], [34, 'OCEAN WINDOW']] as [number, string][]) signs.add(t, trs(x, Y + 6.35, 48.32), 5, '#123a52', '#ffffff');
  // toko suvenir
  const S = rooms.shop.b;
  desk(S, DESKS[1], '#f1f5f2', '#e76f51'); desk(S, DESKS[2], C.wood, '#fdf6e3'); desk(S, DESKS[3], C.wood, '#fdf6e3');
  signs.add('GIFT SHOP', trs(73, Y + 0.52, 51.73), 1.8, '#e76f51', '#ffffff');
  const plush = (x: number, y: number, z: number, col: string, ry: number) => { S.add(GEO.ico1, col, trs(x, y + 0.17, z, ry, 0.17, 0.17, 0.27)); S.add(GEO.cone4, col, trs(x - Math.sin(ry) * 0.3, y + 0.2, z - Math.cos(ry) * 0.3, ry, 0.17, 0.2, 0.05, -Math.PI / 2)); S.add(GEO.cone4, col, trs(x, y + 0.38, z, ry, 0.03, 0.14, 0.09)); };
  for (let k = 0; k < 7; k++) plush(70.5 + (k % 4) * 0.95, Y + 1.04, 60.1 + (k >> 2) * 0.75, pick(['#5b7c99', '#ff7a1a', '#3a86c8', '#8fb556', '#f25c8a']), rnd() * 6);
  for (let k = 0; k < 11; k++) plush(66.6 + k * 1.08, Y + 1.04, 66.6, pick(['#5b7c99', '#ff7a1a', '#3a86c8', '#8fb556', '#f25c8a']), Math.PI + rr(-0.4, 0.4));
  for (let y = 1.9; y < 4; y += 0.95) { S.box(72, Y + y, 67.5, 12, 0.08, 0.6, C.wood, {}); for (let k = 0; k < 15; k++) S.box(66.5 + k * 0.79, Y + y + 0.08, 67.5, 0.42, rr(0.3, 0.58), 0.3, pick([...CORAL, '#f3f7f7', '#3a86c8']), { outline: k % 2 === 0 }); }
  signs.add('EXIT', trs(79.7, Y + 4.25, 64, -Math.PI / 2), 3, '#2a9d8f', '#ffffff');
  signs.add('ENTRANCE STAIRS', trs(-79.7, Y + 4.25, 64, Math.PI / 2), 3, '#2a9d8f', '#ffffff');
  // laboratorium
  const B = rooms.lab.b;
  desk(B, DESKS[4], '#e8eef0', '#8fa7b3');
  for (const [k, col] of ['#5fc9b8', '#ff9f68', '#7fb3ff', '#f25c8a'].entries()) { B.cyl(64.6 + k * 0.42, Y + 1.04, 42.2, 0.1, 0.34, col, { seg: 10 }); B.cyl(64.6 + k * 0.42, Y + 1.38, 42.2, 0.05, 0.12, C.white, { seg: 6, outline: false }); }
  B.box(67, Y + 1.04, 42.7, 0.3, 0.08, 0.4, C.dark, {}); B.add(GEO.cyl6, C.dark, trs(67, Y + 1.35, 42.6, 0, 0.06, 0.5, 0.06, 0.35)); B.box(65.6, Y + 1.04, 42.9, 0.7, 0.5, 0.06, C.dark, {}); raw(rooms.lab.lamp, GEO.box, trs(65.6, Y + 1.3, 42.86, 0, 0.6, 0.4, 0.02));
  for (let k = 0; k < 3; k++) { B.box(63, Y + 1.6 + k * 0.8, 44, 0.8, 0.07, 3, C.white, {}); for (let j = 0; j < 6; j++) B.cyl(63, Y + 1.67 + k * 0.8, 42.8 + j * 0.46, 0.11, rr(0.2, 0.42), pick([...CORAL, '#cfe4ff']), { seg: 10, outline: false }); }
  // gua gurita: stalaktit
  const G = rooms.octopus.b;
  for (let k = 0; k < 46; k++) { const x = rr(14.6, 35.4), z = rr(35, 47.4), h = rr(0.5, 1.7); G.add(GEO.cone6, pick(['#6e4659', '#7d5166', '#5d3b4c']), trs(x, Y + 5.6 - h / 2, z, rnd() * 6, rr(0.2, 0.45), h, rr(0.2, 0.45), Math.PI)); }
  // taman kuda laut: ganggang tinggi di sudut
  for (const [x, z] of [[-35.2, 31], [-15, 31], [-35.2, 46.8], [-15, 46.8]]) { rooms.seahorse.b.cyl(x, Y, z, 0.55, 0.5, C.white, { seg: 10 }); weed(rooms.seahorse.b, x, Y + 0.45, z, 3.6); solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5, Y, Y + 1.5); }
  // titik cahaya biru di laut dalam & ubur-ubur
  for (const [id, n, h] of [['deep', 120, 4.4], ['jelly', 70, 4.8]] as [SeaRoomId, number, number][]) { const r = SEA_ROOMS[id]; for (let k = 0; k < n; k++) { const side = k % 4, u = rnd(), y = Y + 1.3 + rnd() * h * 0.9; const x = side < 2 ? (side ? r.x1 - 0.16 : r.x0 + 0.16) : r.x0 + u * (r.x1 - r.x0), z = side < 2 ? r.z0 + u * (r.z1 - r.z0) : side === 2 ? r.z0 + 0.16 : r.z1 - 0.16; const s = rr(0.015, 0.05); (glow[id] ??= []); raw(glow[id], GEO.ico0, trs(x, y, z, 0, s, s, s)); } }

  // ================= DASAR LAUT DI LUAR KACA =================
  const ob = new WorldBuilder();
  {
    const g = new THREE.PlaneGeometry(220, 100, 70, 34).rotateX(-Math.PI / 2).toNonIndexed(), p = g.getAttribute('position'), uv = g.getAttribute('uv'), [u, v] = palette.uv(C.sand2);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) + 115.8, near = Math.min(1, Math.max(0, (Math.max(z - 80, Math.abs(x) > 16.5 ? (z - 66) : 0)) / 12)); p.setXYZ(i, x, Y - 0.25 + near * (Math.sin(x * 0.21) * 0.5 + Math.cos(z * 0.3 + x * 0.1) * 0.5) - Math.max(0, z - 100) * 0.03, z); uv.setXY(i, u, v); }
    g.computeVertexNormals();
    halls.add(new THREE.Mesh(g, caustic));
    const clear = (x: number, z: number) => Math.abs(x) < 18 && z < 82;
    for (let k = 0; k < 230; k++) { const x = rr(-62, 62), z = 67.6 + Math.pow(rnd(), 1.5) * 34; if (clear(x, z)) continue; deco(ob, x, Y - 0.35, z, rr(1, 2.3)); }
    for (let k = 0; k < 44; k++) { const x = rr(-60, 60), z = rr(83, 112); weed(ob, x, Y - 0.6, z, rr(4, 9), pick(['#2f7a5a', '#3f8f5b', '#256a5f'])); }
    for (const [x, z, s] of [[-47, 84, 4], [47, 86, 4.6], [-20, 96, 3], [22, 98, 3.4], [-60, 74, 4], [60, 74, 4]]) for (let k = 0; k < 4; k++) ob.add(GEO.ico1, pick(['#4e6672', '#5a7480', '#435a66']), trs(x + rr(-2, 2), Y + rr(-0.5, 1.4), z + rr(-1.5, 1.5), rnd() * 6, s * rr(0.4, 0.8), s * rr(0.4, 0.9), s * rr(0.4, 0.7)));
    // bangkai kapal kayu
    const m = trs(-37, Y + 1.5, 93, 0.5, 1, 1, 1, 0, 0.28), put = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, rz = 0) => ob.add(GEO.box, c, m.clone().multiply(trs(x, y, z, 0, w, h, d, 0, rz)));
    for (let k = 0; k < 9; k++) { const q = 1 - Math.pow(Math.abs(k - 4) / 5, 2) * 0.7; for (const s of [-1, 1]) for (let j = 0; j < 3; j++) if (!(k === 6 && s > 0 && j > 0)) put(-7 + k * 1.75, j * 0.9 - 0.6, s * (1.1 + j * 0.45) * q, 1.7, 0.84, 0.18, (k + j) % 2 ? '#6d4e38' : '#5d4130'); }
    put(0, -1.1, 0, 15, 0.4, 0.5, '#4b3426'); put(-2, 0.9, 0, 9, 0.14, 3, '#7b5a40'); put(1, 4, 0, 0.3, 6.5, 0.3, '#4b3426', -0.1); put(1.2, 5, 0, 0.18, 0.18, 4.6, '#4b3426'); put(-5.5, 1.9, 0, 3, 1.8, 2.8, '#6d4e38');
    // peti harta
    ob.box(26, Y - 0.2, 70.6, 1.3, 0.7, 0.8, '#7b5230', { ry: 0.4 }); ob.add(GEO.box, '#8f6238', trs(26.1, Y + 0.85, 70.25, 0.4, 1.3, 0.12, 0.8, -0.9)); for (let k = 0; k < 10; k++) ob.sphere(26 + rr(-0.45, 0.45), Y + 0.52, 70.6 + rr(-0.25, 0.25), 0.11, '#ffd166', { detail: 0, outline: false });
  }
  const oceanSet = ob.build(sharedMaterials.world, sharedMaterials.outline).group;
  const ocean = buildOcean();
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(320, 200).rotateX(Math.PI / 2).translate(0, 1.5, 150), surfaceMaterial());
  // berkas cahaya matahari dari permukaan
  const rays: number[] = [];
  for (let k = 0; k < 13; k++) { const x = -54 + k * 9 + rr(-2, 2); raw(rays, new THREE.CylinderGeometry(0.7, 2.4, 19, 10, 1, true), trs(x, -5.5, 86 + rr(-3, 12), 0, 1, 1, 1, 0.12, 0.22)); }
  const flat = (pos: number[], mat: THREE.Material) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const m = new THREE.Mesh(g, mat); m.userData.noComicEdge = true; return m; };
  const rayMesh = flat(rays, new THREE.MeshBasicMaterial({ color: '#bff3ff', transparent: true, opacity: 0.055, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  sky.userData.noComicEdge = true;
  const sea = new THREE.Group(); sea.add(oceanSet, ocean.group, sky, rayMesh);
  halls.add(sea);

  // ================= TANGGA & GERBANG =================
  const sb = new WorldBuilder(), sq = new Quads(), sl: number[] = [];
  const step = (s: number, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, col: string) => sb.box(s * (x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, col, { outline: false });
  for (const g of Object.values(SEA_GATES)) {
    const s = g.s, { in: I, out: O2, foot, z0, z1, z2, capZ } = SHAFT, wallC = '#2f86a6', wallD = '#1f5f7d', X = (x: number) => s * x;
    const N = 28, run = (z1 - z0) / N, rise = -LANDING_Y / N;
    for (let k = 0; k < N; k++) { const top = -rise * (k + 1) + rise * 0.0; step(s, I, O2, z0 + k * run, z0 + (k + 1) * run, top - 0.3, top, k % 2 ? C.steps : '#b3c1c4'); step(s, I + 0.02, O2 - 0.02, z0 + k * run, z0 + k * run + 0.06, top - 0.02, top + 0.012, C.stepEdge); }
    const run2 = (I - foot) / N, rise2 = (LANDING_Y - SEA_Y) / N;
    for (let k = 0; k < N; k++) { const top = LANDING_Y - rise2 * (k + 1), a = I - (k + 1) * run2; step(s, a, a + run2, z1, z2, top - 0.3, top, k % 2 ? C.steps : '#b3c1c4'); step(s, a + run2 - 0.06, a + run2, z1 + 0.02, z2 - 0.02, top - 0.02, top + 0.012, C.stepEdge); }
    step(s, I, O2, z1, z2, LANDING_Y - 0.3, LANDING_Y, C.floor); step(s, 79.8, foot, z1, z2, SEA_Y - 0.3, SEA_Y, C.floor);
    // bidang miring untuk fisika
    const ramp = (a: number[], b: number[], c: number[], d: number[]) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c], 3)); ctx.b.addCollider(q, new THREE.Matrix4()); };
    const e = 0.02;
    ramp([X(I - 0.1), e, z0 - 0.15], [X(O2 + 0.1), e, z0 - 0.15], [X(O2 + 0.1), LANDING_Y + e, z1], [X(I - 0.1), LANDING_Y + e, z1]);
    ramp([X(I), LANDING_Y + e, z1 - 0.1], [X(I), LANDING_Y + e, z2 + 0.1], [X(foot), SEA_Y + e, z2 + 0.1], [X(foot), SEA_Y + e, z1 - 0.1]);
    const box = (x0: number, x1: number, a: number, c: number, y0: number, y1: number) => solid(Math.min(X(x0), X(x1)), Math.max(X(x0), X(x1)), a, c, y0, y1);
    box(I - 0.05, O2 + 0.1, z1 - 0.05, z2 + 0.1, LANDING_Y - 0.6, LANDING_Y); box(79.7, foot + 0.1, z1, z2, SEA_Y - 0.6, SEA_Y);
    // dinding: jalur 1 (luar & dalam), bordes, jalur 2 (utara & selatan)
    const wallQ = (n: [number, number, number], a: number[], b: number[], c: number[], d: number[], col = wallC) => sq.add(n, col, a, b, c, d);
    const CE = -2.4; // langit-langit bordes
    wallQ([-s, 0, 0], [X(O2), LANDING_Y - 0.3, z0], [X(O2), LANDING_Y - 0.3, z2], [X(O2), 0, z2], [X(O2), 0, z0]);
    wallQ([s, 0, 0], [X(I), LANDING_Y - 0.3, z0], [X(I), LANDING_Y - 0.3, z1], [X(I), 0, z1], [X(I), 0, z0]);
    wallQ([0, 0, -1], [X(O2), SEA_Y - 0.3, z2], [X(79.8), SEA_Y - 0.3, z2], [X(79.8), 0, z2], [X(O2), 0, z2]);
    wallQ([0, 0, 1], [X(I), SEA_Y - 0.3, z1], [X(79.8), SEA_Y - 0.3, z1], [X(79.8), 0, z1], [X(I), 0, z1]);
    wallQ([0, -1, 0], [X(I), CE, z1 - 0.01], [X(O2), CE, z1 - 0.01], [X(O2), CE, z2], [X(I), CE, z2], wallD);
    // langit-langit miring jalur 1 (dari tutup ke bordes) & jalur 2
    wallQ([0, -1, 0], [X(I), -0.42, capZ], [X(O2), -0.42, capZ], [X(O2), CE, z1], [X(I), CE, z1], wallD);
    const cf = Y + 3.75; wallQ([0, -1, 0], [X(I), CE, z1], [X(I), CE, z2], [X(foot), cf, z2], [X(foot), cf, z1], wallD); wallQ([0, -1, 0], [X(foot), cf, z1], [X(foot), cf, z2], [X(79.8), cf, z2], [X(79.8), cf, z1], wallD);
    box(O2, O2 + 0.4, z0 - 0.2, z2 + 0.4, -7.6, 1.0); box(I - 0.4, I, z0 - 0.2, z1, -7.6, 1.0); box(79.8, O2 + 0.4, z2, z2 + 0.4, SEA_Y - 0.6, -0.05); box(79.8, I, z1 - 0.4, z1, SEA_Y - 0.6, -0.05);
    ramp([X(I - 0.3), CE + 0.05, z1], [X(I - 0.3), CE + 0.05, z2], [X(foot), cf + 0.05, z2], [X(foot), cf + 0.05, z1]); box(79.8, foot, z1, z2, cf, cf + 0.3);
    ramp([X(I), -0.42, capZ], [X(O2), -0.42, capZ], [X(O2), CE, z1], [X(I), CE, z1]); box(I - 0.3, O2, z1, z2, CE, CE + 0.3);
    // tutup dermaga di atas tangga
    sb.box(X((I + O2) / 2), -0.42, (capZ + 60) / 2, O2 - I, 0.42, 60 - capZ, '#e2dccb', { outline: false }); sb.box(X((I + O2) / 2), -0.42, (60 + z2) / 2, O2 - I, 0.4, z2 - 60, C.deck, { outline: false });
    sb.box(X((SHAFT.holeX + I) / 2), -0.42, (z1 + z2) / 2, I - SHAFT.holeX, 0.4, z2 - z1, C.deck, { outline: false });
    box(I - 0.2, O2 + 0.2, capZ, z2 + 0.05, -0.42, 0.02); box(SHAFT.holeX - 0.1, I, z1 - 0.05, z2 + 0.05, -0.42, 0.02);
    // pagar kaca di tepi lubang, pegangan tangan, lampu strip
    for (const x of [I, O2]) { sb.box(X(x), 0, (z0 + capZ) / 2, 0.16, 0.14, capZ - z0, C.white, {}); for (let z = z0; z <= capZ + 0.1; z += (capZ - z0) / 4) sb.box(X(x), 0, z, 0.12, 1.1, 0.12, C.frame, {}); sb.box(X(x), 1.06, (z0 + capZ) / 2, 0.16, 0.1, capZ - z0 + 0.12, C.trim, {}); raw(sl, GEO.box, trs(X(x), 0.6, (z0 + capZ) / 2, 0, 0.04, 0.8, capZ - z0)); }
    sb.box(X((I + O2) / 2), 0, capZ + 0.1, O2 - I + 0.2, 1.15, 0.22, C.frame2, {}); box(I, O2, capZ, capZ + 0.25, 0, 1.2);
    const ang = Math.atan2(-LANDING_Y, z1 - z0), len = Math.hypot(LANDING_Y, z1 - z0);
    for (const x of [I + 0.14, O2 - 0.14]) sb.add(GEO.box, C.trim, trs(X(x), LANDING_Y / 2 + 0.95, (z0 + z1) / 2, 0, 0.07, 0.07, len, ang), { outline: false });
    const ang2 = Math.atan2(LANDING_Y - SEA_Y, I - foot), len2 = Math.hypot(LANDING_Y - SEA_Y, I - foot);
    for (const z of [z1 + 0.14, z2 - 0.14]) sb.add(GEO.box, C.trim, trs(X((I + foot) / 2), (LANDING_Y + SEA_Y) / 2 + 0.95, z, 0, len2, 0.07, 0.07, 0, s * ang2), { outline: false });
    for (let k = 0; k < 4; k++) { const z = z0 + 1.6 + k * 3, y = -((z - z0) / (z1 - z0)) * 7 + 2.1; for (const x of [I + 0.05, O2 - 0.05]) if (y < -0.3) raw(lampsOf('stairs'), GEO.box, trs(X(x), y, z, 0, 0.05, 0.16, 0.7)); }
    for (let k = 0; k < 4; k++) { const x = I - 1.4 - k * 3, y = LANDING_Y - ((I - x) / (I - foot)) * 7 + 2.2; for (const z of [z1 + 0.05, z2 - 0.05]) raw(lampsOf('stairs'), GEO.box, trs(X(x), y, z, 0, 0.7, 0.16, 0.05)); }
    // gambar ikan di dinding bordes
    for (let k = 0; k < 7; k++) { const z = 58.6 + (k % 4) * 1.75, y = -5.4 + (k >> 2) * 1.5 + (k % 2) * 0.4, c = CORAL[k]; sb.add(GEO.ico1, c, trs(X(O2 - 0.02), y, z, 0, 0.03, 0.22, 0.4), { outline: false }); sb.add(GEO.cone4, c, trs(X(O2 - 0.02), y, z - 0.48, 0, 0.03, 0.34, 0.24, -Math.PI / 2), { outline: false }); }
    gateSigns.add(s < 0 ? 'SEA WORLD' : 'TO THE HARBOR', trs(X(O2 - 0.06), -3.3, 64, -s * Math.PI / 2), 3.2, '#123a52', '#ffffff');
    // gapura: dua ombak, atap kecil, dan lumba-lumba
    const gx = X(95), zg = z0 - 0.35;
    for (const x of [I - 0.35, O2 + 0.35]) { sb.box(X(x), 0, zg, 0.6, 4.3, 0.6, '#1f7fa6', { collide: false }); sb.box(X(x), 0, zg, 0.8, 0.5, 0.8, C.white, {}); box(x - 0.35, x + 0.35, zg - 0.35, zg + 0.35, 0, 4.3); }
    sb.box(gx, 3.9, zg, 5.6, 1.35, 0.4, '#0f6f94', {}); sb.box(gx, 5.2, zg, 5.9, 0.16, 0.6, C.white, {});
    for (let k = 0; k < 8; k++) sb.add(GEO.cone8, k % 2 ? '#48cae4' : '#90e0ef', trs(gx - 2.6 + k * 0.743, 5.6, zg, 0, 0.44, 0.7, 0.16));
    for (const r of [0, Math.PI]) gateSigns.add(s < 0 ? 'SEA WORLD' : 'SEA WORLD EXIT', trs(gx, 4.58, zg + (r ? -0.22 : 0.22), r), 4.7, '#0f6f94', '#ffffff');
    // patung lumba-lumba meloncat di atas gapura
    for (const q of [-1, 1]) { const m = trs(gx + q * 1.1, 6.6, zg, q * Math.PI / 2, 1, 1, 1, -0.35); const pt = (geo: THREE.BufferGeometry, col: string, mm: THREE.Matrix4) => sb.add(geo, col, m.clone().multiply(mm)); pt(GEO.ico1, '#5b7c99', trs(0, 0, 0, 0, 0.32, 0.36, 0.95)); pt(GEO.ico1, '#e8f1f5', trs(0, -0.1, 0.05, 0, 0.27, 0.28, 0.82)); pt(GEO.cone6, '#5b7c99', trs(0, -0.02, 1.02, 0, 0.1, 0.4, 0.1, Math.PI / 2)); pt(GEO.cone4, '#5b7c99', trs(0, 0.45, -0.1, 0, 0.05, 0.4, 0.2, -0.4)); pt(GEO.ico0, '#5b7c99', trs(0, -0.02, -1.05, 0, 0.45, 0.07, 0.2)); }
    // tonggak supaya kendaraan tidak masuk
    for (const x of [94, 96]) { sb.cyl(X(x), 0, zg - 1.1, 0.13, 0.85, C.trim, { seg: 10 }); box(x - 0.13, x + 0.13, zg - 1.23, zg - 0.97, 0, 0.9); }
    // papan petunjuk
    sb.cyl(X(90.6), 0, 50.4, 0.07, 2.2, C.frame, { seg: 6 }); sb.box(X(90.6), 1.5, 50.4, 2.5, 0.72, 0.12, '#f3f7f7', {}); box(90.5, 90.7, 50.3, 50.5, 0, 2.2);
    for (const r of [0, Math.PI]) gateSigns.add(s < 0 ? 'WALK DOWN HERE' : 'UNDERSEA AQUARIUM', trs(X(90.6), 1.86, 50.4 + (r ? -0.08 : 0.08), r), 2.4, '#f3f7f7', '#0f6f94');
    ctx.rect(Math.min(X(I - 1), X(O2 + 1)), z0 - 1, Math.max(X(I - 1), X(O2 + 1)), z2 - 5, '#0f8fb8', 'building', s < 0 ? 'Sea World' : 'Sea World Exit');
    ctx.spots[`seaworld_${g.id}`] = { id: `seaworld_${g.id}`, x: gx, y: 0, z: 47.5, r: 3, label: g.label };
  }
  function lampsOf(k: string): number[] { return (glow[k] ??= []); }

  ctx.spots.sea_octopus = { id: 'sea_octopus', x: 25, y: Y, z: 36, r: 4, label: 'Octopus Cave' };
  ctx.spots.sea_lab = { id: 'sea_lab', x: 72, y: Y, z: 37, r: 5.5, label: 'Marine Lab' };

  // ================= GABUNG =================
  const lampMat = patchCurved(new THREE.MeshBasicMaterial({ color: '#f4feff' })), tint = (c: string) => patchCurved(new THREE.MeshBasicMaterial({ color: c }));
  const lampColor: Partial<Record<SeaRoomId, THREE.Material>> = { deep: tint('#5b8cff'), jelly: tint('#c79bff'), octopus: tint('#ffc9a0') };
  const calm = (o: THREE.Object3D, cull = true) => o.traverse((m) => { m.castShadow = m.receiveShadow = false; if (cull) m.frustumCulled = true; });
  const shoals = Object.fromEntries(buildShoals().map((q) => [q.tank.id, q]));
  for (const r of SEA_ROOM_LIST) {
    const R = rooms[r.id];
    R.group.add(R.b.build(sharedMaterials.world, sharedMaterials.outline).group);
    calm(R.group);
    if (R.lamp.length) R.group.add(flat(R.lamp, lampColor[r.id] ?? lampMat));
    if (glow[r.id]) R.group.add(flat(glow[r.id], tint(r.id === 'deep' ? '#6fe3ff' : '#e2b8ff')));
    if (R.water.length) { const m = flat(R.water, waterMat); m.renderOrder = 2; R.group.add(m); }
    if (R.glass.length) { const m = flat(R.glass, glassMat); m.renderOrder = 3; R.group.add(m); }
    for (const q of Object.values(shoals)) if (q.tank.room === r.id) R.group.add(q.group);
    halls.add(R.group);
  }
  calm(oceanSet);
  const sgn = signs.build(); sgn.userData.noComicEdge = true; halls.add(sgn);
  const steps = sb.build(sharedMaterials.world, sharedMaterials.outline).group; calm(steps, false);
  const walls = sq.mesh(caustic); walls.frustumCulled = false;
  const railGlass = flat(sl, glassMat);
  stairs.add(steps, walls, flat(glow.stairs, lampMat), railGlass, gateSigns.build());
  for (const o of stairs.children) o.frustumCulled = false;

  // ruangan yang bisa terlihat dari tiap ruangan: dua pintu jauhnya, dan yang sebaris (pintunya segaris)
  const next = (id: SeaRoomId) => SEA_DOORS.flatMap((d) => (d.p === id ? [d.q] : d.q === id ? [d.p] : []));
  const seen = Object.fromEntries(SEA_ROOM_LIST.map((r) => [r.id, new Set<SeaRoomId>([r.id, ...next(r.id), ...next(r.id).flatMap(next)])])) as Record<SeaRoomId, Set<SeaRoomId>>;
  const near = Object.fromEntries(SEA_ROOM_LIST.map((r) => [r.id, new Set<SeaRoomId>([r.id, ...next(r.id)])])) as Record<SeaRoomId, Set<SeaRoomId>>;
  const seaView = new Set<SeaRoomId>(['ocean', 'dome', 'reef', 'turtle', 'lobby', 'shop', 'jelly', 'seahorse', 'deep', 'octopus', 'touch']);
  let last: SeaRoomId = 'lobby';
  const update = (t: number, dt: number, x: number, z: number, room: SeaRoomId | null) => {
    const id = (last = room ?? (Math.abs(x) > 79 ? (x < 0 ? 'lobby' : 'shop') : last));
    for (const r of SEA_ROOM_LIST) rooms[r.id].group.visible = seen[id].has(r.id);
    sea.visible = seaView.has(id);
    if (sea.visible && (id !== 'lobby' && id !== 'shop' || Math.floor(t * 60) % 3 === 0)) ocean.update(t);
    for (const q of Object.values(shoals)) {
      // hanya hewan yang cukup dekat yang digambar dan digerakkan
      const d = Math.hypot(q.tank.x - x, q.tank.z - z);
      q.group.visible = d < 46;
      if (q.group.visible && near[id].has(q.tank.room)) q.update(t, dt);
    }
  };
  return { stairs, halls, shoals, update, shadows: (on) => { for (const f of floors) f.receiveShadow = on; } };
}
