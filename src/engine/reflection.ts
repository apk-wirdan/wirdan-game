import * as THREE from 'three';
import { cine } from './cine';
import { curve } from './materials';
import { pbr } from './pbr';

/**
 * PLANAR REFLECTIONS untuk laut, kanal, sungai, kolam, dan danau.
 * Kota digambar sekali lagi dari kamera yang dicerminkan pada bidang air.
 * Dunia melengkung ke bawah; di dalam cermin lengkungannya harus ke atas, jadi
 * `uCurvature` dibalik selama pass ini supaya pantulan tetap pas dengan bendanya.
 */
export class PlanarReflection {
  readonly rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 0 });
  private cam = new THREE.PerspectiveCamera();
  private m = new THREE.Matrix4();
  private look = new THREE.Vector3();
  private frame = 0;
  constructor() { cine.uReflect.value = this.rt.texture; }
  setSize(w: number, h: number): void { this.rt.setSize(Math.max(2, w | 0), Math.max(2, h | 0)); }

  /** `hide` = benda yang tidak ikut dipantulkan; `every` = gambar ulang tiap n bingkai */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, y: number | null, hide: THREE.Object3D[], every: number): void {
    if (y === null) { cine.uReflectY.value = -1e9; return; }
    if (cine.uReflectY.value === y && this.frame++ % every) return;
    camera.updateMatrixWorld();
    // titik di bawah pemain adalah pusat lengkungan, jadi di sana bidang air tepat setinggi y
    const c = this.cam, up = this.look.set(0, 0, -1).transformDirection(camera.matrixWorld).clone();
    c.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z);
    c.up.set(0, 1, 0).transformDirection(camera.matrixWorld); c.up.y *= -1; c.up.negate();
    c.lookAt(c.position.x + up.x, c.position.y - up.y, c.position.z + up.z);
    c.near = camera.near; c.far = camera.far;
    c.updateMatrixWorld(true);
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    cine.uReflectMat.value.copy(this.m).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    cine.uReflectY.value = y;
    const was = hide.map((o) => o.visible), k = curve.uCurvature.value, auto = r.shadowMap.autoUpdate, par = cine.uParallax.value;
    for (const o of hide) o.visible = false;
    curve.uCurvature.value = -k; pbr.uAces.value = 0; cine.uClipY.value = y - 0.04; cine.uParallax.value = 0; r.shadowMap.autoUpdate = false;
    try { r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); } finally {
      r.setRenderTarget(null); curve.uCurvature.value = k; pbr.uAces.value = 1; cine.uClipY.value = -1e9; cine.uParallax.value = par; r.shadowMap.autoUpdate = auto;
      hide.forEach((o, i) => { o.visible = was[i]; });
    }
  }
}
