/**
 * Musik latar lo-fi/cozy dan efek suara, semuanya disintesis dengan Web Audio
 * (tanpa file audio → ukuran unduhan kecil).
 */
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
  /** suasana bawah tanah: musik kota diganti lagu seram, dengung rendah, angin, dan tetesan air */
  private caveBus: GainNode | null = null;
  private caveOn = false;
  private caveTimer = 0;
  /** lagu seram ruang bawah tanah; ikut pengaturan musik */
  private eerieBus: GainNode | null = null;
  private eerieTimer = 0;
  private eerieNext = 0;
  private eerieBeat = 0;
  private get eerie(): number { return this.musicOn && this.caveOn ? 0.6 : 0; }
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
    // progres tersimpan bisa langsung mulai di bawah tanah, sebelum audio diizinkan browser
    if (this.caveOn) { this.caveOn = false; this.setCave(true); }
  }

  private setBuses(k: number, glide: number): void {
    const t = this.ctx!.currentTime;
    this.musicBus.gain.setTargetAtTime(this.bgm * k, t, glide);
    this.eerieBus?.gain.setTargetAtTime(this.eerie * k, t, glide);
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx) this.setBuses(1, 0.3);
  }

  /** kecilkan musik saat suara (TTS) diputar */
  duck(on: boolean): void {
    if (this.ctx && this.musicOn) this.setBuses(on ? 0.25 : 1, 0.15);
  }

  // ---------- trowongan ----------
  setCave(on: boolean): void {
    if (this.caveOn === on) return;
    this.caveOn = on;
    const ctx = this.ctx;
    if (!ctx) return;
    if (on && !this.caveBus) { this.buildCave(ctx); this.buildEerie(ctx); }
    this.setBuses(1, 0.6);
    this.caveBus!.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.6);
    clearInterval(this.caveTimer);
    clearInterval(this.eerieTimer);
    if (on) {
      // lagu selalu mulai dari awal setiap kali pemain masuk
      this.eerieBeat = 0;
      this.eerieNext = ctx.currentTime + 0.8;
      this.eerieTimer = window.setInterval(() => this.scheduleEerie(), 90);
    }
    if (on) this.caveTimer = window.setInterval(() => {
      const r = Math.random();
      if (r < 0.34) this.sfx('drip', 0.3 + Math.random() * 0.7);
      else if (r < 0.37) this.sfx('creak', 0.5);
    }, 1300);
  }

  private buildCave(ctx: AudioContext): void {
    const bus = (this.caveBus = ctx.createGain());
    bus.gain.value = 0;
    bus.connect(this.master);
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

  // ---------- lagu seram: waltz kotak musik tua dalam D minor ----------
  /** satu angka = 1/8 ketukan (6 per birama), 0 = diam; lagu asli untuk game ini */
  private readonly eerieTune = [
    [74, 0, 77, 0, 81, 0], [80, 0, 0, 0, 77, 0], [79, 0, 76, 0, 73, 0], [74, 0, 0, 0, 0, 0],
    [74, 0, 77, 0, 82, 0], [81, 0, 0, 0, 80, 81], [77, 0, 75, 0, 74, 0], [73, 0, 0, 0, 0, 0],
    [70, 0, 74, 0, 79, 0], [77, 0, 0, 0, 74, 0], [76, 0, 73, 0, 70, 0], [69, 0, 0, 0, 0, 0],
    [74, 0, 77, 0, 81, 0], [80, 0, 77, 0, 74, 0], [75, 0, 73, 0, 70, 73], [74, 0, 0, 0, 0, 0],
  ];
  // Dm Bdim A7 Dm | Gm Dm Bdim A | Gm Dm A7 A | Dm Bdim A7 Dm
  private readonly eerieChords = [
    [38, 57, 62, 65], [35, 56, 62, 65], [33, 55, 61, 64], [38, 57, 62, 65], [43, 58, 62, 67], [38, 57, 62, 65], [35, 56, 62, 65], [33, 57, 61, 64],
    [43, 58, 62, 67], [38, 57, 62, 65], [33, 55, 61, 64], [33, 57, 61, 64], [38, 57, 62, 65], [35, 56, 62, 65], [33, 55, 61, 64], [38, 57, 62, 65],
  ];

  private buildEerie(ctx: AudioContext): void {
    const bus = (this.eerieBus = ctx.createGain());
    bus.gain.value = 0;
    bus.connect(this.master);
    // gema aula batu
    const echo = ctx.createDelay(1), back = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
    echo.delayTime.value = 0.43;
    back.gain.value = 0.46;
    lp.type = 'lowpass';
    lp.frequency.value = 1700;
    wet.gain.value = 0.42;
    bus.connect(echo);
    echo.connect(lp).connect(back).connect(echo);
    lp.connect(wet).connect(this.master);
  }

  private scheduleEerie(): void {
    const ctx = this.ctx!, bus = this.eerieBus!, e = 0.36; // panjang 1/8
    // tab yang lama tertidur: lanjut dari sekarang, jangan mengejar nada yang terlewat
    if (this.eerieNext < ctx.currentTime) this.eerieNext = ctx.currentTime + 0.05;
    while (this.eerieNext < ctx.currentTime + 0.35) {
      const t = this.eerieNext, step = this.eerieBeat % 6, bar = Math.floor(this.eerieBeat / 6);
      // empat birama pertama tiap putaran hanya iringan, lalu melodi 16 birama
      const at = bar % 20, chord = this.eerieChords[at < 4 ? at : at - 4], note = at < 4 ? 0 : this.eerieTune[at - 4][step];
      if (step === 0) {
        this.tone(chord[0], t, e * 6.5, 0.2, 'sine', bus);
        this.tone(chord[0] + 12, t, e * 5, 0.05, 'triangle', bus);
        // paduan suara jauh yang membengkak pelan, tiap dua birama
        if (bar % 2 === 0) for (const n of chord.slice(1)) this.swell(n, t, e * 12.5, 0.026, bus);
      } else if (step === 2 || step === 4) for (const n of chord.slice(1)) this.tone(n, t, e * 1.4, 0.022, 'triangle', bus);
      if (note) {
        const late = t + Math.random() * 0.03; // pegas kotak musik yang sudah tua
        this.tone(note + 12, late, 1.9, 0.075, 'sine', bus);
        this.tone(note + 24, late, 0.7, 0.02, 'triangle', bus);
        this.tone(note + 12.22, late, 1.2, 0.022, 'sine', bus);
      }
      this.eerieNext += e * (at >= 18 ? 1.06 : 1);
      this.eerieBeat++;
    }
  }

  private swell(m: number, t: number, dur: number, vol: number, bus: AudioNode): void {
    const ctx = this.ctx!, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.45);
    g.gain.linearRampToValueAtTime(0, t + dur);
    lp.connect(g).connect(bus);
    for (const cents of [-11, 9]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = this.freq(m);
      o.detune.value = cents;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  /** nada yang meluncur dari f0 ke f1 (Hz), untuk tawa dan geraman */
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
    | 'whisper' | 'giggle' | 'growl' | 'hop' | 'step' | 'scrape' | 'drip' | 'creak' | 'heart' | 'match' | 'blow' | 'gate', vol = 1): void {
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
      case 'drip': this.slide(1500 + Math.random() * 700, 620, t, 0.07, 0.07 * vol, 'sine'); this.slide(1300, 560, t + 0.17, 0.06, 0.022 * vol, 'sine'); break;
      case 'creak': this.slide(190, 260, t, 0.7, 0.035 * vol, 'sawtooth', 30); break;
      case 'heart': for (const dt of [0, 0.2]) this.slide(64, 40, t + dt, 0.17, 0.5 * vol, 'sine'); break;
      case 'match': this.noiseHit(t, 0.32, 0.2 * vol, 'highpass', 3200, b); this.noiseHit(t + 0.1, 0.5, 0.09 * vol, 'bandpass', 900, b); break;
      case 'blow': this.noiseHit(t, 0.5, 0.28 * vol, 'bandpass', 600, b); break;
      case 'gate': this.slide(88, 52, t, 1.1, 0.16 * vol, 'sawtooth', 9); this.noiseHit(t + 0.85, 0.5, 0.36 * vol, 'lowpass', 240, b); break;
      case 'levelup': seq([72, 76, 79, 84, 79, 84, 91], 0.08, 0.4, 0.16); break;
    }
  }

  dispose(): void { clearInterval(this.timer); clearInterval(this.caveTimer); clearInterval(this.eerieTimer); }
}

export const audio = new AudioSystem();
