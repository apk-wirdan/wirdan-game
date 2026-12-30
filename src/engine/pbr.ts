import * as THREE from 'three';
import { cine, SKY_FN, VOLUME } from './cine';
import { computeOutlineNormals, patchCurved, sharedMaterials } from './materials';
import { palette } from './palette';

/**
 * Bahan kendaraan: PBR (logam, kekasaran, lapisan pernis) + cahaya tepi Fresnel.
 *  - Satu material untuk semua bagian: warna dan sifat bahannya disimpan per titik (atribut `color` & `pbr`),
 *    jadi satu mobil lengkap tetap satu kali gambar.
 *  - Pantulan lingkungan dari panorama kecil yang dihitung sendiri (langit, awan, kaki langit, aspal).
 *  - Gaya Sinematik: hasilnya HDR dan nadanya dipetakan ACES oleh `cinepass.ts` bersama seluruh gambar.
 *    Gaya lain & pratinjau di Lemari menulis langsung ke layar, jadi ACES dipasang di shader ini (`uAces`).
 */
export type Finish = 'paint' | 'matte' | 'chrome' | 'steel' | 'gold' | 'plastic' | 'rubber' | 'glass' | 'leather' | 'cloth' | 'lamp';
/** [logam, kekasaran, pernis, cahaya sendiri] */
const FINISH: Record<Finish, [number, number, number, number]> = {
  paint: [0.3, 0.34, 1, 0], matte: [0, 0.62, 0.15, 0], chrome: [1, 0.09, 0, 0], steel: [0.95, 0.36, 0, 0], gold: [1, 0.24, 0, 0], plastic: [0, 0.5, 0.1, 0],
  rubber: [0, 0.92, 0, 0], glass: [0.1, 0.05, 1, 0], leather: [0, 0.58, 0.12, 0], cloth: [0, 0.95, 0, 0], lamp: [0, 0.12, 1, 0.55],
};

export const pbr = {
  /** 1 = tulis langsung ke layar dengan ACES; 0 = biarkan HDR (dipetakan di pasca-proses) */
  uAces: { value: 1 },
  /** kekuatan cahaya tepi */
  uRim: { value: 1 },
};

/** panorama kecil untuk pantulan (dibuat sekali; tiap renderer menyaringnya sendiri menjadi PMREM) */
let env: THREE.DataTexture | null = null;
function environment(): THREE.DataTexture {
  if (env) return env;
  const W = 256, H = 128, d = new Float32Array(W * H * 4), mix = THREE.MathUtils.lerp, ss = THREE.MathUtils.smoothstep;
  const sun = new THREE.Vector3(32, 55, -40).normalize(), v = new THREE.Vector3();
  const wave = (a: number, b: number) => Math.sin(a * 3 + b * 7) + Math.sin(a * 7 - b * 11 + 1.3) * 0.6 + Math.sin(a * 13 + b * 19 + 4) * 0.35;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    // baris 0 = bawah (flipY = false)
    const el = ((j + 0.5) / H - 0.5) * Math.PI, az = ((i + 0.5) / W - 0.5) * Math.PI * 2;
    v.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    let c: [number, number, number];
    const line = 0.05 + 0.045 * Math.abs(Math.sin(az * 5) + Math.sin(az * 11 + 2) * 0.6); // siluet gedung & pohon
    if (v.y < 0) { const k = ss(-v.y, 0, 0.5); c = [mix(0.34, 0.12, k), mix(0.32, 0.115, k), mix(0.3, 0.115, k)]; }
    else if (v.y < line) c = [0.2, 0.19, 0.18];
    else {
      const k = Math.pow(v.y, 0.55), cloud = ss(wave(az, el * 1.7), 0.5, 1.5) * ss(v.y, 0.06, 0.25) * 0.85;
      c = [mix(1.25, 0.24, k), mix(1.3, 0.5, k), mix(1.35, 1.05, k)];
      c = [mix(c[0], 1.7, cloud), mix(c[1], 1.68, cloud), mix(c[2], 1.65, cloud)];
      const s = v.dot(sun), glow = Math.pow(Math.max(0, s), 60) * 2.2 + (s > 0.9965 ? 26 : 0);
      c = [c[0] + glow, c[1] + glow * 0.9, c[2] + glow * 0.72];
    }
    d.set([...c, 1], (j * W + i) * 4);
  }
  env = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType);
  env.mapping = THREE.EquirectangularReflectionMapping;
  env.colorSpace = THREE.LinearSRGBColorSpace;
  env.minFilter = env.magFilter = THREE.LinearFilter;
  env.needsUpdate = true;
  return env;
}

const f = (x: number) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const HEAD = /* glsl */ `
varying vec4 vPbr;
varying vec3 vWP;
uniform float uCine, uOutdoor, uBake, uAces, uRim;
uniform sampler2D tSky;
uniform highp sampler3D tLight;
${SKY_FN}
/** cahaya panggang kota: rgb = pantulan warna, a = langit yang terlihat */
vec4 cityLight( vec3 p, vec3 nrm ) {
  vec3 q = p + nrm * 0.75;
  float h = pow( clamp( ( q.y - ${f(VOLUME.y0)} ) / ${f(VOLUME.sy)}, 0.0, 1.0 ), ${f(1 / VOLUME.pow)} );
  vec3 c = vec3( ( q.x - ${f(VOLUME.x0)} ) / ${f(VOLUME.sx)}, ( h * ${f(VOLUME.ny - 1)} + 0.5 ) / ${f(VOLUME.ny)}, ( q.z - ${f(VOLUME.z0)} ) / ${f(VOLUME.sz)} );
  float inside = step( 0.0, c.x ) * step( c.x, 1.0 ) * step( 0.0, c.z ) * step( c.z, 1.0 ) * smoothstep( -5.0, -3.5, p.y );
  return mix( vec4( 0.0, 0.0, 0.0, 1.0 ), texture( tLight, c ), inside * uBake * uCine );
}
vec3 acesFilm( vec3 v ) {
  v = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * v;
  v = ( v * ( v + 0.0245786 ) - 0.000090537 ) / ( v * ( 0.983729 * v + 0.4329510 ) + 0.238081 );
  return clamp( mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * v, 0.0, 1.0 );
}
`;
const OUT = /* glsl */ `
{
  vec3 wN = inverseTransformDirection( normal, viewMatrix ), Vw = normalize( cameraPosition - vWP );
  vec4 bk = cityLight( vWP, wN );
  float open = mix( 0.35, 1.0, bk.a ), nv = max( dot( normal, normalize( vViewPosition ) ), 0.0 );
  outgoingLight += bk.rgb * 1.6 * diffuseColor.rgb * ( 1.0 - metalnessFactor );
  // FRESNEL RIM: pinggiran bodi menyala, paling kuat di sisi matahari dan di bagian atas
  float rim = pow( 1.0 - nv, 3.2 ), side = 0.4 + 0.35 * max( wN.y, 0.0 );
  #if NUM_DIR_LIGHTS > 0
    side += 0.75 * smoothstep( -0.3, 0.7, dot( normal, directionalLights[ 0 ].direction ) );
  #endif
  vec3 sky = mix( vec3( 0.80, 0.93, 1.05 ), skyDome( reflect( -Vw, wN ) * vec3( 1.0, sign( wN.y + 0.4 ), 1.0 ), 5.0 ), uCine * 0.6 );
  outgoingLight += sky * rim * side * uRim * ( 1.0 - 0.75 * roughnessFactor ) * mix( 0.35, 1.0, uOutdoor ) * open;
  outgoingLight = mix( outgoingLight, acesFilm( outgoingLight * 1.15 ), uAces );
}
#include <opaque_fragment>
`;

function create(clear: boolean): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 1, clearcoat: 1, clearcoatRoughness: 0.04, envMap: environment(), envMapIntensity: 0.85 });
  if (clear) { m.transparent = true; m.opacity = 0.3; m.depthWrite = false; m.side = THREE.DoubleSide; }
  // pass komik mengenali warna bagian dari palet (uv), sama seperti benda dunia lain
  if (!clear) m.userData.paletteId = true;
  patchCurved(m);
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    for (const k of ['uCine', 'uOutdoor', 'uBake', 'tSky', 'tLight'] as const) s.uniforms[k] = cine[k];
    s.uniforms.uAces = pbr.uAces; s.uniforms.uRim = pbr.uRim;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 pbr;\nvarying vec4 vPbr;\nvarying vec3 vWP;')
      .replace('vec4 mvPosition = vec4( transformed, 1.0 );', 'vPbr = pbr; vWP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvec4 mvPosition = vec4( transformed, 1.0 );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPbr.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.x;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vPbr.z;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vPbr.w;')
      .replace('#include <opaque_fragment>', OUT);
  };
  m.customProgramCacheKey = () => 'wirdan-pbr' + (clear ? '-kaca' : '');
  return m;
}
const glow = (color: string, k: number) => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return patchCurved(m);
};
let mats: { body: THREE.MeshPhysicalMaterial; clear: THREE.MeshPhysicalMaterial; brake: THREE.Material; turn: THREE.Material } | null = null;
export const pbrMaterials = () => (mats ??= { body: create(false), clear: create(true), brake: glow('#ff2a1c', 2.4), turn: glow('#ff9a1f', 2.6) });

const _p = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();
/** Mengumpulkan bagian-bagian kendaraan menjadi satu mesh PBR (+ garis tepi untuk gaya Klasik). */
export class PartBuilder {
  private pos: number[] = []; private nor: number[] = []; private onr: number[] = []; private uv: number[] = []; private col: number[] = []; private pbr: number[] = []; private idx: number[] = [];
  /** dikalikan ke semua matriks: letak kendaraan → letak simpul yang bergerak */
  constructor(private inv = new THREE.Matrix4()) {}
  get empty(): boolean { return !this.idx.length; }
  add(geo: THREE.BufferGeometry, color: string, finish: Finish, m = new THREE.Matrix4()): void {
    if (!geo.getAttribute('outlineNormal')) computeOutlineNormals(geo, 1);
    const M = this.inv.clone().multiply(m), p = geo.getAttribute('position'), n = geo.getAttribute('normal'), o = geo.getAttribute('outlineNormal'), ix = geo.getIndex();
    const base = this.pos.length / 3, [u, v] = palette.uv(color, 'plain'), fin = FINISH[finish], flip = M.determinant() < 0;
    _nm.getNormalMatrix(M); _c.set(color);
    for (let i = 0; i < p.count; i++) {
      _p.fromBufferAttribute(p, i).applyMatrix4(M); this.pos.push(_p.x, _p.y, _p.z);
      _p.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize(); this.nor.push(_p.x, _p.y, _p.z);
      _p.fromBufferAttribute(o, i).applyMatrix3(_nm).normalize(); this.onr.push(_p.x, _p.y, _p.z);
      this.uv.push(u, v); this.col.push(_c.r, _c.g, _c.b); this.pbr.push(...fin);
    }
    const N = ix ? ix.count : p.count, at = (i: number) => base + (ix ? ix.getX(i) : i);
    for (let i = 0; i < N; i += 3) this.idx.push(at(i), at(i + (flip ? 2 : 1)), at(i + (flip ? 1 : 2)));
  }
  /** salin geometri jadi beserta warna dan bahannya */
  merge(g: THREE.BufferGeometry, m: THREE.Matrix4): void {
    const M = this.inv.clone().multiply(m), base = this.pos.length / 3, A = (k: string) => g.getAttribute(k) as THREE.BufferAttribute, p = A('position'), n = A('normal'), o = A('outlineNormal'), ix = g.getIndex()!;
    _nm.getNormalMatrix(M);
    for (let i = 0; i < p.count; i++) {
      _p.fromBufferAttribute(p, i).applyMatrix4(M); this.pos.push(_p.x, _p.y, _p.z);
      _p.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize(); this.nor.push(_p.x, _p.y, _p.z);
      _p.fromBufferAttribute(o, i).applyMatrix3(_nm).normalize(); this.onr.push(_p.x, _p.y, _p.z);
    }
    for (const [k, a] of [['uv', this.uv], ['color', this.col], ['pbr', this.pbr]] as [string, number[]][]) for (const v of A(k).array) a.push(v);
    for (let i = 0; i < ix.count; i++) this.idx.push(base + ix.getX(i));
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), set = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    set('position', this.pos, 3); set('normal', this.nor, 3); set('outlineNormal', this.onr, 3); set('uv', this.uv, 2); set('color', this.col, 3); set('pbr', this.pbr, 4);
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}
/** mesh + garis tepinya dari geometri jadi (geometri boleh dipakai bersama) */
export function pbrMesh(g: THREE.BufferGeometry, mat: THREE.Material = pbrMaterials().body, line = true): THREE.Mesh {
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = line; m.frustumCulled = false;
  if (line) { const h = new THREE.Mesh(g, sharedMaterials.outline); h.frustumCulled = false; m.add(h); }
  return m;
}
