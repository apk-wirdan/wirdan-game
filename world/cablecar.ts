import * as THREE from 'three';
import { GEO, trs } from '../engine/builder';
import type { Ride, RideRun } from './funfair';
import { mkGroup, type WestCtx } from './westside';

/**
 * STASIUN KERETA GANTUNG (sudut barat laut Pusat Kota) → STASIUN MINI di Taman Ria.
 * Dua gondola bolak-balik berlawanan arah. Jadwal memakai jam (Date.now), sehingga semua
 * pemain melihat gondola di tempat yang sama tanpa pesan tambahan ke server.
 */
export const CABLE = { a: [-70, -18] as const, b: [145, -63] as const, lane: 2.4, deck: 0.32, height: 22, ramp: 45, dwell: 12, travel: 36 };
const HALF = CABLE.dwell + CABLE.travel;
const HANG = 4.3; // jarak kabel di atas lantai gondola
const D = { x: CABLE.b[0] - CABLE.a[0], z: CABLE.b[1] - CABLE.a[1] };
const LEN = Math.hypot(D.x, D.z);
const DIR = { x: D.x / LEN, z: D.z / LEN };
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/** posisi lantai gondola; lane 0 = selatan (peron 1), 1 = utara (peron 2); u: 0 = kota, 1 = Taman Ria */
export function cabinAt(lane: 0 | 1, u: number, out = new THREE.Vector3()): THREE.Vector3 {
  const s = u * LEN, k = lane ? 1 : -1;
  const y = CABLE.deck + 0.1 + CABLE.height * smooth(s / CABLE.ramp) * smooth((LEN - s) / CABLE.ramp);
  return out.set(CABLE.a[0] + D.x * u + DIR.z * CABLE.lane * k, y, CABLE.a[1] + D.z * u - DIR.x * CABLE.lane * k);
}

/** jadwal satu gondola pada detik `now` */
export function schedule(lane: 0 | 1, now: number): { u: number; at: 0 | 1 | null; toFair: boolean; left: number } {
  const p = (((now + lane * HALF) % (2 * HALF)) + 2 * HALF) % (2 * HALF);
  const back = p >= HALF, q = back ? p - HALF : p;
  if (q < CABLE.dwell) return { u: back ? 1 : 0, at: back ? 1 : 0, toFair: !back, left: CABLE.dwell - q };
  const e = smooth((q - CABLE.dwell) / CABLE.travel);
  return { u: back ? 1 - e : e, at: null, toFair: !back, left: HALF - q };
}

const clock = () => Date.now() / 1000;

export function buildCableCar(ctx: WestCtx): { rides: Ride[]; update: () => void } {
  const { b, group, signs, spots, rect, building, stairs, lamp, bench, tree } = ctx;
  const C = { deck: '#cfc6b3', edge: '#ffd166', metal: '#9aa3ab', dark: '#1d1a22', navy: '#1d3557', white: '#f6f3ea' };
  const yaw = Math.atan2(DIR.x, DIR.z);

  // ================= STASIUN KOTA =================
  b.slab(-98.5, -62, -31, -5.6, 0, 0.03, '#e4dccb', { outline: false });
  rect(-98.5, -31, -62, -5.6, '#e4dccb', 'plaza');
  building({ x: -92, z: -18, w: 18, d: 8, h: 7, color: '#b5543c', face: 'e', sign: 'CITY STATION', signBg: C.navy, trim: C.white, label: 'City Station' });
  // jam besar
  b.add(GEO.cyl16, C.white, trs(-87.9, 5.7, -18, 0, 0.85, 0.14, 0.85, 0, Math.PI / 2));
  b.add(GEO.box, C.dark, trs(-87.8, 5.95, -18, 0, 0.03, 0.5, 0.07), { outline: false });
  b.add(GEO.box, C.dark, trs(-87.8, 5.7, -17.82, 0, 0.03, 0.06, 0.36), { outline: false });
  // papan jadwal
  for (const dx of [-2, 2]) b.box(-82 + dx, 0, -28.5, 0.15, 2.8, 0.15, C.dark, { collide: true });
  b.box(-82, 1.3, -28.5, 4.4, 1.7, 0.15, C.navy);
  signs.add('DEPARTURES', trs(-82, 2.65, -28.4), 2.4, C.navy);
  signs.add('TAMAN RIA  4:15  P2', trs(-82, 1.85, -28.4), 3.8, '#22325c');

  /** peron + roda besar + atap; `out` = arah keluar gondola (+1 timur, -1 barat) */
  const station = (x0: number, x1: number, zc: number, half: number, out: 1 | -1, label: string) => {
    const H = CABLE.deck;
    b.slab(x0, x1, zc - half, zc + half, 0, H, C.deck, { collide: true });
    rect(x0, zc - half, x1, zc + half, '#9b5de5', 'building', label);
    const front = out > 0 ? x1 : x0, rear = out > 0 ? x0 : x1;
    b.slab(front - 0.15, front + 0.15, zc - half, zc + half, H, H + 0.012, C.edge, { outline: false });
    const mx = (x0 + x1) / 2, w = x1 - x0 - 0.4;
    stairs(mx, zc - half - 1.4, 'z+', w, 0, H, 1.4, '#bdb4a0', false);
    stairs(mx, zc + half + 1.4, 'z-', w, 0, H, 1.4, '#bdb4a0', false);
    // rangka + roda penggerak
    const wx = rear + out * 1.6;
    for (const s of [-1, 1]) b.cyl(wx, H, zc + s * (half - 0.6), 0.22, 5.7, C.metal, { seg: 10, collide: true });
    b.box(wx, H + 5.1, zc, 0.4, 0.4, half * 2 - 0.8, C.metal);
    b.add(GEO.cyl16, '#e63946', trs(wx, CABLE.deck + 0.1 + HANG, zc, 0, CABLE.lane, 0.22, CABLE.lane));
    b.box(rear + out * 3, H + 5.7, zc, 6, 0.25, half * 2 + 0.6, '#3d5a80');
    signs.add('CABLE CAR · KERETA GANTUNG', trs(rear + out * 6.05, H + 5.3, zc, out * Math.PI / 2), 5.6, '#5a189a');
    b.box(rear + out * 5.95, H + 4.6, zc, 0.12, 1.4, 5.8, C.navy);
  };
  station(-77, -66, -18, 6, 1, 'Cable Car');
  for (const [z, n] of [[-23.2, 2], [-12.8, 1]]) {
    b.box(-74.6, CABLE.deck, z, 0.1, 2.2, 0.1, C.dark, { collide: true });
    for (const ry of [Math.PI / 2, -Math.PI / 2]) signs.add(`PLATFORM ${n}`, trs(-74.6 + Math.sign(ry) * 0.07, 2.4, z, ry), 2.2, C.navy);
  }
  station(141, 150.4, -63, 4.4, -1, 'Mini Station');
  signs.add('MINI STATION', trs(150.5, 3.4, -63, Math.PI / 2), 4, C.navy);
  signs.add('MINI STATION', trs(150.3, 3.4, -63, -Math.PI / 2), 4, C.navy);

  for (const [x, z, r] of [[-84, -13, Math.PI / 2], [-84, -23, Math.PI / 2], [-80, -7.5, Math.PI], [-70, -7.5, Math.PI]]) bench(x, z, r);
  for (const [x, z] of [[-86, -7.4], [-64, -7.4], [-64, -29], [-86, -29.5]]) lamp(x, z);
  for (const [x, z] of [[-96.8, -29], [-96.8, -8], [-92, -29.3]]) tree(x, z, 0.85);
  spots.platform2 = { id: 'platform2', x: -71.5, y: CABLE.deck, z: -22.2, r: 2.4, label: 'Platform 2' };

  // ================= KABEL & TIANG =================
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (const lane of [0, 1] as const) {
    const n = 56;
    for (let i = 0; i < n; i++) {
      cabinAt(lane, i / n, p); cabinAt(lane, (i + 1) / n, q);
      const len = p.distanceTo(q);
      b.add(GEO.box, C.dark, trs((p.x + q.x) / 2, (p.y + q.y) / 2 + HANG, (p.z + q.z) / 2, yaw, 0.09, 0.09, len + 0.05, -Math.asin((q.y - p.y) / len)), { outline: false });
    }
  }
  // jalur di peta kota
  for (let i = 2; i < 58; i++) { const x = CABLE.a[0] + (D.x * i) / 60, z = CABLE.a[1] + (D.z * i) / 60; rect(x - 1.2, z - 0.5, x + 1.2, z + 0.5, '#9b5de5', 'plaza'); }
  for (const x of [-28, 39.9, 96]) {
    const u = (x - CABLE.a[0]) / D.x, z = CABLE.a[1] + D.z * u;
    const top = cabinAt(0, u, p).y + HANG;
    b.cyl(x, 0, z, 0.9, 0.5, '#a8a293', { seg: 10, collide: true });
    b.cyl(x, 0.5, z, 0.42, top, C.metal, { seg: 10, collide: true });
    b.add(GEO.box, '#e63946', trs(x, top + 0.35, z, yaw, CABLE.lane * 2 + 1.2, 0.35, 0.5));
    for (const lane of [0, 1] as const) { cabinAt(lane, u, p); b.box(p.x, top + 0.02, p.z, 0.2, 0.22, 0.6, C.dark, { outline: false, ry: yaw }); }
  }

  // ================= GONDOLA =================
  const cabins = (['#e63946', '#2a9d8f'] as const).map((col) => {
    const g = mkGroup((w) => {
      w.box(0, -0.12, 0, 2.1, 0.12, 3.0, C.dark);
      for (const s of [-1, 1]) {
        w.box(s * 1.0, 0, 0, 0.1, 0.8, 3.0, col);
        w.box(0, 0, s * 1.45, 2.1, 0.8, 0.1, col);
        for (const z of [-1.45, 1.45]) w.box(s * 1.0, 0.8, z, 0.1, 1.3, 0.1, C.white, { outline: false });
        w.box(s * 1.06, 0.3, 0, 0.02, 0.2, 2.9, C.white, { outline: false });
      }
      w.box(0, 2.1, 0, 2.3, 0.18, 3.2, col);
      w.box(0, 0, 0, 1.6, 0.42, 0.5, '#a8774e');       // bangku
      w.box(0, 2.28, 0, 0.14, HANG - 2.2, 0.14, C.dark); // gantungan
      w.box(0, HANG - 0.12, 0, 0.3, 0.3, 1.0, C.metal);
    });
    g.rotation.y = yaw;
    group.add(g);
    return g;
  });

  const cityExit = new THREE.Vector3(-73, CABLE.deck, -18), fairExit = new THREE.Vector3(147.4, CABLE.deck, -63);
  const mk = (end: 0 | 1): Ride => ({
    id: 'cablecar', name: 'Cable Car', nameId: end ? 'Kereta Gantung ke Pusat Kota' : 'Kereta Gantung ke Taman Ria',
    spot: end ? fairExit : new THREE.Vector3(-71.5, CABLE.deck, -18),
    wait() {
      const now = clock();
      const s = [schedule(0, now), schedule(1, now)];
      return s.some((x) => x.at === end) ? 0 : Math.ceil(Math.min(...s.map((x) => (x.toFair ? 0 : 1) === end ? Infinity : x.left)));
    },
    start(): RideRun {
      const lane: 0 | 1 = schedule(0, clock()).at === end ? 0 : 1;
      const boarded = clock();
      const s0 = schedule(lane, boarded);
      const arrive = boarded + s0.left + CABLE.travel;
      const gone = () => clock() - boarded >= s0.left;
      return {
        seat() {
          const now = clock();
          // setelah tiba, tetap di stasiun tujuan
          const pos = cabinAt(lane, now >= arrive ? 1 - end : schedule(lane, now).u);
          return { pos: pos.setY(pos.y + 0.45), yaw: end ? yaw + Math.PI : yaw };
        },
        done: () => clock() >= arrive,
        locked: () => gone(),
        get exit() { return clock() >= arrive ? (end ? cityExit : fairExit) : (end ? fairExit : cityExit); },
      };
    },
  });

  return {
    rides: [mk(0), mk(1)],
    update: () => { const now = clock(); for (const l of [0, 1] as const) cabinAt(l, schedule(l, now).u, cabins[l].position); },
  };
}
