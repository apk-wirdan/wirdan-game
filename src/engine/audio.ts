/**
 * Musik latar lo-fi/cozy dan efek suara, semuanya disintesis dengan Web Audio
 * (tanpa file audio → ukuran unduhan kecil).
 */
const CAVE_MUSIC = new URL('../assets/trowongan.mp3', import.meta.url).href;
const CAVE_NEAR = new URL('../assets/trowongan-dekat.mp3', import.meta.url).href;

export class AudioSystem {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private nextBeat = 0;
  private beat = 0;
  musicOn = true;
  private musicVol = 0.5;
  /** suasana trowongan: dengung rendah, angin, dan tetesan air, ditambah musik seram (`eerieBus`) */
  private caveBus: GainNode | null = null;
  private caveOn = false;
  private caveTimer = 0;
  private eerieBus: GainNode | null = null;
  /** lapisan orkestra yang mengejar: menguat saat hantu mendekat */
  private dreadBus!: GainNode;
  private eerieLoad: Promise<void> | null = null;
  private dreadOn = 0;
  private ducked = false;
  private get eerieVol(): number { return this.musicOn && this.caveOn ? (this.ducked ? 0.1 : 0.3) : 0; }
  private get bgm(): number { return this.musicOn && !this.caveOn ? this.musicVol : 0; }

  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.bgm;
    this.musicBus.connect(lp);
    lp.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.7;
    this.sfxBus.connect(this.master);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // derak piringan hitam
    const crackle = ctx.createBufferSource();
    const cb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const cd = cb.getChannelData(0);
    for (let i = 0; i < cd.length; i++) cd[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.6 : (Math.random() * 2 - 1) * 0.012;
    crackle.buffer = cb;
    crackle.loop = true;
    const cg = ctx.createGain();
    cg.gain.value = 0.25;
    crackle.connect(cg).connect(this.musicBus);
    crackle.start();
    this.nextBeat = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 90);
    if (this.caveOn) this.applyCave(); // permainan dilanjutkan dari dalam trowongan
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(this.bgm, this.ctx.currentTime, 0.3);
    this.fadeEerie(0.3);
  }

  /** kecilkan musik saat suara (TTS) diputar */
  duck(on: boolean): void {
    this.ducked = on;
    this.fadeEerie(0.15);
    if (this.ctx && this.musicOn) this.musicBus.gain.setTargetAtTime(on ? this.bgm * 0.25 : this.bgm, this.ctx.currentTime, 0.15);
  }

  // ---------- trowongan ----------
  setCave(on: boolean): void {
    if (this.caveOn === on) return;
    this.caveOn = on;
    this.applyCave();
  }

  private applyCave(): void {
    const ctx = this.ctx, on = this.caveOn;
    if (!ctx) return;
    this.musicBus.gain.setTargetAtTime(this.bgm, ctx.currentTime, 0.4);
    if (on && !this.caveBus) this.buildCave(ctx);
    if (on) this.loadEerie(ctx);
    this.caveBus!.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.6);
    clearInterval(this.caveTimer);
    this.fadeEerie(on ? 1.6 : 0.5);
    if (on) this.caveTimer = window.setInterval(() => {
      const r = Math.random();
      if (r < 0.34) this.sfx('drip', 0.3 + Math.random() * 0.7);
      else if (r < 0.4) this.sfx('whisper', 0.6);
      else if (r < 0.43) this.sfx('creak', 0.6);
    }, 1300);
  }

  private buildCave(ctx: AudioContext): void {
    const bus = (this.caveBus = ctx.createGain());
    bus.gain.value = 0;
    bus.connect(this.master);
    this.buildEerie(ctx, this.master);
    // dengung sumbang yang naik-turun pelan
    for (const [f, v, lfo] of [[41, 0.2, 0.07], [43.6, 0.17, 0.05], [82.8, 0.05, 0.11], [116.5, 0.022, 0.09]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      o.type = f > 80 ? 'triangle' : 'sine';
      o.frequency.value = f;
      g.gain.value = v;
      l.frequency.value = lfo;
      lg.gain.value = v * 0.6;
      l.connect(lg).connect(g.gain);
      o.connect(g).connect(bus);
      o.start(); l.start();
    }
    const wind = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), wg = ctx.createGain(), wl = ctx.createOscillator(), wlg = ctx.createGain();
    wind.buffer = this.noise;
    wind.loop = true;
    bp.type = 'bandpass';
    bp.frequency.value = 380;
    bp.Q.value = 4;
    wg.gain.value = 0.09;
    wl.frequency.value = 0.08;
    wlg.gain.value = 210;
    wl.connect(wlg).connect(bp.frequency);
    wind.connect(bp).connect(wg).connect(bus);
    wind.start(); wl.start();
  }

  // ---------- musik seram ----------
  /**
   * Orkestra horor (dibuat oleh `dev/musik_trowongan.py`): dua rekaman yang berputar serempak.
   * Lapisan kedua (selo mengejar, genderang jantung, biola tinggi) hanya menguat saat hantu mendekat.
   */
  private buildEerie(ctx: AudioContext, out: AudioNode): void {
    const bus = (this.eerieBus = ctx.createGain());
    bus.gain.value = 0;
    bus.connect(out);
    this.dreadBus = ctx.createGain();
    this.dreadBus.gain.value = 0;
    this.dreadBus.connect(bus);
    this.loadEerie(ctx);
  }

  private loadEerie(ctx: AudioContext): void {
    const get = async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`musik ${r.status}`);
      return ctx.decodeAudioData(await r.arrayBuffer());
    };
    this.eerieLoad ??= Promise.all([get(CAVE_MUSIC), get(CAVE_NEAR)]).then((bufs) => {
      const t = ctx.currentTime + 0.05;
      bufs.forEach((buffer, i) => {
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = buffer;
        s.loop = true;
        // 1 detik di kedua ujung adalah bantalan agar jeda bawaan mp3 tidak terdengar
        s.loopStart = 1; s.loopEnd = i ? 17 : 65;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + 2.5);
        s.connect(g).connect(i ? this.dreadBus : this.eerieBus!);
        s.start(t, 1);
      });
    }).catch((e) => { console.warn('musik trowongan gagal dimuat', e); this.eerieLoad = null; }); // dicoba lagi saat masuk berikutnya
  }

  private fadeEerie(time: number): void { if (this.ctx && this.eerieBus) this.eerieBus.gain.setTargetAtTime(this.eerieVol, this.ctx.currentTime, time); }

  /** 0…1: seberapa dekat hantu */
  setDread(k: number): void {
    k = Math.min(1, Math.max(0, k));
    if (!this.ctx || !this.eerieBus || Math.abs(k - this.dreadOn) < 0.02 && k > 0 || k === this.dreadOn) return;
    this.dreadOn = k;
    this.dreadBus.gain.setTargetAtTime(k * 1.1, this.ctx.currentTime, 0.9);
  }

  /** nada yang meluncur dari f0 ke f1 (Hz), untuk jeritan, tawa, dan geraman */
  private slide(f0: number, f1: number, t: number, dur: number, vol: number, type: OscillatorType, wobble = 0): void {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (wobble) {
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = 27; lg.gain.value = wobble;
      l.connect(lg).connect(o.frequency);
      l.start(t); l.stop(t + dur + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.04, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // ---------- musik ----------
  private readonly bpm = 76;
  // Fmaj7 – Em7 – Dm7 – Cmaj7 (MIDI)
  private readonly chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
  private readonly scale = [72, 74, 76, 79, 81, 84];

  private schedule(): void {
    const ctx = this.ctx!;
    const spb = 60 / this.bpm / 2; // per 1/8
    while (this.nextBeat < ctx.currentTime + 0.35) {
      const t = this.nextBeat;
      const step = this.beat % 32;
      const chord = this.chords[Math.floor(this.beat / 8) % 4];
      const swing = step % 2 ? spb * 0.16 : 0;
      if (step % 8 === 0) {
        chord.forEach((n, i) => this.keys(n, t + i * 0.025, spb * 7.5, 0.05));
        this.tone(chord[0] - 12, t, spb * 6, 0.16, 'sine');
      }
      if (step % 8 === 4) this.tone(chord[2] - 12, t, spb * 3, 0.1, 'sine');
      if (step % 8 === 0 || step % 8 === 5) this.kick(t);
      if (step % 8 === 4) this.snare(t);
      if (step % 2 === 0 || Math.random() < 0.3) this.hat(t + swing, step % 2 ? 0.025 : 0.045);
      if (step % 2 === 0 && Math.random() < 0.22) this.keys(this.scale[Math.floor(Math.random() * this.scale.length)], t + swing, spb * 2.5, 0.045);
      this.nextBeat += spb;
      this.beat++;
    }
  }

  private freq(m: number): number { return 440 * Math.pow(2, (m - 69) / 12); }

  private keys(m: number, t: number, dur: number, vol: number): void {
    this.tone(m, t, dur, vol, 'triangle');
    this.tone(m + 12, t, dur * 0.5, vol * 0.25, 'sine');
  }

  private tone(m: number, t: number, dur: number, vol: number, type: OscillatorType, bus = this.musicBus): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = this.freq(m);
    o.detune.value = (Math.random() - 0.5) * 8;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private kick(t: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.3);
  }

  private noiseHit(t: number, dur: number, vol: number, type: BiquadFilterType, f: number, bus = this.musicBus): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(flt).connect(g).connect(bus);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }

  private snare(t: number): void { this.noiseHit(t, 0.18, 0.12, 'bandpass', 1800); }
  private hat(t: number, v: number): void { this.noiseHit(t, 0.05, v, 'highpass', 7000); }

  // ---------- efek suara ----------
  sfx(name: 'click' | 'pickup' | 'deliver' | 'correct' | 'wrong' | 'coin' | 'jump' | 'splash' | 'complete' | 'voice' | 'levelup' | 'honk' | 'beep' | 'boing' | 'ride'
    | 'whisper' | 'giggle' | 'growl' | 'hop' | 'step' | 'scrape' | 'drip' | 'creak' | 'heart' | 'match' | 'blow' | 'gate' | 'bubble' | 'camera' | 'dolphin' | 'howl', vol = 1): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    const b = this.sfxBus;
    const seq = (notes: number[], gap: number, dur: number, vol: number, type: OscillatorType = 'triangle') =>
      notes.forEach((n, i) => this.tone(n, t + i * gap, dur, vol, type, b));
    switch (name) {
      case 'click': seq([84], 0, 0.06, 0.08, 'square'); break;
      case 'pickup': seq([72, 79], 0.08, 0.25, 0.18); break;
      case 'deliver': seq([72, 76, 79, 84], 0.07, 0.35, 0.18); break;
      case 'correct': seq([79, 84], 0.1, 0.3, 0.2); break;
      case 'wrong': seq([55, 52], 0.12, 0.25, 0.14, 'sawtooth'); break;
      case 'coin': seq([88, 93], 0.05, 0.15, 0.1, 'square'); break;
      case 'jump': this.noiseHit(t, 0.12, 0.08, 'bandpass', 900, b); break;
      case 'splash': this.noiseHit(t, 0.6, 0.3, 'lowpass', 1200, b); break;
      case 'voice': seq([76, 81], 0.09, 0.2, 0.12, 'sine'); break;
      case 'complete': seq([67, 72, 76, 79, 84, 88], 0.09, 0.5, 0.17); break;
      case 'honk': // klakson mobil: dua nada bersamaan, dua kali
        for (const dt of [0, 0.32]) { this.tone(67, t + dt, 0.22, 0.13 * vol, 'square', b); this.tone(71, t + dt, 0.22, 0.11 * vol, 'square', b); }
        break;
      case 'beep': // klakson motor: tinggi & cepat
        for (const dt of [0, 0.16, 0.32]) this.tone(81, t + dt, 0.1, 0.1 * vol, 'square', b);
        break;
      case 'boing': seq([60, 67, 74, 79], 0.04, 0.2, 0.16, 'sine'); break;
      case 'ride': seq([72, 76, 79, 84, 88], 0.06, 0.3, 0.14); break;
      case 'whisper': for (let k = 0; k < 5; k++) this.noiseHit(t + k * (0.12 + Math.random() * 0.1), 0.13, 0.07 * vol, 'bandpass', 2200 + Math.random() * 2600, b); break;
      case 'giggle': for (let k = 0; k < 6; k++) this.slide(900 + (k % 2) * 210 - k * 28, 660 - k * 20, t + k * 0.12, 0.1, 0.1 * vol, 'triangle', 20); break;
      case 'growl': for (const f of [74, 79, 111]) this.slide(f, f * 0.62, t, 1.3, 0.2 * vol, 'sawtooth', 16); this.noiseHit(t, 1.1, 0.24 * vol, 'lowpass', 320, b); break;
      case 'hop': if (vol > 0.02) { this.slide(110, 45, t, 0.16, 0.42 * vol, 'sine'); this.noiseHit(t, 0.09, 0.2 * vol, 'lowpass', 700, b); } break;
      case 'step': if (vol > 0.02) { this.slide(70, 32, t, 0.26, 0.55 * vol, 'sine'); this.noiseHit(t, 0.14, 0.18 * vol, 'lowpass', 260, b); } break;
      case 'scrape': if (vol > 0.02) this.noiseHit(t, 0.75, 0.2 * vol, 'bandpass', 950, b); break;
      case 'bubble': for (let k = 0; k < 5; k++) { const f = 320 + Math.random() * 420; this.slide(f, f * 2.1, t + k * (0.07 + Math.random() * 0.08), 0.08, 0.05 * vol, 'sine'); } break;
      case 'camera': this.noiseHit(t, 0.05, 0.22 * vol, 'highpass', 3000, b); this.noiseHit(t + 0.09, 0.07, 0.16 * vol, 'bandpass', 1900, b); break;
      case 'dolphin': this.slide(1500, 3100, t, 0.22, 0.035 * vol, 'sine', 30); for (let k = 0; k < 7; k++) this.slide(2500, 1900, t + 0.3 + k * 0.05, 0.03, 0.03 * vol, 'triangle'); break;
      case 'howl': this.slide(290, 560, t, 0.5, 0.12 * vol, 'triangle', 5); this.slide(560, 500, t + 0.48, 0.8, 0.12 * vol, 'triangle', 7); this.slide(505, 300, t + 1.25, 0.6, 0.09 * vol, 'triangle', 5); break;
      case 'drip': this.slide(1500 + Math.random() * 700, 620, t, 0.07, 0.07 * vol, 'sine'); this.slide(1300, 560, t + 0.17, 0.06, 0.022 * vol, 'sine'); break;
      case 'creak': this.slide(190, 260, t, 0.7, 0.035 * vol, 'sawtooth', 30); break;
      case 'heart': for (const dt of [0, 0.2]) this.slide(64, 40, t + dt, 0.17, 0.5 * vol, 'sine'); break;
      case 'match': this.noiseHit(t, 0.32, 0.2 * vol, 'highpass', 3200, b); this.noiseHit(t + 0.1, 0.5, 0.09 * vol, 'bandpass', 900, b); break;
      case 'blow': this.noiseHit(t, 0.5, 0.28 * vol, 'bandpass', 600, b); break;
      case 'gate': this.slide(88, 52, t, 1.1, 0.16 * vol, 'sawtooth', 9); this.noiseHit(t + 0.85, 0.5, 0.36 * vol, 'lowpass', 240, b); break;
      case 'levelup': seq([72, 76, 79, 84, 79, 84, 91], 0.08, 0.4, 0.16); break;
    }
  }

  dispose(): void { clearInterval(this.timer); clearInterval(this.caveTimer); }
}

export const audio = new AudioSystem();
