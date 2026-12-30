import { canFullscreen, isFullscreen, toggleFullscreen } from '../ui/fullscreen';
import * as THREE from 'three';
import { audio } from '../engine/audio';
import { voice } from '../engine/voice';
import { curve, patchCurved } from '../engine/materials';
import { Hud, esc, ICON, type Speaker } from '../ui/hud';
import { MISSIONS, MISSION_BY_ID, SECRET_STEP, STARTERS, stepHintId, stepObjective, type DLine, type Mission, type Parcel, type Step } from './data/missions';
import { NPC_BY_ID } from './data/npcs';
import { ITEMS, ITEM_BY_ID, type ItemSlot } from './data/items';
import { VOCAB } from './data/vocab';
import { saves, levelInfo, type MissionProgress } from './state';
import { ZONES, zoneAt, type City } from '../world/city';
import type { NpcActor } from './npcs';
import { drawMap, drawSeaMap, drawTunnelMap } from '../ui/map';
import { LAIRS, snowWay } from '../world/snowMap';
import { cityMapView } from '../ui/mapView';
import { isUnder, layerAt, type Layer } from '../world/zones';
import { FISH } from './data/fish';
import { TANK_BY_ID, TILE as SEA_TILE, TX as SEA_TX, inSeaWorld, seaField, seaTileOf, seaTileX, seaTileZ, seaWalkable, wayDown, wayUp } from '../world/seaMap';
import { GATES, PLATES, PLATE_R, SECRETS, TILE, TUNNEL_Y, TX, distanceField, roomAt, tileOf, tileX, tileZ, walkable, type SecretId } from '../world/tunnelMap';
import { allLit, pressCandle, rightDigits, solveCandles, stepPlate } from './puzzles';
import { wasVisited } from './underground';
import { outfitPreview } from '../ui/outfitPreview';
import { mountStylePicker } from '../ui/stylePicker';
import { wearStyle } from './data/styles';
import { VEHICLES, VEHICLE_BY_ID, buyVehicle } from './data/vehicles';
import { levelName, officeAt } from '../world/officeMap';
import type { MissionEvent } from '../net/protocol';

export interface PlayerApi {
  position: THREE.Vector3;
  give(): void;
  /** animasi berbicara singkat (saat Wira menjawab) */
  talk(): void;
  applyLook(): void;
  setCarrying(n: number): void;
  teleport(x: number, z: number): void;
  /** kendaraan pilihan di lemari berubah; `bought` = baru saja dibeli */
  vehicleChanged(bought: boolean): void;
  /** letak kendaraan yang terparkir, untuk peta */
  parkedAt(): { x: number; z: number } | null;
  /** tinggi telapak kaki (atau roda) */
  feetY(): number;
  /** posisi yang aman untuk disimpan (saat naik wahana: tempat turunnya, bukan di udara) */
  restPos(): [number, number, number];
}

const PARCELS: Record<string, Parcel> = {};
for (const m of MISSIONS) for (const s of m.steps) {
  if (s.type === 'pickup') PARCELS[s.parcel.id] = s.parcel;
  if (s.type === 'choice' && s.gives) PARCELS[s.gives.id] = s.gives;
}

/** `under` = titiknya di trowongan, bukan di kota */
interface Target { x: number; z: number; label: string; under?: boolean; /** titiknya di Sea World */ sea?: boolean; /** ada warga bertanda seru di sana, jadi tiang cahaya tidak perlu */ npc?: boolean; /** tinggi lantai, untuk tujuan di dalam gedung */ y?: number }

const onLayer = (y: number): { under: boolean; sea: boolean } => { const l: Layer = layerAt(y); return { under: l === 'tunnel', sea: l === 'sea' }; };

const WIRA: Speaker = { name: 'Wira', role: 'Courier', seed: 3 };

export class Game {
  busy = false;
  nearNpc: NpcActor | null = null;
  private zone = '';
  /** gedung & lantai tempat pemain berada */
  private room = '';
  private hintKey = '';
  private collectables: THREE.Object3D[] = [];
  private collectKey = '';
  private quizTimer = 0;
  /** teka-teki: petunjuk sudah dibacakan, panel boleh terbuka lagi, urutan lempeng, dan lempeng yang sedang diinjak */
  private puzzle = { key: '', armed: true, done: [] as number[], on: -1, flash: 0 };
  /** jarak jalan kaki ke tujuan di trowongan, untuk panah yang mengikuti lorong */
  private way: { key: string; field: Int16Array } | null = null;
  /** jarak jalan kaki ke tujuan di Sea World */
  private seaWay: { key: string; field: Int16Array } | null = null;
  /** kilat kamera & makanan ikan; dipasang main.ts */
  tankAct: { photo: () => void; feed: (id: string) => void } = { photo: () => {}, feed: () => {} };
  private lastStats = '';
  /** tiang cahaya di tujuan misi */
  private beacon: THREE.Mesh | null = null;
  cameraYaw = 0;
  /** laporan misi ke server (multipemain) */
  onMission: (id: string, step: number, ev: MissionEvent) => void = () => {};
  /** meminta server memilih misi yang belum dikerjakan pemain lain; null bila tidak tersambung */
  claimMission: (ids: string[]) => Promise<string | null> = async () => null;
  /** pemain lain untuk peta kota */
  others: () => { x: number; y: number; z: number; name: string }[] = () => [];
  private assigning = false;
  private reported: string | null = null;

  constructor(
    private hud: Hud,
    private npcs: Record<string, NpcActor>,
    private player: PlayerApi,
    private city: City,
    private scene: THREE.Scene,
  ) {}

  get s() { return saves.state; }

  // ================= status misi =================
  prog(id: string): MissionProgress { return (this.s.missions[id] ??= { step: 0, done: false, mistakes: 0, got: 0 }); }
  unlocked(m: Mission): boolean { return m.id === this.s.start || m.requires.every((r) => this.s.missions[r]?.done); }
  active(): Mission[] { return MISSIONS.filter((m) => this.unlocked(m) && !this.s.missions[m.id]?.done); }
  step(m: Mission): Step | undefined { return m.steps[this.prog(m.id).step]; }

  /**
   * Bagikan misi agar pemain di server yang sama mengerjakan hal berbeda.
   * Misi yang sudah setengah jalan tidak pernah diganti.
   */
  async assignMission(): Promise<void> {
    const s = this.s;
    const all = Object.values(s.missions);
    const fresh = !s.start && !all.some((p) => p.done || p.step > 0);
    const act = this.active();
    const running = act.find((m) => m.id === s.tracked && this.prog(m.id).step > 0) ?? act.find((m) => this.prog(m.id).step > 0);
    this.assigning = true;
    try {
      if (running) s.tracked = running.id;
      else {
        const pool = fresh ? STARTERS : [...act].sort((a, b) => Number(b.id === s.tracked) - Number(a.id === s.tracked));
        const id = pool.length ? await this.claimMission(pool.map((m) => m.id)) : null;
        if (id && MISSION_BY_ID[id]) {
          if (fresh) s.start = id;
          s.tracked = id;
        }
      }
    } finally {
      this.assigning = false;
    }
    this.save();
    const m = s.tracked ? MISSION_BY_ID[s.tracked] : null;
    const st = m && this.step(m);
    if (m && st) this.hud.toast(`🎯 Misimu: <b>${esc(m.title)}</b> <span class="opacity-70">(${ZONES[m.zone].nameId})</span><br>→ ${esc(stepObjective(st))}`, 7000);
  }

  private ordered(): Mission[] {
    const act = this.active();
    const t = act.find((m) => m.id === this.s.tracked);
    return t ? [t, ...act.filter((m) => m !== t)] : act;
  }

  speaker(npcId: string) {
    return (line: DLine): Speaker => {
      if (line[2] === 'wira') return WIRA;
      const n = NPC_BY_ID[line[2] ?? npcId] ?? NPC_BY_ID[npcId];
      return { name: n.name, role: n.role, seed: n.name.length + n.id.charCodeAt(0) };
    };
  }

  // ================= HUD =================
  refresh(): void {
    const s = this.s;
    const li = levelInfo(s.xp);
    this.hud.setStats(li.level, li.cur, li.next, s.coins);
    const act = this.active();
    if (!act.find((m) => m.id === s.tracked)) s.tracked = act[0]?.id ?? null;
    const shown = act.slice(0, 5);
    const doneCount = MISSIONS.filter((m) => s.missions[m.id]?.done).length;
    const items = shown.map((m, i) => {
      const p = this.prog(m.id);
      const st = m.steps[p.step];
      const tracked = m.id === s.tracked;
      let obj = '';
      if (tracked && st) {
        let extra = '';
        if (st.type === 'collect') extra = ` (${popcount(p.got)}/${st.items.length})`;
        const hintable = st.type === 'deliver' || st.type === 'listen';
        const hinted = this.hintKey === `${m.id}:${p.step}`;
        obj = `<div class="obj">→ ${esc(stepObjective(st))}${extra}<div class="text-[15px] italic opacity-70">${esc(this.hintId(m, st))}</div></div>` +
          (hintable && !hinted ? `<button class="mini mt-1" data-hint="${m.id}">${st.type === 'deliver' ? 'Siapa penerimanya?' : 'Nama tempatnya?'} · ${ICON.coin.replace('width="22" height="22"', 'width="16" height="16"')} 5</button>` : '');
      }
      return `<li class="${tracked ? 'tracked' : ''}" data-track="${m.id}">${i + 1}. ${esc(m.title)} (${p.step}/${m.steps.length})<span class="lvl">${m.level}</span>${obj}</li>`;
    }).join('');
    this.hud.setChecklist(`<h2>CHECKLIST:</h2><ul class="p-0 m-0">${items || '<li>All jobs done! Explore the city 🎉</li>'}</ul>
      <div class="text-[15px] opacity-70 mt-1">Completed: ${doneCount}/${MISSIONS.length}${act.length > 5 ? ` · +${act.length - 5} more` : ''}</div>`);
    this.hud.setParcels(s.bag.map((id) => PARCELS[id]).filter(Boolean), s.settings.hints);
    this.player.setCarrying(s.bag.length);
    this.hud.get('btn-ride').style.display = s.vehicles.length ? '' : 'none';
    this.updateMarkers();
    this.updateVoiceNote();
    this.syncCollectables();
    if (this.s.started && !this.assigning && s.tracked && s.tracked !== this.reported) {
      this.reported = s.tracked;
      this.onMission(s.tracked, this.prog(s.tracked).step, 'start');
    }
  }

  private updateMarkers(): void {
    for (const a of Object.values(this.npcs)) a.setMarker('');
    for (const m of this.active()) {
      const st = this.step(m);
      if (!st) continue;
      const npc = st.type === 'talk' || st.type === 'pickup' || st.type === 'choice' ? st.npc : null;
      if (npc && this.npcs[npc]) {
        const kind = m.id === this.s.tracked ? 'main' : 'side';
        if (this.npcs[npc].markerKind !== 'main') this.npcs[npc].setMarker(kind);
      }
    }
  }

  private updateVoiceNote(): void {
    const m = this.active().find((mm) => this.step(mm)?.type === 'listen' && mm.id === this.s.tracked) ?? this.active().find((mm) => this.step(mm)?.type === 'listen');
    if (!m) { this.hud.setVoiceNote(''); return; }
    const st = this.step(m) as Extract<Step, { type: 'listen' }>;
    const p = this.prog(m.id);
    const showT = p.got === 1;
    this.hud.setVoiceNote(`<div class="paper p-2 pointer-events-auto" style="max-width:300px">
      <div class="text-[16px]">📱 Voice note from <b>${esc(st.from)}</b></div>
      <div class="flex gap-2 mt-1 flex-wrap"><button class="mini" data-vn-play="${m.id}">${ICON.speaker.replace('<svg', '<svg width="18" height="18"')} Play</button>
      <button class="mini" data-vn-slow="${m.id}">Slow</button>
      <button class="mini ${showT ? 'on' : ''}" data-vn-text="${m.id}">Transcript</button></div>
      ${showT ? `<div class="text-[15px] mt-1">${esc(st.note)}</div>${this.s.settings.hints ? `<div class="text-[14px] italic opacity-70 mt-1">${esc(st.noteId)}</div>` : ''}` : `<div class="text-[13px] opacity-60 mt-1">No transcript = +10 XP bonus</div>`}
    </div>`);
  }

  handleHudClick(t: HTMLElement): boolean {
    const track = t.closest('[data-track]') as HTMLElement | null;
    const hint = t.closest('[data-hint]') as HTMLElement | null;
    if (hint) {
      const m = MISSION_BY_ID[hint.dataset.hint!];
      if (this.s.coins < 5) { this.hud.toast('Not enough coins!'); audio.sfx('wrong'); return true; }
      this.s.coins -= 5;
      this.s.stats.hints++;
      this.hintKey = `${m.id}:${this.prog(m.id).step}`;
      audio.sfx('coin');
      this.hud.toast('The name is under the arrow ↑ <span class="opacity-70">Namanya tertulis di bawah panah.</span>', 3500);
      this.save();
      return true;
    }
    if (track) {
      this.s.tracked = track.dataset.track!;
      audio.sfx('click');
      this.save();
      return true;
    }
    const vp = t.closest('[data-vn-play],[data-vn-slow]') as HTMLElement | null;
    if (vp) {
      const m = MISSION_BY_ID[vp.dataset.vnPlay ?? vp.dataset.vnSlow!];
      const st = this.step(m);
      if (st?.type === 'listen') void voice.speak(st.note, 1, !!vp.dataset.vnSlow);
      return true;
    }
    const vt = t.closest('[data-vn-text]') as HTMLElement | null;
    if (vt) {
      const p = this.prog(vt.dataset.vnText!);
      p.got = p.got === 1 ? 2 : 1;
      this.save();
      return true;
    }
    return false;
  }

  save(): void {
    this.s.pos = this.player.restPos();
    saves.save();
    this.refresh();
  }

  // ================= hadiah =================
  private reward(xp: number, coins: number, why: string): void {
    const before = levelInfo(this.s.xp).level;
    this.s.xp += xp;
    this.s.coins += coins;
    this.hud.toast(`<b>+${xp} XP</b>${coins ? ` · +${coins} ${ICON.coin.replace('width="22" height="22"', 'width="18" height="18" style="display:inline;vertical-align:-3px"')}` : ''} <span class="opacity-70">${esc(why)}</span>`);
    const after = levelInfo(this.s.xp).level;
    if (after > before) {
      audio.sfx('levelup');
      this.hud.toast(`<b>LEVEL UP! Lv ${after}</b>`, 3500);
    }
  }

  // ================= interaksi =================
  async interact(npcId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const actor = this.npcs[npcId];
    actor.setTalking(true);
    try {
      for (const m of this.ordered()) {
        const st = this.step(m);
        if (!st) continue;
        if ((st.type === 'talk' || st.type === 'pickup' || st.type === 'choice') && st.npc === npcId) {
          await this.runStep(m, st, npcId);
          return;
        }
        if (st.type === 'deliver' && st.target === npcId && this.s.bag.includes(st.parcel)) {
          await this.runStep(m, st, npcId);
          return;
        }
      }
      const def = NPC_BY_ID[npcId];
      const wrong = this.s.bag.length > 0;
      if (wrong) {
        audio.sfx('wrong');
        await this.hud.say(this.speaker(npcId), [
          ['Sorry, this parcel isn\'t for me.', 'Maaf, paket ini bukan untukku.'],
          [def.self[0] + ' Read the label again!', def.self[1] + ' Baca labelnya lagi!'],
        ], this.s.settings.voice);
      } else {
        const line = def.chatter[Math.floor(Math.random() * def.chatter.length)];
        await this.hud.say(this.speaker(npcId), [line], this.s.settings.voice);
      }
    } finally {
      actor.setTalking(false);
      voice.stop();
      this.busy = false;
    }
  }

  private async runStep(m: Mission, st: Step, npcId: string): Promise<void> {
    const p = this.prog(m.id);
    const sp = this.speaker(npcId);
    const autoV = this.s.settings.voice;
    switch (st.type) {
      case 'talk':
        await this.hud.say(sp, st.lines, autoV);
        break;
      case 'pickup':
        await this.hud.say(sp, st.lines, autoV);
        this.addParcel(st.parcel);
        break;
      case 'deliver': {
        this.player.give();
        audio.sfx('deliver');
        this.s.bag = this.s.bag.filter((x) => x !== st.parcel);
        this.s.stats.deliveries++;
        await this.hud.say(sp, st.thanks, autoV);
        this.reward(this.hintKey === `${m.id}:${p.step}` ? 5 : 15, 5, 'delivered!');
        break;
      }
      case 'choice': {
        if (st.intro.length) await this.hud.say(sp, st.intro, autoV);
        await this.hud.choose(sp(st.q), st.q, st.options, autoV, (o) => {
          audio.sfx('wrong');
          p.mistakes++;
          this.s.stats.wrong++;
          if (autoV) void voice.speak(o.r[0], 2);
        }, (o, first) => {
          audio.sfx('correct');
          this.s.stats.correct++;
          if (!this.s.phrases.includes(o.t)) this.s.phrases.push(o.t);
          if (first) this.reward(10, 0, 'first try!');
        }, { who: WIRA, onSay: () => this.player.talk() });
        const right = st.options.find((o) => o.ok)!;
        await this.hud.say(sp, [right.r, ...(st.after ?? [])], autoV);
        if (st.gives) this.addParcel(st.gives);
        break;
      }
      default:
        return;
    }
    await this.advance(m);
  }

  private addParcel(parcel: Parcel): void {
    if (!this.s.bag.includes(parcel.id)) this.s.bag.push(parcel.id);
    audio.sfx('pickup');
    this.hud.toast(`📦 New parcel! <span class="opacity-70">Read the label (left)</span>`);
  }

  async advance(m: Mission): Promise<void> {
    const p = this.prog(m.id);
    p.step++;
    p.got = 0;
    this.hintKey = '';
    if (p.step >= m.steps.length) {
      await this.completeMission(m);
      return;
    }
    this.onMission(m.id, p.step, 'step');
    const next = m.steps[p.step];
    if (next.type === 'listen') {
      audio.sfx('voice');
      this.hud.toast(`📱 New voice note from <b>${esc(next.from)}</b>`);
      this.save();
      await voice.speak(next.note, 1);
    }
    this.save();
  }

  private async completeMission(m: Mission): Promise<void> {
    const p = this.prog(m.id);
    p.done = true;
    const before = new Set(this.active().map((x) => x.id));
    audio.sfx('complete');
    for (const w of m.words) if (!this.s.words.includes(w)) this.s.words.push(w);
    const item = m.item ? ITEM_BY_ID[m.item] : null;
    if (item && !this.s.owned.includes(item.id)) this.s.owned.push(item.id);
    this.reward(m.xp + (p.mistakes === 0 ? 20 : 0), m.coins, p.mistakes === 0 ? 'mission complete · perfect!' : 'mission complete');
    this.onMission(m.id, p.step, 'done');
    const pickNext = this.s.tracked === m.id;
    if (pickNext) { this.s.tracked = null; this.assigning = true; }
    this.save();
    void saves.flush(); // kemajuan misi langsung tercatat di server
    const unlocked = this.active().filter((x) => !before.has(x.id));
    await new Promise<void>((res) => {
      this.hud.modal(`<div class="reveal-card text-center">
        <div class="text-[16px] opacity-70">Mission complete · Idiom unlocked</div>
        <h2 class="mt-1">"${esc(m.title)}"</h2>
        <div class="text-[22px] mt-2">= ${esc(m.meaning)}</div>
        <div class="text-[18px] italic opacity-75">${esc(m.meaningId)}</div>
        <div class="card mt-3 text-[18px]">Example: <i>${esc(m.example)}</i> <button class="mini ml-1" data-say="${esc(m.example)}">${ICON.speaker.replace('<svg', '<svg width="18" height="18"')}</button></div>
        <div class="mt-3 text-[17px]">New words: ${m.words.map((w) => `<b>${esc(w)}</b>`).join(', ')}</div>
        ${item ? `<div class="mt-2 text-[18px]">🎁 New item: <b>${esc(item.name)}</b> <span class="opacity-70">(open the wardrobe)</span></div>` : ''}
        ${unlocked.length ? `<div class="mt-2 text-[17px]">New jobs: ${unlocked.map((u) => `<b>${esc(u.title)}</b>`).join(', ')}</div>` : ''}
        <button class="ink-btn primary mt-4" data-close>Continue ▸</button></div>`, (t) => {
        const say = t.closest('[data-say]') as HTMLElement | null;
        if (say) void voice.speak(say.dataset.say!, 4);
      });
      const iv = setInterval(() => { if (!this.hud.modalOpen) { clearInterval(iv); res(); } }, 150);
    });
    if (pickNext) await this.assignMission();
    if (MISSIONS.every((x) => this.s.missions[x.id]?.done)) this.hud.toast('<b>🏆 You finished every job in town! Thank you for playing Wirdan-Game!</b>', 6000);
  }

  private async runQuiz(m: Mission, st: Extract<Step, { type: 'quiz' }>): Promise<void> {
    this.busy = true;
    const p = this.prog(m.id);
    try {
      await this.hud.choose({ name: 'Idiom Quiz', role: m.title, seed: 0 }, [st.q, 'Apa arti idiom ini?'], st.options, this.s.settings.voice,
        () => { audio.sfx('wrong'); p.mistakes++; this.s.stats.wrong++; },
        (_o, first) => { audio.sfx('correct'); this.s.stats.correct++; if (first) this.reward(10, 0, 'idiom expert!'); },
        { who: WIRA, fmt: (t) => `I think it means: ${t}.`, onSay: () => this.player.talk() });
      await this.advance(m);
    } finally {
      this.busy = false;
    }
  }

  // ================= akuarium Sea World =================
  /** misi yang sedang meminta akuarium ini, bila ada */
  private tankJob(id: string): { m: Mission; st: Extract<Step, { type: 'tank' }>; i: number } | null {
    for (const m of this.ordered()) {
      const st = this.step(m);
      if (st?.type !== 'tank') continue;
      const i = st.tanks.indexOf(id);
      if (i >= 0 && !(this.prog(m.id).got & (1 << i))) return { m, st, i };
    }
    return null;
  }

  tankPrompt(id: string): string {
    const f = FISH[id], act = this.tankJob(id)?.st.act;
    const [en, idn] = act === 'photo' ? ['📷 Take a photo of', 'Potret'] : act === 'feed' ? ['🍤 Feed', 'Beri makan'] : act === 'touch' ? ['🤚 Touch', 'Sentuh'] : act === 'check' ? ['🔍 Check', 'Periksa'] : ['Look at', 'Lihat'];
    return `${en}: ${f.name} · ${idn} ${f.nameId}`;
  }

  async useTank(id: string): Promise<void> {
    if (this.busy) return;
    const f = FISH[id], job = this.tankJob(id);
    this.busy = true;
    try {
      let note = '';
      if (job) {
        const { m, st, i } = job, p = this.prog(m.id);
        if (st.act === 'photo') this.tankAct.photo(); else if (st.act === 'feed') this.tankAct.feed(id); else audio.sfx('pickup');
        this.player.give();
        p.got |= 1 << i;
        const n = popcount(p.got);
        note = `<div class="card mb-2 text-[17px]" style="background:#e6f7e3">${{ photo: '📷 Nice photo! · Fotonya bagus!', feed: '🍤 They are eating! · Mereka makan!', check: '🔍 Checked! · Sudah diperiksa!', touch: '🤚 So soft! · Lembut sekali!' }[st.act]} <b>(${n}/${st.tanks.length})</b></div>`;
        this.save();
        await new Promise((ok) => setTimeout(ok, 1400)); // biarkan pemain melihat kilat kamera atau ikan yang makan
      } else audio.sfx('click');
      if (this.s.settings.voice) void voice.speak(f.fact, 5);
      await new Promise<void>((res) => {
        this.hud.modal(`<div class="flex justify-between items-start gap-2 mb-2"><div><h2>${f.icon} ${esc(f.name)}</h2><div class="opacity-70 text-[17px]">${esc(f.nameId)}</div></div><button class="ink-btn" data-close>Close ✕</button></div>
          ${note}<div class="card text-[20px]">${esc(f.fact)} <button class="mini ml-1" data-say aria-label="Listen">${ICON.speaker.replace('<svg', '<svg width="18" height="18"')}</button></div>
          <div class="mt-2 text-[17px] italic opacity-75">${esc(f.factId)}</div><button class="ink-btn primary mt-3" data-close>Continue ▸</button>`, (t) => { if (t.closest('[data-say]')) void voice.speak(f.fact, 5); });
        const iv = setInterval(() => { if (!this.hud.modalOpen) { clearInterval(iv); res(); } }, 120);
      });
      voice.stop();
      if (job && popcount(this.prog(job.m.id).got) >= job.st.tanks.length) { audio.sfx('correct'); await this.advance(job.m); }
    } finally { this.busy = false; }
  }

  // ================= objek koleksi =================
  private syncCollectables(): void {
    const m = this.active().find((mm) => this.step(mm)?.type === 'collect');
    const key = m ? `${m.id}:${this.prog(m.id).step}:${this.prog(m.id).got}` : '';
    if (key === this.collectKey) return;
    this.collectKey = key;
    this.collectables.forEach((o) => this.scene.remove(o));
    this.collectables = [];
    if (!m) return;
    const st = this.step(m) as Extract<Step, { type: 'collect' }>;
    const p = this.prog(m.id);
    st.items.forEach(([x, z, floor], i) => {
      if (p.got & (1 << i)) return;
      const isBook = st.what === 'notebook';
      const [w, h, d] = st.size ?? (isBook ? [0.45, 0.12, 0.6] : [0.9, 0.9, 0.9]);
      const col = new THREE.Color(st.color ?? (isBook ? '#6a994e' : '#2f7fb8'));
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshToonMaterial({ color: col, emissive: col.clone().multiplyScalar(0.25) }),
      );
      const base = floor ?? (st.under ? TUNNEL_Y : this.city.heightAt(x, z));
      mesh.position.set(x, base + (st.lift ?? (isBook ? 0.9 : 0.6)), z);
      mesh.userData = { i, mid: m.id, baseY: mesh.position.y };
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.06, 6, 24), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.45;
      mesh.add(ring);
      this.scene.add(mesh);
      this.collectables.push(mesh);
    });
  }

  // ================= teka-teki ruangan rahasia =================
  secretOpen(id: SecretId): boolean {
    const q = SECRET_STEP[id], p = this.s.missions[q.mission];
    return !!p && (p.done || p.step > q.step);
  }

  private updatePuzzle(dt: number, pos: THREE.Vector3): void {
    const m = this.ordered().find((mm) => this.step(mm)?.type === 'puzzle'), st = m && (this.step(m) as Extract<Step, { type: 'puzzle' }>), q = this.puzzle;
    // lempeng bergambar: redup, terang saat benar, merah sebentar saat salah
    q.flash = Math.max(0, q.flash - dt);
    const lit = this.secretOpen('study');
    this.city.tunnel.plates.forEach((p, k) => p.color.set(lit || q.done.includes(k) ? '#fff0b8' : q.flash > 0 ? '#c0392b' : st?.kind === 'plates' ? '#a39a86' : '#6b6355'));
    if (!m || !st || this.busy || this.hud.modalOpen || !isUnder(pos.y)) return;
    const s = SECRETS[st.opens], key = `${m.id}:${this.prog(m.id).step}`, d = Math.hypot(pos.x - (s.x - 1.8), pos.z - s.z);
    const read = () => { this.busy = true; void this.hud.say((l) => (l[2] === 'wira' ? WIRA : { name: 'Old writing', role: 'on the wall', seed: 7 }), st.clue, this.s.settings.voice).finally(() => { voice.stop(); this.busy = false; }); };
    if (st.kind === 'plates') {
      if (roomAt(pos.x, pos.z) !== s.host) return;
      if (q.key !== key && d < 8) { q.key = key; q.done = []; read(); return; }
      const on = PLATES.findIndex((p) => Math.hypot(p.x - pos.x, p.z - pos.z) < PLATE_R + 0.1);
      if (on === q.on) return;
      q.on = on;
      if (on < 0 || q.done.includes(on)) return;
      const r = stepPlate(q.done, on, st.answer), n = q.done.length;
      q.done = r.done;
      if (r.ok) { audio.sfx('correct'); if (r.done.length === st.answer.length) void this.solve(m, st); }
      else { q.flash = 0.8; if (n) this.miss(m); audio.sfx('wrong'); q.key = ''; this.hud.toast('🗿 The stones go dark. Read the poem again. <span class="opacity-70">Batunya meredup. Baca lagi puisinya.</span>', 3000); }
      return;
    }
    if (d > 4.5) q.armed = true;
    if (d > 2.2 || !q.armed) return;
    q.armed = false;
    audio.sfx('click');
    if (st.kind === 'code') this.codePanel(m, st); else this.candlePanel(m, st);
  }

  private miss(m: Mission): void { this.prog(m.id).mistakes++; this.s.stats.wrong++; }

  private async solve(m: Mission, st: Extract<Step, { type: 'puzzle' }>): Promise<void> {
    this.busy = true;
    try {
      audio.sfx('complete');
      this.s.stats.correct++;
      this.reward(20, 0, 'puzzle solved!');
      await this.advance(m); // pintunya mulai turun
      audio.sfx('gate');
      await this.hud.say(() => WIRA, [st.solved], this.s.settings.voice);
    } finally { voice.stop(); this.busy = false; }
  }

  private codePanel(m: Mission, st: Extract<Step, { type: 'puzzle' }>): void {
    const code = st.answer.map(() => 0);
    let note = '';
    const html = () => `<div class="flex justify-between items-start gap-2"><div><h2>Stone lock</h2><div class="opacity-70 text-[16px]">Kunci batu dengan empat angka</div></div><button class="ink-btn" data-close>Close ✕</button></div>
      <div class="grid gap-2 mt-3" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${st.clue.map((c, k) => `<div class="card text-center p-2"><div class="text-[17px] leading-tight">${esc(c[0])}</div>${this.s.settings.hints ? `<div class="text-[14px] opacity-70 leading-tight mt-1">${esc(c[1])}</div>` : ''}
        <div class="flex items-center justify-center gap-2 mt-2"><button class="ink-btn" data-dial="${k}" data-by="-1" aria-label="kurangi">−</button><b class="text-[34px]" style="min-width:1.1em">${code[k]}</b><button class="ink-btn" data-dial="${k}" data-by="1" aria-label="tambah">+</button></div></div>`).join('')}</div>
      <div class="flex justify-between items-center gap-2 mt-3"><span class="text-[17px]">${note}</span><button class="ink-btn primary" data-try>Open · Buka</button></div>`;
    const draw = () => { const el = document.querySelector('.modal'); if (el) el.innerHTML = html(); };
    const close = this.hud.modal(html(), (t) => {
      const dial = t.closest('[data-dial]') as HTMLElement | null;
      if (dial) { const k = Number(dial.dataset.dial); code[k] = (code[k] + Number(dial.dataset.by) + 10) % 10; audio.sfx('click'); draw(); return; }
      if (!t.closest('[data-try]')) return;
      const n = rightDigits(code, st.answer);
      if (n === st.answer.length) { close(); void this.solve(m, st); return; }
      this.miss(m); audio.sfx('wrong');
      note = `🔒 ${n} of ${st.answer.length} numbers are right. <span class="opacity-70">${n} angka sudah benar. Hitung lagi bendanya!</span>`;
      draw();
    });
  }

  private candlePanel(m: Mission, st: Extract<Step, { type: 'puzzle' }>): void {
    let lit = [...st.answer], tip = -1;
    const html = () => `<div class="flex justify-between items-start gap-2"><div><h2>Six old candles</h2><div class="text-[17px]">${esc(st.clue[0][0])}</div><div class="opacity-70 text-[15px]">${esc(st.clue[0][1])}</div></div><button class="ink-btn" data-close>Close ✕</button></div>
      <div class="flex justify-center gap-2 mt-3 p-3" style="background:#1d1a2b;border-radius:6px">${lit.map((v, k) => `<button data-candle="${k}" aria-label="lilin ${k + 1} ${v ? 'menyala' : 'padam'}" style="flex:1;max-width:84px;display:flex;flex-direction:column;align-items:center;padding:8px 0;border-radius:6px;cursor:pointer;background:${v ? 'radial-gradient(circle at 50% 25%,#7a5518,#2a2238 75%)' : '#2a2536'};border:3px solid ${tip === k ? '#7dd87d' : v ? '#ffcf5a' : '#4a4360'}">
        <span style="width:16px;height:30px;border-radius:50% 50% 50% 50%/65% 65% 35% 35%;background:${v ? 'linear-gradient(#fff3b0,#ff9a1f)' : 'transparent'}"></span><span style="width:3px;height:8px;background:#8a7f6a"></span><span style="width:24px;height:64px;border-radius:4px;background:${v ? '#f1e4bf' : '#8d8674'}"></span><b style="color:#fff;margin-top:4px">${k + 1}</b></button>`).join('')}</div>
      <div class="flex justify-between gap-2 mt-3"><button class="ink-btn" data-again>Start again · Ulangi</button><button class="ink-btn" data-tip>Hint · Petunjuk</button></div>`;
    const draw = () => { const el = document.querySelector('.modal'); if (el) el.innerHTML = html(); };
    const close = this.hud.modal(html(), (t) => {
      const c = t.closest('[data-candle]') as HTMLElement | null;
      if (c) {
        if (allLit(lit)) return;
        lit = pressCandle(lit, Number(c.dataset.candle)); tip = -1;
        audio.sfx('match'); draw();
        if (allLit(lit)) setTimeout(() => { close(); void this.solve(m, st); }, 500);
      } else if (t.closest('[data-again]') && !allLit(lit)) { lit = [...st.answer]; tip = -1; audio.sfx('blow', 0.5); draw(); }
      else if (t.closest('[data-tip]')) { tip = solveCandles(lit)?.[0] ?? -1; audio.sfx('click'); draw(); }
    });
  }

  // ================= per-frame =================
  update(dt: number, t: number): void {
    const pos = this.player.position;
    // zona
    const layer = layerAt(pos.y);
    const z = zoneAt(pos.x, pos.z, pos.y);
    const feet = this.player.feetY(), inn = officeAt(pos.x, feet, pos.z), room = inn ? `${inn.o.id}:${inn.level}` : '';
    if (room !== this.room) {
      const entered = inn && !this.room.startsWith(inn.o.id);
      this.room = room;
      this.zone = '';
      if (inn) {
        this.zone = z;
        this.hud.setZone(`🏢 <b>${inn.o.name}</b> · ${levelName(inn.o, inn.level)}`);
        if (entered && t > 1) this.hud.toast(`🏢 Welcome to <b>${inn.o.name}</b>! <span class="opacity-70">Tangga ada di belakang${inn.o.lift ? ', lift di samping' : ''}.</span>`);
      }
    }
    if (z !== this.zone) {
      this.zone = z;
      const Z = ZONES[z];
      this.hud.setZone(`<span style="color:${Z.color}">●</span> <b>${Z.nameId}</b> · ${Z.name} <span class="opacity-60">(${Z.theme})</span>`);
      if (t > 1) this.hud.toast(`📍 ${Z.nameId} — <i>${Z.theme}</i>`);
    }
    // NPC terdekat
    let best: NpcActor | null = null;
    let bd = 2.6;
    for (const a of Object.values(this.npcs)) {
      const d = Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z);
      if (d < bd && Math.abs(a.pos.y - (pos.y - 0.3)) < 2) { bd = d; best = a; }
    }
    this.nearNpc = this.busy ? null : best;
    // langkah lokasi & koleksi
    if (!this.busy) {
      for (const m of this.active()) {
        const st = this.step(m);
        if (st?.type === 'listen') {
          const spot = this.city.spots[st.spot];
          if (spot && layerAt(spot.y) === layer && (!spot.floor || Math.abs(feet - spot.y) < 1.2) && Math.hypot(pos.x - spot.x, pos.z - spot.z) < spot.r) void this.arriveListen(m, st);
        }
      }
      for (const c of this.collectables) {
        c.rotation.y += dt * 1.5;
        const dx = c.position.x - curve.uCurveCenter.value.x, dz = c.position.z - curve.uCurveCenter.value.z;
        c.position.y = c.userData.baseY + Math.sin(t * 3) * 0.12 - (dx * dx + dz * dz) * curve.uCurvature.value;
        if (Math.hypot(c.position.x - pos.x, c.position.z - pos.z) < 1.5 && Math.abs(c.userData.baseY - pos.y) < 2.5) {
          const m = MISSION_BY_ID[c.userData.mid];
          const p = this.prog(m.id);
          p.got |= 1 << c.userData.i;
          audio.sfx('pickup');
          const st = this.step(m) as Extract<Step, { type: 'collect' }>;
          const n = popcount(p.got);
          const one = st.one ?? (st.what === 'notebook' ? 'the notebook' : 'a blue crate');
          this.hud.toast(`Found ${one}${st.items.length > 1 ? ` (${n}/${st.items.length})` : ''}!`);
          if (n >= st.items.length) void this.advance(m);
          else this.save();
          break;
        }
      }
      // kuis idiom muncul otomatis
      const q = this.ordered().find((m) => this.step(m)?.type === 'quiz');
      if (q && !this.hud.modalOpen && !this.hud.dialogOpen) {
        this.quizTimer += dt;
        if (this.quizTimer > 0.9) { this.quizTimer = 0; void this.runQuiz(q, this.step(q) as Extract<Step, { type: 'quiz' }>); }
      } else this.quizTimer = 0;
    }
    this.updatePuzzle(dt, pos);
    // kompas
    this.updateCompass(pos);
    // simpan posisi berkala
    const stats = `${Math.round(pos.x / 4)},${Math.round(pos.z / 4)}`;
    if (stats !== this.lastStats) { this.lastStats = stats; this.s.pos = this.player.restPos(); }
  }

  /**
   * Dipanggil main.ts saat Wira selesai naik wahana, meluncur di perosotan,
   * atau memantul di trampolin. Memajukan langkah misi 'ride' yang cocok.
   */
  wantsActivity(id: string): boolean {
    return this.active().some((m) => { const st = this.step(m); return st?.type === 'ride' && st.ride === id; });
  }

  async onActivity(id: string): Promise<void> {
    if (this.busy) return;
    const m = this.ordered().find((mm) => { const st = this.step(mm); return st?.type === 'ride' && st.ride === id; });
    if (!m) return;
    const st = this.step(m) as Extract<Step, { type: 'ride' }>;
    this.busy = true;
    try {
      audio.sfx('correct');
      this.reward(10, 0, id === 'tunnel' ? 'you crossed the tunnel!' : id === 'aquarium' ? 'you explored Sea World!' : 'brave rider!');
      if (st.after?.length) await this.hud.say(this.speaker(st.npc), st.after, this.s.settings.voice);
      await this.advance(m);
    } finally {
      voice.stop();
      this.busy = false;
    }
  }

  private async arriveListen(m: Mission, st: Extract<Step, { type: 'listen' }>): Promise<void> {
    this.busy = true;
    try {
      const p = this.prog(m.id);
      audio.sfx('correct');
      if (p.got === 0) this.reward(10, 0, 'good ears! (no transcript)');
      await this.hud.say(() => WIRA, [st.arrive], this.s.settings.voice);
      await this.advance(m);
    } finally {
      this.busy = false;
    }
  }

  /** tujuan langkah misi; bila tujuannya di lapisan lain (kota ↔ trowongan), arahkan ke gerbang yang pas */
  private targetOf(m: Mission): Target | null {
    const t = this.rawTarget(m);
    if (!t) return null;
    const here = this.player.position, below = isUnder(here.y), sea = inSeaWorld(here.x, here.y, here.z);
    // Sea World: dari kota lewat tangga terdekat; dari dalam ke kota lewat tangga yang searah dengan tujuannya
    if (sea && !t.sea) { const w = wayUp(here, t.x < 0 ? -1 : 1); return { x: w.x, z: w.z, label: w.label, sea: true }; }
    if (t.sea && !below) { const w = wayDown(here); return w ? { x: w.x, z: w.z, label: w.label, sea: w.layer === 'sea' } : t; }
    if (!!t.under === below) return t;
    const to = below ? t : here;
    const g = Object.values(GATES).sort((a, b) => Math.hypot(a.x - to.x, a.z - to.z) - Math.hypot(b.x - to.x, b.z - to.z))[0];
    return below ? { x: g.foot.x, z: g.foot.z, label: g.label.replace('gate', 'exit'), under: true } : { x: g.x, z: g.z, label: g.label };
  }

  private rawTarget(m: Mission): Target | null {
    const st = this.step(m);
    if (!st) return null;
    const npc = (id: string) => ({ x: this.npcs[id].pos.x, z: this.npcs[id].pos.z, label: NPC_BY_ID[id].name, npc: true, y: this.npcs[id].pos.y, ...onLayer(this.npcs[id].pos.y) });
    const hinted = this.hintKey === `${m.id}:${this.prog(m.id).step}`;
    switch (st.type) {
      case 'talk': case 'pickup': case 'choice': return npc(st.npc);
      // panah selalu ada; namanya baru tampil bila pemain meminta petunjuk (supaya label tetap dibaca)
      case 'deliver': return { ...npc(st.target), ...(hinted ? {} : { label: 'Package receiver · Penerima paket' }) };
      case 'listen': { const sp = this.city.spots[st.spot]; return { x: sp.x, z: sp.z, label: hinted ? sp.label : 'Voice note place · Tempat di pesan suara', y: sp.floor ? sp.y : undefined, ...onLayer(sp.y) }; }
      case 'tank': {
        // akuarium terdekat yang belum didatangi
        const p = this.prog(m.id), at = this.player.position;
        const q = st.tanks.filter((_, k) => !(p.got & (1 << k))).map((id) => TANK_BY_ID[id]).sort((a, c) => Math.hypot(a.vx - at.x, a.vz - at.z) - Math.hypot(c.vx - at.x, c.vz - at.z))[0];
        return q ? { x: q.vx, z: q.vz, label: FISH[q.id].name, sea: true } : null;
      }
      case 'puzzle': { const q = SECRETS[st.opens]; return { x: q.x - 1.8, z: q.z, label: 'Strange wall · Dinding aneh', under: true }; }
      case 'ride': {
        if (st.ride === 'aquarium') return { x: 95, z: 46, label: 'Sea World exit · Pintu keluar timur', ...(this.beenDown() ? {} : { x: 0, z: 57, label: 'Sea World', sea: true }) };
        if (st.ride === 'tunnel') {
          // masuk dari satu gerbang, keluar dari gerbang yang lain
          const inside = isUnder(this.player.position.y), g = inside && this.s.caveFrom === 'east' ? GATES.west : inside ? GATES.east : GATES.west;
          return inside ? { x: g.foot.x, z: g.foot.z, label: g.label.replace('gate', 'exit'), under: true } : { x: g.x, z: g.z, label: g.label };
        }
        if (st.ride.startsWith('scare')) { // wilayah binatang terdekat
          const at = this.player.position, l = LAIRS.filter((q) => `scare${q.kind}` === st.ride).sort((a, c) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(c.x - at.x, c.z - at.z))[0];
          return l && { x: l.x, z: l.z, label: { wolf: 'Wolves · Serigala', bear: 'Bear · Beruang', tiger: 'White tigers · Harimau putih' }[l.kind] };
        }
        // kereta gantung punya dua stasiun: tunjukkan yang terdekat
        const here = this.player.position;
        const near = this.city.rides.filter((r) => r.id === (st.ride === 'slalom' ? 'ski' : st.ride)).map((r) => ({ x: r.spot.x, z: r.spot.z, label: r.name }))
          .sort((a, c) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(c.x - here.x, c.z - here.z))[0];
        const sp = near ?? this.city.funfair.spots[st.ride];
        return sp ? { x: sp.x, z: sp.z, label: sp.label } : null;
      }
      case 'collect': {
        // barang terdekat yang belum diambil
        const p = this.prog(m.id), at = this.player.position, d = (q: [number, number, number?]) => Math.hypot(q[0] - at.x, q[1] - at.z) + (q[2] === undefined ? 0 : Math.abs(q[2] - this.player.feetY()) * 3);
        const q = st.items.filter((_, k) => !(p.got & (1 << k))).sort((a, c) => d(a) - d(c))[0];
        return q ? { x: q[0], z: q[1], label: st.what, y: q[2], under: st.under, sea: layerAt(q[2] ?? 0) === 'sea' } : null;
      }
      default: return null;
    }
  }

  private updateCompass(pos: THREE.Vector3): void {
    const m = this.s.tracked ? MISSION_BY_ID[this.s.tracked] : null;
    const tgt = m && !this.s.missions[m.id]?.done ? this.targetOf(m) : null;
    this.updateGoal(m);
    this.updateBeacon(tgt, pos);
    if (!tgt) { this.hud.setCompass(null); return; }
    let dx = tgt.x - pos.x, dz = tgt.z - pos.z;
    let dist = Math.hypot(dx, dz);
    if (tgt.under && isUnder(pos.y)) {
      const w = this.wayTo(tgt, pos);
      if (w) { dx = w.x - pos.x; dz = w.z - pos.z; dist = Math.max(dist, w.dist); }
    }
    if (tgt.sea && pos.y < -12 && Math.abs(pos.x) < 80) {
      const w = this.seaWayTo(tgt, pos);
      if (w) { dx = w.x - pos.x; dz = w.z - pos.z; dist = Math.max(dist, w.dist); }
    }
    // Pegunungan Salju: lewat gerbang, jembatan, gondola, atau perahu
    if (!tgt.under && !tgt.sea && !isUnder(pos.y) && !inSeaWorld(pos.x, pos.y, pos.z)) {
      const w = snowWay(pos.x, pos.z, tgt.x, tgt.z);
      if (w && Math.hypot(w.x - pos.x, w.z - pos.z) > 1.5) { dx = w.x - pos.x; dz = w.z - pos.z; }
    }
    // tujuan di lantai lain gedung yang sama: beri tahu naik atau turun
    const up = tgt.y === undefined || tgt.sea || dist > 16 ? 0 : tgt.y - this.player.feetY();
    const floor = up > 2.5 ? ' · ⬆ naik' : up < -2.5 && this.room ? ' · ⬇ turun' : '';
    if (dist < 3 && !floor) { this.hud.setCompass(null, `📍 ${tgt.label} · di sini!`); return; }
    const fx = -Math.sin(this.cameraYaw), fz = -Math.cos(this.cameraYaw);
    const rx = -fz, rz = fx;
    const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
    this.hud.setCompass(ang, `${tgt.label} · ${Math.round(dist)} m${floor}`);
  }

  /** titik beberapa langkah di depan pada jalan ke tujuan di trowongan; null bila tujuannya sudah dekat */
  private wayTo(tgt: Target, pos: THREE.Vector3): { x: number; z: number; dist: number } | null {
    const [ti, tj] = tileOf(tgt.x, tgt.z), key = `${ti},${tj}`;
    if (this.way?.key !== key) this.way = { key, field: distanceField(tgt.x, tgt.z) };
    const f = this.way.field, at = (i: number, j: number) => f[j * TX + i] ?? -1;
    let [i, j] = tileOf(pos.x, pos.z), here = at(i, j);
    const near = () => { let b = here < 0 ? Infinity : here, bi = i, bj = j; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = at(i + di, j + dj); if (v >= 0 && v < b) { b = v; bi = i + di; bj = j + dj; } } i = bi; j = bj; here = b === Infinity ? -1 : b; };
    if (here < 0) near();
    if (here < 4) return null;
    const dist = here * TILE;
    // titik terjauh di jalur itu yang masih bisa dituju lurus: panah tidak pernah menunjuk ke dinding di samping pintu
    let x = pos.x, z = pos.z;
    for (let n = 0; n < 8; n++) { near(); if (n && !walkable(pos.x, pos.z, tileX(i), tileZ(j))) break; x = tileX(i); z = tileZ(j); }
    return { x, z, dist };
  }

  /** sudah berada di dalam Sea World (misi keluar lewat tangga timur) */
  private beenDown(): boolean { const p = this.player.position; return inSeaWorld(p.x, p.y, p.z); }

  /** seperti wayTo, untuk ruangan-ruangan Sea World */
  private seaWayTo(tgt: Target, pos: THREE.Vector3): { x: number; z: number; dist: number } | null {
    const [ti, tj] = seaTileOf(Math.max(-79, Math.min(79, tgt.x)), tgt.z), key = `${ti},${tj}`;
    if (this.seaWay?.key !== key) this.seaWay = { key, field: seaField(seaTileX(ti), seaTileZ(tj)) };
    const f = this.seaWay.field, at = (i: number, j: number) => (i < 0 || i >= SEA_TX ? -1 : f[j * SEA_TX + i] ?? -1);
    let [i, j] = seaTileOf(pos.x, pos.z), here = at(i, j);
    if (here < 0) { // berdiri di tepi perabot: mulai dari ubin kosong terdekat
      let b = Infinity, ti0 = i, tj0 = j;
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const v = at(i + di, j + dj), d = Math.hypot(seaTileX(i + di) - pos.x, seaTileZ(j + dj) - pos.z); if (v >= 0 && d < b) { b = d; here = v; ti0 = i + di; tj0 = j + dj; } }
      if (here < 0) return null;
      i = ti0; j = tj0;
    }
    if (here < 3 && seaWalkable(pos.x, pos.z, tgt.x, tgt.z)) return null;
    const dist = here * SEA_TILE;
    let x = seaTileX(i), z = seaTileZ(j);
    for (let n = 0; n < 12 && here > 0; n++) {
      let bi = i, bj = j, b = here;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = at(i + di, j + dj); if (v >= 0 && v < b && seaWalkable(seaTileX(i), seaTileZ(j), seaTileX(i + di), seaTileZ(j + dj))) { b = v; bi = i + di; bj = j + dj; } }
      if (b === here) break;
      i = bi; j = bj; here = b;
      if (n && !seaWalkable(pos.x, pos.z, seaTileX(i), seaTileZ(j))) break;
      x = seaTileX(i); z = seaTileZ(j);
    }
    return { x, z, dist };
  }

  /** keterangan langkah misi di bawah panah: selalu tampil, tidak bergantung pada checklist */
  private updateGoal(m: Mission | null): void {
    const st = m && this.step(m);
    if (!m || !st) {
      const all = MISSIONS.every((x) => this.s.missions[x.id]?.done);
      this.hud.setGoal(all ? '🏆 <b>All jobs done!</b><i>Semua misi selesai. Jelajahi kota sesukamu!</i>' : '');
      return;
    }
    this.hud.setGoal(`🎯 <b>${esc(m.title)}</b> <span>${this.prog(m.id).step + 1}/${m.steps.length}</span><br>${esc(stepObjective(st))}<i>${esc(this.hintId(m, st))}</i>`);
  }
  private hintId(m: Mission, st: Step): string {
    const who = 'npc' in st && st.type !== 'ride' ? `${NPC_BY_ID[st.npc].name} (${ZONES[zoneAt(this.npcs[st.npc].pos.x, this.npcs[st.npc].pos.z, this.npcs[st.npc].pos.y)].nameId})` : '';
    const left = st.type === 'collect' || st.type === 'tank' ? (st.type === 'tank' ? st.tanks : st.items).length - popcount(this.prog(m.id).got) : 0;
    return stepHintId(st, who, left);
  }

  private updateBeacon(tgt: Target | null, pos: THREE.Vector3): void {
    if (!this.beacon) {
      const g = new THREE.CylinderGeometry(0.55, 0.55, 16, 12, 8, true).translate(0, 8, 0);
      this.beacon = new THREE.Mesh(g, patchCurved(new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, fog: false })));
      this.beacon.frustumCulled = false;
      this.beacon.renderOrder = 5;
      this.scene.add(this.beacon);
    }
    const show = !!tgt && !tgt.under && !tgt.sea && !isUnder(pos.y) && !inSeaWorld(pos.x, pos.y, pos.z) && !this.room && !(tgt.y !== undefined && officeAt(tgt.x, tgt.y, tgt.z)) && Math.hypot(tgt.x - pos.x, tgt.z - pos.z) > 5;
    this.beacon.visible = show;
    if (show) this.beacon.position.set(tgt!.x, this.city.heightAt(tgt!.x, tgt!.z), tgt!.z);
  }

  // ================= panel =================
  openWardrobe(): void {
    const slots: [ItemSlot, string][] = [['jacket', 'Jackets · Jaket'], ['hat', 'Hats · Topi'], ['bag', 'Bags · Tas'], ['shoes', 'Shoes · Sepatu']];
    /** item terkunci yang sedang "dicoba" di pratinjau besar */
    let tryOn: string | null = null;
    /** kendaraan yang sudah diketuk sekali, menunggu ketukan kedua untuk membeli */
    let pick: string | null = null;
    const garage = () => `<h3 class="font-head text-[20px] mt-3 mb-1">Vehicles · Kendaraan <span class="text-[15px] opacity-70">(milikmu sendiri, pemain lain tidak bisa memakainya)</span></h3>
      <div class="grid gap-2" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${VEHICLES.map((v) => {
        const owned = this.s.vehicles.includes(v.id), on = this.s.vehicle === v.id;
        const status = on ? '✓ Dipilih' : owned ? 'Pilih' : this.s.coins < v.price ? `🔒 ${v.price} koin · kurang ${v.price - this.s.coins}` : pick === v.id ? `Ketuk lagi untuk beli · ${v.price}` : `Beli · ${v.price} koin`;
        return `<button class="card text-left p-1.5 ${pick === v.id ? 'trying' : ''}" style="${on ? 'background:#e6f7e3' : ''}" data-vehicle="${v.id}">
          <div class="thumb-box ${owned ? '' : 'locked'}" style="aspect-ratio:4/3"><img class="thumb" src="${outfitPreview.vehicle(v)}" alt="${esc(v.name)}" draggable="false"></div>
          <div class="text-[16px] mt-1 leading-tight">${esc(v.name)}</div><div class="text-[14px] opacity-70">${esc(v.nameId)}<br>${esc(status)}</div></button>`;
      }).join('')}</div>${this.s.vehicles.length ? '<div class="text-[15px] mt-1">Kendaraanmu diparkir di dekatmu dengan tanda 🚗. Dekati lalu tekan ✋, atau tekan tombol 🚗 (<b>G</b>) untuk memanggilnya. Saat mengemudi, tekan 👥 (<b>H</b>) untuk mengajak pemain lain menumpang.</div>' : ''}`;
    const pending = () => document.querySelectorAll<HTMLImageElement>('.modal img[data-thumb]:not([src])');
    const render = () => slots.map(([slot, label]) => `<h3 class="font-head text-[20px] mt-3 mb-1">${label}</h3>
      <div class="grid gap-2" style="grid-template-columns:repeat(auto-fill,minmax(128px,1fr))">${ITEMS.filter((i) => i.slot === slot).map((i) => {
        const owned = this.s.owned.includes(i.id);
        const eq = this.s.equipped[slot] === i.id;
        const fromMission = MISSIONS.find((m) => m.item === i.id);
        const status = eq ? '✓ Wearing' : tryOn === i.id && i.price && this.s.coins >= i.price ? `Tap again to buy · ${i.price}` : owned ? 'Wear' : i.price ? `Buy · ${i.price}` : `🔒 ${fromMission ? `"${fromMission.title}"` : 'Locked'}`;
        return `<button class="card text-left p-1.5 ${eq ? 'ok' : ''} ${tryOn === i.id ? 'trying' : ''}" style="${eq ? 'background:#e6f7e3' : ''}" data-item="${i.id}">
          <div class="thumb-box ${owned ? '' : 'locked'}"><img class="thumb" data-thumb="${i.id}" alt="${esc(i.name)}" draggable="false"><span class="dot" style="background:${i.variant === 'none' ? '#fff' : i.color}"></span></div>
          <div class="text-[16px] mt-1 leading-tight">${esc(i.name)}</div><div class="text-[14px] opacity-70">${esc(status)}</div></button>`;
      }).join('')}</div>`).join('');
    const look = () => tryOn ? { ...this.s.equipped, [ITEM_BY_ID[tryOn].slot]: tryOn } : this.s.equipped;
    const html = () => `<div class="flex justify-between items-start gap-3">
        <div class="flex gap-3 items-end">
          <img class="wira-preview" src="${outfitPreview.render(look(), 'full', 180, 240)}" alt="Wira" draggable="false">
          <div><h2>Wira's Wardrobe</h2><div class="opacity-70 text-[16px]">Lemari pakaian · ${ICON.coin.replace('width="22" height="22"', 'width="16" height="16" style="display:inline;vertical-align:-2px"')} ${this.s.coins} coins</div>
          ${tryOn ? `<div class="text-[15px] mt-1" style="color:#9b2226">Trying on: <b>${esc(ITEM_BY_ID[tryOn].name)}</b> <span class="opacity-70">· sedang dicoba</span></div>` : '<div class="text-[15px] opacity-60 mt-1">Tap a locked item to try it on · Ketuk item terkunci untuk mencoba</div>'}</div>
        </div><button class="ink-btn" data-close>Close ✕</button></div>
      ${garage()}
      <h3 class="font-head text-[20px] mt-3 mb-1">Full styles · Gaya lengkap <span class="text-[15px] opacity-70">(finish all jobs to buy · tamatkan semua misi)</span></h3><div data-styles></div>${render()}`;
    const mountStyles = () => mountStylePicker(document.querySelector<HTMLElement>('.modal [data-styles]')!, {
      state: () => ({ ...this.s, signedIn: true }),
      onWear: (st) => {
        if (!wearStyle(this.s, st)) return;
        tryOn = null;
        this.player.applyLook();
        this.save();
        setTimeout(redraw); // setelah pemilih gaya selesai menggambar dirinya
      },
    });
    // gambar 3D tiap item dibuat bertahap agar lemari langsung terbuka
    const fill = () => {
      const list = pending();
      if (!list.length || !this.hud.modalOpen) return;
      const t0 = performance.now();
      for (const img of list) {
        img.src = outfitPreview.item(img.dataset.thumb!);
        if (performance.now() - t0 > 24) break;
      }
      requestAnimationFrame(fill);
    };
    const redraw = () => { (document.querySelector('.modal') as HTMLElement).innerHTML = html(); mountStyles(); requestAnimationFrame(fill); };
    this.hud.modal(html(), (t) => {
      const car = t.closest<HTMLElement>('[data-vehicle]');
      if (car) {
        const v = VEHICLE_BY_ID[car.dataset.vehicle!], s = this.s;
        let bought = false;
        if (s.vehicles.includes(v.id)) { s.vehicle = v.id; pick = null; audio.sfx('click'); }
        else if (s.coins < v.price) { audio.sfx('wrong'); this.hud.toast(`Not enough coins yet! <span class="opacity-70">Kurang ${v.price - s.coins} koin lagi.</span>`); return; }
        else if (pick !== v.id) { pick = v.id; audio.sfx('click'); this.hud.toast(`Tap again to buy for ${v.price} coins · Ketuk lagi untuk membeli`); redraw(); return; }
        else if (buyVehicle(s, v)) { pick = null; bought = true; audio.sfx('levelup'); }
        if (bought) this.hud.closeModal(); // supaya kendaraan barunya langsung terlihat
        this.player.vehicleChanged(bought);
        this.save();
        void saves.flush();
        if (!bought) redraw();
        return;
      }
      const b = t.closest('[data-item]') as HTMLElement | null;
      if (!b) return;
      const item = ITEM_BY_ID[b.dataset.item!];
      if (!this.s.owned.includes(item.id)) {
        if (!item.price) { audio.sfx('wrong'); tryOn = item.id; this.hud.toast('Complete the mission to unlock this item!'); redraw(); return; }
        if (this.s.coins < item.price) { audio.sfx('wrong'); tryOn = item.id; this.hud.toast('Not enough coins yet!'); redraw(); return; }
        // harga mahal: ketukan pertama hanya mencoba, ketukan kedua membeli
        if (tryOn !== item.id) { audio.sfx('click'); tryOn = item.id; this.hud.toast(`Tap again to buy for ${item.price} coins · Ketuk lagi untuk membeli`); redraw(); return; }
        this.s.coins -= item.price;
        this.s.owned.push(item.id);
        audio.sfx('coin');
      } else audio.sfx('click');
      tryOn = null;
      this.s.equipped[item.slot] = item.id;
      this.player.applyLook();
      this.save();
      redraw();
    });
    mountStyles();
    requestAnimationFrame(fill);
  }

  openNotebook(tab: 'idioms' | 'words' | 'phrases' = 'idioms'): void {
    const done = MISSIONS.filter((m) => this.s.missions[m.id]?.done);
    const spk = (t: string) => `<button class="mini" data-say="${esc(t)}" aria-label="Listen">${ICON.speaker.replace('<svg', '<svg width="16" height="16"')}</button>`;
    const body = () => {
      if (tab === 'idioms') return MISSIONS.map((m) => this.s.missions[m.id]?.done
        ? `<div class="card mb-2"><div class="flex justify-between gap-2"><b class="text-[20px]">${esc(m.title)}</b>${spk(m.title + '. ' + m.example)}</div><div>${esc(m.meaning)} — <i class="opacity-75">${esc(m.meaningId)}</i></div><div class="text-[16px] opacity-80">"${esc(m.example)}"</div></div>`
        : `<div class="card mb-2 opacity-50">??? <span class="text-[15px]">(${ZONES[m.zone].nameId} · ${m.level})</span></div>`).join('');
      if (tab === 'words') return this.s.words.length ? `<div class="grid gap-2" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">${this.s.words.map((w) => { const v = VOCAB[w]; return v ? `<div class="card"><div class="flex justify-between"><b class="text-[20px]">${esc(w)}</b>${spk(w + '. ' + v[2])}</div><div class="text-[15px] opacity-70">${esc(v[0])} · ${esc(v[1])}</div><div class="text-[16px]">${esc(v[2])}</div></div>` : ''; }).join('')}</div>` : '<p>No words yet. Complete missions to collect new words!</p>';
      return this.s.phrases.length ? this.s.phrases.map((p) => `<div class="card mb-2 flex justify-between gap-2"><span>✓ ${esc(p)}</span>${spk(p)}</div>`).join('') : '<p>Correct answers from conversations appear here.</p>';
    };
    const st = this.s.stats;
    const acc = st.correct + st.wrong ? Math.round((st.correct / (st.correct + st.wrong)) * 100) : 0;
    const html = () => `<div class="flex justify-between items-start gap-2"><div><h2>Notebook</h2><div class="opacity-70 text-[16px]">${done.length}/${MISSIONS.length} idioms · ${this.s.words.length} words · ${st.deliveries} deliveries · ${acc}% accuracy</div></div><button class="ink-btn" data-close>Close ✕</button></div>
      <div class="tabs">${(['idioms', 'words', 'phrases'] as const).map((k) => `<button class="mini ${k === tab ? 'on' : ''}" data-tab="${k}">${{ idioms: 'Idioms', words: 'Words', phrases: 'Good phrases' }[k]}</button>`).join('')}</div>${body()}`;
    this.hud.modal(html(), (t) => {
      const tb = t.closest('[data-tab]') as HTMLElement | null;
      if (tb) { tab = tb.dataset.tab as typeof tab; audio.sfx('click'); (document.querySelector('.modal') as HTMLElement).innerHTML = html(); return; }
      const say = t.closest('[data-say]') as HTMLElement | null;
      if (say) void voice.speak(say.dataset.say!, 4);
    });
  }

  openMap(): void {
    const layer = layerAt(this.player.position.y), under = layer === 'tunnel', sea = layer === 'sea';
    const others = this.others().filter((o) => layerAt(o.y) === layer);
    this.hud.modal(`<div class="flex justify-between items-start gap-2"><div><h2>${under ? 'Tunnel Map' : sea ? 'Sea World Map' : 'City Map'}</h2><div class="opacity-70 text-[16px]">${under ? 'Peta trowongan · hanya bagian yang sudah kamu lewati yang tergambar' : sea ? 'Peta akuarium bawah laut · masuk dari barat, keluar di timur' : 'Peta kota & Pegunungan Salju · geser untuk melihat bagian lain, cubit atau roda tetikus untuk memperbesar'} · ▲ = kamu · ★ = tracked job · ● = pemain lain${under || !this.player.parkedAt() ? '' : ' · 🚗 = kendaraanmu'}</div></div><button class="ink-btn" data-close>Close ✕</button></div>
      <canvas id="map-canvas" class="w-full mt-2" style="border:2.5px solid #1d1a2b;border-radius:4px;aspect-ratio:${under ? '94/54' : sea ? '204/66' : '1/1'};max-height:70vh;background:${under ? '#1b1613' : sea ? '#0d3f5c' : '#5fb0cc'}"></canvas>`);
    const cv = document.getElementById('map-canvas') as HTMLCanvasElement;
    const m = this.s.tracked ? MISSION_BY_ID[this.s.tracked] : null;
    const st = m ? this.step(m) : undefined;
    let star: { x: number; z: number } | null = null;
    if (m && st) {
      const tgt = this.targetOf(m);
      star = tgt ?? (st.type === 'deliver' || st.type === 'listen' || m.zone === 'tunnel' || m.zone === 'seaworld' ? null : { x: ZONES[m.zone].center[0], z: ZONES[m.zone].center[1] });
    }
    if (under) {
      requestAnimationFrame(() => drawTunnelMap(cv, wasVisited, this.player.position, this.cameraYaw, star, others));
      return;
    }
    if (sea) {
      requestAnimationFrame(() => drawSeaMap(cv, this.player.position, this.cameraYaw, star, others));
      return;
    }
    cityMapView(cv, this.player.position, (view) => drawMap(cv, this.city.map, this.player.position, this.cameraYaw, star, others, this.player.parkedAt(), view));
  }

  openSettings(onChange: () => void): void {
    const s = this.s.settings;
    const row = (k: keyof typeof s, label: string, val: string) => `<button class="ink-btn w-full mt-2 flex justify-between" data-set="${k}"><span>${label}</span><b>${val}</b></button>`;
    const html = () => `<div class="flex justify-between items-start gap-2"><h2>Settings</h2><button class="ink-btn" data-close>Close ✕</button></div>
      ${row('music', 'Lo-fi music · Musik', s.music ? 'ON' : 'OFF')}
      ${row('voice', 'Auto voice for dialog · Suara otomatis', s.voice ? 'ON' : 'OFF')}
      ${row('hints', 'Indonesian hints on labels · Petunjuk ID', s.hints ? 'ON' : 'OFF')}
      ${row('keys', 'Keyboard · Kontrol', s.keys === 'wasd' ? 'WASD = walk · Jalan' : 'A·S·D·E = camera · Kamera')}
      ${canFullscreen() ? `<button class="ink-btn w-full mt-2 flex justify-between" data-fullscreen><span>Full screen · Layar penuh</span><b>${isFullscreen() ? 'ON' : 'OFF'}</b></button>` : ''}
      ${row('style', 'Visual style · Gaya visual', { cine: 'CINEMATIC · Sinematik', comic: 'CARTOON · Kartun', classic: 'CLASSIC · Klasik' }[s.style])}
      ${s.style === 'cine' ? row('dof', 'Depth of field · Latar buram', s.dof ? 'ON' : 'OFF') : ''}
      ${row('quality', 'Graphics · Grafis (shadows)', s.quality === 'high' ? 'HIGH' : 'LOW (mobile)')}
      <div class="mt-4 text-[16px] opacity-80">Voice: ${voice.available ? 'available' : 'not available in this browser'} · Progress is saved automatically.</div>
      <button class="ink-btn mt-3" data-reset style="background:#ffd0cc">Reset progress…</button>`;
    this.hud.modal(html(), (t) => {
      const b = t.closest('[data-set]') as HTMLElement | null;
      if (b) {
        const k = b.dataset.set as keyof typeof s;
        if (k === 'quality') s.quality = s.quality === 'high' ? 'low' : 'high';
        else if (k === 'style') s.style = s.style === 'cine' ? 'comic' : s.style === 'comic' ? 'classic' : 'cine';
        else if (k === 'keys') s.keys = s.keys === 'wasd' ? 'asde' : 'wasd';
        else (s[k] as boolean) = !s[k];
        audio.sfx('click');
        this.save();
        onChange();
        (document.querySelector('.modal') as HTMLElement).innerHTML = html();
        return;
      }
      if (t.closest('[data-fullscreen]')) {
        audio.sfx('click');
        void toggleFullscreen().then(() => { const m = document.querySelector('.modal'); if (m?.querySelector('[data-fullscreen]')) m.innerHTML = html(); });
        return;
      }
      if (t.closest('[data-reset]')) {
        (document.querySelector('.modal') as HTMLElement).innerHTML = `<h2>Reset progress?</h2><p>All missions, coins, and items will be deleted. / Semua progres akan dihapus.</p>
          <div class="flex gap-2"><button class="ink-btn" data-close>Cancel</button><button class="ink-btn" data-reset-yes style="background:#ffd0cc">Yes, reset</button></div>`;
        return;
      }
      if (t.closest('[data-reset-yes]')) {
        void saves.reset().then(() => { saves.stop(); location.reload(); });
      }
    });
  }
}

function popcount(n: number): number { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; }
