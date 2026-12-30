import * as THREE from 'three';
import { curve, sharedMaterials } from './materials';
import { palette } from './palette';

/**
 * Mode Kartun (gaya komik / ilustrasi anime).
 *
 * 1) Pass warna  : scene dirender ke render target (MSAA).
 * 2) Pass geometri: setiap mesh ditukar ke material yang menulis
 *    normal (RG) + kelas karakter (B) + "ID warna" palet (A), plus depth texture.
 *    Kelas B: 0 = dunia, 0.3–1 = karakter (makin besar makin dekat ke kamera).
 * 3) Komposit    : garis tinta dari diskontinuitas depth / normal / ID warna.
 *    Karakter: siluet tebal, garis dalam tipis, wajah & kulit bersih dari tinta,
 *    sedikit goyangan "digambar tangan", grading pastel kontras rendah,
 *    dan butiran kertas.
 */

const GEO_VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform float uCurvature;
uniform vec3 uCurveCenter;
varying vec3 vN;
varying vec2 vUv;
#ifdef CHARACTER
attribute float ink;
varying float vInk;
varying float vNear;
#endif
void main() {
  vUv = uv;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  vN = normalize( transformedNormal );
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mvPosition = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
  #endif
  vec4 cwPos = modelMatrix * mvPosition;
  vec2 cDelta = cwPos.xz - uCurveCenter.xz;
  cwPos.y -= dot( cDelta, cDelta ) * uCurvature;
  gl_Position = projectionMatrix * viewMatrix * cwPos;
  #ifdef CHARACTER
    vInk = ink;
    vNear = 1.0 - smoothstep( 5.0, 26.0, gl_Position.w );
  #endif
}`;

const GEO_FRAG = /* glsl */ `
uniform sampler2D uPalette;
uniform float uUsePalette;
uniform float uId;
varying vec3 vN;
varying vec2 vUv;
#ifdef CHARACTER
varying float vInk;
varying float vNear;
#endif
void main() {
  vec3 n = normalize( vN );
  if ( !gl_FrontFacing ) n = -n;
  float id = uId;
  if ( uUsePalette > 0.5 ) {
    vec3 c = texture2D( uPalette, vUv ).rgb;
    id = fract( c.r * 3.173 + c.g * 5.719 + c.b * 7.431 ) * 0.9 + 0.1;
  }
  float cls = 0.0;
  #ifdef CHARACTER
    cls = 0.3 + 0.7 * vNear;
    if ( vInk < 0.5 ) id = 0.04;                          // kulit & wajah: satu ID, tanpa garis dalam
  #endif
  gl_FragColor = vec4( n.xy * 0.5 + 0.5, cls, id );
}`;

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const QUAD_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tGeo;
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uNear;
uniform float uFar;
uniform float uLine;
uniform float uDpr;
uniform vec3 uInk;
uniform vec3 uShadowLift;
uniform vec3 uPaper;
uniform float uCharLine;
uniform float uInner;
varying vec2 vUv;

vec3 unpackN( vec4 g ) { vec2 q = g.xy * 2.0 - 1.0; return vec3( q, sqrt( max( 0.0, 1.0 - dot( q, q ) ) ) ); }

float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
float invZ( vec2 uv ) {
  float d = texture2D( tDepth, uv ).x;
  return 1.0 / max( -perspectiveDepthToViewZ( d, uNear, uFar ), 0.001 );
}
vec3 toSRGB( vec3 c ) {
  c = max( c, 0.0 );
  return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
}

void main() {
  vec2 px = 1.0 / uRes;
  vec2 fc = vUv * uRes / uDpr;
  // goyangan garis "digambar tangan" (frekuensi rendah, statis di layar)
  vec2 wob = ( vec2( noise( fc / 38.0 ), noise( fc / 38.0 + 19.7 ) ) - 0.5 ) * px * 2.2 * uDpr;
  vec2 uv = vUv + wob;
  vec2 o = px * uLine;

  // --- depth: laplacian dari 1/z (nol untuk bidang datar) ---
  float c0 = invZ( uv );
  float zl = invZ( uv - vec2( o.x, 0.0 ) ), zr = invZ( uv + vec2( o.x, 0.0 ) );
  float zd = invZ( uv - vec2( 0.0, o.y ) ), zu = invZ( uv + vec2( 0.0, o.y ) );
  float lap = ( abs( zl + zr - 2.0 * c0 ) + abs( zu + zd - 2.0 * c0 ) ) / c0;
  float zMin = min( min( zl, zr ), min( zd, zu ) );
  float sil = ( c0 - zMin ) / c0;                       // tetangga lebih jauh -> tepi siluet
  float eDepth = max( smoothstep( 0.12, 0.3, lap ), smoothstep( 0.2, 0.38, sil ) );

  // --- normal & ID warna ---
  vec4 g0 = texture2D( tGeo, uv );
  vec4 gl = texture2D( tGeo, uv - vec2( o.x, 0.0 ) ), gr = texture2D( tGeo, uv + vec2( o.x, 0.0 ) );
  vec4 gd = texture2D( tGeo, uv - vec2( 0.0, o.y ) ), gu = texture2D( tGeo, uv + vec2( 0.0, o.y ) );
  vec3 n0 = unpackN( g0 );
  float nd = max( max( 1.0 - dot( n0, unpackN( gl ) ), 1.0 - dot( n0, unpackN( gr ) ) ),
                  max( 1.0 - dot( n0, unpackN( gd ) ), 1.0 - dot( n0, unpackN( gu ) ) ) );
  float eNormal = smoothstep( 0.42, 0.62, nd );
  float idd = max( max( abs( g0.a - gl.a ), abs( g0.a - gr.a ) ), max( abs( g0.a - gd.a ), abs( g0.a - gu.a ) ) );
  float eId = smoothstep( 0.003, 0.012, idd );

  // --- karakter: siluet tebal di luar, garis dalam tipis, kulit bersih ---
  float allChar = step( 0.2, min( g0.b, min( min( gl.b, gr.b ), min( gd.b, gu.b ) ) ) );
  float allSkin = allChar * step( max( g0.a, max( max( gl.a, gr.a ), max( gd.a, gu.a ) ) ), 0.07 );
  eNormal *= mix( 1.0, 0.18 * uInner, allChar );
  eId *= mix( 1.0, 0.5 * uInner, allChar );
  eDepth *= mix( 1.0, 0.7, allChar ) * ( 1.0 - 0.85 * allSkin );
  // cincin contoh lebih lebar: hanya peduli batas karakter / bukan karakter
  vec2 q = o * uCharLine;
  float b1 = texture2D( tGeo, uv + q * vec2( 0.707, 0.707 ) ).b, b2 = texture2D( tGeo, uv + q * vec2( -0.707, 0.707 ) ).b;
  float b3 = texture2D( tGeo, uv + q * vec2( 0.707, -0.707 ) ).b, b4 = texture2D( tGeo, uv - q * vec2( 0.707, 0.707 ) ).b;
  float inside = ( step( 0.2, g0.b ) + step( 0.2, b1 ) + step( 0.2, b2 ) + step( 0.2, b3 ) + step( 0.2, b4 ) ) / 5.0;
  float near = max( g0.b, max( max( b1, b2 ), max( b3, b4 ) ) );
  float contour = smoothstep( 0.0, 0.36, min( inside, 1.0 - inside ) ) * smoothstep( 0.3, 0.75, near );

  float dist = 1.0 / c0;
  float edge = max( eDepth, max( eNormal, eId * 0.9 ) );
  edge *= 1.0 - smoothstep( 70.0, 190.0, dist ) * 0.85;   // garis jauh memudar
  // putus-putus halus seperti tinta kuas
  edge *= 0.72 + 0.28 * smoothstep( 0.2, 0.55, noise( fc / 5.0 + 3.1 ) );
  edge = max( edge, contour );

  // --- warna + grading pastel ---
  vec3 col = toSRGB( texture2D( tColor, vUv + wob * 0.35 ).rgb );
  float l = dot( col, vec3( 0.299, 0.587, 0.114 ) );
  col = mix( vec3( l ), col, 0.86 );                     // sedikit desaturasi
  col = mix( uShadowLift, uPaper, col );                  // kontras rendah, putih krem
  col = mix( col, uInk, clamp( edge, 0.0, 1.0 ) * 0.92 ); // tinta
  col *= 0.965 + 0.035 * hash( floor( fc * 0.75 ) );     // butiran kertas
  gl_FragColor = vec4( col, 1.0 );
}`;

export class ComicPipeline {
  enabled = true;
  private colorRT: THREE.WebGLRenderTarget;
  private geoRT: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quadMat: THREE.ShaderMaterial;
  private geoPalette: THREE.ShaderMaterial;
  private geoCharacter: THREE.ShaderMaterial;
  private geoFlat = new Map<number, THREE.ShaderMaterial>();
  private hidden = new THREE.MeshBasicMaterial({ visible: false });
  private swapped: [THREE.Object3D & { material: THREE.Material | THREE.Material[] }, THREE.Material | THREE.Material[]][] = [];
  private size = new THREE.Vector2();
  private clear = new THREE.Color();

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.colorRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.geoRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.geoRT.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.geoPalette = this.makeGeo(true, 0);
    this.geoCharacter = this.makeGeo(true, 0);
    this.geoCharacter.defines = { CHARACTER: '' };
    this.quadMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: QUAD_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.colorRT.texture },
        tGeo: { value: this.geoRT.texture },
        tDepth: { value: this.geoRT.depthTexture },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
        uLine: { value: 1 },
        uDpr: { value: 1 },
        uCharLine: { value: 1.9 },
        uInner: { value: 1 },
        uInk: { value: new THREE.Color('#262a38') },
        uShadowLift: { value: new THREE.Vector3(0.13, 0.15, 0.2) },
        uPaper: { value: new THREE.Vector3(1.0, 0.992, 0.955) },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quadMat);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
  }

  private makeGeo(usePalette: boolean, id: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      vertexShader: GEO_VERT,
      fragmentShader: GEO_FRAG,
      side: THREE.FrontSide,
      uniforms: {
        uCurvature: curve.uCurvature,
        uCurveCenter: curve.uCurveCenter,
        uPalette: { value: palette.texture },
        uUsePalette: { value: usePalette ? 1 : 0 },
        uId: { value: id },
      },
    });
  }

  private flatFor(mat: THREE.Material): THREE.ShaderMaterial {
    const c = (mat as THREE.Material & { color?: THREE.Color }).color;
    const id = c ? (c.r * 0.31 + c.g * 0.47 + c.b * 0.22) * 0.85 + 0.12 : ((mat.id * 0.618) % 1) * 0.9 + 0.1;
    const key = Math.round(id * 255);
    let m = this.geoFlat.get(key);
    if (!m) { m = this.makeGeo(false, key / 255); this.geoFlat.set(key, m); }
    return m;
  }

  private geoMaterialFor(obj: THREE.Object3D, mat: THREE.Material): THREE.Material {
    if (obj.userData.noComicEdge || mat.userData.comicHidden || !mat.visible || mat === sharedMaterials.outline || mat === sharedMaterials.characterOutline) return this.hidden;
    if (!(obj as THREE.Mesh).isMesh) return this.hidden;
    if (mat.userData.character) return this.geoCharacter;
    if (mat.userData.paletteId || (mat as THREE.Material & { map?: THREE.Texture | null }).map === palette.texture) {
      const side = mat.side;
      if (side !== THREE.FrontSide) {
        const key = -1 - side;
        let m = this.geoFlat.get(key);
        if (!m) { m = this.makeGeo(true, 0); m.side = side; this.geoFlat.set(key, m); }
        return m;
      }
      return this.geoPalette;
    }
    if (mat.transparent && mat.opacity < 0.6) return this.hidden;
    return this.flatFor(mat);
  }

  setSize(w: number, h: number, dpr: number): void {
    const pw = Math.max(1, Math.floor(w * dpr)), ph = Math.max(1, Math.floor(h * dpr));
    this.size.set(pw, ph);
    this.colorRT.setSize(pw, ph);
    this.geoRT.setSize(pw, ph);
    this.quadMat.uniforms.uRes.value.set(pw, ph);
    this.quadMat.uniforms.uDpr.value = dpr;
    this.quadMat.uniforms.uLine.value = Math.max(1, dpr * 0.9);
  }

  render(): void {
    const r = this.renderer;
    const u = this.quadMat.uniforms;
    u.uNear.value = this.camera.near;
    u.uFar.value = this.camera.far;

    // 1) warna
    r.setRenderTarget(this.colorRT);
    r.render(this.scene, this.camera);

    // 2) geometri (normal + ID + depth) — tanpa latar, kabut, atau update shadow map
    const bg = this.scene.background;
    const fog = this.scene.fog;
    this.scene.background = null;
    this.scene.fog = null;
    this.swapped.length = 0;
    const autoShadow = r.shadowMap.autoUpdate;
    r.getClearColor(this.clear);
    const alpha = r.getClearAlpha();
    this.scene.traverseVisible((o) => {
      const m = o as THREE.Object3D & { material?: THREE.Material | THREE.Material[] };
      if (!m.material) return;
      const orig = m.material;
      this.swapped.push([m as THREE.Object3D & { material: THREE.Material | THREE.Material[] }, orig]);
      m.material = Array.isArray(orig) ? orig.map((x) => this.geoMaterialFor(o, x)) : this.geoMaterialFor(o, orig);
    });
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0x808000, 0); // normal ke kamera, kelas 0 (bukan karakter)
    try {
    r.setRenderTarget(this.geoRT);
    r.clear();
    r.render(this.scene, this.camera);
    } finally { // bila gagal, material & langit asli tetap harus kembali
    r.setClearColor(this.clear, alpha);
    r.shadowMap.autoUpdate = autoShadow;
    for (const [o, m] of this.swapped) o.material = m;
    this.swapped.length = 0;
    this.scene.background = bg;
    this.scene.fog = fog;
    }

    // 3) komposit ke layar
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }

  /** tebal siluet karakter (kelipatan garis bangunan) & kekuatan garis di dalam tubuhnya */
  setCharacterInk(contour: number, inner: number): void {
    this.quadMat.uniforms.uCharLine.value = contour;
    this.quadMat.uniforms.uInner.value = inner;
  }

  /** suasana gelap: hitam benar-benar hitam, dan tinta tidak lebih terang dari kegelapan */
  setDark(on: boolean): void {
    const u = this.quadMat.uniforms;
    u.uInk.value.set(on ? '#030204' : '#262a38');
    u.uShadowLift.value.set(...(on ? [0.012, 0.01, 0.018] : [0.13, 0.15, 0.2]) as [number, number, number]);
    u.uPaper.value.set(...(on ? [1.0, 0.97, 0.9] : [1.0, 0.992, 0.955]) as [number, number, number]);
  }

  dispose(): void {
    this.colorRT.dispose();
    this.geoRT.dispose();
  }
}
