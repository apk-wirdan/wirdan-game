import type * as THREE from 'three';
import type { MapRect } from '../world/city';
import { WORLD_BOUNDS, ZONES } from '../world/zones';

/** Peta 2D kota (kanvas) dari data tata letak yang sama dengan dunia 3D. */
export function drawMap(cv: HTMLCanvasElement, rects: MapRect[], player: THREE.Vector3 | null, yaw: number, star: { x: number; z: number } | null, others: { x: number; z: number; name: string }[] = []): void {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr;
  cv.height = H * dpr;
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  const { x0, x1, z0, z1 } = WORLD_BOUNDS;
  const s = Math.min(W / (x1 - x0), H / (z1 - z0));
  const ox = (W - (x1 - x0) * s) / 2, oz = (H - (z1 - z0) * s) / 2;
  const X = (x: number) => ox + (x - x0) * s;
  const Z = (z: number) => oz + (z - z0) * s;
  g.fillStyle = '#5fb0cc';
  g.fillRect(0, 0, W, H);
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
    g.fillStyle = z.color;
    g.strokeStyle = '#fffdf6';
    g.lineWidth = 4;
    const [cx, cz] = z.center;
    const ty = Z(cz) + (cz > 40 ? 18 * s : cz < -40 ? -14 * s : -20 * s);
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
