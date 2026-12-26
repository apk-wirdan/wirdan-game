import type * as THREE from 'three';

/** naikkan setiap kali membagikan pembaruan; tampil di layar judul agar mudah dicek apakah versi baru sudah terpasang */
export const BUILD = 'm44-14';

/** warna latar halaman & langit cadangan: inilah yang terlihat bila dunia 3D tidak tergambar */
const EMPTY = [[191, 234, 242], [200, 239, 230]];

/**
 * Penjaga layar kosong. Dunia 3D diperiksa berkala; bila tidak tergambar, `fix()` dipanggil sekali (grafis aman),
 * dan bila tetap kosong muncul panel berisi penyebabnya. Info hanya tampil di layar, tidak dikirim ke mana pun.
 */
export class ScreenGuard {
  errors: string[] = [];
  private t = 0;
  private bad = 0;
  private good = 0;
  private failed = 0;
  private fixed = false;
  private panel: HTMLElement | null = null;
  private probe = document.createElement('canvas');

  constructor(private canvas: HTMLCanvasElement, private renderer: THREE.WebGLRenderer, private fix: () => void, private extra: () => string) {
    this.probe.width = 32;
    this.probe.height = 18;
    renderer.debug.onShaderError = (gl, program, vs, fs) => {
      const log = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join(' / ');
      this.note(`shader: ${log || 'gagal dikompilasi'}`);
    };
    addEventListener('error', (e) => this.note(e.error ?? e.message));
    addEventListener('unhandledrejection', (e) => this.note(e.reason));
  }

  note(e: unknown): void {
    const s = (e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 5).join('\n')}` : String(e)).slice(0, 700);
    if (this.errors.length < 4 && !this.errors.includes(s)) { this.errors.push(s); console.error('[game]', e); }
  }

  /** satu frame gagal karena error */
  fail(e: unknown): void {
    this.note(e);
    this.failed++;
    if (this.failed === 5) this.repair();
    if (this.failed === 60) this.show();
  }

  /** panggil tepat setelah menggambar (isi kanvas masih bisa dibaca) */
  check(dt: number, skip: boolean): void {
    this.failed = 0;
    this.t += dt;
    if (skip || this.t < (this.good > 3 ? 15 : 0.7)) return;
    this.t = 0;
    if (!this.blank()) { this.good++; this.bad = 0; this.panel?.remove(); this.panel = null; return; }
    this.good = 0;
    this.bad++;
    if (this.bad === 2) this.repair();
    if (this.bad >= 5) this.show();
  }

  private blank(): boolean {
    const g = this.probe.getContext('2d', { willReadFrequently: true });
    if (!g) return false;
    g.clearRect(0, 0, 32, 18);
    g.drawImage(this.canvas, 0, 0, 32, 18);
    const d = g.getImageData(0, 0, 32, 18).data;
    // hampir semua titik kosong (boleh ada sisa kecil, mis. burung)
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 10 || d[i] + d[i + 1] + d[i + 2] < 6 || EMPTY.some((c) => c.every((v, k) => Math.abs(v - d[i + k]) < 4))) n++;
    }
    return n > 32 * 18 * 0.93;
  }

  private repair(): void {
    if (this.fixed) return;
    this.fixed = true;
    this.fix();
  }

  report(): string {
    const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    return [
      `Versi: ${BUILD}`,
      `Kartu grafis: ${ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`,
      `Browser: ${navigator.userAgent}`,
      `Kanvas: ${this.canvas.width}x${this.canvas.height} · layar ${innerWidth}x${innerHeight} · dpr ${devicePixelRatio}`,
      `WebGL terputus: ${gl.isContextLost() ? 'ya' : 'tidak'} · kode error GL: ${gl.getError()}`,
      this.extra(),
      `Error: ${this.errors.join('\n---\n') || 'tidak ada'}`,
    ].join('\n');
  }

  show(): void {
    if (this.panel) return;
    const p = this.panel = document.createElement('div');
    p.id = 'screen-guard';
    p.setAttribute('role', 'alert');
    p.style.cssText = 'position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:16px;pointer-events:none';
    p.innerHTML = `<div class="paper p-6" style="max-width:640px;width:100%;pointer-events:auto"><div class="font-head text-[24px]">Dunia 3D belum bisa digambar</div>
      <p class="text-[17px] mt-1">Progresmu aman. Foto atau salin info ini, lalu kirim ke pembuat game.</p>
      <textarea readonly class="field mt-2" rows="11" style="width:100%;font:13px/1.4 monospace;user-select:text"></textarea>
      <div class="flex gap-2 mt-3"><button class="ink-btn primary" data-copy>Salin info</button><button class="ink-btn" data-reload>Muat ulang</button></div></div>`;
    const box = p.querySelector('textarea')!;
    box.value = this.report();
    p.querySelector('[data-copy]')!.addEventListener('click', (e) => {
      box.select();
      void navigator.clipboard?.writeText(box.value).then(() => { (e.target as HTMLElement).textContent = 'Tersalin ✓'; }).catch(() => {});
    });
    p.querySelector('[data-reload]')!.addEventListener('click', () => location.reload());
    document.body.append(p);
  }
}
