import * as THREE from 'three';
import type { BuiltCharacter } from './character';

/**
 * Gerak lentur di atas klip animasi:
 *  - squash & stretch: tubuh memanjang saat melesat, memipih saat mendarat, volume tetap
 *  - rambut, ransel, jubah, dan paket mengayun lalu memantul (pegas)
 * Klip hanya memutar tulang badan, jadi skala `root` dan putaran tulang lentur bebas dipakai di sini.
 */
class Spring {
  x = 0;
  v = 0;
  constructor(private k: number, private c: number) {}
  step(target: number, dt: number): number {
    // langkah kecil supaya stabil di fps rendah
    const n = Math.ceil(dt / 0.012), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-this.k * (this.x - target) - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}

const BAGS = ['bag', 'bag_messenger', 'bag_backpack', 'bag_cape', 'bag_wings', 'parcel_back'];

export class BodyMotion {
  /** kekuatan gerak (0 = mati) */
  amount = 1;
  private squash = new Spring(210, 15);
  private hairX = new Spring(95, 7);
  private hairZ = new Spring(95, 7);
  private bagX = new Spring(130, 9);
  private bagZ = new Spring(120, 9);
  private last = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private acc = new THREE.Vector3();
  private head = new THREE.Vector3();
  private now = new THREE.Vector3();
  private fall = 0;
  private air = 0;
  private fresh = true;

  constructor(private ch: BuiltCharacter) {}

  /** hentakan manual (mis. trampolin) */
  kick(v: number): void { this.squash.v += v; }

  /** panggil setelah mixer.update; `grounded` = kaki menapak */
  update(dt: number, grounded: boolean): void {
    if (dt <= 0) return;
    const { bones, root } = this.ch, k = this.amount;
    // titik acuan di kepala: ikut merasakan langkah, lompatan, dan putaran badan
    this.now.setFromMatrixPosition(bones.head.matrixWorld);
    this.head.copy(this.now).sub(this.last).divideScalar(dt);
    const jump = this.now.distanceToSquared(this.last) > 4; // pindah tempat, bukan bergerak
    this.last.copy(this.now);
    if (this.fresh || jump) { this.fresh = false; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); return; }
    const a = 1 - Math.exp(-dt * 24);
    const vx = this.vel.x, vy = this.vel.y, vz = this.vel.z;
    this.vel.lerp(this.head, a);
    this.acc.set((this.vel.x - vx) / dt, (this.vel.y - vy) / dt, (this.vel.z - vz) / dt).clampLength(0, 60);

    // ---------- squash & stretch ----------
    if (!grounded) this.fall = Math.min(this.fall, this.vel.y);
    // tangga & trotoar memutus pijakan sesaat: jangan dihitung sebagai lompatan
    if (grounded && this.air > 0.12) this.squash.v -= Math.min(4.2, 0.9 + Math.abs(this.fall) * 0.36) * k; // mendarat
    if (!grounded && !this.air && this.vel.y > 0.8) this.squash.v += 1.9 * k; // menolak ke atas
    this.air = grounded ? 0 : this.air + dt;
    if (grounded) this.fall = 0;
    const stretch = grounded ? 0 : THREE.MathUtils.clamp(Math.abs(this.vel.y) * 0.011, 0, 0.09) * k;
    const s = 1 + THREE.MathUtils.clamp(this.squash.step(stretch, dt), -0.2, 0.17), w = 1 / Math.sqrt(s);
    bones.root.scale.set(w, s, w);

    // ---------- rambut & tas ----------
    const yaw = root.rotation.y, sin = Math.sin(yaw), cos = Math.cos(yaw);
    const fwd = this.vel.x * sin + this.vel.z * cos, side = this.vel.x * cos - this.vel.z * sin;
    const afwd = this.acc.x * sin + this.acc.z * cos, aside = this.acc.x * cos - this.acc.z * sin, up = this.acc.y;
    const lim = THREE.MathUtils.clamp;
    const hx = this.hairX.step(lim(fwd * 0.035 + afwd * 0.01 - up * 0.012 - this.vel.y * 0.05, -0.55, 0.75) * k, dt);
    const hz = this.hairZ.step(lim(-side * 0.03 - aside * 0.012, -0.5, 0.5) * k, dt);
    bones.hair?.rotation.set(lim(hx, -0.35, 0.8), 0, lim(hz, -0.5, 0.5));
    const bx = this.bagX.step(lim(up * 0.0085 + afwd * 0.006 + this.vel.y * 0.022, -0.3, 0.35) * k, dt), bz = this.bagZ.step(lim(-aside * 0.008, -0.2, 0.2) * k, dt);
    for (const n of BAGS) {
      const b = bones[n];
      if (!b) continue;
      const cape = n === 'bag_cape';
      // punggung menahan ayunan ke depan; jubah berkibar mengikuti laju lari
      b.rotation.set(lim(cape ? hx * 1.3 + 0.02 : bx, cape ? 0 : -0.05, cape ? 1.1 : 0.32), 0, lim(bz + (cape ? hz * 0.4 : 0), -0.2, 0.2));
    }
  }
}
