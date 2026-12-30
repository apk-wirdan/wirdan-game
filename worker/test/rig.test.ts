import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import * as THREE from 'three';
import type { Motion } from '../../src/world/vehicles.ts';

// kanvas tiruan: palet warna hanya perlu bisa digambari, hasilnya tidak diperiksa di sini
const pen: unknown = new Proxy(() => pen, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : pen), set: () => true });
(globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };

// kode 3D memakai sintaks TypeScript penuh, jadi dimuat lewat Vite seperti saat dimainkan
const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
after(() => vite.close());
const { VEHICLES } = await vite.ssrLoadModule('/src/game/data/vehicles.ts') as typeof import('../../src/game/data/vehicles.ts');
const { animateVehicle, gripFor, makePlayerVehicle, makeVehicle, openDoor } = await vite.ssrLoadModule('/src/world/vehicles.ts') as typeof import('../../src/world/vehicles.ts');

const run = (g: THREE.Object3D, n: number, m: Motion) => { for (let i = 0; i < n; i++) animateVehicle(g, 1 / 60, m); };

for (const def of VEHICLES) test(`kendaraan ${def.id}: roda, setang, pintu, dan lampu bergerak`, () => {
    const g = makePlayerVehicle(def), part = (n: string) => g.getObjectByName(n)!, moto = def.kind === 'moto';
    const front = part(moto ? 'rodaF' : 'rodaFL');
    // roda berputar sejauh jarak tempuh: 1 dtk pada 2 m/dtk
    const r = new THREE.Vector3(); g.updateMatrixWorld(true); front.getWorldPosition(r);
    assert.ok(r.y > 0.25);
    run(g, 60, { speed: 2, steer: 0.3, brake: true, turn: 1 });
    assert.ok(Math.abs(front.rotation.x - ((2 / r.y) % (Math.PI * 2))) < 0.02);
    assert.ok(part(moto ? 'setang' : 'setir').rotation.y > 0.2);
    assert.equal(part('rem').visible, true);
    assert.equal(part('seinR').visible, false);
    // roda tetap menapak walau bodinya memantul
    g.updateMatrixWorld(true); const p = new THREE.Vector3(); front.getWorldPosition(p);
    assert.ok(Math.abs(p.y - r.y) < 0.02);
    // tangan pengemudi ikut setang / setir
    const a = gripFor(def)!.hands[0], b = gripFor(def, -1, g)!.hands[0];
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.03);
    if (!moto) { openDoor(g, -1, 1); run(g, 40, { speed: 0, steer: 0 }); assert.ok(Math.abs(part('pintuR').rotation.y) > 0.8); run(g, 120, { speed: 0, steer: 0 }); assert.ok(Math.abs(part('pintuR').rotation.y) < 0.05); }
    else { run(g, 60, { speed: 0, steer: 0, on: false }); assert.ok(part('standar').rotation.x < 0.05); }
});
test('lalu lintas punya versi dekat dan jauh', () => {
    for (const k of ['car', 'taxi', 'angkot', 'moto'] as const) { const g = makeVehicle(k, '#e63946', 1); assert.ok(g.getObjectByName('dekat')); assert.ok(g.getObjectByName('jauh')); assert.ok(g.getObjectByName('rodaR')); }
});
