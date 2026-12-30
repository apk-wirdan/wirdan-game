import * as THREE from 'three';
import { GEO, trs } from '../engine/builder';
import { audio } from '../engine/audio';
import type { CapsuleController } from '../engine/physics';
import type { Hud } from '../ui/hud';
import { buildRig, type Rig, type RigPart } from '../world/critters';
import { CLINIC, LAIRS, PINES, bridgeY, inSnow, safeAt, snowHeight, type Beast, type Pine } from '../world/snowMap';

/**
 * BINATANG BUAS di Pegunungan Salju: beruang, serigala, dan harimau putih (albino).
 * Mereka berkeliling di wilayahnya, mengejar pemain yang terlihat, lalu mencakar. Mereka takut api
 * unggun & keramaian (`SAFE`), dan bisa diusir dengan bola salju. Tiap pemain melihat binatangnya
 * sendiri: tidak ada pesan tambahan ke server, dan pemain lain tidak bisa membawa serigala kepadamu.
 */
const D = '#1d1a22';
const legs = (dx: number, dz: number, h: number, r: number, col: string, paw = col): RigPart[] =>
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz], k) => ({
    name: `leg${k}`, parent: 'body', pivot: [sx * dx, h, sz * dz], build: (w) => { w.cyl(sx * dx, 0.06, sz * dz, r, h, col, { seg: 6 }); w.sphere(sx * dx, 0.08, sz * dz + r * 0.5, r * 1.25, paw, { detail: 0, sy: 0.7 }); },
  }));
const face = (w: Parameters<RigPart['build']>[0], x: number, y: number, z: number, eye: string, r = 0.045) => { for (const s of [-1, 1]) { w.sphere(s * x, y, z, r, eye, { detail: 0, outline: false }); w.sphere(s * x, y, z + r * 0.75, r * 0.5, D, { detail: 0, outline: false }); } };
const fangs = (w: Parameters<RigPart['build']>[0], x: number, y: number, z: number, l = 0.1) => { for (const s of [-1, 1]) w.add(GEO.cone6, '#ffffff', trs(s * x, y - l / 2, z, 0, 0.025, l, 0.025, Math.PI), { outline: false }); };

const RIGS: Record<Beast, RigPart[]> = {
  bear: [
    { name: 'body', pivot: [0, 0.95, 0], build: (w) => { w.add(GEO.ico1, '#6b4a33', trs(0, 1.0, -0.05, 0, 0.56, 0.56, 0.98)); w.add(GEO.ico1, '#5d3f2b', trs(0, 1.32, 0.42, 0, 0.46, 0.36, 0.5)); } },
    ...legs(0.34, 0.6, 0.72, 0.19, '#5d3f2b', '#4a3222'),
    { name: 'head', parent: 'body', pivot: [0, 1.25, 0.82], build: (w) => {
      w.sphere(0, 1.28, 1.1, 0.4, '#6b4a33'); w.add(GEO.ico1, '#a37b56', trs(0, 1.17, 1.45, 0, 0.19, 0.16, 0.24)); w.sphere(0, 1.25, 1.68, 0.075, D, { detail: 0, outline: false });
      for (const s of [-1, 1]) w.sphere(s * 0.29, 1.62, 1.0, 0.14, '#5d3f2b', { detail: 0 });
      face(w, 0.17, 1.4, 1.43, '#ffcf5c'); fangs(w, 0.08, 1.07, 1.62);
    } },
    { name: 'jaw', parent: 'head', pivot: [0, 1.06, 1.2], build: (w) => { w.box(0, 0.98, 1.44, 0.24, 0.08, 0.34, '#a37b56'); w.box(0, 1.045, 1.44, 0.16, 0.03, 0.26, '#c1121f', { outline: false }); } },
    { name: 'tail', parent: 'body', pivot: [0, 1.15, -0.95], build: (w) => w.sphere(0, 1.15, -1.02, 0.13, '#5d3f2b', { detail: 0 }) },
  ],
  wolf: [
    { name: 'body', pivot: [0, 0.68, 0], build: (w) => { w.add(GEO.ico1, '#7f8894', trs(0, 0.72, -0.05, 0, 0.25, 0.27, 0.62)); w.add(GEO.ico1, '#a9b1bb', trs(0, 0.76, 0.36, 0, 0.29, 0.33, 0.32)); w.add(GEO.ico1, '#5b6470', trs(0, 0.9, -0.05, 0, 0.17, 0.14, 0.58)); } },
    ...legs(0.15, 0.4, 0.55, 0.07, '#7f8894', '#d5dbe2'),
    { name: 'head', parent: 'body', pivot: [0, 0.92, 0.52], build: (w) => {
      w.sphere(0, 1.0, 0.72, 0.21, '#7f8894'); w.add(GEO.ico1, '#d5dbe2', trs(0, 0.93, 0.95, 0, 0.1, 0.09, 0.22)); w.sphere(0, 0.98, 1.16, 0.045, D, { detail: 0, outline: false });
      for (const s of [-1, 1]) w.add(GEO.cone4, '#5b6470', trs(s * 0.12, 1.26, 0.64, 0.78, 0.075, 0.24, 0.05));
      face(w, 0.09, 1.06, 0.89, '#ffd60a', 0.034); fangs(w, 0.045, 0.88, 1.1, 0.07);
    } },
    { name: 'jaw', parent: 'head', pivot: [0, 0.88, 0.8], build: (w) => { w.box(0, 0.82, 0.96, 0.12, 0.045, 0.28, '#d5dbe2'); w.box(0, 0.86, 0.96, 0.07, 0.02, 0.22, '#c1121f', { outline: false }); } },
    { name: 'tail', parent: 'body', pivot: [0, 0.82, -0.6], build: (w) => { w.add(GEO.ico1, '#7f8894', trs(0, 0.7, -0.86, 0, 0.09, 0.1, 0.32, 0.5)); w.sphere(0, 0.58, -1.08, 0.08, '#d5dbe2', { detail: 0 }); } },
  ],
  tiger: [
    { name: 'body', pivot: [0, 0.8, 0], build: (w) => {
      w.add(GEO.ico1, '#f7f4f0', trs(0, 0.86, 0, 0, 0.35, 0.36, 0.86));
      // loreng pucat: albino, jadi bukan hitam pekat
      for (let k = 0; k < 6; k++) { const z = -0.6 + k * 0.24, r = Math.sqrt(1 - (z / 0.9) ** 2); w.add(GEO.cyl10, '#b8a9a4', trs(0, 0.875, z, 0, 0.355 * r, 0.05, 0.365 * r, Math.PI / 2), { outline: false }); }
    } },
    ...legs(0.22, 0.5, 0.62, 0.11, '#f7f4f0', '#ffffff'),
    { name: 'head', parent: 'body', pivot: [0, 1.05, 0.7], build: (w) => {
      w.sphere(0, 1.16, 0.98, 0.32, '#f7f4f0'); for (const s of [-1, 1]) { w.sphere(s * 0.09, 1.06, 1.26, 0.11, '#ffffff', { detail: 0 }); w.sphere(s * 0.23, 1.45, 0.92, 0.1, '#f7f4f0', { detail: 0 }); w.sphere(s * 0.23, 1.45, 0.97, 0.06, '#f2b5bd', { detail: 0, outline: false }); w.box(s * 0.25, 1.12, 1.06, 0.08, 0.03, 0.16, '#b8a9a4', { outline: false }); w.box(s * 0.26, 1.2, 1.02, 0.08, 0.03, 0.16, '#b8a9a4', { outline: false }); }
      for (const q of [0, 1, 2]) w.box(0, 1.42 + q * 0.025, 1.14 - q * 0.08, 0.2 - q * 0.04, 0.03, 0.03, '#b8a9a4', { outline: false });
      w.sphere(0, 1.13, 1.35, 0.05, '#f08a9b', { detail: 0, outline: false }); face(w, 0.13, 1.24, 1.25, '#ff8fa3'); fangs(w, 0.06, 1.0, 1.33, 0.12);
    } },
    { name: 'jaw', parent: 'head', pivot: [0, 0.98, 1.05], build: (w) => { w.box(0, 0.91, 1.22, 0.19, 0.06, 0.22, '#ffffff'); w.box(0, 0.96, 1.22, 0.12, 0.02, 0.17, '#c1121f', { outline: false }); } },
    { name: 'tail', parent: 'body', pivot: [0, 0.98, -0.82], build: (w) => { w.add(GEO.cyl10, '#f7f4f0', trs(0, 0.9, -1.2, 0, 0.065, 0.85, 0.065, 1.2)); for (const q of [0, 1]) w.add(GEO.cyl10, '#b8a9a4', trs(0, 0.86 - q * 0.07, -1.28 - q * 0.18, 0, 0.072, 0.07, 0.072, 1.2), { outline: false }); } },
  ],
};
const KIND: Record<Beast, { en: string; id: string; icon: string; scale: number; walk: number; run: number; sight: number; reach: number; bite: number; stride: number }> = {
  bear: { en: 'bear', id: 'beruang', icon: '🐻', scale: 1.25, walk: 1.2, run: 5.7, sight: 15, reach: 2.1, bite: 2, stride: 1.9 },
  wolf: { en: 'wolf', id: 'serigala', icon: '🐺', scale: 1.2, walk: 1.7, run: 6.5, sight: 18, reach: 1.7, bite: 1, stride: 2.1 },
  tiger: { en: 'white tiger', id: 'harimau putih', icon: '🐯', scale: 1.3, walk: 1.4, run: 6.8, sight: 16, reach: 2, bite: 2, stride: 2.2 },
};
const MAX = 5;
type Mood = 'roam' | 'rest' | 'warn' | 'chase' | 'flee';
interface Actor { kind: Beast; rig: Rig; home: { x: number; z: number; r: number }; pos: THREE.Vector3; yaw: number; speed: number; mood: Mood; timer: number; goal: [number, number]; gait: number; pines: Pine[]; seed: number; pitch: number }

export class Predators {
  hearts = MAX;
  /** dorongan ke pemain setelah tercakar, ditambahkan ke gerakannya */
  readonly push = new THREE.Vector3();
  readonly actors: Actor[] = [];
  private safeFor = 0;
  private heal = 0;
  private warned = -99;
  private balls: { m: THREE.Mesh; from: THREE.Vector3; to: Actor; k: number }[] = [];
  private cool = 0;
  private bar = document.createElement('div');
  private flash = document.createElement('div');
  private shown = '';
  /** nama kegiatan misi: 'scarewolf', 'scarebear', 'scaretiger' */
  onScared: (id: string) => void = () => {};
  onFaint: () => void = () => {};

  constructor(private scene: THREE.Scene, private hud: Hud, private body: CapsuleController, root: HTMLElement) {
    this.bar.className = 'paper heart-bar';
    this.bar.hidden = true;
    this.flash.className = 'hurt-flash';
    root.append(this.flash);
    document.getElementById('zone')!.after(this.bar);
    for (const l of LAIRS) for (let k = 0; k < l.n; k++) {
      const rig = buildRig(RIGS[l.kind], 'plain'), a = (k / l.n) * 6.28 + l.x, x = l.x + Math.cos(a) * l.r * 0.4, z = l.z + Math.sin(a) * l.r * 0.4;
      rig.group.scale.setScalar(KIND[l.kind].scale * (k % 2 ? 0.94 : 1));
      rig.group.visible = false;
      scene.add(rig.group);
      this.actors.push({ kind: l.kind, rig, home: l, pos: new THREE.Vector3(x, snowHeight(x, z), z), yaw: a, speed: 0, mood: 'rest', timer: 1 + k * 2, goal: [x, z], gait: k, seed: k * 1.7 + l.x, pitch: 0, pines: PINES.filter((p) => Math.hypot(p.x - l.x, p.z - l.z) < l.r + 45) });
    }
  }

  /** binatang terdekat yang bisa dilempari bola salju */
  get target(): Actor | null {
    if (!inSnow(this.body.position.x, this.body.position.z)) return null;
    const p = this.body.position, near = this.actors.filter((a) => a.mood !== 'flee' && a.pos.distanceTo(p) < 15).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p));
    return near.find((a) => a.mood === 'chase' || a.mood === 'warn') ?? near[0] ?? null;
  }
  label(a: Actor): string { return `Throw a snowball at the ${KIND[a.kind].en} · Lempar bola salju ke ${KIND[a.kind].id}`; }
  throwAt(a: Actor): void {
    if (this.cool > 0) return;
    this.cool = 0.75;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshToonMaterial({ color: '#ffffff' }));
    this.scene.add(m);
    const from = this.body.position.clone();
    from.y += 1;
    this.balls.push({ m, from, to: a, k: 0 });
    audio.sfx('jump');
  }

  private walkable(x: number, z: number): boolean { return inSnow(x, z) && (bridgeY(x, z) !== null || snowHeight(x, z) > -0.35) && !safeAt(x, z); }
  private hurt(a: Actor): void {
    const K = KIND[a.kind], p = this.body.position;
    this.hearts = Math.max(0, this.hearts - K.bite);
    this.safeFor = 2.2;
    this.heal = 0;
    this.push.set(p.x - a.pos.x, 0, p.z - a.pos.z).normalize().multiplyScalar(9);
    this.flash.classList.remove('on'); void this.flash.offsetWidth; this.flash.classList.add('on');
    audio.sfx('growl', 0.9); audio.sfx('wrong');
    for (const o of this.actors) if (o.mood === 'chase' && o.pos.distanceTo(p) < 9) { o.mood = 'warn'; o.timer = o === a ? 2.4 : 1.2; }
    if (this.hearts > 0) { this.hud.toast(`${K.icon} <b>The ${K.en} hurt you!</b> <span class="opacity-70">Kamu tercakar ${K.id}. Lari ke api unggun atau lempar bola salju!</span>`, 2800); return; }
    this.hearts = MAX;
    this.push.set(0, 0, 0);
    this.body.position.set(CLINIC[0], snowHeight(...CLINIC) + this.body.radius + 0.1, CLINIC[1]);
    this.body.velocity.set(0, 0, 0);
    this.body.lastSafe.copy(this.body.position);
    for (const o of this.actors) this.goHome(o);
    this.onFaint();
    this.hud.toast('🏥 <b>You fainted, but the ranger saved you.</b> <span class="opacity-70">Kamu pingsan, lalu dibawa penjaga hutan ke klinik desa. Misimu tetap aman.</span>', 6500);
  }
  private goHome(a: Actor): void { a.mood = 'flee'; a.timer = 6; a.goal = [a.home.x, a.home.z]; }

  /** `free` = pemain sedang berjalan kaki (bukan naik wahana, meluncur, atau mengobrol) */
  update(dt: number, t: number, free: boolean, paused: boolean): void {
    const p = this.body.position, here = inSnow(p.x, p.z) && p.x < -152 && p.y > -4;
    this.cool -= dt; this.safeFor -= dt;
    const text = here ? `${'❤️'.repeat(this.hearts)}${'🤍'.repeat(MAX - this.hearts)}` : '';
    if (text !== this.shown) { this.shown = text; this.bar.hidden = !here; this.bar.textContent = text; }
    this.push.multiplyScalar(Math.max(0, 1 - dt * 5));
    const safe = here ? safeAt(p.x, p.z) : null;
    if (here && this.hearts < MAX && !paused) { this.heal += dt * (safe ? 4 : 1); if (this.heal > 14) { this.heal = 0; this.hearts++; } }
    for (const a of this.actors) this.step(a, dt, t, here && free && !safe && this.safeFor <= 0, paused);
    this.balls = this.balls.filter((o) => {
      o.k += dt / 0.4;
      const q = o.to.pos;
      o.m.position.set(o.from.x + (q.x - o.from.x) * o.k, o.from.y + (q.y + 0.9 - o.from.y) * o.k + Math.sin(Math.min(1, o.k) * Math.PI) * 1.1, o.from.z + (q.z - o.from.z) * o.k);
      if (o.k < 1) return true;
      this.scene.remove(o.m); o.m.geometry.dispose(); (o.m.material as THREE.Material).dispose();
      const K = KIND[o.to.kind];
      this.goHome(o.to);
      audio.sfx('hop', 0.8); audio.sfx('growl', 0.3);
      this.hud.toast(`❄️ <b>Good shot! The ${K.en} is running away.</b> <span class="opacity-70">Kena! ${K.id[0].toUpperCase() + K.id.slice(1)} itu kabur.</span>`, 2400);
      this.onScared(`scare${o.to.kind}`);
      return false;
    });
  }

  private step(a: Actor, dt: number, t: number, prey: boolean, paused: boolean): void {
    const K = KIND[a.kind], p = this.body.position, dx = p.x - a.pos.x, dz = p.z - a.pos.z, d = Math.hypot(dx, dz);
    a.rig.group.visible = d < 130 && p.y > -4;
    if (!a.rig.group.visible && a.mood !== 'chase') return;
    if (paused) { this.pose(a, dt, t, d); return; }
    a.timer -= dt;
    const far = Math.hypot(a.pos.x - a.home.x, a.pos.z - a.home.z), level = Math.abs(p.y - a.pos.y) < 5;
    let want = 0, gx = a.goal[0], gz = a.goal[1];
    switch (a.mood) {
      case 'roam': case 'rest':
        if (prey && level && d < K.sight) {
          a.mood = 'warn'; a.timer = 0.9;
          if (d < 30) audio.sfx(a.kind === 'wolf' ? 'howl' : 'growl', Math.max(0.35, 1 - d / 30));
          if (t - this.warned > 12) { this.warned = t; this.hud.toast(`${K.icon} <b>Watch out! A ${K.en} sees you!</b> <span class="opacity-70">Awas, ada ${K.id}! Lari, atau tekan tombol bicara untuk melempar bola salju.</span>`, 4000); }
          break;
        }
        if (a.mood === 'rest') { if (a.timer <= 0) { a.mood = 'roam'; a.timer = 14; const q = Math.random() * 6.28, r = Math.sqrt(Math.random()) * a.home.r; a.goal = [a.home.x + Math.cos(q) * r, a.home.z + Math.sin(q) * r]; } }
        else { want = K.walk; if (a.timer <= 0 || Math.hypot(gx - a.pos.x, gz - a.pos.z) < 1) { a.mood = 'rest'; a.timer = 2 + Math.random() * 5; } }
        break;
      case 'warn':
        gx = p.x; gz = p.z;
        if (a.timer <= 0) a.mood = prey && d < K.sight * 1.5 ? 'chase' : 'rest';
        break;
      case 'chase':
        gx = p.x; gz = p.z; want = d > K.reach * 0.7 ? K.run : 0;
        if (!prey || !level && d > 6 || d > K.sight * 1.9 || far > a.home.r + 34) { a.mood = 'roam'; a.timer = 12; a.goal = [a.home.x, a.home.z]; break; }
        if (d < K.reach && this.safeFor <= 0) this.hurt(a);
        break;
      case 'flee':
        want = K.run * 1.05;
        if (Math.hypot(gx - a.pos.x, gz - a.pos.z) < 2) want = 0;
        if (a.timer <= 0) { a.mood = 'rest'; a.timer = 4; }
        break;
    }
    a.speed = THREE.MathUtils.damp(a.speed, want, want > a.speed ? 3 : 7, dt);
    const aim = Math.atan2(gx - a.pos.x, gz - a.pos.z), turn = Math.atan2(Math.sin(aim - a.yaw), Math.cos(aim - a.yaw));
    if (want > 0 || a.mood === 'warn' || a.mood === 'chase') a.yaw += turn * Math.min(1, dt * (a.mood === 'chase' ? 7 : 4));
    if (a.speed > 0.05) {
      // jalan memutar bila terhalang air atau tempat aman
      const L = a.speed * dt, look = Math.max(L, 0.8);
      for (const off of [0, 0.7, -0.7, 1.4, -1.4]) {
        const y = a.yaw + off;
        if (!this.walkable(a.pos.x + Math.sin(y) * look, a.pos.z + Math.cos(y) * look)) { if (off === -1.4) { a.speed = 0; if (a.mood === 'chase') { a.mood = 'rest'; a.timer = 3; } } continue; }
        a.pos.x += Math.sin(y) * L; a.pos.z += Math.cos(y) * L;
        break;
      }
      for (const q of a.pines) { const ex = a.pos.x - q.x, ez = a.pos.z - q.z, e = Math.hypot(ex, ez), r = 0.75; if (e < r && e > 1e-3) { a.pos.x = q.x + (ex / e) * r; a.pos.z = q.z + (ez / e) * r; } }
    }
    // kawanan tidak bertumpuk
    for (const o of this.actors) if (o !== a) { const ex = a.pos.x - o.pos.x, ez = a.pos.z - o.pos.z, e = Math.hypot(ex, ez); if (e < 1.7 && e > 1e-3) { a.pos.x += (ex / e) * (1.7 - e) * 0.5; a.pos.z += (ez / e) * (1.7 - e) * 0.5; } }
    a.pos.y = bridgeY(a.pos.x, a.pos.z) ?? snowHeight(a.pos.x, a.pos.z);
    this.pose(a, dt, t, d);
  }

  private pose(a: Actor, dt: number, t: number, d: number): void {
    const K = KIND[a.kind], b = a.rig.bones, m = Math.min(1, a.speed / K.walk), fast = Math.min(1, Math.max(0, (a.speed - K.walk) / (K.run - K.walk))), T = t + a.seed;
    a.gait += (a.speed / K.stride) * Math.PI * 2 * dt * (1 - fast * 0.35);
    const sin = Math.sin(a.yaw), cos = Math.cos(a.yaw), tilt = Math.atan2(snowHeight(a.pos.x + sin * 0.8, a.pos.z + cos * 0.8) - snowHeight(a.pos.x - sin * 0.8, a.pos.z - cos * 0.8), 1.6);
    a.pitch = THREE.MathUtils.damp(a.pitch, bridgeY(a.pos.x, a.pos.z) !== null ? 0 : -tilt, 6, dt);
    a.rig.group.position.copy(a.pos);
    a.rig.group.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    // jalan: kaki bersilang; lari: dua kaki depan lalu dua kaki belakang
    for (let k = 0; k < 4; k++) b[`leg${k}`].rotation.x = Math.sin(a.gait + THREE.MathUtils.lerp(k === 0 || k === 3 ? 0 : Math.PI, k < 2 ? 0.25 * k : Math.PI * 0.8 + 0.25 * k, fast)) * (0.5 + fast * 0.45) * m;
    b.body.position.y = b.body.userData.y ??= b.body.position.y;
    b.body.position.y += Math.abs(Math.sin(a.gait)) * 0.1 * fast + Math.sin(T * 1.6) * 0.012;
    b.body.rotation.x = Math.sin(a.gait + 0.6) * 0.1 * fast;
    const angry = a.mood === 'warn' ? 1 : a.mood === 'chase' ? 0.55 + 0.45 * Math.sin(t * 9) : 0, howl = a.kind === 'wolf' && a.mood === 'warn' ? 0.55 : 0, sniff = a.mood === 'rest' ? Math.max(0, Math.sin(T * 0.5)) * 0.45 : 0;
    b.head.rotation.set(THREE.MathUtils.lerp(sniff, -0.22 - howl, a.mood === 'warn' ? 1 : 0) + Math.sin(a.gait * 2) * 0.05 * m, a.mood === 'rest' ? Math.sin(T * 0.7) * 0.4 : 0, 0);
    b.jaw.rotation.x = angry * 0.55 + (d < K.reach + 0.8 && a.mood === 'chase' ? 0.2 : 0);
    b.tail.rotation.set(fast * 0.6 - (a.mood === 'warn' ? 0.5 : 0), Math.sin(T * (a.mood === 'warn' ? 7 : 2)) * 0.4, 0);
  }
}
