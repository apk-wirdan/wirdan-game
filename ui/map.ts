import type * as THREE from 'three';
import type { MapRect } from '../world/city';
import { WORLD_BOUNDS, ZONES } from '../world/zones';
import { ROOM_LIST, STANDS, TX, TZ, TILE, TUNNEL_X0, TUNNEL_Z0, cellOf, tileKind, tileX, tileZ } from '../world/tunnelMap';
import { SEA_DOORS, SEA_ROOM_LIST, SHAFT, TANKS } from '../world/seaMap';
import { FISH } from '../game/data/fish';
import { SKI_HALF, SNOW, SNOW_WATER, pathDist, skiNear, snowGrid } from '../world/snowMap';
import type { MapView } from './mapView';

/** gambar Pegunungan Salju dari data tinggi tanahnya: lereng berbayang, hutan, sungai, danau, jalan, lintasan ski */
let snowPic: HTMLCanvasElement | null = null;
function snowImage(): HTMLCanvasElement {
  if (snowPic) return snowPic;
  const { h, nx, nz } = snowGrid(), c = document.createElement('canvas');
  c.width = nx; c.height = nz;
  const g = c.getContext('2d')!, img = g.createImageData(nx, nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * (nx + 1) + i, y = h[k], x = SNOW.x0 + (i + 0.5) * SNOW.step, z = SNOW.z0 + (j + 0.5) * SNOW.step;
    const lit = Math.max(-1, Math.min(1, (h[k + 1] - y + h[k + nx + 1] - y) * 0.16)), ski = skiNear(x, z);
    let p = [232 + lit * 22, 240 + lit * 14, 247 + lit * 8];
    if (y > 12) p = p.map((q, n) => q - [34, 28, 18][n] + lit * 26);
    if (y < SNOW_WATER) p = [120, 192, 218];
    else if (ski.d < SKI_HALF) p = [255, 214, 214];
    else if (pathDist(x, z) < 1.7) p = [201, 178, 150];
    img.data.set([p[0], p[1], p[2], 255], (j * nx + i) * 4);
  }
  g.putImageData(img, 0, 0);
  return (snowPic = c);
}

/** Peta 2D kota (kanvas) dari data tata letak yang sama dengan dunia 3D. */
export function drawMap(cv: HTMLCanvasElement, rects: MapRect[], player: THREE.Vector3 | null, yaw: number, star: { x: number; z: number } | null, others: { x: number; z: number; name: string }[] = [], car: { x: number; z: number } | null = null, view?: MapView): void {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  const { x0, x1, z0, z1 } = WORLD_BOUNDS;
  const s = view?.s ?? Math.min(W / (x1 - x0), H / (z1 - z0));
  const ox = view ? W / 2 - (view.x - x0) * s : (W - (x1 - x0) * s) / 2, oz = view ? H / 2 - (view.z - z0) * s : (H - (z1 - z0) * s) / 2;
  const X = (x: number) => ox + (x - x0) * s;
  const Z = (z: number) => oz + (z - z0) * s;
  g.fillStyle = '#5fb0cc';
  g.fillRect(0, 0, W, H);
  g.imageSmoothingEnabled = true;
  g.drawImage(snowImage(), X(SNOW.x0), Z(SNOW.z0), (SNOW.x1 - SNOW.x0) * s, (SNOW.z1 - SNOW.z0) * s);
  const order: MapRect['kind'][] = ['plaza', 'grass', 'water', 'road', 'pier', 'building'];
  for (const kind of order) {
    for (const r of rects.filter((q) => q.kind === kind)) {
      g.fillStyle = r.color;
      g.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s);
      if (kind === 'building' || kind === 'pier') {
        g.strokeStyle = '#1d1a2b';
        g.lineWidth = 1.5;
        g.strokeRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s);
      }
    }
  }
  // bundaran: jalan lingkar + pulau + air mancur
  g.fillStyle = '#5b6270';
  g.beginPath(); g.arc(X(0), Z(0), 15.2 * s, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#a6d18a';
  g.beginPath(); g.arc(X(0), Z(0), 7.8 * s, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#66c6dc';
  g.beginPath(); g.arc(X(0), Z(0), 3.2 * s, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(X(-18), Z(-74), 9 * s, 0, Math.PI * 2); g.fill();
  // label
  const fs = Math.max(10, Math.min(14, W / 55));
  g.font = `${fs}px "Patrick Hand", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const seen = new Set<string>();
  for (const r of rects) {
    if (s < 1.25) break; // terlalu kecil: hanya nama area
    if (!r.label || ['House', 'Apartments', 'Office', 'Flats'].includes(r.label)) continue;
    const key = r.label + Math.round(r.x0);
    if (seen.has(key)) continue;
    seen.add(key);
    const cx = X((r.x0 + r.x1) / 2), cz = Z((r.z0 + r.z1) / 2);
    const text = r.label.split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');
    const tw = g.measureText(text).width;
    g.fillStyle = 'rgba(255,253,246,0.9)';
    g.fillRect(cx - tw / 2 - 3, cz - fs / 2 - 1, tw + 6, fs + 3);
    g.fillStyle = '#1d1a2b';
    g.fillText(text, cx, cz + 1);
  }
  // nama zona
  g.font = `700 ${fs * 1.35}px Kalam, sans-serif`;
  for (const z of Object.values(ZONES)) {
    if (z.under) continue;
    g.fillStyle = z.color;
    g.strokeStyle = '#fffdf6';
    g.lineWidth = 4;
    const [cx, cz] = z.center;
    const ty = Z(cz) + (cz > 40 ? 18 * s : cz < -40 ? -14 * s : -20 * s) + (z === ZONES.snow ? -14 * s : 0);
    g.strokeText(z.nameId, X(cx), ty);
    g.fillText(z.nameId, X(cx), ty);
  }
  if (star) {
    g.font = `${fs * 2.2}px sans-serif`;
    g.fillStyle = '#ffd166';
    g.strokeStyle = '#1d1a2b';
    g.lineWidth = 2;
    g.strokeText('★', X(star.x), Z(star.z));
    g.fillText('★', X(star.x), Z(star.z));
  }
  // kendaraan milik pemain
  if (car) {
    g.fillStyle = '#fffdf6'; g.strokeStyle = '#1d1a2b'; g.lineWidth = 2;
    g.beginPath(); g.arc(X(car.x), Z(car.z), fs * 0.95, 0, Math.PI * 2); g.fill(); g.stroke();
    g.font = `${fs * 1.3}px sans-serif`; g.fillStyle = '#1d1a2b';
    g.fillText('🚗', X(car.x), Z(car.z) + 1);
  }
  // pemain lain
  for (const o of others) {
    g.fillStyle = '#d63384';
    g.strokeStyle = '#1d1a2b';
    g.lineWidth = 2;
    g.beginPath(); g.arc(X(o.x), Z(o.z), 6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.font = `${fs}px "Patrick Hand", sans-serif`;
    const tw = g.measureText(o.name).width, y = Z(o.z) - fs - 6;
    g.fillStyle = '#1d1a2b';
    g.fillRect(X(o.x) - tw / 2 - 5, y - fs / 2 - 3, tw + 10, fs + 6);
    g.fillStyle = '#fffdf6';
    g.fillText(o.name, X(o.x), y + 1);
  }
  if (!player) return;
  // pemain
  g.save();
  g.translate(X(player.x), Z(player.z));
  g.rotate(-yaw);
  g.fillStyle = '#e9a23b';
  g.strokeStyle = '#1d1a2b';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath();
  g.fill(); g.stroke();
  g.restore();
}

/** Peta trowongan di atas kertas gelap: hanya bagian yang sudah dijelajahi (`seen`) yang tergambar. */
export function drawTunnelMap(cv: HTMLCanvasElement, seen: (cell: number) => boolean, player: { x: number; z: number }, yaw: number, star: { x: number; z: number } | null, others: { x: number; z: number; name: string }[]): void {
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  const s = Math.min(W / (TX * TILE), H / (TZ * TILE));
  const ox = (W - TX * TILE * s) / 2, oz = (H - TZ * TILE * s) / 2;
  const X = (x: number) => ox + (x - TUNNEL_X0) * s, Z = (z: number) => oz + (z - TUNNEL_Z0) * s;
  g.fillStyle = '#1b1613';
  g.fillRect(0, 0, W, H);
  const known = (i: number, j: number) => tileKind(i, j) > 0 && seen(cellOf(tileX(i), tileZ(j)));
  for (let j = 0; j < TZ; j++) for (let i = 0; i < TX; i++) {
    if (!known(i, j)) continue;
    g.fillStyle = tileKind(i, j) === 2 ? '#b98d52' : '#8d7a5c';
    g.fillRect(X(tileX(i) - TILE / 2) - 0.3, Z(tileZ(j) - TILE / 2) - 0.3, TILE * s + 0.6, TILE * s + 0.6);
  }
  const dot = (x: number, z: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Z(z), r, 0, Math.PI * 2); g.fill(); };
  for (const c of STANDS) if (seen(cellOf(c.x, c.z))) dot(c.x, c.z, Math.max(2, s * 0.8), '#ffe08a');
  const fs = Math.max(9, Math.min(15, W / 58));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${fs}px Kalam, sans-serif`;
  const text = (t: string, x: number, y: number, c: string) => { g.strokeStyle = '#1b1613'; g.lineWidth = 4; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
  for (const R of ROOM_LIST) {
    let any = R.id.startsWith('gate');
    for (let x = R.x0 + 1; x < R.x1; x += 6) for (let z = R.z0 + 1; z < R.z1; z += 6) any ||= seen(cellOf(x, z));
    if (any) text(R.name, Math.min(W - fs * 3.2, Math.max(fs * 3.2, X(R.x))), Z(R.z), R.safe ? '#c9f2b0' : '#ffe9c4');
  }
  for (const o of others) { dot(o.x, o.z, 5, '#ff6fae'); text(o.name, X(o.x), Z(o.z) - fs, '#ffd3e6'); }
  if (star) { g.font = `${fs * 2}px sans-serif`; text('★', X(star.x), Z(star.z), '#ffd166'); }
  g.save();
  g.translate(X(player.x), Z(player.z));
  g.rotate(-yaw);
  g.fillStyle = '#ff9f1c';
  g.strokeStyle = '#fffdf6';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath();
  g.fill(); g.stroke();
  g.restore();
}

/** Peta Sea World: semua ruangan, pintu, akuarium, dan kedua tangga. */
export function drawSeaMap(cv: HTMLCanvasElement, player: { x: number; z: number }, yaw: number, star: { x: number; z: number } | null, others: { x: number; z: number; name: string }[] = []): void {
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  const s = Math.min(W / 204, H / 66), X = (x: number) => W / 2 + x * s, Z = (z: number) => H / 2 + (z - 57) * s;
  g.fillStyle = '#0d3f5c';
  g.fillRect(0, 0, W, H);
  const fill = (x0: number, x1: number, z0: number, z1: number, c: string) => { g.fillStyle = c; g.fillRect(X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s); };
  for (const e of [-1, 1]) { fill(Math.min(e * SHAFT.in, e * SHAFT.out), Math.max(e * SHAFT.in, e * SHAFT.out), SHAFT.z0, SHAFT.z2, '#c9d8d6'); fill(Math.min(e * 80, e * SHAFT.in), Math.max(e * 80, e * SHAFT.in), SHAFT.z1, SHAFT.z2, '#c9d8d6'); }
  g.lineWidth = Math.max(1.5, s * 0.5);
  for (const r of SEA_ROOM_LIST) { fill(r.x0, r.x1, r.z0, r.z1, r.wall); g.strokeStyle = '#f3f7f7'; g.strokeRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s); }
  for (const d of SEA_DOORS) { const p = g.lineWidth / s; if (d.axis === 'x') fill(d.at - p, d.at + p, d.a, d.b, SEA_ROOM_LIST.find((r) => r.id === d.p)!.wall); else fill(d.a, d.b, d.at - p, d.at + p, SEA_ROOM_LIST.find((r) => r.id === d.p)!.wall); }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const t of TANKS) { if (t.kind !== 'window') fill(t.x - t.w / 2, t.x + t.w / 2, t.z - t.d / 2, t.z + t.d / 2, '#7fd8f0'); if (s > 3) { g.font = `${s * 2.6}px sans-serif`; g.fillText(FISH[t.id].icon, X(t.x), Z(t.z)); } }
  const fs = Math.max(6.5, s * 1.9);
  const text = (t: string, x: number, y: number, c: string, size = fs) => { g.font = `700 ${size}px Kalam, sans-serif`; g.strokeStyle = '#0b2f45'; g.lineWidth = 3; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
  for (const r of SEA_ROOM_LIST) { const w = r.name.split(' '); w.forEach((q, k) => text(q, X(r.x), Z(r.z) + (k - (w.length - 1) / 2) * fs * 1.05, '#ffffff')); }
  text('ENTRANCE', X(-92), Z(46), '#ffe08a');
  text('EXIT', X(95), Z(46), '#ffe08a');
  for (const o of others) { g.fillStyle = '#ff6fae'; g.beginPath(); g.arc(X(o.x), Z(o.z), 5, 0, Math.PI * 2); g.fill(); text(o.name, X(o.x), Z(o.z) - 10, '#ffd3e6', 11); }
  if (star) text('★', X(star.x), Z(star.z), '#ffd166', Math.max(18, s * 5));
  g.save();
  g.translate(X(player.x), Z(player.z));
  g.rotate(-yaw);
  g.fillStyle = '#ff9f1c';
  g.strokeStyle = '#fffdf6';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 4); g.lineTo(-6, 7); g.closePath();
  g.fill(); g.stroke();
  g.restore();
}
