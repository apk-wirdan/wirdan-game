import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(/^\.\.?\//.test(s) && !/\.\w+$/.test(s) ? `${s}.ts` : s, c) });
const { CROSSINGS, onCrossing, crossingPosts } = await import('../../src/world/crossings.ts');
const { CrossingSignal, JUNCTIONS, Signal } = await import('../../src/world/signalPlan.ts');
const { MISSIONS, stepHintId } = await import('../../src/game/data/missions.ts');
const { VEHICLES } = await import('../../src/game/data/vehicles.ts');

test('tiap ujung zebra cross punya lampu orang yang menghadap ke seberang, di luar badan jalan', () => {
  for (const c of CROSSINGS) {
    const posts = crossingPosts(c), off = (s: { x: number; z: number }) => (c.alongX ? s.z - c.z : s.x - c.x);
    assert.equal(posts.length, 2);
    assert.ok(off(posts[0]) * off(posts[1]) < 0);
    for (const s of posts) {
      assert.ok(Math.abs(off(s)) > c.road, `${c.x},${c.z}`);
      assert.ok((c.alongX ? Math.cos(s.face) : Math.sin(s.face)) * off(s) < 0, 'menghadap ke jalan');
    }
  }
});

test('persimpangan: WALK hanya saat kendaraan merah, dan selalu berkedip dulu sebelum STOP', () => {
  for (const j of JUNCTIONS) {
    const s = new Signal(j), last: Record<number, string> = {}, seen = new Set<string>();
    for (let k = 0; k < 6000; k++) {
      s.update(0.05, [true, true, true, true], k % 90 < 20);
      for (const a of j.arms) {
        const w = s.walk(a);
        assert.equal(w === 'stop', s.light(a) !== 'r');
        if (last[a] === 'go') assert.notEqual(w, 'stop');
        last[a] = w; seen.add(a + w);
      }
    }
    assert.equal(seen.size, j.arms.length * 3);
  }
});

test('zebra tengah jalan: tetap hijau untuk kendaraan sampai ada yang menunggu', () => {
  const s = new CrossingSignal();
  for (let k = 0; k < 1000; k++) { s.update(0.05, false, false); assert.equal(s.light + s.walk, 'gstop'); }
  const order: string[] = [];
  for (let k = 0; k < 400; k++) { s.update(0.05, k < 40, false); const q = s.light + s.walk; if (order.at(-1) !== q) order.push(q); }
  assert.deepEqual(order, ['gstop', 'ystop', 'rstop', 'rgo', 'rsoon', 'gstop']);
});

test('semua langkah misi punya keterangan bahasa Indonesia', () => {
  for (const m of MISSIONS) for (const s of m.steps) assert.ok(stepHintId(s, 'Bu Sari', 1).length > 10, m.id);
});

test('motor memuat satu penumpang, mobil tiga', () => {
  for (const v of VEHICLES) assert.equal(v.back.length, v.kind === 'moto' ? 1 : 3);
});
