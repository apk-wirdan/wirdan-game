import * as THREE from 'three';
import { GEO, trs } from '../engine/builder';
import { patchCurved } from '../engine/materials';
import { CROSSINGS, crossingPosts, type CrossingPost } from './crossings';
import type { Walk } from './signalPlan';
import type { WestCtx } from './westside';

/** ukuran & letak kotak lampu orang di tiangnya; `along` = geseran ke arah zebra bila menumpang di tiang lampu lalu lintas */
const W = 0.66, H = 1.32, DEPTH = 0.24;
const boxOf = (s: CrossingPost): [number, number, number] => [s.x + s.ax * (s.high ? 0.5 : 0), s.high ? 2.3 : 2.35, s.z + s.az * (s.high ? 0.5 : 0)];
/** letak lampu kendaraan di tiang zebra tengah jalan */
export const CAR_LAMP_Y = 3.85;

/** bagian diam: zebra cross, garis henti, tiang, dan kotak lampunya (nyalanya di WalkLamps & SignalLamps) */
export function buildCrossings({ b }: Pick<WestCtx, 'b'>): void {
  const POLE = '#2b2a33', BOX = '#1f1a1c', LINE = '#f4f1e6';
  for (const c of CROSSINGS) {
    // belang membujur searah jalan, dari tepi ke tepi
    for (let k = -3; k <= 3; k++) {
      const o = k * 1.12, w = c.alongX ? [c.w, 0.32] : [0.32, c.w], x = c.x + (c.alongX ? 0 : o), z = c.z + (c.alongX ? o : 0);
      b.slab(x - w[0], x + w[0], z - w[1], z + w[1], 0.03, 0.062, LINE, { outline: false });
    }
    for (const s of crossingPosts(c)) {
      const [x, y, z] = boxOf(s), mid = c.j === undefined;
      if (!s.high) b.cyl(s.x, 0, s.z, 0.09, mid ? CAR_LAMP_Y + 0.75 : 3.1, POLE, { seg: 6, collide: true });
      b.add(GEO.box, BOX, trs(x, y, z, s.face, W + 0.1, H + 0.1, DEPTH));
      if (!mid) continue;
      b.add(GEO.box, BOX, trs(s.x, CAR_LAMP_Y, s.z, s.ry, 0.5, 1.4, 0.34));
      // garis henti di lajur kiri arah datang
      const hx = -Math.sin(s.ry), hz = -Math.cos(s.ry), d = c.w + 0.9;
      b.add(GEO.box, LINE, trs(c.x - hx * d + hz * 1.95, 0.05, c.z - hz * d - hx * 1.95, s.ry, 3.7, 0.02, 0.4), { outline: false });
    }
  }
}

/** gambar panel: orang berdiri merah (STOP) di atas, orang berjalan hijau (WALK) di bawah; tiga keadaan berjajar */
function panelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 512;
  const g = c.getContext('2d')!;
  const man = (x: number, y: number, col: string, on: boolean, walk: boolean, word: string) => {
    g.save();
    g.translate(x, y);
    g.fillStyle = on ? (walk ? '#0c3a20' : '#48100d') : '#17141c';
    g.beginPath(); g.roundRect(10, 8, 236, 240, 22); g.fill();
    g.strokeStyle = g.fillStyle = col;
    g.lineCap = g.lineJoin = 'round';
    if (on) { g.shadowColor = col; g.shadowBlur = 16; }
    g.beginPath(); g.arc(walk ? 134 : 128, 40, 19, 0, 7); g.fill();
    const line = (w: number, ...p: number[]) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
    if (walk) {
      line(32, 130, 82, 124, 118);
      line(15, 132, 76, 160, 98, 178, 92); line(15, 126, 76, 98, 92, 90, 114);
      line(19, 126, 122, 150, 146, 156, 178); line(19, 122, 122, 110, 152, 82, 174);
    } else {
      line(36, 128, 84, 128, 116);
      line(14, 104, 78, 98, 126); line(14, 152, 78, 158, 126);
      line(18, 118, 120, 118, 178); line(18, 138, 120, 138, 178);
    }
    g.font = '700 50px Kalam, "Patrick Hand", sans-serif';
    g.textAlign = 'center';
    g.fillText(word, 128, 236);
    g.restore();
  };
  [[true, false], [false, true], [false, false]].forEach(([red, green], i) => {
    g.fillStyle = '#0b0a10'; g.fillRect(i * 256, 0, 256, 512);
    man(i * 256, 0, red ? '#ff4b3e' : '#45211f', red, false, 'STOP');
    man(i * 256, 256, green ? '#3dff86' : '#1c3d29', green, true, 'WALK');
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** nyala semua lampu penyeberangan dalam satu mesh; hanya potongan gambarnya (uv) yang diganti */
export class WalkLamps {
  readonly mesh: THREE.Mesh;
  private uv: THREE.BufferAttribute;
  /** gambar yang sedang tampil tiap zebra: 0 = STOP, 1 = WALK, 2 = padam (kedip) */
  private shown = CROSSINGS.map(() => -1);
  private at: number[] = [];
  constructor(private walk: (i: number) => Walk) {
    const pos: number[] = [], v = new THREE.Vector3();
    for (const c of CROSSINGS) {
      this.at.push(pos.length / 3);
      for (const s of crossingPosts(c)) for (const back of [0, Math.PI]) {
        // dua muka: menghadap ke seberang jalan dan ke trotoar, jadi terbaca dari kedua sisi
        const m = trs(...boxOf(s), s.face + back);
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set((x * W) / 2, (y * H) / 2, DEPTH / 2 + 0.015).applyMatrix4(m); pos.push(v.x, v.y, v.z); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', this.uv = new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ map: panelTexture() });
    this.mesh = new THREE.Mesh(g, patchCurved(mat));
    this.mesh.frustumCulled = false;
    void document.fonts?.load('700 50px Kalam').then(() => { mat.map!.dispose(); mat.map = panelTexture(); }); // huruf game baru siap setelah dimuat
    this.update();
  }
  update(): void {
    // jam nyata, bukan waktu game: di perangkat lambat kedipnya tetap normal
    const off = Math.floor(performance.now() / 300) % 2 === 1;
    CROSSINGS.forEach((_, i) => {
      const w = this.walk(i), k = w === 'stop' ? 0 : w === 'soon' && off ? 2 : 1;
      if (k === this.shown[i]) return;
      this.shown[i] = k;
      for (let n = 0, o = this.at[i]; n < 4; n++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) this.uv.setXY(o++, (k + x) / 3, y);
      this.uv.needsUpdate = true;
    });
  }
}
