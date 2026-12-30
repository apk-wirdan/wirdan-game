import type * as THREE from 'three';
import { addLod } from './lod';
import * as F from './furniture';
import { GEO, WorldBuilder, trs, type PartOptions } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import type { WestCtx } from './westside';
import { OFFICES, STAIR_W, WALL, faceYaw, spotIn, toWorld, type Office, type OfficeId } from './officeMap';

/**
 * Isi gedung Distrik Kafe & Kantor: dinding berjendela, lantai, tangga bolak-balik, pagar, perabot, dan atap.
 * Papan nama, tenda, dan jejak peta tetap digambar `building()` di city.ts (dengan `shell: true`).
 */
/** perabot & pagar hanya digambar bila pemain sedekat ini (m) dari gedungnya, supaya ringan di kartu grafis */
const NEAR = 45;
/** pembuat detail: gambarnya terpisah per gedung, tabrakannya tetap ikut kota */
interface Detail { add(geo: THREE.BufferGeometry, color: string, m: THREE.Matrix4, opts?: PartOptions): void; addCollider(geo: THREE.BufferGeometry, m: THREE.Matrix4): void }

export interface Lift { office: Office; x: number; z: number }

const C = { wall: '#f1e8d8', floor: '#e2cfae', slab: '#cbbf9f', stair: '#a8a293', rail: '#2f6e8f', wood: '#a8774e', dark: '#2b2a33', white: '#f6f3ea', screen: '#5cc8e0', leaf: '#5ea867', metal: '#9aa3ab' };

export function buildInteriors(ctx: WestCtx, colors: Record<OfficeId, string>): { lifts: Lift[]; update: (x: number, z: number) => void } {
  const lifts: Lift[] = [], rooms: { o: Office; group: THREE.Group }[] = [];
  for (const o of Object.values(OFFICES)) {
    const wb = new WorldBuilder();
    const detail: Detail = {
      add: (geo, color, m, opts = {}) => { wb.add(geo, color, m, { ...opts, collide: false }); if (opts.collide) ctx.b.addCollider(geo, m); },
      addCollider: (geo, m) => ctx.b.addCollider(geo, m),
    };
    shell(ctx, o, colors[o.id], detail);
    // perabot tiap lantai: versi ringkas untuk dilihat dari luar, versi high-poly saat pemain di lantai itu
    for (let k = 0; k <= o.levels; k++) {
      const floor = (hi: boolean) => {
        const f = new WorldBuilder();
        furnish(ctx, o, { add: (geo, color, m, opts = {}) => { f.add(geo, color, m, { ...opts, collide: false }); if (opts.collide && !hi) ctx.b.addCollider(geo, m); }, addCollider: (geo, m) => { if (!hi) ctx.b.addCollider(geo, m); } }, k, hi);
        return f.build(sharedMaterials.world, sharedMaterials.outline).group;
      };
      const lo = floor(false);
      ctx.group.add(lo);
      addLod({ x: o.x, z: o.z, near: 20, far: NEAR, y: [k * o.H - 1.6, (k + 1) * o.H - 0.6], hi: () => floor(true), parent: ctx.group, lo });
    }
    const group = wb.build(sharedMaterials.world, sharedMaterials.outline).group;
    group.name = `isi-${o.id}`;
    ctx.group.add(group);
    rooms.push({ o, group });
    if (o.lift) { const [x, z] = toWorld(o, o.lift.x, o.lift.z); lifts.push({ office: o, x, z }); }
  }
  const [x, z, y] = spotIn('tech', OFFICES.tech.levels, -2, 2);
  ctx.spots.tech_roof = { id: 'tech_roof', x, y, z, r: 3.5, label: 'Tech Hub rooftop', floor: true };
  const [hx, hz, hy] = spotIn('hotel', 2, -2, 2);
  ctx.spots.hotel_room = { id: 'hotel_room', x: hx, y: hy, z: hz, r: 2.6, label: 'Hotel, third floor', floor: true };
  return { lifts, update: (px, pz) => { for (const { o, group } of rooms) group.visible = Math.hypot(px - o.x, pz - o.z) < NEAR; } };
}

const baseOf = (o: Office) => trs(o.x, 0, o.z, faceYaw[o.face]);

function shell(ctx: WestCtx, o: Office, color: string, detail: Detail): void {
  const { b } = ctx, base = baseOf(o);
  const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, col: string | null, collide = false, outline = true, to: Detail = b) => {
    const m = base.clone().multiply(trs((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, x1 - x0, y1 - y0, z1 - z0));
    if (col) to.add(GEO.box, col, m, { collide, outline }); else to.addCollider(GEO.box, m);
  };
  const hw = o.w / 2, hd = o.d / 2, top = o.levels * o.H, back = -hd + WALL;

  /** dinding searah sumbu X (front/back) atau Z (kiri/kanan), dengan bukaan jendela */
  const wall = (axis: 'x' | 'z', at: number, a: number, z: number, y0: number, y1: number, windows = true) => {
    const inner = at > 0 ? -1 : 1, t0 = at > 0 ? at - WALL : at, t1 = t0 + WALL;
    const put = (p: number, q: number, lo: number, hi: number, col: string | null, c = false, n0 = t0, n1 = t1, line = true) =>
      (axis === 'x' ? box(p, q, n0, n1, lo, hi, col, c, line) : box(n0, n1, p, q, lo, hi, col, c, line));
    put(a, z, y0, y1, null);
    const lining = (lo: number, hi: number) => put(a, z, lo, hi, C.wall, false, inner < 0 ? t0 - 0.03 : t1, inner < 0 ? t0 : t1 + 0.03, false);
    if (!windows) { put(a, z, y0, y1, color); lining(y0, y1); return; }
    const sill = y0 + 1.0, lint = y0 + 2.7, n = Math.max(1, Math.round((z - a) / 2.6));
    put(a, z, y0, sill, color); lining(y0, sill);
    put(a, z, lint, y1, color); lining(lint, y1);
    for (let i = 0; i <= n; i++) {
      const c = a + 0.15 + ((z - a - 0.3) * i) / n;
      put(c - 0.15, c + 0.15, sill, lint, color);
      if (i < n) { const m = c + (z - a - 0.3) / n / 2; put(m - 0.03, m + 0.03, sill, lint, C.white, false, (t0 + t1) / 2 - 0.03, (t0 + t1) / 2 + 0.03, false); }
    }
  };
  const DOOR = 1.2;
  for (let k = 0; k < o.levels; k++) {
    const y0 = k * o.H, y1 = y0 + o.H;
    if (k) wall('x', hd, -hw, hw, y0, y1);
    else {
      wall('x', hd, -hw, -DOOR, 0, y1); wall('x', hd, DOOR, hw, 0, y1);
      wall('x', hd, -DOOR, DOOR, 2.7, y1, false);
      // kusen + dua daun pintu yang terbuka ke luar
      for (const s of [-1, 1]) {
        box(s * DOOR - 0.06, s * DOOR + 0.06, hd - WALL - 0.02, hd + 0.04, 0, 2.7, C.dark, false, false);
        box(s * 1.25 + (s < 0 ? -0.08 : 0), s * 1.25 + (s < 0 ? 0 : 0.08), hd, hd + 1.0, 0.05, 2.5, '#7d9fbd', false);
      }
      box(-1.1, 1.1, hd + 0.05, hd + 0.9, 0, 0.03, '#c1440e', false, false); // keset
    }
    wall('x', -hd, -hw, hw, y0, y1);
    wall('z', -hw, -hd + WALL, hd - WALL, y0, y1);
    wall('z', hw, -hd + WALL, hd - WALL, y0, y1);
  }
  box(-hw + 0.1, hw - 0.1, -hd + 0.1, hd - 0.1, 0, 0.04, C.floor, false, false);

  // ---- tangga bolak-balik: lantai genap di lajur belakang, ganjil di lajur depannya ----
  const lane = (k: number) => back + STAIR_W / 2 + (k % 2) * (STAIR_W + 0.1);
  const dirs = { s: ['x+', 'x-'], n: ['x-', 'x+'], e: ['z-', 'z+'], w: ['z+', 'z-'] } as const;
  for (let k = 0; k < o.levels; k++) {
    const u = k % 2 ? -1 : 1, [x, z] = toWorld(o, (-u * o.run) / 2, lane(k));
    ctx.stairs(x, z, dirs[o.face][k % 2], STAIR_W, k * o.H, o.H, o.run, C.stair);
    // lantai di atasnya, berlubang di atas tangga
    const y = (k + 1) * o.H, z0 = lane(k) - STAIR_W / 2 - 0.05, z1 = lane(k) + STAIR_W / 2 + 0.05, r = o.run / 2, e = 0.1;
    const roof = k + 1 === o.levels, col = roof ? '#d8d0bf' : C.floor;
    const slab = (a: number, c: number, p: number, q: number) => { if (c - a > 0.12 && q - p > 0.12) { box(a, c, p, q, y - 0.25, y - 0.02, C.slab, true, false); box(a, c, p, q, y - 0.02, y, col, false, false); box(a, c, p, q, y - 0.1, y, null); } };
    slab(-hw + e, hw - e, z1, hd - e);
    slab(-hw + e, hw - e, -hd + e, z0);
    slab(-hw + e, -r, z0, z1);
    slab(r, hw - e, z0, z1);
    // pagar: dua sisi panjang + ujung bawah tangga (ujung atas = tempat keluar)
    const rail = (a: number, c: number, p: number, q: number) => {
      box(a, c, p, q, y + 0.95, y + 1.03, C.rail, false, true, detail); box(a, c, p, q, y + 0.45, y + 0.5, C.rail, false, false, detail);
      const n = Math.max(1, Math.round(Math.max(c - a, q - p) / 1.3));
      for (let i = 0; i <= n; i++) { const px = a + 0.03 + ((c - a - 0.06) * i) / n, pz = p + 0.03 + ((q - p - 0.06) * i) / n; box(px - 0.03, px + 0.03, pz - 0.03, pz + 0.03, y, y + 1, C.rail, false, false, detail); }
      box(a, c, p, q, y, y + 1.25, null);
    };
    rail(-r, r, z1, z1 + 0.06);
    if (k % 2) rail(-r, r, z0 - 0.06, z0);
    if (u > 0) rail(-r - 0.06, -r, z0, z1); else rail(r, r + 0.06, z0, z1);
  }

  // ---- atap: tembok pengaman ----
  for (const [a, c, p, q] of [[-hw, hw, hd - 0.2, hd], [-hw, hw, -hd, -hd + 0.2], [-hw, -hw + 0.2, -hd, hd], [hw - 0.2, hw, -hd, hd]]) {
    box(a, c, p, q, top, top + 1.0, C.white);
    box(a, c, p, q, top, top + 1.4, null);
  }

  // ---- lift ----
  if (o.lift) {
    const { x, z } = o.lift;
    for (let k = 0; k <= o.levels; k++) {
      const y = k * o.H;
      box(x + 0.7, hw - WALL, z - 0.8, z + 0.8, y, y + 2.7, '#c9c3b5', true);
      box(x + 0.66, x + 0.7, z - 0.55, z - 0.02, y + 0.05, y + 2.2, C.metal, false, false);
      box(x + 0.66, x + 0.7, z + 0.02, z + 0.55, y + 0.05, y + 2.2, C.metal, false, false);
      ctx.signs.add('LIFT', base.clone().multiply(trs(x + 0.67, y + 2.45, z, -Math.PI / 2)), 1.0, '#1d3557');
    }
  }
}

/** perabot lantai `only`; `hi` = versi high-poly (tanpa tabrakan & papan nama, keduanya dari versi ringkas) */
function furnish(ctx: WestCtx, o: Office, out: Detail, only: number, hi: boolean): void {
  const base = baseOf(o), none: Detail = { add: () => {}, addCollider: () => {} }, on = (k: number) => (k === only ? out : none);
  const fine = (k: number, x: number, z: number, ry: number, draw: (m: F.Maker) => void): boolean => { if (hi && k === only) draw(new F.Maker(out.add, base.clone().multiply(trs(x, k * o.H + 0.03, z, ry)))); return hi; };
  /** perabot di lantai `k` pada (lx, lz) lokal, diputar `ry` */
  const at = (k: number, lx: number, lz: number, ry = 0) => {
    const m = base.clone().multiply(trs(lx, k * o.H + 0.03, lz, ry));
    return (x: number, y: number, z: number, w: number, h: number, d: number, col: string, collide = false, outline = true) =>
      on(k).add(GEO.box, col, m.clone().multiply(trs(x, y + h / 2, z, 0, w, h, d)), { collide, outline });
  };
  const round = (k: number, lx: number, lz: number, y: number, r: number, h: number, col: string, collide = false) =>
    on(k).add(hi ? GEO.cyl16 : GEO.cyl10, col, base.clone().multiply(trs(lx, k * o.H + 0.03 + y + h / 2, lz, 0, r, h, r)), { collide });
  const chair = (k: number, x: number, z: number, ry: number, col: string) => { if (fine(k, x, z, ry, (m) => F.chair(m, col))) return; const p = at(k, x, z, ry); p(0, 0.4, 0, 0.45, 0.08, 0.45, col); p(0, 0.5, -0.2, 0.45, 0.5, 0.06, col); p(0, 0, 0, 0.1, 0.4, 0.1, C.dark, false, false); };
  const desk = (k: number, x: number, z: number, ry = 0, col = C.wood) => {
    if (fine(k, x, z, ry, (m) => F.desk(m, col, C.screen))) return;
    const p = at(k, x, z, ry);
    p(0, 0.7, 0, 1.6, 0.07, 0.75, col); p(-0.72, 0, 0, 0.08, 0.7, 0.7, C.dark, false, false); p(0.72, 0, 0, 0.08, 0.7, 0.7, C.dark, false, false);
    p(0, 0.95, -0.15, 0.75, 0.45, 0.05, C.dark); p(0, 0.98, -0.12, 0.68, 0.38, 0.03, C.screen, false, false); p(0, 0.77, -0.15, 0.1, 0.2, 0.1, C.dark, false, false);
    p(0, 0.78, 0.15, 0.5, 0.03, 0.16, C.white, false, false);
    on(k).addCollider(GEO.box, base.clone().multiply(trs(x, k * o.H + 0.6, z, ry, 1.6, 1.2, 0.75)));
  };
  const deskSeat = (k: number, x: number, z: number, ry = 0) => { desk(k, x, z, ry); if (fine(k, x + Math.sin(ry) * 0.75, z + Math.cos(ry) * 0.75, ry + Math.PI, (m) => F.officeChair(m, '#e76f51'))) return; chair(k, x + Math.sin(ry) * 0.75, z + Math.cos(ry) * 0.75, ry + Math.PI, '#e76f51'); };
  const table = (k: number, x: number, z: number, col: string, seats = 3) => {
    if (!fine(k, x, z, 0, (m) => F.roundTable(m, 0.55, 0.76, C.white))) { round(k, x, z, 0, 0.06, 0.7, C.dark); round(k, x, z, 0.7, 0.55, 0.06, C.white, true); }
    for (let i = 0; i < seats; i++) { const a = (i / seats) * Math.PI * 2 + 0.6; chair(k, x + Math.sin(a) * 0.95, z + Math.cos(a) * 0.95, a + Math.PI, col); }
  };
  const plant = (k: number, x: number, z: number) => { if (fine(k, x, z, x + z, (m) => F.plant(m))) return; round(k, x, z, 0, 0.25, 0.45, '#b5653f', true); on(k).add(GEO.ico0, C.leaf, base.clone().multiply(trs(x, k * o.H + 0.95, z, 0, 0.5, 0.65, 0.5)), {}); };
  const sofa = (k: number, x: number, z: number, ry: number, col: string) => { if (fine(k, x, z, ry, (m) => F.sofa(m, col))) return; const p = at(k, x, z, ry); p(0, 0, 0, 1.9, 0.42, 0.75, col, true); p(0, 0.42, -0.3, 1.9, 0.45, 0.18, col); for (const s of [-1, 1]) p(s * 0.88, 0.42, 0, 0.16, 0.2, 0.75, col); };
  const counter = (k: number, x: number, z: number, ry: number, len: number, col: string) => { if (fine(k, x, z, ry, (m) => F.counter(m, len, col))) return; const p = at(k, x, z, ry); p(0, 0, 0, len, 1.0, 0.6, col, true); p(0, 1.0, 0, len + 0.1, 0.08, 0.7, C.white); };
  const shelf = (k: number, x: number, z: number, ry: number, len = 1.8) => {
    if (fine(k, x, z, ry, (m) => F.shelf(m, len))) return;
    const p = at(k, x, z, ry);
    p(0, 0, -0.12, len, 2.0, 0.08, C.wood); for (const y of [0, 0.65, 1.3, 1.95]) p(0, y, 0.05, len, 0.06, 0.4, C.wood);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) p(-len / 2 + 0.2 + (i * (len - 0.4)) / 5, 0.08 + r * 0.65, 0.05, 0.14, 0.4, 0.26, ['#e63946', '#457b9d', '#e9c46a', '#2a9d8f', '#6d597a'][(i + r * 2) % 5], false, false);
    on(k).addCollider(GEO.box, base.clone().multiply(trs(x, k * o.H + 1, z, ry, len, 2, 0.45)));
  };
  const rug = (k: number, x: number, z: number, w: number, d: number, col: string) => at(k, x, z)(0, 0, 0, w, 0.015, d, col, false, false);
  const sign = (k: number, text: string, x: number, y: number, z: number, ry: number, w: number, bg: string) => { if (!hi && k === only) ctx.signs.add(text, base.clone().multiply(trs(x, k * o.H + y, z, ry)), w, bg); };
  const board = (k: number, x: number, z: number, ry: number) => { if (fine(k, x, z, ry, (m) => F.board(m))) return; const p = at(k, x, z, ry); p(0, 0.8, 0, 2.2, 1.2, 0.06, C.white, true); p(0, 0.72, 0.05, 2.2, 0.06, 0.12, C.metal, false, false); for (const s of [-0.9, 0.9]) p(s, 0, 0, 0.06, 0.8, 0.4, C.metal, false, false); p(-0.4, 1.5, 0.04, 0.9, 0.05, 0.01, '#e63946', false, false); p(0.1, 1.3, 0.04, 1.5, 0.05, 0.01, '#457b9d', false, false); p(-0.2, 1.1, 0.04, 1.1, 0.05, 0.01, '#2a9d8f', false, false); };
  const umbrella = (k: number, x: number, z: number, col: string) => { if (fine(k, x, z, 0, (m) => F.parasol(m, 2.3, 1.5, 0.55, col))) return; round(k, x, z, 0.7, 0.05, 1.7, C.dark); on(k).add(GEO.cone8, col, base.clone().multiply(trs(x, k * o.H + 2.6, z, 0, 1.5, 0.55, 1.5)), {}); };
  /** nomor lantai di dinding kiri, dekat tangga */
  const hw = o.w / 2;
  for (let k = 0; k < o.levels; k++) if (o.levels > 1) sign(k, `LANTAI ${k + 1}`, -hw + WALL + 0.05, 3.1, 0.4, Math.PI / 2, 2, '#1d3557');

  switch (o.id) {
    case 'kopi':
      rug(0, 0, 1.6, 2, 3.4, '#c1440e');
      counter(0, 2.5, 0.8, Math.PI / 2, 2.8, '#6b4226');
      shelf(0, 4.4, 0.8, -Math.PI / 2, 2.4);
      if (!fine(0, 2.5, 1.6, Math.PI / 2, (m) => F.espresso(m.sub(0, 1.08, 0)))) at(0, 2.5, 1.6)(0, 1.08, 0, 0.5, 0.45, 0.5, C.metal); // mesin kopi
      table(0, -3.1, 1.8, '#2a9d8f'); table(0, -3.1, -0.9, '#e76f51', 2);
      plant(0, 4.2, 3.2); plant(0, -4.3, 3.3);
      sign(0, 'MENU KOPI', 4.68, 3.1, 0.8, -Math.PI / 2, 2.4, '#3b2418');
      for (const [x, z, c] of [[-2.4, 1.6, '#e9c46a'], [2.2, 1.8, '#e76f51'], [-0.2, -0.6, '#2a9d8f']] as [number, number, string][]) { table(1, x, z, c); umbrella(1, x, z, c); }
      plant(1, 4.3, -1.3); plant(1, -4.3, 3.3);
      break;
    case 'tech':
      rug(0, 0, 3.4, 2.4, 5.5, '#28507a');
      counter(0, -3.6, 0.8, 0, 3, '#28507a'); sign(0, 'RECEPTION', -3.6, 0.6, 1.12, 0, 1.6, '#14213d');
      sofa(0, 4, 5.6, Math.PI, '#e9b824'); sofa(0, -4, 5.6, Math.PI, '#e9b824'); plant(0, 6.1, 5.8); plant(0, -6.1, 5.8);
      for (let k = 1; k < 6; k++) {
        if (k === 4) { // ruang server
          for (const x of [-5, -3.2, -1.4]) for (const z of [1.2, 4]) { if (fine(k, x, z, 0, (m) => F.serverRack(m, C.screen))) continue; const p = at(k, x, z); p(0, 0, 0, 0.8, 2.1, 1.6, C.dark, true); for (let i = 0; i < 6; i++) p(0.41, 0.25 + i * 0.3, 0, 0.02, 0.08, 1.3, i % 2 ? '#52b788' : C.screen, false, false); }
          sign(k, 'SERVER ROOM', 0, 3.2, 6.68, Math.PI, 3, '#14213d');
          continue;
        }
        for (const x of [-4.9, -2.2]) for (const z of k % 2 ? [0.4, 4.2] : [2.4, 4.8]) deskSeat(k, x, z, k % 2 ? 0 : Math.PI);
        deskSeat(k, 2.6, 4.6, Math.PI / 2);
        plant(k, 6.1, 5.8); plant(k, -6.1, 5.9);
        board(k, 5, 4.6, -Math.PI / 2);
      }
      rug(6, 0, 2, 7, 4.5, '#6d597a'); // lantai teratas: ruang rapat
      if (!fine(6, -0.8, 2, 0, (m) => F.longTable(m, 4, 1.5, 0.78))) { at(6, -0.8, 2)(0, 0.68, 0, 4, 0.1, 1.5, C.wood, true); at(6, -0.8, 2)(0, 0, 0, 2.4, 0.68, 0.4, C.dark); }
      for (const x of [-2.2, -0.8, 0.6]) { chair(6, x, 3.2, Math.PI, '#e76f51'); chair(6, x, 0.8, 0, '#e76f51'); }
      board(6, -5.6, 2.2, Math.PI / 2); plant(6, 6.1, 5.8);
      for (const x of [-4.4, 1.6]) sofa(7, x, 5.8, Math.PI, '#2a9d8f'); // taman atap
      for (const [x, z] of [[-6, 5.9], [-6, 0], [6, 5.9], [4, 5.9]]) plant(7, x, z);
      { const p = at(7, -5.2, -1.6); p(0, 0, 0, 1.4, 1, 1.2, C.metal, true); }
      round(7, 5.8, -1.8, 0, 0.08, 5, C.metal, true);
      break;
    case 'bank':
      rug(0, 0, 2.6, 2.4, 5.6, '#264653');
      counter(0, -3.9, 1.0, 0, 4, '#264653'); counter(0, 4.1, 1.0, 0, 3.6, '#264653'); sign(0, 'TELLER', -3.9, 0.6, 1.32, 0, 1.6, '#1d3557');
      sofa(0, 4.5, 5.1, Math.PI, '#8d99ae'); plant(0, 6.2, 5.2); plant(0, -6.2, 5.2);
      for (const x of [-4.6, -1.8]) for (const z of [0.8, 3.8]) deskSeat(1, x, z);
      sofa(1, 3.6, 4.9, Math.PI, '#e9b824'); shelf(1, 6.5, 1.5, -Math.PI / 2, 2.4); plant(1, 6.2, 5.2);
      { // ruang brankas
        const p = at(2, 4.9, 3.6, -Math.PI / 2);
        p(0, 0, -0.6, 3.2, 2.9, 1.6, C.metal, true); p(0, 0.25, 0.25, 2.2, 2.3, 0.14, '#6b7280');
        on(2).add(GEO.cyl16, '#e9b824', base.clone().multiply(trs(4.9 - 0.36, 2 * o.H + 1.45, 3.6, 0, 0.45, 0.12, 0.45, 0, Math.PI / 2)), {});
        for (let i = 0; i < 6; i++) at(2, -5.6 + (i % 3) * 0.75, 4.6 - Math.floor(i / 3) * 0.55)(0, 0, 0, 0.6, 0.3, 0.35, '#f4c430', true);
        sign(2, 'VAULT · BRANKAS', 0, 3.2, 5.68, Math.PI, 3, '#264653');
        desk(2, -2.4, 0.3);
      }
      for (const x of [-4, 3.6]) sofa(3, x, 4.8, Math.PI, '#e76f51');
      plant(3, 6.2, 5.1); plant(3, -6.2, 5.1); at(3, 5.2, -0.8)(0, 0, 0, 1.6, 1, 1.2, C.metal, true);
      break;
    case 'hotel':
      rug(0, 0, 2, 2.4, 4.6, '#9d0208');
      counter(0, -3, 0.9, 0, 2.6, '#6b2d1a'); sign(0, 'RECEPTION', -3, 0.6, 1.22, 0, 1.6, '#7a1c1c');
      sofa(0, -3.2, 4.1, Math.PI, '#9d0208'); plant(0, 4.2, 4.2); plant(0, 4.2, 3);
      for (let k = 1; k < 4; k++) for (const [x, col] of [[-3.1, '#457b9d'], [1.2, '#e9c46a']] as [number, string][]) {
        fine(k, x + 1.15, 4.2, 0, (m) => F.nightstand(m)); if (fine(k, x, 3.4, 0, (m) => F.bed(m, col))) continue;
        const p = at(k, x, 3.4); p(0, 0, 0, 1.6, 0.45, 2.1, C.wood, true); p(0, 0.45, 0, 1.5, 0.18, 2.0, C.white); p(0, 0.62, -0.35, 1.54, 0.06, 1.3, col); p(0, 0.63, 0.75, 1.1, 0.14, 0.4, C.white); p(0, 0, 1.08, 1.7, 1.2, 0.1, C.wood);
        at(k, x + 1.15, 4.2)(0, 0, 0, 0.45, 0.5, 0.45, C.wood, true); round(k, x + 1.15, 4.2, 0.5, 0.16, 0.35, '#fff1b8');
      }
      for (const [x, z, c] of [[-2.9, 2.9, '#e9c46a'], [1.3, 3.2, '#f497b6']] as [number, number, string][]) { table(4, x, z, c, 2); umbrella(4, x, z, c); }
      for (const [x, z] of [[-4.3, 4.3], [4.3, 4.3], [-4.3, -0.6]]) plant(4, x, z);
      break;
    case 'cowork':
      rug(0, 0, 2, 2.4, 4.6, '#1b4965');
      if (!fine(0, -3.6, 1.6, 0, (m) => F.longTable(m, 3, 1.2, 0.76))) { at(0, -3.6, 1.6)(0, 0.68, 0, 3, 0.08, 1.2, C.wood, true); at(0, -3.6, 1.6)(0, 0, 0, 1.8, 0.68, 0.3, C.dark); }
      for (const x of [-4.6, -3.6, -2.6]) { chair(0, x, 2.6, Math.PI, '#52b788'); chair(0, x, 0.6, 0, '#52b788'); }
      sofa(0, 4, 4, Math.PI, '#f4a261'); shelf(0, 5.5, 1, -Math.PI / 2, 2.2); plant(0, -5.3, 4.2);
      board(1, 0, 4.4, Math.PI);
      deskSeat(1, -4.2, 0.6); deskSeat(1, -4.2, 3.4); deskSeat(1, 4.4, 3.6, Math.PI); sofa(1, 4.9, 0.4, -Math.PI / 2, '#e76f51'); plant(1, 5.3, 4.2);
      table(2, -3, 1.8, '#f4a261'); umbrella(2, -3, 1.8, '#f4a261'); sofa(2, 3.4, 4.1, Math.PI, '#52b788'); plant(2, 5.2, 4.1); plant(2, -5.2, 4.1);
      break;
  }
}
