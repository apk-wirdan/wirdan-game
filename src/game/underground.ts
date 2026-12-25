import * as THREE from 'three';
import { audio } from '../engine/audio';
import { curve } from '../engine/materials';
import type { ComicPipeline } from '../engine/comic';
import type { BuiltCharacter } from '../engine/character';
import type { CapsuleController } from '../engine/physics';
import type { City } from '../world/city';
import { isUnder } from '../world/zones';
import { GATES, STANDS, TUNNEL_Y, canSee, cellOf, roomAt, type Gate } from '../world/tunnelMap';
import type { Hud } from '../ui/hud';
import type { Remotes } from './remotes';
import { GHOST_NAME, Ghosts, type Ghost, type GhostEvent } from './ghosts';
import { saves } from './state';

/** lama sebatang lilin penuh (detik) */
const CANDLE_SECONDS = 165;
/** tinggi mata cahaya di atas genggaman */
const FLAME_UP = 0.24;

export interface UndergroundDeps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  comic: ComicPipeline;
  city: City;
  hemi: THREE.HemisphereLight;
  /** benda yang hanya ada di permukaan: matahari, langit, awan, lalu lintas */
  surface: THREE.Object3D[];
  body: CapsuleController;
  wira: BuiltCharacter;
  hud: Hud;
  remotes: Remotes;
  root: HTMLElement;
  /** pasang kembali suasana kota (kabut, langit, lampu) */
  restore: () => void;
  /** hadapkan pemain & kamera */
  turn: (yaw: number) => void;
  /** keluar lewat gerbang lain dari yang dimasuki */
  onCrossed: () => void;
}

/**
 * Pengalaman di trowongan: pintu masuk/keluar, cahaya lilin, hantu, dan adegan kejutan.
 * Kota dan trowongan tidak pernah digambar bersamaan.
 */
export class Underground {
  under = false;
  /** 0…1 sisa lilin */
  wax = 1;
  private ghosts: Ghosts;
  private light = new THREE.PointLight('#ffb35c', 0, 14, 1.5);
  /** cahaya tempat lilin terdekat */
  private lamp = new THREE.PointLight('#ff9d45', 0, 12, 1.6);
  /** cahaya dari bawah dagu saat hantu menerkam kamera */
  private spook = new THREE.PointLight('#ffd9a8', 0, 6, 1.2);
  private candle = new THREE.Group();
  private flame: THREE.Mesh;
  private others: THREE.Mesh[] = [];
  private fade: HTMLElement;
  private vignette: HTMLElement;
  private meter: HTMLElement;
  private move: { t: number; go: () => void; done: boolean } | null = null;
  private scare: { t: number; ghost: Ghost; caught: boolean } | null = null;
  /** detik sampai lilin yang tertiup menyala lagi */
  private blown = 0;
  /** pintu baru aktif lagi setelah pemain menjauh darinya */
  private armed = false;
  private check = { x: GATES.west.room.x, z: GATES.west.room.z };
  private standAt = -1;
  private heartT = 0;
  private roomId = '';
  private cell = -1;
  private lampOn = 0;
  private shake = 0;
  private met = new Set<string>();
  private look = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  constructor(private d: UndergroundDeps) {
    this.ghosts = new Ghosts(d.city.tunnel.group);
    d.scene.add(d.city.tunnel.group);
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.17, 8), new THREE.MeshToonMaterial({ color: '#efe3c4', emissive: '#6b5228' }));
    wax.position.y = 0.06;
    this.flame = this.makeFlame();
    this.flame.position.y = 0.19;
    this.candle.add(wax, this.flame);
    this.candle.visible = false;
    d.scene.add(this.candle);
    for (const l of [this.light, this.lamp, this.spook]) { l.visible = false; d.scene.add(l); }
    d.root.insertAdjacentHTML('beforeend', '<div id="cave-vignette"></div><div id="cave-fade"></div>');
    this.vignette = d.root.querySelector('#cave-vignette')!;
    this.fade = d.root.querySelector('#cave-fade')!;
    d.hud.get('zone').insertAdjacentHTML('afterend', '<div class="paper px-3 py-1 text-[16px]" id="candle" style="display:none"><span aria-hidden="true">🕯️</span><div class="bar"><i></i></div><span class="pct"></span></div>');
    this.meter = document.getElementById('candle')!;
  }

  private makeFlame(): THREE.Mesh {
    const g = new THREE.SphereGeometry(0.026, 8, 8), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) p.setXYZ(i, p.getX(i) * (1 - y * 26), y * 2.6, p.getZ(i) * (1 - y * 26)); }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd873', fog: false }));
    m.userData.noComicEdge = true;
    return m;
  }

  /** pemain tidak bisa bergerak: sedang berpindah tempat atau diterkam hantu */
  get locked(): boolean { return !!this.move || !!this.scare; }

  /** cocokkan suasana dengan posisi pemain; `force` setelah pengaturan grafis berubah */
  sync(force = false): void {
    const { d } = this, under = isUnder(d.body.position.y);
    if (under === this.under && !force) return;
    const changed = under !== this.under;
    this.under = under;
    d.city.group.visible = !under;
    d.city.tunnel.group.visible = under;
    for (const l of [this.light, this.lamp, this.spook]) l.visible = under;
    this.candle.visible = under;
    this.meter.style.display = under ? '' : 'none';
    this.vignette.classList.toggle('on', under);
    d.comic.setDark(under);
    audio.setCave(under);
    if (under) {
      for (const o of d.surface) o.visible = false;
      d.hemi.color.set('#5b6c96');
      d.hemi.groundColor.set('#2a2233');
      d.hemi.intensity = 0.1;
      const fog = d.scene.fog as THREE.Fog;
      fog.color.set('#000000');
      fog.near = 5;
      fog.far = 27;
      d.scene.background = fog.color;
      d.camera.far = 70;
      curve.uCurvature.value = 0;
      if (changed) {
        this.armed = false;
        this.wax = Math.max(this.wax, 0.6);
        this.setCheckpoint(d.body.position.x, d.body.position.z);
        this.ghosts.scatter(d.body.position);
      }
    } else {
      for (const o of d.surface) o.visible = true;
      d.camera.far = 900;
      this.shake = 0;
      for (const f of this.others) f.visible = false;
      if (changed) { this.armed = false; d.restore(); }
    }
    d.camera.updateProjectionMatrix();
  }

  private setCheckpoint(x: number, z: number): void {
    const R = roomAt(x, z);
    this.check = R ? { x: R.id === 'chapel' ? R.x0 + 1.6 : x, z } : { x, z };
  }

  /** tutup layar, pindahkan pemain, lalu buka lagi */
  private travel(go: () => void): void {
    if (this.move) return;
    this.move = { t: 0, go, done: false };
    this.fade.classList.add('on');
  }

  private place(x: number, y: number, z: number, yaw: number): void {
    const { body } = this.d;
    body.position.set(x, y + 0.35, z);
    body.lastSafe.copy(body.position);
    body.velocity.set(0, 0, 0);
    this.d.turn(yaw);
    this.sync();
    saves.state.pos = [x, y + 0.05, z];
  }

  enter(g: Gate): void {
    audio.sfx('gate');
    this.travel(() => {
      saves.state.caveFrom = g.id;
      this.wax = 1;
      this.place(g.foot.x + Math.sin(g.foot.ry) * 4.2, TUNNEL_Y, g.foot.z + Math.cos(g.foot.ry) * 4.2, g.foot.ry);
      audio.sfx('match');
      this.d.hud.toast('🕯️ You only have <b>one candle</b>. Find candle stands to light it again. <span class="opacity-70">Kamu hanya punya sebatang lilin. Cari tempat lilin untuk menyalakannya lagi.</span>', 7000);
    });
  }

  private leave(g: Gate): void {
    audio.sfx('gate');
    const from = saves.state.caveFrom;
    this.travel(() => {
      this.place(g.x + Math.sin(g.ry) * 4.4, 0, g.z + Math.cos(g.ry) * 4.4, g.ry);
      this.d.hud.toast('☀️ Fresh air at last! <span class="opacity-70">Akhirnya udara segar!</span>', 3000);
      if (from && from !== g.id) this.d.onCrossed();
      saves.state.caveFrom = undefined;
    });
  }

  private onGhost = (e: GhostEvent): void => {
    const { hud } = this.d, full = saves.state.settings.scare;
    if (e.t === 'sound') { audio.sfx(e.s, e.s === 'shriek' && !full ? 0.25 : e.vol); return; }
    if (this.locked) return;
    if (e.t === 'steal') {
      this.wax = Math.max(0, this.wax - 0.3);
      this.ghosts.calm = 5;
      audio.sfx('giggle');
      hud.toast('👣 Tuyul stole some of your candle! <span class="opacity-70">Tuyul mencuri sebagian lilinmu!</span>', 3500);
      return;
    }
    this.ghosts.calm = 14;
    this.scare = { t: 0, ghost: e.ghost, caught: e.t === 'catch' };
    if (full) audio.sfx('scream');
    else audio.sfx('blow');
  };

  private endScare(): void {
    const { ghost, caught } = this.scare!;
    this.scare = null;
    this.spook.intensity = 0;
    ghost.vanish(35 + Math.random() * 25);
    ghost.model.root.scale.setScalar(1);
    ghost.model.root.rotation.set(0, 0, 0);
    this.blown = 1.6;
    audio.sfx('blow');
    const [en, id] = GHOST_NAME[ghost.kind];
    const name = this.met.has(ghost.kind) ? '' : `<b>${en}</b> · ${id}<br>`;
    this.met.add(ghost.kind);
    if (!caught) { this.d.hud.toast(`👻 ${name}Your candle went out! <span class="opacity-70">Lilinmu padam!</span>`, 3500); return; }
    this.travel(() => {
      this.wax = Math.max(this.wax, 0.6);
      this.place(this.check.x, TUNNEL_Y, this.check.z, this.d.wira.root.rotation.y);
      this.ghosts.calm = 12;
      this.d.hud.toast(`👻 ${name}It caught you! You are back at the last candle stand or room. <span class="opacity-70">Kamu tertangkap! Kembali ke tempat lilin atau ruangan terakhir.</span>`, 5000);
    });
  }

  /** dipanggil sebelum gerak pemain. `paused` = dialog atau panel terbuka, hantu ikut diam */
  update(dt: number, t: number, paused: boolean): void {
    const { body, hud } = this.d, p = body.position;
    if (this.move) {
      this.move.t += dt;
      if (!this.move.done && this.move.t > 0.45) { this.move.done = true; this.move.go(); }
      if (this.move.t > 0.75) { this.move = null; this.fade.classList.remove('on'); }
    }
    this.sync();

    // ---------- pintu ----------
    if (!this.locked && !paused) {
      let near = false;
      for (const g of Object.values(GATES)) {
        if (this.under) {
          const dx = p.x - g.foot.x, dz = p.z - g.foot.z;
          const out = dx * Math.sin(g.foot.ry) + dz * Math.cos(g.foot.ry), side = Math.abs(dx * Math.cos(g.foot.ry) - dz * Math.sin(g.foot.ry));
          if (side < 1.7 && out < 2.6) { near = true; if (this.armed && out < 1.75) this.leave(g); }
        } else {
          const dx = p.x - g.x, dz = p.z - g.z;
          const out = dx * Math.sin(g.ry) + dz * Math.cos(g.ry), side = Math.abs(dx * Math.cos(g.ry) - dz * Math.sin(g.ry));
          if (side < 1.7 && out < 3 && out > -2.2 && p.y < 3) { near = true; if (this.armed && out < 0.8) this.enter(g); }
        }
      }
      if (!near) this.armed = true;
    }
    if (!this.under) return;

    // ---------- ruangan & peta jelajah ----------
    const R = roomAt(p.x, p.z);
    if ((R?.id ?? '') !== this.roomId) {
      this.roomId = R?.id ?? '';
      if (R && !this.locked) this.setCheckpoint(p.x, p.z);
      if (R) hud.toast(`🚪 <b>${R.name}</b> · ${R.nameId}${R.safe ? ' <span class="opacity-70">— ghosts cannot enter · hantu tidak bisa masuk</span>' : ''}`, 3200);
    }
    const cell = cellOf(p.x, p.z);
    if (cell !== this.cell) { this.cell = cell; markVisited(cell); }

    // ---------- lilin ----------
    if (!paused && !this.locked && !R?.safe) this.wax = Math.max(0, this.wax - dt / CANDLE_SECONDS);
    if (this.blown > 0) { this.blown -= dt; if (this.blown <= 0) audio.sfx('match'); }
    let best = -1, bd = Infinity;
    STANDS.forEach((s, i) => { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; best = i; } });
    if (bd < 2.6 && !this.locked) {
      if (this.standAt !== best || this.wax < 0.9) {
        if (this.wax < 0.97) { audio.sfx('match'); hud.toast('🕯️ Your candle is bright again. <span class="opacity-70">Lilinmu terang lagi.</span>', 2400); }
        this.wax = 1;
        this.blown = 0;
        this.standAt = best;
        this.setCheckpoint(p.x, p.z);
      }
    } else if (bd > 4) this.standAt = -1;
    // cahaya ruangan berpindah ke tempat lilin terdekat
    if (best >= 0) {
      const s = STANDS[best];
      this.lamp.position.set(s.x, TUNNEL_Y + 2.1, s.z);
      // tidak menembus dinding: hanya menyala bila tempat lilinnya terlihat dari posisi pemain
      this.lampOn = THREE.MathUtils.damp(this.lampOn, bd < 24 && canSee(p.x, p.z, s.x, s.z) ? 1 : 0, 7, dt);
      this.lamp.intensity = 9 * this.lampOn * (0.9 + 0.1 * Math.sin(t * 9 + best) * Math.sin(t * 5.3));
    }
    this.d.city.tunnel.flames.color.setHSL(0.105, 1, 0.68 + 0.07 * Math.sin(t * 11));

    // ---------- hantu ----------
    this.d.camera.getWorldDirection(this.look).setY(0).normalize();
    if (!paused && !this.locked) this.ghosts.update(dt, p, this.look, this.onGhost);
    const near = this.ghosts.nearest(p), fear = THREE.MathUtils.clamp(1 - (near - 3) / 10, 0, 1);
    this.vignette.style.setProperty('--fear', fear.toFixed(2));
    this.heartT -= dt;
    if (fear > 0.05 && this.heartT <= 0 && !paused) { this.heartT = 1.25 - fear * 0.65; audio.sfx('heart', 0.25 + fear * 0.75); }

    // nyala lilin bergoyang makin liar saat ada hantu di dekat pemain
    const wild = 0.05 + fear * 0.3;
    const flick = 1 - wild * (0.5 + 0.5 * Math.sin(t * 13 + Math.sin(t * 7.1) * 2)) * (0.6 + 0.4 * Math.sin(t * 3.7));
    const lit = this.blown > 0 ? 0 : 1;
    const strength = 0.3 + 0.7 * Math.pow(this.wax, 0.7);
    this.light.intensity = THREE.MathUtils.damp(this.light.intensity, lit * 17 * strength * flick, 14, dt);
    this.light.distance = 7 + 9 * strength;
    this.flame.visible = !!lit;
    this.flame.scale.set(0.8 + strength * 0.3, (0.6 + strength * 0.6) * flick, 0.8 + strength * 0.3);
    const pct = Math.round(this.wax * 100);
    this.meter.querySelector<HTMLElement>('i')!.style.width = `${pct}%`;
    this.meter.querySelector('.pct')!.textContent = `${pct}%`;
    this.meter.classList.toggle('low', this.wax < 0.25);
  }

  /** dipanggil setelah animasi Wira: tangan kanan mengangkat lilin */
  holdCandle(busyHands: boolean): void {
    if (!this.under) return;
    const { bones, root } = this.d.wira;
    if (!busyHands) {
      bones.armR.rotation.set(-0.95, 0, -0.22);
      bones.foreR.rotation.set(-0.85, 0, 0);
    }
    root.updateMatrixWorld(true);
    this.candle.position.set(0, -0.28, 0.03).applyMatrix4(bones.foreR.matrixWorld);
    const y = root.rotation.y;
    // sumber cahaya sedikit di depan nyala, supaya punggung Wira tidak terlalu silau
    this.light.position.set(this.candle.position.x + Math.sin(y) * 0.45, this.candle.position.y + FLAME_UP + 0.25, this.candle.position.z + Math.cos(y) * 0.45);
    // pemain lain di trowongan juga membawa nyala kecil
    let n = 0;
    for (const o of this.d.remotes.players.values()) {
      if (!isUnder(o.pos.y)) continue;
      if (!this.others[n]) { this.others[n] = this.makeFlame(); this.d.scene.add(this.others[n]); }
      const f = this.others[n];
      f.visible = true;
      f.position.set(o.pos.x + Math.sin(o.yaw) * 0.38 - Math.cos(o.yaw) * 0.24, o.pos.y + 1.2, o.pos.z + Math.cos(o.yaw) * 0.38 + Math.sin(o.yaw) * 0.24);
      n++;
    }
    for (; n < this.others.length; n++) this.others[n].visible = false;
  }

  /** dipanggil setelah kamera ditempatkan: adegan kejutan & guncangan */
  afterCamera(dt: number, t: number): void {
    if (!this.under) return;
    const { camera } = this.d;
    if (this.scare) {
      const s = this.scare, g = s.ghost, full = saves.state.settings.scare;
      s.t += dt;
      if (!full) {
        // versi ringan: hantu hanya memudar tanpa menerkam layar
        g.model.root.scale.setScalar(Math.max(0.01, 1 - s.t * 2));
        if (s.t > 0.5) this.endScare();
        return;
      }
      camera.getWorldDirection(this.look);
      const k = Math.min(1, s.t / 0.16), lunge = 1 - Math.pow(1 - k, 3);
      const dist = (2.5 - 1.62 * lunge - Math.min(0.14, s.t * 0.13)) * (g.kind === 'genderuwo' ? 1.45 : 1);
      this.tmp.copy(camera.position).addScaledVector(this.look, dist);
      const root = g.model.root;
      root.visible = true;
      root.scale.setScalar(1);
      root.rotation.set(0, Math.atan2(-this.look.x, -this.look.z) + Math.sin(t * 47) * 0.05, Math.sin(t * 61) * 0.07, 'YXZ');
      root.position.set(this.tmp.x + Math.sin(t * 73) * 0.018, this.tmp.y - g.model.faceY + Math.sin(t * 59) * 0.018, this.tmp.z);
      for (const a of ['armL', 'armR']) if (g.model.parts[a] && g.kind !== 'suster') g.model.parts[a].rotation.set(g.kind === 'kunti' ? -0.1 : -1.5, (a === 'armL' ? 1 : -1) * 0.25, 0);
      g.model.parts.head.rotation.set(0, 0, Math.sin(s.t * 5) * 0.2);
      this.spook.position.copy(camera.position).addScaledVector(this.look, dist * 0.35);
      this.spook.position.y -= 0.35;
      this.spook.intensity = 2.3 * Math.min(1, s.t / 0.05);
      this.shake = 0.05;
      if (s.t > 1.05) this.endScare();
    }
    if (this.shake > 0.001) {
      camera.position.x += Math.sin(t * 83) * this.shake * 0.5;
      camera.position.y += Math.sin(t * 97) * this.shake * 0.5;
      this.shake *= Math.exp(-dt * 6);
    }
  }
}

// ================= peta jelajah (disimpan bersama progres) =================
/** sel yang pernah dilewati, satu bit per sel, ditulis sebagai hex */
export function markVisited(cell: number): void {
  const s = saves.state, k = cell >> 2;
  const hex = (s.cave ?? '').padEnd(k + 1, '0'), v = parseInt(hex[k], 16) | (1 << (cell & 3));
  s.cave = hex.slice(0, k) + v.toString(16) + hex.slice(k + 1);
}
export const wasVisited = (cell: number): boolean => ((parseInt(saves.state.cave?.[cell >> 2] ?? '0', 16) >> (cell & 3)) & 1) === 1;
