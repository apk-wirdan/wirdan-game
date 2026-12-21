import * as THREE from 'three';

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
  }

  /** UV (pusat sel) untuk sebuah warna CSS. Warna baru otomatis didaftarkan. */
  uv(color: string): [number, number] {
    const key = new THREE.Color(color).getHexString();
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
      this.ctx.fillStyle = '#' + key;
      this.ctx.fillRect(cx, cy, CELL, CELL);
      this.texture.needsUpdate = true;
    }
    const u = ((idx % PER_ROW) * CELL + CELL / 2) / SIZE;
    const v = (Math.floor(idx / PER_ROW) * CELL + CELL / 2) / SIZE;
    return [u, v];
  }
}

export const palette = new PaletteAtlas();
