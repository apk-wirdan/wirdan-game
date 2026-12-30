import { WORLD_BOUNDS } from '../world/zones';

/** bagian peta yang sedang terlihat: titik tengah dan besarnya (piksel per satuan dunia) */
export interface MapView { x: number; z: number; s: number }

/**
 * Peta kota yang bisa digeser (seret), diperbesar (cubit, roda tetikus, tombol + / −), dan
 * dikembalikan ke posisi pemain. Berhenti sendiri saat kanvasnya hilang dari halaman.
 */
export function cityMapView(cv: HTMLCanvasElement, player: { x: number; z: number }, draw: (v: MapView) => void): void {
  const { x0, x1, z0, z1 } = WORLD_BOUNDS;
  const box = document.createElement('div');
  box.className = 'map-box';
  cv.replaceWith(box);
  box.append(cv);
  const tools = document.createElement('div');
  tools.className = 'map-tools';
  tools.innerHTML = '<button class="ink-btn" data-z="1.5" aria-label="Perbesar">＋</button><button class="ink-btn" data-z="0.67" aria-label="Perkecil">－</button><button class="ink-btn" data-z="me" aria-label="Ke posisiku">◎</button><button class="ink-btn" data-z="all" aria-label="Lihat seluruh peta">⛶</button>';
  box.append(tools);
  cv.style.touchAction = 'none';
  cv.style.cursor = 'grab';

  const v: MapView = { x: player.x, z: player.z, s: 2 };
  const whole = () => Math.min(cv.clientWidth / (x1 - x0), cv.clientHeight / (z1 - z0));
  let queued = false;
  const show = () => {
    // tidak bisa digeser sampai ke luar peta
    const least = whole();
    v.s = Math.min(9, Math.max(least, v.s));
    const hw = cv.clientWidth / v.s / 2, hh = cv.clientHeight / v.s / 2, fit = (p: number, a: number, b: number, h: number) => (b - a <= h * 2 ? (a + b) / 2 : Math.min(b - h, Math.max(a + h, p)));
    v.x = fit(v.x, x0, x1, hw);
    v.z = fit(v.z, z0, z1, hh);
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; if (cv.isConnected) draw(v); });
  };
  /** perbesar dengan titik (px, py) di kanvas tetap di tempatnya */
  const zoom = (k: number, px = cv.clientWidth / 2, py = cv.clientHeight / 2) => {
    const dx = px - cv.clientWidth / 2, dy = py - cv.clientHeight / 2, wx = v.x + dx / v.s, wz = v.z + dy / v.s;
    v.s = Math.min(9, Math.max(whole(), v.s * k));
    v.x = wx - dx / v.s;
    v.z = wz - dy / v.s;
    show();
  };
  const me = () => { v.s = Math.max(whole() * 1.15, Math.min(cv.clientWidth, cv.clientHeight) / 235); v.x = player.x; v.z = player.z; show(); };

  const fingers = new Map<number, { x: number; y: number }>();
  const at = (e: PointerEvent | WheelEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, at(e)); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', (e) => {
    const old = fingers.get(e.pointerId);
    if (!old) return;
    const p = at(e), other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, p);
    v.x -= (p.x - old.x) / v.s / fingers.size;
    v.z -= (p.y - old.y) / v.s / fingers.size;
    if (other) zoom(Math.hypot(p.x - other.x, p.y - other.y) / Math.max(1, Math.hypot(old.x - other.x, old.y - other.y)), (p.x + other.x) / 2, (p.y + other.y) / 2);
    else show();
  });
  const lift = (e: PointerEvent) => { fingers.delete(e.pointerId); if (!fingers.size) cv.style.cursor = 'grab'; };
  cv.addEventListener('pointerup', lift);
  cv.addEventListener('pointercancel', lift);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e); zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
  tools.addEventListener('click', (e) => {
    const z = (e.target as HTMLElement).closest<HTMLElement>('[data-z]')?.dataset.z;
    if (z === 'me') me(); else if (z === 'all') { v.s = 0; show(); } else if (z) zoom(Number(z));
  });
  new ResizeObserver((_, o) => { if (cv.isConnected) show(); else o.disconnect(); }).observe(cv);
  requestAnimationFrame(me);
}
