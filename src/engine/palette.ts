import * as THREE from 'three';
import { surfaceOf, type Surface, SURFACES } from './surfaces';

/**
 * Color Palette Atlas (512x512 px, 32x32 sel @ 16px = 1024 warna).
 * Semua bangunan, properti, dan karakter memakai SATU tekstur ini;
 * warna dipilih dengan menggeser UV ke tengah sel warna — sama seperti
 * alur kerja di Blender (UV ke palet), sehingga cukup 1 material.
 */
const SIZE = 512;
const CELL = 16;
const PER_ROW = SIZE / CELL;

class PaletteAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  /** jenis permukaan (bata, aspal, kayu, …) tiap sel warna; dibaca shader gaya Sinematik */
  readonly surface: THREE.DataTexture;
  private ctx: CanvasRenderingContext2D;
  private cells = new Map<string, number>();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#ff00ff';
    this.ctx.fillRect(0, 0, SIZE, SIZE);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.flipY = false;
    this.surface = new THREE.DataTexture(new Uint8Array(PER_ROW * PER_ROW * 4), PER_ROW, PER_ROW);
    this.surface.needsUpdate = true;
  }

  /** UV (pusat sel) untuk sebuah warna CSS. Warna baru otomatis didaftarkan.
   *  Warna yang sama dengan jenis permukaan berbeda menempati sel berbeda. */
  uv(color: string, surf?: Surface): [number, number] {
    const hex = new THREE.Color(color).getHexString(), kind = surf ?? surfaceOf(hex), key = hex + kind;
    let idx = this.cells.get(key);
    if (idx === undefined) {
      idx = this.cells.size;
      if (idx >= PER_ROW * PER_ROW) {
        idx = PER_ROW * PER_ROW - 1;
        console.warn('Palette atlas penuh, warna dibagi:', color);
      }
      this.cells.set(key, idx);
      const cx = (idx % PER_ROW) * CELL;
      const cy = Math.floor(idx / PER_ROW) * CELL;
      this.ctx.fillStyle = '#' + hex;
      this.ctx.fillRect(cx, cy, CELL, CELL);
      this.texture.needsUpdate = true;
      (this.surface.image.data as Uint8Array)[idx * 4] = SURFACES.indexOf(kind);
      this.surface.needsUpdate = true;
    }
    const u = ((idx % PER_ROW) * CELL + CELL / 2) / SIZE;
    const v = (Math.floor(idx / PER_ROW) * CELL + CELL / 2) / SIZE;
    return [u, v];
  }
}

export const palette = new PaletteAtlas();
