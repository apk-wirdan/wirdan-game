import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// berkas game mengimpor tanpa akhiran .ts (gaya Vite)
registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !s.endsWith('.ts') ? `${s}.ts` : s, c) });
const { MISSIONS } = await import('../../src/game/data/missions.ts');
const { NPCS, NPC_BY_ID } = await import('../../src/game/data/npcs.ts');
const { VOCAB } = await import('../../src/game/data/vocab.ts');
const { ITEM_BY_ID } = await import('../../src/game/data/items.ts');
const { ZONES, zoneAt } = await import('../../src/world/zones.ts');
const { TUNNEL_Y } = await import('../../src/world/tunnelMap.ts');

test('setiap misi merujuk NPC, kosakata, hadiah, dan paket yang ada', () => {
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  assert.equal(new Set(NPCS.map((n) => n.id)).size, NPCS.length);
  const ids = new Set(MISSIONS.map((m) => m.id)), parcels = new Set<string>();
  for (const m of MISSIONS) {
    assert.match(m.id, /^m\d{1,3}$/); // pola yang diterima server
    assert.ok(ZONES[m.zone], m.id);
    if (m.item) assert.ok(ITEM_BY_ID[m.item], `${m.id}: ${m.item}`);
    for (const w of m.words) assert.ok(VOCAB[w], `${m.id}: kata "${w}"`);
    for (const r of m.requires) assert.ok(ids.has(r), `${m.id}: ${r}`);
    const got = new Set<string>();
    for (const s of m.steps) {
      if ('npc' in s) assert.ok(NPC_BY_ID[s.npc], `${m.id}: ${s.npc}`);
      const p = s.type === 'pickup' ? s.parcel : s.type === 'choice' ? s.gives : undefined;
      if (p) { assert.ok(!parcels.has(p.id), p.id); parcels.add(p.id); got.add(p.id); }
      if (s.type === 'deliver') { assert.ok(NPC_BY_ID[s.target], s.target); assert.ok(got.has(s.parcel), `${m.id}: ${s.parcel}`); }
      if (s.type === 'choice' || s.type === 'quiz') assert.equal(s.options.filter((o) => o.ok).length, 1, m.id);
    }
  }
});

test('semua misi bisa terbuka secara berurutan', () => {
  const done = new Set<string>();
  for (let grew = true; grew;) { grew = false; for (const m of MISSIONS) if (!done.has(m.id) && m.requires.every((r) => done.has(r))) { done.add(m.id); grew = true; } }
  assert.equal(done.size, MISSIONS.length);
});

test('data misi di SQL sama dengan di game', () => {
  const sql = readFileSync(new URL('../../db/schema_dan_seed_d1.sql', import.meta.url), 'utf8');
  const rows = [...sql.matchAll(/^ \('(m\d+)','((?:[^']|'')*)','(\w+)','(\w+)'\)/gm)].map((r) => [r[1], r[2].replaceAll("''", "'"), r[3], r[4]].join('|')).sort();
  assert.deepEqual(rows, MISSIONS.map((m) => [m.id, m.title, m.zone, m.level].join('|')).sort());
});

test('titik tengah tiap area berada di area itu sendiri', () => {
  for (const [id, z] of Object.entries(ZONES)) assert.equal(zoneAt(...z.center, z.under ? TUNNEL_Y : 0), id);
});
