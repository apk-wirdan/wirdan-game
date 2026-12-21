// Halaman pengembangan: pratinjau karakter anime dari depan (tidak ikut build).
import * as THREE from 'three';
import { buildCharacter, Animator, type Look } from '../src/engine/character';
import { setToonStyle, sharedMaterials } from '../src/engine/materials';
import { NPCS } from '../src/game/data/npcs';
import { ComicPipeline } from '../src/engine/comic';

const params = new URLSearchParams(location.search);
const ids = (params.get('ids') ?? 'sari,budi,maya,rizky,putu,darmo').split(',');
const dist = Number(params.get('d') ?? 4.2);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#c2f1e8');
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.25, 100);
cam.position.set(0, 1.35, dist);
cam.lookAt(0, Number(params.get('ly') ?? 1.1), 0);
scene.add(new THREE.HemisphereLight('#c4dcea', '#d8cfbd', 1.75));
const sun = new THREE.DirectionalLight('#fff3df', 1.9);
sun.position.set(2, 4, 3);
scene.add(sun);
setToonStyle('comic');
sharedMaterials.outline.visible = params.get('comic') === '0';
const wira: Look = {
  skin: '#eec39a', hair: '#1d1a22', hairStyle: 'shaggy', top: '#d9562b', topStyle: 'hoodie', trim: '#f1ece0',
  bottom: '#26262c', shoes: '#e9b824', shoeStyle: 'hightop', cuffs: true, headphones: '#ecebe6',
  face: { iris: '#3b2a24', calm: true }, headScale: 0.9, bag: { type: 'backpack', color: '#2f3136' },
};
const looks = ids.map((id) => (id === 'wira' ? wira : NPCS.find((n) => n.id === id)!.look));
const anims: Animator[] = [];
const rys = (params.get('rys') ?? '').split(',').filter(Boolean).map(Number);
looks.forEach((l, i) => {
  const c = buildCharacter(l);
  c.root.position.x = (i - (looks.length - 1) / 2) * Number(params.get('gap') ?? 0.75);
  c.root.rotation.y = rys[i] ?? Number(params.get('ry') ?? 0);
  scene.add(c.root);
  const a = new Animator(c.root); a.play('Idle', 0); anims.push(a);
});
const comic = new ComicPipeline(renderer, scene, cam);
comic.setSize(innerWidth, innerHeight, 1);
const useComic = params.get('comic') !== '0';
renderer.setAnimationLoop(() => {
  anims.forEach((a) => a.update(1 / 60));
  if (useComic) comic.render(); else renderer.render(scene, cam);
});
