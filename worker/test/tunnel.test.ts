import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !s.endsWith('.ts') ? `${s}.ts` : s, c) });
const { DOORS, GATES, HAUNT_SPOTS, ROOMS, ROOM_LIST, STANDS, hauntedAt, TX, TZ, TUNNEL_Y, distanceField, openAt, roomAt, tileKind, tileOf } = await import('../../src/world/tunnelMap.ts');
const { NPCS } = await import('../../src/game/data/npcs.ts');
const { MISSIONS } = await import('../../src/game/data/missions.ts');
const { Y_RANGE } = await import('../../src/net/protocol.ts');

const field = distanceField(GATES.west.room.x, GATES.west.room.z);
const steps = (x: number, z: number) => { const [i, j] = tileOf(x, z); return field[j * TX + i]; };

test('seluruh ruangan, pintu, dan gerbang timur bisa dicapai dari gerbang barat', () => {
  for (let j = 0; j < TZ; j++) for (let i = 0; i < TX; i++) if (tileKind(i, j) > 0) assert.ok(field[j * TX + i] >= 0, `petak ${i},${j} terkurung`);
  for (const r of ROOM_LIST) assert.ok(steps(r.x, r.z) >= 0, r.id);
  assert.ok(steps(GATES.east.room.x, GATES.east.room.z) < 70);
});

test('bukan labirin: semua ruangan membuka langsung ke aula, ruangan berhantu punya minimal dua pintu', () => {
  for (const r of ROOM_LIST) if (r.id !== 'statues') assert.ok(DOORS.filter((d) => d.a === r.id && d.b === 'statues').length >= (r.safe ? 1 : 2), r.id);
  // setiap pintu menyambung tepat dua ruangan yang disebutkan
  for (const d of DOORS) for (const [id, s] of [[d.a, -1], [d.b, 1]] as const) assert.equal(roomAt(d.x + d.dx * s * 5, d.z + d.dz * s * 5) ?? ROOMS[id], ROOMS[id], `${d.a}-${d.b}`);
  for (const d of DOORS) for (const [id, s] of [[d.a, -1], [d.b, 1]] as const) assert.ok(tileKind(...tileOf(d.x + d.dx * s * 2, d.z + d.dz * s * 2)) === 2, `${id}: pintu buntu`);
});

test('hantu tidak bisa masuk ruang aman, tetapi bisa mencapai semua ruangan lain', () => {
  const g = distanceField(ROOMS.statues.x, ROOMS.statues.z, true);
  for (const r of ROOM_LIST) { const [i, j] = tileOf(r.x, r.z); assert.equal(g[j * TX + i] >= 0, !r.safe, r.id); }
  for (const s of HAUNT_SPOTS) assert.ok(hauntedAt(s.x, s.z), `${s.x},${s.z}`);
});

test('NPC dan barang misi di trowongan berada di petak terbuka; NPC di ruangan aman', () => {
  for (const n of NPCS.filter((n) => n.under)) assert.ok(openAt(n.x, n.z) && roomAt(n.x, n.z)?.safe, n.id);
  for (const m of MISSIONS) for (const s of m.steps) if (s.type === 'collect' && s.under) for (const [x, z] of s.items) assert.ok(openAt(x, z), `${m.id}: ${x},${z}`);
  assert.ok(STANDS.length >= 20);
});

test('server menerima ketinggian lantai trowongan', () => assert.ok(TUNNEL_Y > Y_RANGE[0] && TUNNEL_Y < Y_RANGE[1]));
