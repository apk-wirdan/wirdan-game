/**
 * Layar penuh. Browser hanya mengizinkannya setelah sentuhan/klik, jadi game memintanya pada
 * ketukan pertama di layar login/judul, lalu sekali lagi saat tombol main ditekan.
 * iPhone tidak mendukung ini di browser; di sana layar penuh didapat lewat "Tambah ke Layar Utama".
 */
type FsDoc = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
const doc = document as FsDoc, page = document.documentElement as FsEl;
const KEY = 'wirdan-fullscreen';

export const canFullscreen = (): boolean => !!(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
export const isFullscreen = (): boolean => !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
/** dibuka dari ikon di layar utama: sudah tanpa bilah alamat */
const isInstalled = (): boolean => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!(navigator as { standalone?: boolean }).standalone;
export const needsHomeScreen = (): boolean => !canFullscreen() && !isInstalled() && /iPhone|iPod/.test(navigator.userAgent);

const wanted = (): boolean => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };

async function enter(): Promise<void> {
  if (!canFullscreen() || isFullscreen()) return;
  try {
    if (page.requestFullscreen) await page.requestFullscreen({ navigationUI: 'hide' });
    else page.webkitRequestFullscreen?.();
    // Esc menutup jendela di dalam game; keluar layar penuh = tahan Esc (Chrome/Edge di komputer)
    await (navigator as { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard?.lock?.(['Escape']);
  } catch { /* ditolak browser: game tetap jalan di jendela biasa */ }
}

/** tombol di Pengaturan; pilihan diingat untuk kunjungan berikutnya */
export async function toggleFullscreen(): Promise<void> {
  const on = !isFullscreen();
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* abaikan */ }
  if (on) await enter();
  else if (doc.exitFullscreen) await doc.exitFullscreen().catch(() => {});
  else doc.webkitExitFullscreen?.();
}

/** Minta layar penuh pada klik sebelum permainan dimulai. Panggil fungsi hasilnya saat permainan sudah dimulai. */
export function autoFullscreen(): () => void {
  let asked = false;
  const onClick = (e: MouseEvent) => {
    const t = e.target as HTMLElement;
    const play = !!t.closest('[data-start]');
    // tombol Google dilewati: izin kliknya harus dipakai untuk membuka jendela login, kalau tidak jendelanya diblokir
    if (!wanted() || (asked && !play) || t.closest('[data-google], [data-act="logout"], a, input, textarea, label')) return;
    asked = true;
    void enter();
  };
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
