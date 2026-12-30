import * as THREE from 'three';
import { palette } from './palette';
import { LOOKS, SURFACES } from './surfaces';

/**
 * Gaya Sinematik: bagian shader yang ditambahkan ke material toon bawaan.
 *  - texture mapping  : foto bahan 4x4 petak → texture array, dipilih dari sel palet, dipetakan per meter
 *  - normal mapping   : normal array dengan rangka tangen dari turunan layar (jalan di semua mesh, juga yang bertulang)
 *  - parallax         : parallax occlusion mapping untuk batu, bata, genting; interior mapping untuk jendela
 *  - light baking     : volume cahaya 3D hasil `dev/bake` (cahaya langit + pantulan warna)
 *  - sky dome         : panorama yang sama dipakai untuk pantulan kaca, cat, dan logam
 */
export const TEX = {
  albedo: new URL('../assets/tekstur/permukaan.jpg', import.meta.url).href,
  normal: new URL('../assets/tekstur/normal.jpg', import.meta.url).href,
  leaf: new URL('../assets/tekstur/daun.webp', import.meta.url).href,
  sky: new URL('../assets/tekstur/langit.jpg', import.meta.url).href,
  matte: new URL('../assets/tekstur/gunung.webp', import.meta.url).href,
  sprite: new URL('../assets/tekstur/sprite.webp', import.meta.url).href,
  light: new URL('../assets/tekstur/cahaya.webp', import.meta.url).href,
  grass: new URL('../assets/tekstur/rumput.bin', import.meta.url).href,
};

/** batas & ukuran volume cahaya; `dev/bake.ts` memakai angka yang sama */
export const VOLUME = { x0: -160, z0: -102, y0: -2, sx: 320, sz: 172, sy: 32, nx: 200, nz: 108, ny: 16, pow: 1.5, cols: 4 };

const blank = (v: number[]) => { const t = new THREE.DataArrayTexture(new Uint8Array(v), 1, 1, 1); t.needsUpdate = true; return t; };
const dot = (r: number, g: number, b: number, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
const vol = new THREE.Data3DTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, 1); vol.needsUpdate = true;

export const cine = {
  uCine: { value: 0 },
  /** 1 = di luar ruangan (matahari, langit, cahaya panggang), 0 = trowongan / bawah laut */
  uOutdoor: { value: 1 },
  uBake: { value: 0 },
  uParallax: { value: 1 },
  uClipY: { value: -1e9 },
  tAlb: { value: blank([128, 128, 128, 255]) as THREE.DataArrayTexture },
  tNrm: { value: blank([128, 128, 255, 255]) as THREE.DataArrayTexture },
  tSurf: { value: palette.surface as THREE.Texture },
  tLight: { value: vol as THREE.Data3DTexture },
  tSky: { value: dot(150, 190, 220) as THREE.Texture },
  uReflect: { value: null as THREE.Texture | null },
  uReflectMat: { value: new THREE.Matrix4() },
  /** ketinggian air yang sedang dipantulkan */
  uReflectY: { value: -1e9 },
};
export const SUN_DIR = new THREE.Vector3(32, 55, -40).normalize();

/** benda yang hanya tampil di satu gaya */
export const only = { cine: [] as THREE.Object3D[], flat: [] as THREE.Object3D[] };
export function applyCine(on: boolean): void {
  cine.uCine.value = on ? 1 : 0;
  for (const o of only.cine) o.visible = on;
  for (const o of only.flat) o.visible = !on;
}

const arr = (f: (l: (typeof LOOKS)[keyof typeof LOOKS]) => string) => SURFACES.map((s) => f(LOOKS[s])).join(', ');
const n = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

export const SKY_FN = /* glsl */ `
vec3 skyDome( vec3 d, float lod ) {
  vec2 uv = vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830989 + 0.5 );
  return textureLod( tSky, uv, lod ).rgb;
}
`;

export const CINE_VERT_HEAD = /* glsl */ `
varying vec3 vWP;
varying vec3 vOP;
varying vec3 vON;
attribute float aPath;                 // 10 + jarak ke dalam jalan tanah; 0 = bukan lereng bukit
varying float vPath;
#ifdef CINE_CHAR
attribute float ink;
varying float vSkin;
#endif
`;

export const CINE_FRAG_HEAD = /* glsl */ `
uniform float uCine, uOutdoor, uBake, uParallax, uClipY;
uniform sampler2DArray tAlb, tNrm;
uniform sampler2D tSurf, tSky;
uniform highp sampler3D tLight;
varying vec3 vWP;
varying vec3 vOP;
varying vec3 vON;
varying float vPath;
#ifdef CINE_CHAR
varying float vSkin;
#endif
const float SIZE[16] = float[16]( ${arr((l) => n(l.size))} );
const float ROUGH[16] = float[16]( ${arr((l) => n(l.rough))} );
const float BUMP[16] = float[16]( ${arr((l) => n(l.bump))} );
const float DEPTH[16] = float[16]( ${arr((l) => n(l.depth))} );
const float F0[16] = float[16]( ${arr((l) => n(l.f0))} );
const vec3 TINT[16] = vec3[16]( ${arr((l) => `vec3(${l.tint.map(n).join(',')})`)} );
float gRough = 1.0, gF0 = 0.0, gSkin = 0.0, gGlass = 0.0, gHair = 0.0, gStrand = 0.0;
vec3 gSpec = vec3( 0.0 ), gN = vec3( 0.0, 0.0, 1.0 ), gGlow = vec3( 0.0 );
vec3 gT, gB;
bool gBump = false;
${SKY_FN}
float cHash( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
/** cahaya panggang: rgb = pantulan warna, a = bagian langit yang terlihat */
vec4 bakedLight( vec3 p, vec3 nrm ) {
  vec3 q = p + nrm * 0.75;
  float h = pow( clamp( ( q.y - ${n(VOLUME.y0)} ) / ${n(VOLUME.sy)}, 0.0, 1.0 ), ${n(1 / VOLUME.pow)} );
  vec3 c = vec3( ( q.x - ${n(VOLUME.x0)} ) / ${n(VOLUME.sx)}, ( h * ${n(VOLUME.ny - 1)} + 0.5 ) / ${n(VOLUME.ny)}, ( q.z - ${n(VOLUME.z0)} ) / ${n(VOLUME.sz)} );
  float inside = step( 0.0, c.x ) * step( c.x, 1.0 ) * step( 0.0, c.z ) * step( c.z, 1.0 ) * smoothstep( -5.0, -3.5, p.y );
  return mix( vec4( 0.0, 0.0, 0.0, 1.0 ), texture( tLight, c ), inside * uBake * uOutdoor );
}
/** ruangan semu di balik kaca: sinar pandang ditelusuri ke dinding kotak 3,4 x 3,2 x 3 m */
vec3 roomBehind( vec3 p, vec3 dir ) {
  vec3 cell = vec3( 3.4, 3.2, 3.4 ), id = floor( ( p + dir * 0.02 ) / cell ), lo = id * cell, inv = 1.0 / ( dir + step( abs( dir ), vec3( 1e-4 ) ) * 1e-4 );
  vec3 t = max( ( lo - p ) * inv, ( lo + cell - p ) * inv );
  float k = min( t.x, min( t.y, t.z ) );
  vec3 hit = ( p + dir * k - lo ) / cell;
  float r = cHash( id ), lamp = step( 0.45, cHash( id + 7.0 ) );
  vec3 wall = mix( vec3( 0.42, 0.33, 0.25 ), vec3( 0.28, 0.34, 0.38 ), r );
  if ( t.y <= k ) wall = dir.y < 0.0 ? vec3( 0.2, 0.12, 0.07 ) : vec3( 0.55 ) + lamp * step( length( hit.xz - 0.5 ), 0.16 ) * vec3( 5.0, 3.8, 2.2 );
  else { float w = t.x <= k ? hit.z : hit.x; wall *= 0.65 + 0.35 * step( 0.32, hit.y ); wall = mix( wall, vec3( cHash( id + 3.0 ), 0.25, 0.18 ) * 0.5, step( abs( w - 0.3 - r * 0.4 ), 0.13 ) * step( abs( hit.y - 0.58 ), 0.12 ) ); }
  return wall * ( 0.10 + 0.30 * lamp ) * vec3( 1.1, 1.0, 0.85 ) * ( 1.0 - 0.35 * clamp( k / 5.0, 0.0, 1.0 ) );
}
`;

export const CINE_MAP = /* glsl */ `
if ( vWP.y < uClipY ) discard;
#ifdef CINE_LEAF
{
  vec2 ts = vec2( textureSize( map, 0 ) ), dxu = dFdx( vMapUv ) * ts, dyu = dFdy( vMapUv ) * ts;
  diffuseColor.a *= 1.0 + 0.28 * max( 0.0, 0.5 * log2( max( min( dot( dxu, dxu ), dot( dyu, dyu ) ), 1e-4 ) ) );   // daun jauh tidak menipis oleh mipmap
  diffuseColor.rgb *= vec3( 2.5, 2.35, 1.9 );
  gRough = 1.0; gF0 = 0.0;
}
#endif
#ifdef CINE_SURF
if ( uCine > 0.5 ) {
  int L = 0;
  #ifdef CINE_CHAR
    gSkin = 1.0 - step( 0.5, vSkin );
    gHair = step( abs( vSkin - 2.0 ), 0.5 );
    float hard = step( 2.5, vSkin );                      // karet, plastik, logam: licin tanpa tenunan
    L = gSkin > 0.5 || gHair > 0.5 || hard > 0.5 ? 0 : 12;
  #else
    L = int( texture2D( tSurf, vMapUv ).r * 255.0 + 0.5 );
    float edge = 1.0;
    if ( vPath > 1.0 && ( L == 3 || L == 4 ) ) {        // tepi jalan tanah dilukis per piksel, bukan per segitiga
      float k = vPath - 10.0 + ( wNoise( vWP.xz * 1.3 ) - 0.5 ) * 0.9 + ( wNoise( vWP.xz * 5.0 ) - 0.5 ) * 0.35;
      L = k > 0.0 ? 4 : 3; edge = 0.72 + 0.28 * smoothstep( 0.0, 0.35, abs( k ) );
      diffuseColor.rgb = k > 0.0 ? vec3( 0.672, 0.456, 0.202 ) : vec3( 0.262, 0.539, 0.209 );
    }
  #endif
  vec3 an = abs( vON ), dx = dFdx( vOP ), dy = dFdy( vOP );
  vec2 uv, gx, gy;
  if ( an.y > 0.62 * max( an.x, an.z ) + 0.12 ) {
    uv = vOP.xz; gx = dx.xz; gy = dy.xz;
    if ( L == 8 ) {                                   // genting: baris mengikuti arah miring atap
      if ( an.x > an.z ) { float s = sign( vON.x ); uv = vec2( vOP.z, s * vOP.x ); gx = vec2( dx.z, s * dx.x ); gy = vec2( dy.z, s * dy.x ); }
      else { float s = sign( vON.z ); uv.y *= s; gx.y *= s; gy.y *= s; }
    }
  }
  else if ( an.x > an.z ) { uv = vec2( vOP.z, -vOP.y ); gx = vec2( dx.z, -dx.y ); gy = vec2( dy.z, -dy.y ); }
  else { uv = vec2( vOP.x, -vOP.y ); gx = vec2( dx.x, -dx.y ); gy = vec2( dy.x, -dy.y ); }
  float inv = 1.0 / SIZE[ L ];
  #ifdef CINE_CHAR
    inv *= 2.2;                                         // rajutan pakaian lebih rapat daripada kain di kota
  #endif
  uv *= inv; gx *= inv; gy *= inv;
  // rangka tangen dari turunan layar (dihitung dengan uv sebelum digeser parallax)
  vec3 Ng = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), q0 = dFdx( -vViewPosition ), q1 = dFdy( -vViewPosition );
  if ( dot( Ng, vViewPosition ) < 0.0 ) Ng = -Ng;
  vec3 q1p = cross( q1, Ng ), q0p = cross( Ng, q0 );
  gT = q1p * gx.x + q0p * gy.x; gB = q1p * gx.y + q0p * gy.y;
  float det = max( dot( gT, gT ), dot( gB, gB ) ), sc = det == 0.0 ? 0.0 : inversesqrt( det );
  gT *= sc; gB *= sc;
  vec3 V = normalize( vViewPosition );
  float far = length( vViewPosition ), dep = DEPTH[ L ] * uParallax * ( 1.0 - smoothstep( 9.0, 16.0, far ) );
  float shade = 1.0;
  #ifndef CINE_CHAR
    shade = edge;
  #endif
  if ( dep > 0.001 ) {                                 // parallax occlusion mapping
    vec3 vt = vec3( dot( V, gT ), dot( V, gB ), max( dot( V, Ng ), 0.22 ) );
    float steps = mix( 14.0, 7.0, vt.z ), st = 1.0 / steps, h = 0.0, d0 = 0.0, d1 = 0.0;
    vec2 dl = vt.xy / vt.z * dep * inv * st, u = uv;
    float hp = 0.0, dp = 0.0;
    for ( int i = 0; i < 14; i ++ ) {
      h = 1.0 - textureGrad( tNrm, vec3( u, L ), gx, gy ).b;
      if ( h <= d1 || float( i ) >= steps ) break;
      hp = h; dp = d1; d1 += st; u -= dl;
    }
    float a = hp - dp, b = d1 - h;
    uv = u + dl * clamp( b / max( a + b, 1e-4 ), 0.0, 1.0 );
    shade *= mix( 0.62, 1.0, 1.0 - clamp( h, 0.0, 1.0 ) * 0.9 );
  }
  vec3 nt = textureGrad( tNrm, vec3( uv, L ), gx, gy ).rgb;
  vec3 alb = textureGrad( tAlb, vec3( uv, L ), gx, gy ).rgb / 0.214;
  vec2 mu = uv * 0.137 + 0.31;                         // variasi besar, menyamarkan pengulangan ubin
  float macro = dot( textureGrad( tAlb, vec3( mu, 6 ), gx * 0.137, gy * 0.137 ).rgb, vec3( 1.555 ) );
  #ifdef CINE_CHAR
    macro = 1.0;
    if ( L == 0 ) { alb = vec3( 1.0 ); nt.xy = vec2( 0.5 ); }
    else alb = mix( vec3( 1.0 ), alb, 0.22 );             // pakaian: cukup arah benangnya, tanpa noda warna
    if ( gHair > 0.5 ) {                                // helai rambut: garis halus dari ubun-ubun ke ujung
      vec3 hp = vOP - vec3( 0.0, 1.66, -0.03 );
      float az = atan( hp.x, hp.z ), fade = 1.0 - smoothstep( 2.0, 7.0, far );
      gStrand = ( wNoise( vec2( az * 46.0, hp.y * 5.0 ) ) * 0.6 + wNoise( vec2( az * 120.0, hp.y * 9.0 ) ) * 0.4 - 0.5 ) * fade;
      alb = vec3( 1.0 + gStrand * 1.1 );
    }
  #endif
  diffuseColor.rgb = pow( diffuseColor.rgb, vec3( 1.04 ) ) * TINT[ L ] * alb * mix( 1.0, macro, 0.75 ) * shade;
  if ( L == 3 ) {
    float w = wNoise( vWP.xz * 0.09 ) * 0.6 + wNoise( vWP.xz * 0.31 + 4.0 ) * 0.4;
    diffuseColor.rgb *= mix( vec3( 0.78, 0.86, 0.78 ), vec3( 1.22, 1.08, 0.80 ), smoothstep( 0.25, 0.75, w ) );
  }
  gN = vec3( ( nt.xy * 2.0 - 1.0 ) * BUMP[ L ] * ( 1.0 - 0.6 * smoothstep( 20.0, 70.0, far ) ), 1.0 );
  gBump = true;
  gRough = clamp( ROUGH[ L ] + ( 0.5 - nt.b ) * 0.14, 0.05, 1.0 );
  gF0 = F0[ L ];
  #ifdef CINE_CHAR
    if ( gSkin > 0.5 ) { gRough = 0.5; gF0 = 0.028; }
    else if ( gHair > 0.5 ) { gRough = 0.8; gF0 = 0.02; }
    else if ( vSkin > 3.5 ) { gRough = 0.3; gF0 = 0.35; }
    else if ( hard > 0.5 ) { gRough = 0.46; gF0 = 0.045; }
  #else
  if ( L == 15 ) {
    gGlass = 1.0;
    if ( uOutdoor > 0.5 && an.y < 0.5 ) gGlow = roomBehind( vWP, normalize( vWP - vec3( cameraPosition.x, cameraPosition.y, cameraPosition.z ) ) );
    diffuseColor.rgb *= 0.22;
  }
  #endif
}
#endif
`;

/** cahaya langsung: Lambert halus + kilap GGX (gaya lain tetap memakai tangga toon) */
export const CINE_LIGHT = (chunk: string) => chunk
  .replace('vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;', /* glsl */ `
  vec3 irradiance;
  if ( uCine > 0.5 ) {
    float nl = dot( geometryNormal, directLight.direction );
    #ifdef CINE_CHAR
      vec3 wrap = mix( vec3( 0.12 ), vec3( 0.42, 0.20, 0.13 ), gSkin );   // cahaya merembes di kulit
      irradiance = clamp( ( nl + wrap ) / ( 1.0 + wrap ), 0.0, 1.0 ) * directLight.color;
    #elif defined( CINE_LEAF )
      float through = pow( max( dot( -geometryViewDir, directLight.direction ), 0.0 ), 3.0 );             // cahaya menembus daun
      irradiance = ( clamp( ( nl + 0.35 ) / 1.35, 0.0, 1.0 ) + 0.55 * through ) * directLight.color;
    #else
      irradiance = max( nl, 0.0 ) * directLight.color;
    #endif
    vec3 H = normalize( directLight.direction + geometryViewDir );
    float nh = max( dot( geometryNormal, H ), 0.0 ), vh = max( dot( geometryViewDir, H ), 0.0 ), a2 = pow2( gRough * gRough ), d = nh * nh * ( a2 - 1.0 ) + 1.0;
    float k = gF0 + ( 1.0 - gF0 ) * pow( 1.0 - vh, 5.0 );
    #ifdef CINE_CHAR
      if ( gHair > 0.5 ) {                                // kilap memanjang searah helai (Kajiya-Kay), dua lapis
        vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), T = normalize( upV - geometryNormal * dot( upV, geometryNormal ) + 1e-4 );
        float s1 = dot( normalize( T + geometryNormal * ( 0.10 + gStrand * 0.35 ) ), H ), s2 = dot( normalize( T + geometryNormal * ( -0.18 + gStrand * 0.5 ) ), H );
        float w1 = pow( max( 1.0 - s1 * s1, 0.0 ), 90.0 ), w2 = pow( max( 1.0 - s2 * s2, 0.0 ), 22.0 );
        gSpec += directLight.color * clamp( nl + 0.25, 0.0, 1.0 ) * ( vec3( 0.030, 0.032, 0.040 ) * w1 + ( material.diffuseColor * 0.8 + 0.006 ) * w2 );
      }
    #endif
    gSpec += directLight.color * max( nl, 0.0 ) * min( a2 / ( PI * d * d ), 24.0 ) * k * 0.25 / max( vh * vh * ( gRough + 0.5 ), 0.05 );
  } else irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;`);

export const CINE_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
#ifdef CINE_LEAF
  normal = normalize( vNormal );
#endif
if ( gBump ) normal = normalize( gT * gN.x + gB * gN.y + normal * gN.z );
`;

export const CINE_OUT = /* glsl */ `
if ( uCine > 0.5 ) {
  vec3 wN = inverseTransformDirection( normal, viewMatrix );
  vec4 bk = bakedLight( vWP, wN );
  float occ = mix( 0.24, 1.0, bk.a );
  outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse * occ + bk.rgb * 2.6 * diffuseColor.rgb + totalEmissiveRadiance + gGlow;
  vec3 Vw = normalize( vWP - cameraPosition ), Rw = reflect( Vw, wN );
  float fr = gF0 + ( max( 1.0 - gRough, gF0 ) - gF0 ) * pow( 1.0 - max( dot( -Vw, wN ), 0.0 ), 5.0 );
  Rw.y = abs( Rw.y );
  vec3 env = skyDome( Rw, gRough * 7.0 ) * smoothstep( 0.0, 0.35, bk.a );
  outgoingLight += gSpec + env * fr * uOutdoor * ( 1.0 - 0.6 * gRough );
  #ifdef CINE_CHAR
    float rf = pow( 1.0 - max( dot( normal, normalize( vViewPosition ) ), 0.0 ), 3.5 );
    outgoingLight += diffuseColor.rgb * env * rf * 0.9 * uOutdoor * bk.a;
  #endif
}
`;

const load = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(url); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
const pixels = (b: ImageBitmap) => {
  const c = document.createElement('canvas'); c.width = b.width; c.height = b.height;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0); return g;
};
async function tileArray(url: string, srgb: boolean, px: number): Promise<THREE.DataArrayTexture> {
  const b = await load(url), c = document.createElement('canvas'), s = b.width / 4; c.width = c.height = px;
  const g = c.getContext('2d', { willReadFrequently: true })!, out = new Uint8Array(px * px * 4 * 16);
  for (let i = 0; i < 16; i++) { g.drawImage(b, (i % 4) * s, Math.floor(i / 4) * s, s, s, 0, 0, px, px); out.set(g.getImageData(0, 0, px, px).data, i * px * px * 4); }
  const t = new THREE.DataArrayTexture(out, px, px, 16);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
export const picture = (url: string, done?: (t: THREE.Texture) => void) => {
  const t = new THREE.TextureLoader().load(url, done, undefined, () => console.warn('Tekstur tidak dimuat:', url));
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
async function lightVolume(): Promise<THREE.Data3DTexture> {
  const b = await load(TEX.light), g = pixels(b), { nx, ny, nz, cols } = VOLUME, out = new Uint8Array(nx * ny * nz * 4), half = b.height / 2;
  for (let y = 0; y < ny; y++) {
    const ox = (y % cols) * nx, oz = Math.floor(y / cols) * nz, c = g.getImageData(ox, oz, nx, nz).data, a = g.getImageData(ox, oz + half, nx, nz).data;
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const i = (z * nx + x) * 4, o = (z * nx * ny + y * nx + x) * 4;
      out[o] = c[i]; out[o + 1] = c[i + 1]; out[o + 2] = c[i + 2]; out[o + 3] = a[i];
    }
  }
  const t = new THREE.Data3DTexture(out, nx, ny, nz);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return t;
}

let loading: Promise<void> | null = null;
/** muat sekali, saat gaya Sinematik pertama kali dipakai; berkas yang gagal dilewati */
export function loadCine(small: boolean): Promise<void> {
  const warn = (e: unknown) => console.warn('Tekstur sinematik tidak dimuat:', e);
  return loading ??= Promise.all([
    tileArray(TEX.albedo, true, small ? 256 : 512).then((t) => { cine.tAlb.value = t; }, warn),
    tileArray(TEX.normal, false, small ? 256 : 512).then((t) => { cine.tNrm.value = t; }, warn),
    lightVolume().then((t) => { cine.tLight.value = t; cine.uBake.value = 1; }, warn),
    new Promise<void>((ok) => { picture(TEX.sky, (t) => { t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; cine.tSky.value = t; ok(); }); setTimeout(ok, 15000); }),
  ]).then(() => undefined);
}
