import * as THREE from 'three';
import { createToonMaterial } from './materials';

/**
 * Atlas wajah gaya anime. Setiap kombinasi (kulit, warna mata, gaya) digambar
 * sekali ke kanvas 2D lalu dipetakan ke "tambalan" wajah di depan kepala.
 * Koordinat fitur memakai ruang unit kepala: u = 0.5 + x·FACE_K, v = 0.5 + y·FACE_K.
 */
export const FACE_K = 0.42;
const TILE = 192;
const PER = 8;
const SIZE = TILE * PER;
const MARGIN = 6;

export interface FaceStyle {
  skin: string;
  iris: string;
  brow: string;
  feminine: boolean;
  kid: boolean;
  old: boolean;
  /** mata tenang ala desain karakter (iris gelap, kelopak lebih datar) */
  calm?: boolean;
}

class FaceAtlas {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private tiles = new Map<string, number>();

  constructor() {
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  /** Kembalikan [u0, v0, ukuran] tile (UV) untuk gaya wajah ini. */
  tile(f: FaceStyle): [number, number, number] {
    const key = JSON.stringify(f);
    let i = this.tiles.get(key);
    if (i === undefined) {
      i = Math.min(this.tiles.size, PER * PER - 1);
      this.tiles.set(key, i);
      this.draw(i, f);
      this.texture.needsUpdate = true;
    }
    const tx = i % PER, ty = Math.floor(i / PER);
    const inner = (TILE - MARGIN * 2) / SIZE;
    // flipY = true: v dihitung dari bawah kanvas
    return [(tx * TILE + MARGIN) / SIZE, 1 - (ty * TILE + TILE - MARGIN) / SIZE, inner];
  }

  private draw(i: number, f: FaceStyle): void {
    const g = this.ctx;
    const ox = (i % PER) * TILE + MARGIN, oy = Math.floor(i / PER) * TILE + MARGIN;
    const T = TILE - MARGIN * 2;
    const K = FACE_K * T; // piksel per unit kepala
    const X = (x: number) => ox + (0.5 + x * FACE_K) * T;
    const Y = (y: number) => oy + (1 - (0.5 + y * FACE_K)) * T;
    g.save();
    g.beginPath();
    g.rect(ox - MARGIN, oy - MARGIN, TILE, TILE);
    g.clip();
    g.fillStyle = f.skin;
    g.fillRect(ox - MARGIN, oy - MARGIN, TILE, TILE);
    const skin = new THREE.Color(f.skin);
    const shade = (c: THREE.Color, k: number) => '#' + c.clone().multiplyScalar(k).getHexString();
    const ink = '#2a1f26';

    // rona pipi
    for (const s of [-1, 1]) {
      const cx = X(s * 0.52), cy = Y(-0.3);
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, 0.16 * K);
      gr.addColorStop(0, f.old || f.calm ? 'rgba(235,130,120,0.18)' : 'rgba(255,120,130,0.42)');
      gr.addColorStop(1, 'rgba(255,120,130,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(cx, cy, 0.18 * K, 0.1 * K, 0, 0, Math.PI * 2);
      g.fill();
      if (!f.old && !f.calm) {
        g.strokeStyle = 'rgba(220,90,100,0.45)';
        g.lineWidth = 0.012 * K;
        for (let k = -1; k <= 1; k++) {
          g.beginPath();
          g.moveTo(cx + (k * 0.05 - 0.015) * K, cy + 0.025 * K);
          g.lineTo(cx + (k * 0.05 + 0.015) * K, cy - 0.025 * K);
          g.stroke();
        }
      }
    }

    // mata
    const eyeW = f.kid ? 0.34 : f.old ? 0.27 : f.calm ? 0.31 : 0.3;
    const eyeH = f.kid ? 0.4 : f.old ? 0.2 : f.calm ? 0.25 : f.feminine ? 0.36 : 0.32;
    const iris = new THREE.Color(f.iris);
    for (const s of [-1, 1]) {
      const ex = X(s * 0.4), ey = Y(-0.05);
      const w = eyeW * K, h = eyeH * K;
      // bentuk mata: atas lebih datar, bawah membulat
      const eyePath = () => {
        g.beginPath();
        g.moveTo(ex - w / 2, ey - h * 0.05);
        g.bezierCurveTo(ex - w * 0.35, ey - h * 0.62, ex + w * 0.35, ey - h * 0.62, ex + w / 2, ey - h * 0.12 * s);
        g.bezierCurveTo(ex + w * 0.45, ey + h * 0.62, ex - w * 0.45, ey + h * 0.62, ex - w / 2, ey - h * 0.05);
        g.closePath();
      };
      g.save();
      eyePath();
      g.fillStyle = '#fbfaf7';
      g.fill();
      g.clip();
      // iris bergradasi
      const ir = g.createLinearGradient(0, ey - h * 0.5, 0, ey + h * 0.5);
      ir.addColorStop(0, shade(iris, 0.22));
      ir.addColorStop(0.5, shade(iris, 0.8));
      ir.addColorStop(1, '#' + iris.clone().lerp(new THREE.Color('#ffffff'), 0.3).getHexString());
      g.fillStyle = ir;
      g.beginPath();
      g.ellipse(ex - s * 0.01 * K, ey + h * 0.04, w * 0.37, h * 0.52, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = shade(iris, 0.18);
      g.beginPath();
      g.ellipse(ex - s * 0.01 * K, ey + h * 0.02, w * 0.18, h * 0.3, 0, 0, Math.PI * 2);
      g.fill();
      // bayangan kelopak atas
      g.fillStyle = 'rgba(40,30,40,0.18)';
      g.fillRect(ex - w, ey - h * 0.7, w * 2, h * 0.32);
      // kilau
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(ex - s * 0.06 * K + 0.02 * K, ey - h * 0.16, w * 0.13, h * 0.13, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(ex + s * 0.03 * K, ey + h * 0.22, w * 0.06, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // bulu mata atas (tebal), garis bawah tipis
      g.strokeStyle = ink;
      g.lineCap = 'round';
      g.lineWidth = (f.old ? 0.04 : 0.06) * K;
      g.beginPath();
      g.moveTo(ex - w * 0.56, ey + h * 0.02);
      g.bezierCurveTo(ex - w * 0.35, ey - h * 0.64, ex + w * 0.35, ey - h * 0.64, ex + w * 0.56, ey - h * 0.12 * s);
      g.stroke();
      if (f.feminine) {
        // ujung bulu mata lentik di sisi luar
        const ox2 = ex + s * w * 0.52;
        g.lineWidth = 0.03 * K;
        g.beginPath();
        g.moveTo(ox2, ey - h * 0.22);
        g.lineTo(ox2 + s * 0.06 * K, ey - h * 0.42);
        g.stroke();
      }
      g.lineWidth = 0.014 * K;
      g.beginPath();
      g.moveTo(ex - w * 0.3, ey + h * 0.5);
      g.quadraticCurveTo(ex, ey + h * 0.6, ex + w * 0.35 * s * s, ey + h * 0.48);
      g.stroke();
      if (f.old) {
        g.lineWidth = 0.012 * K;
        g.beginPath();
        g.moveTo(ex - w * 0.4, ey - h * 0.85);
        g.quadraticCurveTo(ex, ey - h * 1.05, ex + w * 0.4, ey - h * 0.85);
        g.stroke();
      }
      // alis
      g.strokeStyle = f.brow;
      g.lineWidth = (f.feminine ? 0.022 : f.calm ? 0.045 : 0.034) * K;
      g.beginPath();
      g.moveTo(ex - s * w * 0.42, Y(f.calm ? 0.24 : 0.27) + (f.old ? 0.02 * K : 0));
      g.quadraticCurveTo(ex, Y(f.calm ? 0.29 : 0.34), ex + s * w * 0.55, Y(f.calm ? 0.25 : 0.27) + 0.02 * K);
      g.stroke();
    }

    // hidung kecil
    g.strokeStyle = shade(skin, 0.72);
    g.lineWidth = 0.018 * K;
    g.beginPath();
    g.moveTo(X(0.02), Y(-0.26));
    g.lineTo(X(-0.015), Y(-0.31));
    g.stroke();

    // mulut
    g.strokeStyle = '#7a3b3b';
    g.lineWidth = 0.022 * K;
    g.beginPath();
    if (f.kid) {
      g.moveTo(X(-0.1), Y(-0.48));
      g.quadraticCurveTo(X(0), Y(-0.6), X(0.1), Y(-0.48));
      g.closePath();
      g.fillStyle = '#c4534f';
      g.fill();
      g.stroke();
    } else {
      g.moveTo(X(-0.08), Y(-0.5));
      g.quadraticCurveTo(X(0), Y(-0.55), X(0.08), Y(-0.5));
      g.stroke();
    }
    g.restore();
  }
}

export const faces = new FaceAtlas();

/** Material wajah bersama (atlas), dengan cel-shading & dunia melengkung seperti badan. */
export const faceMaterial = (() => {
  const m = createToonMaterial({ soft: true, rim: true });
  m.map = faces.texture;
  m.userData.comicHidden = true; // tidak menghasilkan garis tinta di pass komik
  return m;
})();

const IRIS = ['#6b4026', '#7a4b2a', '#4a3326', '#8a5a33', '#3b6ea8', '#2f8a63', '#b5651d', '#2b8a9a', '#5a3a2a', '#8a4fa6'];

/** Turunkan gaya wajah dari tampilan karakter (deterministik). */
export function faceStyleFor(look: { skin: string; hair: string; hairStyle: string; skirt?: boolean; hijab?: string; beard?: string; width?: number; top: string; face?: { iris?: string; calm?: boolean } }): FaceStyle {
  let h = 0;
  for (const c of look.top + look.hair + look.skin) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hair = new THREE.Color(look.hair);
  const old = hair.r > 0.75 && hair.g > 0.75 && hair.b > 0.7 && !look.hijab;
  const feminine = !!(look.skirt || look.hijab || ['bun', 'long', 'ponytail', 'pigtails'].includes(look.hairStyle));
  const brow = '#' + hair.clone().multiplyScalar(old ? 0.85 : 0.75).getHexString();
  return { skin: look.skin, iris: look.face?.iris ?? IRIS[h % IRIS.length], brow, feminine, kid: (look.width ?? 1) < 0.9, old, calm: look.face?.calm };
}
