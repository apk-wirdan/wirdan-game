import * as THREE from 'three';
import { audio } from '../engine/audio';
import { curve } from '../engine/materials';
import type { CapsuleController } from '../engine/physics';
import type { City } from '../world/city';
import { SEA_GATES, SEA_ROOMS, SHAFT, TANKS, inSeaWorld, inShaft, seaRoomAt, type SeaRoom, type Tank } from '../world/seaMap';
import type { Hud } from '../ui/hud';

export interface SeaWorldDeps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  city: City;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  /** benda yang hanya terlihat di permukaan: langit, awan, lalu lintas */
  surface: THREE.Object3D[];
  body: CapsuleController;
  hud: Hud;
  root: HTMLElement;
  /** naik lewat tangga keluar timur setelah menjelajah Sea World */
  onCrossed: () => void;
}

const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const FOG: Partial<Record<SeaRoom['id'], string>> = { deep: '#07102b', jelly: '#1a1446', octopus: '#3a2238', rivers: '#2c4a38' };

/**
 * Suasana Sea World. Tidak ada layar gelap atau pindah tempat: pemain menuruni tangga sungguhan,
 * dan cahaya kota berubah perlahan menjadi cahaya laut mengikuti kedalamannya.
 */
export class SeaWorld {
  /** pemain cukup dalam sehingga kota tidak perlu digambar */
  deep = false;
  /** 0 = di kota … 1 = di dasar tangga */
  k = 0;
  near: Tank | null = null;
  private base = { fog: new THREE.Color(), near: 90, far: 340, sky: new THREE.Color(), ground: new THREE.Color(), hemi: 1.75, sun: 1.9, sunColor: new THREE.Color() };
  private touched = false;
  private room: SeaRoom | null = null;
  private mood = 1;
  private fogTo = new THREE.Color('#0d5f80');
  private hallFog = new THREE.Color('#0d5f80');
  private visited = false;
  private bubbleT = 3;
  private flashEl: HTMLElement;

  constructor(private d: SeaWorldDeps) {
    d.scene.add(d.city.seaworld.stairs, d.city.seaworld.halls);
    d.city.seaworld.halls.visible = false;
    d.root.insertAdjacentHTML('beforeend', '<div id="sea-flash"></div>');
    this.flashEl = d.root.querySelector('#sea-flash')!;
    this.rebase();
  }

  /** di dalam Sea World atau tangganya, bukan tercebur ke laut */
  get inside(): boolean { const p = this.d.body.position; return inSeaWorld(p.x, p.y, p.z); }

  /** catat suasana kota yang sedang dipakai; dipanggil setelah pengaturan grafis berubah */
  rebase(): void {
    const { hemi, sun, scene } = this.d, f = scene.fog as THREE.Fog, b = this.base;
    b.fog.copy(f.color); b.near = f.near; b.far = f.far;
    b.sky.copy(hemi.color); b.ground.copy(hemi.groundColor); b.hemi = hemi.intensity;
    b.sun = sun.intensity; b.sunColor.copy(sun.color);
    this.touched = false;
  }

  /** `under` = pemain sedang di trowongan, yang mengatur suasananya sendiri */
  update(dt: number, t: number, under: boolean, bend: number, quiet: boolean): void {
    const { d } = this, { body, city } = d, p = body.position, S = city.seaworld, feet = body.feetY;
    const sea = !under && this.inside, depth = sea ? -feet : 0;
    S.stairs.visible = !under && (sea || Math.abs(p.x) > 30 && p.z > -20);
    S.halls.visible = sea && depth > 3.6;
    const deep = sea && depth > 9;
    if (under) { this.deep = false; this.near = null; return; }
    if (deep !== this.deep) {
      this.deep = deep;
      city.group.visible = !deep;
      for (const o of d.surface) o.visible = !deep;
      S.shadows(deep);
    }
    this.k = smooth((depth - 1) / 7.5);
    if (!this.k) {
      if (this.touched) this.apply(0, 1);
      this.near = null;
      this.room = null;
      if (this.visited && feet > -0.6 && p.x > 80 && !quiet) { this.visited = false; d.onCrossed(); }
      else if (feet > -0.6 && p.x < -80) this.visited = false;
      return;
    }
    this.touched = true;
    if (depth > 12) this.visited = true;
    const R = depth > 11 ? seaRoomAt(p.x, p.z) : null;
    if (R && R !== this.room) d.hud.toast(`🫧 <b>${R.name}</b> · ${R.nameId}`, 2600);
    if (R || depth < 11) this.room = R;
    this.mood += ((R?.light ?? 1) - this.mood) * Math.min(1, dt * 2.2);
    this.fogTo.set((R && FOG[R.id]) || '#0d5f80');
    this.hallFog.lerp(this.fogTo, Math.min(1, dt * 2));
    // matahari padam saat kota menaungi tangga, lalu lampu aula menyala dari atas
    this.apply(this.k, deep ? smooth((depth - 9) / 3) * 0.55 * this.mood : 1 - smooth((depth - 1) / 7));
    curve.uCurvature.value = bend * (1 - this.k);
    if (S.halls.visible) S.update(t, dt, p.x, p.z, R?.id ?? null);

    // ---------- akuarium terdekat ----------
    this.near = null;
    if (R) {
      let best = 1.75;
      for (const q of TANKS) if (q.room === R.id) {
        const m = q.kind === 'window' ? Math.hypot(p.x - q.vx, p.z - q.vz) - 2.6 : Math.hypot(Math.max(0, Math.abs(p.x - q.x) - q.w / 2), Math.max(0, Math.abs(p.z - q.z) - q.d / 2));
        if (m < best) { best = m; this.near = q; }
      }
    }
    this.bubbleT -= dt;
    if (this.bubbleT < 0 && deep && !quiet) { this.bubbleT = 3 + Math.random() * 5; audio.sfx(R && (R.id === 'ocean' || R.id === 'dome') && Math.random() < 0.4 ? 'dolphin' : 'bubble', 0.5); }
  }

  private apply(k: number, sunK: number): void {
    const { hemi, sun, scene } = this.d, f = scene.fog as THREE.Fog, b = this.base;
    f.color.copy(b.fog).lerp(this.hallFog, k);
    f.near = b.near + (26 - b.near) * k;
    f.far = b.far + (112 - b.far) * k;
    if (scene.background instanceof THREE.Color) scene.background.copy(f.color);
    hemi.color.copy(b.sky).lerp(TOP, k);
    hemi.groundColor.copy(b.ground).lerp(LOW, k);
    hemi.intensity = b.hemi + (1.95 * this.mood - b.hemi) * k;
    sun.intensity = b.sun * sunK;
    if (!k) this.touched = false;
  }

  /** kilat kamera */
  flash(): void {
    this.flashEl.classList.remove('on');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('on');
    audio.sfx('camera');
  }
  feed(id: string): void { this.d.city.seaworld.shoals[id]?.feed(); audio.sfx('bubble'); }

  /** posisi simpanan yang tidak masuk akal (di laut atau di dalam akuarium) dipindah ke lobi */
  static rescue(x: number, y: number, z: number): [number, number, number] | null {
    if (y > -1 || y < -20) return null;
    if (inShaft(x, z, 0) && (y < -7.4 ? Math.abs(x) < SHAFT.out : true)) return null;
    if (y < -12.5 && seaRoomAt(x, z)) return null;
    return [SEA_ROOMS.lobby.x - 2, SEA_ROOMS.lobby.z + 1, -13.7];
  }
}
const TOP = new THREE.Color('#c6f2ff'), LOW = new THREE.Color('#6f9fb8');
export const NO_RIDE = (x: number, z: number): boolean => inShaft(x, z, 2.5) || Object.values(SEA_GATES).some((g) => Math.hypot(x - g.x, z - 48) < 4);
