import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyFirebaseToken } from '../src/firebase.ts';

const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const pair = await crypto.subtle.generateKey(alg, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey(alg, true, ['sign', 'verify']);
const jwk = { ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'k1' };
const keys = async () => [jwk];
const now = Date.now(), sec = Math.floor(now / 1000);
const good = { iss: 'https://securetoken.google.com/app', aud: 'app', sub: 'uid1', firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['123'] } }, email: 'Murid@gmail.com', email_verified: true, iat: sec, exp: sec + 3600 };
async function sign(body: object, head: object = { alg: 'RS256', kid: 'k1' }, k = pair.privateKey) {
  const data = `${enc(head)}.${enc(body)}`;
  return `${data}.${Buffer.from(await crypto.subtle.sign(alg.name, k, Buffer.from(data))).toString('base64url')}`;
}
const check = async (t: string) => verifyFirebaseToken(t, 'app', keys as never, now);

test('token sah diterima', async () => {
  assert.deepEqual(await check(await sign(good)), { sub: '123', email: 'murid@gmail.com' });
});
test('token palsu atau tidak cocok ditolak', async () => {
  assert.equal(await check(await sign({ ...good, aud: 'aplikasi-lain' })), null);
  assert.equal(await check(await sign({ ...good, iss: 'https://jahat.example' })), null);
  assert.equal(await check(await sign({ ...good, iss: 'https://securetoken.google.com/project-lain' })), null);
  assert.equal(await check(await sign({ ...good, firebase: { sign_in_provider: 'password', identities: { 'google.com': ['123'] } } })), null);
  assert.equal(await check(await sign({ ...good, firebase: undefined })), null);
  assert.equal(await check(await sign({ ...good, exp: sec - 3600 })), null);
  assert.equal(await check(await sign({ ...good, email_verified: false })), null);
  assert.equal(await check(await sign(good, undefined, other.privateKey)), null);
  assert.equal(await check(await sign(good, { alg: 'none', kid: 'k1' })), null);
  assert.equal(await check(await sign(good, { alg: 'RS256', kid: 'k2' })), null);
  const [h, , s] = (await sign(good)).split('.');
  assert.equal(await check(`${h}.${enc({ ...good, email: 'admin@gmail.com' })}.${s}`), null);
  assert.equal(await check('bukan-token'), null);
});
