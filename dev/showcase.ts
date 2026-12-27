// Prototipe interaktif karakter (tidak ikut build game). Jalankan `npm run dev` lalu buka /dev/showcase.html
import * as THREE from 'three';
import { Animator, buildCharacter, disposeCharacter, type BuiltCharacter } from '../src/engine/character';
import { DANCES } from '../src/engine/dance';
import { WorldBuilder } from '../src/engine/builder';
import { ComicPipeline } from '../src/engine/comic';
import { EYES, MOUTH, faceStyleFor } from '../src/engine/faces';
import { MODEL_URL, loadModel, upgradeNow } from '../src/engine/models';
import { BodyMotion } from '../src/engine/motion';
import { RAMPS, setCharacterRamp, setToonStyle, sharedMaterials, showOutlines } from '../src/engine/materials';
import { DEFAULT_EQUIP } from '../src/game/data/items';
import { NPC_BY_ID } from '../src/game/data/npcs';
import { WIRA_LOOK, dressWira, setPart } from '../src/game/outfit';
import { dailyLook, today } from '../src/game/wardrobe';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const state = { view: 'wira', model: 'glb', face: 'auto', clip: 'Idle', dance: '', style: 'comic', bands: '3', day: today() };
type Key = 'view' | 'model' | 'face' | 'clip' | 'dance' | 'style' | 'bands';
const OPTIONS: Record<Key, [string, string][]> = {
  view: [['wira', 'Wira'], ['main', 'Tokoh utama'], ['face', 'Wajah dekat'], ['crowd', 'Warga kota']],
  model: [['glb', 'Blender (.glb)'], ['rig', 'Prosedural']],
  face: [['auto', 'Berkedip'], ['talk', 'Bicara'], ['smile', 'Senyum'], ['closed', 'Pejam']],
  clip: [['Idle', 'Diam'], ['Walk', 'Jalan'], ['Run', 'Lari'], ['Talk', 'Ngobrol'], ['Sit', 'Duduk']],
  dance: DANCES.map((d) => [d.id, d.name]),
  style: [['comic', 'Komik'], ['classic', 'Klasik']],
  bands: [['2', '2 pita bayangan'], ['3', '3 pita bayangan']],
};
const CROWD = ['dodi', 'tom', 'endah', 'anton', 'nisa', 'dimas', 'intan', 'komang', 'kirana', 'dara', 'putu', 'bagas'];

// ---------- panggung ----------
const canvas = $<HTMLCanvasElement>('canvas'), stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfe9df');
const cam = new THREE.PerspectiveCamera(30, 1, 0.25, 60);
scene.add(new THREE.HemisphereLight('#c4dcea', '#d8cfbd', 1.75));
const sun = new THREE.DirectionalLight('#fff3df', 1.9);
sun.position.set(3, 6, 4.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
sun.shadow.normalBias = 0.03;
scene.add(sun);
// sepotong kota di belakang: pembanding garis tinta bangunan
const w = new WorldBuilder();
w.cyl(0, -0.3, 0, 5.2, 0.3, '#d9cfb8', { seg: 40 });
w.box(-2.4, 1.6, -3.3, 2.6, 3.2, 1.2, '#e07a5f');
w.box(0.5, 1.25, -3.4, 2.8, 2.5, 1.2, '#f2cc8f');
w.box(3, 1.45, -3.1, 1.8, 2.9, 1.2, '#81a4cd');
for (const [x, z] of [[-3, -2.72], [-1.85, -2.72], [-0.2, -2.82], [1.2, -2.82], [3, -2.52]]) { w.box(x, 1.75, z, 0.56, 0.72, 0.08, '#fffdf6'); w.box(x, 1.75, z + 0.03, 0.42, 0.58, 0.08, '#5a7d9a'); }
w.box(0.5, 2.3, -2.6, 2.9, 0.08, 0.6, '#c8553d');
const city = w.build(sharedMaterials.world, sharedMaterials.outline) as unknown as Record<string, unknown>;
for (const v of Object.values(city)) if (v instanceof THREE.Object3D) scene.add(v);

const comic = new ComicPipeline(renderer, scene, cam);

// ---------- karakter ----------
interface Actor { id: string; name: string; ch: BuiltCharacter; anim: Animator; motion: BodyMotion; tag: HTMLElement; y: number; vy: number; wait: number }
let actors: Actor[] = [];
let modelsReady = false;

function spawn(): void {
  for (const a of actors) { scene.remove(a.ch.root); disposeCharacter(a.ch); a.tag.remove(); }
  const crowd = state.view === 'crowd', ids = crowd ? CROWD : state.view === 'wira' ? ['wira'] : ['sari', 'wira', 'budi'];
  actors = ids.map((id, i) => {
    const wira = id === 'wira', def = NPC_BY_ID[id];
    const ch = wira ? buildCharacter(WIRA_LOOK, true) : buildCharacter({ ...dailyLook(id, def.look, state.day), face: { ...def.look.face, iris: faceStyleFor(def.look).iris } });
    if (wira) { dressWira(ch, DEFAULT_EQUIP); setPart(ch, 'parcel_back', false); setPart(ch, 'parcel_front', false); }
    if (state.model === 'glb' && MODEL_URL[id]) upgradeNow(ch, id, wira);
    const gap = state.view === 'face' ? 0.62 : crowd ? 0.78 : 0.95;
    if (crowd) ch.root.position.set((i % 6 - 2.5) * gap + (i > 5 ? 0.3 : -0.1), 0, i > 5 ? -1.1 : 0.35);
    else ch.root.position.x = (i - (ids.length - 1) / 2) * gap;
    scene.add(ch.root);
    const anim = new Animator(ch.root);
    anim.play(state.dance || state.clip, 0);
    anim.mixer.setTime(crowd ? i * 0.37 : 0);
    const tag = document.createElement('span');
    tag.textContent = wira ? 'Wira' : def.name;
    $('#names').append(tag);
    return { id, name: id, ch, anim, motion: new BodyMotion(ch), tag, y: 0, vy: 0, wait: -1 };
  });
  const tris = actors.reduce((n, a) => n + a.ch.mesh.geometry.getIndex()!.count / 3, 0);
  $('#info').textContent = (crowd ? 'Warga selalu memakai rig prosedural yang sudah dihaluskan. ' : state.model === 'rig' ? 'Rig prosedural: tampil seketika, dipakai sampai .glb selesai dimuat. ' : modelsReady ? '' : 'Memuat model… ')
    + `${Math.round(tris / 1000)} ribu segitiga di layar.`;
  const d = new Date(state.day * 864e5);
  $('#dayinfo').textContent = `${d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}. Topi, hijab, celemek, dan kacamata tetap karena menjadi petunjuk misi.`;
  apply();
}

/** terapkan pilihan panel tanpa membuat ulang karakter */
function apply(): void {
  for (const a of actors) {
    a.anim.play(state.dance || state.clip, 0.25);
    a.ch.face.hold = state.face === 'smile' || (state.dance && state.face === 'auto') ? { eyes: EYES.happy, mouth: MOUTH.smile } : state.face === 'closed' ? { eyes: EYES.closed, mouth: MOUTH.rest } : {};
    a.motion.amount = Number($<HTMLInputElement>('#bounce').value);
  }
  const s = state.style as 'comic' | 'classic';
  setToonStyle(s);
  const r = RAMPS[s];
  setCharacterRamp(state.bands === '2' ? { ...r, deep: r.warm } : r);
  showOutlines(s === 'classic');
  comic.setCharacterInk(Number($<HTMLInputElement>('#contour').value), Number($<HTMLInputElement>('#inner').value));
  for (const i of document.querySelectorAll<HTMLInputElement>('aside input')) i.parentElement!.querySelector('output')!.textContent = Number(i.value).toFixed(1).replace('.', ',');
}

// ---------- panel ----------
for (const [key, opts] of Object.entries(OPTIONS) as [Key, [string, string][]][]) {
  const box = $(`[data-group=${key}]`);
  for (const [value, text] of opts) {
    const b = document.createElement('button');
    b.textContent = text;
    b.setAttribute('aria-pressed', String(state[key] === value));
    b.onclick = () => {
      state[key] = value;
      // gerak biasa dan joget saling menggantikan
      if (key === 'clip') state.dance = '';
      if (key === 'dance') state.clip = 'Idle';
      for (const k of key === 'clip' || key === 'dance' ? ['clip', 'dance'] as const : [key])
        $(`[data-group=${k}]`).querySelectorAll('button').forEach((o, i) => o.setAttribute('aria-pressed', String(OPTIONS[k][i][0] === state[k] && !(k === 'clip' && state.dance))));
      if (key === 'view') { yaw = 0.25; pitch = 0.06; zoom = 1; }
      if (key === 'view' || key === 'model') spawn(); else apply();
    };
    box.append(b);
  }
}
for (const i of document.querySelectorAll('aside input')) i.addEventListener('input', apply);
$('#day').onclick = () => {
  state.day++;
  if (state.view !== 'crowd') $<HTMLButtonElement>('[data-group=view]').querySelectorAll('button')[3].click(); else spawn();
};
for (const b of document.querySelectorAll<HTMLElement>('[data-hop]')) b.onclick = () => actors.forEach((a, i) => { if (a.y === 0) { a.wait = i * 0.07; a.vy = Number(b.dataset.hop); } });

// ---------- kamera ----------
let yaw = 0.25, pitch = 0.06, zoom = 1;
const touches = new Map<number, PointerEvent>();
canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, e); };
canvas.onpointerup = canvas.onpointercancel = (e) => touches.delete(e.pointerId);
canvas.onpointermove = (e) => {
  const p = touches.get(e.pointerId);
  if (!p) return;
  if (touches.size === 1) { yaw -= (e.clientX - p.clientX) * 0.008; pitch = THREE.MathUtils.clamp(pitch + (e.clientY - p.clientY) * 0.005, -0.05, 0.9); } else {
    const o = [...touches.values()].find((q) => q.pointerId !== e.pointerId)!;
    zoom = THREE.MathUtils.clamp(zoom * Math.hypot(p.clientX - o.clientX, p.clientY - o.clientY) / Math.max(1, Math.hypot(e.clientX - o.clientX, e.clientY - o.clientY)), 0.4, 1.8);
  }
  touches.set(e.pointerId, e);
};
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.4, 1.8); }, { passive: false });
const resize = () => {
  const { clientWidth: W, clientHeight: H } = stage, dpr = Math.min(2, devicePixelRatio);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  comic.setSize(W, H, dpr);
  cam.aspect = W / H;
  cam.updateProjectionMatrix();
};
const ro = new ResizeObserver(resize);
ro.observe(stage);

// ---------- loop ----------
const v = new THREE.Vector3();
let last = performance.now(), follow = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  follow += (actors.reduce((n, a) => n + a.y, 0) / actors.length * 0.8 - follow) * Math.min(1, dt * 10); // kamera ikut naik saat melompat
  const face = state.view === 'face', ty = (Number((window as unknown as { lookY?: number }).lookY) || (face ? 1.56 : 0.98)) + follow;
  // tinggi & lebar yang harus muat di layar menentukan jarak kamera
  const wide = face ? 1.75 : state.view === 'crowd' ? 5.3 : state.view === 'wira' ? 1.5 : 2.7, tall = face ? 0.78 : state.view === 'wira' ? 2.25 : 2.6, t = Math.tan((cam.fov * Math.PI) / 360) * 2;
  const dist = Math.max(tall / t, wide / (t * cam.aspect)) * zoom;
  cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist + (face ? 0 : 0.25), Math.cos(yaw) * Math.cos(pitch) * dist);
  cam.lookAt(0, ty, 0);
  cam.updateMatrixWorld();
  const { clientWidth: W, clientHeight: H } = stage;
  for (const a of actors) {
    if (a.wait >= 0 && (a.wait -= dt) < 0) { a.y = 0.001; a.anim.play('Jump', 0.1, true); }
    if (a.y > 0) {
      a.y += a.vy * dt;
      a.vy -= 13 * dt;
      if (a.y <= 0) { a.y = 0; a.anim.play(state.dance || state.clip, 0.15); }
    }
    a.ch.root.position.y = a.y;
    a.anim.update(dt);
    a.motion.update(dt, a.y === 0);
    a.ch.face.near(true);
    a.ch.face.update(dt, state.face === 'talk');
    v.copy(a.ch.root.position).setY(face ? 1.3 : -0.06).project(cam);
    a.tag.style.left = `${(v.x + 1) / 2 * W}px`;
    a.tag.style.top = `${(1 - v.y) / 2 * H}px`;
    a.tag.hidden = state.view === 'crowd' || a.y > 0;
  }
  if (state.style === 'comic') comic.render(); else renderer.render(scene, cam);
  (window as unknown as { ready: boolean }).ready = modelsReady;
}
// pemeriksaan otomatis: putar kamera langsung
(window as unknown as Record<string, unknown>).__cam = (y: number, z: number, look: number) => { yaw = y; zoom = z; (window as unknown as { lookY: number }).lookY = look; };
spawn();
renderer.setAnimationLoop(frame);
void Promise.all(Object.keys(MODEL_URL).map(loadModel)).then(() => { modelsReady = true; if (state.view !== 'crowd') spawn(); });
