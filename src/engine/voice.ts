import { audio } from './audio';

/**
 * Suara bahasa Inggris untuk dialog & voice note (misi Listening).
 * Urutan: kapabilitas TTS platform (jika tersedia) → Web Speech API browser.
 */
interface ClaudeTTS {
  speak(text: string, opts?: { voice?: string; rate?: number; language?: string }): Promise<void>;
  stop(): void;
}

declare global {
  interface Window {
    claude?: {
      use?: (name: string) => Promise<unknown>;
      hot?: { snapshot(fn: () => unknown): void; ready?(fn: (data: unknown) => void): void; data?: unknown };
    };
  }
}

const VOICES = ['buttery', 'airy', 'glassy', 'rounded'];

class Voice {
  rate = 0.92;
  private platform: ClaudeTTS | null = null;
  private browserVoices: SpeechSynthesisVoice[] = [];
  speaking = false;
  private line = { who: '', until: 0 };

  /** kalimat baru tampil di dialog: mulut pembicaranya bergerak selama kira-kira waktu mengucapkannya */
  say(who: string, text: string): void { this.line = { who, until: performance.now() + Math.min(6000, 350 + text.length * 55) }; }
  /** nama pembicara yang mulutnya sedang bergerak */
  get mouth(): string { return performance.now() < this.line.until || this.speaking ? this.line.who : ''; }

  constructor() {
    const load = () => {
      if (!('speechSynthesis' in window)) return;
      this.browserVoices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
    };
    load();
    if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = load;
    void window.claude?.use?.('tts').then((t) => { this.platform = (t as ClaudeTTS) ?? null; }).catch(() => {});
  }

  get available(): boolean { return !!this.platform || 'speechSynthesis' in window; }

  stop(): void {
    this.line.until = 0;
    this.hush();
  }

  private hush(): void {
    try { this.platform?.stop(); } catch { /* abaikan */ }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    this.speaking = false;
    audio.duck(false);
  }

  /** voiceSeed: angka per-NPC supaya tiap warga punya suara berbeda */
  async speak(text: string, voiceSeed = 0, slow = false): Promise<void> {
    this.hush();
    const clean = text.replace(/[*_]/g, '');
    this.speaking = true;
    audio.duck(true);
    try {
      if (this.platform) {
        try {
          await this.platform.speak(clean, { voice: VOICES[voiceSeed % VOICES.length], rate: slow ? 0.8 : this.rate, language: 'en' });
          return;
        } catch {
          /* jatuh ke Web Speech */
        }
      }
      if (!('speechSynthesis' in window)) return;
      await new Promise<void>((resolve) => {
        const u = new SpeechSynthesisUtterance(clean);
        u.lang = 'en-US';
        if (this.browserVoices.length) u.voice = this.browserVoices[voiceSeed % this.browserVoices.length];
        u.rate = slow ? 0.8 : this.rate;
        u.pitch = 0.85 + ((voiceSeed * 37) % 40) / 100;
        u.onend = () => resolve();
        u.onerror = () => resolve();
        speechSynthesis.speak(u);
        setTimeout(resolve, 2000 + clean.length * 120);
      });
    } finally {
      this.speaking = false;
      audio.duck(false);
    }
  }
}

export const voice = new Voice();
