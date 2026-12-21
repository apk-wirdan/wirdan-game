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
    this.musicBus.gain.value = this.musicOn ? this.musicVol : 0;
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
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? this.musicVol : 0, this.ctx.currentTime, 0.3);
  }

  /** kecilkan musik saat suara (TTS) diputar */
  duck(on: boolean): void {
    if (this.ctx && this.musicOn) this.musicBus.gain.setTargetAtTime(on ? this.musicVol * 0.25 : this.musicVol, this.ctx.currentTime, 0.15);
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
  sfx(name: 'click' | 'pickup' | 'deliver' | 'correct' | 'wrong' | 'coin' | 'jump' | 'splash' | 'complete' | 'voice' | 'levelup' | 'honk' | 'beep' | 'boing' | 'ride', vol = 1): void {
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
      case 'levelup': seq([72, 76, 79, 84, 79, 84, 91], 0.08, 0.4, 0.16); break;
    }
  }

  dispose(): void { clearInterval(this.timer); }
}

export const audio = new AudioSystem();
