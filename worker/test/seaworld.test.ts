import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !s.endsWith('.ts') ? `${s}.ts` : s, c) });
const S = await import('../../src/world/seaMap.ts');
const { FISH } = await import('../../src/game/data/fish.ts');
const { NPCS } = await import('../../src/game/data/npcs.ts');
const { MISSIONS } = await import('../../src/game/data/missions.ts');
const { zoneAt } = await import('../../src/world/zones.ts');

const field = S.seaField(-79, 64);
const reach = (x: number, z: number) => { const [i, j] = S.seaTileOf(x, z); return field[j * S.TX + i] >= 0; };

test('semua ruangan, akuarium, warga, dan barang misi Sea World bisa dicapai dari tangga masuk', () => {
  assert.ok(reach(79, 64), 'tangga keluar');
  for (const t of S.TANKS) { assert.ok(FISH[t.id], t.id); assert.ok(reach(t.vx, t.vz), `akuarium ${t.id}`); assert.equal(S.seaRoomAt(t.vx, t.vz)?.id, t.room, t.id); }
  const people = NPCS.filter((n) => n.y === S.SEA_Y);
  assert.ok(people.length >= 11);
  for (const n of people) { assert.ok(S.seaOpen(n.x, n.z), n.id); assert.ok(reach(n.x, n.z), n.id); }
  for (const m of MISSIONS) for (const s of m.steps) if (s.type === 'collect') for (const [x, z, y] of s.items) if (y === S.SEA_Y) assert.ok(reach(x, z), `${m.id}: ${x},${z}`);
});

test('misi akuarium memakai akuarium yang ada, dan ruangan di petunjuknya benar', () => {
  assert.equal(new Set(S.TANKS.map((t) => t.id)).size, S.TANKS.length);
  assert.deepEqual(Object.keys(FISH).sort(), S.TANKS.map((t) => t.id).sort());
  const sea = MISSIONS.filter((m) => m.zone === 'seaworld');
  assert.equal(sea.length, 12);
  for (const m of sea) for (const s of m.steps) if (s.type === 'tank') { assert.ok(s.tanks.length); for (const t of s.tanks) assert.ok(S.TANK_BY_ID[t], `${m.id}: ${t}`); }
});

test('tangga: arah panah turun lalu naik, dan zonanya dikenali', () => {
  assert.equal(zoneAt(-95, 60, -5), 'seaworld');
  assert.equal(zoneAt(0, 57, S.SEA_Y), 'seaworld');
  assert.equal(S.inSeaWorld(-95, -1.5, 55), true);
  assert.equal(S.inSeaWorld(0, -1.5, 80), false); // tercebur ke laut
  // ikuti panah dari kota sampai lobi, lalu dari toko sampai dermaga
  assert.equal(S.wayDown({ x: -60, y: 0.3, z: 40 })?.x, -95);
  assert.equal(S.wayDown({ x: 60, y: 0.3, z: 40 })?.x, 95);
  assert.deepEqual([S.wayDown({ x: -95, y: -3, z: 55 })?.z, S.wayDown({ x: -95, y: -6.7, z: 64 })?.x], [64.5, -79]);
  assert.equal(S.wayDown({ x: -70, y: -13.7, z: 60 }), null);
  assert.deepEqual([S.wayUp({ x: 70, y: -13.7, z: 60 }, 1).x, S.wayUp({ x: 85, y: -11, z: 64 }, 1).x, S.wayUp({ x: 95, y: -6.7, z: 64 }, 1).z], [79, 95, 46]);
});
