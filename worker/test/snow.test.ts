import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !s.endsWith('.ts') ? `${s}.ts` : s, c) });
const M = await import('../../src/world/snowMap.ts');
const { SNOW_MISSIONS } = await import('../../src/game/data/snowMissions.ts');
const { NPCS } = await import('../../src/game/data/npcs.ts');
const { zoneAt } = await import('../../src/world/zones.ts');

const people = NPCS.filter((n) => n.x < -152.6 && !n.under && !(n.y! < -4));
const blocked = (x: number, z: number, pad: number) => M.HOUSES.some((h) => Math.abs(x - h.x) < h.w / 2 + pad && Math.abs(z - h.z) < h.d / 2 + pad) || M.PINES.some((p) => Math.hypot(x - p.x, z - p.z) < 0.3 * p.s + pad);

test('lintasan ski panjang dan selalu menurun', () => {
  assert.ok(M.SKI_LEN > 350);
  for (let s = 2; s < M.SKI_LEN; s += 2) assert.ok(M.skiAt(s).y <= M.skiAt(s - 2).y + 0.05, `s=${s}`);
  for (const g of M.SKI_GATES) assert.ok(Math.abs(g.side) + 1.9 <= M.SKI_HALF, `gawang ${g.s}`);
});

test('warga dan barang misi di salju berdiri di tanah kering dan bebas', () => {
  assert.equal(people.length, 13);
  const spots: [string, number, number][] = people.map((n) => [n.id, n.x, n.z]);
  for (const m of SNOW_MISSIONS) for (const s of m.steps) if (s.type === 'collect') for (const [x, z] of s.items) spots.push([`${m.id} ${s.what}`, x, z]);
  for (const [id, x, z] of spots) {
    assert.equal(zoneAt(x, z, 0), 'snow', id);
    assert.ok(M.snowHeight(x, z) > -0.3, `${id} di air`);
    assert.ok(M.slopeAt(x, z) < 0.7, `${id} di tebing`);
    assert.ok(!blocked(x, z, 0.35), `${id} di dalam benda padat`);
  }
});

test('warga tinggal di tempat yang aman dari binatang buas', () => {
  for (const n of people) assert.ok(M.safeAt(n.x, n.z), n.id);
  for (const l of M.LAIRS) assert.ok(!M.safeAt(l.x, l.z), l.kind);
});

test('panah misi menuntun sampai ke setiap warga dan barang', () => {
  const goals: [string, number, number][] = [...people.map((n): [string, number, number] => [n.id, n.x, n.z]), ...SNOW_MISSIONS.flatMap((m) => m.steps.flatMap((s) => (s.type === 'collect' ? s.items.map(([x, z]): [string, number, number] => [`${m.id} ${s.what}`, x, z]) : [])))];
  const near = (x: number, z: number, p: readonly [number, number], r: number) => Math.hypot(x - p[0], z - p[1]) < r;
  for (const [ox, oz] of [[-140, 1.5], [-195, 1], [-300, -34], [-388, -104], [-290, 80]]) for (const [id, gx, gz] of goals) {
    let x = ox, z = oz, k = 0;
    for (; k < 1500 && Math.hypot(x - gx, z - gz) > 2; k++) {
      const w = M.snowWay(x, z, gx, gz) ?? { x: gx, z: gz }, d = Math.hypot(w.x - x, w.z - z);
      // naik perahu atau gondola bila sudah sampai di stasiunnya
      if (d < 3 && near(w.x, w.z, M.ROWBOAT.shore, 1)) { [x, z] = [-279.5, 72]; continue; }
      if (d < 3 && near(w.x, w.z, M.ROWBOAT.isle, 1)) { [x, z] = [-222, 72]; continue; }
      if (d < 3 && near(w.x, w.z, M.GONDOLA.end, 5) && M.snowHeight(gx, gz) > 40) { [x, z] = [-388, -110]; continue; }
      if (d < 3 && near(w.x, w.z, M.GONDOLA.top, 9) && M.snowHeight(x, z) > 40 && M.snowHeight(gx, gz) < 40) { [x, z] = [-262, 121]; continue; }
      if (d < 0.01) break;
      x += ((w.x - x) / d) * Math.min(1.5, d); z += ((w.z - z) / d) * Math.min(1.5, d);
      if (x < -153 && M.snowHeight(x, z) < 40) assert.ok(!M.wet(x, z), `${id}: tercebur di ${x.toFixed()},${z.toFixed()}`);
    }
    assert.ok(Math.hypot(x - gx, z - gz) <= 2, `dari ${ox},${oz} ke ${id}: berhenti di ${x.toFixed(1)},${z.toFixed(1)}`);
  }
});
