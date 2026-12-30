import * as THREE from 'three';
import { audio } from '../engine/audio';
import { SKI_GATES, SKI_HALF, SKI_JUMPS, SKI_LEN, skiAt, snowHeight } from '../world/snowMap';

/** hasil satu kali meluncur */
export interface SkiResult { time: number; gates: number; total: number }

/**
 * Meluncur dengan papan ski dari puncak ke desa. Posisi disimpan sebagai jarak di sepanjang lintasan
 * (`s`) dan geser ke samping (`lat`), jadi pemain tidak bisa tersangkut atau jatuh dari gunung.
 * Atas = merunduk (cepat), bawah = rem, kiri/kanan = belok, Spasi = lompat.
 */
export class SkiRun {
  s = 1.5;
  lat = 0;
  v = 3;
  yaw: number;
  /** miring badan saat berbelok */
  lean = 0;
  time = 0;
  gates = 0;
  readonly pos = new THREE.Vector3();
  private latV = 0;
  private air = 0;
  private vy = 0;
  private next = 0;
  private hop = 0;
  private carve = 0;
  private chip = document.createElement('div');

  constructor(root: HTMLElement) {
    this.chip.className = 'paper ski-chip';
    root.append(this.chip);
    const p = skiAt(this.s);
    this.yaw = Math.atan2(p.dx, p.dz);
    this.place();
  }

  private place(): void {
    const p = skiAt(this.s), x = p.x - p.dz * this.lat, z = p.z + p.dx * this.lat;
    this.pos.set(x, snowHeight(x, z) + this.air, z);
  }

  /** `push` 1 = merunduk … -1 = rem; mengembalikan hasil bila sudah sampai garis akhir */
  update(dt: number, steer: number, push: number, jump: boolean): SkiResult | null {
    const p = skiAt(this.s), q = skiAt(this.s + 3), slope = (p.y - q.y) / 3, end = this.s > SKI_LEN - 9;
    this.time += dt;
    const drag = this.v * this.v * (push > 0.2 ? 0.0095 : 0.017) + 0.25 + (push < -0.2 ? 6.5 : 0) + (end ? 9 : 0);
    this.v = THREE.MathUtils.clamp(this.v + (9.8 * slope * 0.9 + (push > 0.2 && !end ? 1.7 : 0) - drag) * dt, end ? 2 : 1.6, 16);
    // di tikungan badan terlempar ke luar, jadi harus berbelok
    const turn = (p.dx * q.dz - p.dz * q.dx) / 3;
    this.latV = THREE.MathUtils.damp(this.latV, steer * (3.2 + this.v * 0.34) - turn * this.v * this.v * 0.32, this.air > 0 ? 1.5 : 6, dt);
    this.lat += this.latV * dt;
    if (Math.abs(this.lat) > SKI_HALF - 0.6) { // salju tebal di tepi: melambat
      this.lat = Math.sign(this.lat) * (SKI_HALF - 0.6);
      this.latV *= 0.5;
      this.v = Math.max(2.5, this.v - 7 * dt);
    }
    if (jump && this.air <= 0) { this.vy = 4.6; this.air = 0.01; audio.sfx('jump'); }
    const s0 = this.s;
    this.s += this.v * dt;
    if (this.air <= 0 && this.hop < SKI_JUMPS.length && s0 < SKI_JUMPS[this.hop] && this.s >= SKI_JUMPS[this.hop] && Math.abs(this.lat) < 2.4) { this.vy = 3.4 + this.v * 0.24; this.air = 0.4; audio.sfx('boing'); }
    while (this.hop < SKI_JUMPS.length && this.s > SKI_JUMPS[this.hop]) this.hop++;
    if (this.air > 0) {
      this.vy -= 13 * dt;
      this.air += this.vy * dt;
      if (this.air <= 0) { this.air = 0; this.vy = 0; audio.sfx('hop', 0.5); }
    }
    while (this.next < SKI_GATES.length && this.s >= SKI_GATES[this.next].s) {
      const ok = Math.abs(this.lat - SKI_GATES[this.next].side) < 2.1;
      if (ok) this.gates++;
      audio.sfx(ok ? 'coin' : 'click');
      this.next++;
    }
    this.carve -= dt;
    if (this.carve <= 0 && this.air <= 0 && Math.abs(this.latV) > 2.4) { this.carve = 0.42; audio.sfx('scrape', 0.35); }
    this.place();
    const base = Math.atan2(p.dx, p.dz), aim = base - Math.atan2(this.latV, Math.max(4, this.v)), d = Math.atan2(Math.sin(aim - this.yaw), Math.cos(aim - this.yaw));
    this.yaw += d * Math.min(1, dt * 9);
    this.lean = THREE.MathUtils.damp(this.lean, THREE.MathUtils.clamp(this.latV * 0.055, -0.45, 0.45), 8, dt);
    const text = `⛷️ <b>${Math.round(this.v * 3.6)} km/h</b> · 🚩 ${this.gates}/${SKI_GATES.length} · ${Math.max(0, Math.round(SKI_LEN - this.s))} m`;
    if (this.chip.innerHTML !== text) this.chip.innerHTML = text;
    return this.s >= SKI_LEN - 2 ? { time: this.time, gates: this.gates, total: SKI_GATES.length } : null;
  }

  get flying(): boolean { return this.air > 0.05; }
  dispose(): void { this.chip.remove(); }
}
