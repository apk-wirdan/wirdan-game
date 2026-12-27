import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(/^\.\.?\//.test(s) && !/\.\w+$/.test(s) ? `${s}.ts` : s, c) });
const { VEHICLES, buyVehicle } = await import('../../src/game/data/vehicles.ts');
const { MISSIONS } = await import('../../src/game/data/missions.ts');
const { NPCS } = await import('../../src/game/data/npcs.ts');
const { OFFICES, officeAt, spotIn } = await import('../../src/world/officeMap.ts');

test('kendaraan mahal, tetapi masing-masing terjangkau dengan koin dari seluruh misi', () => {
  const max = 20 + MISSIONS.reduce((n, m) => n + m.coins, 0);
  for (const v of VEHICLES) {
    assert.match(v.id, /^[a-z_]{1,40}$/);
    assert.ok(v.price >= 500 && v.price <= max, `${v.id} ${v.price} (maks ${max})`);
  }
});

test('membeli kendaraan memotong koin sekali saja; koin kurang ditolak', () => {
  const v = VEHICLES[0], s = { coins: v.price + 5, vehicles: [] as string[], vehicle: null as string | null };
  assert.equal(buyVehicle(s, v), true);
  assert.equal(buyVehicle(s, v), false);
  assert.deepEqual(s, { coins: 5, vehicles: [v.id], vehicle: v.id });
  assert.equal(buyVehicle(s, VEHICLES[1]), false);
  assert.equal(s.coins, 5);
});

test('NPC dan barang misi di dalam gedung berada di gedung dan lantainya', () => {
  for (const o of Object.values(OFFICES)) for (let k = 0; k <= o.levels; k++) {
    const [x, z, y] = spotIn(o.id, k, 1, 1);
    assert.deepEqual([officeAt(x, y, z)?.o.id, officeAt(x, y, z)?.level], [o.id, k]);
  }
  for (const n of NPCS) if (n.y && n.y > 0) assert.ok(officeAt(n.x, n.y, n.z), n.id);
  for (const m of MISSIONS) for (const s of m.steps) if (s.type === 'collect') for (const [x, z, y] of s.items) if (y !== undefined && y > -4) assert.ok(officeAt(x, y, z), m.id);
});
