// Lembar karakter dari model game (bukan gambar): npm run dev → /dev/lembar.html
// ?v=front,detail,side,back,run memilih tampilan; ?s=comic untuk gaya Kartun; ?hat= ?bag= ?jacket= ?shoes= memakai id barang
import * as THREE from 'three';
import { Animator, buildCharacter } from '../src/engine/character';
import { applyCine, cine, loadCine } from '../src/engine/cine';
import { CinePipeline } from '../src/engine/cinepass';
import { curve, setToonStyle } from '../src/engine/materials';
import { upgradeCharacter } from '../src/engine/models';
import { DEFAULT_EQUIP, type ItemSlot } from '../src/game/data/items';
import { WIRA_LOOK, dressWira, setPart } from '../src/game/outfit';

const q = new URLSearchParams(location.search), views = (q.get('v') ?? 'front,detail,side,back,run').split(',');
const canvas = document.querySelector('canvas')!, W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.autoClear = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#e9dcc8').multiplyScalar(1.25);
scene.add(new THREE.HemisphereLight('#dfe9f5', '#a8927a', 2.6));
const sun = new THREE.DirectionalLight('#ffe9cc', 4.2); sun.position.set(2.2, 4, 3.4); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0009;
Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -1 }); scene.add(sun);
const rimL = new THREE.DirectionalLight('#cfe2ff', 1.6); rimL.position.set(-3, 3, -3); scene.add(rimL);
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.ShadowMaterial({ opacity: 0.22 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const comic = q.get('s') === 'comic';
curve.uCurvature.value = 0; setToonStyle('comic'); applyCine(!comic);
const cam = new THREE.PerspectiveCamera(20, 1, 0.25, 60);

const ch = buildCharacter(WIRA_LOOK, true), equip: Record<ItemSlot, string> = { ...DEFAULT_EQUIP };
for (const k of ['hat', 'bag', 'jacket', 'shoes'] as ItemSlot[]) if (q.get(k)) equip[k] = q.get(k)!;
dressWira(ch, equip); setPart(ch, 'parcel_back', false); setPart(ch, 'parcel_front', false);
ch.outline.visible = comic; scene.add(ch.root); ch.face.near(true);
const anim = new Animator(ch.root);
await Promise.all([loadCine(false), upgradeCharacter(ch, 'wira', true), document.fonts.ready]);
ch.face.near(true); cine.uBake.value = 0; dressWira(ch, equip); ch.face.hold = { eyes: q.has('smile') ? 3 : 0, mouth: q.has('smile') ? 3 : 0 };
const film = new CinePipeline(renderer, scene, cam); film.dof = false; film.exposure = 1.0;

const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d')!;
g.fillStyle = '#efe6d8'; g.fillRect(0, 0, W, H);
const shot = (v: string, x: number, y: number, w: number, h: number) => {
  anim.play(v === 'run' ? 'Run' : 'Idle', 0.01); anim.update(0.02); anim.update(v === 'run' ? Number(q.get('t') ?? 0.12) : 0.4); ch.face.update(0.016);
  ch.root.rotation.y = v === 'side' ? -Math.PI / 2 : v === 'back' ? Math.PI : v === 'detail' ? 0.38 : v === 'run' ? 0.55 : 0.12;
  const d = v === 'detail', at = new THREE.Vector3(0, d ? 1.55 : 0.88, 0), half = d ? 0.27 : 1.0;
  cam.aspect = w / h; cam.position.set(0, d ? 1.6 : 1.1, half / Math.tan(THREE.MathUtils.degToRad(10)) * Math.max(1, (d ? 1.15 : 0.55) / cam.aspect)); cam.lookAt(at); cam.updateProjectionMatrix();
  renderer.setSize(w, h, false); film.setSize(w, h, 1, true);
  for (let i = 0; i < 2; i++) if (comic) renderer.render(scene, cam); else film.render(0.016, 1);
  g.drawImage(canvas, x, y, w, h);
};
if (views.length === 1) shot(views[0], 0, 0, W, H);
else { shot('front', 0, 0, W * 0.4 | 0, H); shot('detail', W * 0.4 | 0, 0, W * 0.6 | 0, H * 0.45 | 0); ['side', 'back', 'run'].forEach((v, i) => shot(v, (W * (0.4 + i * 0.2)) | 0, H * 0.45 | 0, W * 0.2 | 0, H * 0.55 | 0)); }
renderer.setSize(W, H, false); canvas.replaceWith(out); (window as unknown as { siap: boolean }).siap = true;
