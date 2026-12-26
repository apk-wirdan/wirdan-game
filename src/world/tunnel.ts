import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { palette } from '../engine/palette';
import { gradientMap, patchCurved, sharedMaterials } from '../engine/materials';
import { SignAtlas } from './signs';
import type { WestCtx } from './westside';
import {
  CORRIDOR_H, DOORS, GATES, PATH, PLATES, PLATE_R, ROOMS, ROOM_H, ROOM_LIST, SECRETS, SPUR_LINES, STANDS, TILE, TUNNEL_Y, TX, TZ,
  clearance, cutOf, tileKind, tileX, tileZ, type Gate, type Room, type SecretId,
} from './tunnelMap';

/**
 * TROWONGAN BAWAH TANAH: bentuk 3D dari denah di tunnelMap.ts, plus dua gerbangnya di kota.
 * Dibagi menjadi potongan ±24 m supaya hanya yang terlihat kamera yang digambar.
 */
const Y = TUNNEL_Y;

/** batu bata di dinding, ubin di lantai, noda lembap & lumut — dilukis di shader, tanpa tekstur gambar */
const STONE_FRAG = /* glsl */ `
#include <color_fragment>
{
  float wall = 1.0 - smoothstep( 0.4, 0.6, abs( vNy ) );
  // arah mendatar bata mengikuti dinding, termasuk dinding yang miring
  vec2 fn = cross( normalize( dFdx( vCw ) + 1e-9 ), normalize( dFdy( vCw ) + 1e-9 ) ).xz;
  vec2 an = abs( fn );
  float run = an.x > an.y * 2.4 ? vCw.z : an.y > an.x * 2.4 ? vCw.x : ( fn.x * fn.y > 0.0 ? vCw.x - vCw.z : vCw.x + vCw.z ) * 0.7071;
  vec2 q = mix( vCw.xz, vec2( run, vCw.y ), wall );
  vec2 size = mix( vec2( 1.0, 1.0 ), vec2( 0.72, 0.34 ), wall );
  vec2 g = q / size;
  g.x += 0.5 * mod( floor( g.y ), 2.0 );
  g += ( vec2( wNoise( q * 1.7 ), wNoise( q * 1.7 + 9.3 ) ) - 0.5 ) * 0.22;
  vec2 f = abs( fract( g ) - 0.5 );
  float mortar = smoothstep( 0.43, 0.475, max( f.x, f.y ) );
  float tone = wHash( floor( g ) );
  float grime = wFbm( q * 0.45 + 3.1 );
  vec3 c = diffuseColor.rgb;
  c *= 0.72 + 0.42 * tone;
  c = mix( c, c * 0.34, mortar );
  c = mix( c, c * vec3( 0.42, 0.44, 0.46 ), smoothstep( 0.46, 0.72, grime ) );
  // rembesan air dari atas dan lumut di kaki dinding
  float drip = wall * smoothstep( 0.62, 0.8, wNoise( vec2( q.x * 2.3, q.y * 0.22 ) ) );
  c = mix( c, c * 0.45, drip );
  float moss = smoothstep( 0.52, 0.72, wFbm( q * 0.9 + 21.0 ) ) * mix( 0.45, 1.0 - smoothstep( 0.1, 1.5, vCw.y - ( ${Y.toFixed(1)} ) ), wall );
  c = mix( c, vec3( 0.055, 0.085, 0.035 ), moss * 0.7 );
  diffuseColor.rgb = c;
}`;

function stoneMaterial(): THREE.MeshToonMaterial {
  const mat = patchCurved(new THREE.MeshToonMaterial({ map: palette.texture, gradientMap }), false, true);
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    base.call(mat, shader, r);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', STONE_FRAG);
  };
  mat.customProgramCacheKey = () => 'wirdan-tunnel';
  return mat;
}

// deterministik, terpisah dari RNG kota agar tata letak kota tidak berubah
let seed = 4711;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a: number, b: number) => a + rnd() * (b - a);
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];

const WALL: Partial<Record<Room['id'], string>> = {
  library: '#8a6a4e', prison: '#6d7278', clinic: '#8fa39a', crypt: '#6b6478', well: '#5f7a74', classroom: '#8d8a5e',
  depot: '#7d5f4c', statues: '#8b8693', music: '#86525c', chapel: '#927148', gate_west: '#8b7f6d', gate_east: '#93815f',
  study: '#7a5638', vault: '#8a7440', watchroom: '#5d6f8a',
};
const C = { wood: '#5d4230', wood2: '#46311f', iron: '#3a3d44', bone: '#cfc6ae', wax: '#e6d9b8', cloth: '#a9a493', black: '#131217', web: '#8d8c88', rust: '#7a4128', brass: '#a9822f', stone: '#7d776c', dark: '#3b3833' };

export interface Tunnel {
  group: THREE.Group;
  /** nyala api semua tempat lilin (warna dikedipkan) */
  flames: THREE.MeshBasicMaterial;
  /** pintu batu ruangan rahasia; y = 0 tertutup, turun ke bawah lantai saat terbuka */
  doors: Record<SecretId, THREE.Object3D>;
  /** lempeng bergambar di Perpustakaan (urutan PLATES), bahan masing-masing agar bisa menyala */
  plates: THREE.MeshBasicMaterial[];
}

/** simbol ukiran: bulan, bintang, matahari, mata */
function symbolTexture(k: number, bg = '#4d473d', fg = '#d9c08a'): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
  g.translate(64, 64); g.fillStyle = g.strokeStyle = fg; g.lineWidth = 7; g.lineCap = 'round';
  const disc = (x: number, y: number, r: number, col = fg) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  if (k === 0) { disc(0, 0, 40); disc(18, -8, 34, bg); }
  if (k === 1) { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 18 : 46, a = (i / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }
  if (k === 2) { disc(0, 0, 22); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 32, Math.sin(a) * 32); g.lineTo(Math.cos(a) * 48, Math.sin(a) * 48); g.stroke(); } }
  if (k === 3) { g.beginPath(); g.moveTo(-48, 0); g.quadraticCurveTo(0, -46, 48, 0); g.quadraticCurveTo(0, 46, -48, 0); g.stroke(); disc(0, 0, 15); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTunnel(ctx: WestCtx): Tunnel {
  seed = 4711;
  const group = new THREE.Group();
  group.name = 'tunnel';
  const stone = stoneMaterial();
  const CHUNK = 12; // ubin

  // ================= LANTAI, DINDING, LANGIT-LANGIT =================
  const roomOfTile = (i: number, j: number) => { const x = tileX(i), z = tileZ(j); return ROOM_LIST.find((R) => x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1); };
  for (let cj = 0; cj < TZ; cj += CHUNK) for (let ci = 0; ci < TX; ci += CHUNK) {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [];
    /** segi empat a→b→c→d berlawanan arah jarum jam dilihat dari sisi yang tampak */
    const quad = (n: [number, number, number], color: string, a: number[], b: number[], c: number[], d: number[]) => {
      const [u, v] = palette.uv(color);
      for (const p of [a, b, c, a, c, d]) { pos.push(p[0], p[1], p[2]); nor.push(...n); uv.push(u, v); }
    };
    for (let j = cj; j < Math.min(TZ, cj + CHUNK); j++) for (let i = ci; i < Math.min(TX, ci + CHUNK); i++) {
      const k = tileKind(i, j);
      if (!k) continue;
      const x0 = tileX(i) - TILE / 2, x1 = x0 + TILE, z0 = tileZ(j) - TILE / 2, z1 = z0 + TILE;
      const R = k === 2 ? roomOfTile(i, j) : undefined;
      const h = k === 2 ? ROOM_H : CORRIDOR_H, T = Y + h;
      // warna aula berubah dari barat ke timur: petunjuk arah yang halus
      const wall = (R && WALL[R.id]) ?? (i < TX / 3 ? '#80705e' : i < (TX * 2) / 3 ? '#6e7478' : '#78705a');
      quad([0, 1, 0], R ? '#6e665b' : '#5d574e', [x0, Y, z1], [x1, Y, z1], [x1, Y, z0], [x0, Y, z0]);
      quad([0, -1, 0], '#4b463f', [x0, T, z0], [x1, T, z0], [x1, T, z1], [x0, T, z1]);
      const side = (di: number, dj: number, p: number[], q: number[], n: [number, number, number]) => {
        const o = tileKind(i + di, j + dj);
        // pintu ruangan: dinding di atas ambang (langit-langit ruangan lebih tinggi)
        const lo = o === 0 ? Y : o === 1 && k === 2 ? Y + CORRIDOR_H : null;
        if (lo === null) return;
        quad(n, wall, [p[0], lo, p[1]], [q[0], lo, q[1]], [q[0], T, q[1]], [p[0], T, p[1]]);
      };
      // pojok lorong yang dipotong miring: satu dinding diagonal menggantikan dua dinding tegak lurus
      const cut = cutOf(i, j), q = Math.SQRT1_2;
      if (cut) {
        const [p0, p1, nx, nz] = ([[[x0, z1], [x1, z0], q, q], [[x0, z0], [x1, z1], -q, q], [[x1, z0], [x0, z1], -q, -q], [[x1, z1], [x0, z0], q, -q]] as [number[], number[], number, number][])[cut - 1];
        quad([nx, 0, nz], wall, [p0[0], Y, p0[1]], [p1[0], Y, p1[1]], [p1[0], T, p1[1]], [p0[0], T, p0[1]]);
        continue;
      }
      side(-1, 0, [x0, z1], [x0, z0], [1, 0, 0]);
      side(1, 0, [x1, z0], [x1, z1], [-1, 0, 0]);
      side(0, -1, [x0, z0], [x1, z0], [0, 0, 1]);
      side(0, 1, [x1, z1], [x0, z1], [0, 0, -1]);
    }
    if (!pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    group.add(new THREE.Mesh(g, stone));
    ctx.b.addCollider(g, new THREE.Matrix4());
  }

  // ================= ISI TROWONGAN =================
  const REGION = 24;
  const builders = new Map<string, WorldBuilder>();
  /** pembangun untuk benda di sekitar (x,z); benda padat didaftarkan ke fisika kota lewat `solid` */
  const at = (x: number, z: number): WorldBuilder => {
    const k = `${Math.floor(x / REGION)},${Math.floor(z / REGION)}`;
    let w = builders.get(k);
    if (!w) builders.set(k, (w = new WorldBuilder()));
    return w;
  };
  const solid = (x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) => ctx.b.addCollider(GEO.box, trs(x, Y + y + h / 2, z, ry, w, h, d));
  const signs = new SignAtlas(1024);

  const flamePos: number[] = [];
  const flameGeo = new THREE.SphereGeometry(1, 6, 5).toNonIndexed();
  const flame = (x: number, y: number, z: number, s = 1) => {
    const p = flameGeo.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const h = p.getY(i); flamePos.push(x + p.getX(i) * 0.045 * s * (h > 0 ? 1 - h * 0.8 : 1), y + h * 0.1 * s, z + p.getZ(i) * 0.045 * s * (h > 0 ? 1 - h * 0.8 : 1)); }
  };

  for (const s of STANDS) {
    const b = at(s.x, s.z);
    b.cyl(s.x, Y, s.z, 0.3, 0.08, C.iron, { seg: 10 });
    b.cyl(s.x, Y, s.z, 0.045, 1.25, C.iron, { seg: 6 });
    b.box(s.x, Y + 1.2, s.z, 0.7, 0.06, 0.09, C.iron);
    b.box(s.x, Y + 1.2, s.z, 0.09, 0.06, 0.7, C.iron);
    solid(s.x, 0, s.z, 0.35, 1.4, 0.35);
    for (const [dx, dz, h] of [[0, 0, 0.34], [0.31, 0, 0.2], [-0.31, 0, 0.24], [0, 0.31, 0.16], [0, -0.31, 0.27]]) {
      b.cyl(s.x + dx, Y + 1.26, s.z + dz, 0.05, h, C.wax, { seg: 6, outline: false });
      flame(s.x + dx, Y + 1.26 + h + 0.1, s.z + dz);
    }
  }

  /** papan nama kayu menggantung di tengah ruangan, terbaca dari dua sisi */
  const roomSign = (R: Room) => {
    const b = at(R.x, R.z);
    for (const dx of [-1, 1]) b.box(R.x + dx, Y + 3.6, R.z, 0.04, 1.4, 0.04, C.iron, { outline: false });
    b.box(R.x, Y + 2.95, R.z, 2.9, 0.74, 0.08, C.wood2);
    for (const e of [0, Math.PI]) signs.add(R.name, trs(R.x, Y + 3.32, R.z + (e ? -0.06 : 0.06), e), 2.7, '#2a1d12', '#d9c08a');
  };
  ROOM_LIST.forEach(roomSign);

  // ---------- perabot kecil yang dipakai berulang ----------
  const skull = (x: number, y: number, z: number, ry: number, s = 1) => {
    const b = at(x, z), m = trs(x, Y + y, z, ry, s, s, s);
    const put = (g: THREE.BufferGeometry, col: string, px: number, py: number, pz: number, sx: number, sy: number, sz: number) => b.add(g, col, m.clone().multiply(trs(px, py, pz, 0, sx, sy, sz)), { outline: col === C.bone });
    put(GEO.ico1, C.bone, 0, 0.16, 0, 0.13, 0.13, 0.15);
    put(GEO.box, C.bone, 0, 0.05, 0.05, 0.13, 0.09, 0.14);
    for (const e of [-1, 1]) put(GEO.ico0, C.black, e * 0.052, 0.16, 0.125, 0.036, 0.042, 0.03);
    put(GEO.box, C.black, 0, 0.045, 0.121, 0.09, 0.012, 0.006);
  };
  const bones = (x: number, z: number) => {
    const b = at(x, z);
    for (let k = 0; k < 4; k++) b.add(GEO.cyl6, C.bone, trs(x + rr(-0.45, 0.45), Y + 0.04, z + rr(-0.45, 0.45), rr(0, 6), 0.03, rr(0.3, 0.5), 0.03, Math.PI / 2), { outline: false });
    skull(x, 0, z, rr(0, 6));
  };
  const rubble = (x: number, z: number) => { const b = at(x, z); for (let k = 0; k < 5; k++) { const s = rr(0.1, 0.3); b.add(GEO.ico0, pick([C.stone, C.dark, '#676158']), trs(x + rr(-0.6, 0.6), Y + s * 0.4, z + rr(-0.6, 0.6), rr(0, 6), s, s * 0.8, s)); } };
  const crate = (x: number, z: number, s = 0.8, ry = 0, y = 0) => { const b = at(x, z); b.box(x, Y + y, z, s, s, s, C.wood, { ry }); b.box(x, Y + y + s * 0.42, z, s + 0.03, s * 0.12, s + 0.03, C.wood2, { ry, outline: false }); if (!y) solid(x, 0, z, s, s, s, ry); };
  const barrel = (x: number, z: number) => { const b = at(x, z); b.cyl(x, Y, z, 0.36, 0.95, C.wood, { seg: 10 }); for (const y of [0.15, 0.7]) b.cyl(x, Y + y, z, 0.375, 0.07, C.iron, { seg: 10, outline: false }); solid(x, 0, z, 0.66, 0.95, 0.66); };
  const web = (x: number, z: number, dx: number, dz: number, top: number) => {
    // sarang laba-laba di sudut: beberapa benang menyebar dari pojok atas
    const b = at(x, z);
    for (let k = 0; k < 5; k++) {
      const a = (k / 4) * (Math.PI / 2), len = 1.05;
      const ex = -dx * Math.cos(a) * len, ez = -dz * Math.sin(a) * len, ey = -0.55;
      const L = Math.hypot(ex, ey, ez);
      b.add(GEO.box, C.web, trs(x + ex / 2, Y + top + ey / 2, z + ez / 2, Math.atan2(ex, ez), 0.012, 0.012, L, -Math.asin(ey / L)), { outline: false });
    }
  };
  const chain = (x: number, z: number, top: number, n: number) => { const b = at(x, z); for (let k = 0; k < n; k++) b.box(x, Y + top - 0.14 * (k + 1), z, k % 2 ? 0.03 : 0.08, 0.16, k % 2 ? 0.08 : 0.03, C.iron, { outline: false }); };

  // ---------- TEROWONGAN: rangka kayu mengikuti kelokan, papan nama, akar, puing, tulang ----------
  const nearStand = (x: number, z: number) => STANDS.some((s) => Math.hypot(s.x - x, s.z - z) < 2.2);
  const frame = (x: number, z: number, dx: number, dz: number, l: number, r: number) => {
    const ry = Math.atan2(dx, dz), b = at(x, z);
    for (const [e, w] of [[1, l], [-1, r]]) {
      const px = x + e * dz * (w - 0.12), pz = z - e * dx * (w - 0.12);
      if (nearStand(px, pz)) return;
      b.box(px, Y, pz, 0.26, CORRIDOR_H - 0.2, 0.3, C.wood, { ry });
    }
    const m = (l - r) / 2;
    b.box(x + dz * m, Y + CORRIDOR_H - 0.36, z - dx * m, l + r, 0.3, 0.34, C.wood2, { ry });
  };
  PATH.forEach((p, k) => {
    const open = p.l + p.r > 7.2;
    if (k % 3 === 1 && !open) frame(p.x, p.z, p.dx, p.dz, p.l, p.r);
    if (k % 6 === 4 && !open) chain(p.x + rr(-0.6, 0.6), p.z + rr(-0.6, 0.6), CORRIDOR_H - 0.3, 4 + Math.floor(rnd() * 4));
    const e = rnd() < 0.5 ? 1 : -1, w = e > 0 ? p.l : p.r, qx = p.x + e * p.dz * (w - 0.75), qz = p.z - e * p.dx * (w - 0.75), q = rnd();
    if (w > 2 && w < 3.6 && k % 3 !== 1 && !nearStand(qx, qz)) {
      if (q < 0.3) bones(qx, qz);
      else if (q < 0.55) rubble(qx, qz);
      else if (q < 0.68) barrel(qx, qz);
      else if (q < 0.8) crate(qx, qz, rr(0.6, 0.85), rr(0, 1));
    }
    // akar pohon kota menembus langit-langit
    if (rnd() < 0.22) for (let n = 0; n < 5; n++) { const L = rr(0.4, 1.1), x = p.x + rr(-1.2, 1.2), z = p.z + rr(-1.2, 1.2); at(x, z).add(GEO.cone6, '#4a3826', trs(x, Y + CORRIDOR_H - L / 2, z, 0, 0.05, L, 0.05, Math.PI + rr(-0.25, 0.25), rr(-0.25, 0.25)), { outline: false }); }
  });
  // nama ruangan: di atas pintunya, dan di papan gantung di mulut lorongnya
  for (const d of DOORS) signs.add(d.room.name, trs(d.x - d.dx * 1.06, Y + CORRIDOR_H - 0.42, d.z - d.dz * 1.06, Math.atan2(-d.dx, -d.dz)), 2.6, '#2a1d12', '#d9c08a');
  for (const { room, line } of SPUR_LINES) {
    // titik lorong yang sudah keluar dari terowongan utama
    let k = line.length - 1;
    while (k > 4 && PATH.some((p) => Math.hypot(p.x - line[k][0], p.z - line[k][1]) < 3.6)) k--;
    if (k < 14) continue; // pintunya sendiri sudah terlihat dari terowongan
    const [x, z] = line[k], ax = line[k - 3][0] - x, az = line[k - 3][1] - z, L = Math.hypot(ax, az), dx = ax / L, dz = az / L, ry = Math.atan2(-dx, -dz);
    const l = clearance(x, z, dz, -dx), r = clearance(x, z, -dz, dx);
    if (l + r > 7) continue;
    frame(x, z, dx, dz, l, r);
    at(x, z).box(x, Y + CORRIDOR_H - 1.05, z, 2.3, 0.6, 0.08, C.wood2, { ry });
    for (const e of [1, -1]) signs.add(room.name, trs(x - e * dx * 0.06, Y + CORRIDOR_H - 0.75, z - e * dz * 0.06, ry + (e < 0 ? Math.PI : 0)), 2.15, '#2a1d12', '#d9c08a');
  }
  for (const R of ROOM_LIST) for (const [x, z, dx, dz] of [[R.x0, R.z0, -1, -1], [R.x1, R.z1, 1, 1], [R.x1, R.z0, 1, -1]]) web(x - dx * 0.02, z - dz * 0.02, dx, dz, ROOM_H - 0.02);

  // ---------- PERPUSTAKAAN ----------
  {
    const R = ROOMS.library, books = ['#6b2a2a', '#2d4a3e', '#2f3d5c', '#7a5a2c', '#4a2f4f'];
    for (const x of [R.x0 + 5.5, R.x0 + 10, R.x1 - 5.5]) for (const z of [R.z0 + 4.2, R.z1 - 4.2]) {
      const b = at(x, z);
      b.box(x, Y, z, 0.7, 2.7, 3.4, C.wood2);
      solid(x, 0, z, 0.7, 2.7, 3.4);
      for (let s = 0; s < 4; s++) {
        b.box(x, Y + 0.12 + s * 0.65, z, 0.74, 0.06, 3.3, C.wood, { outline: false });
        for (const e of [-1, 1]) for (let zz = -1.5; zz < 1.45;) { const w = rr(0.09, 0.17), h = rr(0.32, 0.5); if (rnd() < 0.86) b.box(x + e * 0.3, Y + 0.18 + s * 0.65, z + zz + w / 2, 0.16, h, w * 0.9, pick(books), { outline: false }); zz += w; }
      }
    }
    const b = at(R.x, R.z);
    for (const [x, z] of [[R.x - 2, R.z], [R.x + 3.6, R.z]]) { b.box(x, Y + 0.72, z, 1.9, 0.08, 1.0, C.wood); for (const s of [-1, 1]) b.box(x + s * 0.8, Y, z, 0.1, 0.72, 0.8, C.wood2); solid(x, 0, z, 1.9, 0.8, 1.0); b.box(x + 0.2, Y + 0.8, z, 0.5, 0.07, 0.35, '#6b2a2a', { ry: 0.4 }); skull(x - 0.5, 0.8, z, 0.4, 0.9); }
  }
  // ---------- PENJARA ----------
  {
    const R = ROOMS.prison;
    for (const x of [R.x0 + 7.4, R.x1 - 7.4]) for (const zs of [-1, 1]) {
      // empat sel berjeruji di tengah ruangan, pintunya terbuka
      const zc = R.z + zs * 3.5, b = at(x, zc);
      for (let k = -4; k <= 4; k++) {
        b.cyl(x - 2, Y, zc + k * 0.5, 0.045, 3, C.iron, { seg: 6, outline: false });
        b.cyl(x + 2, Y, zc + k * 0.5, 0.045, 3, C.iron, { seg: 6, outline: false });
        b.cyl(x + k * 0.5, Y, zc + zs * 2, 0.045, 3, C.iron, { seg: 6, outline: false });
        if (Math.abs(k) > 1) b.cyl(x + k * 0.5, Y, zc - zs * 2, 0.045, 3, C.iron, { seg: 6, outline: false });
      }
      for (const [dx, dz, w, d] of [[-2, 0, 0.1, 4], [2, 0, 0.1, 4], [0, zs * 2, 4, 0.1]]) { b.box(x + dx, Y + 2.95, zc + dz, w, 0.1, d, C.iron); solid(x + dx, 0, zc + dz, w, 3, d); }
      b.box(x, Y + 2.95, zc - zs * 2, 4, 0.1, 0.1, C.iron);
      for (const s of [-1, 1]) solid(x + s * 1.4, 0, zc - zs * 2, 1.2, 3, 0.1);
      b.box(x - 1.2, Y + 0.35, zc + zs * 1.2, 1.2, 0.1, 0.8, C.wood2);
      bones(x + 0.9, zc + zs * 1.1);
      chain(x - 0.4, zc + zs * 1.85, 2.6, 8);
    }
  }
  // ---------- KLINIK ----------
  {
    const R = ROOMS.clinic;
    for (const [x, z] of [[R.x0 + 5, R.z0 + 1.6], [R.x0 + 7.6, R.z0 + 1.6], [R.x0 + 10.2, R.z0 + 1.6], [R.x0 + 3.2, R.z1 - 1.6], [R.x - 1.4, R.z1 - 1.6]]) {
      const b = at(x, z);
      b.box(x, Y + 0.45, z, 0.95, 0.16, 2.1, C.cloth);
      b.box(x, Y + 0.61, z - 0.75, 0.6, 0.1, 0.4, '#c9c4b2');
      for (const s of [-1, 1]) { b.box(x, Y, z + s * 1.05, 0.95, 1.0 - (s > 0 ? 0.3 : 0), 0.06, C.iron); }
      if (rnd() < 0.6) b.add(GEO.ico1, '#bdb8a6', trs(x, Y + 0.66, z + 0.15, 0, 0.32, 0.17, 0.8)); // sesuatu di bawah selimut
      solid(x, 0, z, 0.95, 0.7, 2.1);
      b.cyl(x + 0.75, Y, z - 0.8, 0.025, 1.8, C.iron, { seg: 6, outline: false });
      b.box(x + 0.75, Y + 1.45, z - 0.8, 0.14, 0.26, 0.08, '#5b2020', { outline: false });
    }
  }
  // ---------- RUANG MAKAM ----------
  {
    const R = ROOMS.crypt;
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) {
      const x = R.x0 + 4.2 + k * 4.4, z = R.z + s * 3.9, b = at(x, z);
      b.box(x, Y, z, 1.3, 0.7, 2.5, C.stone);
      const open = (k + (s > 0 ? 1 : 0)) % 3 === 0;
      b.box(x + (open ? 0.55 : 0), Y + 0.7, z + (open ? 0.2 : 0), 1.42, 0.14, 2.62, '#8f897d', { ry: open ? 0.28 : 0 });
      if (open) b.box(x - 0.3, Y + 0.705, z, 0.6, 0.01, 2.2, C.black, { outline: false });
      solid(x, 0, z, 1.35, 0.85, 2.55);
      b.box(x, Y, z + s * 1.75, 0.95, 1.3, 0.2, '#8f897d');
      b.cyl(x, Y + 1.3, z + s * 1.75, 0.47, 0.01, '#8f897d', { seg: 10 });
      if (rnd() < 0.7) skull(x + 0.35, open ? 0 : 0.84, z + (open ? -s * 1.7 : 0.6), s > 0 ? Math.PI : 0);
    }
  }
  // ---------- SUMUR ----------
  {
    const R = ROOMS.well, b = at(R.x, R.z);
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; b.box(R.x + Math.cos(a) * 1.55, Y, R.z + 2.2 + Math.sin(a) * 1.55, 0.42, 0.95, 0.75, k % 2 ? C.stone : '#6b655b', { ry: -a }); }
    b.cyl(R.x, Y, R.z + 2.2, 1.4, 0.5, C.black, { seg: 16, outline: false });
    ctx.b.addCollider(GEO.cyl10, trs(R.x, Y + 0.5, R.z + 2.2, 0, 1.85, 1, 1.85));
    for (const s of [-1, 1]) b.box(R.x + s * 1.75, Y, R.z + 2.2, 0.18, 2.5, 0.18, C.wood);
    b.add(GEO.cyl6, C.wood2, trs(R.x, Y + 2.4, R.z + 2.2, 0, 0.1, 3.7, 0.1, 0, Math.PI / 2));
    b.cyl(R.x, Y + 1.1, R.z + 2.2, 0.015, 1.3, C.web, { seg: 6, outline: false });
    b.cyl(R.x, Y + 0.85, R.z + 2.2, 0.17, 0.28, C.wood, { seg: 10 });
    for (let k = 0; k < 5; k++) rubble(rr(R.x0 + 2, R.x1 - 2), rr(R.z0 + 1.5, R.z - 2));
  }
  // ---------- RUANG KELAS ----------
  {
    const R = ROOMS.classroom, b = at(R.x, R.z);
    b.box(R.x, Y + 1.1, R.z0 + 0.1, 5.2, 1.7, 0.1, '#1f2b26');
    for (const y of [1.05, 2.8]) b.box(R.x, Y + y, R.z0 + 0.12, 5.4, 0.1, 0.14, C.wood);
    signs.add("DON'T TURN AROUND", trs(R.x, Y + 1.95, R.z0 + 0.17), 4.2, '#1f2b26', '#b9bfae');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const x = R.x0 + 3 + i * 3.4, z = R.z0 + 4.4 + j * 3.2, fallen = rnd() < 0.2;
      if (nearStand(x, z)) continue;
      if (fallen) { b.box(x, Y, z, 1.1, 0.6, 0.08, C.wood, { ry: rr(-0.5, 0.5) }); continue; }
      b.box(x, Y + 0.68, z, 1.1, 0.06, 0.6, C.wood);
      for (const s of [-1, 1]) b.box(x + s * 0.48, Y, z, 0.05, 0.68, 0.5, C.iron, { outline: false });
      b.box(x, Y + 0.4, z + 0.75, 0.45, 0.05, 0.42, C.wood2);
      b.box(x, Y + 0.45, z + 0.95, 0.45, 0.5, 0.05, C.wood2);
      solid(x, 0, z + 0.3, 1.1, 0.75, 1.2);
    }
  }
  // ---------- DEPO KERETA ----------
  {
    const R = ROOMS.depot;
    for (const zz of [R.z - 2.2, R.z + 2.2]) {
      for (let x = R.x0 + 0.5; x < R.x1; x += 1.1) at(x, zz).box(x, Y, zz, 0.28, 0.06, 2.0, C.wood2, { outline: false });
      for (const s of [-0.65, 0.65]) for (let x = R.x0; x < R.x1 - 1; x += 4) at(x + 2, zz).box(x + 2, Y + 0.06, zz + s, 4, 0.1, 0.09, C.iron, { outline: false });
    }
    for (const [x, zz] of [[R.x0 + 6, R.z - 2.2], [R.x + 1, R.z + 2.2], [R.x1 - 5, R.z - 2.2]]) {
      const b = at(x, zz);
      b.box(x, Y + 0.42, zz, 2.6, 1.0, 1.5, C.rust);
      b.box(x, Y + 1.36, zz, 2.7, 0.1, 1.6, C.iron);
      b.box(x, Y + 1.1, zz, 2.3, 0.33, 1.25, '#2a2522', { outline: false });
      for (const sx of [-0.8, 0.8]) for (const sz of [-0.72, 0.72]) b.add(GEO.cyl10, C.iron, trs(x + sx, Y + 0.35, zz + sz, 0, 0.3, 0.1, 0.3, Math.PI / 2));
      solid(x, 0, zz, 2.7, 1.45, 1.6);
    }
    crate(R.x1 - 1.6, R.z0 + 1, 0.9); crate(R.x1 - 1.6, R.z0 + 1, 0.6, 0.4, 0.9); barrel(R.x0 + 11, R.z1 - 0.8); barrel(R.x0 + 12, R.z1 - 0.8);
  }
  // ---------- AULA PATUNG ----------
  {
    const R = ROOMS.statues;
    for (const [x, z, ry] of [[R.x0 + 2.2, R.z - 0.5, Math.PI / 2], [R.x1 - 2.2, R.z - 0.5, -Math.PI / 2], [R.x - 3, R.z0 + 1.8, 0], [R.x + 3, R.z0 + 1.8, 0], [R.x - 3, R.z1 - 1.8, Math.PI], [R.x + 2, R.z1 - 1.8, Math.PI]]) {
      const b = at(x, z), m = trs(x, Y, z, ry), S = '#96918a';
      const put = (g: THREE.BufferGeometry, col: string, px: number, py: number, pz: number, sx: number, sy: number, sz: number, rx = 0) => b.add(g, col, m.clone().multiply(trs(px, py, pz, 0, sx, sy, sz, rx)));
      put(GEO.box, C.stone, 0, 0.4, 0, 1.2, 0.8, 1.2);
      put(GEO.cone8, S, 0, 1.75, 0, 0.5, 1.9, 0.42);
      put(GEO.ico1, S, 0, 2.05, 0, 0.32, 0.4, 0.24);
      put(GEO.ico1, S, 0, 2.62, 0.02, 0.19, 0.23, 0.2);
      put(GEO.ico1, '#837e77', 0, 2.66, -0.04, 0.24, 0.26, 0.22); // kerudung
      // patung menangis: kedua tangan menutupi wajah
      for (const s of [-1, 1]) { put(GEO.cyl6, S, s * 0.24, 2.3, 0.17, 0.07, 0.5, 0.07, 0.7); put(GEO.box, S, s * 0.08, 2.58, 0.21, 0.13, 0.2, 0.05); }
      solid(x, 0, z, 1.2, 2.8, 1.2);
    }
  }
  // ---------- RUANG MUSIK ----------
  {
    const R = ROOMS.music, x = R.x + 3, z = R.z0 + 2.4, b = at(x, z);
    b.box(x, Y + 0.75, z, 1.7, 0.4, 2.2, C.black);
    b.box(x - 0.15, Y + 1.15, z - 0.2, 0.08, 1.2, 1.7, C.black);
    b.box(x + 1.0, Y + 0.78, z, 0.35, 0.08, 1.7, '#e8e2d0');
    for (let k = -7; k <= 7; k++) if (k % 7 !== 2 && k % 7 !== -5) b.box(x + 0.95, Y + 0.86, z + k * 0.11, 0.2, 0.03, 0.05, C.black, { outline: false });
    for (const [dx, dz] of [[-0.6, -0.9], [-0.6, 0.9], [0.6, 0]]) b.box(x + dx, Y, z + dz, 0.12, 0.75, 0.12, C.black);
    solid(x, 0, z, 1.9, 1.4, 2.2);
    b.box(x + 1.9, Y + 0.4, z, 0.5, 0.1, 0.9, '#5e2a30'); b.box(x + 1.9, Y, z, 0.1, 0.4, 0.5, C.black);
    for (const dx of [-1.6, 0]) { const xx = R.x + dx, zz = R.z1 - 1.4, bb = at(xx, zz); bb.box(xx, Y + 0.4, zz, 0.9, 0.14, 0.8, '#5e2a30'); bb.box(xx, Y + 0.5, zz + 0.38, 0.9, 0.8, 0.1, '#5e2a30'); for (const s of [-1, 1]) bb.box(xx + s * 0.4, Y, zz, 0.08, 0.6, 0.7, C.wood2); solid(xx, 0, zz, 0.9, 0.6, 0.8); }
    // jam besar yang berhenti berdetak
    { const xx = R.x0 + 0.5, zz = R.z, bb = at(xx, zz); bb.box(xx, Y, zz, 0.55, 2.5, 0.8, C.wood2); bb.add(GEO.cyl16, '#d8cfae', trs(xx + 0.29, Y + 2.05, zz, 0, 0.28, 0.04, 0.28, 0, Math.PI / 2)); bb.box(xx + 0.32, Y + 2.05, zz, 0.02, 0.22, 0.03, C.black, { outline: false }); solid(xx, 0, zz, 0.55, 2.5, 0.8); }
  }
  // ---------- RUANG LILIN ----------
  {
    const R = ROOMS.chapel, b = at(R.x, R.z);
    b.cyl(R.x, Y, R.z, 1.5, 0.22, C.stone, { seg: 16 });
    b.cyl(R.x, Y + 0.22, R.z, 1.0, 0.22, '#8f897d', { seg: 16 });
    ctx.b.addCollider(GEO.cyl10, trs(R.x, Y + 0.3, R.z, 0, 1.45, 0.6, 1.45));
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4, r = 0.25 + (k % 5) * 0.24, h = rr(0.12, 0.42), y = r > 0.95 ? 0.22 : 0.44;
      b.cyl(R.x + Math.cos(a) * r, Y + y, R.z + Math.sin(a) * r, 0.055, h, C.wax, { seg: 6, outline: false });
      flame(R.x + Math.cos(a) * r, Y + y + h + 0.09, R.z + Math.sin(a) * r, 0.9);
    }
  }
  // ---------- RUANG KERJA RAHASIA ----------
  {
    const R = ROOMS.study, b = at(R.x, R.z), books = ['#6b2a2a', '#2d4a3e', '#2f3d5c', '#7a5a2c'];
    for (const zz of [R.z - 3, R.z + 0.6]) {
      const x = R.x1 - 0.4;
      b.box(x, Y, zz, 0.6, 2.8, 3.2, C.wood2); solid(x, 0, zz, 0.6, 2.8, 3.2);
      for (let k = 0; k < 4; k++) for (let q = -1.4; q < 1.3; q += 0.2) if (rnd() < 0.85) b.box(x - 0.27, Y + 0.2 + k * 0.65, zz + q, 0.16, rr(0.32, 0.5), 0.16, pick(books), { outline: false });
    }
    b.box(R.x, Y + 0.72, R.z - 2.6, 2.4, 0.1, 1.2, C.wood); b.box(R.x, Y, R.z - 2.6, 2.1, 0.72, 0.9, C.wood2); solid(R.x, 0, R.z - 2.6, 2.4, 0.85, 1.2);
    skull(R.x - 0.8, 0.82, R.z - 2.6, 0.3, 0.9);
    b.cyl(R.x + 0.8, Y + 0.82, R.z - 2.7, 0.06, 0.3, C.wax, { seg: 6, outline: false }); flame(R.x + 0.8, Y + 1.22, R.z - 2.7);
    b.box(R.x, Y + 1.5, R.z0 + 0.1, 3.4, 1.7, 0.08, '#cdb98a'); // peta kota tua di dinding
    for (let k = 0; k < 7; k++) b.box(R.x + rr(-1.4, 1.4), Y + 1.6 + rr(0, 1.4), R.z0 + 0.16, rr(0.3, 1.2), 0.05, 0.02, k % 2 ? '#7a2c22' : '#4a3826', { outline: false, ry: 0 });
  }
  // ---------- BRANKAS TERSEMBUNYI ----------
  {
    const R = ROOMS.vault, b = at(R.x, R.z);
    for (const [x, z, ry] of [[R.x1 - 1.3, R.z - 2.6, -0.4], [R.x1 - 1.3, R.z + 0.4, 0.2], [R.x, R.z0 + 1.4, 0.1]]) {
      // peti-peti yang sudah terbuka dan kosong
      b.box(x, Y, z, 1.5, 0.7, 1.0, C.wood, { ry }); b.box(x, Y + 0.7, z, 1.3, 0.02, 0.8, C.black, { ry, outline: false });
      b.box(x, Y + 0.72, z - 0.55, 1.5, 0.75, 0.12, C.wood2, { ry }); b.box(x, Y + 0.3, z, 1.54, 0.1, 1.04, C.brass, { ry, outline: false });
      solid(x, 0, z, 1.5, 0.8, 1.0, ry);
    }
    for (let k = 0; k < 9; k++) b.cyl(R.x + rr(-2.5, 2.5), Y, R.z + rr(-2, 3), 0.11, 0.03, '#d8b13a', { seg: 10, outline: false }); // sisa koin tercecer
  }
  // ---------- KAMAR PENJAGA MALAM ----------
  {
    const R = ROOMS.watchroom, b = at(R.x, R.z);
    b.box(R.x1 - 1.2, Y, R.z - 2.6, 1.3, 0.4, 2.4, C.wood2); b.box(R.x1 - 1.2, Y + 0.4, R.z - 2.6, 1.2, 0.18, 2.3, '#54657f'); b.box(R.x1 - 1.2, Y + 0.56, R.z - 3.5, 0.9, 0.14, 0.45, C.cloth);
    solid(R.x1 - 1.2, 0, R.z - 2.6, 1.3, 0.7, 2.4);
    b.box(R.x1 - 1.1, Y + 0.7, R.z + 2.6, 1.2, 0.08, 1.6, C.wood); b.box(R.x1 - 1.1, Y, R.z + 2.6, 0.9, 0.7, 1.2, C.wood2); solid(R.x1 - 1.1, 0, R.z + 2.6, 1.2, 0.8, 1.6);
    for (let k = 0; k < 4; k++) { const z = R.z + 2 + k * 0.4; b.box(R.x1 - 1.1, Y + 0.78, z, 0.2, 0.3, 0.2, C.brass); flame(R.x1 - 1.1, Y + 1.2, z, 0.8); } // lentera ronda
    for (let k = 0; k < 5; k++) b.box(R.x0 + 2.4 + k * 0.7, Y + 1.7, R.z1 - 0.08, 0.05, 0.6, 0.05, C.iron); // gantungan kunci
  }
  // ---------- GERBANG DARI SISI BAWAH: tangga ke cahaya ----------
  for (const g of Object.values(GATES)) {
    const { x, z, ry } = g.foot, b = at(x, z), m = trs(x, Y, z, ry);
    const put = (geo: THREE.BufferGeometry, col: string, px: number, py: number, pz: number, sx: number, sy: number, sz: number) => b.add(geo, col, m.clone().multiply(trs(px, py, pz, 0, sx, sy, sz)));
    for (let k = 0; k < 5; k++) put(GEO.box, k % 2 ? C.stone : '#8f897d', 0, 0.14 * (k + 1), 1.75 - k * 0.38, 2.6, 0.28 * (k + 1), 0.4);
    for (const s of [-1, 1]) put(GEO.box, '#5b554c', s * 1.55, 1.7, 0.7, 0.45, 3.4, 1.5);
    put(GEO.box, '#5b554c', 0, 3.5, 0.7, 3.6, 0.5, 1.5);
    solid(x + Math.sin(ry) * 0.5, 0, z + Math.cos(ry) * 0.5, 1.0, 3.6, 3.6);
    const t = trs(x + Math.sin(ry) * 1.48, Y + 3.52, z + Math.cos(ry) * 1.48, ry);
    signs.add(g.id === 'west' ? 'EXIT TO STATION' : 'EXIT TO MUSEUM', t, 2.0, '#23301f', '#cfe3a8');
  }

  for (const w of builders.values()) {
    const g = w.build(sharedMaterials.world, sharedMaterials.outline).group;
    g.traverse((o) => { o.frustumCulled = true; o.castShadow = o.receiveShadow = false; });
    group.add(g);
  }
  group.add(signs.build(true));

  // cahaya siang di ujung tangga (tidak ikut gelap)
  const day = new THREE.MeshBasicMaterial({ color: '#dff3f4', fog: false });
  for (const g of Object.values(GATES)) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.7), day);
    p.position.set(g.foot.x + Math.sin(g.foot.ry) * 0.12, Y + 2.35, g.foot.z + Math.cos(g.foot.ry) * 0.12);
    p.rotation.y = g.foot.ry;
    group.add(p);
  }

  // ---------- PINTU BATU RAHASIA & LEMPENG BERGAMBAR ----------
  const doors = {} as Record<SecretId, THREE.Object3D>;
  const eye = new THREE.MeshBasicMaterial({ map: symbolTexture(3, '#57514a', '#a8925f') });
  for (const s of Object.values(SECRETS)) {
    const w = new WorldBuilder(), wall = WALL[s.host.id]!;
    w.box(0, Y, 0, 0.5, CORRIDOR_H, 4, wall);
    for (const [y, h] of [[0.02, 0.18], [CORRIDOR_H - 0.22, 0.18]]) w.box(-0.27, Y + y, 0, 0.08, h, 3.9, C.dark, { outline: false });
    for (const e of [-1, 1]) w.box(-0.27, Y, e * 1.88, 0.08, CORRIDOR_H, 0.16, C.dark, { outline: false });
    const g = w.build(sharedMaterials.world, sharedMaterials.outline).group;
    g.traverse((o) => { o.castShadow = o.receiveShadow = false; });
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), eye);
    mark.position.set(-0.27, Y + 1.75, 0); mark.rotation.y = -Math.PI / 2;
    g.add(mark);
    g.position.set(s.x - 0.72, 0, s.z);
    group.add(g);
    doors[s.id] = g;
  }
  const plates = PLATES.map((p, k) => {
    const m = new THREE.MeshBasicMaterial({ map: symbolTexture(k), color: '#6b6355' });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(PLATE_R, PLATE_R + 0.05, 0.06, 24), [new THREE.MeshBasicMaterial({ color: '#2b2722' }), m, m]);
    plate.position.set(p.x, Y + 0.03, p.z);
    plate.rotation.y = Math.PI; // terbaca dari tengah perpustakaan (menghadap ke timur)
    group.add(plate);
    return m;
  });

  const flames = new THREE.MeshBasicMaterial({ color: '#ffc861', fog: false });
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(flamePos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(flamePos.length), 3));
    const f = new THREE.Mesh(g, flames);
    f.userData.noComicEdge = true;
    f.frustumCulled = false;
    group.add(f);
  }
  group.visible = false;
  return { group, flames, doors, plates };
}

/** Dua gerbang batu di permukaan: di sebelah stasiun kereta gantung dan di samping museum. */
export function buildTunnelGates(ctx: WestCtx): void {
  const { b, signs, rect, spots } = ctx;
  const S = '#77716a', S2 = '#8f8980', K = '#16141a';
  const one = (g: Gate) => {
    const m = trs(g.x, 0, g.z, g.ry);
    const put = (geo: THREE.BufferGeometry, col: string, px: number, py: number, pz: number, sx: number, sy: number, sz: number, o: { collide?: boolean; outline?: boolean; rz?: number; rx?: number } = {}) =>
      b.add(geo, col, m.clone().multiply(trs(px, py, pz, 0, sx, sy, sz, o.rx ?? 0, o.rz ?? 0)), { collide: o.collide, outline: o.outline ?? true });
    const P = (lx: number, lz: number): [number, number] => [g.x + lx * Math.cos(g.ry) + lz * Math.sin(g.ry), g.z - lx * Math.sin(g.ry) + lz * Math.cos(g.ry)];
    // badan bangunan: dinding, atap, bagian dalam gelap
    for (const s of [-1, 1]) put(GEO.box, S, s * 2.0, 1.75, 0, 0.9, 3.5, 4.4, { collide: true });
    put(GEO.box, S, 0, 1.75, -2.0, 3.2, 3.5, 0.4, { collide: true });
    put(GEO.box, S2, 0, 3.75, 0, 5.4, 0.55, 5.0, { collide: true });
    put(GEO.box, S, 0, 4.15, 0, 4.4, 0.35, 4.0);
    put(GEO.box, S, 0, 3.2, 2.05, 3.2, 0.7, 0.3);
    for (const s of [-1, 1]) put(GEO.box, S2, s * 1.95, 1.8, 2.3, 0.6, 3.6, 0.35);
    put(GEO.box, K, 0, 1.6, -1.76, 3.1, 3.1, 0.06, { outline: false });
    for (const s of [-1, 1]) put(GEO.box, K, s * 1.53, 1.6, -0.6, 0.05, 3.1, 2.4, { outline: false });
    put(GEO.box, K, 0, 0.05, -0.8, 3.1, 0.04, 2.0, { outline: false });
    // anak tangga menurun ke kegelapan
    ['#5b5650', '#45413d', '#322f2e', '#232124'].forEach((c, k) => put(GEO.box, c, 0, 0.055 + 0.012 * (3 - k), 1.6 - k * 0.48, 3.1, 0.05, 0.5, { outline: false }));
    // papan nama + tengkorak batu + obor
    const t = m.clone().multiply(trs(0, 3.76, 2.56));
    signs.add('UNDERGROUND TUNNEL', t, 2.15, '#2a1a1a', '#e8c37a');
    put(GEO.ico1, '#d8d0bb', 0, 4.75, 1.7, 0.42, 0.44, 0.42);
    put(GEO.box, '#d8d0bb', 0, 4.4, 1.86, 0.42, 0.28, 0.4);
    for (const s of [-1, 1]) {
      put(GEO.ico1, K, s * 0.17, 4.76, 2.02, 0.12, 0.13, 0.12, { outline: false });
      put(GEO.cyl6, '#4a3323', s * 1.95, 2.35, 2.62, 0.06, 0.7, 0.06, { rx: 0.25 });
      put(GEO.cone6, '#ff9f1c', s * 1.95, 2.95, 2.72, 0.14, 0.45, 0.14, { outline: false });
      put(GEO.cone6, '#ffe08a', s * 1.95, 2.88, 2.74, 0.08, 0.28, 0.09, { outline: false });
    }
    // akar & lumut di dinding
    for (const [x, y, z] of [[-2.1, 0.3, 1.9], [2.15, 0.25, 1.4], [-2.3, 3.6, 1.6], [2.2, 3.7, -1]]) put(GEO.ico0, '#5f7a4a', x, y, z, 0.42, 0.26, 0.42);
    const [ax, az] = P(-2.5, -2.3), [bx, bz] = P(2.5, 2.3);
    rect(ax, az, bx, bz, '#3b3344', 'building', 'Tunnel');
    spots[`tunnel_${g.id}`] = { id: `tunnel_${g.id}`, x: g.x, y: 0, z: g.z, r: 3, label: g.label };
  };
  Object.values(GATES).forEach(one);
  for (const R of ROOM_LIST) spots[`under_${R.id}`] = { id: `under_${R.id}`, x: R.x, y: TUNNEL_Y, z: R.z, r: Math.min(R.x1 - R.x0, R.z1 - R.z0) / 2, label: R.nameId };
}
