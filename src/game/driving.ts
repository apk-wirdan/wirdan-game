import * as THREE from 'three';
import { audio } from '../engine/audio';
import type { CapsuleController, PhysicsWorld } from '../engine/physics';
import { officeAt } from '../world/officeMap';
import { layerAt } from '../world/zones';
import { animateVehicle, chassis, disposeVehicle, makePlayerVehicle, openDoor } from '../world/vehicles';
import { VEHICLE_BY_ID, type VehicleDef } from './data/vehicles';
import { saves } from './state';

const FOOT = { radius: 0.3, height: 1.1 };
/** keadaan kendaraan pemain yang dibaca lalu lintas */
export interface DriverInfo { yaw: number; speed: number; radius: number; half: number }

/**
 * Mengemudi motor/mobil sendiri. Kendaraan yang baru dibeli/dipilih diparkir di tempat lapang terdekat;
 * saat turun ia tetap terparkir di tempat (hanya terlihat oleh pemiliknya) dan bisa dipanggil lagi kapan saja.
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
  private seatM = new THREE.Matrix4();
  /** lama setang dibelokkan ke satu sisi; sein menyala setelah sebentar */
  private turnT = 0;
  private dir = new THREE.Vector3();
  private o = new THREE.Vector3();
  private before = new THREE.Vector3();

  /** kendaraan sedang terparkir di dunia */
  private stands = false;
  /** menunggu tempat parkir (mis. pemain masih di dalam gedung) */
  private waiting = false;
  private waitT = 0;
  /** dipanggil setelah kendaraan yang ditunggu mendapat tempat parkir */
  onParked: (def: VehicleDef) => void = () => {};

  /** `avoid` = tempat yang tidak boleh dipakai parkir (jalan raya, dekat warga) */
  constructor(private scene: THREE.Scene, private world: PhysicsWorld, private body: CapsuleController, private avoid: (x: number, z: number) => boolean = () => false) {}

  private chosen(): VehicleDef | null { const s = saves.state; return s.vehicle && s.vehicles.includes(s.vehicle) ? VEHICLE_BY_ID[s.vehicle] : null; }
  get mount3d(): { def: VehicleDef; group: THREE.Group } | null { return this.def && this.group ? { def: this.def, group: this.group } : null; }
  /** letak kendaraan yang terparkir */
  get parkedAt(): { def: VehicleDef; pos: THREE.Vector3 } | null { return !this.def && this.stands && this.group ? { def: VEHICLE_BY_ID[this.built], pos: this.group.position } : null; }
  /** cukup dekat untuk langsung naik */
  get within(): VehicleDef | null {
    const p = this.parkedAt, { body } = this;
    return p && Math.hypot(p.pos.x - body.position.x, p.pos.z - body.position.z) < p.def.radius + 1.7 && Math.abs(p.pos.y - body.feetY) < 1.2 ? p.def : null;
  }

  private build(def: VehicleDef): THREE.Group {
    if (this.built !== def.id || !this.group) {
      if (this.group) disposeVehicle(this.group);
      this.group = makePlayerVehicle(def);
      this.built = def.id;
      this.scene.add(this.group);
    }
    return this.group;
  }

  /** tempat lapang dan rata terdekat dari pemain */
  private findSpot(def: VehicleDef, yaw: number): THREE.Vector3 | null {
    const { body, world } = this, feet = body.feetY, eye = new THREE.Vector3(body.position.x, feet + 0.7, body.position.z), p = new THREE.Vector3();
    if (layerAt(body.position.y) !== 'city' || officeAt(body.position.x, feet, body.position.z)) return null;
    /** tinggi tanah, atau NaN bila tidak ada pijakan (laut) */
    const down = new THREE.Vector3(0, -1, 0), ground = (x: number, z: number, from: number) => { const d = world.castDistance(this.o.set(x, from, z), down, 4); return d < 4 ? from - d : NaN; };
    const free = (x: number, z: number, onRoad: boolean, seen: boolean): boolean => {
      if (!onRoad && this.avoid(x, z)) return false;
      const y = ground(x, z, feet + 1.2);
      if (!(Math.abs(y - feet) < 0.6) || y < -0.3 || officeAt(x, y, z)) return false;
      const sx = Math.sin(yaw), cz = Math.cos(yaw);
      for (const [a, b] of [[def.half, 0], [-def.half, 0], [0, def.radius], [0, -def.radius]]) if (!(Math.abs(ground(x + sx * a + cz * b, z + cz * a - sx * b, y + 1) - y) < 0.25)) return false;
      this.o.set(x, y + 0.7, z);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        if (world.castDistance(this.o, this.dir.set(Math.sin(a), 0, Math.cos(a)), 4) < def.half + 0.35) return false;
      }
      if (seen) { const d = this.dir.subVectors(this.o, eye).length(); if (world.castDistance(eye, this.dir.normalize(), d) < d - 0.1) return false; }
      p.set(x, y, z);
      return true;
    };
    for (const [onRoad, seen, far] of [[false, true, 14], [false, true, 26], [true, true, 14], [true, false, 30]] as const)
      for (let r = def.half + 1.6; r < far; r += 1.5) for (let k = 0; k < 16; k++) {
        const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8); // mulai dari depan pemain
        if (free(body.position.x + Math.sin(a) * r, body.position.z + Math.cos(a) * r, onRoad, seen)) return p;
      }
    return null;
  }

  /** parkirkan kendaraan terpilih di dekat pemain; false = belum ada tempat, dicoba lagi otomatis */
  bring(yaw: number): boolean {
    const def = this.chosen();
    this.waiting = false;
    if (this.def) return true;
    if (!def) { this.stands = false; if (this.group) this.group.visible = false; return false; }
    const at = this.findSpot(def, yaw), g = this.build(def);
    this.stands = g.visible = !!at;
    this.waiting = !at;
    if (at) { g.position.copy(at); g.rotation.set(0, yaw, def.kind === 'moto' ? 0.12 : 0); }
    return !!at;
  }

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
    const def = this.chosen(), { body } = this;
    if (!def) return 'Beli motor atau mobil dulu di Lemari. <span class="opacity-70">Buy a vehicle in the wardrobe.</span>';
    if (layerAt(body.position.y) !== 'city') return 'No vehicles down here! <span class="opacity-70">Di bawah tanah dan di Sea World hanya berjalan kaki.</span>';
    if (officeAt(body.position.x, body.feetY, body.position.z)) return 'Go outside first! <span class="opacity-70">Keluar gedung dulu, baru naik kendaraan.</span>';
    if (!body.onGround) return 'Stand on the ground first. <span class="opacity-70">Berdirilah di tanah dulu.</span>';
    const p = this.within ? this.parkedAt : null;
    if (p) {
      // naik di tempat kendaraan terparkir
      yaw = this.group!.rotation.y;
      body.position.set(p.pos.x, p.pos.y + body.radius, p.pos.z);
    } else {
    this.o.set(body.position.x, body.feetY + 0.7, body.position.z);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (this.world.castDistance(this.o, this.dir.set(Math.sin(a), 0, Math.cos(a)), 3) < def.radius + 0.15) {
        return this.bring(yaw) ? 'Too narrow here! <span class="opacity-70">Tempatnya sempit, jadi kendaraanmu diparkir di dekat sini. Ikuti tanda 🚗.</span>'
          : 'Too narrow here! <span class="opacity-70">Tempatnya terlalu sempit. Cari tempat yang lebih lapang.</span>';
      }
    }
    }
    this.build(def);
    this.waiting = false;
    this.stands = true;
    this.def = def;
    this.yaw = yaw;
    this.speed = this.pitch = this.lean = 0;
    this.resize(def.radius, def.kind === 'moto' ? 1.0 : 0.6);
    this.place();
    openDoor(this.group!, -1);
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
    if (store) { this.stands = false; if (this.group) this.group.visible = false; return; }
    this.pose(def);
    if (this.group) openDoor(this.group, -1, 0.8);
    this.stepAside(def);
  }

  /** pindah dari tengah kendaraan ke sampingnya (pemilik maupun penumpang); `first` = sisi yang dicoba dulu */
  stepAside(def: VehicleDef, yaw = this.yaw, first = 1): void {
    const { body } = this;
    // turun di samping kendaraan, di sisi yang kosong dan sama tinggi
    this.o.set(body.position.x, body.feetY + 0.7, body.position.z);
    const need = def.radius + 0.55;
    for (const side of [first, -first]) {
      this.dir.set(Math.cos(yaw) * side, 0, -Math.sin(yaw) * side);
      const x = body.position.x + this.dir.x * need, z = body.position.z + this.dir.z * need;
      if (this.world.castDistance(this.o, this.dir, 4) < need + 0.4 || Math.abs(this.world.groundAt(x, z, body.feetY + 1.2) - body.feetY) > 0.5) continue;
      body.position.x = x; body.position.z = z; body.position.y += 0.1;
      break;
    }
    body.lastSafe.copy(body.position);
  }

  /** tiap frame saat tidak mengemudi: sembunyikan dari trowongan, dan carikan tempat bila masih menunggu */
  parked(dt: number, yaw: number): void {
    if (this.def || !this.group) return;
    if (this.group.visible) animateVehicle(this.group, dt, { speed: 0, steer: this.built.startsWith('moto') ? 0.35 : 0, on: false });
    this.group.visible = this.stands && layerAt(this.body.position.y) === 'city';
    if (!this.waiting || (this.waitT += dt) < 1) return;
    this.waitT = 0;
    if (this.body.onGround && this.bring(yaw)) this.onParked(VEHICLE_BY_ID[this.built]);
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
    const side = -Math.sign(steer);
    this.turnT = Math.abs(steer) > 0.35 && Math.abs(this.speed) > 0.5 ? (this.turnT * side > 0 ? this.turnT : 0) + side * dt : 0;
    animateVehicle(this.group!, dt, { speed: this.speed, steer: (-steer * 0.5) / (1 + Math.abs(this.speed) * 0.07), brake: braking || (throttle === 0 && Math.abs(this.speed) < 0.3), turn: Math.abs(this.turnT) > 0.25 ? Math.sign(this.turnT) : 0 });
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
    chassis(g, this.seatM);
    root.rotation.order = 'YXZ';
    root.rotation.copy(g.rotation);
    root.position.set(s.x, s.y, s.z).applyMatrix4(this.seatM);
  }
}
