import * as THREE from 'three';
import { buildCharacter, Animator, type BuiltCharacter } from '../engine/character';
import { upgradeNow } from '../engine/models';
import { curve, sharedMaterials, showOutlines } from '../engine/materials';
import { DEFAULT_EQUIP, ITEM_BY_ID, type ItemSlot } from '../game/data/items';
import { disposeVehicle, makePlayerVehicle } from '../world/vehicles';
import type { VehicleDef } from '../game/data/vehicles';
import { WIRA_LOOK, dressWira, setPart } from '../game/outfit';

/**
 * Pratinjau pakaian untuk Lemari: merender model 3D Wira (bukan sekadar warna)
 * yang memakai item tertentu, dari sudut kamera yang menonjolkan item itu.
 * Memakai renderer WebGL kecil terpisah yang dibuat sekali saat lemari dibuka.
 */
export type PreviewView = 'full' | ItemSlot;

interface Shot { target: [number, number, number]; yaw: number; dist: number; pitch: number; fov: number }

const SHOTS: Record<PreviewView, Shot> = {
  full: { target: [0, 0.98, 0], yaw: 0.45, dist: 4.6, pitch: 0.12, fov: 30 },
  jacket: { target: [0, 1.12, 0], yaw: 0.5, dist: 2.75, pitch: 0.1, fov: 30 },
  hat: { target: [0, 1.6, 0], yaw: 0.55, dist: 1.35, pitch: 0.22, fov: 30 },
  // tas dilihat dari belakang-samping kiri (sisi tempat tas selempang)
  bag: { target: [0, 1.0, -0.05], yaw: -2.35, dist: 2.1, pitch: 0.18, fov: 30 },
  shoes: { target: [0, 0.14, 0.02], yaw: 0.6, dist: 1.35, pitch: 0.35, fov: 30 },
};
/** item yang lebih besar dari bingkai bawaan */
const WIDE: Record<string, Shot> = {
  cape: { ...SHOTS.bag, dist: 2.9 }, wings: { target: [0, 1.15, -0.05], yaw: 2.7, dist: 2.7, pitch: 0.1, fov: 30 },
  chef: { ...SHOTS.hat, target: [0, 1.7, 0], dist: 1.75 }, crown: { ...SHOTS.hat, target: [0, 1.66, 0], dist: 1.6 }, halo: { ...SHOTS.hat, target: [0, 1.68, 0], dist: 1.6 },
  cat: { ...SHOTS.hat, target: [0, 1.62, 0], dist: 1.6 }, sunhat: { ...SHOTS.hat, dist: 1.6 },
};

export class OutfitPreview {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
  private ch: BuiltCharacter | null = null;
  private glb = false;
  private cache = new Map<string, string>();

  private init(): boolean {
    if (this.renderer) { this.upgrade(); return true; }
    try {
      const canvas = document.createElement('canvas');
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      this.renderer.setPixelRatio(1);
      this.renderer.setClearColor(0x000000, 0);
    } catch {
      return false;
    }
    this.scene.add(new THREE.HemisphereLight('#e4f4ff', '#e8d6b4', 1.6));
    const key = new THREE.DirectionalLight('#fff3df', 2.2);
    key.position.set(2.5, 4, 5);
    this.scene.add(key);
    const back = new THREE.DirectionalLight('#cfe8ff', 1.1);
    back.position.set(-3, 3, -4);
    this.scene.add(back);
    this.ch = buildCharacter(WIRA_LOOK, true);
    setPart(this.ch, 'parcel_back', false);
    setPart(this.ch, 'parcel_front', false);
    const anim = new Animator(this.ch.root);
    anim.play('Idle', 0);
    anim.update(0.45);
    this.scene.add(this.ch.root);
    this.ch.face.near(true);
    this.upgrade();
    return true;
  }

  /** pakai model .glb begitu selesai dimuat; gambar lama dibuat ulang */
  private upgrade(): void {
    if (this.glb || !upgradeNow(this.ch!, 'wira', true)) return;
    this.glb = true;
    this.ch!.face.near(true);
    this.cache.clear();
  }

  /** gambar (data URL) Wira memakai `equipped`, dibingkai sesuai `view` */
  render(equipped: Record<ItemSlot, string>, view: PreviewView, w: number, h: number): string {
    if (this.renderer) this.upgrade();
    const key = `${view}|${w}x${h}|${equipped.jacket}|${equipped.hat}|${equipped.bag}|${equipped.shoes}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    if (!this.init()) return '';
    const r = this.renderer!, ch = this.ch!;
    dressWira(ch, equipped);
    // model diletakkan di pusat lengkung dunia & lengkungan dimatikan sementara
    const c = curve.uCurveCenter.value;
    ch.root.position.set(c.x, c.y, c.z);
    ch.root.updateMatrixWorld(true);
    const s = (view === 'hat' || view === 'bag') && WIDE[ITEM_BY_ID[equipped[view]].variant ?? ''] || SHOTS[view];
    const t = new THREE.Vector3(...s.target).multiplyScalar(ch.root.scale.x).add(ch.root.position);
    this.camera.fov = s.fov;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(
      t.x + Math.sin(s.yaw) * Math.cos(s.pitch) * s.dist,
      t.y + Math.sin(s.pitch) * s.dist,
      t.z + Math.cos(s.yaw) * Math.cos(s.pitch) * s.dist,
    );
    this.camera.lookAt(t);
    const curv = curve.uCurvature.value;
    const outlineVis = sharedMaterials.outline.visible;
    curve.uCurvature.value = 0;
    showOutlines(true); // garis tinta kartun juga di pratinjau
    r.setSize(w, h, false);
    r.render(this.scene, this.camera);
    curve.uCurvature.value = curv;
    showOutlines(outlineVis);
    const url = r.domElement.toDataURL('image/png');
    this.cache.set(key, url);
    return url;
  }

  /** gambar motor / mobil milik pemain */
  vehicle(def: VehicleDef, w = 220, h = 165): string {
    const key = `ride|${def.id}`, hit = this.cache.get(key);
    if (hit) return hit;
    if (!this.init()) return '';
    const g = makePlayerVehicle(def), ch = this.ch!, r = this.renderer!, c = curve.uCurveCenter.value, big = def.kind === 'car';
    ch.root.visible = false;
    g.position.copy(c);
    this.scene.add(g);
    this.camera.fov = 30;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const t = new THREE.Vector3(c.x, c.y + (big ? 0.65 : 0.6), c.z), d = big ? 7.4 : 3.7;
    this.camera.position.set(t.x + d * 0.72, t.y + d * 0.34, t.z + d * 0.62);
    this.camera.lookAt(t);
    const curv = curve.uCurvature.value, line = sharedMaterials.outline.visible;
    curve.uCurvature.value = 0;
    showOutlines(true);
    r.setSize(w, h, false);
    r.render(this.scene, this.camera);
    curve.uCurvature.value = curv;
    showOutlines(line);
    disposeVehicle(g);
    ch.root.visible = true;
    const url = r.domElement.toDataURL('image/png');
    this.cache.set(key, url);
    return url;
  }

  /** item tunggal dikenakan di atas pakaian bawaan, agar tiap kartu konsisten */
  item(id: string, size = 160): string {
    const it = ITEM_BY_ID[id];
    return this.render({ ...DEFAULT_EQUIP, [it.slot]: id }, it.slot, size, size);
  }
}

export const outfitPreview = new OutfitPreview();
