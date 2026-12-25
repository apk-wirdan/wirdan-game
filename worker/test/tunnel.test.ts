import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !s.endsWith('.ts') ? `${s}.ts` : s, c) });
const { GATES, ROOM_LIST, STANDS, TX, TZ, TUNNEL_Y, distanceField, openAt, roomAt, tileKind, tileOf } = await import('../../src/world/tunnelMap.ts');
const { NPCS } = await import('../../src/game/data/npcs.ts');
const { MISSIONS } = await import('../../src/game/data/missions.ts');
const { Y_RANGE } = await import('../../src/net/protocol.ts');

const field = distanceField(GATES.west.room.x, GATES.west.room.z);
const steps = (x: number, z: number) => { const [i, j] = tileOf(x, z); return field[j * TX + i]; };

test('seluruh lorong, ruangan, dan gerbang timur bisa dicapai dari gerbang barat', () => {
  for (let j = 0; j < TZ; j++) for (let i = 0; i < TX; i++) if (tileKind(i, j) > 0) assert.ok(field[j * TX + i] >= 0, `petak ${i},${j} terkurung`);
  for (const r of ROOM_LIST) assert.ok(steps(r.x, r.z) >= 0, r.id);
  assert.ok(steps(GATES.east.room.x, GATES.east.room.z) > 60);
});

test('NPC dan barang misi di trowongan berada di petak terbuka; NPC di ruangan aman', () => {
  for (const n of NPCS.filter((n) => n.under)) assert.ok(openAt(n.x, n.z) && roomAt(n.x, n.z)?.safe, n.id);
  for (const m of MISSIONS) for (const s of m.steps) if (s.type === 'collect' && s.under) for (const [x, z] of s.items) assert.ok(openAt(x, z), `${m.id}: ${x},${z}`);
  assert.ok(STANDS.length >= 20);
});

test('server menerima ketinggian lantai trowongan', () => assert.ok(TUNNEL_Y > Y_RANGE[0] && TUNNEL_Y < Y_RANGE[1]));
