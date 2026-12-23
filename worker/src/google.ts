/** Verifikasi "ID token" dari tombol Masuk dengan Google (RS256, kunci publik Google). */

export interface GoogleUser { sub: string; email: string }
type Jwk = JsonWebKey & { kid?: string };

const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
let cache: { keys: Jwk[]; until: number } = { keys: [], until: 0 };

export async function googleKeys(kid: string): Promise<Jwk[]> {
  if (Date.now() < cache.until && cache.keys.some((k) => k.kid === kid)) return cache.keys;
  const r = await fetch(CERTS);
  if (!r.ok) throw new Error(`Google certs ${r.status}`);
  const { keys } = await r.json() as { keys: Jwk[] };
  cache = { keys, until: Date.now() + 3600_000 };
  return keys;
}

function bytes(b64url: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64url.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const decode = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part))) as Record<string, unknown>;

/** Mengembalikan identitas Google, atau null bila token tidak sah. */
export async function verifyGoogleToken(
  token: string, clientId: string, getKeys: (kid: string) => Promise<Jwk[]> = googleKeys, now = Date.now(),
): Promise<GoogleUser | null> {
  const parts = token.split('.');
  if (parts.length !== 3 || !clientId) return null;
  let head: Record<string, unknown>, body: Record<string, unknown>, sig: Uint8Array<ArrayBuffer>;
  try { head = decode(parts[0]); body = decode(parts[1]); sig = bytes(parts[2]); } catch { return null; }
  if (head.alg !== 'RS256' || typeof head.kid !== 'string') return null;
  const jwk = (await getKeys(head.kid)).find((k) => k.kid === head.kid);
  if (!jwk) return null;
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, alg, false, ['verify']);
  if (!await crypto.subtle.verify(alg, key, sig, new TextEncoder().encode(`${parts[0]}.${parts[1]}`))) return null;
  const sec = now / 1000;
  if (body.aud !== clientId) return null;
  if (body.iss !== 'https://accounts.google.com' && body.iss !== 'accounts.google.com') return null;
  if (typeof body.exp !== 'number' || body.exp < sec - 60) return null;
  if (typeof body.iat === 'number' && body.iat > sec + 300) return null;
  if (body.email_verified !== true || typeof body.email !== 'string' || typeof body.sub !== 'string') return null;
  return { sub: body.sub, email: body.email.toLowerCase() };
}
