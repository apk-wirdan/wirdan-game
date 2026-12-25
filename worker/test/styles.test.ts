import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// berkas game mengimpor tanpa akhiran .ts (gaya Vite)
registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !s.endsWith('.ts') ? `${s}.ts` : s, c) });
const { FREE_ITEMS, ITEM_BY_ID, DEFAULT_EQUIP, ITEMS } = await import('../../src/game/data/items.ts');
const { STYLES, missionsLeft, styleCost, wearStyle, wornStyle } = await import('../../src/game/data/styles.ts');
const { MISSIONS } = await import('../../src/game/data/missions.ts');

test('setiap gaya memakai item yang ada, di slot yang benar, dan bisa didapat', () => {
  for (const s of STYLES) for (const [slot, id] of Object.entries(s.equip)) {
    assert.equal(ITEM_BY_ID[id]?.slot, slot, `${s.id}: ${id}`);
    assert.ok(FREE_ITEMS.includes(id) || ITEM_BY_ID[id].price > 0, `${s.id}: ${id} tidak bisa dibeli`);
  }
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
  for (const i of ITEMS) assert.match(i.id, /^[a-z_]{1,40}$/); // pola yang diterima server
});

const ALL_DONE = Object.fromEntries(MISSIONS.map((m) => [m.id, { done: true }]));
/** koin yang pasti didapat dari menamatkan semua misi (belum termasuk +5 tiap antaran) */
const MAX_COINS = 20 + MISSIONS.reduce((n, m) => n + m.coins, 0);

test('gaya berbayar hanya bisa dibeli setelah semua misi tamat; gaya gratis selalu bisa', () => {
  const { m16: _, ...almost } = ALL_DONE;
  assert.equal(missionsLeft(almost), 1);
  const st = { missions: almost, coins: 9999, owned: [...FREE_ITEMS], equipped: { ...DEFAULT_EQUIP } };
  for (const s of STYLES) assert.equal(wearStyle(st, s), styleCost(st.owned, s) === 0, s.id);
  assert.equal(st.coins, 9999);
});

test('membeli gaya memotong koin sekali saja; koin kurang ditolak', () => {
  const st = { missions: ALL_DONE, coins: 749, owned: [...FREE_ITEMS], equipped: { ...DEFAULT_EQUIP } };
  const chef = STYLES.find((s) => s.id === 'chef')!;
  assert.equal(styleCost(st.owned, chef), 750);
  assert.equal(wearStyle(st, chef), false);
  assert.equal(st.coins, 749);
  assert.deepEqual(st.equipped, DEFAULT_EQUIP);
  st.coins = 800;
  assert.equal(wearStyle(st, chef), true);
  assert.equal(st.coins, 50);
  assert.equal(wornStyle(st.equipped)?.id, 'chef');
  assert.equal(wearStyle(st, chef), true);
  assert.equal(st.coins, 50);
});

test('gaya mahal, tetapi masing-masing terjangkau dengan koin dari seluruh misi', () => {
  for (const s of STYLES) {
    const cost = styleCost(FREE_ITEMS, s);
    assert.ok(cost === 0 || cost >= MAX_COINS * 0.45, `${s.id}: ${cost} terlalu murah`);
    assert.ok(wearStyle({ missions: ALL_DONE, coins: MAX_COINS, owned: [...FREE_ITEMS], equipped: { ...DEFAULT_EQUIP } }, s), `${s.id}: ${cost} tidak terjangkau`);
  }
});
