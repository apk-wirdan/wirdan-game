import { esc } from '../ui/hud';

export interface Profile { id: string; name: string; address: string; age: number }
export interface Me {
  googleClientId: string;
  devLogin: boolean;
  session: { email: string; admin: boolean } | null;
  profile: Profile | null;
}

interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
}
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }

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

function loadGoogle(): Promise<GoogleId> {
  return new Promise((res, rej) => {
    if (window.google) { res(window.google.accounts.id); return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (window.google ? res(window.google.accounts.id) : rej(new Error('gsi')));
    s.onerror = () => rej(new Error('gsi'));
    document.head.appendChild(s);
  });
}

/** Tampilkan tombol "Masuk dengan Google" di dalam `box`; selesai setelah sesi dibuat. */
export function signIn(box: HTMLElement, me: Me): Promise<void> {
  return new Promise((done) => {
    box.innerHTML = `<div data-google style="display:flex;justify-content:center;min-height:44px"></div>
      ${me.devLogin ? '<form data-dev style="display:flex;gap:8px;margin-top:10px"><input class="field" name="email" type="email" required placeholder="email uji (khusus localhost)"><button class="ink-btn">Masuk</button></form>' : ''}
      <div data-err class="form-err" role="alert"></div>`;
    const err = box.querySelector<HTMLElement>('[data-err]')!;
    const attempt = (p: Promise<unknown>) => { err.textContent = ''; p.then(() => done(), (e: Error) => { err.innerHTML = esc(e.message); }); };
    if (me.googleClientId) {
      loadGoogle().then((g) => {
        g.initialize({ client_id: me.googleClientId, callback: (r) => attempt(post('/api/auth/google', { credential: r.credential })) });
        g.renderButton(box.querySelector<HTMLElement>('[data-google]')!, { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', locale: 'id' });
      }).catch(() => { err.textContent = 'Tombol Google gagal dimuat. Periksa internet atau pemblokir iklan, lalu muat ulang halaman.'; });
    } else if (!me.devLogin) {
      err.textContent = 'Login Google belum diatur. Admin: isi GOOGLE_CLIENT_ID di wrangler.toml (lihat README).';
    }
    box.querySelector('[data-dev]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      attempt(post('/api/auth/dev', { email: new FormData(e.target as HTMLFormElement).get('email') }));
    });
  });
}
