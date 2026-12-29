// node dev/bake.mjs   → src/assets/tekstur/cahaya.webp + rumput.bin  (perlu playwright & python3 + pillow, numpy, scipy)
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({ configFile: 'vite.config.ts', server: { port: 5199 }, logLevel: 'error' });
await server.listen();
const WORKERS = 4, dir = mkdtempSync(tmpdir() + '/bake-'), t0 = Date.now();
const browser = await chromium.launch();
const pages = await Promise.all(Array.from({ length: WORKERS }, async () => { const p = await (await browser.newContext()).newPage(); p.on('pageerror', (e) => console.error(e)); p.setDefaultTimeout(600000); await p.goto('http://localhost:5199/dev/bake.html'); await p.waitForFunction(() => window.bake); return p; }));
const V = await pages[0].evaluate(() => window.bake.V);
console.log('segitiga', await pages[0].evaluate(() => window.bake.tris));
const rgba = Buffer.alloc(V.nx * V.ny * V.nz * 4), solid = Buffer.alloc(V.nx * V.ny * V.nz);
let next = 0;
await Promise.all(pages.map(async (p, i) => {
  if (!i) { const g = Int16Array.from(await p.evaluate(() => window.bake.grass())); writeFileSync('src/assets/tekstur/rumput.bin', Buffer.from(g.buffer)); console.log('rumput', g.length / 3); }
  while (next < V.nz) { const z = next; next += 4; const s = await p.evaluate(([a, b]) => window.bake.slice(a, b), [z, Math.min(V.nz, z + 4)]); rgba.set(s.rgba, z * V.nx * V.ny * 4); solid.set(s.solid, z * V.nx * V.ny); }
}));
await browser.close(); await server.close();
writeFileSync(dir + '/a', rgba); writeFileSync(dir + '/s', solid);
const py = `
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
d, nx, ny, nz, cols = sys.argv[1], *map(int, sys.argv[2:6])
a = np.fromfile(d + '/a', 'uint8').reshape(nz, ny, nx, 4).astype(float); s = np.fromfile(d + '/s', 'uint8').reshape(nz, ny, nx) > 0
# titik di dalam benda memakai nilai tetangga terdekat supaya dinding tidak bocor gelap
i = nd.distance_transform_edt(s, return_distances=False, return_indices=True, sampling=(1, .6, 1)); a = a[i[0], i[1], i[2]]
g = np.stack([nd.gaussian_filter(a[..., k], (.55, .35, .55)) for k in range(4)], -1); r = ny // cols
o = np.zeros((nz * r * 2, nx * cols, 3))
for y in range(ny):
    X, Z = y % cols * nx, y // cols * nz; o[Z:Z + nz, X:X + nx] = g[:, y, :, :3]; o[Z + nz * r:Z + nz * (r + 1), X:X + nx] = g[:, y, :, 3:]
Image.fromarray(np.clip(o + .5, 0, 255).astype('uint8')).save('src/assets/tekstur/cahaya.webp', quality=88, method=6)
print('langit rata-rata', g[..., 3].mean() / 255, 'pantulan', g[..., :3].mean((0, 1, 2)) / 255)`;
const r = spawnSync('python3', ['-I', '-c', py, dir, V.nx, V.ny, V.nz, V.cols].map(String), { stdio: 'inherit' });
console.log('selesai', (Date.now() - t0) / 1000, 's'); process.exit(r.status);
