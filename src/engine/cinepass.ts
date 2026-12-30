import * as THREE from 'three';
import { pbr } from './pbr';

/**
 * Pasca-proses gaya Sinematik:
 *  1. dunia → HDR (MSAA) + tekstur kedalaman
 *  2. oklusi sudut (SSAO), setengah resolusi, hanya grafis HIGH
 *  3. DEPTH OF FIELD: lingkaran buram (CoC) dari kedalaman → bokeh cakram sudut emas
 *  4. pendar (bloom), pemetaan nada film (ACES), gradasi warna, vinyet, butiran film
 */
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform float uNear, uFar;
float lin( vec2 uv ) { float d = texture2D( tDepth, uv ).x; return uNear * uFar / ( uFar - d * ( uFar - uNear ) ); }
uniform float uFocus, uDead, uFarR, uNearR;
/** jari-jari buram (px): negatif = di depan fokus */
float coc( float z ) {
  float a = max( 0.0, z - uFocus - uDead ), b = max( 0.0, uFocus - uDead * 0.5 - z );
  return uFarR * a / ( a + uFocus * 1.6 + uDead ) - uNearR * min( 1.0, b / max( uFocus, 0.1 ) * 1.6 );
}`;
const HALF = /* glsl */ `
varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uPx; ${DEPTH}
void main() {
  vec3 c = vec3( 0.0 ); float w = 0.0, k = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 u = vUv + ( vec2( i & 1, i >> 1 ) - 0.5 ) * uPx; vec3 s = min( texture2D( tColor, u ).rgb, vec3( 12.0 ) );
    float q = 1.0 / ( 1.0 + max( s.r, max( s.g, s.b ) ) ), r = coc( lin( u ) ); c += s * q; w += q; k = abs( r ) > abs( k ) ? r : k;
  }
  gl_FragColor = vec4( c / w, k );
}`;
const BOKEH = /* glsl */ `
varying vec2 vUv; uniform sampler2D tHalf; uniform vec2 uPx; uniform float uMax;
void main() {
  vec4 c0 = texture2D( tHalf, vUv ); float r0 = abs( c0.a );
  if ( uMax < 0.3 ) { gl_FragColor = vec4( c0.rgb, 0.0 ); return; }
  vec3 sum = c0.rgb; float w = 1.0, cover = r0, a = 0.0;
  for ( int i = 1; i < TAPS; i ++ ) {
    a += 2.39996; float d = sqrt( float( i ) / float( TAPS ) ) * uMax;
    vec4 s = texture2D( tHalf, vUv + vec2( cos( a ), sin( a ) ) * d * uPx );
    float r = abs( s.a ); if ( s.a > c0.a ) r = min( r, r0 * 1.6 );                  // latar tidak merembes ke benda di depannya
    float k = smoothstep( d - 1.0, d + 1.0, r ) * ( 1.0 + 0.6 * max( 0.0, dot( s.rgb, vec3( 0.33 ) ) - 0.8 ) );
    sum += s.rgb * k; w += k; if ( s.a < 0.0 ) cover = max( cover, r * smoothstep( d - 1.0, d + 1.0, r ) );
  }
  gl_FragColor = vec4( sum / w, cover );
}`;
const AO = /* glsl */ `
varying vec2 vUv; uniform vec2 uPx, uTan; ${DEPTH}
vec3 P( vec2 u ) { return vec3( ( u * 2.0 - 1.0 ) * uTan, -1.0 ) * lin( u ); }
void main() {
  vec2 uv = vUv + 0.5 * uPx;                              // tepat di tengah piksel kedalaman, bukan di batasnya
  vec3 p = P( uv ); if ( -p.z > 90.0 ) { gl_FragColor = vec4( 1.0 ); return; }
  vec3 l = p - P( uv - vec2( uPx.x, 0.0 ) ), r = P( uv + vec2( uPx.x, 0.0 ) ) - p, d = p - P( uv - vec2( 0.0, uPx.y ) ), u = P( uv + vec2( 0.0, uPx.y ) ) - p;
  vec3 n = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( d.z ) < abs( u.z ) ? d : u ) );
  float a = 6.2832 * fract( 52.9829 * fract( dot( gl_FragCoord.xy, vec2( 0.06711, 0.00584 ) ) ) ), occ = 0.0, rad = min( 0.55 / -p.z / uTan.y * 0.5, 0.12 );
  for ( int i = 0; i < 12; i ++ ) {
    a += 2.39996; float k = sqrt( ( float( i ) + 0.5 ) / 12.0 ); vec3 v = P( uv + vec2( cos( a ) * uTan.y / uTan.x, sin( a ) ) * rad * k ) - p; float q = dot( v, v );
    occ += max( 0.0, dot( v, n ) - 0.02 - 0.002 * -p.z ) / ( q + 0.05 ) * smoothstep( 1.2, 0.0, q );
  }
  gl_FragColor = vec4( vec3( clamp( 1.0 - occ * 0.19, 0.0, 1.0 ) ), 1.0 );
}`;
const BLOOM = /* glsl */ `
varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uDir; uniform float uCut;
vec3 g( vec2 u ) { vec3 c = texture2D( tIn, u ).rgb; return uCut > 0.0 ? c * smoothstep( uCut, uCut * 2.2, max( c.r, max( c.g, c.b ) ) ) : c; }
void main() { vec3 c = g( vUv ) * 0.196; for ( int i = 1; i < 5; i ++ ) { float k = float( i ) * 1.5, w = i == 1 ? 0.175 : i == 2 ? 0.121 : i == 3 ? 0.066 : 0.040; c += ( g( vUv + uDir * k ) + g( vUv - uDir * k ) ) * w; } gl_FragColor = vec4( c, 1.0 ); }`;
const FINAL = /* glsl */ `
varying vec2 vUv; uniform sampler2D tColor, tBlur, tAO, tBloom; uniform vec2 uPx, uPxH; uniform float uAO, uExposure, uTime, uDark; ${DEPTH}
vec3 aces( vec3 v ) {
  v = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * v;
  v = ( v * ( v + 0.0245786 ) - 0.000090537 ) / ( v * ( 0.983729 * v + 0.4329510 ) + 0.238081 );
  return clamp( mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * v, 0.0, 1.0 );
}
void main() {
  vec3 c = texture2D( tColor, vUv ).rgb; float z = lin( vUv );
  vec4 b = texture2D( tBlur, vUv );
  c = mix( c, b.rgb, smoothstep( 0.35, 1.5, max( abs( coc( z ) ), b.a ) ) );
  if ( uAO > 0.0 ) {
    float o = 0.0; for ( int i = 0; i < 9; i ++ ) o += texture2D( tAO, vUv + vec2( i % 3 - 1, i / 3 - 1 ) * uPxH * 1.2 ).r;
    c *= mix( 1.0, o / 9.0, uAO * ( 1.0 - smoothstep( 40.0, 85.0, z ) ) );
  }
  c += texture2D( tBloom, vUv ).rgb * 0.10;
  c = aces( c * uExposure );
  c = mix( c * 12.92, 1.055 * pow( max( c, 0.0 ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c += ( vec3( -0.012, 0.0, 0.020 ) * ( 1.0 - l ) + vec3( 0.020, 0.008, -0.018 ) * l ) * ( 1.0 - uDark );   // bayangan sejuk, terang hangat
  c = mix( vec3( l ), c, 1.10 );
  vec2 v = vUv - 0.5; c *= 1.0 - dot( v, v ) * 0.42;
  c += ( fract( sin( dot( gl_FragCoord.xy + fract( uTime ) * 61.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) * 0.014;
  gl_FragColor = vec4( c, 1.0 );
}`;

export class CinePipeline {
  /** jarak fokus (m) dan kekuatan buram 0…1 */
  focus = 6;
  blur = 0.3;
  dof = true;
  ao = true;
  dark = false;
  exposure = 1;
  private color = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  private half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private bokeh = this.half.clone();
  private aoRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private b1 = this.half.clone();
  private b2 = this.half.clone();
  private scene2 = new THREE.Scene();
  private cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private u: Record<string, THREE.IUniform>;
  private mHalf: THREE.ShaderMaterial; private mBokeh: THREE.ShaderMaterial; private mAO: THREE.ShaderMaterial; private mBloom: THREE.ShaderMaterial; private mFinal: THREE.ShaderMaterial;
  private h = 1;
  private f = 6; private k = 0.3;

  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.color.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    const v2 = () => ({ value: new THREE.Vector2() });
    this.u = {
      tDepth: { value: this.color.depthTexture }, uNear: { value: 0.25 }, uFar: { value: 900 }, uFocus: { value: 6 }, uDead: { value: 2 }, uFarR: { value: 0 }, uNearR: { value: 0 },
      tColor: { value: this.color.texture }, tHalf: { value: this.half.texture }, tBlur: { value: this.bokeh.texture }, tAO: { value: this.aoRT.texture }, tBloom: { value: this.b1.texture },
      uMax: { value: 0 }, uTan: v2(), uAO: { value: 1 }, uExposure: { value: 1 }, uTime: { value: 0 }, uDark: { value: 0 },
    };
    const mk = (fragmentShader: string, extra: Record<string, THREE.IUniform>, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...this.u, ...extra }, defines, depthTest: false, depthWrite: false });
    this.mHalf = mk(HALF, { uPx: v2() }); this.mBokeh = mk(BOKEH, { uPx: v2() }, { TAPS: 40 }); this.mAO = mk(AO, { uPx: v2() });
    this.mBloom = mk(BLOOM, { tIn: { value: null }, uDir: v2(), uCut: { value: 0 } }); this.mFinal = mk(FINAL, { uPx: v2(), uPxH: v2() });
    this.quad.frustumCulled = false; this.scene2.add(this.quad);
  }
  setTaps(n: number): void { if (this.mBokeh.defines.TAPS !== n) { this.mBokeh.defines.TAPS = n; this.mBokeh.needsUpdate = true; } }

  setSize(w: number, h: number, dpr: number, on: boolean): void {
    // target gambar hanya dibuat besar saat gayanya dipakai
    const W = on ? Math.max(4, Math.floor(w * dpr)) : 1, H = on ? Math.max(4, Math.floor(h * dpr)) : 1, W2 = Math.max(1, W >> 1), H2 = Math.max(1, H >> 1), W4 = Math.max(1, W >> 2), H4 = Math.max(1, H >> 2);
    this.h = H2;
    this.color.setSize(W, H); this.half.setSize(W2, H2); this.bokeh.setSize(W2, H2); this.aoRT.setSize(W2, H2); this.b1.setSize(W4, H4); this.b2.setSize(W4, H4);
    this.mHalf.uniforms.uPx.value.set(1 / W, 1 / H); this.mBokeh.uniforms.uPx.value.set(1 / W2, 1 / H2); this.mAO.uniforms.uPx.value.set(1 / W, 1 / H);
    this.mFinal.uniforms.uPx.value.set(1 / W, 1 / H); this.mFinal.uniforms.uPxH.value.set(1 / W2, 1 / H2);
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene2, this.cam2); }

  render(dt: number, t: number): void {
    const { r, u, camera } = this, cut = Math.abs(this.focus - this.f) > 25;
    this.f = cut ? this.focus : THREE.MathUtils.damp(this.f, this.focus, 6, dt);
    this.k = THREE.MathUtils.damp(this.k, this.dof ? this.blur : 0, 4, dt);
    u.uNear.value = camera.near; u.uFar.value = camera.far; u.uFocus.value = this.f; u.uTime.value = t; u.uDark.value = this.dark ? 1 : 0;
    u.uDead.value = 0.6 + this.f * (2.6 - this.k * 2.45);
    const max = (this.h / 540) * 13 * this.k; u.uFarR.value = max; u.uNearR.value = max * 0.9; u.uMax.value = max; u.uExposure.value = this.exposure;
    u.uAO.value = this.ao ? (this.dark ? 0.6 : 0.9) : 0;
    const e = camera.projectionMatrix.elements; u.uTan.value.set(1 / e[0], 1 / e[5]);
    const mask = camera.layers.mask;
    camera.layers.set(0);                                  // tanda misi digambar terakhir, tanpa buram
    pbr.uAces.value = 0;                                   // target HDR: ACES dikerjakan sekali di pass akhir
    r.setRenderTarget(this.color); r.render(this.scene, camera);
    if (this.ao) this.pass(this.mAO, this.aoRT);
    this.pass(this.mHalf, this.half); this.pass(this.mBokeh, this.bokeh);
    const b = this.mBloom.uniforms;
    b.tIn.value = this.half.texture; b.uCut.value = 1.1; b.uDir.value.set(1 / this.b1.width, 0); this.pass(this.mBloom, this.b2);
    b.tIn.value = this.b2.texture; b.uCut.value = 0; b.uDir.value.set(0, 1 / this.b1.height); this.pass(this.mBloom, this.b1);
    this.pass(this.mFinal, null);
    camera.layers.set(1);
    const bg = this.scene.background, auto = r.shadowMap.autoUpdate;
    this.scene.background = null; r.autoClear = false; r.shadowMap.autoUpdate = false;
    try { r.render(this.scene, camera); } finally { this.scene.background = bg; r.autoClear = true; r.shadowMap.autoUpdate = auto; camera.layers.mask = mask; pbr.uAces.value = 1; }
  }
}
