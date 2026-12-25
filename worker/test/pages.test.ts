import test from 'node:test';
import assert from 'node:assert/strict';
import { assetLinks } from '../src/pages.ts';

const fp = Array(32).fill('ab').join(':');
test('assetlinks memuat semua sidik jari yang sah', () => {
  const [link] = assetLinks({ ANDROID_PACKAGE: 'com.wirdan.game', ANDROID_CERT_SHA256: `${fp}, salah,${fp}` }) as { target: { package_name: string; sha256_cert_fingerprints: string[] } }[];
  assert.equal(link.target.package_name, 'com.wirdan.game');
  assert.deepEqual(link.target.sha256_cert_fingerprints, [fp.toUpperCase(), fp.toUpperCase()]);
});
test('assetlinks kosong selama sidik jari belum diisi', () => {
  assert.deepEqual(assetLinks({ ANDROID_PACKAGE: 'com.wirdan.game', ANDROID_CERT_SHA256: '' }), []);
});
