import * as THREE from 'three';
import { TEX, only, picture } from '../engine/cine';

/**
 * CAMERA PROJECTION + PARALLAX LATAR.
 * Lukisan pegunungan (`gunung.webp`) diproyeksikan oleh empat proyektor di pusat kota ke
 * tiga lapis relief kasar. Dari pusat kota gambarnya persis seperti lukisan; saat pemain
 * bergeser, tiap lapis bergerak dengan laju berbeda karena jaraknya memang berbeda.
 */
export const PROJECTOR = new THREE.Vector3(0, 8, 0);
const LOW = -0.16, HIGH = 0.34;

/** geser lukisan ke barat saat pemain berada di Pegunungan Salju, supaya tidak pernah ditembus */
const shift = { value: 0 };
export const setMatteShift = (x: number) => { shift.value = x; };

export function buildMatte(): THREE.Group {
  const group = new THREE.Group(), map = picture(TEX.matte);
  group.name = 'matte-painting';
  map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  // empat proyektor: +X, +Z, -X, -Z; bidang pandang 90° dan bingkai tegak tidak simetris
  const proj = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, z]) => {
    const cam = new THREE.PerspectiveCamera();
    cam.position.copy(PROJECTOR);
    cam.lookAt(PROJECTOR.x + x, PROJECTOR.y, PROJECTOR.z + z);
    cam.updateMatrixWorld(true);
    cam.projectionMatrix.makePerspective(-1, 1, HIGH, LOW, 1, 4000);
    return new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  });
  [380, 590, 860].forEach((R, layer) => {
    const N = 128, M = 6, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      const a = (i / N) * Math.PI * 2, t = j / M;
      // relief: lereng mundur ke atas, punggungan maju-mundur
      const r = R * (0.92 + 0.16 * t + 0.05 * Math.sin(a * 9 + layer * 2) * (1 - t) + 0.035 * Math.sin(a * 23 + layer));
      const sq = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      pos.push(PROJECTOR.x + Math.cos(a) * r, PROJECTOR.y + (LOW + (HIGH - LOW) * t) * r * sq, PROJECTOR.z + Math.sin(a) * r);
      if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      depthWrite: false, // selalu di belakang gunung & bangunan sungguhan
      uniforms: { tMap: { value: map }, uProj: { value: proj }, uRow: { value: layer }, uShift: shift },
      vertexShader: 'uniform float uShift; varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4( position + vec3( uShift, 0.0, 0.0 ), 1.0 ); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; uniform mat4 uProj[4]; uniform float uRow; varying vec3 vP;
        void main() {
          vec4 best = vec4( 0.0 ); float col = 0.0;
          for ( int i = 0; i < 4; i ++ ) {               // proyektor yang menghadap titik ini
            vec4 q = uProj[ i ] * vec4( vP, 1.0 );
            if ( q.w > 0.0 && abs( q.x ) <= q.w * 1.0005 && q.w > best.w ) { best = q; col = float( i ); }
          }
          if ( best.w <= 0.0 ) discard;
          vec2 uv = best.xy / best.w * 0.5 + 0.5;
          uv = vec2( ( col + clamp( uv.x, 0.001, 0.999 ) ) / 4.0, 1.0 - ( uRow + 1.0 - clamp( uv.y, 0.003, 0.997 ) ) / 3.0 );
          vec4 c = texture2D( tMap, uv );
          if ( c.a < 0.5 ) discard;
          gl_FragColor = vec4( c.rgb * 1.3, 1.0 );
        }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = -9 + (2 - layer) * 0.1;
    group.add(m);
  });
  only.cine.push(group);
  return group;
}
