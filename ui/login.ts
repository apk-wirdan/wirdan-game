import { fetchMe, logout, post, signIn, type Me, type Profile } from '../net/account';
import { esc } from './hud';

const card = (body: string, compact = false) => `<div class="paper p-6 text-center paper-tilt" style="max-width:520px;width:100%">
  <h1 class="logo"${compact ? ' style="font-size:40px"' : ''}>Wirdan-Game</h1>${body}</div>`;

/** Mode sendiri tanpa server: `npm run dev` atau halaman artifact. */
const canPlaySolo = () => import.meta.env.DEV || !!window.claude;

export interface Account { email: string; admin: boolean; profile: Profile }

/**
 * Pintu masuk game: login Google lalu isi biodata.
 * Mengembalikan akun pemain, atau null bila game berjalan tanpa server.
 */
export async function requireAccount(root: HTMLElement, legacyId: string | null, onRegistered: (id: string) => void, mountStyles: (box: HTMLElement) => void): Promise<Account | null> {
  for (;;) {
    let me: Me;
    try {
      me = await fetchMe();
    } catch {
      if (canPlaySolo()) return null;
      root.innerHTML = card(`<p class="text-[18px] mt-3">Server game belum bisa dihubungi.</p>
        <button class="ink-btn primary mt-3" data-retry>Coba lagi</button>`);
      await new Promise((r) => root.querySelector('[data-retry]')!.addEventListener('click', r, { once: true }));
      continue;
    }
    if (!me.session) {
      root.innerHTML = card(`<div class="font-head text-[22px] mt-2">City Courier · English Adventure</div>
        <p class="text-[18px] mt-2 leading-snug">Pilih gayamu, lalu masuk dengan akun Gmail untuk bermain bersama teman.</p>
        <div data-styles></div>
        <div class="mt-3" data-signin></div>
        <p class="text-[14px] mt-2"><a href="/privasi" style="text-decoration:underline">Kebijakan privasi</a></p>`);
      mountStyles(root.querySelector<HTMLElement>('[data-styles]')!);
      await signIn(root.querySelector<HTMLElement>('[data-signin]')!, me);
      continue;
    }
    if (!me.profile) {
      const profile = await profileForm(root, me.session.email, null, legacyId);
      if (profile) onRegistered(profile.id);
      continue;
    }
    return { ...me.session, profile: me.profile };
  }
}

/** Formulir biodata: pendaftaran (`old` null) atau perubahan. Mengembalikan null bila dibatalkan / ganti akun. */
export function profileForm(root: HTMLElement, email: string, old: Profile | null, legacyId: string | null = null): Promise<Profile | null> {
  return new Promise((done) => {
    root.innerHTML = card(`<form class="text-left mt-3">
      <div class="font-head text-[22px]">${old ? 'Ubah biodata' : 'Daftar pemain baru'}</div>
      <div class="text-[15px] opacity-70">${esc(email)}</div>
      <label class="field-label">Nama <span class="opacity-60">(terlihat oleh pemain lain)</span>
        <input class="field" name="name" required minlength="2" maxlength="24" autocomplete="name" value="${esc(old?.name ?? '')}"></label>
      <label class="field-label">Alamat <span class="opacity-60">(hanya dilihat admin)</span>
        <textarea class="field" name="address" required minlength="5" maxlength="200" rows="2" autocomplete="street-address">${esc(old?.address ?? '')}</textarea></label>
      <label class="field-label">Umur <span class="opacity-60">(hanya dilihat admin)</span>
        <input class="field" name="age" type="number" required min="5" max="100" inputmode="numeric" value="${old?.age ?? ''}"></label>
      <label class="flex gap-2 mt-3 text-[15px] leading-snug"><input type="checkbox" name="consent" required ${old ? 'checked' : ''} style="width:22px;height:22px;flex:none">
        <span>Saya setuju nama, email, alamat, umur, lokasi di dalam game, misi, dan isi chat disimpan serta dapat dilihat admin. Bila umur di bawah 18 tahun, orang tua/wali sudah mengizinkan. <a href="/privasi" target="_blank" style="text-decoration:underline">Kebijakan privasi</a></span></label>
      <div class="form-err" role="alert"></div>
      <div class="flex gap-2 mt-3"><button class="ink-btn primary flex-1 text-center">${old ? 'Simpan' : 'Daftar & main ▸'}</button>
        <button type="button" class="ink-btn" data-cancel>${old ? 'Batal' : 'Ganti akun'}</button></div>
    </form>`, true);
    const form = root.querySelector('form')!;
    const err = form.querySelector<HTMLElement>('.form-err')!;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const btn = form.querySelector<HTMLButtonElement>('.primary')!;
      btn.disabled = true;
      err.textContent = '';
      try {
        const r = await post<{ profile: Profile }>('/api/register', {
          name: f.get('name'), address: f.get('address'), age: Number(f.get('age')), consent: f.get('consent') === 'on', legacyId,
        });
        done(r.profile);
      } catch (x) {
        err.textContent = (x as Error).message;
        btn.disabled = false;
      }
    });
    form.querySelector('[data-cancel]')!.addEventListener('click', async () => {
      if (!old) await logout().catch(() => {});
      done(null);
    });
  });
}

/** Konfirmasi hapus akun. Mengembalikan true bila akun sudah dihapus di server. */
export function deleteAccount(root: HTMLElement, email: string): Promise<boolean> {
  return new Promise((done) => {
    root.innerHTML = card(`<div class="font-head text-[22px] mt-3">Hapus akun?</div>
      <div class="text-[15px] opacity-70">${esc(email)}</div>
      <p class="text-[17px] mt-2 leading-snug">Biodata, progres, koin, dan chat akan dihapus permanen. Ini tidak bisa dibatalkan.</p>
      <div class="form-err" role="alert"></div>
      <div class="flex flex-col gap-2 mt-3"><button class="ink-btn primary text-center" data-cancel>Batal</button>
        <button class="ink-btn text-center" data-delete>Ya, hapus permanen</button></div>`, true);
    const del = root.querySelector<HTMLButtonElement>('[data-delete]')!;
    root.querySelector('[data-cancel]')!.addEventListener('click', () => done(false));
    del.addEventListener('click', async () => {
      del.disabled = true;
      try { await post('/api/account/delete'); done(true); } catch (x) {
        root.querySelector('.form-err')!.textContent = (x as Error).message;
        del.disabled = false;
      }
    });
  });
}
