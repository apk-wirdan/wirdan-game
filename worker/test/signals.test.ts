import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(/^\.\.?\//.test(s) && !/\.\w+$/.test(s) ? `${s}.ts` : s, c) });
const { JUNCTIONS, Signal } = await import('../../src/world/signalPlan.ts');

test('lampu lalu lintas: hanya satu lengan yang jalan, dan semua lengan mendapat giliran', () => {
  for (const j of JUNCTIONS) {
    const s = new Signal(j), want = [true, true, true, true], seen = new Set<number>();
    for (let t = 0; t < 60; t += 0.05) {
      s.update(0.05, want, false);
      const go = j.arms.filter((a) => s.light(a) !== 'r');
      assert.ok(go.length <= 1);
      go.forEach((a) => seen.add(a));
    }
    assert.equal(seen.size, j.arms.length);
  }
});

test('lampu lalu lintas: tetap merah selama persimpangan belum kosong', () => {
  const j = JUNCTIONS[0], s = new Signal(j), want = [true, true, true, true];
  for (let t = 0; t < 60; t += 0.05) s.update(0.05, want, true);
  assert.ok(j.arms.every((a) => s.light(a) === 'r'));
});
