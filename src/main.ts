import { DANCES } from './engine/dance';
import './style.css';
import * as THREE from 'three';
import { buildCity } from './world/city';
import { createSky, createClouds } from './world/environment';
import { PhysicsWorld, CapsuleController } from './engine/physics';
import { Input } from './engine/input';
import { buildCharacter, Animator } from './engine/character';
import { upgradeCharacter } from './engine/models';
import { BodyMotion } from './engine/motion';
import { curve, time, showOutlines, setToonStyle } from './engine/materials';
import { ComicPipeline } from './engine/comic';
import { CinePipeline } from './engine/cinepass';
import { PlanarReflection } from './engine/reflection';
import { applyCine, cine, loadCine } from './engine/cine';
import { RigLayer } from './engine/rig';
import { Sprites } from './world/sprites';
import { waters } from './world/environment';
import { LAKE } from './world/garden';
import { audio } from './engine/audio';
import { voice } from './engine/voice';
import { Hud, ICON, esc } from './ui/hud';
import { NpcActor, spawnNpcs, upgradeNpcs } from './game/npcs';
import { Game, type PlayerApi } from './game/game';
import { saves, newSave, type SaveState } from './game/state';
import { WIRA_LOOK, dressWira } from './game/outfit';
import { MISSIONS } from './game/data/missions';
import { Traffic } from './game/traffic';
import { watchGpu } from './ui/gpuLost';
import { BUILD, ScreenGuard } from './ui/diag';
import { Driving } from './game/driving';
import { levelName } from './world/officeMap';
import { Underground } from './game/underground';
import { NO_RIDE, SeaWorld } from './game/seaworld';
import { SEA_Y } from './world/seaMap';
import { Predators } from './game/predators';
import { SkiRun } from './game/ski';
import { makeSkis } from './world/snow';
import { SNOW_WATER, lakeDist, riverDist2, snowHeight } from './world/snowMap';
import { setMatteShift } from './world/matte';
import type { Ride, RideRun } from './world/funfair';
import { NetClient } from './net/client';
import { logout } from './net/account';
import { Remotes, holdOn, label, riderPose, sitOn, type Mount } from './game/remotes';
import { VEHICLE_BY_ID, type VehicleDef } from './game/data/vehicles';
import { CROSSINGS, onCrossing } from './world/crossings';
import { INVITE_MS } from './net/protocol';
import { MISSION_BY_ID } from './game/data/missions';
import { ZONES, isUnder, layerAt, zoneAt } from './world/zones';
import { GATES, TUNNEL_Y, openAt } from './world/tunnelMap';
import { ChatBox } from './ui/chat';
import { autoFullscreen, needsHomeScreen } from './ui/fullscreen';
import { mountStylePicker } from './ui/stylePicker';
import { wearStyle, type Style } from './game/data/styles';
import { REPORT_REASONS, type ReportReason } from './net/protocol';
import { isMuted, mute, mutedPlayers, unmute } from './ui/muted';
import { deleteAccount, profileForm, requireAccount, type Account } from './ui/login';

async function boot(hotData: unknown) {
  const stopAutoFullscreen = autoFullscreen();
  const app = document.getElementById('app')!;
  const loading = document.getElementById('loading');
  try { await Promise.race([document.fonts.load('700 40px Kalam'), new Promise((r) => setTimeout(r, 2500))]); } catch { /* abaikan */ }
  await document.fonts.load('20px "Patrick Hand"').catch(() => {});

  // ---------- simpanan ----------
  const hotSave = (hotData as { save?: SaveState } | null)?.save ?? null;
  window.claude?.hot?.snapshot(() => ({ save: saves.state }));

  // ---------- renderer & scene ----------
  const canvas = document.createElement('canvas');
  canvas.id = 'game';
  canvas.tabIndex = 0;
  app.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const gpuNote = watchGpu(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color('#bfeaf2');
  scene.fog = new THREE.Fog(fogColor, 70, 300);
  scene.background = fogColor;
  const camera = new THREE.PerspectiveCamera(55, 1, 0.25, 900);

  const hemi = new THREE.HemisphereLight('#d6f1ff', '#e8d6b4', 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
  sun.castShadow = true;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -34;
  sun.shadow.camera.right = sun.shadow.camera.top = 34;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.09;
  scene.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(32, 55, -40);

  const sky = createSky();
  scene.add(sky);
  const clouds = createClouds();
  scene.add(clouds);

  const city = buildCity();
  scene.add(city.group);
  const world = new PhysicsWorld(city.collider);

  const comic = new ComicPipeline(renderer, scene, camera);
  const skyU = (sky.material as THREE.ShaderMaterial).uniforms;
  const film = new CinePipeline(renderer, scene, camera), mirror = new PlanarReflection(), sprites = new Sprites();
  scene.add(sprites.mesh);
  camera.layers.enable(1); // tanda misi
  let cineOn = false;
  let comicOn = false;
  let cave: Underground | null = null;
  let sea: SeaWorld | null = null;
  /** kelengkungan dunia saat pemain berada di permukaan tanah */
  let baseCurve = curve.uCurvature.value;
  const applyStyle = () => {
    const st = saves.state.settings;
    cineOn = st.style === 'cine';
    comicOn = st.style === 'comic';
    applyCine(cineOn);
    setToonStyle(comicOn ? 'comic' : 'classic');
    showOutlines(!comicOn && !cineOn);           // garis tinta diganti pass post-processing
    clouds.visible = !comicOn && !cineOn;                           // awan dilukis di shader langit
    skyU.uComic.value = comicOn ? 1 : 0;
    skyU.uTop.value.set(comicOn ? '#5ccfd0' : '#3d9ee0');
    skyU.uHorizon.value.set(comicOn ? '#c2f1e8' : '#bfeaf2');
    fogColor.set(comicOn ? '#c8efe6' : '#bfeaf2');
    (scene.fog as THREE.Fog).color.copy(fogColor);
    scene.background = fogColor;
    (scene.fog as THREE.Fog).near = comicOn ? 90 : 70;
    (scene.fog as THREE.Fog).far = comicOn ? 340 : 300;
    hemi.color.set(comicOn ? '#c4dcea' : '#d6f1ff');
    hemi.groundColor.set(comicOn ? '#d8cfbd' : '#e8d6b4');
    hemi.intensity = comicOn ? 1.75 : 1.35;
    sun.color.set(comicOn ? '#fff3df' : '#fff1d6');
    sun.intensity = comicOn ? 1.9 : 2.6;
    baseCurve = comicOn ? 0.0017 : 0.0011;
    camera.far = 900;
    if (cineOn) {
      const high = st.quality === 'high';
      void loadCine(!high);
      void city.grass.load();
      city.grass.range = high ? 46 : 26;
      fogColor.setRGB(0.735, 0.815, 0.865, THREE.SRGBColorSpace).multiplyScalar(1.3); // warna kabut = kabut pada matte painting
      const f = scene.fog as THREE.Fog; f.color.copy(fogColor); f.near = 55; f.far = 520;
      hemi.color.set('#b9d4f5'); hemi.groundColor.set('#8d7f68'); hemi.intensity = 2.5;
      sun.color.set('#ffe2b8'); sun.intensity = 4.8;
      baseCurve = 0.0004;
      camera.far = 1800;
      film.dof = st.dof; film.ao = high; film.setTaps(high ? 40 : 18);
    }
    curve.uCurvature.value = baseCurve;
    resize();
    sea?.rebase();
    if (cave?.under) cave.sync(true);
  };
  /** air terdekat yang perlu pantulan sungguhan, atau null bila tidak ada */
  const waterNear = (reach: number): number | null => {
    const { x, y, z } = curve.uCurveCenter.value;
    if (cave?.under || (sea?.k ?? 0) > 0) return null;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.rx + 16) return -0.55;
    if (Math.hypot(x + 18, z + 74) < 24) return -0.5;
    if (x < -156) return Math.min(lakeDist(x, z), riverDist2(x, z)) < reach + Math.max(0, y - 4) * 3 ? SNOW_WATER : null;
    const canal = Math.max(0, Math.abs(z + 46) - 4), river = z < -46 ? Math.abs(x + 92) : 99, west = z < -100 || z > 68 ? 160 + x : 99;
    return Math.min(canal, river, 68 - z, 160 - x, z + 101, Math.max(0, west)) < reach + Math.max(0, y - 4) * 3 ? -1.5 : null;
  };
  let frameDt = 0.016, talkingNow = false;
  const drawCine = () => {
    const high = saves.state.settings.quality === 'high', out = cave?.under ? 0 : 1 - (sea?.k ?? 0);
    cine.uOutdoor.value = out;
    cine.uParallax.value = high ? 1 : 0;
    film.dark = out < 0.5;
    film.exposure = cave?.under ? 2 : out < 0.5 ? 1.5 : 1.12;
    if (cave?.under) hemi.intensity = 2.4; // cahaya isian: tanpa ini, di luar jangkauan lilin gelap total
    film.blur = talkingNow ? 1 : started ? 0.2 : 0.35;
    film.focus = started ? camera.position.distanceTo(camTarget) : 36;
    mirror.render(renderer, scene, camera, waterNear(high ? 60 : 26), [...waters, sprites.mesh, city.grass.group], high ? 1 : 2);
    film.render(frameDt, time.value);
  };
  const draw = () => {
    if (cineOn) drawCine(); else if (comicOn) comic.render(); else renderer.render(scene, camera);
    if (!remotes.players.size && !rideTag.visible) return;
    renderer.autoClear = false;
    renderer.render(remotes.labels, camera);
    renderer.autoClear = true;
  };

  function talkKey(): string { return saves.state.settings.keys === 'wasd' ? 'E' : 'F'; }
  function keysText(): string {
    return saves.state.settings.keys === 'wasd'
      ? 'WASD/panah = jalan · Shift = lari · Spasi = lompat · E = bicara · G = kendaraan · J = joget · seret mouse = kamera'
      : 'Panah = jalan · A/D = putar kamera (160° saat jalan, 360° saat diam) · V = lihat depan Wira · S/E = kamera turun/naik · F = bicara · Shift = lari · Spasi = lompat · G = kendaraan · J = joget';
  }
  const applyKeys = () => {
    input.scheme = saves.state.settings.keys === 'wasd' ? 'wasd' : 'asde';
    hud.setKeysHelp(talkKey());
  };
  const applyQuality = () => {
    applyKeys();
    const high = saves.state.settings.quality === 'high';
    const cartoon = saves.state.settings.style !== 'classic', film3 = saves.state.settings.style === 'cine';
    renderer.setPixelRatio(Math.min(devicePixelRatio, high ? (film3 ? 1.5 : cartoon ? 1.75 : 2) : (cartoon ? 1 : 1.25)));
    applyStyle();
    sun.castShadow = high || film3;
    sun.shadow.mapSize.setScalar(high ? (film3 ? 4096 : 2048) : 1024);
    sun.shadow.bias = film3 ? -0.0009 : -0.0004;
    sun.shadow.radius = film3 ? 2.2 : 1;
    sun.shadow.intensity = film3 ? 0.94 : 1;
    sun.shadow.map?.dispose();
    sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
    audio.setMusic(saves.state.settings.music);
    document.getElementById('btn-music')?.classList.toggle('off', !saves.state.settings.music);
  };
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    comic.setSize(comicOn ? innerWidth : 1, comicOn ? innerHeight : 1, renderer.getPixelRatio());
    film.setSize(innerWidth, innerHeight, renderer.getPixelRatio(), cineOn);
    const px = cineOn ? renderer.getPixelRatio() * (saves.state.settings.quality === 'high' ? 0.55 : 0.34) : 0;
    mirror.setSize(innerWidth * px, innerHeight * px);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = innerWidth < innerHeight ? (comicOn ? 80 : cineOn ? 72 : 68) : (comicOn ? 66 : cineOn ? 52 : 55);
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  // ---------- dunia bersama ----------
  const remotes = new Remotes(scene);
  const net = new NetClient(() => {
    // saat mengemudi yang dikirim titik roda di jalan, bukan posisi duduk Wira
    const m = saves.state.tracked, p = driving.active ? body.position : wira.root.position;
    return { x: p.x, y: driving.active ? body.feetY : p.y, z: p.z, r: facing, a: anim.current, outfit: outfitNow(), mission: m, step: m ? saves.state.missions[m]?.step ?? 0 : 0 };
  });

  // ---------- Wira ----------
  const wira = buildCharacter(WIRA_LOOK, true);
  scene.add(wira.root);
  const anim = new Animator(wira.root);
  const motion = new BodyMotion(wira);
  const rig = new RigLayer(wira, anim, (x, z, from) => world.groundAt(x, z, from)), eyeAt = new THREE.Vector3();
  anim.play('Idle', 0);
  const body = new CapsuleController(world);
  /** posisi tersimpan, atau alun-alun (sedikit acak agar pemain baru tidak bertumpuk) */
  const placePlayer = () => {
    const [x, y, z] = saves.state.pos ?? [-15 + Math.random() * 3, 0.5, -6 + Math.random() * 2];
    body.position.set(x, y + 0.3, z);
    // simpanan dari denah trowongan yang lama bisa berada di dalam batu: mulai dari ruang gerbang
    if (isUnder(y) && !openAt(x, z)) body.position.set(GATES.west.room.x, TUNNEL_Y + 0.35, GATES.west.room.z);
    const safe = SeaWorld.rescue(x, y, z);
    if (safe) body.position.set(...safe);
    body.lastSafe.copy(body.position);
  };
  placePlayer();
  let facing = Math.PI;
  let giveTimer = 0;
  let talkTimer = 0;
  let carrying = 0;
  const setBone = (name: string, on: boolean) => wira.bones[name]?.scale.setScalar(on ? 1 : 0.0001);
  const roads = city.map.filter((r) => r.kind === 'road' || r.kind === 'water');
  const driving = new Driving(scene, world, body, (x, z) => Math.hypot(x, z) < 17 || x < -148 || NO_RIDE(x, z)
    || roads.some((r) => x > r.x0 - 1.8 && x < r.x1 + 1.8 && z > r.z0 - 1.8 && z < r.z1 + 1.8)
    || CROSSINGS.some((c) => onCrossing(c, x, z, 4, 2.5))
    || Object.values(npcs).some((n) => Math.hypot(n.pos.x - x, n.pos.z - z) < 3));
  /** papan nama di atas kendaraan sendiri yang terparkir */
  let rideTag = label('🚗 Kendaraanmu', false);
  rideTag.visible = false;
  remotes.labels.add(rideTag);
  const parkedToast = (def: VehicleDef, first: boolean) => {
    const p = driving.parkedAt!, m = Math.round(Math.hypot(p.pos.x - body.position.x, p.pos.z - body.position.z));
    camYaw = Math.atan2(body.position.x - p.pos.x, body.position.z - p.pos.z) + 0.4; // kamera menoleh ke kendaraannya, sedikit menyamping supaya tidak tertutup Wira
    input.lastCamInput = performance.now();
    hud.toast(`${first ? '🎉' : '🚗'} <b>${def.name}</b> is parked here! <span class="opacity-70">Diparkir ${m} m darimu. Dekati, lalu tekan ${input.isTouch ? '✋' : talkKey()}.</span>`, 7000);
  };
  driving.onParked = (def) => parkedToast(def, false);
  /** sedang menumpang di kendaraan pemain lain */
  let onto: { id: string; name: string; seat: number } | null = null;
  const leaveSeat = (tell: boolean) => {
    if (!onto) return;
    const m = remotes.players.get(onto.id)?.mount;
    if (tell) net.alight();
    if (m) {
      body.position.set(m.group.position.x, m.group.position.y + body.radius, m.group.position.z);
      driving.stepAside(m.def, m.group.rotation.y, onto.seat % 2 ? 1 : -1);
    }
    onto = null;
    body.velocity.set(0, 0, 0);
    wira.root.rotation.set(0, facing, 0);
    speedNow = 0;
  };
  const invite = () => {
    if (!driving.active) return;
    if (!net.invite()) hud.toast('Belum tersambung ke server. <span class="opacity-70">Mengajak pemain lain perlu sambungan internet.</span>', 3500);
  };
  /** pakaian + kendaraan yang sedang dikemudikan; dilihat pemain lain */
  function outfitNow() { return { ...saves.state.equipped, ride: driving.def?.id ?? '' }; }
  const getOff = (store = false) => {
    driving.dismount(store);
    wira.root.rotation.set(0, facing, 0);
    net.outfit(outfitNow());
    speedNow = 0;
  };
  const toggleVehicle = () => {
    if (riding || skiing || under.locked || giveTimer > 0) return;
    if (body.position.x < -152) { audio.sfx('wrong'); hud.toast('No vehicles in the snow! <span class="opacity-70">Di Pegunungan Salju hanya berjalan kaki, naik gondola, perahu, atau ski.</span>', 3500); return; }
    if (onto) { hud.toast(`Kamu penumpang ${esc(onto.name)}. <span class="opacity-70">Hanya pemilik yang bisa mengemudi. Turun dulu untuk memakai kendaraanmu.</span>`, 3500); return; }
    if (driving.active) { if (Math.abs(driving.speed) > 4) { hud.toast('Slow down first! <span class="opacity-70">Pelankan dulu sebelum turun.</span>'); return; } getOff(); audio.sfx('click'); return; }
    const why = driving.mount(facing);
    if (why) { audio.sfx('wrong'); hud.toast(why, 3500); return; }
    net.outfit(outfitNow());
    frontView = false;
    camYaw = facing + Math.PI;
    input.lastCamInput = 0;
    audio.sfx('ride');
    const how = input.isTouch ? 'joystick atas = gas, bawah = rem/mundur, samping = belok' : 'panah atas = gas, bawah = rem/mundur, kiri/kanan = belok, Shift = ngebut, Spasi = klakson';
    hud.toast(`${driving.def!.kind === 'moto' ? '🛵' : '🚗'} <b>${driving.def!.name}</b> <span class="opacity-70">${how}. Jalan di lajur kiri, ya! Tekan 👥${input.isTouch ? '' : ' (H)'} untuk mengajak pemain di dekatmu.</span>`, 7000);
  };
  let riding: { ride: Ride; run: RideRun } | null = null;
  /** sedang meluncur dengan papan ski */
  let skiing: SkiRun | null = null;
  const skis = makeSkis();
  skis.visible = false;
  wira.root.add(skis);
  const stopSki = () => {
    if (!skiing) return;
    body.position.set(skiing.pos.x, snowHeight(skiing.pos.x, skiing.pos.z) + body.radius + 0.05, skiing.pos.z);
    body.velocity.set(0, 0, 0);
    body.lastSafe.copy(body.position);
    skiing.dispose();
    skiing = null;
    skis.visible = false;
    speedNow = 0;
    wira.root.rotation.set(0, facing, 0);
  };
  const player: PlayerApi = {
    position: body.position,
    give() { giveTimer = 1.15; wira.face.smile(1.8); anim.play('Interact', 0.15, true); },
    talk() { talkTimer = 1.6; },
    setCarrying(n) { carrying = n; },
    teleport(x, z) { body.position.set(x, world.groundAt(x, z) + 0.35, z); body.velocity.set(0, 0, 0); },
    feetY: () => body.feetY,
    restPos() { const p = riding ? riding.run.exit : body.position; return [p.x, riding ? p.y : body.feetY + 0.3, p.z]; },
    applyLook() { dressWira(wira, saves.state.equipped); net.outfit(outfitNow()); },
    vehicleChanged(bought) {
      if (driving.active) getOff(true);
      const def = VEHICLE_BY_ID[saves.state.vehicle ?? ''];
      if (!def) return;
      if (driving.bring(facing)) parkedToast(def, bought);
      else hud.toast(`${bought ? '🎉' : '🚗'} <b>${def.name}</b> is yours! <span class="opacity-70">Kendaraanmu menunggu di luar. Keluar ke tempat terbuka, nanti muncul di dekatmu.</span>`, 7000);
    },
    parkedAt() { const p = driving.parkedAt; return p && { x: p.pos.x, z: p.pos.z }; },
  };
  player.applyLook();

  // ---------- NPC, HUD, game ----------
  const npcs = spawnNpcs(scene, world, city);
  const traffic = new Traffic();
  scene.add(traffic.group);
  let speedNow = 0;
  let slideT = 0;
  let honkToastAt = -1e9;
  const playHonks = (events: ReturnType<Traffic['update']>) => {
    for (const h of events) {
      if (h.dist < 45) audio.sfx(h.kind === 'moto' ? 'beep' : 'honk', Math.max(0.15, 1 - h.dist / 45));
      if (h.dist < 12 && !driving.active && performance.now() - honkToastAt > 9000) {
        honkToastAt = performance.now();
        hud.toast(`${h.kind === 'moto' ? '🛵' : '🚗'} “<b>${h.line[1]}</b>” <span class="opacity-70">— Awas! Jangan berdiri di tengah jalan.</span>`, 3500);
      }
    }
  };
  const hud = new Hud(app);
  const game = new Game(hud, npcs, player, city, scene);
  const input = new Input(canvas, document.getElementById('joy-base')!, document.getElementById('joy-knob')!);
  hud.setTouch(input.isTouch);
  hud.onLine = (who, text) => voice.say(who, text);
  NpcActor.speaking = () => !!voice.mouth && voice.mouth !== 'Wira';
  hud.onSpeak = (text, seed) => void voice.speak(text, seed);
  hud.onUiClick = () => audio.sfx('click');
  if (innerWidth < 700 || innerHeight < 480) hud.toggleChecklist(false);

  // ---------- multipemain ----------
  let account: Account | null = null;
  const chat = new ChatBox(document.getElementById('hud')!, () => net.id);
  chat.onSend = (text) => net.chat(text);
  chat.onFocus = () => input.releaseKeys();
  chat.onBlur = () => canvas.focus();
  chat.onPlayers = () => openPanel(showPlayers);
  chat.onPlayer = (id, name) => openPanel(() => showPlayer(id, name));
  chat.hidden = isMuted;
  if (innerWidth < 700) chat.toggle(false);
  const updateCount = () => chat.setCount(remotes.players.size + (net.status === 'online' ? 1 : 0));

  function showPlayers() {
    const row = (name: string, { x, y, z }: THREE.Vector3, mission: string | null, me = false, id = '') => {
      const m = mission ? MISSION_BY_ID[mission] : null;
      return `<div class="card mb-2 flex justify-between gap-3 flex-wrap"><b>${esc(name)}${me ? ' (kamu)' : ''}</b>
        <span class="text-[16px]">📍 ${ZONES[zoneAt(x, z, y)].nameId} · 🎯 ${m ? esc(m.title) : '—'}</span>${me ? '' : `<button class="mini" data-player="${esc(id)}" data-name="${esc(name)}">${isMuted(id) ? '🔇 Diblokir' : '🚩 Lapor / blokir'}</button>`}</div>`;
    };
    hud.modal(`<div class="flex justify-between items-start gap-2 mb-3"><h2>Pemain online</h2><button class="ink-btn" data-close>Close ✕</button></div>
      ${account ? row(account.profile.name, body.position, saves.state.tracked, true) : ''}
      ${[...remotes.players.values()].map((p) => row(p.info.name, p.pos, p.mission, false, p.info.id)).join('')}
      ${mutedPlayers().some(([id]) => !remotes.players.has(id)) ? `<h3 class="mt-3 mb-2">Diblokir (sedang tidak online)</h3>${mutedPlayers().filter(([id]) => !remotes.players.has(id)).map(([id, name]) => `<div class="card mb-2 flex justify-between gap-3"><b>${esc(name)}</b><button class="mini" data-player="${esc(id)}" data-name="${esc(name)}">Buka blokir</button></div>`).join('')}` : ''}`,
    (t) => { const b = t.closest<HTMLElement>('[data-player]'); if (b) showPlayer(b.dataset.player!, b.dataset.name!); });
  }

  /** laporkan pemain ke admin, atau sembunyikan chat-nya */
  function showPlayer(id: string, name: string) {
    hud.modal(`<div class="flex justify-between items-start gap-2 mb-3"><h2>${esc(name)}</h2><button class="ink-btn" data-close>Close ✕</button></div>
      <div class="mb-2">Laporkan ke admin karena:</div>
      <div class="flex flex-col gap-2">${Object.entries(REPORT_REASONS).map(([k, v]) => `<button class="mini" data-report="${k}">🚩 ${v}</button>`).join('')}
      <button class="ink-btn text-center mt-2" data-mute>${isMuted(id) ? 'Buka blokir' : '🔇 Blokir (sembunyikan chat-nya)'}</button></div>`,
    (t, close) => {
      const reason = t.closest<HTMLElement>('[data-report]')?.dataset.report as ReportReason | undefined;
      if (reason) {
        if (!net.report(id, reason)) hud.toast('Belum tersambung ke server. Laporan belum terkirim.', 4000);
        close();
      } else if (t.closest('[data-mute]')) {
        if (isMuted(id)) { unmute(id); hud.toast(`Blokir ${esc(name)} dibuka.`, 3000); }
        else { mute(id, name); chat.forget(id); hud.toast(`${esc(name)} diblokir. Chat-nya tidak akan tampil lagi.`, 3000); }
        close();
      }
    });
  }

  net.onMessage = (m) => {
    switch (m.t) {
      case 'welcome':
        remotes.clear();
        m.players.forEach((p) => remotes.add(p));
        chat.history(m.chat);
        break;
      case 'join': remotes.add(m.player); chat.system(`${m.player.name} masuk ke kota.`); break;
      case 'leave': { if (onto?.id === m.id) leaveSeat(false); const p = remotes.remove(m.id); if (p) chat.system(`${p.info.name} keluar.`); break; }
      case 'moves': for (const row of m.rows) remotes.players.get(row[0])?.move(row); break;
      case 'outfit': remotes.players.get(m.id)?.dress(m.outfit); break;
      case 'mission': { const p = remotes.players.get(m.id); if (p) p.mission = m.mission; break; }
      case 'invite': {
        if (isMuted(m.id) || driving.active || onto || riding || skiing || under.under || aqua.k > 0) break;
        const v = VEHICLE_BY_ID[m.ride];
        if (!v) break;
        audio.sfx('voice');
        hud.setInvite(`${v.kind === 'moto' ? '🛵' : '🚗'} <b>${esc(m.name)}</b> invites you for a ride!<br><span class="opacity-70">Mengajakmu menumpang ${esc(v.nameId)}.</span>`, INVITE_MS, (yes) => {
          if (!yes) return;
          if (riding || skiing || under.under || driving.active || game.busy) { hud.toast('Selesaikan dulu kegiatanmu, lalu minta diajak lagi.', 3000); return; }
          net.board(m.id);
        });
        break;
      }
      case 'invited':
        hud.toast(m.full ? 'Your vehicle is full. <span class="opacity-70">Kendaraanmu sudah penuh.</span>' : m.n ? `👥 Ajakan dikirim ke ${m.n} pemain. <span class="opacity-70">Tunggu mereka menekan “Naik”.</span>` : 'Nobody is near. <span class="opacity-70">Belum ada pemain dalam jarak 12 m. Berhentilah di dekat mereka.</span>', 3500);
        break;
      case 'seat': {
        const p = remotes.players.get(m.id);
        if (p) { p.on = m.on; p.seat = m.seat; }
        if (m.id === net.id) {
          const owner = m.on ? remotes.players.get(m.on) : null;
          if (owner && (riding || skiing || under.under || driving.active)) { net.alight(); break; }
          if (owner) {
            hud.setInvite(null);
            onto = { id: owner.info.id, name: owner.info.name, seat: m.seat };
            frontView = false;
            input.lastCamInput = 0;
            audio.sfx('ride');
            hud.toast(`You are riding with <b>${esc(onto.name)}</b>! <span class="opacity-70">Kamu menumpang. Tekan ${input.isTouch ? '✋' : talkKey()} untuk turun.</span>`, 5000);
          } else leaveSeat(false);
        } else if (p && driving.active && m.on === net.id) hud.toast(`👋 <b>${esc(p.info.name)}</b> naik ke kendaraanmu.`, 3000);
        break;
      }
      case 'chat': chat.add(m.msg); if (!isMuted(m.msg.id)) remotes.players.get(m.msg.id)?.say(m.msg.text); break;
      case 'history': chat.history(m.chat); chat.system('Chat dibersihkan admin.'); break;
      case 'notice':
        hud.toast({
          slow: '✋ Pelan-pelan, tunggu sebentar sebelum mengirim lagi.',
          filtered: '⚠️ Kata yang kurang pantas disensor. Yuk, pakai bahasa yang sopan.',
          reported: '🚩 Laporan terkirim ke admin. Terima kasih.',
          report_failed: 'Laporan belum bisa dikirim. Coba lagi nanti.',
          board_failed: 'Belum bisa naik: kendaraannya penuh, sudah jauh, atau ajakannya kedaluwarsa.',
        }[m.kind], 4000);
        break;
    }
    updateCount();
  };
  net.onStatus = (st) => {
    if (st !== 'online') { leaveSeat(false); hud.setInvite(null); remotes.clear(); updateCount(); }
    if (st === 'offline') chat.system('Sambungan terputus. Menyambung ulang…');
    if (st === 'full') chat.system('Server sedang penuh. Kamu bermain sendiri dulu; dicoba lagi otomatis.');
    if (st === 'replaced') {
      saves.stop();
      started = false;
      showNotice('Akun ini dibuka di tab atau perangkat lain, jadi permainan di sini dihentikan.', 'Main di sini');
    }
    if (st === 'blocked' || st === 'deleted') {
      saves.stop();
      started = false;
      showNotice(st === 'blocked' ? 'Akunmu diblokir oleh admin. Hubungi admin bila ini keliru.' : 'Akunmu sudah dihapus oleh admin.', 'Ke halaman masuk');
    }
  };
  saves.onSignedOut = () => showNotice('Sesi login sudah habis. Masuk lagi untuk melanjutkan.', 'Masuk lagi');
  function showNotice(text: string, button: string) {
    hud.closeModal();
    title.innerHTML = `<div class="paper p-6 text-center paper-tilt" style="max-width:480px"><p class="text-[20px]">${text}</p><button class="ink-btn primary mt-3">${button}</button></div>`;
    title.querySelector('button')!.addEventListener('click', () => location.reload());
    app.appendChild(title);
  }
  game.onMission = (id, step, ev) => net.mission(id, step, ev);
  game.claimMission = (ids) => net.claim(ids);
  game.others = () => [...remotes.players.values()].map((p) => ({ x: p.pos.x, y: p.pos.y, z: p.pos.z, name: p.info.name }));

  // ---------- kamera ----------
  let camYaw = Math.PI * 0.08, camPitch = 0.32, camDist = 6.2;
  const CAM_HALF = THREE.MathUtils.degToRad(80); // total 160° (saat berjalan)
  let frontView = false;
  const toggleFrontView = () => {
    frontView = !frontView;
    audio.sfx('click');
    hud.toast(frontView ? '📷 Front view · Tampilan depan' : '📷 Back view · Tampilan belakang', 1600);
    if (!frontView) camYaw = facing + Math.PI;
  };
  const camTarget = new THREE.Vector3().copy(body.position);
  const camDir = new THREE.Vector3();
  let started = false;

  cave = new Underground({
    scene, camera, comic, city, hemi, body, wira, hud, remotes,
    surface: [sun, sky, clouds, traffic.group],
    root: app,
    restore: () => applyStyle(),
    turn: (yaw) => { facing = yaw; camYaw = yaw + Math.PI; camPitch = 0.3; camTarget.set(body.position.x, body.position.y + 1.25, body.position.z); },
    onCrossed: () => void game.onActivity('tunnel'),
    secretOpen: (id) => game.secretOpen(id),
  });
  const under = cave;
  sea = new SeaWorld({
    scene, camera, city, hemi, sun, body, hud, root: app,
    surface: [sky, traffic.group],
    onCrossed: () => void game.onActivity('aquarium'),
  });
  const aqua = sea;
  game.tankAct = { photo: () => aqua.flash(), feed: (id) => aqua.feed(id) };

  const beasts = new Predators(scene, hud, body, document.getElementById('hud')!);
  beasts.onScared = (id) => void game.onActivity(id);
  beasts.onFaint = () => { audio.sfx('gate', 0.5); camTarget.copy(body.position); };

  // ---------- joget ----------
  let dance: string | null = null, lastDance = DANCES[DANCES.length - 1].id, danceMenu = false;
  const drawDance = () => hud.setDance(danceMenu, DANCES, dance);
  const canDance = () => !riding && !skiing && !driving.active && !onto && !game.busy && !hud.modalOpen && !hud.dialogOpen && !under.locked && body.onGround;
  const setDance = (id: string | null) => {
    if (id && !canDance()) { hud.toast('Berdiri dulu di tanah, baru joget! 🕺', 1800); return; }
    if (id && !dance) facing = camYaw; // menghadap kamera
    if (id) lastDance = id;
    dance = id;
    drawDance();
  };
  const nextDance = () => setDance(DANCES[(DANCES.findIndex((d) => d.id === lastDance) + 1) % DANCES.length].id);

  // ---------- tombol & keyboard ----------
  const openPanel = (fn: () => void) => { audio.sfx('click'); voice.stop(); fn(); };
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (!started) return;
    if (game.handleHudClick(t)) return;
    const pick = t.closest<HTMLElement>('[data-dance]')?.dataset.dance;
    if (pick !== undefined) { audio.sfx('click'); if (!pick || innerWidth <= 640) danceMenu = false; // di HP menu menutupi Wira
      setDance(pick || null); return; }
    const id = (t.closest('button') as HTMLElement | null)?.id;
    switch (id) {
      case 'btn-list': hud.toggleChecklist(); audio.sfx('click'); break;
      case 'btn-music': saves.state.settings.music = !saves.state.settings.music; applyQuality(); game.save(); break;
      case 'btn-wardrobe': openPanel(() => game.openWardrobe()); break;
      case 'btn-notebook': openPanel(() => game.openNotebook()); break;
      case 'btn-map': openPanel(() => game.openMap()); break;
      case 'btn-dance': danceMenu = !danceMenu; audio.sfx('click'); drawDance(); break;
      case 'btn-settings': openPanel(() => game.openSettings(applyQuality)); break;
      case 'prompt-btn': case 'btn-act': input.pressAct(); break;
      case 'btn-ride': toggleVehicle(); break;
      case 'btn-invite': invite(); break;
      case 'btn-jump': input.pressJump(); break;
      case 'btn-run': document.getElementById('btn-run')!.classList.toggle('on', input.toggleRun()); break;
    }
  });
  input.onKey = (k) => {
    if (!started) return;
    if (hud.key(k)) return;
    if (k === 'escape') { hud.closeModal(); return; }
    if (hud.modalOpen) {
      if (k === 'enter' || k === 'e' || k === 'f' || k === ' ') (document.querySelector('.modal .primary[data-close]') as HTMLElement | null)?.click();
      return;
    }
    if (k === 'q' || k === 'tab') hud.toggleChecklist();
    if (k === 'b') openPanel(() => game.openWardrobe());
    if (k === 'n') openPanel(() => game.openNotebook());
    if (k === 'm') openPanel(() => game.openMap());
    if (k === 'j') nextDance();
    if (k === 'g') toggleVehicle();
    if (k === 'h') invite();
    if (k === 'y') hud.answer?.(true);
    if (k === 'x') hud.answer?.(false);
    if (k === 'v' && !riding && !skiing && !driving.active && !onto) toggleFrontView();
    if (k === 't' && account) setTimeout(() => chat.focus()); // setelah huruf 't' selesai diproses
  };

  // ---------- layar judul ----------
  const title = document.createElement('div');
  title.id = 'title';
  app.appendChild(title);
  function renderTitle() {
    const s = saves.state;
    const done = MISSIONS.filter((m) => s.missions[m.id]?.done).length;
    const has = s.started;
    title.innerHTML = `<div class="paper p-6 text-center paper-tilt" style="max-width:560px;width:100%">
      <h1 class="logo">Wirdan-Game</h1>
      <div class="font-head text-[22px] mt-2">City Courier · English Adventure</div>
      <p class="text-[17px] mt-2 leading-snug">Jadilah <b>Wira</b>, kurir muda di kota kecil yang hidup. Warga kota berbicara bahasa Inggris — baca label paket, pilih jawaban yang sopan, dengarkan pesan suara, dan pecahkan arti idiom!</p>
      <div data-styles></div>
      <div class="flex flex-col gap-2 mt-3">
        ${has ? `<button class="ink-btn primary text-center" data-start="continue">Lanjutkan ▸ <span class="opacity-70">(${done}/${MISSIONS.length} jobs)</span></button>` : ''}
        <button class="ink-btn ${has ? '' : 'primary'} text-center" data-start="new">${has ? 'Mulai dari awal' : 'Mulai main ▸'}</button>
      </div>
      <div class="text-[15px] mt-4 opacity-75">${input.isTouch ? 'Geser kiri = jalan · geser kanan = kamera · tombol ✋ = bicara' : keysText()}</div>
      ${needsHomeScreen() ? '<div class="text-[15px] mt-2">📱 Layar penuh di iPhone: ketuk <b>Bagikan</b> → <b>Tambah ke Layar Utama</b>, lalu buka game dari ikonnya.</div>' : ''}
      <div class="text-[13px] mt-1 opacity-60">Level A1–B1 · ${MISSIONS.length} jobs · ${Object.keys(ZONES).length} zones · progress saved automatically · versi ${BUILD}</div>
      ${account ? `<div class="flex gap-2 mt-3 flex-wrap justify-center items-center text-[16px]">Halo, <b>${esc(account.profile.name)}</b>
        <button class="mini" data-act="profile">Ubah biodata</button><button class="mini" data-act="logout">Keluar</button><button class="mini" data-act="delete">Hapus akun</button><a class="mini" href="/privasi">Privasi</a>
        ${account.admin ? '<a class="mini" href="/admin">Panel admin</a>' : ''}</div>` : ''}
    </div>`;
    mountStylePicker(title.querySelector<HTMLElement>('[data-styles]')!, {
      state: () => ({ ...saves.state, signedIn: true }),
      onWear: (st) => { if (wearStyle(saves.state, st)) { player.applyLook(); saves.save(); game.refresh(); } },
    });
  }
  void (async () => {
    /** gaya gratis yang dipilih di layar login; dipakai setelah save pemain dimuat */
    let chosen: Style | null = null;
    const guest = newSave();
    account = await requireAccount(title, saves.legacyId(), (id) => saves.adoptLegacy(id), (box) => mountStylePicker(box, {
      state: () => ({ ...guest, signedIn: false }),
      onWear: (st) => { if (wearStyle(guest, st)) chosen = st; },
    }));
    document.getElementById('chat')!.hidden = !account;
    for (;;) {
      try { await saves.connect(account?.profile.id ?? null, hotSave); break; } catch {
        title.innerHTML = '<div class="paper p-6 text-center"><p class="text-[20px]">Progres belum bisa dimuat dari server.</p><button class="ink-btn primary mt-3">Coba lagi</button></div>';
        await new Promise((ok) => title.querySelector('button')!.addEventListener('click', ok, { once: true }));
      }
    }
    if (chosen && wearStyle(saves.state, chosen)) saves.save();
    applyQuality();
    player.applyLook();
    placePlayer();
    game.refresh();
    renderTitle();
  })();
  title.addEventListener('click', async (e) => {
    const act = ((e.target as HTMLElement).closest('[data-act]') as HTMLElement | null)?.dataset.act;
    if (act === 'logout') { await logout().catch(() => {}); location.reload(); return; }
    if (act === 'delete' && account) {
      if (await deleteAccount(title, account.email)) { saves.forget(); location.reload(); } else renderTitle();
      return;
    }
    if (act === 'profile' && account) {
      account.profile = await profileForm(title, account.email, account.profile) ?? account.profile;
      renderTitle();
      return;
    }
    const b = (e.target as HTMLElement).closest('[data-start]') as HTMLElement | null;
    if (!b) return;
    if (b.dataset.start === 'new' && saves.state.started) {
      if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Ketuk sekali lagi untuk menghapus progres'; return; }
      getOff(true);
      stopSki();
      saves.use(newSave());
      player.applyLook();
      placePlayer();
    }
    audio.start();
    applyQuality();
    voice.stop();
    saves.state.started = true;
    started = true;
    stopAutoFullscreen();
    title.remove();
    hud.show();
    canvas.focus();
    wira.root.position.set(body.position.x, body.position.y - body.radius, body.position.z);
    driving.bring(facing); // kendaraan milik pemain sudah menunggu di dekatnya
    if (account) await net.connect();
    await game.assignMission();
  });
  if (loading) loading.remove();

  // ---------- loop ----------
  const clock = new THREE.Clock();
  const move = new THREE.Vector3();
  const desired = new THREE.Vector3();
  let wasGround = true;
  let elapsed = 0;
  let saveTimer = 0;

  const guard = new ScreenGuard(canvas, renderer, () => {
    // mode aman: tanpa pass kartun & bayangan
    const st = saves.state.settings;
    st.style = 'classic';
    st.quality = 'low';
    applyQuality();
    if (started) game.save();
    hud.toast('Safe graphics mode is on. <span class="opacity-70">Gambar bermasalah, jadi grafis aman dinyalakan. Bisa diubah lagi di ⚙️.</span>', 7000);
  }, () => `Gaya: ${saves.state.settings.style} · grafis ${saves.state.settings.quality} · posisi ${body.position.toArray().map((v) => v.toFixed(1))} · kamera ${camera.position.toArray().map((v) => v.toFixed(1))}`);

  const hostInfo = () => {
    const p = onto && remotes.players.get(onto.id), def = p?.mount?.def;
    return p && def ? { yaw: p.yaw, speed: p.speed, radius: def.radius, half: def.half } : null;
  };
  /** penumpang ikut bergerak bersama kendaraan pengemudinya */
  const rideAlong = () => {
    const m = remotes.players.get(onto!.id)?.mount;
    if (!m) { leaveSeat(true); return; }
    sitOn(m, onto!.seat, wira.root);
    facing = m.group.rotation.y;
    anim.play(riderPose(m.def), 0.2);
    body.position.set(m.group.position.x, m.group.position.y + body.radius, m.group.position.z);
    body.velocity.set(0, 0, 0);
    body.lastSafe.copy(body.position);
  };
  remotes.own = (): { id: string; mount: Mount | null } => ({ id: net.id, mount: driving.mount3d });
  let tagFor = '';
  /** tanda & arah ke kendaraan sendiri yang terparkir */
  const markParked = () => {
    const p = under.under || aqua.k > 0 || onto ? null : driving.parkedAt;
    const d = p ? Math.hypot(p.pos.x - body.position.x, p.pos.z - body.position.z) : 0;
    rideTag.visible = !!p && d < 70;
    if (!p) { hud.setRideChip(null); return; }
    if (tagFor !== p.def.id) {
      tagFor = p.def.id;
      const v = rideTag.visible;
      rideTag.removeFromParent(); rideTag.material.map?.dispose(); rideTag.material.dispose();
      rideTag = label(p.def.kind === 'moto' ? '🛵 Motormu' : '🚗 Mobilmu', false);
      rideTag.visible = v;
      remotes.labels.add(rideTag);
    }
    const c = curve.uCurveCenter.value, dx = p.pos.x - c.x, dz = p.pos.z - c.z;
    rideTag.position.set(p.pos.x, p.pos.y + 1.9 + Math.sin(elapsed * 3) * 0.08 - (dx * dx + dz * dz) * curve.uCurvature.value, p.pos.z);
    if (d < 3) { hud.setRideChip(null); return; }
    const x = p.pos.x - body.position.x, z = p.pos.z - body.position.z, fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    hud.setRideChip(Math.atan2(x * -fz + z * fx, x * fx + z * fz), `${p.def.kind === 'moto' ? '🛵 Motormu' : '🚗 Mobilmu'} · ${Math.round(d)} m`);
  };

  /** kemiringan salju ke arah hadap, untuk memiringkan papan ski */
  const skiSlope = (x: number, z: number, yaw: number) => { const s = Math.sin(yaw), c = Math.cos(yaw); return Math.atan2(snowHeight(x - s * 0.9, z - c * 0.9) - snowHeight(x + s * 0.9, z + c * 0.9), 1.8); };
  const frame = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (gpuNote.lost) return; // kartu grafis terputus: jeda sampai pulih
    elapsed += dt;
    time.value = elapsed;
    frameDt = dt;
    if (cineOn) city.grass.update();

    if (!started) {
      // kamera layar judul berputar pelan
      const a = elapsed * 0.06;
      camera.position.set(Math.sin(a) * 34, 15, Math.cos(a) * 34 + 2);
      camera.lookAt(0, 3, 0);
      curve.uCurveCenter.value.set(0, 0, 0);
      for (const n of Object.values(npcs)) n.update(dt, elapsed, camera.position);
      city.update(elapsed);
      city.showNear(camera.position.x, body.feetY, camera.position.z);
      traffic.update(dt, camera.position, 99);
      sky.position.copy(camera.position);
      sprites.update(dt, elapsed, false);
      draw();
      guard.check(dt, false);
      return;
    }

    const talking = game.busy || hud.modalOpen || hud.dialogOpen;
    talkingNow = talking;
    under.update(dt, elapsed, talking);
    const lock = talking || under.locked;
    input.enabled = !lock;
    input.update();

    // kamera input
    if (input.camDX || input.camKeyYaw) frontView = false; // putar manual membatalkan tampilan depan
    camYaw -= input.camDX * 0.006;
    camPitch = THREE.MathUtils.clamp(camPitch + input.camDY * 0.004, -0.15, 1.15);
    input.camDX = input.camDY = 0;
    if (input.scheme === 'asde') {
      camYaw += input.camKeyYaw * 1.9 * dt;
      camPitch = THREE.MathUtils.clamp(camPitch + input.camKeyPitch * 1.1 * dt, -0.15, 1.15);
    }
    camDist = THREE.MathUtils.clamp(camDist + input.zoom * 0.6, 3.2, 11);
    input.zoom = 0;

    if (driving.active && (under.locked || under.under || (body.feetY < -0.35 && aqua.inside))) getOff(true); // di trowongan hanya berjalan kaki
    if (driving.active && body.position.x < -152.8) { getOff(true); hud.toast('Your vehicle waits outside. <span class="opacity-70">Di salju hanya berjalan kaki; kendaraanmu menunggu di kota.</span>', 4500); }
    if (onto && body.position.x < -153) leaveSeat(true);
    beasts.update(dt, elapsed, !driving.active && !onto && !riding && !skiing, talking);
    setMatteShift(started ? Math.min(0, body.position.x + 150) : 0);
    driving.parked(dt, facing);
    let mag = 0;
    hud.get('btn-invite').style.display = driving.active ? '' : 'none';
    if (driving.active) {
      if (input.consumeJump()) audio.sfx(driving.def!.kind === 'moto' ? 'beep' : 'honk', 0.7);
      driving.update(dt, -input.moveZ, input.moveX, input.run);
      if (body.position.y < -1.2 + body.radius) {
        audio.sfx('splash'); hud.toast('Splash! Back to dry land. 💦');
        body.position.copy(body.lastSafe); body.position.y += 0.3; body.velocity.set(0, 0, 0); driving.speed = 0;
      }
      facing = driving.yaw;
      driving.seat(wira.root);
      anim.play('Drive', 0.2);
      anim.update(dt);
      setBone('parcel_back', carrying > 0);
      setBone('parcel_front', false);
      const slow = Math.abs(driving.speed) < 1.5;
      if (slow && !lock) hud.setPrompt(input.isTouch ? '✋' : talkKey(), 'Get off · Turun'); else hud.setPrompt(null, '');
      if (input.consumeAct() && slow && !lock) { getOff(); audio.sfx('click'); }
      // kamera mengikuti di belakang kendaraan, kecuali sedang diputar pemain
      if (performance.now() - input.lastCamInput > 1500) {
        const d = Math.atan2(Math.sin(facing + Math.PI - camYaw), Math.cos(facing + Math.PI - camYaw));
        camYaw += d * Math.min(1, dt * (driving.speed < -0.5 ? 1 : 3.2));
      }
    } else if (onto) {
      // penumpang: tidak bisa mengemudi; posisinya dipasang setelah kendaraan pengemudi bergerak (di bawah)
      input.consumeJump();
      anim.update(dt);
      setBone('parcel_back', carrying > 0);
      setBone('parcel_front', false);
      if (!lock) hud.setPrompt(input.isTouch ? '✋' : talkKey(), 'Get off · Turun'); else hud.setPrompt(null, '');
      if (input.consumeAct() && !lock) { leaveSeat(true); audio.sfx('click'); }
      else if (performance.now() - input.lastCamInput > 1500) {
        const d = Math.atan2(Math.sin(facing + Math.PI - camYaw), Math.cos(facing + Math.PI - camYaw));
        camYaw += d * Math.min(1, dt * 2.5);
      }
    } else if (skiing) {
      // meluncur: joystick / panah = belok, merunduk, dan rem
      const run = skiing, act = input.consumeAct(), done = lock ? null : run.update(dt, input.moveX, -input.moveZ, input.consumeJump());
      facing = run.yaw;
      wira.root.position.copy(run.pos);
      const ahead = skiSlope(run.pos.x, run.pos.z, facing);
      wira.root.rotation.set(run.flying ? -0.12 : ahead, facing, run.lean, 'YXZ');
      body.position.set(run.pos.x, run.pos.y + body.radius, run.pos.z);
      body.velocity.set(0, 0, 0);
      anim.play('Ski', 0.2);
      anim.update(dt);
      setBone('parcel_back', carrying > 0);
      setBone('parcel_front', false);
      hud.setPrompt(input.isTouch ? '✋' : talkKey(), 'Stop skiing · Berhenti');
      if (performance.now() - input.lastCamInput > 1200) {
        const d = Math.atan2(Math.sin(facing + Math.PI - camYaw), Math.cos(facing + Math.PI - camYaw));
        camYaw += d * Math.min(1, dt * 3);
        camPitch = THREE.MathUtils.damp(camPitch, 0.3, 2, dt);
      }
      if (done) {
        stopSki();
        hud.toast(`🏁 <b>Finish! ${done.time.toFixed(1)} s · ${done.gates}/${done.total} gates</b> <span class="opacity-70">Kamu sampai di bawah. Naik gondola untuk meluncur lagi!</span>`, 5500);
        audio.sfx('complete');
        const slalom = game.wantsActivity('slalom');
        if (slalom && done.gates < 10) hud.toast('You need at least 10 gates. Try again! <span class="opacity-70">Lewati minimal 10 gawang bendera.</span>', 5000);
        void game.onActivity(slalom && done.gates >= 10 ? 'slalom' : 'ski');
      } else if (act && !lock) stopSki();
    } else if (riding) {
      // sedang naik wahana: posisi mengikuti kursi, pose duduk
      const seat = riding.run.seat(elapsed);
      facing = seat.yaw;
      wira.root.rotation.y = facing;
      wira.root.position.set(seat.pos.x, seat.pos.y - 0.45, seat.pos.z);
      body.position.set(seat.pos.x, seat.pos.y - 0.45 + body.radius, seat.pos.z);
      body.velocity.set(0, 0, 0);
      speedNow = 0;
      anim.play('Sit', 0.3);
      anim.update(dt);
      const locked = riding.run.locked?.() ?? false;
      if (locked) hud.setPrompt(null, '');
      else hud.setPrompt(input.isTouch ? '✋' : talkKey(), `Get off · Turun`);
      input.consumeJump();
      const finished = riding.run.done(elapsed);
      const wantsOff = input.consumeAct() && !lock && !finished;
      if (wantsOff && locked) hud.toast('Please stay seated until we stop! <span class="opacity-70">Tetap duduk sampai berhenti ya!</span>', 2500);
      if (finished || (wantsOff && !locked)) {
        body.position.copy(riding.run.exit).add(new THREE.Vector3(0, body.radius + 0.05, 0));
        body.lastSafe.copy(body.position);
        if (finished) hud.toast(`That was fun! <span class="opacity-70">Seru sekali!</span> 🎉`, 2500);
        // misi 'ride' hanya dihitung bila wahana dinaiki sampai selesai
        if (finished) void game.onActivity(riding.ride.id);
        else if (game.wantsActivity(riding.ride.id)) hud.toast('Stay until the ride stops to finish the job! <span class="opacity-70">Naik sampai wahana berhenti.</span>', 3500);
        riding = null;
      }
    } else {
      // gerak relatif kamera
      const speed = input.run ? 7.4 : 3.5;
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
      desired.set(-input.moveZ * fx + input.moveX * -fz, 0, -input.moveZ * fz + input.moveX * fx);
      mag = Math.min(1, desired.length());
      if (mag > 0.01) desired.normalize();
      speedNow = THREE.MathUtils.damp(speedNow, mag * speed, 10, dt);
      move.copy(desired).multiplyScalar(speedNow);
      if (giveTimer > 0) move.set(0, 0, 0);
      move.add(beasts.push); // terdorong cakaran binatang buas
      if (input.consumeJump() && body.jump()) audio.sfx('jump');
      // perosotan: meluncur otomatis ke bawah
      const sl = city.funfair.slide;
      if (body.position.x > sl.x0 && body.position.x < sl.x1 && body.position.z > sl.z0 && body.position.z < sl.z1 && body.feetY > 0.45) {
        move.copy(sl.dir).multiplyScalar(9);
        if (slideT <= 0) void game.onActivity('slide');
        slideT = 0.2;
      }
      body.update(dt, move);
      // trampolin: memantul tinggi
      const tr = city.funfair.trampoline;
      if (body.velocity.y <= 0.5 && Math.hypot(body.position.x - tr.x, body.position.z - tr.z) < tr.r && Math.abs(body.feetY - tr.top) < 0.3) {
        body.velocity.y = 15;
        body.onGround = false;
        motion.kick(-4);
        audio.sfx('boing');
        void game.onActivity('trampoline');
      }

      // jatuh ke air → kembali ke daratan
      if (under.under ? body.position.y < TUNNEL_Y - 3 : aqua.inside ? body.position.y < SEA_Y - 3 : body.position.y < -1.2) {
        if (!under.under && !aqua.inside) { audio.sfx('splash'); hud.toast('Splash! Back to dry land. 💦'); }
        body.position.copy(body.lastSafe);
        body.position.y += 0.3;
        body.velocity.set(0, 0, 0);
      }

      // hadap & animasi
      if (mag > 0.05 && giveTimer <= 0) {
        const target = Math.atan2(desired.x, desired.z);
        let d = target - facing;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        facing += d * Math.min(1, dt * 12);
      }
      if (game.busy && game.nearNpc === null) {
        // menghadap NPC yang diajak bicara (ditangani lewat posisi terakhir)
      }
      wira.root.rotation.y = facing;
      wira.root.position.set(body.position.x, body.position.y - body.radius, body.position.z);
      if (dance && (mag > 0.05 || !body.onGround || giveTimer > 0 || slideT > 0 || talkTimer > 0 || !canDance())) { danceMenu = false; setDance(null); }
      giveTimer -= dt;
      slideT -= dt;
      talkTimer -= dt;
      if (giveTimer > 0) { /* animasi Interact sedang berjalan */ }
      else if (slideT > 0) anim.play('Sit', 0.12);
      else if (talkTimer > 0) anim.play('Talk', 0.2);
      else if (!body.onGround && !wasGround && body.velocity.y !== 0) { if (anim.current !== 'Jump') anim.play('Jump', 0.12); }
      else if (dance) { anim.play(dance, 0.25); wira.face.smile(0.3); }
      else if (speedNow > 4.6) { anim.play('Run', 0.2); anim.speed(speedNow / 7.4); }
      else if (speedNow > 0.4) { anim.play('Walk', 0.2); anim.speed(Math.max(0.6, speedNow / 3.5)); }
      else anim.play('Idle', 0.3);
      wasGround = body.onGround;
      setBone('parcel_back', carrying > 0 && giveTimer <= 0);
      setBone('parcel_front', giveTimer > 0.15);
      anim.update(dt);
      under.holdCandle(giveTimer > 0);

      // interaksi: NPC atau wahana
      const near = game.nearNpc;
      let nearRide: Ride | null = null;
      const below = under.under || aqua.k > 0, tank = !near ? aqua.near : null;
      if (!near && !below) for (const r of city.rides) if (Math.hypot(r.spot.x - body.position.x, r.spot.z - body.position.z) < 2.6) nearRide = r;
      const lift = !near && !nearRide && !below ? city.lifts.find((l) => Math.hypot(l.x - body.position.x, l.z - body.position.z) < 1.5 && body.feetY < l.office.H * l.office.levels + 2) : undefined;
      const rideWait = nearRide?.wait?.() ?? 0;
      const mine = !near && !nearRide && !below ? driving.within : null;
      const beast = !near && !nearRide && !below && !mine ? beasts.target : null;
      const actKey = input.isTouch ? '✋' : talkKey();
      if (near && !lock) hud.setPrompt(actKey, `Talk to ${near.def.name}`);
      else if (tank && !lock) hud.setPrompt(actKey, game.tankPrompt(tank.id));
      else if (nearRide && !lock) hud.setPrompt(actKey, rideWait > 0 ? `${nearRide.name}: next in ${rideWait}s · ${rideWait} detik lagi` : `Ride the ${nearRide.name} · Naik ${nearRide.nameId}`);
      else if (lift && !lock) hud.setPrompt(actKey, 'Take the lift · Naik lift');
      else if (mine && !lock) hud.setPrompt(actKey, `Drive · Naik ${mine.nameId}`);
      else if (beast && !lock) hud.setPrompt(actKey, beasts.label(beast));
      else hud.setPrompt(null, '');
      if (input.consumeAct() && !lock) {
        if (near) {
          facing = Math.atan2(near.pos.x - body.position.x, near.pos.z - body.position.z);
          void game.interact(near.def.id);
        } else if (tank) {
          if (tank.kind !== 'window') facing = Math.atan2(tank.x - body.position.x, tank.z - body.position.z);
          void game.useTank(tank.id);
        } else if (lift) {
          const o = lift.office, here = Math.round(body.feetY / o.H);
          openPanel(() => hud.modal(`<div class="flex justify-between items-start gap-2 mb-2"><h2>Lift · ${o.name}</h2><button class="ink-btn" data-close>Close ✕</button></div>
            <div class="text-[17px] mb-2">Which floor, please? <i class="opacity-70">Mau ke lantai berapa?</i></div>
            <div class="flex flex-col gap-2">${Array.from({ length: o.levels + 1 }, (_, i) => o.levels - i).map((k) => `<button class="ink-btn text-center ${k === here ? 'primary' : ''}" data-floor="${k}">${levelName(o, k)}${k === here ? ' (di sini)' : ''}</button>`).join('')}</div>`, (t, close) => {
            const b = t.closest<HTMLElement>('[data-floor]');
            if (!b) return;
            body.position.set(lift.x, Number(b.dataset.floor) * o.H + body.radius + 0.1, lift.z);
            body.velocity.set(0, 0, 0);
            body.lastSafe.copy(body.position);
            camTarget.y = body.position.y + 1.25;
            audio.sfx('ride');
            close();
          }));
        } else if (mine) {
          toggleVehicle();
        } else if (nearRide && rideWait > 0) {
          hud.toast(`⏳ The next ${nearRide.name} arrives in ${rideWait} seconds. <span class="opacity-70">Tunggu sebentar, ya!</span>`, 2500);
        } else if (nearRide?.id === 'ski') {
          skiing = new SkiRun(document.getElementById('hud')!);
          skis.visible = true;
          frontView = false;
          facing = skiing.yaw;
          camYaw = facing + Math.PI;
          input.lastCamInput = 0;
          audio.sfx('ride');
          hud.toast(`⛷️ <b>Let's ski!</b> <span class="opacity-70">${input.isTouch ? 'Joystick samping = belok, atas = merunduk (cepat), bawah = rem' : 'Kiri/kanan = belok, atas = merunduk (cepat), bawah = rem, Spasi = lompat'}. Lewati gawang bendera!</span>`, 6000);
        } else if (nearRide) {
          riding = { ride: nearRide, run: nearRide.start(elapsed) };
          audio.sfx('ride');
          hud.toast(`${{ boat: '🦢', cablecar: '🚡', snowgondola: '🚠', snowboat: '🚣' }[nearRide.id] ?? '🎡'} <b>${nearRide.name}</b> = ${nearRide.nameId}. Enjoy the ride! <span class="opacity-70">(${talkKey()} = get off · turun)</span>`, 4500);
        } else if (beast) {
          facing = Math.atan2(beast.pos.x - body.position.x, beast.pos.z - body.position.z);
          beasts.throwAt(beast);
        }
      }
    }
    // pengaman: posisi atau kamera yang rusak (NaN) akan membuat layar kosong selamanya
    if (!Number.isFinite(body.position.x + body.position.y + body.position.z)) {
      if (driving.active) getOff(true);
      onto = null;
      if (Number.isFinite(body.lastSafe.x + body.lastSafe.y + body.lastSafe.z)) body.position.copy(body.lastSafe); else body.position.set(-15, 0.5, -6);
      body.velocity.set(0, 0, 0);
    }
    if (!Number.isFinite(facing)) wira.root.rotation.y = facing = driving.yaw = 0;
    if (!Number.isFinite(speedNow)) speedNow = 0;
    if (!Number.isFinite(camYaw + camPitch + camDist)) { camYaw = facing + Math.PI; camPitch = 0.3; camDist = 5; }
    if (!Number.isFinite(camTarget.x + camTarget.y + camTarget.z)) camTarget.copy(body.position);
    if (!Number.isFinite(curve.uCurvature.value)) curve.uCurvature.value = baseCurve;
    if (!under.under && !aqua.deep) {
      const px = body.position.x, pz = body.position.z;
      traffic.detail = saves.state.settings.quality === 'high' ? 42 : 24;
      playHonks(traffic.update(dt, body.position, body.feetY, driving.info ?? hostInfo()));
      if (driving.active && Math.hypot(body.position.x - px, body.position.z - pz) > 0.01) driving.bump();
    }

    for (const n of Object.values(npcs)) {
      const at = layerAt(n.pos.y), here = at === 'tunnel' ? under.under : !under.under && (at === 'sea' ? body.feetY < -4 && aqua.inside : !aqua.deep);
      n.ch.root.visible = here;
      if (here) { n.marker.visible = !!n.markerKind && (at === 'city' ? aqua.k < 0.5 : true); n.update(dt, elapsed, body.position); }
      else n.marker.visible = false;
    }
    remotes.update(dt, body.position);
    if (onto) rideAlong();
    // gerak lentur & wajah Wira
    motion.update(dt, body.onGround || !!riding || !!skiing || !!onto || driving.active || slideT > 0);
    if (!riding && !skiing && !onto && !driving.active) {
      const who = game.nearNpc;
      rig.update(dt, elapsed, who && !dance ? eyeAt.set(who.pos.x, who.pos.y + 1.5, who.pos.z) : null, speedNow < 0.4 && !dance, body.onGround && slideT <= 0 && !dance);
    }
    sprites.update(dt, elapsed, body.onGround && speedNow > 5 && !under.under && aqua.k <= 0);
    const seatOf = onto && remotes.players.get(onto.id)?.mount;
    if (seatOf) holdOn(wira, seatOf, onto!.seat); else if (driving.mount3d) holdOn(wira, driving.mount3d);
    wira.face.near(true);
    wira.face.update(dt, voice.mouth === 'Wira');
    markParked();
    net.update();
    game.cameraYaw = camYaw;
    game.update(dt, elapsed);

    // kamera ikut + auto-belakang saat bergerak lama
    if (mag > 0.3 && performance.now() - input.lastCamInput > 2500 && !input.isTouch) {
      // biarkan bebas di desktop
    } else if (mag > 0.3 && input.isTouch && performance.now() - input.lastCamInput > 1800) {
      let d = (facing + Math.PI) - camYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      camYaw += d * dt * 0.8;
    }
    const moving = mag > 0.05 && !riding && !skiing && !driving.active;
    if (moving) frontView = false;
    if (frontView) {
      // tampilan depan: kamera berputar ke hadapan Wira (wajah & pakaian terlihat)
      let d = facing - camYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      camYaw += d * Math.min(1, dt * 5);
    } else if (input.scheme === 'asde' && moving) {
      // saat berjalan: rentang kamera 160° (±80° dari belakang Wira).
      // Saat diam, A/D bebas memutar sampai ke depan Wira.
      let off = camYaw - (facing + Math.PI);
      while (off > Math.PI) off -= Math.PI * 2;
      while (off < -Math.PI) off += Math.PI * 2;
      const over = off - THREE.MathUtils.clamp(off, -CAM_HALF, CAM_HALF);
      if (over !== 0) camYaw -= over * Math.min(1, dt * 4);
    }
    camTarget.x = THREE.MathUtils.damp(camTarget.x, body.position.x, 12, dt);
    camTarget.z = THREE.MathUtils.damp(camTarget.z, body.position.z, 12, dt);
    camTarget.y = THREE.MathUtils.damp(camTarget.y, body.feetY + 1.55, 8, dt);
    camDir.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
    const free = under.cameraRoom(camTarget, camDir, world.castDistance(camTarget, camDir, under.under || aqua.k > 0.05 ? Math.min(camDist, 4.8) : driving.def?.kind === 'car' ? camDist + 1.6 : camDist));
    camera.position.copy(camTarget).addScaledVector(camDir, Math.max(1.2, free - 0.25));
    camera.lookAt(camTarget.x, camTarget.y + 0.15, camTarget.z);

    // dunia melengkung berpusat di pemain, matahari mengikuti
    curve.uCurveCenter.value.copy(body.position);
    // makin tinggi pemain (kereta gantung, bianglala, bukit), makin landai lengkungannya,
    // supaya laut dan kota tidak hilang di balik cakrawala
    const bend = baseCurve / (1 + Math.max(0, body.position.y - 2) / 6);
    if (under.under) curve.uCurvature.value = 0; // langit-langit trowongan tetap lurus
    else curve.uCurvature.value += (bend - curve.uCurvature.value) * Math.min(1, dt * 3);
    aqua.update(dt, elapsed, under.under, bend, talking);
    // bayangan dikunci ke petak teksel supaya tepinya tidak berdenyut saat berjalan
    const cell = (cineOn ? 68 : 0) / sun.shadow.mapSize.x * 8, snap = (v: number) => (cell ? Math.round(v / cell) * cell : v);
    sun.target.position.set(snap(body.position.x), snap(body.position.y), snap(body.position.z));
    sun.position.copy(sun.target.position).add(sunOffset);
    sky.position.copy(camera.position);
    clouds.position.set(camera.position.x, 0, camera.position.z);
    clouds.rotation.y = elapsed * 0.004;
    if (!under.under) clouds.visible = !comicOn && !cineOn && !aqua.deep;
    if (!under.under && !aqua.deep) { city.update(elapsed); city.showNear(body.position.x, body.feetY, body.position.z); }

    saveTimer += dt;
    if (saveTimer > 10) { saveTimer = 0; game.save(); }
    under.reflect(renderer, saves.state.settings.quality === 'high', dt);
    draw();
    guard.check(dt, under.under);
  };
  renderer.setAnimationLoop(() => {
    try { frame(); } catch (e) {
      guard.fail(e);
      // satu bagian game yang gagal tidak boleh membuat seluruh dunia kosong
      try { renderer.setRenderTarget(null); renderer.render(scene, camera); } catch (e2) { guard.note(e2); }
    }
  });

  game.refresh();
  applyQuality();
  // model .glb dimuat setelah gambar pertama tampil: loading awal tidak bertambah
  requestAnimationFrame(() => setTimeout(() => void upgradeCharacter(wira, 'wira', true).then(() => upgradeNpcs(npcs)), 300));
  gpuNote.onLost = () => {
    // lanjut dengan grafis ringan supaya tidak terputus lagi; pilihan ini ikut tersimpan bila halaman dimuat ulang
    saves.state.settings.quality = 'low';
    if (started) game.save();
    void saves.flush(true);
  };
  gpuNote.onRestored = () => {
    applyQuality();
    hud.toast('Graphics are back, now in light mode. <span class="opacity-70">Gambar pulih; grafis diubah ke LOW. Bisa diatur lagi di ⚙️.</span>', 6000);
  };
  // hook kecil untuk pengujian otomatis / debugging dari konsol
  (window as unknown as Record<string, unknown>).__wirdan = { wira, renderer, film, cine, applyQuality, guard, comic, net, remotes, city, world, body, driving, npcs, game, player, saves, traffic, cave: under, sea: aqua, camPos: camera.position, riding: () => riding?.ride.id ?? null, beasts, ski: () => skiing, camera: () => ({ yaw: camYaw }), setCam: (y: number, p: number, d: number) => { camYaw = y; camPitch = p; camDist = d; facing = y + Math.PI; } };
  addEventListener('pagehide', () => { if (started) { game.save(); void saves.flush(true); } });
  void ICON;
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready((d) => void boot(d));
else void boot(hot?.data ?? null);
