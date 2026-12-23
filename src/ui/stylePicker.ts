import { audio } from '../engine/audio';
import { STYLES, styleCost, wornStyle, type Style } from '../game/data/styles';
import type { ItemSlot } from '../game/data/items';
import { outfitPreview } from './outfitPreview';

export interface StylePickerOptions {
  /** isi dompet & lemari; `signedIn` false = belum login, gaya terkunci hanya bisa dicoba */
  state(): { coins: number; owned: string[]; equipped: Record<ItemSlot, string>; signedIn: boolean };
  /** pemain memakai gaya (koin sudah pasti cukup) */
  onWear(s: Style): void;
}

/** Pemilih gaya lengkap: pratinjau besar + deretan kartu. Gaya terkunci dibuka dengan koin. */
export function mountStylePicker(box: HTMLElement, opt: StylePickerOptions): void {
  let picked: Style | undefined = wornStyle(opt.state().equipped);
  box.className = 'style-picker';

  const draw = () => {
    const s = opt.state();
    const worn = wornStyle(s.equipped);
    const cost = picked ? styleCost(s.owned, picked) : 0;
    let action = '';
    if (!picked) action = '<span>Outfit campuranmu sendiri</span>';
    else if (cost && !s.signedIn) action = `<span>🔒 ${cost} koin. Masuk, lalu kumpulkan koin dari misi.</span>`;
    else if (cost > s.coins) action = `<span>🔒 ${cost} koin. Kurang ${cost - s.coins} koin lagi.</span>`;
    else if (cost) action = `<button type="button" class="mini on" data-buy>Buka · ${cost} koin</button>`;
    else action = `<span class="ok">✓ ${worn === picked ? 'Dipakai' : 'Dimiliki'}</span>`;
    const scroll = box.querySelector('.style-strip')?.scrollLeft ?? 0;
    const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-style]')?.dataset.style;
    box.innerHTML = `<div class="style-stage">
        <img alt="" draggable="false" src="${outfitPreview.render(picked?.equip ?? s.equipped, 'full', 270, 360)}">
        <div class="style-info"><b>${picked?.name ?? 'My Mix'}</b><i>${picked?.nameId ?? 'Gaya campuran'}</i>
          ${s.signedIn ? `<small>Koinmu: ${s.coins}</small>` : ''}<div class="style-action" aria-live="polite">${action}</div></div></div>
      <div class="style-strip">${STYLES.map((x) => {
        const c = styleCost(s.owned, x);
        return `<button type="button" class="style-card ${x === picked ? 'on' : ''}" data-style="${x.id}" aria-pressed="${x === picked}">
          <span class="thumb-box ${c ? 'locked' : ''}"><img class="thumb" data-style-thumb="${x.id}" alt="" draggable="false"></span>
          <span>${x.name}</span><small>${x === worn ? '✓ Dipakai' : c ? `${c} koin` : 'Gratis dipakai'}</small></button>`;
      }).join('')}</div>`;
    box.querySelector('.style-strip')!.scrollLeft = scroll;
    if (focused) box.querySelector<HTMLElement>(`[data-style="${focused}"]`)?.focus({ preventScroll: true });
    requestAnimationFrame(fill);
  };

  // gambar 3D dibuat bertahap agar layar langsung tampil
  const fill = () => {
    if (!box.isConnected) return;
    const t0 = performance.now();
    for (const img of box.querySelectorAll<HTMLImageElement>('img[data-style-thumb]:not([src])')) {
      img.src = outfitPreview.render(STYLES.find((x) => x.id === img.dataset.styleThumb)!.equip, 'full', 135, 180);
      if (performance.now() - t0 > 24) { requestAnimationFrame(fill); return; }
    }
  };

  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const id = t.closest<HTMLElement>('[data-style]')?.dataset.style;
    if (id) {
      picked = STYLES.find((x) => x.id === id)!;
      if (!styleCost(opt.state().owned, picked)) opt.onWear(picked);
      audio.sfx('click');
      draw();
    } else if (t.closest('[data-buy]') && picked) {
      opt.onWear(picked);
      audio.sfx('coin');
      draw();
    }
  });
  draw();
}
