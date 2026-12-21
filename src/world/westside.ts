import * as THREE from 'three';
import { WorldBuilder, GEO, trs } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import type { SignAtlas } from './signs';
import type { BOpts, MapRect, Spot } from './city';

/**
 * SISI BARAT KOTA (x -152…-100), dibangun seperti Kampung & Taman Ria di timur:
 *  - SEKOLAH & LAPANGAN OLAHRAGA (utara, z -100…-42.4) — masuk dari Taman Bukit atau dari stasiun.
 *  - STASIUN KERETA (selatan, z -42…67.6) — masuk dari Main Street & Sea Road.
 * Dua kereta keluar-masuk terowongan dan berhenti di peron 1 & 2.
 */
export interface WestCtx {
  b: WorldBuilder;
  group: THREE.Group;
  signs: SignAtlas;
  spots: Record<string, Spot>;
  rect: (x0: number, z0: number, x1: number, z1: number, color: string, kind: MapRect['kind'], label?: string) => void;
  road: (x0: number, z0: number, x1: number, z1: number, label?: string) => void;
  building: (o: BOpts) => void;
  stairs: (x: number, z: number, dir: 'x+' | 'x-' | 'z+' | 'z-', width: number, y0: number, rise: number, run: number, color?: string, rails?: boolean) => void;
  tree: (x: number, z: number, s?: number, kind?: 'round' | 'pine' | 'palm') => void;
  lamp: (x: number, z: number) => void;
  bench: (x: number, z: number, ry: number) => void;
}

const W = {
  grass: '#8cc27e', field: '#6fb35f', line: '#f6f3ea', pave: '#d8d0bf', pave2: '#e4dccb', path: '#d6c7a1',
  court: '#d9773f', ballast: '#9c9488', rail: '#6b6f78', sleeper: '#77513a', plat: '#cfc6b3', edge: '#ffd166',
  stone: '#a8a293', dark: '#1d1a22', white: '#f6f3ea', metal: '#9aa3ab',
};

const mkGroup = (fn: (b: WorldBuilder) => void): THREE.Group => {
  const wb = new WorldBuilder();
  fn(wb);
  return wb.build(sharedMaterials.world, sharedMaterials.outline).group;
};

export function buildWestSide(ctx: WestCtx): { update: (t: number) => void } {
  const { b, group, signs, spots, rect, road, building, stairs, tree, lamp, bench } = ctx;
  const updates: ((t: number) => void)[] = [];
  const X0 = -152, X1 = -100;

  // ================================================================
  // SEKOLAH (School & Sports)
  // ================================================================
  {
    const Z0 = -100, Z1 = -42.4;
    b.slab(X0, X1, Z0, Z1, -6, 0, W.grass, { collide: true, outline: false });
    rect(X0, Z0, X1, Z1, W.grass, 'grass');
    // halaman depan sekolah (tersambung ke Taman Bukit lewat celah di x -101, z -84…-76)
    b.slab(-150, X1, -86, -73.5, 0, 0.03, W.pave2, { outline: false });
    rect(-150, -86, X1, -73.5, W.pave2, 'plaza', 'Schoolyard');
    // jalan setapak dari gerbang stasiun ke halaman
    b.slab(-128, -124, -73.5, Z1, 0, 0.03, W.path, { outline: false });
    rect(-128, -73.5, -124, Z1, W.path, 'plaza');

    building({ x: -126, z: -92, w: 34, d: 9, h: 8.5, color: '#f4d58d', face: 's', sign: 'SUNRISE SCHOOL', signBg: '#1d4e89', columns: true, trim: '#ffffff', label: 'Sunrise School' });
    // tiang bendera merah-putih
    {
      const fx = -118, fz = -79;
      b.slab(fx - 0.9, fx + 0.9, fz - 0.9, fz + 0.9, 0, 0.35, W.stone, { collide: true });
      b.cyl(fx, 0.35, fz, 0.08, 7.4, '#d9d4c7', { seg: 6, collide: true });
      b.sphere(fx, 7.8, fz, 0.14, '#e9c46a');
      b.box(fx + 0.7, 6.75, fz, 1.3, 0.38, 0.04, '#d62828', { outline: false });
      b.box(fx + 0.7, 6.37, fz, 1.3, 0.38, 0.04, W.white, { outline: false });
    }
    // kantin
    // kantin di samping timur gedung sekolah (jalan masuk dari Taman Bukit di z -84…-76 tetap lapang)
    building({ x: -104.5, z: -92.5, w: 6.5, d: 7, h: 3.6, color: '#ffd6a5', face: 's', sign: 'CANTEEN', signBg: '#e76f51', awning: ['#e76f51', '#fff3e0'], label: 'Canteen' });
    for (const [x, z] of [[-113, -83.8], [-119.5, -83.8]]) {
      b.box(x, 0, z, 2.4, 0.75, 0.9, '#a8774e', { collide: true });
      bench(x, z - 1.0, Math.PI);
      bench(x, z + 1.0, 0);
    }
    // papan pengumuman
    b.box(-136, 0, -86.4, 0.12, 2.2, 0.12, W.dark, { outline: false });
    b.box(-132, 0, -86.4, 0.12, 2.2, 0.12, W.dark, { outline: false });
    b.box(-134, 1.2, -86.4, 4.2, 1.2, 0.12, '#2d6a4f');
    signs.add('ENGLISH TEST: TOMORROW!', trs(-134, 1.8, -86.32), 3.8, '#2d6a4f');

    // ---- lapangan sepak bola (sejajar sumbu z) ----
    {
      const fx0 = -150, fx1 = -131, fz0 = -70, fz1 = -49;
      b.slab(fx0, fx1, fz0, fz1, 0, 0.035, W.field, { outline: false });
      rect(fx0, fz0, fx1, fz1, W.field, 'grass', 'Football Field');
      const L = (x0: number, x1: number, z0: number, z1: number) => b.slab(x0, x1, z0, z1, 0.035, 0.05, W.line, { outline: false });
      L(fx0 + 0.8, fx1 - 0.8, fz0 + 0.8, fz0 + 0.95);
      L(fx0 + 0.8, fx1 - 0.8, fz1 - 0.95, fz1 - 0.8);
      L(fx0 + 0.8, fx0 + 0.95, fz0 + 0.8, fz1 - 0.8);
      L(fx1 - 0.95, fx1 - 0.8, fz0 + 0.8, fz1 - 0.8);
      L(fx0 + 0.8, fx1 - 0.8, -59.57, -59.43);
      const cx = (fx0 + fx1) / 2;
      b.add(new THREE.RingGeometry(2.8, 3.0, 36, 1).rotateX(-Math.PI / 2), W.line, trs(cx, 0.05, -59.5), { outline: false });
      // gawang
      for (const [gz, s] of [[fz0 + 1.1, 1], [fz1 - 1.1, -1]] as [number, number][]) {
        for (const dx of [-2.2, 2.2]) b.cyl(cx + dx, 0, gz, 0.07, 2.2, W.white, { seg: 6, collide: true });
        b.box(cx, 2.15, gz, 4.5, 0.12, 0.12, W.white, { outline: false });
        b.box(cx, 0, gz - s * 0.9, 4.4, 2.1, 0.03, '#e8e4da', { outline: false });
      }
    }
    // ---- lapangan basket ----
    {
      const x0 = -121, x1 = -104, z0 = -70, z1 = -52;
      b.slab(x0, x1, z0, z1, 0, 0.035, W.court, { outline: false });
      rect(x0, z0, x1, z1, W.court, 'plaza', 'Basketball Court');
      const L = (a: number, c: number, d: number, e: number) => b.slab(a, c, d, e, 0.035, 0.05, W.line, { outline: false });
      L(x0 + 0.6, x1 - 0.6, z0 + 0.6, z0 + 0.75); L(x0 + 0.6, x1 - 0.6, z1 - 0.75, z1 - 0.6);
      L(x0 + 0.6, x0 + 0.75, z0 + 0.6, z1 - 0.6); L(x1 - 0.75, x1 - 0.6, z0 + 0.6, z1 - 0.6);
      L(x0 + 0.6, x1 - 0.6, -61.07, -60.93);
      const cx = (x0 + x1) / 2;
      for (const [hz, s] of [[z0 + 0.9, 1], [z1 - 0.9, -1]] as [number, number][]) {
        b.cyl(cx, 0, hz, 0.1, 3.4, W.metal, { seg: 6, collide: true });
        b.box(cx, 2.9, hz + s * 0.25, 1.8, 1.1, 0.08, W.white);
        b.add(new THREE.TorusGeometry(0.24, 0.03, 6, 16).rotateX(Math.PI / 2), '#e63946', trs(cx, 3.05, hz + s * 0.6), { outline: false });
      }
    }
    // gerbang sekolah dari stasiun
    for (const gx of [-128.2, -123.8]) { b.box(gx, 0, -43, 0.8, 3.6, 0.8, '#1d4e89', { collide: true }); b.sphere(gx, 3.9, -43, 0.4, '#e9c46a'); }
    b.box(-126, 3.2, -43, 5.2, 0.7, 0.4, '#1d4e89');
    signs.add('SCHOOL', trs(-126, 3.55, -42.78), 3.2, '#1d4e89');
    signs.add('SCHOOL', trs(-126, 3.55, -43.22, Math.PI), 3.2, '#1d4e89');
    // pohon & lampu
    for (let x = -148; x < -100; x += 7) tree(x, -98.6, 1.0, 'round');
    for (const [x, z] of [[-150, -80], [-150, -74], [-104, -48], [-118, -46], [-131.5, -45], [-104, -72]]) tree(x, z, 0.9);
    for (const [x, z] of [[-130, -74], [-122, -74], [-110, -86], [-140, -74]]) lamp(x, z);
    spots.school_gate = { id: 'school_gate', x: -126, y: 0, z: -45, r: 3, label: 'School gate' };
  }

  // ================================================================
  // STASIUN KERETA (Train Station)
  // ================================================================
  {
    const Z0 = -42, Z1 = 67.6;
    b.slab(X0, X1, Z0, Z1, -6, 0, W.pave, { collide: true, outline: false });
    rect(X0, Z0, X1, Z1, W.pave, 'plaza');
    b.slab(X0, X1, 67.6, 68.1, -5, 0.15, W.stone, { collide: true });
    road(-116, -4, X1, 4);
    road(-106, 34, X1, 42);
    // pelataran depan stasiun
    b.slab(-116, -101, -16, -4, 0, 0.03, W.pave2, { outline: false });
    b.slab(-116, -101, 4, 16, 0, 0.03, W.pave2, { outline: false });

    building({ x: -121, z: 0, w: 20, d: 9, h: 7, color: '#b5543c', face: 'e', sign: 'TRAIN STATION', signBg: '#1d3557', columns: true, trim: '#f6f3ea', label: 'Train Station' });
    // jam besar di atas pintu
    {
      const cx = -116.3, cy = 5.7;
      b.add(GEO.cyl16, W.white, trs(cx, cy, 0, 0, 0.85, 0.14, 0.85, 0, Math.PI / 2), {});
      b.add(GEO.box, W.dark, trs(cx + 0.09, cy + 0.25, 0, 0, 0.03, 0.5, 0.07), { outline: false });
      b.add(GEO.box, W.dark, trs(cx + 0.09, cy, 0.18, 0, 0.03, 0.06, 0.36), { outline: false });
    }
    // papan jadwal keberangkatan
    {
      const bx = -110, bz = -12;
      for (const dz of [-1.8, 1.8]) b.box(bx, 0, bz + dz, 0.15, 2.6, 0.15, W.dark, { collide: true });
      b.box(bx, 1.4, bz, 0.15, 1.9, 4.0, '#1d3557');
      const face = (y: number, text: string, w: number, bg: string) => {
        signs.add(text, trs(bx + 0.09, y, bz, Math.PI / 2), w, bg);
        signs.add(text, trs(bx - 0.09, y, bz, -Math.PI / 2), w, bg);
      };
      face(3.0, 'DEPARTURES', 3.2, '#1d3557');
      face(2.5, 'HARBOR CITY  4:15  P2', 3.6, '#22325c');
      face(2.0, 'HILL TOWN  4:30  P1', 3.6, '#22325c');
    }

    // ---- rel & peron ----
    const TZ0 = -36, TZ1 = 63;
    const track = (cx: number) => {
      b.slab(cx - 2, cx + 2, TZ0, TZ1, 0, 0.06, W.ballast, { outline: false });
      for (let z = TZ0 + 0.6; z < TZ1; z += 1.4) b.slab(cx - 1.25, cx + 1.25, z - 0.18, z + 0.18, 0.06, 0.12, W.sleeper, { outline: false });
      for (const dx of [-0.75, 0.75]) b.slab(cx + dx - 0.06, cx + dx + 0.06, TZ0, TZ1, 0.12, 0.24, W.rail, { outline: false });
      // penahan ujung rel
      b.box(cx, 0, TZ1 - 0.5, 2.6, 1.0, 0.6, '#e63946', { collide: true });
      b.box(cx, 1.0, TZ1 - 0.5, 2.6, 0.2, 0.62, W.white, { outline: false });
      rect(cx - 2, TZ0, cx + 2, TZ1, '#8a857b', 'road');
    };
    track(-135);
    track(-144);
    const PZ0 = -26, PZ1 = 40, PH = 0.32;
    const platform = (x0: number, x1: number, n: number, edges: number[]) => {
      b.slab(x0, x1, PZ0, PZ1, 0, PH, W.plat, { collide: true });
      for (const ex of edges) b.slab(ex - 0.2, ex + 0.2, PZ0, PZ1, PH, PH + 0.012, W.edge, { outline: false });
      const cx = (x0 + x1) / 2, w = x1 - x0 - 0.4;
      stairs(cx, PZ0 - 1.4, 'z+', w, 0, PH, 1.4, '#bdb4a0', false);
      stairs(cx, PZ1 + 1.4, 'z-', w, 0, PH, 1.4, '#bdb4a0', false);
      // atap peron (visual saja, bukan collider)
      for (let z = -12; z <= 28; z += 8) b.cyl(cx, PH, z, 0.12, 3.2, W.metal, { seg: 6, collide: true });
      b.slab(x0 - 0.3, x1 + 0.3, -15, 31, PH + 3.2, PH + 3.4, '#3d5a80', { castShadow: true });
      for (const [sz, ry] of [[-2.6, Math.PI / 2], [-2.6, -Math.PI / 2], [18, Math.PI / 2], [18, -Math.PI / 2]] as [number, number][]) {
        b.box(cx, PH + 2.3, sz, 0.1, 0.7, 2.4, '#1d3557', { outline: false });
        signs.add(`PLATFORM ${n}`, trs(cx + (ry > 0 ? 0.06 : -0.06), PH + 2.65, sz, ry), 2.2, '#1d3557');
      }
      for (const z of [-20, 4, 34]) bench(cx, z, ry0(n));
      rect(x0, PZ0, x1, PZ1, W.plat, 'pier', `Platform ${n}`);
    };
    const ry0 = (n: number) => (n === 1 ? -Math.PI / 2 : Math.PI / 2);
    platform(-133, -128, 1, [-132.8]);
    platform(-142, -137, 2, [-141.8, -137.2]);
    // tanjakan dari sisi pelataran ke peron 1
    for (const z of [-14, 14]) stairs(-126.6, z, 'x-', 3, 0, PH, 1.4, '#bdb4a0', false);
    // penyeberangan pejalan kaki di atas rel (zebra)
    for (const zc of [-31.5, 44.5]) {
      for (let x = -146; x < -128; x += 1.1) b.slab(x, x + 0.6, zc - 1.4, zc + 1.4, 0.245, 0.26, W.line, { outline: false });
      signs.add('LOOK BOTH WAYS!', trs(-127.4, 1.7, zc, Math.PI / 2), 2.4, '#c1121f');
      b.box(-127.4, 0, zc - 1.0, 0.1, 1.5, 0.1, W.dark, { outline: false });
      b.box(-127.4, 0, zc + 1.0, 0.1, 1.5, 0.1, W.dark, { outline: false });
    }
    // terowongan (menembus ke bawah halaman sekolah)
    {
      b.slab(-148.5, -130.5, -47, -36, 0, 6.2, '#7a9e6e', { collide: true });
      b.slab(-149, -130, -36.6, -36, 0, 6.4, W.stone, { collide: true });
      for (const cx of [-135, -144]) {
        b.box(cx, 0, -35.95, 3.6, 4.4, 0.08, W.dark, { outline: false });
        b.box(cx, 4.4, -35.9, 4.2, 0.5, 0.2, '#8c8678');
      }
      signs.add('TUNNEL', trs(-139.5, 5.3, -35.85), 2.4, '#5c5a55');
      rect(-148.5, -47, -130.5, -36, '#7a9e6e', 'building', 'Tunnel');
    }
    // pagar barat & dekorasi
    for (let z = -34; z < 66; z += 2.2) b.box(-148.8, 0, z, 0.1, 1.1, 0.1, W.dark, { outline: false });
    b.slab(-148.85, -148.75, -34, 66, 0.9, 0.98, W.dark, { outline: false });
    for (let z = -30; z < 66; z += 9) tree(-150.6, z, 0.9, 'pine');
    for (const [x, z] of [[-104, -18], [-104, 18], [-112, 24], [-112, -24], [-106, 54], [-120, 58]]) tree(x, z, 0.95);
    for (const [x, z] of [[-114, -8], [-114, 8], [-118, 22], [-118, -22], [-110, 46]]) lamp(x, z);
    for (const [x, z, r] of [[-112, -6.5, Math.PI / 2], [-112, 6.5, Math.PI / 2]] as number[][]) bench(x, z, r);
    // kios kecil
    building({ x: -118, z: 30, w: 5, d: 4, h: 3.0, color: '#f6bd60', face: 'e', sign: 'KIOSK', signBg: '#2a9d8f', awning: ['#2a9d8f', '#fdf6e3'], label: 'Kiosk' });
    spots.platform2 = { id: 'platform2', x: -139.5, y: PH, z: 7, r: 4.5, label: 'Platform 2' };

    // ---- kereta: datang dari terowongan, berhenti di peron, lalu kembali ----
    const makeTrain = (body: string, stripe: string) => {
      const parts: { g: THREE.Group; off: number; len: number }[] = [];
      const car = (len: number, loco: boolean) => mkGroup((w) => {
        w.box(0, 0.5, 0, 2.7, 2.9, len, body);
        w.box(0, 1.2, 0, 2.74, 0.35, len - 0.2, stripe, { outline: false });
        w.box(0, 3.4, 0, 2.5, 0.25, len - 0.4, '#d9d4c7');
        const nWin = Math.floor((len - 1.5) / 1.6);
        for (let k = 0; k < nWin; k++) {
          const z = -len / 2 + 1.2 + k * 1.6 + 0.4;
          for (const s of [-1, 1]) w.box(s * 1.37, 1.75, z, 0.04, 0.9, 1.1, '#bfe0ec', { outline: false });
        }
        for (const s of [-1, 1]) for (const z of [-len / 2 + 1.3, len / 2 - 1.3]) w.add(GEO.cyl10, W.dark, trs(s * 0.75, 0.45, z, 0, 0.42, 0.25, 0.42, 0, Math.PI / 2), { outline: false });
        if (loco) {
          w.box(0, 1.6, len / 2 + 0.02, 2.3, 1.1, 0.05, '#bfe0ec', { outline: false });
          w.box(0, 0.35, len / 2 + 0.3, 2.4, 0.5, 0.5, '#ffd166');
          for (const s of [-0.75, 0.75]) w.sphere(s, 0.95, len / 2 + 0.05, 0.16, '#fff3b0', { detail: 0 });
        }
      });
      for (const [off, len, loco] of [[0, 8.5, true], [-9.2, 8.5, false], [-18.4, 8.5, false]] as [number, number, boolean][]) {
        const g = car(len, loco);
        group.add(g);
        parts.push({ g, off, len });
      }
      return parts;
    };
    const runTrain = (cx: number, parts: ReturnType<typeof makeTrain>, phase: number, stopZ: number) => {
      const T = 70, HID = -72;
      const ease = (u: number) => u * u * (3 - 2 * u);
      updates.push((t) => {
        const e = ((t + phase) % T + T) % T;
        let z: number;
        if (e < 6) z = HID;
        else if (e < 18) z = HID + (stopZ - HID) * (1 - Math.pow(1 - (e - 6) / 12, 2));
        else if (e < 42) z = stopZ;
        else if (e < 54) z = stopZ + (HID - stopZ) * ease((e - 42) / 12);
        else z = HID;
        for (const p of parts) {
          const pz = z + p.off;
          p.g.position.set(cx, 0.2, pz);
          p.g.visible = pz > -41;
        }
      });
    };
    runTrain(-144, makeTrain('#2a9d8f', '#f6f3ea'), 0, 16);
    runTrain(-135, makeTrain('#e63946', '#ffd166'), 35, 16);
  }

  return { update: (t) => updates.forEach((f) => f(t)) };
}
