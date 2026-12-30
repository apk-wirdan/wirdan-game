import * as THREE from 'three';
import { createToonMaterial } from './materials';
import { HEAD_R } from './head';

/**
 * Wajah gaya anime dengan ekspresi.
 *
 * - Setiap gaya wajah (kulit, mata, alis, umur) punya 4 bingkai: mata terbuka /
 *   setengah / terpejam / tersenyum, dan mulut diam / buka kecil / buka lebar / senyum.
 * - Mata dan mulut berada di dua tambalan terpisah, jadi keduanya bisa ditukar
 *   sendiri-sendiri hanya dengan menggeser UV.
 * - Dekat pemain: lembar tajam TILE×TILE per bingkai, dibuat saat dibutuhkan dan
 *   dipakai bergantian (POOL). Jauh: atlas kecil bersama, satu bingkai per wajah.
 * Koordinat fitur memakai ruang unit kepala: u = 0.5 + x·FACE_K, v = 0.5 + y·FACE_K.
 */
export const FACE_K = 0.42;
/** garis potong mata | mulut (ruang unit kepala) */
export const FACE_SPLIT = -0.545;
/** resolusi satu bingkai wajah jarak dekat (dulu 192) */
export const TILE = 512;
const GRID = 2; // 2 × 2 bingkai per lembar
const POOL = 10; // lembar tajam yang disimpan bersamaan
const FAR_TILE = 128, FAR_PER = 11; // 121 wajah jauh
const M = 0.03; // margin tile (bagian dari ukuran tile)

export const EYES = { open: 0, half: 1, closed: 2, happy: 3 } as const;
export const MOUTH = { rest: 0, small: 1, wide: 2, smile: 3 } as const;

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

/** gambar satu bingkai wajah berukuran `size` di (left, top) */
function drawFace(g: CanvasRenderingContext2D, left: number, top: number, size: number, f: FaceStyle, frame: number): void {
  const T = size * (1 - M * 2), ox = left + size * M, oy = top + size * M;
  const K = FACE_K * T; // piksel per unit kepala (mendatar)
  const ASP = HEAD_R.x / HEAD_R.y; // kepala oval: satu unit x lebih pendek daripada satu unit y
  const X = (x: number) => ox + (0.5 + x * FACE_K) * T;
  const Y = (y: number) => oy + (1 - (0.5 + y * FACE_K)) * T;
  const skin = new THREE.Color(f.skin);
  const mul = (c: THREE.Color, r: number, gg = r, b = r) => '#' + new THREE.Color(c.r * r, c.g * gg, c.b * b).getHexString();
  const shade = mul(skin, 0.72, 0.52, 0.48), line = mul(skin, 0.36, 0.2, 0.18), ink = '#231920';
  const happy = frame === EYES.happy;
  g.save();
  g.beginPath();
  g.rect(left, top, size, size);
  g.clip();
  g.fillStyle = f.skin;
  g.fillRect(left, top, size, size);
  g.lineCap = g.lineJoin = 'round';

  // rona pipi: lebih merah saat tersenyum
  const blush = (happy ? 0.62 : f.kid ? 0.42 : f.feminine ? 0.32 : f.calm ? 0.26 : 0.16) * (f.old ? 0.6 : 1);
  for (const s of [-1, 1]) {
    const cx = X(s * 0.5), cy = Y(-0.32);
    g.save();
    g.translate(cx, cy);
    g.scale(1, 0.5);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.24 * K);
    gr.addColorStop(0, `rgba(240,96,96,${blush})`);
    gr.addColorStop(0.55, `rgba(240,96,96,${blush * 0.45})`);
    gr.addColorStop(1, 'rgba(240,96,96,0)');
    g.fillStyle = gr;
    g.fillRect(-0.25 * K, -0.25 * K, 0.5 * K, 0.5 * K);
    g.restore();
    if (happy || f.kid) {
      g.strokeStyle = `rgba(205,70,80,${happy ? 0.6 : 0.35})`;
      g.lineWidth = 0.013 * K;
      for (let k = -1; k <= 1; k++) {
        g.beginPath();
        g.moveTo(cx + (k * 0.055 - 0.018) * K, cy + 0.03 * K);
        g.lineTo(cx + (k * 0.055 + 0.018) * K, cy - 0.03 * K);
        g.stroke();
      }
    }
  }

  // ---------- mata ----------
  const eyeW = (f.kid ? 0.42 : f.old ? 0.32 : f.feminine ? 0.39 : f.calm ? 0.405 : 0.355) * K;
  const eyeH = (f.kid ? 0.35 : f.old ? 0.16 : f.feminine ? 0.255 : f.calm ? 0.27 : 0.2) * K;
  const open = frame === EYES.open ? 1 : frame === EYES.half ? 0.42 : 0;
  const iris = new THREE.Color(f.iris);
  const lashW = (f.old ? 0.03 : f.feminine ? 0.05 : 0.042) * K;
  for (const s of [-1, 1]) {
    g.save();
    // gambar mata kanan-layar, cerminkan untuk sisi lain: +x selalu ke arah pelipis
    g.translate(X(s * 0.4), Y(-0.08));
    g.scale(s, ASP);
    const w = eyeW, h = eyeH, tilt = (f.feminine ? 0.09 : 0.05) * h;
    const inX = -w * 0.5, outX = w * 0.5, inY = h * 0.14, outY = -tilt;
    const topY = -h * 0.5 + (1 - open) * h * 0.66, lowY = h * 0.5;
    const lidTop = () => g.bezierCurveTo(inX + w * 0.16, topY - h * 0.16 * open, outX - w * 0.3, topY - h * 0.22 * open, outX, outY + (1 - open) * h * 0.3);
    if (open > 0) {
      g.save();
      g.beginPath();
      g.moveTo(inX, inY);
      lidTop();
      g.bezierCurveTo(outX - w * 0.08, lowY * 0.95, inX + w * 0.3, lowY * 1.12, inX, inY);
      g.closePath();
      g.fillStyle = '#fbf8f4';
      g.fill();
      g.clip();
      const ix = -w * 0.02, iy = h * 0.03, rx = Math.min(w * 0.33, h * (f.calm ? 0.47 : 0.5)), ry = h * (f.calm ? 0.53 : 0.5);
      const ir = g.createLinearGradient(0, iy - ry, 0, iy + ry);
      ir.addColorStop(0, mul(iris, 0.12));
      ir.addColorStop(0.45, mul(iris, 0.75));
      ir.addColorStop(1, '#' + iris.clone().lerp(new THREE.Color('#ffc98a'), 0.3).getHexString());
      g.fillStyle = ir;
      g.beginPath(); g.ellipse(ix, iy, rx, ry, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = mul(iris, 0.1);
      g.lineWidth = 0.014 * K;
      g.stroke();
      g.fillStyle = mul(iris, 0.05);
      g.beginPath(); g.ellipse(ix, iy - h * 0.01, rx * 0.42, ry * 0.46, 0, 0, Math.PI * 2); g.fill();
      // bayangan kelopak di bola mata
      g.fillStyle = 'rgba(50,34,60,0.26)';
      g.beginPath(); g.moveTo(inX, inY); lidTop(); g.lineTo(outX, outY + h * 0.2); g.quadraticCurveTo(0, topY + h * 0.24, inX, inY + h * 0.12); g.fill();
      // kilau: selalu di kiri atas layar pada kedua mata
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(ix - s * rx * 0.36, iy - ry * 0.36, rx * 0.3, ry * 0.22, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.8;
      g.beginPath(); g.arc(ix + s * rx * 0.36, iy + ry * 0.42, rx * 0.13, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      g.restore();
    }
    // bulu mata atas: bentuk meruncing, tebal di sisi luar
    g.fillStyle = g.strokeStyle = ink;
    if (open > 0) {
      g.beginPath();
      g.moveTo(inX - w * 0.03, inY);
      lidTop();
      g.lineTo(outX + w * (f.feminine ? 0.15 : 0.07), outY - h * (f.feminine ? 0.12 : 0.02) + (1 - open) * h * 0.3);
      g.bezierCurveTo(outX - w * 0.24, topY - h * 0.22 * open - lashW * 1.5, inX + w * 0.18, topY - h * 0.16 * open - lashW * 1.15, inX - w * 0.03, inY);
      g.fill();
      if (f.feminine) {
        g.lineWidth = 0.02 * K;
        g.beginPath(); g.moveTo(outX - w * 0.06, outY - h * 0.16); g.lineTo(outX + w * 0.1, outY - h * 0.34); g.stroke();
      }
      // garis bawah tipis
      g.strokeStyle = line;
      g.lineWidth = 0.012 * K;
      g.beginPath(); g.moveTo(inX + w * 0.34, lowY * 0.9); g.quadraticCurveTo(w * 0.16, lowY * 1.06, outX - w * 0.1, lowY * 0.52); g.stroke();
      // lipatan kelopak
      g.strokeStyle = shade;
      g.lineWidth = 0.014 * K;
      g.beginPath(); g.moveTo(inX + w * 0.16, topY - h * 0.17); g.quadraticCurveTo(w * 0.1, topY - h * 0.4, outX - w * 0.02, outY - h * 0.3 + (1 - open) * h * 0.3); g.stroke();
    } else {
      // terpejam: lengkung ke bawah; tersenyum: lengkung ke atas
      const y0 = happy ? h * 0.16 : h * 0.12, bow = happy ? -h * 0.62 : h * 0.34;
      g.lineWidth = lashW * 0.9;
      g.beginPath(); g.moveTo(inX, y0); g.quadraticCurveTo(0, y0 + bow, outX, y0 - (happy ? 0 : h * 0.06)); g.stroke();
      if (f.feminine) {
        g.lineWidth = 0.018 * K;
        g.beginPath(); g.moveTo(outX - w * 0.05, y0); g.lineTo(outX + w * 0.1, y0 + (happy ? -h * 0.06 : h * 0.12)); g.stroke();
      }
      g.strokeStyle = shade;
      g.lineWidth = 0.013 * K;
      g.beginPath(); g.moveTo(inX + w * 0.12, -h * 0.2); g.quadraticCurveTo(0, -h * 0.36, outX - w * 0.1, -h * 0.22); g.stroke();
    }
    if (f.old) {
      g.strokeStyle = shade;
      g.lineWidth = 0.012 * K;
      for (const k of [0, 1]) { g.beginPath(); g.moveTo(outX + w * 0.1, h * (0.02 + k * 0.22)); g.lineTo(outX + w * 0.32, h * (-0.08 + k * 0.4)); g.stroke(); }
      g.beginPath(); g.moveTo(inX + w * 0.1, h * 0.72); g.quadraticCurveTo(0, h * 0.95, outX - w * 0.14, h * 0.72); g.stroke();
    }
    // alis meruncing
    const by = -h * 0.5 - (f.kid ? 0.13 : f.feminine ? 0.14 : 0.105) * K - (happy ? 0.03 * K : 0) + (1 - open) * (happy ? 0 : 0.012 * K);
    const bt = (f.feminine ? 0.024 : f.old ? 0.04 : f.calm ? 0.043 : 0.036) * K;
    g.fillStyle = f.brow;
    g.beginPath();
    g.moveTo(inX + w * 0.04, by + bt);
    g.quadraticCurveTo(w * 0.1, by - bt * 1.4, outX + w * 0.16, by + bt * 1.5);
    g.quadraticCurveTo(w * 0.12, by + bt * 0.7, inX + w * 0.07, by + bt * 2.1);
    g.closePath();
    g.fill();
    g.restore();
  }

  // ---------- hidung ---------- (bentuknya menonjol; di sini bayangan sisi & bawahnya)
  g.fillStyle = shade;
  g.globalAlpha = f.calm ? 0.16 : 0.42;
  g.beginPath();
  g.moveTo(X(0.03), Y(-0.216));
  g.quadraticCurveTo(X(0.09), Y(-0.342), X(0.165), Y(-0.410));
  g.quadraticCurveTo(X(0.15), Y(-0.464), X(0.09), Y(-0.459));
  g.quadraticCurveTo(X(0), Y(-0.500), X(-0.09), Y(-0.455));
  g.quadraticCurveTo(X(0.01), Y(-0.450), X(0.045), Y(-0.405));
  g.quadraticCurveTo(X(0.06), Y(-0.324), X(0.03), Y(-0.216));
  g.fill();
  g.globalAlpha = f.calm ? 0.45 : 1;
  g.strokeStyle = line;
  g.lineWidth = 0.02 * K;
  g.beginPath(); g.moveTo(X(-0.075), Y(-0.459)); g.quadraticCurveTo(X(-0.02), Y(-0.482), X(0.05), Y(-0.464)); g.stroke();
  g.beginPath(); g.moveTo(X(0.115), Y(-0.455)); g.quadraticCurveTo(X(0.165), Y(-0.446), X(0.155), Y(-0.396)); g.stroke();

  g.globalAlpha = 1;
  // ---------- mulut ----------
  const lip = f.feminine ? '#b4474c' : mul(skin, 0.5, 0.24, 0.22);
  const my = -0.64, mw = (f.kid ? 0.16 : 0.2) * (frame === MOUTH.smile ? 1.35 : 1);
  g.strokeStyle = mul(skin, 0.3, 0.13, 0.13);
  g.lineWidth = 0.019 * K;
  if (frame === MOUTH.rest) {
    const sag = f.calm ? 0.026 : 0.03;
    g.beginPath(); g.moveTo(X(-mw), Y(my + (f.calm ? 0.016 : 0.008))); g.bezierCurveTo(X(-mw * 0.4), Y(my - sag), X(mw * 0.4), Y(my - sag), X(mw), Y(my + (f.calm ? 0.016 : 0.008))); g.stroke();
    if (f.calm) {
      // bibir lembut: atas tipis, bawah lebih penuh dengan sedikit kilau
      g.fillStyle = '#c9605a'; g.globalAlpha = 0.42;
      g.beginPath(); g.moveTo(X(-mw * 0.9), Y(my)); g.quadraticCurveTo(X(-mw * 0.35), Y(my + 0.05), X(0), Y(my + 0.026)); g.quadraticCurveTo(X(mw * 0.35), Y(my + 0.05), X(mw * 0.9), Y(my)); g.quadraticCurveTo(X(mw * 0.4), Y(my - 0.085), X(0), Y(my - 0.082)); g.quadraticCurveTo(X(-mw * 0.4), Y(my - 0.085), X(-mw * 0.9), Y(my)); g.fill();
      g.fillStyle = '#ffffff'; g.globalAlpha = 0.16;
      g.beginPath(); g.ellipse(X(0.01), Y(my - 0.045), mw * 0.4 * K, 0.012 * K, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    }
    if (f.feminine) {
      g.fillStyle = lip; g.globalAlpha = 0.45;
      g.beginPath(); g.ellipse(X(0), Y(my - 0.035), mw * 0.62 * K, 0.026 * K, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    }
  } else {
    const oh = frame === MOUTH.small ? 0.055 : frame === MOUTH.wide ? 0.125 : 0.095, ow = frame === MOUTH.small ? mw * 0.72 : mw;
    const path = () => {
      g.beginPath();
      g.moveTo(X(-ow), Y(my + 0.02));
      if (frame === MOUTH.smile) g.quadraticCurveTo(X(0), Y(my - 0.008), X(ow), Y(my + 0.02));
      else g.quadraticCurveTo(X(0), Y(my + 0.05), X(ow), Y(my + 0.02));
      g.bezierCurveTo(X(ow * 0.85), Y(my - oh), X(-ow * 0.85), Y(my - oh), X(-ow), Y(my + 0.02));
      g.closePath();
    };
    g.save();
    path();
    g.fillStyle = '#6e1f28';
    g.fill();
    g.clip();
    g.fillStyle = '#e0777b'; // lidah
    g.beginPath(); g.ellipse(X(0), Y(my - oh * 0.95), ow * 0.62 * K, oh * 0.5 * K, 0, 0, Math.PI * 2); g.fill();
    if (frame !== MOUTH.small) { g.fillStyle = '#fffaf2'; g.fillRect(X(-ow), Y(my + 0.05), ow * 2 * K, (frame === MOUTH.smile ? 0.06 : 0.05) * K); } // gigi atas
    g.restore();
    path();
    g.stroke();
  }
  // bayangan bawah bibir
  g.strokeStyle = shade;
  g.lineWidth = 0.013 * K;
  g.globalAlpha = 0.7;
  const ly = my - (frame === MOUTH.wide ? 0.135 : frame === MOUTH.smile ? 0.11 : 0.075);
  g.beginPath(); g.moveTo(X(-0.07), Y(ly)); g.quadraticCurveTo(X(0), Y(ly - 0.012), X(0.07), Y(ly)); g.stroke();
  g.globalAlpha = 1;
  if (f.old) {
    g.lineWidth = 0.013 * K;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * 0.2), Y(-0.45)); g.quadraticCurveTo(X(s * 0.32), Y(-0.53), X(s * 0.31), Y(-0.65)); g.stroke(); }
  }
  g.restore();
}

const newTexture = (size: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const newFaceMaterial = (map: THREE.Texture) => createToonMaterial({ character: true, map });

/** [u0, v0, ukuran] daerah dalam sebuah tile (flipY: v dari bawah) */
type Rect = [number, number, number];
const rectOf = (i: number, per: number): Rect => {
  const s = 1 / per, x = i % per, y = Math.floor(i / per);
  return [(x + M) * s, 1 - (y + 1 - M) * s, s * (1 - 2 * M)];
};

/** atlas kecil untuk wajah yang jauh dari pemain */
class FarAtlas {
  readonly texture = newTexture(FAR_TILE * FAR_PER);
  readonly material = newFaceMaterial(this.texture);
  private tiles = new Map<string, number>();

  rect(key: string, f: FaceStyle): Rect {
    let i = this.tiles.get(key);
    if (i === undefined) {
      i = Math.min(this.tiles.size, FAR_PER * FAR_PER - 1);
      this.tiles.set(key, i);
      drawFace(this.texture.image.getContext('2d')!, (i % FAR_PER) * FAR_TILE, Math.floor(i / FAR_PER) * FAR_TILE, FAR_TILE, f, 0);
      this.texture.needsUpdate = true;
    }
    return rectOf(i, FAR_PER);
  }
}

interface Sheet { key: string; texture: THREE.CanvasTexture; material: THREE.MeshToonMaterial; users: number; used: number }
/** lembar ekspresi tajam; yang paling lama menganggur digambar ulang untuk wajah lain */
class SheetPool {
  private sheets: Sheet[] = [];
  private tick = 0;

  take(key: string, f: FaceStyle): Sheet | null {
    let s = this.sheets.find((x) => x.key === key);
    if (!s) {
      if (this.sheets.length < POOL) {
        const texture = newTexture(TILE * GRID);
        s = { key, texture, material: newFaceMaterial(texture), users: 0, used: 0 };
        this.sheets.push(s);
      } else {
        s = this.sheets.filter((x) => !x.users).sort((a, b) => a.used - b.used)[0];
        if (!s) return null; // semua sedang dipakai: tetap memakai atlas jauh
        s.key = key;
      }
      const g = s.texture.image.getContext('2d')!;
      for (let i = 0; i < GRID * GRID; i++) drawFace(g, (i % GRID) * TILE, Math.floor(i / GRID) * TILE, TILE, f, i);
      s.texture.needsUpdate = true;
    }
    s.users++;
    return s;
  }
  release(s: Sheet): void { s.users--; s.used = ++this.tick; }
}

const far = new FarAtlas();
const pool = new SheetPool();
export const farFaceMaterial = far.material;

/** UV dasar (0–1 di dalam tile) + bagian: vertex tambalan wajah di dalam geometri karakter */
export interface FaceRange { start: number; count: number; base: Float32Array; lower: Uint8Array }

/** Ekspresi satu karakter: berkedip sendiri, mulut bergerak saat bicara, bisa tersenyum. */
export class FaceRig {
  private sheet: Sheet | null = null;
  private key: string;
  private eyes = 0;
  private mouth = 0;
  private blinkAt = 1 + Math.random() * 4;
  private blinkT = -1;
  private talkT = 0;
  private happyT = 0;
  /** paksa bingkai tertentu (halaman pratinjau) */
  hold: { eyes?: number; mouth?: number } = {};

  constructor(private mesh: THREE.SkinnedMesh, private range: FaceRange, private style: FaceStyle) {
    this.key = JSON.stringify(style);
    this.write();
  }

  /** geometri diganti (model .glb selesai dimuat) */
  rebind(range: FaceRange, style = this.style): void { this.range = range; this.style = style; this.near(false); this.key = JSON.stringify(style); this.write(); }

  /** pakai lembar tajam saat dekat, atlas kecil saat jauh */
  near(on: boolean): void {
    if (on === !!this.sheet) return;
    if (on) this.sheet = pool.take(this.key, this.style);
    else { pool.release(this.sheet!); this.sheet = null; }
    (this.mesh.material as THREE.Material[])[1] = this.sheet?.material ?? far.material;
    this.write();
  }

  smile(seconds: number): void { this.happyT = seconds; }

  update(dt: number, talking = false): void {
    if (!this.sheet) return;
    this.happyT -= dt;
    // kedipan: setengah → pejam → setengah, tiap 2–6 detik, kadang dua kali
    if (this.blinkT < 0) { if ((this.blinkAt -= dt) <= 0) this.blinkT = 0; } else {
      this.blinkT += dt;
      if (this.blinkT > 0.19) { this.blinkT = -1; this.blinkAt = Math.random() < 0.18 ? 0.12 : 2 + Math.random() * 4; }
    }
    const b = this.blinkT;
    const eyes = this.happyT > 0 ? EYES.happy : b < 0 ? EYES.open : b < 0.05 || b > 0.13 ? EYES.half : EYES.closed;
    let mouth = this.mouth;
    if (talking) {
      if ((this.talkT -= dt) <= 0) {
        this.talkT = 0.07 + Math.random() * 0.09;
        const next = [MOUTH.small, MOUTH.wide, MOUTH.rest, MOUTH.small].filter((x) => x !== mouth);
        mouth = next[Math.floor(Math.random() * next.length)];
      }
    } else mouth = this.happyT > 0 ? MOUTH.smile : MOUTH.rest;
    this.set(this.hold.eyes ?? eyes, this.hold.mouth ?? mouth);
  }

  private set(eyes: number, mouth: number): void {
    if (eyes === this.eyes && mouth === this.mouth) return;
    this.eyes = eyes;
    this.mouth = mouth;
    this.write();
  }

  /** satu-satunya pekerjaan ekspresi per kedipan: geser UV ±600 titik wajah */
  private write(): void {
    const uv = this.mesh.geometry.getAttribute('uv') as THREE.BufferAttribute, { start, count, base, lower } = this.range;
    const e = this.sheet ? rectOf(this.eyes, GRID) : far.rect(this.key, this.style), m = this.sheet ? rectOf(this.mouth, GRID) : e;
    for (let i = 0; i < count; i++) {
      const r = lower[i] ? m : e;
      uv.setXY(start + i, r[0] + base[i * 2] * r[2], r[1] + base[i * 2 + 1] * r[2]);
    }
    uv.needsUpdate = true;
  }

  dispose(): void { this.near(false); }
}

const IRIS = ['#6b4026', '#7a4b2a', '#4a3326', '#8a5a33', '#5e3a22', '#6f5a2e', '#8c5524', '#4d3a34', '#5a3a2a', '#6a4a3a'];

/** Turunkan gaya wajah dari tampilan karakter (deterministik). */
export function faceStyleFor(look: { scale?: number; skin: string; hair: string; hairStyle: string; skirt?: boolean; hijab?: string; beard?: string; width?: number; top: string; face?: { iris?: string; calm?: boolean } }): FaceStyle {
  let h = 0;
  for (const c of look.top + look.hair + look.skin) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hair = new THREE.Color(look.hair);
  const old = hair.r > 0.55 && hair.g > 0.55 && hair.b > 0.5;
  const feminine = !!(look.skirt || look.hijab || ['bun', 'long', 'ponytail', 'pigtails'].includes(look.hairStyle));
  const brow = '#' + hair.clone().multiplyScalar(old ? 0.85 : 0.75).getHexString();
  return { skin: look.skin, iris: look.face?.iris ?? IRIS[h % IRIS.length], brow, feminine, kid: (look.width ?? 1) <= 0.9 || (look.scale ?? 1) < 0.86, old, calm: look.face?.calm };
}
