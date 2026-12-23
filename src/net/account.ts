export interface Profile { id: string; name: string; address: string; age: number }
export interface Me {
  firebase: { apiKey: string; projectId: string } | null;
  devLogin: boolean;
  session: { email: string; admin: boolean } | null;
  profile: Profile | null;
}

export async function fetchMe(): Promise<Me> {
  const r = await fetch('/api/me', { cache: 'no-store' });
  if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) throw new Error(`me ${r.status}`);
  return await r.json() as Me;
}

/** POST JSON; melempar Error dengan pesan dari server bila ditolak */
export async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .catch(() => { throw new Error('Tidak bisa menghubungi server. Periksa internetmu.'); });
  const j = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? 'Server sedang bermasalah. Coba lagi.');
  return j;
}

export async function logout(): Promise<void> { await post('/api/auth/logout'); }

/** Siapkan login Firebase; mengembalikan fungsi yang membuka jendela Google dan menghasilkan ID token. */
async function firebaseLogin(cfg: { apiKey: string; projectId: string }): Promise<() => Promise<string>> {
  const [{ initializeApp }, auth] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  const app = initializeApp({ ...cfg, authDomain: `${cfg.projectId}.firebaseapp.com` });
  // sesi disimpan oleh server game sendiri, jadi Firebase tidak perlu mengingat akun di browser
  const a = auth.initializeAuth(app, { persistence: auth.inMemoryPersistence, popupRedirectResolver: auth.browserPopupRedirectResolver });
  a.languageCode = 'id';
  const google = new auth.GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' }); // komputer bersama: selalu tanya akun
  return async () => (await auth.signInWithPopup(a, google)).user.getIdToken();
}

const LOGIN_ERRORS: Record<string, string> = {
  'auth/popup-closed-by-user': '',
  'auth/cancelled-popup-request': '',
  'auth/popup-blocked': 'Jendela login diblokir browser. Izinkan pop-up untuk halaman ini, lalu coba lagi.',
  'auth/unauthorized-domain': 'Alamat game belum terdaftar. Admin: tambahkan di Firebase → Authentication → Settings → Authorized domains.',
  'auth/operation-not-allowed': 'Login Google belum aktif. Admin: aktifkan Google di Firebase → Authentication → Sign-in method.',
  'auth/configuration-not-found': 'Login Google belum aktif. Admin: aktifkan Google di Firebase → Authentication → Sign-in method.',
  'auth/internal-error': 'Layanan login Google tidak bisa dimuat. Periksa internet atau pemblokir iklan, lalu muat ulang halaman.',
  'auth/network-request-failed': 'Tidak bisa menghubungi Google. Periksa internetmu, lalu coba lagi.',
};
function loginError(e: unknown): Error {
  const code = (e as { code?: string }).code;
  if (!code?.startsWith('auth/')) return e as Error;
  if (code.startsWith('auth/api-key-not-valid')) return new Error('FIREBASE_API_KEY salah. Admin: salin ulang dari Firebase.');
  return new Error(LOGIN_ERRORS[code] ?? `Login Google gagal (${code}). Coba lagi.`);
}

const GOOGLE_ICON = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10 10 0 0 1-4.4 6.6v5.5h7.1c4.2-3.8 6.6-9.5 6.6-16.100z"/><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.400l-7.1-5.500c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.8-12.3-9H4.300v5.700A22 22 0 0 0 24 46z"/><path fill="#FBBC05" d="M11.7 28.200a13 13 0 0 1 0-8.400v-5.700H4.300a22 22 0 0 0 0 19.800z"/><path fill="#EA4335" d="M24 10.700c3.2 0 6.1 1.1 8.4 3.300l6.3-6.300A22 22 0 0 0 4.3 14.100l7.4 5.700c1.8-5.2 6.6-9.1 12.3-9.100z"/></svg>';

/** Tampilkan tombol "Masuk dengan Google" di dalam `box`; selesai setelah sesi dibuat. */
export function signIn(box: HTMLElement, me: Me): Promise<void> {
  return new Promise((done) => {
    box.innerHTML = `${me.firebase ? `<button data-google disabled class="google-btn">${GOOGLE_ICON} Masuk dengan Google</button>` : ''}
      ${me.devLogin ? '<form data-dev style="display:flex;gap:8px;margin-top:10px"><input class="field" name="email" type="email" required placeholder="email uji (khusus localhost)"><button class="ink-btn">Masuk</button></form>' : ''}
      <div data-err class="form-err" role="alert"></div>`;
    const err = box.querySelector<HTMLElement>('[data-err]')!;
    const btn = box.querySelector<HTMLButtonElement>('[data-google]');
    const attempt = async (p: Promise<unknown>) => {
      err.textContent = '';
      try { await p; done(); } catch (e) { err.textContent = loginError(e).message; }
    };
    if (me.firebase && btn) {
      // dimuat sebelum diklik: jendela Google harus terbuka langsung saat klik agar tidak diblokir
      firebaseLogin(me.firebase).then((popup) => {
        btn.disabled = false;
        btn.addEventListener('click', () => void attempt(popup().then((credential) => post('/api/auth/google', { credential }))));
      }).catch(() => { err.textContent = 'Login Google gagal dimuat. Periksa internetmu, lalu muat ulang halaman.'; });
    } else if (!me.devLogin) {
      err.textContent = 'Login Google belum diatur. Admin: isi FIREBASE_API_KEY dan FIREBASE_PROJECT_ID di wrangler.toml (lihat README).';
    }
    box.querySelector('[data-dev]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      void attempt(post('/api/auth/dev', { email: new FormData(e.target as HTMLFormElement).get('email') }));
    });
  });
}
