import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFilter, cleanText } from '../src/filter.ts';

const f = makeFilter('kepo, lemot');

test('kata kasar dan penyamarannya disensor', () => {
  for (const s of ['anjing', 'ANJING!', 'anjiiiing', '4nj1ng', 'a n j i n g', 'a.n.j.i.n.g', 'kont0l', 'k0nt0l', 'k-o-n-t-o-l', 'dasar goblok', 'goblokk', 'b@bi', 'babi!', 'asu', 'asuuu', 'tai!', 'tainya', 'fuck you', 'fuuuck', 'f.u.c.k', 'sh1t', 'asshole', 'ass', 'аnjing', 'ánjing', 'makan/anjing', 'kepo', 'lemot'])
    assert.equal(f(s).flagged, true, s);
});

test('kata wajar tidak disensor', () => {
  for (const s of ['ayo ke pantai', 'santai saja', 'silakan masuk', 'masukkan ke tas', 'kontrol kamera', 'coklat', 'perekonomian', 'class pass grass', 'assistant', 'cockpit', 'Scunthorpe', 'analisis', 'sangat bagus', 'Pak Budi baker', 'Tai Chi', 'jam 4 5 5', '455', 'I am at 7', 'a b c d', 'Where is the bakery?', 'aku di sini', 'kerja bakti', 'sampai nanti', 'Hit the sack', 'niger', 'as soon as', 'pakai topi', 'cukup'])
    assert.deepEqual(f(s), { text: s, flagged: false }, s);
});

test('hanya kata kasar yang diganti', () => {
  assert.equal(f('halo goblok, ayo main').text, 'halo ******, ayo main');
});

test('cleanText membuang karakter tak terlihat dan membatasi panjang', () => {
  assert.equal(f(cleanText('an\u200bjing', 50)).flagged, true);
  assert.equal(cleanText('  a \n b\t', 50), 'a b');
  assert.equal(cleanText('x'.repeat(500), 160).length, 160);
});
