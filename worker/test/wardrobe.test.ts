import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// berkas game mengimpor tanpa akhiran .ts (gaya Vite)
registerHooks({ resolve: (s, c, next) => next(s.startsWith('.') && !/\.[jt]s$/.test(s) ? `${s}.ts` : s, c) });
const { NPCS } = await import('../../src/game/data/npcs.ts');
const { FREE_TOP, dailyLook } = await import('../../src/game/wardrobe.ts');

test('baju harian: sama untuk hari yang sama, berganti keesokan harinya', () => {
  let changed = 0;
  for (const n of NPCS) {
    assert.deepEqual(dailyLook(n.id, n.look, 20000), dailyLook(n.id, n.look, 20000));
    const a = dailyLook(n.id, n.look, 20000), b = dailyLook(n.id, n.look, 20001);
    if (a.shoes !== b.shoes) changed++;
    if (FREE_TOP.has(n.id)) assert.notEqual(a.top, b.top, n.id);
  }
  assert.ok(changed > 45, `hanya ${changed} warga berganti`);
});

test('baju harian: petunjuk misi tidak pernah berubah', () => {
  const ids = new Set(NPCS.map((n) => n.id));
  for (const id of FREE_TOP) assert.ok(ids.has(id), id);
  for (const n of NPCS) for (let day = 20000; day < 20030; day++) {
    const l = dailyLook(n.id, n.look, day);
    for (const k of ['hat', 'hijab', 'apron', 'glasses', 'hair', 'hairStyle', 'bag', 'tie', 'beard', 'headphones', 'topStyle', 'skirt'] as const) assert.deepEqual(l[k], n.look[k], `${n.id}.${k}`);
    if (!FREE_TOP.has(n.id)) assert.equal(l.top, n.look.top, n.id);
    if (n.look.skirt) assert.equal(l.bottom, n.look.bottom, n.id);
  }
  // warga yang bajunya disebut sendiri tidak boleh ada di daftar bebas
  const worn = /\b(shirt|hoodie|suit|raincoat|coat|uniform|dress|jacket|tracksuit)\b/i;
  for (const n of NPCS) if (worn.test(n.self[0])) assert.ok(!FREE_TOP.has(n.id), `${n.id}: ${n.self[0]}`);
});

test('model .glb: ada, kecil, dan punya tulang serta material yang dibaca game', () => {
  for (const id of ['wira', 'sari', 'budi']) {
    const b = readFileSync(new URL(`../../src/assets/models/${id}.glb`, import.meta.url));
    assert.equal(b.toString('latin1', 0, 4), 'glTF');
    assert.ok(b.length < (id === 'wira' ? 750_000 : 550_000), `${id}: ${b.length} byte`);
    const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    const names = new Set(j.nodes.map((n: { name: string }) => n.name)), mats = new Set(j.materials.map((m: { name: string }) => m.name));
    for (const n of ['hips', 'spine', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'thighR', 'shinR', 'hair', 'bag']) assert.ok(names.has(n), `${id}: ${n}`);
    for (const m of ['face_eyes', 'face_mouth', 'top', 'bottom', 'shoes']) assert.ok(mats.has(m), `${id}: ${m}`);
  }
});

test('joget: nama dikenal server, klip mulus berulang, dan telapak kaki menapak', async () => {
  const { ANIMS } = await import('../../src/net/protocol.ts');
  const { DANCES, danceClip } = await import('../../src/engine/dance.ts');
  assert.ok(DANCES.length >= 5);
  for (const d of DANCES) {
    assert.ok(ANIMS.includes(d.id), d.id);
    const c = danceClip(d);
    const at = (n: string, i: number, k: number) => { const t = c.tracks.find((x) => x.name === n)!; return [...t.values.slice(i * k, i * k + k)]; };
    const n = c.tracks[0].times.length;
    for (const t of c.tracks) {
      const k = t.getValueSize(), a = at(t.name, 0, k), z = at(t.name, n - 1, k);
      assert.ok([...t.values].every(Number.isFinite), `${d.id} ${t.name}`);
      const same = Math.abs(a.reduce((s, v, i) => s + v * z[i], 0)) / (Math.hypot(...a) * Math.hypot(...z));
      assert.ok(same > 0.9999, `${d.id} ${t.name}: awal ≠ akhir`);
    }
    // telapak dihitung ulang dari tulang: selalu di atas tanah, dan minimal satu kaki menapak
    for (let i = 0; i < n; i++) {
      const [hx, hy, hz] = at('hips.position', i, 3), q = (b: string) => { const [x, y, z, w] = at(`${b}.quaternion`, i, 4); return { x, y, z, w }; };
      const rot = (r: { x: number; y: number; z: number; w: number }, [x, y, z]: number[]) => {
        const tx = 2 * (r.y * z - r.z * y), ty = 2 * (r.z * x - r.x * z), tz = 2 * (r.x * y - r.y * x);
        return [x + r.w * tx + r.y * tz - r.z * ty, y + r.w * ty + r.z * tx - r.x * tz, z + r.w * tz + r.x * ty - r.y * tx];
      };
      const foot = (s: number, l: string) => { const k = rot(q('shin' + l), [0, -0.46, 0]); const t = rot(q('thigh' + l), [k[0], k[1] - 0.38, k[2]]); return rot(q('hips'), [t[0] + s * 0.09, t[1] - 0.02, t[2]])[1] + hy; };
      const a = foot(1, 'L'), b = foot(-1, 'R');
      assert.ok(Math.min(a, b) > -0.01 && Math.min(a, b) < 0.035, `${d.id} bingkai ${i}: ${a.toFixed(3)} ${b.toFixed(3)} (${hx.toFixed(2)}, ${hz.toFixed(2)})`);
    }
  }
});
