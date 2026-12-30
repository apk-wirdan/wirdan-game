import * as THREE from 'three';
import { TEX, only, picture } from '../engine/cine';
import { curve } from '../engine/materials';

/**
 * SPRITE ANIMATION: papan yang selalu menghadap kamera dan memutar 8 bingkai dari `sprite.webp`
 * (baris 0 percikan air, 1 debu/asap, 2 kupu-kupu, 3 daun gugur). Dua bingkai berurutan
 * dicampur supaya geraknya halus. Satu draw call untuk semuanya.
 */
const MAX = 160;
interface Puff { x: number; y: number; z: number; t: number; life: number; size: number; vy: number }

export class Sprites {
  mesh: THREE.Mesh;
  private a = new Float32Array(MAX * 4);
  private b = new Float32Array(MAX * 4);
  private c = new Float32Array(MAX * 4);
  private g = new THREE.InstancedBufferGeometry();
  private n = 0;
  private puffs: Puff[] = [];
  private step = 0;

  constructor() {
    const q = new THREE.PlaneGeometry(1, 1), g = this.g;
    g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv'));
    for (const [k, v] of [['iA', this.a], ['iB', this.b], ['iC', this.c]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(v, 4).setUsage(THREE.DynamicDrawUsage));
    const map = picture(TEX.sprite); map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { tMap: { value: map }, uCurvature: curve.uCurvature, uCurveCenter: curve.uCurveCenter },
      vertexShader: /* glsl */ `
        attribute vec4 iA, iB, iC; uniform float uCurvature; uniform vec3 uCurveCenter; varying vec2 vUv; varying vec4 vC; varying vec2 vF;
        void main() {
          vUv = uv; vC = iC; vF = iB.zw;
          vec3 w = iA.xyz; vec2 d = w.xz - uCurveCenter.xz; w.y -= dot( d, d ) * uCurvature;
          vec4 v = viewMatrix * vec4( w, 1.0 );
          v.xy += position.xy * iB.xy; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; varying vec2 vUv; varying vec4 vC; varying vec2 vF;
        vec4 fr( float f ) { return texture2D( tMap, vec2( ( mod( f, 8.0 ) + clamp( vUv.x, 0.01, 0.99 ) ) / 8.0, 1.0 - ( vF.x + 1.0 - clamp( vUv.y, 0.01, 0.99 ) ) / 4.0 ) ); }
        void main() {
          float f = floor( vF.y ); vec4 c = vF.x > 1.5 ? fr( f ) : mix( fr( f ), fr( min( f + 1.0, vF.x > 0.5 ? 7.0 : f + 1.0 ) ), fract( vF.y ) );
          c *= vC; if ( c.a < 0.01 ) discard; gl_FragColor = c;
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.name = 'sprite';
    only.cine.push(this.mesh);
  }

  private put(row: number, frame: number, x: number, y: number, z: number, w: number, h: number, r = 1, g = 1, b = 1, a = 1): void {
    if (this.n >= MAX) return;
    const i = this.n++ * 4;
    this.a.set([x, y, z, 0], i); this.b.set([w, h, row, frame], i); this.c.set([r, g, b, a], i);
  }
  /** kepulan debu di kaki */
  dust(x: number, y: number, z: number, size = 0.7): void { if (this.puffs.length < 26) this.puffs.push({ x, y, z, t: 0, life: 0.7 + Math.random() * 0.3, size, vy: 0.35 }); }

  update(dt: number, t: number, running: boolean): void {
    if (!this.mesh.visible) return;
    this.n = 0;
    const p = curve.uCurveCenter.value, near = (x: number, z: number, d: number) => Math.hypot(x - p.x, z - p.z) < d;
    // air mancur bundaran
    if (near(0, 0, 70)) {
      this.put(0, t * 11, 0, 4.5, 0, 2.2, 2.4, 1, 1, 1, 0.9);
      for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283, s = Math.sin(a), c = Math.cos(a); this.put(0, t * 12 + k * 2.7, s * 1.7, 1.55, c * 1.7, 1.0, 2.1, 1, 1, 1, 0.75); this.put(1, (t * 9 + k * 3.1) % 7, s * 1.95, 0.72, c * 1.95, 0.9, 0.4, 1, 1, 1, 0.55); }
    }
    // uap makanan: warung, kedai mi, Kopi Corner, pasar ikan
    for (const [x, y, z] of [[114.5, 2, -4.2], [-90, 2.1, 12], [56.5, 1.3, -11], [-22, 1.5, 14.6]] as const) if (near(x, z, 45)) for (let k = 0; k < 3; k++) { const f = (t * 0.45 + k / 3) % 1; this.put(1, f * 7, x + Math.sin(t + k) * 0.08, y + f * 1.5, z, 0.5 + f, 0.6 + f, 0.95, 0.95, 0.95, 0.5); }
    // kupu-kupu di taman
    for (const [x, z, rx, rz, n] of [[-130, 40, 17, 20, 14], [-27, -57, 16, 4, 7], [0, 0, 6, 6, 4]] as const) if (near(x, z, 55)) for (let k = 0; k < n; k++) {
      const s = 0.12 + (k % 5) * 0.02, a = t * s * 2 + k * 2.4, bx = x + Math.sin(a) * rx * (0.3 + ((k * 37) % 10) / 14) + Math.sin(t * 1.7 + k) * 0.5, bz = z + Math.cos(a * 0.8 + k) * rz * (0.3 + ((k * 53) % 10) / 14);
      const col = [[1, 0.45, 0.12], [0.25, 0.5, 1], [1, 0.85, 0.2], [1, 1, 1]][k % 4]; this.put(2, (t * 15 + k * 3) % 8, bx, 1.1 + Math.sin(t * 2.3 + k * 1.3) * 0.4 + (k % 3) * 0.3, bz, 0.3, 0.3, col[0], col[1], col[2]);
    }
    // daun gugur di sekitar pohon beringin & bukit
    if (p.x < -4 && p.z < -52) for (let k = 0; k < 16; k++) {
      const f = (t * 0.09 + k * 0.137) % 1, cx = Math.floor(p.x / 9 + ((k * 7) % 5) - 2) * 9 + (k * 3.7) % 9, cz = Math.min(-54, Math.floor(p.z / 9 + ((k * 3) % 5) - 2) * 9 + (k * 5.3) % 9);
      this.put(3, (t * 5 + k * 2) % 8, cx + Math.sin(t * 0.9 + k) * 0.8, p.y + 6 - f * 7, cz + Math.cos(t * 0.7 + k) * 0.8, 0.19, 0.19, 0.75, 0.6 + (k % 3) * 0.1, 0.2, Math.min(1, f * 8));
    }
    // debu langkah lari
    this.step -= dt;
    if (running && this.step <= 0) { this.step = 0.17; this.dust(p.x + (Math.random() - 0.5) * 0.25, p.y - 0.2, p.z + (Math.random() - 0.5) * 0.25, 0.45); }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const q = this.puffs[i]; q.t += dt; q.y += q.vy * dt;
      if (q.t >= q.life) { this.puffs.splice(i, 1); continue; }
      const f = q.t / q.life; this.put(1, f * 7, q.x, q.y, q.z, q.size * (0.6 + f), q.size * (0.5 + f * 0.8), 0.72, 0.66, 0.56, 0.7);
    }
    this.g.instanceCount = this.n;
    for (const k of ['iA', 'iB', 'iC']) this.g.getAttribute(k).needsUpdate = true;
  }
}
