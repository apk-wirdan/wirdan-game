import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(/^\.\.?\//.test(s) && !/\.\w+$/.test(s) ? `${s}.ts` : s, c) });
const { CROSSINGS, onCrossing, warningPosts } = await import('../../src/world/crossings.ts');
const { MISSIONS, stepHintId } = await import('../../src/game/data/missions.ts');
const { VEHICLES } = await import('../../src/game/data/vehicles.ts');

test('setiap zebra cross punya lampu peringatan untuk kedua arah, di luar badan jalan', () => {
  for (const c of CROSSINGS) {
    const posts = warningPosts(c);
    assert.equal(posts.length, 2);
    assert.ok(onCrossing(c, c.x, c.z));
    for (const s of posts) assert.ok(Math.abs(c.alongX ? s.z - c.z : s.x - c.x) > c.road, `${c.x},${c.z}`);
  }
});

test('semua langkah misi punya keterangan bahasa Indonesia', () => {
  for (const m of MISSIONS) for (const s of m.steps) assert.ok(stepHintId(s, 'Bu Sari', 1).length > 10, m.id);
});

test('motor memuat satu penumpang, mobil tiga', () => {
  for (const v of VEHICLES) assert.equal(v.back.length, v.kind === 'moto' ? 1 : 3);
});
