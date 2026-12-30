import { layerAt } from '../world/zones';
import * as THREE from 'three';
import { isDance } from '../engine/dance';
import { buildCharacter, disposeCharacter, Animator, type BuiltCharacter } from '../engine/character';
import { upgradeCharacter } from '../engine/models';
import { BodyMotion } from '../engine/motion';
import { curve } from '../engine/materials';
import type { MoveRow, Outfit, PublicPlayer } from '../net/protocol';
import { DEFAULT_EQUIP, ITEM_BY_ID, type ItemSlot } from './data/items';
import { hold } from '../engine/grip';
import { animateVehicle, chassis, disposeVehicle, gripFor, makePlayerVehicle } from '../world/vehicles';
import { VEHICLE_BY_ID, type VehicleDef } from './data/vehicles';
import { makeSkis } from '../world/snow';
import { WIRA_LOOK, dressWira, setPart } from './outfit';

/** posisi ditampilkan sedikit di belakang waktu nyata agar gerakan antar paket mulus */
const DELAY = 260;
const BUBBLE_MS = 6000;

interface Snap { at: number; x: number; y: number; z: number; r: number; a: string }

export function label(text: string, bubble: boolean): THREE.Sprite {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = bubble ? '40px "Patrick Hand", sans-serif' : '700 40px Kalam, sans-serif';
  g.font = font;
  // balon chat dipecah menjadi maksimal 3 baris
  const lines: string[] = [''];
  if (!bubble) lines[0] = text;
  else for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && g.measureText(`${last} ${word}`).width > 480) { if (lines.length === 3) { lines[2] += '…'; break; } lines.push(word); }
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  const w = Math.min(560, Math.max(...lines.map((l) => g.measureText(l).width)) + 44), h = lines.length * 46 + 24;
  c.width = Math.ceil(w); c.height = h;
  g.font = font;
  g.fillStyle = bubble ? '#fffdf6' : '#1d1a2b';
  g.strokeStyle = '#1d1a2b';
  g.lineWidth = 5;
  g.beginPath(); g.roundRect(3, 3, c.width - 6, h - 6, 16); g.fill(); g.stroke();
  g.fillStyle = bubble ? '#1d1a2b' : '#fffdf6';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, c.width / 2, 12 + 23 + i * 46 + 2, c.width - 20));
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  s.scale.set(c.width / 170, h / 170, 1);
  s.center.set(0.5, 0);
  s.renderOrder = bubble ? 22 : 21;
  return s;
}

function dispose(s: THREE.Sprite | null): void { s?.material.map?.dispose(); s?.material.dispose(); s?.removeFromParent(); }

export interface Mount { def: VehicleDef; group: THREE.Group }
/** pose penumpang: di motor memegang pengemudi, di mobil duduk biasa */
export const riderPose = (def: VehicleDef) => (def.kind === 'moto' ? 'Drive' : 'Sit');
const seatM = new THREE.Matrix4();
/** pasang tangan ke setang / setir (`seat` < 0) atau ke pinggang pengemudi; panggil setelah animasi */
export function holdOn(ch: BuiltCharacter, { def, group }: Mount, seat = -1): void {
  const g = gripFor(def, seat, group);
  if (!g) return;
  hold(ch, chassis(group, seatM), g);
}
/** dudukkan karakter di jok penumpang nomor `seat` */
export function sitOn({ def, group }: Mount, seat: number, root: THREE.Object3D): void {
  const s = def.back[seat] ?? def.back[0];
  root.rotation.order = 'YXZ';
  root.rotation.copy(group.rotation);
  root.position.set(s.x, s.y, s.z).applyMatrix4(chassis(group, seatM));
}

export class RemotePlayer {
  readonly pos = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  yaw = 0;
  mission: string | null;
  private ch: BuiltCharacter;
  private anim: Animator;
  private motion: BodyMotion;
  private snaps: Snap[];
  private tag: THREE.Sprite;
  private bubble: THREE.Sprite | null = null;
  private bubbleUntil = 0;
  /** kendaraan pemain ini: hanya gambar, tidak bisa dinaiki orang lain */
  private ride: { def: VehicleDef; group: THREE.Group } | null = null;

  /** papan ski, dibuat saat pertama kali ia meluncur */
  private skis: THREE.Group | null = null;

  /** menumpang di kendaraan pemain ini */
  on: string | null;
  seat: number;
  speed = 0;
  /** laju kendaraan yang dihaluskan, untuk putaran roda */
  private pace = 0;

  constructor(private scene: THREE.Scene, private labels: THREE.Scene, public info: PublicPlayer) {
    this.mission = info.mission;
    this.on = info.on ?? null;
    this.seat = info.seat ?? 0;
    this.ch = buildCharacter(WIRA_LOOK, true);
    setPart(this.ch, 'parcel_back', false);
    setPart(this.ch, 'parcel_front', false);
    this.dress(info.outfit);
    this.anim = new Animator(this.ch.root);
    this.anim.play('Idle', 0);
    this.motion = new BodyMotion(this.ch);
    void upgradeCharacter(this.ch, 'wira', true);
    this.snaps = [{ at: 0, x: info.x, y: info.y, z: info.z, r: info.r, a: 'Idle' }];
    this.pos.set(info.x, info.y, info.z);
    this.tag = label(info.name, false);
    scene.add(this.ch.root);
    labels.add(this.tag);
  }

  dress(o: Outfit): void {
    const eq = { ...DEFAULT_EQUIP };
    for (const slot of Object.keys(eq) as ItemSlot[]) if (ITEM_BY_ID[o[slot]]?.slot === slot) eq[slot] = o[slot];
    dressWira(this.ch, eq);
    const def = (o.ride && VEHICLE_BY_ID[o.ride]) || null;
    if (def?.id === this.ride?.def.id) return;
    if (this.ride) disposeVehicle(this.ride.group);
    this.ride = def && { def, group: makePlayerVehicle(def) };
    if (this.ride) this.scene.add(this.ride.group);
  }

  get mount(): Mount | null { return this.ride; }

  move([, x, y, z, r, a]: MoveRow): void {
    const now = performance.now();
    const last = this.snaps[this.snaps.length - 1];
    // setelah lama diam, mulai lagi dari posisi terakhir (bukan meluncur dari waktu lampau)
    if (now - last.at > 400) this.snaps.push({ ...last, at: now - 200 });
    this.snaps.push({ at: now, x, y, z, r, a });
    if (this.snaps.length > 12) this.snaps.shift();
  }

  say(text: string): void {
    dispose(this.bubble);
    this.bubble = label(text, true);
    this.bubbleUntil = performance.now() + BUBBLE_MS;
    this.labels.add(this.bubble);
  }

  /** `carrier` = kendaraan yang ditumpangi pemain ini */
  update(dt: number, viewer: THREE.Vector3, carrier: Mount | null = null): void {
    const t = performance.now() - DELAY;
    while (this.snaps.length > 2 && this.snaps[1].at <= t) this.snaps.shift();
    const [p, q = p] = this.snaps;
    const far = Math.hypot(q.x - p.x, q.z - p.z) > 12; // pindah jauh (mis. kembali ke darat): langsung lompat
    const k = q.at > p.at && !far ? THREE.MathUtils.clamp((t - p.at) / (q.at - p.at), 0, 1) : 1;
    this.pos.set(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, p.z + (q.z - p.z) * k);
    const turn = Math.atan2(Math.sin(q.r - p.r), Math.cos(q.r - p.r));
    const d = this.pos.distanceTo(viewer);
    this.ch.root.position.copy(this.pos);
    this.ch.root.rotation.set(0, this.yaw = p.r + turn * k, 0);
    this.speed = q.at > p.at && !far && k < 1 ? (Math.hypot(q.x - p.x, q.z - p.z) / (q.at - p.at)) * 1000 : 0;
    if (this.ride) {
      const { def, group } = this.ride, s = def.seat, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      group.position.copy(this.pos);
      // miring mengikuti tanjakan, dihitung dari dua posisi terakhir
      const run = Math.hypot(q.x - p.x, q.z - p.z), slope = run > 0.3 && !far ? Math.atan2(q.y - p.y, run) * (Math.sin(this.yaw) * (q.x - p.x) + Math.cos(this.yaw) * (q.z - p.z) < 0 ? -1 : 1) : 0;
      group.rotation.set(THREE.MathUtils.lerp(group.rotation.x, -THREE.MathUtils.clamp(slope, -0.5, 0.5), Math.min(1, dt * 8)), this.yaw, 0);
      this.ch.root.position.add(this.tmp.set(s.x * cos + s.z * sin, s.y, s.z * cos - s.x * sin));
      if (d < 60) {
        // laju & sudut roda depan ditaksir dari dua posisi terakhir
        const v = this.speed * (Math.sin(this.yaw) * (q.x - p.x) + Math.cos(this.yaw) * (q.z - p.z) < 0 ? -1 : 1), rate = this.speed > 0.4 ? (turn / (q.at - p.at)) * 1000 : 0;
        this.pace = THREE.MathUtils.damp(this.pace, v, 9, dt);
        const steer = Math.abs(this.pace) > 0.4 ? Math.atan((rate / this.pace) * def.half * 1.3) : 0;
        animateVehicle(group, dt, { speed: this.pace, steer, brake: Math.abs(v) < Math.abs(this.pace) - 0.6 || Math.abs(this.pace) < 0.1, turn: Math.abs(steer) > 0.12 ? Math.sign(steer) : 0 });
      }
    }
    if (carrier) {
      sitOn(carrier, this.seat, this.ch.root);
      this.pos.copy(this.ch.root.position);
      this.yaw = this.ch.root.rotation.y;
    }
    if (d < 45) { this.anim.play(carrier ? riderPose(carrier.def) : k >= 1 ? q.a : p.a === 'Idle' ? q.a : p.a); this.anim.update(dt); this.motion.update(dt, this.anim.current !== 'Jump'); }
    const ski = this.anim.current === 'Ski';
    if (ski && !this.skis) this.ch.root.add(this.skis = makeSkis());
    if (this.skis) this.skis.visible = ski;
    if (d < 30) {
      if (carrier) holdOn(this.ch, carrier, this.seat);
      else if (this.ride && this.anim.current === 'Drive') holdOn(this.ch, this.ride);
    }
    if (isDance(this.anim.current)) this.ch.face.smile(0.3);
    this.ch.face.near(d < 12);
    this.ch.face.update(dt, !!this.bubble && performance.now() < this.bubbleUntil - BUBBLE_MS + 2500);

    const c = curve.uCurveCenter.value;
    const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
    const top = this.pos.y + 2.05 - (dx * dx + dz * dz) * curve.uCurvature.value;
    const same = layerAt(this.pos.y) === layerAt(c.y); // tidak tembus lantai antara kota dan Sea World
    this.tag.visible = same && d < 45;
    this.tag.position.set(this.pos.x, top, this.pos.z);
    if (this.bubble) {
      if (performance.now() > this.bubbleUntil) { dispose(this.bubble); this.bubble = null; }
      else { this.bubble.visible = same && d < 45; this.bubble.position.set(this.pos.x, top + 0.48, this.pos.z); }
    }
  }

  remove(): void {
    if (this.ride) disposeVehicle(this.ride.group);
    this.scene.remove(this.ch.root);
    disposeCharacter(this.ch);
    dispose(this.tag);
    dispose(this.bubble);
  }
}

/** Semua pemain lain di kota. */
export class Remotes {
  readonly players = new Map<string, RemotePlayer>();
  /** nama & balon chat; digambar setelah mode kartun agar teks tidak tertimpa garis tinta */
  readonly labels = new THREE.Scene();
  constructor(private scene: THREE.Scene) {}

  add(p: PublicPlayer): void { this.remove(p.id); this.players.set(p.id, new RemotePlayer(this.scene, this.labels, p)); }
  remove(id: string): RemotePlayer | undefined {
    const r = this.players.get(id);
    r?.remove();
    this.players.delete(id);
    return r;
  }
  clear(): void { for (const id of [...this.players.keys()]) this.remove(id); }
  /** kendaraan yang sedang dikemudikan pemain sendiri, untuk mendudukkan penumpangnya */
  own: () => { id: string; mount: Mount | null } = () => ({ id: '', mount: null });
  update(dt: number, viewer: THREE.Vector3): void {
    const own = this.own();
    const carrier = (p: RemotePlayer) => (!p.on ? null : p.on === own.id ? own.mount : this.players.get(p.on)?.mount ?? null);
    // pengemudi dulu, supaya penumpang duduk tepat di kendaraan pada gambar yang sama
    for (const p of this.players.values()) if (!p.on) p.update(dt, viewer);
    for (const p of this.players.values()) if (p.on) p.update(dt, viewer, carrier(p));
  }
  riders(id: string): RemotePlayer[] { return [...this.players.values()].filter((p) => p.on === id); }
}
