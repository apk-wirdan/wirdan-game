import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !/\.[jt]s$/.test(s) ? `${s}.ts` : s, c) });
const { DOORS, GATES, HALLS, PLATES, ROOM_LIST, SECRETS, STANDS, TX, TZ, TUNNEL_Y, distanceField, isBlocked, openAt, roomAt, tileKind, tileOf } = await import('../../src/world/tunnelMap.ts');
const { NPCS } = await import('../../src/game/data/npcs.ts');
const { MISSIONS, SECRET_STEP } = await import('../../src/game/data/missions.ts');
const { allLit, pressCandle, rightDigits, solveCandles, stepPlate } = await import('../../src/game/puzzles.ts');
const { Y_RANGE } = await import('../../src/net/protocol.ts');

const field = distanceField(GATES.west.room.x, GATES.west.room.z);
const steps = (x: number, z: number) => { const [i, j] = tileOf(x, z); return field[j * TX + i]; };

test('seluruh lorong, ruangan, dan gerbang timur bisa dicapai dari gerbang barat', () => {
  for (let j = 0; j < TZ; j++) for (let i = 0; i < TX; i++) if (tileKind(i, j) > 0 && !isBlocked(i, j)) assert.ok(field[j * TX + i] >= 0, `petak ${i},${j} terkurung`);
  for (const r of ROOM_LIST) assert.ok(HALLS.includes(r) || steps(r.x, r.z) >= 0, r.id);
  assert.ok(steps(GATES.east.room.x, GATES.east.room.z) > 60);
});

test('NPC dan barang misi di trowongan berada di petak terbuka; NPC di ruangan aman', () => {
  for (const n of NPCS.filter((n) => n.under)) assert.ok(openAt(n.x, n.z) && roomAt(n.x, n.z)?.safe, n.id);
  for (const m of MISSIONS) for (const s of m.steps) if (s.type === 'collect' && s.under) for (const [x, z] of s.items) assert.ok(openAt(x, z), `${m.id}: ${x},${z}`);
  assert.ok(STANDS.length >= 20);
  for (const s of STANDS) assert.ok(openAt(s.x, s.z), `tempat lilin ${s.x},${s.z}`);
});

test('tiga aula besar: jauh lebih luas dari ruangan lain, dan semua ruangan misi terbuka langsung ke aula', () => {
  const area = (R: (typeof ROOM_LIST)[number]) => (R.x1 - R.x0) * (R.z1 - R.z0);
  const rest = Math.max(...ROOM_LIST.filter((R) => !HALLS.includes(R)).map(area));
  assert.equal(HALLS.length, 3);
  for (const H of HALLS) assert.ok(area(H) > rest * 3, H.id);
  // tidak ada jalan buntu: semua ruangan kecuali Ruang Lilin punya dua pintu, dan pintunya di antara aula dan ruangan itu
  for (const R of ROOM_LIST) if (!(R.id in SECRETS) && R.id !== 'chapel') assert.ok(DOORS.filter((d) => d.room === R || d.from === R).length >= 2, R.id);
  for (const d of DOORS) { assert.equal(roomAt(d.x + d.dx * 2, d.z + d.dz * 2), d.room); assert.equal(roomAt(d.x - d.dx * 2, d.z - d.dz * 2), d.from); assert.ok(HALLS.includes(d.from)); }
  // tidak ada ubin aula yang tertutup di depan pintu, dan tempat lilin tidak berada di dalam benda lain
  for (const d of DOORS) for (const e of [-1, 1]) for (const o of [-1, 1]) assert.ok(!isBlocked(...tileOf(d.x + e * d.dx * 2 + o * d.dz, d.z + e * d.dz * 2 + o * d.dx)), d.room.id);
  for (const s of STANDS) assert.ok(!isBlocked(...tileOf(s.x, s.z)));
});

test('ruangan rahasia hanya bisa dimasuki lewat pintu batunya, dan dibuka oleh tepat satu misi', () => {
  for (const s of Object.values(SECRETS)) {
    assert.equal(roomAt(s.x - 2, s.z), s.host);
    assert.equal(roomAt(s.x + 2, s.z), s.room);
    assert.ok(!DOORS.some((d) => d.room === s.room));
    const q = SECRET_STEP[s.id], m = MISSIONS.find((x) => x.id === q.mission)!;
    assert.equal(MISSIONS.flatMap((x) => x.steps).filter((x) => x.type === 'puzzle' && x.opens === s.id).length, 1);
    // barang & warga di dalamnya baru dipakai setelah pintunya terbuka
    m.steps.forEach((x, k) => { if (x.type === 'collect' && x.items.some(([a, b]) => roomAt(a, b) === s.room)) assert.ok(k > q.step, m.id); });
  }
});

test('teka-teki bisa dipecahkan', () => {
  for (const m of MISSIONS) for (const s of m.steps) if (s.type === 'puzzle') {
    if (s.kind === 'candles') { const p = solveCandles(s.answer); assert.ok(p && p.length > 1); assert.ok(allLit(p.reduce(pressCandle, s.answer))); }
    if (s.kind === 'code') { assert.equal(s.clue.length, s.answer.length); assert.equal(rightDigits(s.answer, s.answer), 4); assert.equal(rightDigits([4, 0, 3, 0], s.answer), 2); }
    if (s.kind === 'plates') { let done: number[] = []; for (const k of s.answer) { const r = stepPlate(done, k, s.answer); assert.ok(r.ok); done = r.done; } assert.deepEqual(done, s.answer); assert.deepEqual(stepPlate([0], 3, s.answer), { done: [], ok: false }); for (const p of PLATES) assert.equal(roomAt(p.x, p.z)?.id, 'library'); }
  }
});

test('server menerima ketinggian lantai trowongan', () => assert.ok(TUNNEL_Y > Y_RANGE[0] && TUNNEL_Y < Y_RANGE[1]));
