import * as THREE from 'three';
import type { Animator, BuiltCharacter } from './character';

/**
 * SKELETAL ANIMATION prosedural di atas klip: napas, kepala & punggung menoleh ke lawan bicara,
 * dan kaki menapak permukaan (inverse kinematics dua tulang) di tangga dan lereng.
 * Putaran asli klip dikembalikan sebelum klip berikutnya dihitung, jadi tidak menumpuk.
 */
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion();
const cl = THREE.MathUtils.clamp;
const ANKLE = 0.40;

export class RigLayer {
  private saved: [THREE.Object3D, THREE.Quaternion][] = [];
  private hipsY: number | null = null;
  private yaw = 0; private pitch = 0;
  private lift = [0, 0]; private drop = 0;

  constructor(private ch: BuiltCharacter, anim: Animator, private ground?: (x: number, z: number, from: number) => number) { anim.before = () => this.restore(); }

  restore(): void {
    for (const [b, o] of this.saved) b.quaternion.copy(o);
    this.saved.length = 0;
    if (this.hipsY !== null) { this.ch.bones.hips.position.y = this.hipsY; this.hipsY = null; }
  }
  private turn(name: string, axis: THREE.Vector3, a: number): void {
    const b = this.ch.bones[name];
    if (!b || Math.abs(a) < 1e-4) return;
    if (!this.saved.some(([o]) => o === b)) this.saved.push([b, b.quaternion.clone()]);
    b.quaternion.premultiply(q.setFromAxisAngle(axis, a));
  }

  /** `look` = titik yang dilihat; `calm` = berdiri/duduk diam (napas tampak); `feet` = kaki menapak */
  update(dt: number, t: number, look: THREE.Vector3 | null, calm: boolean, feet: boolean): void {
    const { root, bones } = this.ch, k = 1 - Math.exp(-dt * 6);
    let yaw = 0, pitch = 0;
    if (look) {
      v.copy(look).sub(root.position);
      const a = Math.atan2(v.x, v.z) - root.rotation.y, d = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(d) < 1.9) { yaw = cl(d, -1.05, 1.05); pitch = cl(-Math.atan2(v.y - 1.55 * root.scale.y, Math.hypot(v.x, v.z)), -0.4, 0.4); }
    }
    this.yaw += (yaw - this.yaw) * k; this.pitch += (pitch - this.pitch) * k;
    this.turn('spine', Y, this.yaw * 0.28); this.turn('head', Y, this.yaw * 0.68); this.turn('head', X, this.pitch * 0.8);
    if (calm) {
      const b = Math.sin(t * 1.9 + root.id);
      this.turn('spine', X, b * 0.013); this.turn('head', X, -b * 0.010); this.turn('armL', new THREE.Vector3(0, 0, 1), 0.012 + b * 0.012); this.turn('armR', new THREE.Vector3(0, 0, 1), -0.012 - b * 0.012);
      this.turn('hips', new THREE.Vector3(0, 0, 1), Math.sin(t * 0.55 + root.id) * 0.012);
    }
    if (this.ground) this.plant(feet, k, bones);
  }

  private plant(on: boolean, k: number, bones: Record<string, THREE.Bone>): void {
    const { root } = this.ch, want = [0, 0];
    if (on) {
      root.updateMatrixWorld(true);
      (['L', 'R'] as const).forEach((s, i) => {
        bones['shin' + s].localToWorld(v.set(0, -ANKLE, 0));
        const h = this.ground!(v.x, v.z, root.position.y + 0.7) - root.position.y;
        const near = 1 - cl((v.y - root.position.y - 0.14) / 0.2, 0, 1);         // kaki yang sedang melangkah tidak ditahan
        if (Math.abs(h) < 0.42) want[i] = h * near;
      });
    }
    for (const i of [0, 1]) this.lift[i] += (want[i] - this.lift[i]) * Math.min(1, k * 2.2);
    this.drop += (Math.max(-0.3, Math.min(0, want[0], want[1])) - this.drop) * Math.min(1, k * 1.6);
    if (Math.abs(this.lift[0]) + Math.abs(this.lift[1]) + Math.abs(this.drop) < 0.004) return;
    this.hipsY = bones.hips.position.y;
    const sc = root.scale.y || 1;
    bones.hips.position.y += this.drop / sc;
    (['L', 'R'] as const).forEach((s, i) => {
      const e = (this.lift[i] - this.drop) / sc;
      if (Math.abs(e) < 0.004) return;
      const th = bones['thigh' + s], sh = bones['shin' + s], a = sh.position.length(), b = ANKLE;
      th.updateMatrix(); sh.updateMatrix();
      v.set(0, -b, 0).applyMatrix4(sh.matrix).applyMatrix4(th.matrix).sub(th.position);
      w.copy(v); w.y += e;
      const L0 = cl(Math.hypot(v.y, v.z), 0.1, (a + b) * 0.999), L1 = cl(Math.hypot(w.y, w.z), 0.12, (a + b) * 0.999);
      const hip = (L: number) => Math.acos(cl((a * a + L * L - b * b) / (2 * a * L), -1, 1)), knee = (L: number) => Math.PI - Math.acos(cl((a * a + b * b - L * L) / (2 * a * b), -1, 1));
      const dir = Math.atan2(-w.z, -w.y) - Math.atan2(-v.z, -v.y), dk = knee(L1) - knee(L0), dh = dir - (hip(L1) - hip(L0));
      this.turn('thigh' + s, X, dh); this.turn('shin' + s, X, dk);
    });
  }
}
