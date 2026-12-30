/**
 * Browser bisa memutus WebGL saat kartu grafis kewalahan, drivernya di-reset, atau komputer bangun dari tidur.
 * Tanpa penanganan, dunia 3D hilang dan yang tersisa hanya tombol-tombol HUD di atas latar biru muda.
 */
export function watchGpu(canvas: HTMLCanvasElement) {
  const st = { lost: false, onLost: () => {}, onRestored: () => {} };
  let box: HTMLElement | null = null, timer = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // izinkan browser memulihkannya
    st.lost = true;
    box?.remove();
    box = document.createElement('div');
    box.id = 'gpu-lost';
    box.setAttribute('role', 'alert');
    box.style.cssText = 'position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:16px;background:#bfeaf2';
    box.innerHTML = `<div class="paper p-6 text-center" style="max-width:460px"><div class="font-head text-[24px]">Memulihkan gambar…</div>
      <p class="text-[17px] mt-2">Kartu grafis perangkatmu terputus sebentar. Progresmu aman.</p>
      <div data-more hidden><p class="text-[16px] mt-2">Belum pulih juga. Muat ulang halaman; game akan memakai grafis ringan.</p>
      <button class="ink-btn primary mt-3">Muat ulang</button></div></div>`;
    box.querySelector('button')!.addEventListener('click', () => location.reload());
    document.body.append(box);
    clearTimeout(timer);
    timer = window.setTimeout(() => box?.querySelector('[data-more]')?.removeAttribute('hidden'), 4000);
    st.onLost();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(timer);
    box?.remove();
    box = null;
    st.lost = false;
    st.onRestored();
  });
  return st;
}
