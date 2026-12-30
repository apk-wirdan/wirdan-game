import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import { ALTAR, BRAZIERS, CULTISTS, GIANT, HALL_H, MIRROR_ROWS, MIRROR_X, MONOLITHS, PODIUMS, ROOMS, TUNNEL_Y, WALL_MIRRORS, roomAt, type HallId } from './tunnelMap';

/**
 * TIGA AULA BESAR di trowongan: Aula Ritual, Balai Manekin, dan Aula Cermin (letak bendanya di tunnelMap.ts).
 * Semuanya hanya suasana: tidak ada yang mengejar, menjerit, atau muncul mendadak di depan pemain.
 */
const Y = TUNNEL_Y;

/** alat bantu yang dipinjam dari tunnel.ts */
export interface HallKit {
  group: THREE.Group;
  at: (x: number, z: number) => WorldBuilder;
  solid: (x: number, y: number, z: number, w: number, h: number, d: number, ry?: number) => void;
  flame: (x: number, y: number, z: number, s?: number) => void;
  skull: (x: number, y: number, z: number, ry: number, s?: number) => void;
  bones: (x: number, z: number) => void;
  rubble: (x: number, z: number) => void;
  chain: (x: number, z: number, top: number, n: number) => void;
  symbol: (k: number, bg?: string, fg?: string) => THREE.Texture;
  rr: (a: number, b: number) => number;
}
export type HallSound = 'whisper' | 'creak' | 'step';

/** kabut & cahaya khas tiap aula; dipakai underground.ts */
export const MOOD: Record<HallId, { fog: string; near: number; far: number; light: string; power: number; reach: number; x: number; y: number; z: number; flicker: number }> = {
  ritual: { fog: '#0d0203', near: 5, far: 36, light: '#ff3b1a', power: 75, reach: 25, x: ALTAR.x, y: Y + 3.4, z: ALTAR.z, flicker: 0.3 },
  mannequins: { fog: '#030509', near: 4, far: 31, light: '#8fb2ff', power: 95, reach: 27, x: GIANT.x, y: Y + 6.9, z: GIANT.z + 2.5, flicker: 0.04 },
  mirrors: { fog: '#0a1117', near: 4, far: 34, light: '#86b7c9', power: 42, reach: 28, x: ROOMS.mirrors.x, y: Y + 6, z: ROOMS.mirrors.z, flicker: 0.08 },
};

type Put = (g: THREE.BufferGeometry, col: string, x: number, y: number, z: number, sx: number, sy?: number, sz?: number, rx?: number, rz?: number, ry?: number, line?: boolean) => void;
const putter = (b: WorldBuilder, m: THREE.Matrix4): Put => (g, col, x, y, z, sx, sy = sx, sz = sx, rx = 0, rz = 0, ry = 0, line = true) => b.add(g, col, m.clone().multiply(trs(x, y, z, ry, sx, sy, sz, rx, rz)), { outline: line });
const lathe = (pts: [number, number][], seg = 12) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

const ball = new THREE.SphereGeometry(1, 14, 10);
const limb = new THREE.CylinderGeometry(1, 0.68, 1, 9);
/** badan manekin: pinggul → pinggang → dada → bahu → leher */
const torso = lathe([[0, -0.02], [0.13, 0], [0.165, 0.07], [0.158, 0.14], [0.118, 0.25], [0.13, 0.34], [0.165, 0.44], [0.17, 0.51], [0.13, 0.57], [0.055, 0.6], [0.048, 0.68]], 14);
/** gaun & jubah berlipat: jari-jarinya bergelombang */
const drape = (pts: [number, number][], folds: number, depth: number) => {
  const g = lathe(pts, folds * 4), p = g.getAttribute('position'), top = pts[pts.length - 1][1];
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + Math.cos(a * folds) * depth * (1 - p.getY(i) / top); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
};
const robe = drape([[0.46, 0], [0.4, 0.3], [0.33, 0.75], [0.27, 1.1], [0.24, 1.32], [0.27, 1.45], [0.2, 1.56], [0.08, 1.62]], 7, 0.17);
const skirt = drape([[0.36, 0], [0.3, 0.3], [0.2, 0.62], [0.13, 0.78]], 8, 0.14);
const hood = lathe([[0.2, 0], [0.22, 0.1], [0.215, 0.22], [0.17, 0.35], [0.08, 0.45], [0, 0.48]], 12);
const K = '#0b090d';

// ================= CERMIN =================
/** satu bidang cermin: semua kaca yang sebidang memakai satu gambar pantulan */
interface Face { z: number; dir: 1 | -1; x: number[]; w: number; mesh: THREE.Mesh; mat: THREE.ShaderMaterial; live: number; ghost: { x: number; v: number; t: number } }
const PANE = { w: 1.62, y0: 0.32, h: 3.5 };
const WALL_PANE = { w: 2.1, y0: 0.32, h: 3.9 };
/** bentuk kaca: persegi panjang dengan lengkung di atas */
const paneShape = (w: number, h: number) => {
  const s = new THREE.Shape(), r = w / 2, k = h - r * 0.62;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, k);
  s.absellipse(0, k, r, r * 0.62, 0, Math.PI, false);
  s.lineTo(-r, 0);
  return new THREE.ShapeGeometry(s, 10);
};

/** siluet perempuan berambut panjang: R = tubuh, G = pendar mata */
function silhouette(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 512);
  g.filter = 'blur(5px)';
  g.fillStyle = '#f00';
  const blob = (p: number[][]) => { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let k = 1; k < p.length; k++) { const [x, y] = p[k], [px, py] = p[k - 1]; g.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); } g.closePath(); g.fill(); };
  g.beginPath(); g.ellipse(128, 88, 36, 46, 0, 0, 7); g.fill();
  blob([[128, 36], [84, 60], [80, 130], [66, 230], [92, 250], [104, 180], [128, 150], [152, 180], [166, 250], [188, 226], [176, 130], [172, 60], [128, 36]]); // rambut
  blob([[104, 140], [72, 170], [58, 260], [44, 330], [70, 330], [86, 260], [80, 400], [58, 500], [198, 500], [176, 400], [170, 260], [188, 330], [212, 330], [198, 260], [184, 170], [152, 140], [104, 140]]); // gaun & lengan
  g.filter = 'blur(2px)';
  g.fillStyle = '#ff0';
  for (const x of [114, 142]) { g.beginPath(); g.ellipse(x, 90, 4.5, 3.4, 0, 0, 7); g.fill(); }
  return new THREE.CanvasTexture(c);
}

const NOISE = /* glsl */ `
float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { return n2( p ) * 0.55 + n2( p * 2.1 + 7.0 ) * 0.3 + n2( p * 4.3 + 3.0 ) * 0.15; }
`;
const MIRROR_VERT = /* glsl */ `
varying vec3 vW; varying vec2 vP;
attribute vec2 pane;
void main() { vP = pane; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const MIRROR_FRAG = /* glsl */ `
varying vec3 vW; varying vec2 vP;
uniform sampler2D tRefl, tGhost; uniform mat4 uProj; uniform float uLive, uPass, uTime, uGhostX, uGhostV, uGhostDir;
uniform vec3 uFog; uniform vec2 uFogR; uniform vec3 uCam;
${NOISE}
void main() {
  vec2 q = vec2( vW.x, vW.y );
  float dirt = fbm( q * 1.3 ), speck = smoothstep( 0.66, 0.8, n2( q * 9.0 ) );
  // perak yang menghitam di tepi kaca tua
  float edge = smoothstep( 0.62, 1.0, max( abs( vP.x ), abs( vP.y ) ) + ( dirt - 0.5 ) * 0.5 );
  vec3 glass = mix( vec3( 0.012, 0.022, 0.028 ), vec3( 0.05, 0.08, 0.09 ), fbm( q * 0.55 + vec2( uTime * 0.05, -uTime * 0.03 ) ) );
  glass += vec3( 0.02, 0.03, 0.033 ) * smoothstep( 0.03, 0.0, abs( fract( ( vP.x + vP.y * 0.6 ) * 0.5 ) - 0.5 ) - 0.1 );
  vec4 pc = uProj * vec4( vW, 1.0 );
  vec2 uv = pc.xy / max( pc.w, 0.001 ) + ( vec2( n2( q * 3.0 ), n2( q * 3.0 + 5.0 ) ) - 0.5 ) * 0.006;
  float live = uLive * ( 1.0 - uPass );
  vec3 refl = texture2D( tRefl, clamp( uv, 0.002, 0.998 ) ).rgb * vec3( 0.84, 0.93, 0.95 );
  vec3 c = mix( glass, refl * 1.15 + glass * 0.22, live * ( 1.0 - 0.3 * smoothstep( 0.55, 0.85, dirt ) ) );
  // siluet yang berjalan DI DALAM pantulan, dari cermin ke cermin
  vec2 gu = vec2( ( vW.x - uGhostX ) * uGhostDir / 1.35 + 0.5, ( vW.y - ( ${(Y + 0.25).toFixed(2)} ) ) / 2.7 );
  float inside = step( 0.0, gu.x ) * step( gu.x, 1.0 ) * step( 0.0, gu.y ) * step( gu.y, 1.0 );
  vec4 g = texture2D( tGhost, gu + vec2( sin( vW.y * 5.0 + uTime * 1.6 ) * 0.012, 0.0 ) ) * inside;
  vec2 hd = ( gu - 0.5 ) * vec2( 1.0, 1.15 );
  float halo = smoothstep( 0.95, 0.1, length( hd ) ) * ( 0.65 + 0.5 * fbm( q * 1.6 + uTime * 0.2 ) );
  c = mix( c, c * 0.5 + vec3( 0.2, 0.3, 0.32 ), halo * uGhostV * 0.95 );
  c = mix( c, vec3( 0.004, 0.006, 0.008 ), g.r * uGhostV * 0.94 );
  c += vec3( 0.75, 0.9, 0.85 ) * g.g * uGhostV;
  c = mix( c, vec3( 0.012, 0.011, 0.01 ), clamp( edge * 0.85 + speck * 0.35, 0.0, 1.0 ) );
  float f = smoothstep( uFogR.x, uFogR.y, distance( vW, uCam ) );
  gl_FragColor = vec4( mix( c, uFog, f ), 1.0 );
  #include <colorspace_fragment>
}`;
const MIST_FRAG = /* glsl */ `
varying vec3 vW; varying vec2 vP;
uniform float uTime, uDense; uniform vec3 uTint; uniform vec3 uCam;
${NOISE}
void main() {
  float d = distance( vW, uCam ), m = fbm( vW.xz * 0.22 + vec2( uTime * 0.09, uTime * 0.05 ) + vW.y * 3.0 );
  float a = smoothstep( 0.38, 0.78, m ) * uDense * smoothstep( 1.0, 5.0, d ) * smoothstep( 27.0, 12.0, d );
  a *= smoothstep( 1.0, 0.86, max( abs( vP.x ), abs( vP.y ) ) );
  gl_FragColor = vec4( uTint, a );
  #include <colorspace_fragment>
}`;
const PHANTOM_FRAG = /* glsl */ `
varying vec3 vW; varying vec2 vP;
uniform sampler2D tGhost; uniform float uTime, uV;
${NOISE}
void main() {
  vec2 u = vP * 0.5 + 0.5;
  vec4 g = texture2D( tGhost, u + vec2( sin( u.y * 9.0 + uTime * 1.4 ) * 0.014, 0.0 ) );
  float w = 0.55 + 0.6 * fbm( vW.xy * 1.5 + vec2( 0.0, -uTime * 0.35 ) );
  // makin ke bawah makin larut dalam kabut
  float a = g.r * w * smoothstep( 0.02, 0.45, u.y ) * uV;
  gl_FragColor = vec4( mix( vec3( 0.13, 0.19, 0.21 ), vec3( 0.8, 0.95, 0.9 ), g.g ), a * 0.8 );
  #include <colorspace_fragment>
}`;

export class Halls {
  private heads: { o: THREE.Object3D; x: number; y: number; z: number; body: number; yaw: number; pitch: number }[] = [];
  private faces: Face[] = [];
  private fires: { o: THREE.Mesh; h: number; k: number }[] = [];
  private sigil!: THREE.Mesh;
  private relic!: THREE.Object3D;
  private mist!: THREE.ShaderMaterial;
  private phantom!: THREE.Mesh;
  private ph = { t: 9, len: 0, vx: 0 };
  private hallGroup: Record<HallId, THREE.Group> = { ritual: new THREE.Group(), mannequins: new THREE.Group(), mirrors: new THREE.Group() };
  private time = { value: 0 };
  private pass = { value: 0 };
  private cam3 = { value: new THREE.Vector3() };
  private fogC = { value: new THREE.Color() };
  private fogR = { value: new THREE.Vector2(5, 27) };
  private ghostT = 5;
  private soundT = 6;
  private turn = 0;
  private rts: THREE.WebGLRenderTarget[] = [];
  private vcam = new THREE.PerspectiveCamera();
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4();
  private v = new THREE.Vector3();
  hall: HallId | null = null;
  /** kamera terakhir (untuk uji dari konsol) */
  lastCam: THREE.PerspectiveCamera | null = null;

  constructor(private kit: HallKit) {
    for (const g of Object.values(this.hallGroup)) kit.group.add(g);
    this.pillars();
    this.ritual();
    this.mannequins();
    this.mirrors();
  }

  /** pilar batu di tepi aula dan gapura di atas tiap pintu besar */
  private pillars(): void {
    const { at, solid } = this.kit;
    for (const [id, color] of [['ritual', '#55413c'], ['mannequins', '#5d5c60'], ['mirrors', '#4c565c']] as const) {
      const R = ROOMS[id];
      // menempel di dinding utara & selatan, di antara pintu
      for (let k = R.c + 1; k < R.c + R.w; k++) for (const z of [R.z0 + 0.35, R.z1 - 0.35]) {
        const x = R.x0 - 1 + (k - R.c) * 6, b = at(x, z);
        if ((k - R.c === 2 || k === R.c + (R.w >> 1) || k === R.c + R.w - 2)) continue; // di sini ada tempat lilin
        b.box(x, Y, z, 0.95, HALL_H, 0.75, color);
        b.box(x, Y, z, 1.25, 0.45, 1.0, color); b.box(x, Y + HALL_H - 0.6, z, 1.3, 0.6, 1.1, color);
        solid(x, 0, z, 1.0, HALL_H, 0.8);
      }
      // balok langit-langit
      for (let k = R.c + 1; k < R.c + R.w; k++) { const x = R.x0 - 1 + (k - R.c) * 6; at(x, R.z).box(x, Y + HALL_H - 0.42, R.z, 0.5, 0.42, R.z1 - R.z0, color, { outline: false }); }
    }
  }

  // ================= 1. AULA RITUAL =================
  private ritual(): void {
    const { at, solid, flame, skull, bones, chain, symbol, rr } = this.kit, g = this.hallGroup.ritual, { x: cx, z: cz } = ALTAR, b = at(cx, cz);
    // lingkaran darah di lantai, berdenyut pelan
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const d = c.getContext('2d')!;
    d.translate(512, 512); d.strokeStyle = d.fillStyle = '#ff2410'; d.lineCap = 'round';
    const ring = (r: number, w: number) => { d.lineWidth = w; d.beginPath(); d.arc(0, 0, r, 0, 7); d.stroke(); };
    ring(500, 9); ring(470, 4); ring(385, 7); ring(175, 6);
    d.lineWidth = 8; d.beginPath();
    for (let k = 0; k <= 7; k++) { const a = (k * 3 / 7) * Math.PI * 2; d.lineTo(Math.sin(a) * 382, -Math.cos(a) * 382); }
    d.stroke();
    for (let k = 0; k < 28; k++) { // aksara khayalan di antara dua lingkaran
      d.save(); d.rotate((k / 28) * Math.PI * 2); d.translate(0, -428); d.lineWidth = 6; d.beginPath();
      for (let n = 0; n < 4; n++) { d.moveTo(rr(-17, 17), rr(-26, 26)); d.lineTo(rr(-17, 17), rr(-26, 26)); }
      d.stroke(); d.restore();
    }
    for (let k = 0; k < 34; k++) { const a = rr(0, 7), r = rr(60, 490); d.globalAlpha = rr(0.3, 0.9); d.beginPath(); d.arc(Math.cos(a) * r, Math.sin(a) * r, rr(2, 9), 0, 7); d.fill(); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    this.sigil = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 12.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.sigil.rotation.x = -Math.PI / 2; this.sigil.position.set(cx, Y + 0.03, cz);
    this.sigil.userData.noComicEdge = true;
    g.add(this.sigil);

    // altar batu berlumur, kain merah, lilin meleleh, dan sesajen
    b.box(cx, Y, cz, 3.3, 0.22, 2.0, '#4a4441'); b.box(cx, Y + 0.22, cz, 2.5, 0.62, 1.15, '#6a625c');
    b.box(cx, Y + 0.84, cz, 3.0, 0.2, 1.55, '#837a72'); b.box(cx, Y + 1.04, cz, 0.95, 0.03, 1.6, '#6e1216', { outline: false });
    for (const s of [-1, 1]) { b.box(cx, Y + 0.42, cz + s * 0.79, 0.95, 0.64, 0.04, '#6e1216'); for (let k = -2; k <= 2; k++) b.add(GEO.cone4, '#6e1216', trs(cx + k * 0.19, Y + 0.36, cz + s * 0.79, 0, 0.1, 0.18, 0.02, Math.PI)); }
    solid(cx, 0, cz, 3.0, 1.1, 1.6);
    for (const [x, z, h] of [[-1.3, -0.5, 0.36], [-1.1, -0.35, 0.2], [-1.32, 0.45, 0.28], [1.3, 0.5, 0.34], [1.12, 0.3, 0.18], [1.3, -0.45, 0.25]]) { b.cyl(cx + x, Y + 1.04, cz + z, 0.06, h, '#d9caa2', { seg: 6 }); flame(cx + x, Y + 1.14 + h, cz + z, 1.1); }
    skull(cx - 0.72, 1.04, cz + 0.42, 0.2); skull(cx + 0.7, 1.04, cz + 0.45, -0.3);
    b.add(GEO.cone4, '#b9bcc4', trs(cx + 0.35, Y + 1.09, cz + 0.55, 0.9, 0.05, 0.55, 0.015, Math.PI / 2)); // belati
    b.cyl(cx - 0.35, Y + 1.04, cz + 0.55, 0.16, 0.1, '#8b6a2a', { seg: 10 }); b.cyl(cx - 0.35, Y + 1.13, cz + 0.55, 0.13, 0.015, '#4a0a0c', { seg: 10, outline: false });
    // kitab terbuka yang melayang di atas altar
    const w = new WorldBuilder(), P = putter(w, new THREE.Matrix4());
    for (const s of [-1, 1]) { P(GEO.box, '#2c1712', s * 0.27, 0, 0, 0.54, 0.05, 0.72, 0, s * 0.22); P(GEO.box, '#d2c191', s * 0.255, 0.05, 0, 0.48, 0.06, 0.66, 0, s * 0.22); for (let k = 0; k < 6; k++) P(GEO.box, '#5a1512', s * 0.255, 0.085, -0.24 + k * 0.09, 0.34, 0.012, 0.02, 0, s * 0.22, 0, false); }
    this.relic = w.build(sharedMaterials.world, sharedMaterials.outline).group;
    g.add(this.relic);

    // sepuluh sosok berjubah mengelilingi altar, tangan terkatup memegang lilin
    const eye = new THREE.MeshBasicMaterial({ color: '#ff3a1c' });
    CULTISTS.forEach((p, k) => {
      const cb = at(p.x, p.z), m = trs(p.x, Y, p.z, p.yaw, 1.12, 1.12 + (k % 3) * 0.05, 1.12), q = putter(cb, m), cloth = k % 2 ? '#2a1518' : '#1f1a20', dark = '#140d10';
      q(robe, cloth, 0, 0, 0, 1);
      q(hood, cloth, 0, 1.5, -0.01, 1, 1, 1.08, 0.12);
      q(ball, K, 0, 1.68, 0.1, 0.15, 0.17, 0.12, 0, 0, 0, false); // wajah: hanya kegelapan
      q(GEO.box, '#5e1417', 0, 1.02, 0.29, 0.13, 0.95, 0.02);
      for (const s of [-1, 1]) { q(limb, cloth, s * 0.23, 1.2, 0.16, 0.11, 0.52, 0.11, -0.95, s * -0.42); q(ball, '#8d8378', s * 0.05, 1.12, 0.42, 0.045, 0.06, 0.045); }
      q(GEO.cone8, dark, 0, 0.05, 0, 0.5, 0.1, 0.5, 0, 0, 0, false);
      const f = new THREE.Vector3(0, 1.36, 0.43).applyMatrix4(m);
      q(GEO.cyl6, '#d9caa2', 0, 1.23, 0.43, 0.03, 0.22, 0.03);
      flame(f.x, f.y + 0.08, f.z, 0.9);
      for (const s of [-1, 1]) { const e = new THREE.Mesh(ball, eye); e.position.set(s * 0.055, 1.71, 0.215).applyMatrix4(m); e.scale.setScalar(0.017); e.userData.noComicEdge = true; g.add(e); }
      solid(p.x, 0, p.z, 0.8, 1.9, 0.8, p.yaw);
    });
    // tungku api besar
    const bowl = lathe([[0.16, 0], [0.45, 0.12], [0.62, 0.36], [0.66, 0.44], [0.55, 0.42]], 12);
    const tongue = lathe([[0.55, 0], [1, 0.2], [0.8, 0.45], [0.35, 0.75], [0, 1]], 7), fire = ['#e8420f', '#ff7a18', '#ffd257'].map((c) => new THREE.MeshBasicMaterial({ color: c, fog: false }));
    for (const p of BRAZIERS) {
      const q = putter(at(p.x, p.z), trs(p.x, Y, p.z));
      for (let k = 0; k < 3; k++) { const a = k * 2.094; q(GEO.cyl6, '#33343a', Math.sin(a) * 0.32, 0.5, Math.cos(a) * 0.32, 0.05, 1.05, 0.05, Math.cos(a) * -0.22, Math.sin(a) * 0.22); }
      q(bowl, '#3a3b42', 0, 0.92, 0, 1); q(ball, '#30100a', 0, 1.24, 0, 0.5, 0.12, 0.5, 0, 0, 0, false);
      // lidah api: jingga di luar, kuning di dalam, masing-masing bergoyang sendiri
      for (let k = 0; k < 13; k++) {
        const a = k * 2.4, inner = k > 8, r = inner ? 0.12 : 0.18 + (k % 3) * 0.12, h = (inner ? 0.42 : 0.62) + (k % 4) * 0.13, f = new THREE.Mesh(tongue, fire[inner ? 2 : k % 2]);
        f.position.set(p.x + Math.cos(a) * r, Y + 1.24, p.z + Math.sin(a) * r); f.scale.set(inner ? 0.12 : 0.17, h, inner ? 0.12 : 0.17); f.userData.noComicEdge = true;
        g.add(f); this.fires.push({ o: f, h, k: k + p.x });
      }
      solid(p.x, 0, p.z, 1.1, 1.5, 1.1);
    }
    // batu berdiri dengan simbol terukir yang menyala redup
    const marks = [0, 1, 2, 3].map((k) => new THREE.MeshBasicMaterial({ map: symbol(k, '#1c0f0e', '#c8331c') }));
    MONOLITHS.forEach((p, k) => {
      const lean = rr(-0.05, 0.05), m = trs(p.x, Y, p.z, p.yaw, 1, 1, 1, 0, lean), q = putter(at(p.x, p.z), m);
      q(GEO.box, '#55504e', 0, 1.35, 0, 1.25, 2.7, 0.5); q(GEO.cone4, '#55504e', 0, 2.95, 0, 0.88, 0.55, 0.35, 0, 0, Math.PI / 4 * 0); q(GEO.box, '#3d3937', 0, 0.12, 0, 1.6, 0.24, 0.85);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), marks[k % 4]);
      s.applyMatrix4(m.clone().multiply(trs(0, 1.75, 0.262)));
      g.add(s);
      solid(p.x, 0, p.z, 1.3, 2.8, 0.6, p.yaw);
      for (let n = 0; n < 3; n++) { const v = new THREE.Vector3(rr(-0.7, 0.7), 0, rr(0.55, 0.9)).applyMatrix4(m), h = rr(0.12, 0.3); at(v.x, v.z).cyl(v.x, Y, v.z, 0.06, h, '#d9caa2', { seg: 6, outline: false }); flame(v.x, Y + h + 0.1, v.z); }
      if (k % 2) { const v = new THREE.Vector3(1.2, 0, 0.5).applyMatrix4(m); bones(v.x, v.z); }
    });
    // sangkar besi dan jimat tulang bergantung dari langit-langit
    for (const [dx, dz] of [[-7, -12], [8, 12], [18, -12], [-19, 12]]) {
      const x = cx + dx, z = cz + dz, cb = at(x, z);
      chain(x, z, HALL_H - 0.4, 15);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; cb.cyl(x + Math.cos(a) * 0.48, Y + 3.2, z + Math.sin(a) * 0.48, 0.025, 1.75, '#33343a', { seg: 6, outline: false }); }
      for (const h of [3.2, 4.1, 4.93]) cb.cyl(x, Y + h, z, 0.52, 0.06, '#33343a', { seg: 10 });
      cb.add(GEO.cone8, '#33343a', trs(x, Y + 5.2, z, 0, 0.52, 0.45, 0.52));
      skull(x, 3.27, z, rr(0, 6)); cb.add(GEO.cyl6, '#cfc6ae', trs(x + 0.15, Y + 3.32, z, 0.6, 0.035, 0.5, 0.035, Math.PI / 2), { outline: false });
    }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + 0.2, r = 4.9 + (k % 3) * 2.3, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.85, L = rr(2.2, 3.2), t = HALL_H - L, cb = at(x, z);
      cb.cyl(x, Y + t, z, 0.012, L, '#6b5a3c', { seg: 6, outline: false });
      if (k % 3 === 0) skull(x, t - 0.2, z, rr(0, 6), 0.75);
      else for (let n = 0; n < 3; n++) cb.add(GEO.cyl6, '#cfc6ae', trs(x, Y + t - n * 0.12, z, rr(0, 6), 0.022, 0.34 - n * 0.07, 0.022, Math.PI / 2), { outline: false });
    }
    // panji merah tua di dinding barat & timur
    const R = ROOMS.ritual;
    const crest = new THREE.MeshBasicMaterial({ map: symbol(3, '#4d0f12', '#1a0506'), color: '#6a5a58' });
    for (const [x, ry] of [[R.x0 + 0.12, Math.PI / 2], [R.x1 - 0.12, -Math.PI / 2]] as const) for (const dz of [-14, -3.5, 3.5, 14]) {
      if (x < cx && Math.abs(dz) < 5) continue; // pintu gerbang
      const m = trs(x, Y, cz + dz * 0.99, ry), q = putter(at(x, cz + dz), m);
      q(GEO.box, '#4d0f12', 0, 4.4, 0, 1.7, 3.6, 0.06); for (const s of [-1, 1]) q(GEO.cone4, '#4d0f12', s * 0.42, 2.4, 0, 0.6, 0.5, 0.05, Math.PI); q(GEO.cyl6, '#33343a', 0, 6.25, 0.04, 0.05, 2.0, 0.05, 0, Math.PI / 2);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), crest); s.applyMatrix4(m.clone().multiply(trs(0, 4.6, 0.05))); g.add(s);
    }
  }

  // ================= 2. BALAI MANEKIN =================
  private mannequins(): void {
    const { at, solid, rr, rubble } = this.kit, g = this.hallGroup.mannequins;
    // ---------- kepala: dibuat terpisah karena bisa menoleh ----------
    const headOf = (fn: (q: Put) => void) => { const w = new WorldBuilder(); fn(putter(w, new THREE.Matrix4())); const o = w.build(sharedMaterials.world, sharedMaterials.outline).group; o.traverse((c) => { c.castShadow = c.receiveShadow = false; c.frustumCulled = true; }); return o; };
    const glint = new THREE.MeshBasicMaterial({ color: '#f2ead2' });
    const face = (q: Put, skin: string, shade: string) => {
      q(limb, shade, 0, 0.02, -0.01, 0.052, 0.16, 0.052);
      q(ball, skin, 0, 0.2, -0.012, 0.122, 0.152, 0.138); q(ball, skin, 0, 0.115, 0.03, 0.082, 0.082, 0.092);
      for (const s of [-1, 1]) { q(ball, shade, s * 0.047, 0.197, 0.106, 0.034, 0.024, 0.02, 0, 0, 0, false); q(ball, K, s * 0.047, 0.194, 0.114, 0.023, 0.017, 0.016, 0, 0, 0, false); q(GEO.box, shade, s * 0.047, 0.232, 0.121, 0.05, 0.008, 0.012, 0, s * -0.12, 0, false); }
      q(GEO.cone4, skin, 0, 0.166, 0.128, 0.017, 0.07, 0.026, -0.18, 0, 0, false);
      q(GEO.box, '#4f2a28', 0, 0.098, 0.121, 0.05, 0.008, 0.01, 0, 0, 0, false);
    };
    const crack = (q: Put) => { for (const [x, y, r, l] of [[0.05, 0.27, 0.5, 0.09], [0.075, 0.215, -0.35, 0.07], [0.058, 0.155, 0.4, 0.07]]) q(GEO.box, K, x, y, 0.103 - Math.abs(y - 0.2) * 0.35, 0.007, l, 0.02, 0, r, 0.45, false); };
    const HEADS = [
      headOf((q) => { face(q, '#b8aa92', '#8d8069'); crack(q); }),
      headOf((q) => { // rambut palsu kusut
        face(q, '#bcae98', '#8d8069'); q(ball, '#1b1618', 0, 0.245, -0.035, 0.142, 0.13, 0.138);
        for (let k = 0; k < 11; k++) { const a = 0.75 + (k / 10) * (Math.PI * 2 - 1.5); q(GEO.cone4, '#1b1618', Math.sin(a) * 0.125, 0.09, Math.cos(a) * 0.125 - 0.02, 0.045, 0.4 + (k % 3) * 0.07, 0.03, Math.PI, 0, a); }
      }),
      headOf((q) => { // separuh wajahnya pecah, gelap di dalam
        face(q, '#a99c88', '#7d715e'); q(ball, K, 0.068, 0.22, 0.066, 0.068, 0.082, 0.07); crack(q);
        for (let k = 0; k < 5; k++) q(GEO.cone4, '#a99c88', 0.068 + Math.cos(k * 1.26) * 0.07, 0.22 + Math.sin(k * 1.26) * 0.085, 0.1, 0.02, 0.04, 0.012, 0, k * 1.26 + 1.57);
      }),
      headOf((q) => { // patung batu berkerudung
        face(q, '#8f8c88', '#6a6764'); q(hood, '#7d7a77', 0, -0.02, -0.045, 0.82, 0.83, 0.86, 0.06);
      }),
      headOf((q) => { // ditutup kain: hanya dua lubang mata
        q(limb, '#8f8a7c', 0, 0.02, 0, 0.06, 0.14, 0.06); q(ball, '#a8a292', 0, 0.19, 0, 0.15, 0.18, 0.165); q(GEO.cyl10, '#5e4c33', 0, 0.045, 0, 0.09, 0.03, 0.09);
        for (const s of [-1, 1]) q(ball, K, s * 0.055, 0.2, 0.135, 0.028, 0.036, 0.03, 0, 0, 0, false);
        for (const s of [-1, 0, 1]) q(GEO.box, '#5e564a', s * 0.028, 0.1, 0.143, 0.006, 0.035, 0.01, 0, 0, 0, false);
      }),
    ];
    const addHead = (kind: number, m: THREE.Matrix4, body: number, s: number, tilt: number) => {
      const o = new THREE.Group(), h = HEADS[kind].clone();
      h.rotation.z = tilt; o.add(h);
      for (const e of [-1, 1]) { if (kind === 2 && e > 0) continue; const y = new THREE.Mesh(ball, glint), off = kind === 4 ? 0.055 : 0.047; y.position.set(e * off, kind === 4 ? 0.2 : 0.195, kind === 4 ? 0.158 : 0.128); y.scale.setScalar(0.0095); y.userData.noComicEdge = true; h.add(y); }
      o.position.setFromMatrixPosition(m); o.scale.setScalar(s); o.rotation.order = 'YXZ'; o.rotation.y = body;
      g.add(o);
      this.heads.push({ o, x: o.position.x, y: o.position.y + 0.2 * s, z: o.position.z, body, yaw: 0, pitch: 0 });
    };
    const podium = (x: number, z: number, w: number, h: number, ry: number) => {
      const q = putter(at(x, z), trs(x, Y, z, ry));
      q(GEO.box, '#4b4745', 0, 0.09, 0, w + 0.32, 0.18, w + 0.32); q(GEO.box, '#6f6a66', 0, h / 2, 0, w, h, w); q(GEO.box, '#827c76', 0, h - 0.07, 0, w + 0.2, 0.14, w + 0.2);
      q(GEO.box, '#8a6b2c', 0, h * 0.55, w / 2 + 0.012, w * 0.5, 0.2, 0.03);
      solid(x, 0, z, w + 0.1, h + 1.9, w + 0.1, ry);
    };
    PODIUMS.forEach((p, k) => {
      const h = [0.95, 1.35, 1.1, 1.6, 0.85][(k * 3) % 5], ry = p.yaw + rr(-0.16, 0.16), type = (k * 5 + (k >> 2)) % 7, m = trs(p.x, Y + h, p.z, ry, 1.08, 1.08, 1.08), q = putter(at(p.x, p.z), m);
      podium(p.x, p.z, 1.1, h, p.yaw);
      const skin = ['#b8aa92', '#a99c88', '#bcae98'][k % 3], joint = '#5a4c3c';
      const neck = (y: number, z = 0) => m.clone().multiply(trs(0, y, z));
      if (type === 3) { // patung batu berjubah, tangan terkatup
        q(robe, '#827f7b', 0, 0, 0, 0.96); for (const s of [-1, 1]) q(limb, '#8f8c88', s * 0.2, 1.17, 0.15, 0.08, 0.5, 0.08, -0.95, s * -0.42); q(ball, '#8f8c88', 0, 1.1, 0.38, 0.07, 0.09, 0.06);
        addHead(3, neck(1.52), ry, 1.1, 0); return;
      }
      if (type === 6) { // manekin tertutup kain
        q(robe, '#a8a292', 0, 0, 0, 0.92, 0.98, 0.92); q(GEO.cyl10, '#5e4c33', 0, 0.98, 0, 0.27, 0.035, 0.27);
        addHead(4, neck(1.53), ry, 1.12, rr(-0.18, 0.18)); return;
      }
      // boneka toko tua: badan, sendi bola, anggota badan terpisah
      const dress = type === 1 || type === 4, col = ['#5c2026', '#27384a', '#4b4a35'][k % 3];
      q(torso, dress ? col : skin, 0, 0.86, 0, 1, 1, 0.68);
      if (dress) { q(skirt, col, 0, 0.14, 0, 1, 1, 0.9); q(GEO.cyl10, '#c9bfa6', 0, 1.42, 0, 0.09, 0.03, 0.075); for (let n = 0; n < 4; n++) q(GEO.cone4, '#1a1417', Math.sin(n * 1.7) * 0.3, 0.24, Math.cos(n * 1.7) * 0.27, 0.07, 0.24, 0.02, 0, 0, n * 1.7, false); }
      for (const s of [-1, 1]) {
        const step = s * 0.05;
        q(limb, skin, s * 0.082, 0.66, step * 0.5, 0.078, 0.42, 0.082, -step); q(ball, joint, s * 0.084, 0.45, step, 0.05); q(limb, skin, s * 0.086, 0.25, step, 0.054, 0.4, 0.056); q(ball, skin, s * 0.088, 0.03, step + 0.04, 0.045, 0.034, 0.1);
        if (type === 5 && s > 0) { q(ball, joint, s * 0.2, 1.36, 0, 0.05); continue; } // lengannya hilang
        // pose lengan: turun, menunjuk ke bawah, atau terulur ke arah pemain
        const up = type === 2 ? 1.25 : type === 0 && s < 0 ? 0.95 : dress ? 0.3 : 0.1, bend = type === 0 && s < 0 ? 0.5 : type === 2 ? 0.25 : 0.35;
        const sh = new THREE.Vector3(s * 0.2, 1.36, 0), el = sh.clone().add(new THREE.Vector3(s * 0.05, -Math.cos(up) * 0.29, Math.sin(up) * 0.29)), a2 = up + bend, ha = el.clone().add(new THREE.Vector3(s * -0.02, -Math.cos(a2) * 0.27, Math.sin(a2) * 0.27));
        const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, ang: number, c: string) => q(limb, c, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, a.distanceTo(b), r, -ang, 0);
        q(ball, joint, sh.x, sh.y, sh.z, 0.052); bar(sh, el, 0.048, up, dress ? col : skin); q(ball, joint, el.x, el.y, el.z, 0.038); bar(el, ha, 0.036, a2, skin);
        q(ball, skin, ha.x, ha.y, ha.z, 0.036, 0.045, 0.03); for (let f = -1; f <= 1; f++) q(GEO.cyl6, skin, ha.x + f * 0.019, ha.y - Math.cos(a2) * 0.07, ha.z + Math.sin(a2) * 0.07, 0.008, 0.09, 0.008, -a2, 0, 0, false);
      }
      q(GEO.cyl6, '#33343a', 0, 0.45, -0.17, 0.016, 0.9, 0.016, 0, 0, 0, false);
      addHead(dress ? 1 : type === 5 ? 2 : 0, neck(1.5), ry, 1.12, rr(-0.22, 0.22));
    });
    // patung raksasa tertunduk di pusat balai, diterangi cahaya pucat dari atas
    const { x, z } = GIANT, m = trs(x, Y + 1.7, z, 0, 2.15, 2.15, 2.15), q = putter(at(x, z), m), S = '#8a8784', S2 = '#77746f';
    const pb = at(x, z);
    pb.box(x, Y, z, 5.2, 0.35, 5.2, '#4b4745'); pb.box(x, Y + 0.35, z, 4.3, 0.35, 4.3, '#5d5956'); pb.box(x, Y + 0.7, z, 2.9, 0.85, 2.9, '#6f6a66'); pb.box(x, Y + 1.55, z, 3.2, 0.15, 3.2, '#827c76');
    solid(x, 0, z, 5.2, 0.7, 5.2); solid(x, 0.7, z, 3.0, 5, 3.0);
    q(robe, S, 0, 0, 0, 1.12, 1.02, 1.05);
    for (const s of [-1, 1]) { q(limb, S, s * 0.33, 1.28, 0.1, 0.1, 0.5, 0.1, -0.5, s * 0.5); q(limb, S, s * 0.4, 1.1, 0.42, 0.07, 0.5, 0.07, -1.35, s * -0.12); q(ball, S2, s * 0.37, 1.16, 0.67, 0.07, 0.03, 0.1); for (let f = -1; f <= 1; f++) q(GEO.cyl6, S2, s * 0.37 + f * 0.035, 1.16, 0.79, 0.013, 0.13, 0.013, Math.PI / 2); }
    addHead(3, m.clone().multiply(trs(0, 1.58, 0)), 0, 2.5, 0);
    for (let k = 0; k < 7; k++) { const a = k * 0.9; const px = x + Math.cos(a) * 2.35, pz = z + Math.sin(a) * 2.35, h = 0.15 + (k % 3) * 0.1; pb.cyl(px, Y + 0.35, pz, 0.06, h, '#d9caa2', { seg: 6, outline: false }); this.kit.flame(px, Y + 0.45 + h, pz); }
    // anggota badan manekin berserakan dan podium kosong yang roboh
    for (const [dx, dz] of [[-15, -7], [-9, 7.2], [9, -7], [15, 7], [3, 13], [-3, -13.2], [20.5, 0.8], [-20.5, 1]]) {
      const bx = x + dx, bz = z + dz, w = at(bx, bz);
      w.add(limb, '#a99c88', trs(bx, Y + 0.06, bz, rr(0, 6), 0.06, 0.5, 0.06, Math.PI / 2)); w.add(limb, '#b8aa92', trs(bx + 0.4, Y + 0.05, bz + 0.25, rr(0, 6), 0.045, 0.38, 0.045, Math.PI / 2)); w.add(ball, '#5a4c3c', trs(bx + 0.15, Y + 0.05, bz - 0.2, 0, 0.05, 0.05, 0.05));
      rubble(bx - 0.5, bz + 0.2);
    }
  }

  // ================= 3. AULA CERMIN =================
  private mirrors(): void {
    const { at, solid, kit } = { ...this.kit, kit: this.kit }, g = this.hallGroup.mirrors, R = ROOMS.mirrors, ghost = silhouette();
    const gold = '#8a6d2f', gold2 = '#6b5324', gold3 = '#a5853d';
    /** bingkai emas kusam: tiang berukir, mahkota, dan sulur */
    const frame = (x: number, z: number, ry: number, P: typeof PANE, back: boolean) => {
      const q = putter(at(x, z), trs(x, Y, z, ry)), w = P.w / 2 + 0.1, top = P.y0 + P.h;
      q(GEO.box, gold2, 0, 0.14, 0, P.w + 0.62, 0.28, 0.62); q(GEO.box, gold, 0, 0.29, 0, P.w + 0.42, 0.1, 0.44);
      for (const s of [-1, 1]) {
        q(GEO.box, gold, s * w, (top + 0.2) / 2, 0, 0.2, top - 0.2, 0.26); q(GEO.box, gold3, s * w, (top + 0.2) / 2, 0, 0.08, top - 0.5, 0.31, 0, 0, 0, false);
        for (const y of [0.6, 1.5, 2.4, 3.3]) q(ball, gold3, s * w, y, 0, 0.13, 0.1, 0.17);
        q(GEO.cone6, gold, s * w, top + 0.18, 0, 0.12, 0.46, 0.12); q(ball, gold3, s * w, top + 0.42, 0, 0.075);
      }
      // lengkung atas mengikuti kaca
      const r = P.w / 2, ky = P.y0 + P.h - r * 0.62;
      for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; q(GEO.box, k % 2 ? gold : gold3, Math.cos(a) * (r + 0.07), ky + Math.sin(a) * (r * 0.62 + 0.09), 0, 0.34, 0.22, 0.27, 0, a + Math.PI / 2); }
      q(ball, gold3, 0, top + 0.2, 0, 0.2, 0.24, 0.17); q(GEO.cone4, gold, 0, top + 0.52, 0, 0.13, 0.42, 0.09);
      for (const s of [-1, 1]) { q(ball, gold, s * 0.3, top + 0.12, 0, 0.17, 0.09, 0.13, 0, s * -0.5); q(ball, gold2, s * 0.52, top + 0.02, 0, 0.12, 0.07, 0.11, 0, s * -0.7); }
      if (back) q(GEO.box, '#241f1c', 0, P.y0 + P.h * 0.47, -0.1, P.w, P.h * 0.94, 0.05, 0, 0, 0, false);
    };
    for (const z of MIRROR_ROWS) for (const x of MIRROR_X) { frame(x, z, 0, PANE, false); solid(x, 0, z, PANE.w + 0.4, 4.2, 0.4); }
    for (const [k, z] of [['north', R.z0 + 0.2], ['south', R.z1 - 0.2]] as const) for (const x of WALL_MIRRORS[k]) { frame(x, z, k === 'north' ? 0 : Math.PI, WALL_PANE, true); solid(x, 0, z, WALL_PANE.w + 0.4, 4.6, 0.5); }

    const face = (z: number, dir: 1 | -1, xs: number[], P: typeof PANE) => {
      const pos: number[] = [], pane: number[] = [], s = paneShape(P.w, P.h).toNonIndexed(), sp = s.getAttribute('position');
      for (const x of xs) for (let i = 0; i < sp.count; i++) { pos.push(x + sp.getX(i) * dir, Y + P.y0 + sp.getY(i), z); pane.push(sp.getX(i) / (P.w / 2), (sp.getY(i) / P.h) * 2 - 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('pane', new THREE.Float32BufferAttribute(pane, 2));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? dir : 0)), 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      const mat = new THREE.ShaderMaterial({ vertexShader: MIRROR_VERT, fragmentShader: MIRROR_FRAG, uniforms: {
        tRefl: { value: null }, tGhost: { value: ghost }, uProj: { value: new THREE.Matrix4() }, uLive: { value: 0 }, uPass: this.pass, uTime: this.time,
        uGhostX: { value: 0 }, uGhostV: { value: 0 }, uGhostDir: { value: 1 }, uFog: this.fogC, uFogR: this.fogR, uCam: this.cam3,
      } });
      const mesh = new THREE.Mesh(geo, mat);
      g.add(mesh);
      this.faces.push({ z, dir, x: xs, w: P.w, mesh, mat, live: 0, ghost: { x: 0, v: 0, t: 0 } });
    };
    for (const z of MIRROR_ROWS) { face(z + 0.06, 1, MIRROR_X, PANE); face(z - 0.06, -1, MIRROR_X, PANE); }
    face(R.z0 + 0.28, 1, WALL_MIRRORS.north, WALL_PANE); face(R.z1 - 0.28, -1, WALL_MIRRORS.south, WALL_PANE);

    // kabut tipis berlapis di atas lantai
    this.mist = new THREE.ShaderMaterial({ vertexShader: MIRROR_VERT, fragmentShader: MIST_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: this.time, uCam: this.cam3, uDense: { value: 0.3 }, uTint: { value: new THREE.Color('#5d7a84') } } });
    for (const [h, id] of [[0.18, 'mirrors'], [0.42, 'mirrors'], [0.72, 'mirrors'], [1.05, 'mirrors']] as const) {
      const H = ROOMS[id], p = new THREE.PlaneGeometry(H.x1 - H.x0, H.z1 - H.z0);
      p.setAttribute('pane', new THREE.Float32BufferAttribute([-1, 1, 1, 1, -1, -1, 1, -1], 2));
      const m = new THREE.Mesh(p, this.mist); m.rotation.x = -Math.PI / 2; m.position.set(H.x, Y + h, H.z); m.userData.noComicEdge = true; m.renderOrder = 5;
      this.hallGroup[id].add(m);
    }
    // sosok samar yang sesekali menyeberang di balik kabut
    const p = new THREE.PlaneGeometry(1.35, 2.7);
    p.setAttribute('pane', new THREE.Float32BufferAttribute([-1, 1, 1, 1, -1, -1, 1, -1], 2));
    this.phantom = new THREE.Mesh(p, new THREE.ShaderMaterial({ vertexShader: MIRROR_VERT, fragmentShader: PHANTOM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { tGhost: { value: ghost }, uTime: this.time, uV: { value: 0 } } }));
    this.phantom.visible = false; this.phantom.userData.noComicEdge = true; this.phantom.renderOrder = 6;
    g.add(this.phantom);
    // kaca pecah di kaki beberapa cermin
    for (const [x, z] of [[MIRROR_X[1], MIRROR_ROWS[0] + 1], [MIRROR_X[6], MIRROR_ROWS[1] - 1], [MIRROR_X[8], MIRROR_ROWS[0] - 1]]) for (let k = 0; k < 7; k++) { const px = x + kit.rr(-0.7, 0.7), pz = z + kit.rr(-0.35, 0.35); at(px, pz).add(GEO.cone4, k % 2 ? '#7f979c' : '#4e6268', trs(px, Y + 0.02, pz, kit.rr(0, 6), kit.rr(0.07, 0.17), 0.02, kit.rr(0.04, 0.1))); }
    // lampu gantung berdebu di lorong tengah
    for (const x of [R.x - 13, R.x, R.x + 13]) {
      const b = at(x, R.z); kit.chain(x, R.z, HALL_H - 0.4, 9);
      b.cyl(x, Y + 5.75, R.z, 0.1, 0.5, gold, { seg: 10 });
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, ax = x + Math.cos(a), az = R.z + Math.sin(a); b.add(GEO.cyl6, gold, trs(x + Math.cos(a) * 0.5, Y + 5.8, R.z + Math.sin(a) * 0.5, -a, 0.03, 1.0, 0.03, 0, Math.PI / 2)); b.cyl(ax, Y + 5.8, az, 0.09, 0.07, gold3, { seg: 6 }); b.cyl(ax, Y + 5.87, az, 0.035, 0.16, '#cfc6ae', { seg: 6, outline: false }); if (k % 3 === 0) kit.flame(ax, Y + 6.12, az, 0.8); }
    }
  }

  /** dipanggil tiap bingkai selama pemain di bawah tanah */
  update(dt: number, t: number, player: THREE.Vector3, camera: THREE.PerspectiveCamera, fog: THREE.Fog, sound: (s: HallSound, vol: number) => void): void {
    this.time.value = t; this.lastCam = camera;
    this.cam3.value.copy(camera.position);
    this.fogC.value.copy(fog.color); this.fogR.value.set(fog.near, fog.far);
    const id = roomAt(player.x, player.z)?.id;
    this.hall = id === 'ritual' || id === 'mannequins' || id === 'mirrors' ? id : null;
    for (const h of ['ritual', 'mannequins', 'mirrors'] as const) { const R = ROOMS[h]; this.hallGroup[h].visible = player.x > R.x0 - 34 && player.x < R.x1 + 34; }

    // ---------- ritual ----------
    const beat = 0.5 + 0.5 * Math.sin(t * 1.5);
    (this.sigil.material as THREE.MeshBasicMaterial).color.setScalar(0.6 + 0.5 * beat * beat);
    this.sigil.rotation.z = t * 0.035;
    this.relic.position.set(ALTAR.x, Y + 1.95 + Math.sin(t * 0.9) * 0.09, ALTAR.z);
    this.relic.rotation.set(0.35, t * 0.25, Math.sin(t * 0.7) * 0.06);

    if (this.hallGroup.ritual.visible) for (const f of this.fires) { f.o.scale.y = f.h * (0.8 + 0.28 * Math.sin(t * 9 + f.k * 2.1) * Math.sin(t * 5.3 + f.k)); f.o.rotation.set(Math.sin(t * 4 + f.k) * 0.13, 0, Math.cos(t * 3.4 + f.k * 1.7) * 0.13); }

    // ---------- kepala manekin: hampir diam saat dilihat, menoleh cepat begitu lepas dari pandangan ----------
    if (this.hallGroup.mannequins.visible) {
      this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const h of this.heads) {
        const dx = player.x - h.x, dz = player.z - h.z, d = Math.hypot(dx, dz);
        if (d > 32) continue;
        const a = Math.atan2(dx, dz) - h.body, want = THREE.MathUtils.clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.45, 1.45);
        const pitch = THREE.MathUtils.clamp(Math.atan2(h.y - player.y - 0.6, d), -0.2, 0.85);
        const k = this.frustum.containsPoint(this.v.set(h.x, h.y, h.z)) ? 0.32 * dt : 2.6 * dt;
        h.yaw += THREE.MathUtils.clamp(want - h.yaw, -k, k);
        h.pitch += THREE.MathUtils.clamp(pitch - h.pitch, -k, k);
        h.o.rotation.set(h.pitch, h.body + h.yaw, 0);
      }
    }

    // ---------- bunyi pelan khas aula ----------
    if (this.hall && (this.soundT -= dt) < 0) { this.soundT = 7 + Math.random() * 7; sound(this.hall === 'mannequins' ? 'creak' : 'whisper', 0.5); }

    // ---------- siluet di cermin & di kabut ----------
    for (const f of this.faces) {
      const G = f.ghost, u = f.mat.uniforms;
      if (G.t > 0) { G.t -= dt; G.x += G.v * dt; }
      u.uGhostX.value = G.x; u.uGhostDir.value = G.v < 0 ? -1 : 1;
      u.uGhostV.value = THREE.MathUtils.clamp(Math.min(G.t, 6.5 - G.t) * 1.2, 0, 1) * (G.t > 0 ? 1 : 0);
    }
    const P = (this.phantom.material as THREE.ShaderMaterial).uniforms;
    if (this.ph.len > 0) {
      this.ph.t += dt;
      const k = this.ph.t / this.ph.len;
      P.uV.value = Math.sin(Math.min(1, k) * Math.PI);
      this.phantom.position.x += this.ph.vx * dt;
      this.phantom.rotation.y = Math.atan2(camera.position.x - this.phantom.position.x, camera.position.z - this.phantom.position.z);
      if (k >= 1) { this.ph = { t: 0, len: 0, vx: 0 }; this.phantom.visible = false; }
    }
    if (this.hall === 'mirrors' && (this.ghostT -= dt) < 0) {
      this.ghostT = 7 + Math.random() * 8;
      this.apparition(player, camera);
      sound('whisper', 0.7);
    }
  }

  /** munculkan satu siluet: di deretan cermin yang sedang terlihat, atau di kabut di kejauhan */
  apparition(player: THREE.Vector3, camera: THREE.PerspectiveCamera, mist = Math.random() < 0.35): void {
    camera.getWorldDirection(this.v);
    const dir = Math.random() < 0.5 ? -1 : 1, f = this.pickFaces(camera)[0];
    if (f && !mist) { const x = camera.position.x + (this.v.x / Math.max(0.35, Math.abs(this.v.z))) * Math.abs(f.z - camera.position.z); f.ghost = { x: THREE.MathUtils.clamp(x, player.x - 9, player.x + 9) - dir * 4.2, v: dir * 1.35, t: 6.5 }; return; }
    const R = ROOMS.mirrors, x = THREE.MathUtils.clamp(player.x + this.v.x * 11, R.x0 + 3, R.x1 - 3), z = THREE.MathUtils.clamp(player.z + this.v.z * 11, R.z0 + 2, R.z1 - 2);
    if (Math.hypot(x - player.x, z - player.z) < 7) return; // tidak pernah tepat di depan mata
    this.phantom.position.set(x - dir * 1.6, Y + 1.45, z); this.phantom.visible = true;
    this.ph = { t: 0, len: 4.2, vx: dir * 0.8 };
  }

  /** bidang cermin yang menghadap kamera dan dekat, yang paling terlihat lebih dulu */
  private pickFaces(camera: THREE.PerspectiveCamera): Face[] {
    const p = camera.position, d = camera.getWorldDirection(new THREE.Vector3());
    const score = (f: Face) => { const dist = (p.z - f.z) * f.dir; return dist < 0.1 || dist > 13 ? -1 : 1.3 - d.z * f.dir - dist / 13; };
    return this.faces.map((f) => [f, score(f)] as const).filter((e) => e[1] > 0.12).sort((a, b) => b[1] - a[1]).slice(0, 2).map((e) => e[0]);
  }

  /** pantulan sungguhan: adegan digambar dari balik kaca, bergantian satu bidang per bingkai */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, high: boolean, dt: number): void {
    const on = this.hall === 'mirrors' ? this.pickFaces(camera).slice(0, high ? 2 : 1) : [];
    for (const f of this.faces) if (!on.includes(f)) { f.live = 0; f.mat.uniforms.uLive.value = 0; f.mat.uniforms.tRefl.value = null; } // gambar dilepas supaya bisa dipakai bidang lain
    this.turn++;
    if (!on.length || (!high && this.turn % 2)) { for (const f of on) if (f.live) this.fadeIn(f, dt); return; }
    const f = on.find((o) => !o.live) ?? on[this.turn % on.length];
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.min(high ? 768 : 320, Math.round(size.x * 0.6)), h = Math.max(1, Math.round((w * size.y) / size.x));
    // tiap bidang yang aktif memegang satu dari dua gambar
    if (!f.live) {
      const used = on.filter((o) => o !== f && o.live).map((o) => o.mat.uniforms.tRefl.value);
      while (this.rts.length < 2) this.rts.push(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
      f.mat.uniforms.tRefl.value = this.rts.find((r) => !used.includes(r.texture))!.texture;
    }
    const rt = this.rts.find((r) => r.texture === f.mat.uniforms.tRefl.value)!;
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);

    // kamera cermin
    const c = this.vcam, p = camera.position, look = camera.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    c.position.set(p.x, p.y, 2 * f.z - p.z);
    c.up.set(up.x, up.y, -up.z);
    c.lookAt(c.position.x + look.x, c.position.y + look.y, c.position.z - look.z);
    c.near = camera.near; c.far = 40;
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.updateMatrixWorld();
    (f.mat.uniforms.uProj.value as THREE.Matrix4).set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // bidang dekat dimiringkan tepat di permukaan kaca, jadi benda di belakang cermin tidak ikut tergambar (Lengyel)
    const pl = new THREE.Plane(new THREE.Vector3(0, 0, f.dir), -f.dir * f.z).applyMatrix4(c.matrixWorldInverse), P = c.projectionMatrix.elements;
    const cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = new THREE.Vector4((Math.sign(cp.x) + P[8]) / P[0], (Math.sign(cp.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    cp.multiplyScalar(2 / cp.dot(q));
    P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1 - 0.003; P[14] = cp.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();

    const old = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    f.mesh.visible = false; this.pass.value = 1;
    try { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, c); }
    finally { renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = auto; f.mesh.visible = true; this.pass.value = 0; }
    this.fadeIn(f, dt);
  }
  private fadeIn(f: Face, dt: number): void { f.live = Math.min(1, f.live + dt * 2.2 + 0.001); f.mat.uniforms.uLive.value = f.live; }
}
