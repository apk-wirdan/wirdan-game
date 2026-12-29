import * as THREE from 'three';
import { buildCharacter, Animator, type BuiltCharacter } from '../engine/character';
import { faceStyleFor } from '../engine/faces';
import { MODEL_URL, upgradeCharacter } from '../engine/models';
import { BodyMotion } from '../engine/motion';
import { RigLayer } from '../engine/rig';
import { curve } from '../engine/materials';
import type { PhysicsWorld } from '../engine/physics';
import type { City } from '../world/city';
import { TUNNEL_Y } from '../world/tunnelMap';
import { NPCS, type NpcDef } from './data/npcs';
import { dailyLook } from './wardrobe';

function markerTexture(text: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.strokeStyle = '#1d1a2b';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(64, 58, 44, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(52, 98); g.lineTo(64, 122); g.lineTo(76, 98);
  g.fill(); g.stroke();
  g.fillStyle = '#1d1a2b';
  g.font = '700 70px Kalam, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class NpcActor {
  ch: BuiltCharacter;
  anim: Animator;
  pos = new THREE.Vector3();
  baseRy: number;
  motion: BodyMotion;
  private rig: RigLayer;
  private eye = new THREE.Vector3();
  /** diisi main.ts: apakah kalimat yang tampil sedang diucapkan warga ini */
  static speaking: () => boolean = () => false;
  marker: THREE.Sprite;
  markerKind: '' | 'main' | 'side' = '';
  private talking = false;
  private yaw: number;
  private near = false;

  constructor(public def: NpcDef, world: PhysicsWorld, city: City, mats: { main: THREE.SpriteMaterial; side: THREE.SpriteMaterial }) {
    // baju berganti tiap hari, tetapi warna mata orangnya tetap
    this.ch = buildCharacter({ ...dailyLook(def.id, def.look), face: { ...def.look.face, iris: faceStyleFor(def.look).iris } });
    this.motion = new BodyMotion(this.ch);
    this.motion.amount = 0.7;
    let { x, z } = def;
    let ry = def.ry;
    if (def.bench && city.benches[def.bench]) {
      const b = city.benches[def.bench];
      x = b.x; z = b.z; ry = b.ry;
    }
    const y = def.y ?? (def.under ? TUNNEL_Y : def.pose === 'sit' && def.bench ? 0 : world.groundAt(x, z));
    this.pos.set(x, def.bench ? city.heightAt(x, z) : y, z);
    this.ch.root.position.copy(this.pos);
    this.baseRy = this.yaw = ry;
    this.ch.root.rotation.y = ry;
    this.anim = new Animator(this.ch.root);
    this.rig = new RigLayer(this.ch, this.anim);
    this.anim.play(this.idleClip, 0);
    this.anim.mixer.setTime(Math.random() * 3);
    this.marker = new THREE.Sprite(mats.main);
    this.marker.scale.set(0.6, 0.6, 0.6);
    this.marker.layers.set(1); // digambar setelah depth of field supaya tetap tajam
    this.marker.visible = false;
    this.marker.userData.mats = mats;
  }

  get idleClip(): string {
    return this.def.pose === 'sit' ? 'Sit' : this.def.pose === 'taichi' ? 'TaiChi' : 'Idle';
  }

  setMarker(kind: '' | 'main' | 'side'): void {
    this.markerKind = kind;
    this.marker.visible = !!kind;
    if (kind) this.marker.material = this.marker.userData.mats[kind];
  }

  setTalking(on: boolean): void {
    if (this.talking && !on) this.ch.face.smile(1.4);
    this.talking = on;
    if (this.def.pose === 'sit') return;
    this.anim.play(on ? 'Talk' : this.idleClip, 0.3);
  }

  update(dt: number, t: number, player: THREE.Vector3): void {
    const d = this.pos.distanceTo(player);
    if (d < 30) {
      this.anim.update(dt);
      this.motion.update(dt, true);
      // mata & kepala mengikuti pemain yang lewat
      this.rig.update(dt, t, d < 7 && this.def.pose !== 'taichi' ? this.eye.set(player.x, player.y + 1.2, player.z) : null, this.def.pose !== 'taichi', false);
    }
    // wajah tajam + kedipan hanya untuk yang dekat; jarak lepas lebih jauh supaya tidak bolak-balik
    this.near = d < (this.near ? 14 : 11);
    this.ch.face.near(this.near);
    if (this.near) this.ch.face.update(dt, this.talking && NpcActor.speaking());
    // menoleh ke pemain bila dekat
    let target = this.baseRy;
    if ((d < 3.2 || this.talking) && this.def.pose !== 'sit' && this.def.pose !== 'taichi') target = Math.atan2(player.x - this.pos.x, player.z - this.pos.z);
    let diff = target - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 5);
    this.ch.root.rotation.y = this.yaw;
    if (this.marker.visible) {
      const dx = this.pos.x - curve.uCurveCenter.value.x, dz = this.pos.z - curve.uCurveCenter.value.z;
      const drop = (dx * dx + dz * dz) * curve.uCurvature.value;
      const h = this.def.pose === 'sit' ? 1.75 : 2.25;
      this.marker.position.set(this.pos.x, this.pos.y + h - drop + Math.sin(t * 3) * 0.08, this.pos.z);
    }
  }
}

/** ganti NPC penting ke model .glb (dipanggil setelah game tampil) */
export async function upgradeNpcs(npcs: Record<string, NpcActor>): Promise<void> {
  for (const [id, a] of Object.entries(npcs)) if (MODEL_URL[id]) await upgradeCharacter(a.ch, id);
}

export function spawnNpcs(scene: THREE.Scene, world: PhysicsWorld, city: City): Record<string, NpcActor> {
  const mats = {
    main: new THREE.SpriteMaterial({ map: markerTexture('!', '#ffd166'), depthTest: false }),
    side: new THREE.SpriteMaterial({ map: markerTexture('!', '#fffdf6'), depthTest: false }),
  };
  const out: Record<string, NpcActor> = {};
  for (const def of NPCS) {
    const a = new NpcActor(def, world, city, mats);
    scene.add(a.ch.root);
    a.marker.renderOrder = 20;
    scene.add(a.marker);
    out[def.id] = a;
  }
  return out;
}
