import * as THREE from 'three';
import { audio } from '../engine/audio';
import type { CapsuleController, PhysicsWorld } from '../engine/physics';
import { officeAt } from '../world/officeMap';
import { isUnder } from '../world/zones';
import { disposeVehicle, makePlayerVehicle } from '../world/vehicles';
import { VEHICLE_BY_ID, type VehicleDef } from './data/vehicles';
import { saves } from './state';

const FOOT = { radius: 0.3, height: 1.1 };
/** keadaan kendaraan pemain yang dibaca lalu lintas */
export interface DriverInfo { yaw: number; speed: number; radius: number; half: number }

/**
 * Mengemudi motor/mobil sendiri. Kendaraan hanya ada selama dipakai pemiliknya:
 * saat turun ia terparkir di tempat (hanya terlihat oleh pemiliknya) dan bisa dipanggil lagi kapan saja.
 */
export class Driving {
  def: VehicleDef | null = null;
  yaw = 0;
  speed = 0;
  /** kemiringan badan mengikuti jalan (positif = menanjak) */
  pitch = 0;
  private group: THREE.Group | null = null;
  private built = '';
  private lean = 0;
  private dir = new THREE.Vector3();
  private o = new THREE.Vector3();
  private before = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private world: PhysicsWorld, private body: CapsuleController) {}

  get active(): boolean { return !!this.def; }
  get info(): DriverInfo | null { return this.def && { yaw: this.yaw, speed: this.speed, radius: this.def.radius, half: this.def.half }; }

  private resize(radius: number, height: number): void {
    const { body } = this, d = radius - body.radius;
    body.radius = radius;
    body.height = height;
    body.position.y += d;
    body.lastSafe.y += d;
  }

  /** naik kendaraan terpilih; mengembalikan pesan bila tidak bisa */
  mount(yaw: number): string | null {
    const s = saves.state, def = s.vehicle && s.vehicles.includes(s.vehicle) ? VEHICLE_BY_ID[s.vehicle] : null, { body } = this;
    if (!def) return 'Beli motor atau mobil dulu di Lemari. <span class="opacity-70">Buy a vehicle in the wardrobe.</span>';
    if (isUnder(body.position.y)) return 'No vehicles in the tunnel! <span class="opacity-70">Kendaraan tidak boleh masuk trowongan.</span>';
    if (officeAt(body.position.x, body.feetY, body.position.z)) return 'Go outside first! <span class="opacity-70">Keluar gedung dulu, baru naik kendaraan.</span>';
    if (!body.onGround) return 'Stand on the ground first. <span class="opacity-70">Berdirilah di tanah dulu.</span>';
    this.o.set(body.position.x, body.feetY + 0.7, body.position.z);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (this.world.castDistance(this.o, this.dir.set(Math.sin(a), 0, Math.cos(a)), 3) < def.radius + 0.15) return 'Too narrow here! <span class="opacity-70">Tempatnya terlalu sempit. Cari tempat yang lebih lapang.</span>';
    }
    if (this.built !== def.id) {
      if (this.group) disposeVehicle(this.group);
      this.group = makePlayerVehicle(def);
      this.built = def.id;
      this.scene.add(this.group);
    }
    this.def = def;
    this.yaw = yaw;
    this.speed = this.pitch = this.lean = 0;
    this.resize(def.radius, def.kind === 'moto' ? 1.0 : 0.6);
    this.place();
    return null;
  }

  /** turun; `store` = kendaraan langsung disimpan (tidak ditinggal terparkir) */
  dismount(store = false): void {
    const { def, body } = this;
    if (!def) return;
    this.def = null;
    this.speed = 0;
    this.lean = 0;
    this.resize(FOOT.radius, FOOT.height);
    body.velocity.set(0, 0, 0);
    if (store) { if (this.group) this.group.visible = false; return; }
    this.pose(def);
    // turun di samping kendaraan, di sisi yang kosong dan sama tinggi
    this.o.set(body.position.x, body.feetY + 0.7, body.position.z);
    const need = def.radius + 0.55;
    for (const side of [1, -1]) {
      this.dir.set(Math.cos(this.yaw) * side, 0, -Math.sin(this.yaw) * side);
      const x = body.position.x + this.dir.x * need, z = body.position.z + this.dir.z * need;
      if (this.world.castDistance(this.o, this.dir, 4) < need + 0.4 || Math.abs(this.world.groundAt(x, z, body.feetY + 1.2) - body.feetY) > 0.5) continue;
      body.position.x = x; body.position.z = z; body.position.y += 0.1;
      break;
    }
    body.lastSafe.copy(body.position);
  }

  /** kendaraan terparkir disembunyikan bila pemain sudah jauh atau di bawah tanah */
  parked(): void {
    if (this.def || !this.group) return;
    this.group.visible = this.group.visible && this.group.position.distanceTo(this.body.position) < 60;
  }

  update(dt: number, throttle: number, steer: number, boost: boolean): void {
    const def = this.def!, { body } = this;
    const max = boost ? def.boost : def.speed, moto = def.kind === 'moto';
    // gas, rem, mundur
    const target = throttle > 0 ? throttle * max : throttle * 4;
    const braking = throttle !== 0 && Math.sign(throttle) !== Math.sign(this.speed) && Math.abs(this.speed) > 0.3;
    const rate = braking ? 22 : throttle === 0 ? 6 : Math.abs(this.speed) > Math.abs(target) ? 8 : moto ? 9 : 7;
    this.speed += THREE.MathUtils.clamp(target - this.speed, -rate * dt, rate * dt);
    // belok: makin cepat makin lebar
    const turn = THREE.MathUtils.clamp(this.speed / (moto ? 3 : 4.6), -1, 1) * (moto ? 2.1 : 1.65) / (1 + Math.abs(this.speed) * 0.045);
    this.yaw -= steer * turn * dt;
    this.lean = THREE.MathUtils.damp(this.lean, moto ? steer * Math.min(1, Math.abs(this.speed) / 9) * 0.38 : -steer * Math.min(1, Math.abs(this.speed) / 14) * 0.04, 8, dt);

    // moncong / buntut tidak boleh menembus dinding
    const sgn = this.speed < 0 ? -1 : 1, cp = Math.cos(this.pitch), sx = Math.sin(this.yaw), sz = Math.cos(this.yaw);
    this.dir.set(sx * cp * sgn, Math.sin(this.pitch) * sgn, sz * cp * sgn);
    for (const k of moto ? [0] : [-0.7, 0, 0.7]) {
      this.o.set(body.position.x + sz * k * def.radius, body.feetY + 0.7, body.position.z - sx * k * def.radius);
      const d = this.world.castDistance(this.o, this.dir, def.half + 1.5) - def.half - 0.1;
      if (d < Math.abs(this.speed) * dt * 1.5) { if (Math.abs(this.speed) > 5) audio.sfx('scrape', 0.6); this.speed = 0; }
    }

    this.before.copy(body.position);
    const grounded = body.onGround;
    body.update(dt, this.dir.set(sx * this.speed, 0, sz * this.speed));
    if (officeAt(body.position.x, body.feetY, body.position.z) && !officeAt(this.before.x, body.feetY, this.before.z)) { body.position.copy(this.before); this.speed = 0; }
    // tertahan benda rendah: kecepatan ikut turun
    const moved = Math.hypot(body.position.x - this.before.x, body.position.z - this.before.z) / Math.max(dt, 1e-3);
    if (moved < Math.abs(this.speed) * 0.5) this.speed = Math.sign(this.speed) * moved;
    // menempel di turunan agar tidak melompat-lompat
    if (grounded && body.velocity.y <= 0) {
      const gap = body.feetY - this.world.groundAt(body.position.x, body.position.z, body.feetY + 0.8);
      if (gap > 0.01 && gap < 0.45) { body.position.y -= gap; body.velocity.y = 0; body.onGround = true; body.lastSafe.copy(body.position); }
    }
    // kemiringan jalan
    const g = (d: number) => this.world.groundAt(body.position.x + sx * d, body.position.z + sz * d, body.feetY + 1.3) - body.feetY;
    const a = g(def.half * 0.65), c = g(-def.half * 0.65);
    const slope = Math.abs(a) < 1.2 && Math.abs(c) < 1.2 ? Math.atan2(a - c, def.half * 1.3) : 0;
    this.pitch = THREE.MathUtils.damp(this.pitch, slope, 12, dt);
    this.place();
  }

  /** ditabrak / terdorong kendaraan lain */
  bump(): void { this.speed *= 0.5; }

  private pose(def: VehicleDef): void {
    const g = this.group!;
    g.visible = true;
    g.position.set(this.body.position.x, this.body.feetY, this.body.position.z);
    g.rotation.set(-this.pitch, this.yaw, def.kind === 'moto' && !this.def ? 0.12 : this.lean);
  }
  private place(): void { this.pose(this.def!); }

  /** dudukkan Wira di jok */
  seat(root: THREE.Object3D): void {
    const s = this.def!.seat, g = this.group!;
    g.updateMatrix();
    root.rotation.order = 'YXZ';
    root.rotation.copy(g.rotation);
    root.position.set(s.x, s.y, s.z).applyMatrix4(g.matrix);
  }
}
