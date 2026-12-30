import * as THREE from 'three';
import { palette } from './palette';
import { cine, CINE_FRAG_HEAD, CINE_LIGHT, CINE_MAP, CINE_NORMAL, CINE_OUT, CINE_VERT_HEAD } from './cine';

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
  uOutlineNear: { value: 3 },
};
/** garis tepi karakter lebih tebal daripada bangunan (gaya Klasik) */
export const characterOutlineParams = {
  uOutlineWidth: { value: 0.0058 },
  /** jarak minimum yang dihitung: kecil = garis tidak menebal saat kamera sangat dekat */
  uOutlineNear: { value: 0.5 },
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
const NOISE = /* glsl */ `
float wHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float wNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( wHash( i ), wHash( i + vec2( 1, 0 ) ), f.x ), mix( wHash( i + vec2( 0, 1 ) ), wHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
`;
const PATCH_FRAG_HEAD = /* glsl */ `
varying vec3 vCw;
varying float vNy;
float wFbm( vec2 p ) { return wNoise( p ) * 0.55 + wNoise( p * 2.3 + 7.1 ) * 0.3 + wNoise( p * 5.1 + 3.3 ) * 0.15; }
`;

const PATCH_FRAG = /* glsl */ `
#include <map_fragment>
if ( uCine < 0.5 ) {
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
uniform float uOutlineNear;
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
#ifdef CINE
  vWP = cwPos.xyz;
  vOP = position;
  vON = objectNormal;
  vPath = aPath;
  #ifdef CINE_CHAR
    vSkin = ink;
  #endif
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
    cwPos.xyz += wN * uOutlineWidth * ( camD + uOutlineNear ) * min( oLen, 1.0 );
  }
#endif
vec2 cDelta = cwPos.xz - uCurveCenter.xz;
cwPos.y -= dot( cDelta, cDelta ) * uCurvature;
mvPosition = viewMatrix * cwPos;
gl_Position = projectionMatrix * mvPosition;
`;

/**
 * Cahaya tepi (Fresnel rim light): garis putih tegas di pinggiran tubuh,
 * lebih kuat di sisi yang menghadap matahari dan di bagian atas.
 */
const RIM_FRAG = /* glsl */ `
if ( uCine < 0.5 ) {
  vec3 rimN = normalize( normal );
  float rimF = 1.0 - abs( dot( rimN, normalize( vViewPosition ) ) );
  float rimL = 0.5;
  #if NUM_DIR_LIGHTS > 0
    rimL = smoothstep( -0.35, 0.55, dot( rimN, directionalLights[ 0 ].direction ) );
    rimL *= min( 1.0, dot( directionalLights[ 0 ].color, vec3( 0.25 ) ) );
  #endif
  outgoingLight += vec3( 1.0, 0.985, 0.95 ) * smoothstep( 0.66, 0.74, rimF ) * ( 0.05 + 0.33 * rimL );
}
#include <opaque_fragment>
`;

/** ramp berwarna (RGB): bayangan boleh berona, tidak hanya lebih gelap */
const COLOR_RAMP = /* glsl */ `
uniform sampler2D gradientMap;
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
  return texture2D( gradientMap, vec2( dot( normal, lightDirection ) * 0.5 + 0.5, 0.0 ) ).rgb;
}
`;

/** Pasang shader dunia melengkung (dan opsional outline inverted hull) ke material bawaan. */
export function patchCurved<T extends THREE.Material>(mat: T, isOutline = false, patches = false, rim = false, line = outlineParams): T {
  const toon = (mat as unknown as THREE.MeshToonMaterial).isMeshToonMaterial && !isOutline;
  mat.onBeforeCompile = (shader) => {
    if (toon) shader.defines = { ...(shader.defines ?? {}), CINE: '', ...(mat.userData.leaf ? { CINE_LEAF: '' } : (mat as unknown as THREE.MeshToonMaterial).map ? { CINE_SURF: '' } : {}), ...(rim ? { CINE_CHAR: '' } : {}) };
    if (rim) shader.fragmentShader = shader.fragmentShader
      .replace('#include <gradientmap_pars_fragment>', COLOR_RAMP)
      .replace('#include <opaque_fragment>', RIM_FRAG);
    if (patches) {
      shader.defines = { ...(shader.defines ?? {}), WIRDAN_PATCHES: '' };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PATCH_FRAG_HEAD)
        .replace('#include <map_fragment>', PATCH_FRAG);
    }
    if (toon) {
      Object.assign(shader.uniforms, cine);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + NOISE + CINE_FRAG_HEAD)
        .replace(patches ? '#include <color_fragment>' : '#include <map_fragment>', (patches ? '' : '#include <map_fragment>\n') + CINE_MAP + (patches ? '#include <color_fragment>' : ''))
        .replace('#include <normal_fragment_maps>', CINE_NORMAL)
        .replace('#include <lights_toon_pars_fragment>', CINE_LIGHT(THREE.ShaderChunk.lights_toon_pars_fragment).replace('varying vec3 vViewPosition;', ''))
        .replace(rim ? RIM_FRAG : '#include <opaque_fragment>', CINE_OUT + (rim ? RIM_FRAG : '#include <opaque_fragment>'));
      // dibutuhkan lebih awal daripada letak aslinya (parallax)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vViewPosition;');
    }
    shader.uniforms.uCurvature = curve.uCurvature;
    shader.uniforms.uCurveCenter = curve.uCurveCenter;
    let head = CURVE_HEAD + (toon ? CINE_VERT_HEAD : '');
    if (isOutline) {
      shader.uniforms.uOutlineWidth = line.uOutlineWidth;
      shader.uniforms.uOutlineNear = line.uOutlineNear;
      head += OUTLINE_HEAD;
      shader.defines = { ...(shader.defines ?? {}), WIRDAN_OUTLINE: '' };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + head)
      .replace('#include <project_vertex>', CURVED_PROJECT);
  };
  mat.customProgramCacheKey = () => (isOutline ? 'wirdan-outline' : (patches ? 'wirdan-curved-patches' : 'wirdan-curved') + (rim ? '-rim' : '') + (toon ? '-cine' + ((mat as unknown as THREE.MeshToonMaterial).map ? '-m' : '') + (mat.userData.leaf ? 'leaf' : '') : ''));
  return mat;
}

/** Gradient map abu-abu untuk dunia, efek cel-shading. */
export function makeGradientMap(tones: number[] = [70, 150, 255]): THREE.DataTexture {
  const data = new Uint8Array(tones);
  const tex = new THREE.DataTexture(data, tones.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ramp karakter: 3 tangga warna tegas (bayangan dalam → bayangan hangat → terang).
 * Disimpan 64 piksel supaya letak batasnya bisa diatur dan tepinya tidak bergerigi.
 */
type RGB = [number, number, number];
export interface ToonRamp { deep: RGB; warm: RGB; light: RGB; /** batas pita, 0 = membelakangi cahaya, 1 = menghadap cahaya */ a: number; b: number }
export const RAMPS: Record<'comic' | 'classic', ToonRamp> = {
  comic: { deep: [58, 38, 74], warm: [150, 112, 118], light: [255, 255, 255], a: 0.3, b: 0.56 },
  classic: { deep: [70, 52, 84], warm: [158, 124, 122], light: [255, 255, 255], a: 0.3, b: 0.55 },
};
const RAMP_N = 64;
export const characterRamp = (() => {
  const tex = new THREE.DataTexture(new Uint8Array(RAMP_N * 4), RAMP_N, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
})();
export function setCharacterRamp(r: ToonRamp): void {
  const d = characterRamp.image.data as Uint8Array;
  for (let i = 0; i < RAMP_N; i++) {
    const t = (i + 0.5) / RAMP_N;
    d.set([...(t < r.a ? r.deep : t < r.b ? r.warm : r.light), 255], i * 4);
  }
  characterRamp.needsUpdate = true;
}
setCharacterRamp(RAMPS.classic);

export const gradientMap = makeGradientMap([95, 170, 255]);

/** Ganti tingkat terang cel-shading: 'comic' = dua nada datar, 'classic' = 3-4 nada. */
export function setToonStyle(style: 'comic' | 'classic'): void {
  (gradientMap.image.data as Uint8Array).set(style === 'comic' ? [178, 255, 255] : [95, 170, 255]);
  gradientMap.needsUpdate = true;
  setCharacterRamp(RAMPS[style]);
}

/** Material toon utama (palet atlas + gradient map + curved world). */
export function createToonMaterial(opts: { flat?: boolean; character?: boolean; map?: THREE.Texture } = {}): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    map: opts.map ?? palette.texture,
    gradientMap: opts.character ? characterRamp : gradientMap,
  });
  if (opts.character) mat.userData.character = true; // pass komik memakai aturan garis tinta karakter
  return patchCurved(mat, false, !!opts.flat, !!opts.character);
}

/** Material garis tepi: mesh duplikat sisi belakang berwarna gelap. */
export function createOutlineMaterial(color = '#1d1a2b', line = outlineParams): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  return patchCurved(mat, true, false, false, line);
}

export const sharedMaterials = {
  world: createToonMaterial({ flat: true }),
  character: createToonMaterial({ character: true }),
  outline: createOutlineMaterial(),
  characterOutline: createOutlineMaterial('#1d1a2b', characterOutlineParams),
};
/** tampilkan / sembunyikan garis tepi hull (dunia + karakter) */
export function showOutlines(on: boolean): void {
  sharedMaterials.outline.visible = sharedMaterials.characterOutline.visible = on;
}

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
