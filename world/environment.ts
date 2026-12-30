import * as THREE from 'three';
import { curve, time } from '../engine/materials';
import { cine, SKY_FN, SUN_DIR } from '../engine/cine';

/** semua permukaan air; disembunyikan saat pantulannya sendiri digambar */
export const waters: THREE.Object3D[] = [];

/** Air bergaya toon: pita warna + buih animasi, ikut efek dunia melengkung. */
export function createWaterMaterial(deep = '#2f8fb3', shallow = '#4fb8cf', foam = '#e9fbff', alpha = 1): THREE.ShaderMaterial {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
      uFoam: { value: new THREE.Color(foam) },
    },
  ]);
  uniforms.uCurvature = curve.uCurvature;
  uniforms.uCurveCenter = curve.uCurveCenter;
  uniforms.uTime = time;
  uniforms.uAlpha = { value: alpha };
  for (const k of ['uCine', 'tSky', 'uReflect', 'uReflectMat', 'uReflectY', 'uClipY'] as const) uniforms[k] = cine[k];
  uniforms.uSun = { value: SUN_DIR };
  return new THREE.ShaderMaterial({
    uniforms,
    // air bening: `opacity` rendah membuat pass garis gaya komik menggambar isi airnya, bukan permukaannya
    ...(alpha < 1 ? { transparent: true, depthWrite: false, opacity: 0.5 } : {}),
    fog: true,
    vertexShader: /* glsl */ `
      #include <common>
      #include <fog_pars_vertex>
      uniform float uCurvature;
      uniform vec3 uCurveCenter;
      uniform float uTime;
      varying vec3 vW;
      varying vec4 vRef;
      varying float vY;
      uniform float uCine;
      uniform mat4 uReflectMat;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vY = w.y;
        { vec2 e = w.xz - uCurveCenter.xz; vRef = uReflectMat * vec4(w.x, w.y + dot(e, e) * uCurvature, w.z, 1.0); }
        if (uCine < 0.5) w.y += sin(w.x * 0.35 + uTime * 1.2) * 0.05 + cos(w.z * 0.3 + uTime) * 0.05;
        vW = w.xyz;
        vec2 d = w.xz - uCurveCenter.xz;
        w.y -= dot(d, d) * uCurvature;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uFoam;
      uniform float uAlpha;
      uniform float uTime;
      uniform float uCine, uReflectY;
      uniform sampler2D tSky, uReflect;
      uniform vec3 uSun;
      varying vec3 vW;
      varying vec4 vRef;
      varying float vY;
      ${SKY_FN}
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec3 nd(vec2 p) {                              // derau nilai + turunannya
        vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
        float a = h2(i), b = h2(i + vec2(1, 0)), c = h2(i + vec2(0, 1)), e = h2(i + vec2(1, 1));
        return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + e) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + e) * u.yx));
      }
      void main() {
        if (uCine > 0.5) {
          vec2 p = vW.xz; float far = distance(vW, cameraPosition), fade = (vY < -1.0 ? 1.0 : 0.4) / (1.0 + far * 0.035);
          vec2 g = nd(p * 0.55 + vec2(uTime * 0.35, uTime * 0.21)).yz * 0.55 + nd(mat2(0.8, 0.6, -0.6, 0.8) * p * 1.3 - vec2(uTime * 0.5, 0.0)).yz * 0.42 + nd(p * 3.7 + vec2(-uTime * 0.7, uTime * 0.6)).yz * 0.30;
          vec3 nrm = normalize(vec3(-g.x * 0.16 * fade, 1.0, -g.y * 0.16 * fade)), V = normalize(cameraPosition - vW);
          float nv = max(dot(nrm, V), 0.03), fr = 0.03 + 0.97 * pow(1.0 - nv, 5.0);
          vec3 R = reflect(-V, nrm); R.y = abs(R.y);
          vec3 refl = skyDome(R, 1.5) * 1.3;
          if (abs(vY - uReflectY) < 0.2) {           // planar reflection
            vec2 uv = vRef.xy / vRef.w + nrm.xz * vec2(0.55, 0.9) * (0.25 + 0.75 * fade);
            vec2 e = smoothstep(vec2(0.0), vec2(0.03), uv) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - uv);
            refl = mix(refl, texture2D(uReflect, clamp(uv, 0.001, 0.999)).rgb, e.x * e.y);
          }
          vec3 body = mix(vec3(0.010, 0.060, 0.072), vec3(0.035, 0.150, 0.150), smoothstep(0.2, 0.8, nd(p * 0.06).x) * 0.7);
          float spec = pow(max(dot(nrm, normalize(V + uSun)), 0.0), 420.0) * 14.0;
          vec3 col = mix(body, refl, clamp(fr * 1.15 + 0.10, 0.0, 1.0)) + vec3(1.0, 0.92, 0.78) * spec;
          gl_FragColor = vec4(col, uAlpha < 0.99 ? mix(0.80, 1.0, fr) : 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
          return;
        }
        float a = sin(vW.x * 0.21 + sin(vW.z * 0.17 + uTime * 0.4) * 2.0 + uTime * 0.5);
        float b = sin(vW.z * 0.29 - uTime * 0.45 + sin(vW.x * 0.11) * 1.5);
        float n = a * b;
        vec3 col = mix(uDeep, uShallow, step(0.1, n));
        col = mix(col, uFoam, step(0.78, n) * 0.9);
        gl_FragColor = vec4(col, mix(uAlpha, 1.0, step(0.78, n) * 0.6 * step(uAlpha, 0.99)));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export function createSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#3d9ee0') },
      uCine: cine.uCine,
      tSky: cine.tSky,
      uHorizon: { value: new THREE.Color('#bfeaf2') },
      uSunDir: { value: SUN_DIR.clone() },
      uComic: { value: 0 },
      uCloudDark: { value: new THREE.Color('#56c6c4') },
      uCloudLight: { value: new THREE.Color('#c9f5ee') },
      uTime: time,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform float uComic;
      uniform float uCine;
      uniform sampler2D tSky;
      ${SKY_FN}
      uniform vec3 uCloudDark;
      uniform vec3 uCloudLight;
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        if (uCine > 0.5) {                          // SKY DOME: panorama + cakram matahari HDR
          float s = dot(d, uSunDir);
          vec3 c = skyDome(d, 0.0) * 1.35;
          gl_FragColor = vec4(c + vec3(1.0, 0.86, 0.62) * (smoothstep(0.99935, 0.9997, s) * 22.0 + pow(max(s, 0.0), 700.0) * 1.6), 1.0);
          #include <colorspace_fragment>
          return;
        }
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
        if (uComic > 0.5) {
          // awan cat datar: bidang langit diproyeksikan, ambang fbm bertepi keras
          vec2 p = d.xz / (max(d.y, 0.0) + 0.18) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
          float n = fbm(p);
          float band = smoothstep(0.0, 0.25, d.y) * (1.0 - smoothstep(0.75, 0.98, d.y));
          float dark = step(0.56, n) * band;
          float light = step(0.6, fbm(p * 1.35 + 4.2)) * band * (1.0 - dark);
          col = mix(col, uCloudDark, dark * 0.9);
          col = mix(col, uCloudLight, light * 0.75);
          // awan rendah di cakrawala
          float low = step(0.5, fbm(vec2(atan(d.z, d.x) * 6.0, 0.0) + vec2(0.0, d.y * 40.0))) * (1.0 - smoothstep(0.02, 0.14, d.y)) * step(0.0, d.y);
          col = mix(col, uCloudLight, low * 0.6);
        } else {
          float s = dot(d, uSunDir);
          col = mix(col, vec3(1.0, 0.98, 0.9), step(0.9985, s));
          col += vec3(1.0, 0.9, 0.7) * smoothstep(0.94, 1.0, s) * 0.18;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), mat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.userData.noComicEdge = true;
  return sky;
}

/** Awan cel-shaded yang melayang pelan mengelilingi kota. */
export function createClouds(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshToonMaterial({ color: '#ffffff', fog: false });
  const ico = new THREE.IcosahedronGeometry(1, 1);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rnd() * 4);
    for (let k = 0; k < puffs; k++) {
      const m = new THREE.Mesh(ico, mat);
      m.userData.noComicEdge = true;
      const s = 9 + rnd() * 12;
      m.scale.set(s * 1.4, s * 0.8, s);
      m.position.set((k - puffs / 2) * 13 + rnd() * 6, rnd() * 5, rnd() * 8);
      cloud.add(m);
    }
    const a = (i / 16) * Math.PI * 2 + rnd() * 0.3;
    const r = 280 + rnd() * 180;
    cloud.position.set(Math.cos(a) * r, 85 + rnd() * 70, Math.sin(a) * r);
    cloud.lookAt(0, cloud.position.y, 0);
    group.add(cloud);
  }
  return group;
}
