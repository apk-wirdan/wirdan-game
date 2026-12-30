import * as THREE from 'three';
import { patchCurved } from '../engine/materials';

/**
 * Atlas papan nama: semua tulisan toko (BAKERY, LIBRARY, ...) digambar
 * ke satu kanvas 2048x4096 (128 papan berbeda; papan bertulisan sama berbagi satu gambar) → satu tekstur, satu material, satu draw call.
 */
const W = 2048;
const H = 4096;
const SLOT_W = 512;
const SLOT_H = 128;
const COLS = W / SLOT_W;

export class SignAtlas {
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private n = 0;
  private slots = new Map<string, number>();
  private pos: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];

  constructor(private readonly h = H) {
    this.canvas.width = W;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d')!;
  }

  /**
   * Tambah papan nama. `m` = matriks dunia; papan menghadap +Z lokal,
   * lebar `w`, tinggi w/4.
   */
  add(text: string, m: THREE.Matrix4, w: number, bg = '#2f4858', fg = '#fffaf0'): void {
    const key = [text, bg, fg].join('|');
    const old = this.slots.get(key);
    const i = old ?? this.n++;
    this.slots.set(key, i);
    const sx = (i % COLS) * SLOT_W;
    const sy = Math.floor(i / COLS) * SLOT_H;
    if (sy + SLOT_H > this.h) console.error(`[signs] atlas penuh: "${text}"`);
    if (old === undefined) this.draw(text, sx, sy, bg, fg);

    const h = w / 4;
    const base = this.pos.length / 3;
    const corners: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    const u0 = sx / W, u1 = (sx + SLOT_W) / W;
    const v0 = sy / this.h, v1 = (sy + SLOT_H) / this.h;
    const uvs = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    const p = new THREE.Vector3();
    corners.forEach(([x, y], k) => {
      p.set(x, y, 0).applyMatrix4(m);
      this.pos.push(p.x, p.y, p.z);
      this.uv.push(uvs[k][0], uvs[k][1]);
    });
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  private draw(text: string, sx: number, sy: number, bg: string, fg: string): void {
    const c = this.ctx;
    c.fillStyle = bg;
    c.fillRect(sx, sy, SLOT_W, SLOT_H);
    c.strokeStyle = fg;
    c.lineWidth = 6;
    c.strokeRect(sx + 10, sy + 10, SLOT_W - 20, SLOT_H - 20);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = 78;
    do {
      c.font = `700 ${size}px Kalam, "Patrick Hand", sans-serif`;
      size -= 4;
    } while (c.measureText(text).width > SLOT_W - 50 && size > 20);
    c.fillText(text, sx + SLOT_W / 2, sy + SLOT_H / 2 + 6);
  }

  /** `lit` = papan ikut gelap/terang oleh lampu (dipakai di trowongan) */
  build(lit = false): THREE.Mesh {
    console.info(`[signs] ${this.n} papan`);
    const tex = new THREE.CanvasTexture(this.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = 4;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    if (lit) g.computeVertexNormals();
    const mat = patchCurved(lit ? new THREE.MeshLambertMaterial({ map: tex }) : new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.name = 'signs';
    return mesh;
  }
}
