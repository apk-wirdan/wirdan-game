import * as THREE from 'three';
import { palette } from './palette';

/**
 * Uniform bersama untuk efek "Dunia Melengkung" (curved world).
 * Fisika tetap berjalan di ruang datar; hanya vertex shader yang
 * menurunkan titik sesuai jarak kuadrat dari pemain.
 */
export const curve = {
  uCurvature: { value: 0.0011 },
  uCurveCenter: { value: new THREE.Vector3() },
};

export const outlineParams = {
  uOutlineWidth: { value: 0.0042 },
};

export const time = { value: 0 };

const CURVE_HEAD = /* glsl */ `
uniform float uCurvature;
uniform vec3 uCurveCenter;
#ifdef WIRDAN_PATCHES
varying vec3 vCw;
varying float vNy;
#endif
`;

/** Bercak rumput & tanah gaya lukisan (world-space), hanya pada permukaan hijau. */
const PATCH_FRAG_HEAD = /* glsl */ `
varying vec3 vCw;
varying float vNy;
float wHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float wNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( wHash( i ), wHash( i + vec2( 1, 0 ) ), f.x ), mix( wHash( i + vec2( 0, 1 ) ), wHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
float wFbm( vec2 p ) { return wNoise( p ) * 0.55 + wNoise( p * 2.3 + 7.1 ) * 0.3 + wNoise( p * 5.1 + 3.3 ) * 0.15; }
`;

const PATCH_FRAG = /* glsl */ `
#include <map_fragment>
{
  vec3 a = diffuseColor.rgb;
  // hanya warna rumput (#8cc27e dalam linear ~ 0.262,0.539,0.209)
  float green = step( distance( a, vec3( 0.262, 0.539, 0.209 ) ), 0.03 );
  if ( green > 0.5 ) {
    vec2 q = vCw.xz;
    float n = wFbm( q * 0.11 );
    float s = wNoise( q * 1.7 );
    vec3 col = a;
    col = mix( col, a * vec3( 0.82, 0.9, 0.86 ), step( n, 0.3 ) );                    // bercak gelap
    col = mix( col, a * vec3( 1.18, 1.14, 0.95 ) + 0.02, step( 0.6, n ) );           // bercak terang
    float onTop = smoothstep( 0.75, 0.9, vNy );
    col = mix( col, vec3( 0.72, 0.62, 0.42 ), step( 0.74, n + s * 0.06 ) * onTop );   // tanah/pasir
    col = mix( col, a * 0.78, step( 0.93, s ) * 0.6 );                               // bintik rumput
    diffuseColor.rgb = col;
  }
}
`;

const OUTLINE_HEAD = /* glsl */ `
attribute vec3 outlineNormal;
uniform float uOutlineWidth;
`;

const CURVED_PROJECT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 cwPos = modelMatrix * mvPosition;
#ifdef WIRDAN_PATCHES
  vCw = cwPos.xyz;
  vNy = normalize( mat3( modelMatrix ) * objectNormal ).y;
#endif
#ifdef WIRDAN_OUTLINE
  vec3 oN = outlineNormal;
  #ifdef USE_SKINNING
    oN = ( skinMatrix * vec4( oN, 0.0 ) ).xyz;
  #endif
  #ifdef USE_INSTANCING
    oN = mat3( instanceMatrix ) * oN;
  #endif
  float oLen = length( oN );
  if ( oLen > 0.0001 ) {
    vec3 wN = normalize( mat3( modelMatrix ) * oN );
    float camD = min( distance( cwPos.xyz, cameraPosition ), 32.0 );
    cwPos.xyz += wN * uOutlineWidth * ( camD + 3.0 ) * min( oLen, 1.0 );
  }
#endif
vec2 cDelta = cwPos.xz - uCurveCenter.xz;
cwPos.y -= min( dot( cDelta, cDelta ), 12100.0 ) * uCurvature;
mvPosition = viewMatrix * cwPos;
gl_Position = projectionMatrix * mvPosition;
`;

/** Pasang shader dunia melengkung (dan opsional outline inverted hull) ke material bawaan. */
const RIM_FRAG = /* glsl */ `
{
  // rim light anime: tepi terang tegas di sisi yang membelakangi kamera
  vec3 rimN = normalize( normal );
  float rimF = 1.0 - abs( dot( rimN, normalize( vViewPosition ) ) );
  outgoingLight += vec3( 1.0, 0.96, 0.9 ) * smoothstep( 0.62, 0.78, rimF ) * 0.16;
}
#include <opaque_fragment>
`;

export function patchCurved<T extends THREE.Material>(mat: T, isOutline = false, patches = false, rim = false): T {
  mat.onBeforeCompile = (shader) => {
    if (rim) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', RIM_FRAG);
    if (patches) {
      shader.defines = { ...(shader.defines ?? {}), WIRDAN_PATCHES: '' };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PATCH_FRAG_HEAD)
        .replace('#include <map_fragment>', PATCH_FRAG);
    }
    shader.uniforms.uCurvature = curve.uCurvature;
    shader.uniforms.uCurveCenter = curve.uCurveCenter;
    let head = CURVE_HEAD;
    if (isOutline) {
      shader.uniforms.uOutlineWidth = outlineParams.uOutlineWidth;
      head += OUTLINE_HEAD;
      shader.defines = { ...(shader.defines ?? {}), WIRDAN_OUTLINE: '' };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + head)
      .replace('#include <project_vertex>', CURVED_PROJECT);
  };
  mat.customProgramCacheKey = () => (isOutline ? 'wirdan-outline' : (patches ? 'wirdan-curved-patches' : 'wirdan-curved') + (rim ? '-rim' : ''));
  return mat;
}

/** Gradient map 3-4 tingkat untuk efek cel-shading. */
export function makeGradientMap(tones: number[] = [70, 150, 255]): THREE.DataTexture {
  const data = new Uint8Array(tones);
  const tex = new THREE.DataTexture(data, tones.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export const gradientMap = makeGradientMap([95, 170, 255]);
export const softGradient = makeGradientMap([120, 190, 235, 255]);

/** Ganti tingkat terang cel-shading: 'comic' = dua nada datar, 'classic' = 3-4 nada. */
export function setToonStyle(style: 'comic' | 'classic'): void {
  const set = (t: THREE.DataTexture, v: number[]) => { (t.image.data as Uint8Array).set(v); t.needsUpdate = true; };
  if (style === 'comic') { set(gradientMap, [178, 255, 255]); set(softGradient, [182, 255, 255, 255]); }
  else { set(gradientMap, [95, 170, 255]); set(softGradient, [120, 190, 235, 255]); }
}

/** Material toon utama (palet atlas + gradient map + curved world). */
export function createToonMaterial(opts: { flat?: boolean; soft?: boolean; rim?: boolean } = {}): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    map: palette.texture,
    gradientMap: opts.soft ? softGradient : gradientMap,
  });
  return patchCurved(mat, false, !!opts.flat, !!opts.rim);
}

/** Material garis tepi: mesh duplikat sisi belakang berwarna gelap. */
export function createOutlineMaterial(color = '#1d1a2b'): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  return patchCurved(mat, true);
}

export const sharedMaterials = {
  world: createToonMaterial({ flat: true }),
  character: createToonMaterial({ soft: true, rim: true }),
  outline: createOutlineMaterial(),
};

/**
 * Hitung atribut `outlineNormal` (normal dirata-rata per posisi) supaya
 * hull pada sudut kotak tidak terbelah. `weight` 0 = bagian tanpa garis tepi.
 */
export function computeOutlineNormals(geo: THREE.BufferGeometry, weight = 1): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
  const out = new Float32Array(pos.count * 3);
  if (weight > 0) {
    const acc = new Map<string, THREE.Vector3>();
    const keys: string[] = new Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const k = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
      keys[i] = k;
      let v = acc.get(k);
      if (!v) acc.set(k, (v = new THREE.Vector3()));
      v.x += nor.getX(i);
      v.y += nor.getY(i);
      v.z += nor.getZ(i);
    }
    for (const v of acc.values()) v.normalize();
    for (let i = 0; i < pos.count; i++) {
      const v = acc.get(keys[i])!;
      out[i * 3] = v.x * weight;
      out[i * 3 + 1] = v.y * weight;
      out[i * 3 + 2] = v.z * weight;
    }
  }
  geo.setAttribute('outlineNormal', new THREE.BufferAttribute(out, 3));
}
