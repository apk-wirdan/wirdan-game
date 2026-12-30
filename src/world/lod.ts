import type * as THREE from 'three';
import { WorldBuilder } from '../engine/builder';
import { sharedMaterials } from '../engine/materials';
import type { AddPart } from './furniture';

/**
 * Tingkat detail menurut jarak: versi high-poly hanya digambar di dekat pemain, dari jauh memakai versi ringkas.
 * Dengan begitu perabot & kendaraan parkir boleh sangat halus tanpa membebani ponsel.
 */
interface Item { x: number; z: number; near: number; far: number; /** versi halus dibuat saat pertama kali didekati */ hi: () => THREE.Object3D; made?: THREE.Object3D; parent: THREE.Object3D; lo: THREE.Object3D | null; y?: [number, number] }
const items: Item[] = [];
/** `near` = jarak pindah ke versi halus; `far` = tidak digambar sama sekali; `y` = rentang tinggi kaki pemain untuk versi halus */
export function addLod(i: Item): void { items.push(i); }
export function updateLod(x: number, y: number, z: number): void {
  for (const i of items) {
    const d = Math.hypot(x - i.x, z - i.z), on = d < i.near && (!i.y || (y > i.y[0] && y < i.y[1]));
    if (on && !i.made) i.parent.add(i.made = i.hi());
    if (i.made) i.made.visible = on;
    if (i.lo) i.lo.visible = !on && d < i.far;
  }
}

/** Perabot di luar ruangan, dikumpulkan per petak 36 m supaya sedikit kali gambar. */
type Draw = (add: AddPart) => void;
const CELL = 36;
const cells = new Map<string, { lo: Draw[]; hi: Draw[]; x: number; z: number }>();
export function outdoor(x: number, z: number, lo: Draw, hi: Draw): void {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = `${i},${j}`; let c = cells.get(k);
  if (!c) cells.set(k, c = { lo: [], hi: [], x: (i + 0.5) * CELL, z: (j + 0.5) * CELL });
  c.lo.push(lo); c.hi.push(hi);
}
export const drawGroup = (list: Draw[]): THREE.Group => { const b = new WorldBuilder(); for (const f of list) f((g, c, m, o) => b.add(g, c, m, { ...o, collide: false })); return b.build(sharedMaterials.world, sharedMaterials.outline).group; };
/** panggil sekali setelah seluruh kota selesai disusun */
export function placeOutdoor(parent: THREE.Object3D): void {
  for (const c of cells.values()) { const lo = drawGroup(c.lo); parent.add(lo); addLod({ x: c.x, z: c.z, near: 40, far: 190, hi: () => drawGroup(c.hi), parent, lo }); }
  cells.clear();
}
