import type { Env } from './env';
import type { GoogleUser } from './firebase';

const COOKIE = 'wirdan_session';
const DAYS = 30;

export interface Session extends GoogleUser { admin: boolean }

const list = (s: string | undefined) => (s ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
export const isAdminEmail = (email: string, env: Env) => list(env.ADMIN_EMAILS).includes(email.toLowerCase());

export function emailAllowed(email: string, env: Env): boolean {
  const domains = list(env.ALLOWED_EMAIL_DOMAINS);
  return isAdminEmail(email, env) || (domains.length ? domains : ['gmail.com']).includes(email.split('@').pop()!);
}

async function hash(token: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function cookieToken(req: Request): string | null {
  return req.headers.get('Cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`))?.[1] ?? null;
}

function cookie(req: Request, value: string, maxAge: number): string {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

/** Buat sesi baru; di D1 hanya hash token yang disimpan. Mengembalikan isi Set-Cookie. */
export async function createSession(req: Request, u: GoogleUser, env: Env): Promise<string> {
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, google_sub, email, expires_at) VALUES (?, ?, ?, ?)')
      .bind(await hash(token), u.sub, u.email, now + DAYS * 86400_000),
  ]);
  return cookie(req, token, DAYS * 86400);
}

export async function getSession(req: Request, env: Env): Promise<Session | null> {
  const token = cookieToken(req);
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT s.google_sub AS sub, s.email FROM sessions s WHERE s.token_hash = ?1 AND s.expires_at > ?2
       AND NOT EXISTS (SELECT 1 FROM sessions b WHERE b.token_hash = '${BLOCK}' || s.google_sub)`,
  ).bind(await hash(token), Date.now()).first<GoogleUser>();
  return row && { ...row, admin: isAdminEmail(row.email, env) };
}

/*
 * Akun diblokir. Agar struktur database tidak berubah, tandanya disimpan sebagai baris khusus di tabel
 * `sessions`: token_hash = 'blokir:<google_sub>' tanpa kedaluwarsa. Baris ini tidak bisa dipakai login
 * karena token asli selalu berupa hash 64 digit heksadesimal.
 */
export const BLOCK = 'blokir:';
const FOREVER = Number.MAX_SAFE_INTEGER;

export async function isBlocked(sub: string, env: Env): Promise<boolean> {
  return !!await env.DB.prepare('SELECT 1 FROM sessions WHERE token_hash = ?').bind(BLOCK + sub).first();
}

/** hapus semua sesi login akun itu (tanda blokir tidak ikut terhapus) */
export const dropSessions = (sub: string, env: Env): D1PreparedStatement =>
  env.DB.prepare('DELETE FROM sessions WHERE google_sub = ?1 AND token_hash <> ?2').bind(sub, BLOCK + sub);

export const blockAccount = (sub: string, email: string, env: Env): D1PreparedStatement =>
  env.DB.prepare('INSERT OR REPLACE INTO sessions (token_hash, google_sub, email, expires_at) VALUES (?, ?, ?, ?)').bind(BLOCK + sub, sub, email, FOREVER);

export const unblockAccount = (sub: string, env: Env): D1PreparedStatement =>
  env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(BLOCK + sub);

export async function endSession(req: Request, env: Env): Promise<string> {
  const token = cookieToken(req);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hash(token)).run();
  return cookie(req, '', 0);
}
