import * as THREE from 'three';
import { GEO, trs, type WorldBuilder } from '../engine/builder';
import { bodyGeo, buildSwarm, finGeo, type Swarm } from './critters';
import { SEA_Y, TANKS, type Tank } from './seaMap';

/**
 * HEWAN SEA WORLD. Tiap jenis = satu kawanan ter-instansi (sedikit draw call), semua bergerak dihitung dari jam.
 * Model menghadap +z, panjang ±1 satuan, lalu dibesarkan sesuai jenisnya.
 */
const TAU = Math.PI * 2;
const DARK = '#1d1a22';
const rnd = (i: number, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const smooth = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
type Part = (b: WorldBuilder) => void;
type Prof = [number, number][];
/** sirip tegak: titik = [ke depan, ke atas] */
const vfin = (pts: Prof, thick = 0.03) => finGeo(pts, thick).rotateY(-Math.PI / 2);
/** sirip datar: titik = [ke samping, ke depan] */
const hfin = (pts: Prof, thick = 0.03) => finGeo(pts, thick).rotateX(Math.PI / 2);
const eyes = (b: WorldBuilder, x: number, y: number, z: number, r: number) => { for (const s of [-1, 1]) { b.sphere(s * x, y, z, r, '#fdfdf8', { detail: 0, outline: false }); b.sphere(s * (x + r * 0.55), y, z + r * 0.25, r * 0.62, DARK, { detail: 0, outline: false }); } };

/** potongan badan z0…z1, sedikit lebih besar: dipakai untuk belang */
const band = (p: Prof, z0: number, z1: number, grow = 1.03): Prof => {
  const at = (z: number) => { for (let i = 1; i < p.length; i++) if (z <= p[i][0]) { const [a, ra] = p[i - 1], [c, rc] = p[i]; return ra + ((rc - ra) * (z - a)) / (c - a || 1); } return 0; };
  return [[z0, 0], [z0, at(z0) * grow], ...p.filter(([z]) => z > z0 && z < z1).map(([z, r]) => [z, r * grow] as [number, number]), [z1, at(z1) * grow], [z1, 0]];
};
interface FishLook { col: string; fin: string; tail?: string; w?: number; h?: number; belly?: string; bands?: [number, number, string][]; prof?: Prof; dorsal?: Prof; anal?: boolean; spikes?: string; teeth?: boolean; lure?: boolean; glow?: string }
const PROF: Prof = [[-0.42, 0.04], [-0.25, 0.13], [0, 0.21], [0.2, 0.18], [0.36, 0.09], [0.42, 0]];
/** ikan umum: [badan, ekor] */
const fish = (o: FishLook): Part[] => {
  const p = o.prof ?? PROF, w = o.w ?? 0.6, h = o.h ?? 1.15;
  return [
    (b) => {
      b.add(bodyGeo(p, 9), o.col, trs(0, 0, 0, 0, w, h, 1));
      if (o.belly) b.add(bodyGeo(p, 9), o.belly, trs(0, -0.045, 0.01, 0, w * 0.9, h * 0.86, 0.96), { outline: false });
      for (const [a, c, col] of o.bands ?? []) b.add(bodyGeo(band(p, a, c), 9), col, trs(0, 0, 0, 0, w, h, 1), { outline: false });
      const top = Math.max(...p.map(([, r]) => r)) * h;
      b.add(vfin(o.dorsal ?? [[0.12, 0], [-0.22, 0], [-0.24, 0.12], [-0.02, 0.17]]), o.fin, trs(0, top * 0.84, 0));
      if (o.anal !== false) b.add(vfin([[0, 0], [-0.22, 0.04], [-0.26, -0.12]]), o.fin, trs(0, -top * 0.8, 0), { outline: false });
      for (const s of [-1, 1]) b.add(hfin([[0, 0.06], [0, -0.06], [s * 0.2, -0.14]], 0.02), o.fin, trs(s * 0.21 * w * 0.8, -0.03, 0.12, 0, 1, 1, 1, 0, s * -0.5), { outline: false });
      eyes(b, 0.15 * w * 0.8, 0.05, 0.27, 0.035);
      if (o.spikes) for (let k = 0; k < 34; k++) {
        const a = k * 2.4, q = 1 - (k / 33) * 1.8, r = Math.sqrt(Math.max(0, 1 - q * q)), d = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, q);
        b.add(GEO.cone4, o.spikes, new THREE.Matrix4().compose(d.clone().multiply(new THREE.Vector3(0.31, 0.32, 0.36)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), new THREE.Vector3(0.018, 0.11, 0.018)), { outline: false });
      }
      if (o.teeth) for (let k = 0; k < 7; k++) { const a = -0.9 + k * 0.3; b.add(GEO.cone4, '#ffffff', trs(Math.sin(a) * 0.1, k % 2 ? 0.0 : -0.06, 0.32 + Math.cos(a) * 0.06, a, 0.018, 0.08, 0.018, k % 2 ? Math.PI : 0), { outline: false }); }
      if (o.lure) { b.add(GEO.cyl6, o.fin, trs(0, 0.36, 0.3, 0, 0.012, 0.42, 0.012, 0.9), { outline: false }); }
    },
    (b) => b.add(vfin([[0.03, 0.04], [0.03, -0.04], [-0.26, -0.2], [-0.19, 0], [-0.26, 0.2]]), o.tail ?? o.fin, trs(0, 0, 0)),
  ];
};

const sharkParts = (back: string, belly: string, hammer = false, spots?: string): Part[] => {
  const p: Prof = [[-0.24, 0.085], [0, 0.125], [0.18, 0.12], [0.33, 0.085], [0.44, 0.04], [0.48, 0]];
  return [(b) => {
    b.add(bodyGeo(p, 11), back, trs(0, 0, 0));
    b.add(bodyGeo(p, 11), belly, trs(0, -0.018, 0, 0, 0.93, 0.92, 0.98), { outline: false });
    b.add(vfin([[0.09, 0], [-0.09, 0], [-0.13, 0.2], [-0.09, 0.2]], 0.02), back, trs(0, 0.1, 0));
    for (const s of [-1, 1]) {
      b.add(hfin([[0, 0.06], [0, -0.055], [s * 0.24, -0.14], [s * 0.21, -0.08]], 0.016), back, trs(s * 0.095, -0.04, 0.13, 0, 1, 1, 1, 0, s * -0.3));
      if (hammer) b.sphere(s * 0.21, 0.0, 0.42, 0.022, DARK, { detail: 0, outline: false }); else b.sphere(s * 0.07, 0.025, 0.345, 0.014, DARK, { detail: 0, outline: false });
      for (let k = 0; k < 4; k++) b.box(s * 0.118, -0.03, 0.17 + k * 0.024, 0.008, 0.07, 0.007, DARK, { outline: false });
    }
    if (hammer) b.box(0, -0.018, 0.42, 0.42, 0.036, 0.09, back);
    else { b.add(GEO.ico1, '#7d1f28', trs(0, -0.065, 0.36, 0, 0.05, 0.016, 0.05), { outline: false }); for (let k = 0; k < 7; k++) { const a = -1.1 + k * 0.37; b.add(GEO.cone4, '#ffffff', trs(Math.sin(a) * 0.048, -0.06, 0.36 + Math.cos(a) * 0.05, a, 0.008, 0.026, 0.006, Math.PI), { outline: false }); } }
    if (spots) for (let k = 0; k < 5; k++) b.add(bodyGeo(band(p, -0.2 + k * 0.12, -0.15 + k * 0.12, 1.02), 11), spots, trs(0, 0.006, 0), { outline: false });
  }, (b) => {
    b.add(bodyGeo([[-0.27, 0.025], [-0.12, 0.055], [0.01, 0.087]], 10), back, trs(0, 0, 0));
    b.add(vfin([[0.05, 0], [-0.1, 0.22], [-0.15, 0.23], [-0.06, 0.0], [-0.11, -0.13], [-0.06, -0.13]], 0.02), back, trs(0, 0, -0.26));
  }];
};
const dolphinParts = (back = '#5b7c99', belly = '#e8f1f5'): Part[] => {
  const p: Prof = [[-0.34, 0.035], [-0.18, 0.09], [0, 0.13], [0.16, 0.128], [0.28, 0.08], [0.33, 0.038], [0.43, 0.02], [0.44, 0]];
  return [(b) => {
    b.add(bodyGeo(p), back, trs(0, 0, 0));
    b.add(bodyGeo(p), belly, trs(0, -0.026, 0.008, 0, 0.86, 0.9, 0.97), { outline: false });
    b.add(vfin([[0.08, 0], [-0.08, 0], [-0.12, 0.14], [-0.04, 0.095]], 0.024), back, trs(0, 0.11, 0));
    for (const s of [-1, 1]) { b.add(hfin([[0, 0.05], [0, -0.05], [s * 0.18, -0.12]], 0.018), back, trs(s * 0.09, -0.055, 0.13, 0, 1, 1, 1, 0, s * -0.4)); b.sphere(s * 0.083, 0.02, 0.265, 0.015, DARK, { detail: 0, outline: false }); }
  }, (b) => { b.add(bodyGeo([[-0.15, 0.012], [0, 0.036]], 8), back, trs(0, 0, 0)); b.add(hfin([[0, 0.04], [-0.18, -0.085], [0, -0.035], [0.18, -0.085]], 0.02), back, trs(0, 0, -0.14)); }];
};
const whaleParts = (): Part[] => {
  const back = '#4a6fa0', belly = '#c9dcea', p: Prof = [[-0.3, 0.05], [-0.12, 0.1], [0.08, 0.128], [0.28, 0.122], [0.42, 0.08], [0.48, 0.03], [0.49, 0]];
  return [(b) => {
    b.add(bodyGeo(p, 14), back, trs(0, 0, 0));
    b.add(bodyGeo(p, 14), belly, trs(0, -0.03, 0.004, 0, 0.96, 0.84, 0.99), { outline: false });
    for (let k = -3; k <= 3; k++) b.add(GEO.box, '#8fb0c9', trs(k * 0.024, -0.128 + Math.abs(k) * 0.0055, 0.24, 0, 0.004, 0.006, 0.3, 0.05), { outline: false });
    b.add(vfin([[0.03, 0], [-0.03, 0], [-0.05, 0.03]], 0.012), back, trs(0, 0.09, -0.1));
    for (const s of [-1, 1]) { b.add(hfin([[0, 0.035], [0, -0.035], [s * 0.15, -0.11], [s * 0.14, -0.06]], 0.014), back, trs(s * 0.105, -0.05, 0.2, 0, 1, 1, 1, 0, s * -0.35)); b.sphere(s * 0.112, -0.01, 0.34, 0.009, DARK, { detail: 0, outline: false }); }
  }, (b) => { b.add(bodyGeo([[-0.18, 0.012], [0, 0.05]], 10), back, trs(0, 0, 0)); b.add(hfin([[0, 0.03], [-0.15, -0.06], [-0.05, -0.05], [0, -0.03], [0.05, -0.05], [0.15, -0.06]], 0.014), back, trs(0, 0, -0.17)); }];
};
/** [badan + ekor, sayap kanan, sayap kiri] */
const rayParts = (back: string, belly: string, horns: boolean, dots?: string): Part[] => {
  const wing = (s: number): Part => (b) => { b.add(hfin([[0, 0.24], [0, -0.22], [s * 0.2, -0.16], [s * 0.5, -0.08], [s * 0.26, 0.12]], 0.03), back, trs(0, 0, 0)); b.add(hfin([[0, 0.2], [0, -0.18], [s * 0.2, -0.13], [s * 0.42, -0.06], [s * 0.24, 0.09]], 0.02), belly, trs(0, -0.02, 0), { outline: false }); };
  return [(b) => {
    b.add(GEO.ico1, back, trs(0, 0, 0, 0, 0.12, 0.055, 0.27)); b.add(GEO.ico1, belly, trs(0, -0.02, 0, 0, 0.11, 0.045, 0.25), { outline: false });
    b.add(GEO.cyl6, back, trs(0, 0, -0.45, 0, 0.012, 0.5, 0.012, Math.PI / 2));
    eyes(b, 0.075, 0.03, 0.19, 0.018);
    if (horns) for (const s of [-1, 1]) b.add(GEO.cyl6, back, trs(s * 0.07, -0.01, 0.3, 0, 0.018, 0.12, 0.018, Math.PI / 2));
    if (dots) for (let k = 0; k < 8; k++) b.sphere((rnd(k) - 0.5) * 0.15, 0.045, (rnd(k, 2) - 0.5) * 0.36, 0.018, dots, { detail: 0, outline: false });
  }, wing(1), wing(-1)];
};
/** [badan, sirip kanan, sirip kiri] */
const turtleParts = (shell = '#6b8f3c', skin = '#9cc27a'): Part[] => {
  const fl = (s: number): Part => (b) => b.add(hfin([[0, 0.07], [0, -0.05], [s * 0.38, -0.2], [s * 0.34, -0.06]], 0.03), skin, trs(0, 0, 0));
  return [(b) => {
    b.add(GEO.ico1, shell, trs(0, 0.03, 0, 0, 0.25, 0.13, 0.32));
    b.add(GEO.ico1, '#efe6b8', trs(0, -0.025, 0, 0, 0.23, 0.09, 0.3), { outline: false });
    for (const [x, z] of [[0, 0], [0, 0.17], [0, -0.17], [0.12, 0.08], [-0.12, 0.08], [0.12, -0.09], [-0.12, -0.09]]) b.add(GEO.cyl6, '#8fb556', trs(x, 0.155 - Math.hypot(x / 0.25, z / 0.32) ** 2 * 0.075, z, 0, 0.05, 0.02, 0.055, z * 1.2, -x * 1.6), { outline: false });
    b.add(GEO.ico1, skin, trs(0, 0.03, 0.4, 0, 0.08, 0.075, 0.12)); eyes(b, 0.055, 0.055, 0.45, 0.016);
    for (const s of [-1, 1]) b.add(hfin([[0, 0.05], [0, -0.05], [s * 0.16, -0.13]], 0.025), skin, trs(s * 0.14, -0.01, -0.25), { outline: false });
  }, fl(1), fl(-1)];
};
/** [payung, tentakel] */
const jellyParts = (bell: string, rim: string, arms: string, long = 1): Part[] => [(b) => {
  b.add(new THREE.SphereGeometry(0.5, 14, 6, 0, TAU, 0, Math.PI * 0.55), bell, trs(0, 0, 0, 0, 1, 0.8, 1));
  b.add(new THREE.TorusGeometry(0.48, 0.045, 5, 14).rotateX(Math.PI / 2), rim, trs(0, -0.05, 0), { outline: false });
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; b.sphere(Math.cos(a) * 0.2, 0.33, Math.sin(a) * 0.2, 0.09, rim, { detail: 0, outline: false }); }
}, (b) => {
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, L = (0.7 + rnd(k) * 0.6) * long; b.add(GEO.cone4, arms, trs(Math.cos(a) * 0.4, -L / 2 - 0.05, Math.sin(a) * 0.4, a, 0.025, L, 0.025, Math.PI), { outline: false }); }
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4, L = 0.75 * long; b.add(GEO.cone6, bell, trs(Math.cos(a) * 0.13, -L / 2, Math.sin(a) * 0.13, a, 0.09, L, 0.06, Math.PI)); }
}];
/** satu lengan gurita/cumi: dipasang berulang mengelilingi badan */
const armPart = (col: string, L: number): Part => (b) => { for (let k = 0; k < 4; k++) b.add(GEO.cyl6, col, trs(0, -0.03 - Math.sin(k * 0.8) * 0.05, 0.08 + (k + 0.5) * L / 4, 0, 0.045 - k * 0.009, L / 4 + 0.03, 0.045 - k * 0.009, Math.PI / 2 + Math.cos(k * 0.8) * 0.3), { outline: k < 3 }); };

type Move = 'swim' | 'float' | 'crawl' | 'hover' | 'peek';
interface Kind { parts: Part[]; size: number; move: Move; /** kecepatan ayunan ekor/sayap */ beat?: number; /** bentuk gerak bagian lain */ rig?: 'fish' | 'whale' | 'wing' | 'jelly' | 'arms' | 'still'; pivot?: number; arms?: number; speed?: number; low?: number; high?: number }
const F = (look: FishLook, size: number, extra: Partial<Kind> = {}): Kind => ({ parts: fish(look), size, move: 'swim', rig: 'fish', pivot: -0.4, beat: 9, ...extra });
const ROUND: Prof = [[-0.36, 0.05], [-0.26, 0.2], [0, 0.3], [0.22, 0.24], [0.34, 0.1], [0.4, 0]];
const LONG: Prof = [[-0.44, 0.03], [-0.25, 0.075], [0, 0.1], [0.25, 0.09], [0.4, 0.05], [0.46, 0]];

export const KINDS: Record<string, () => Kind> = {
  sardine: () => F({ col: '#7fa3c4', belly: '#e6eef4', fin: '#5b7c99', prof: LONG, h: 1.2 }, 0.62, { beat: 13, speed: 1.5 }),
  clownfish: () => F({ col: '#ff7a1a', fin: '#ff9a3d', bands: [[0.13, 0.21, '#fdfdf8'], [-0.1, 0.0, '#fdfdf8'], [-0.34, -0.28, '#fdfdf8']] }, 0.72),
  bluetang: () => F({ col: '#1f5fd6', fin: '#16358f', tail: '#ffd21f', h: 1.35, w: 0.45, bands: [[-0.2, 0.0, '#16358f']] }, 0.85),
  butterflyfish: () => F({ col: '#ffd23f', fin: '#fff2b0', h: 1.75, w: 0.36, bands: [[0.22, 0.28, DARK], [-0.3, -0.24, DARK]], dorsal: [[0.1, 0], [-0.25, -0.06], [-0.3, 0.16], [-0.08, 0.2]] }, 0.7),
  lionfish: () => { const base = fish({ col: '#b5402f', fin: '#f1d9c4', bands: [[0.2, 0.25, '#f7e9dc'], [0.08, 0.13, '#f7e9dc'], [-0.04, 0.01, '#f7e9dc'], [-0.17, -0.12, '#f7e9dc'], [-0.3, -0.25, '#f7e9dc']] });
    return { ...F({ col: '#b5402f', fin: '#fff' }, 1), parts: [(b) => { base[0](b); for (let k = 0; k < 9; k++) b.add(GEO.cone4, k % 2 ? '#f7e9dc' : '#b5402f', trs(0, 0.36 - Math.abs(k - 3) * 0.014, 0.18 - k * 0.055, 0, 0.012, 0.32, 0.012, -0.25), { outline: false }); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) b.add(GEO.cone4, k % 2 ? '#f7e9dc' : '#b5402f', trs(s * 0.26, -0.04 + k * 0.02, 0.08 - k * 0.045, 0, 0.02, 0.38, 0.012, -0.3 + k * 0.12, s * (-1.5 + k * 0.13)), { outline: false }); }, base[1]], move: 'hover', beat: 3 }; },
  pufferfish: () => F({ col: '#e9c46a', belly: '#fdf6e3', fin: '#c98b32', prof: ROUND, w: 1.02, h: 1.05, spikes: '#8a6a2c', anal: false, dorsal: [[0, 0], [-0.12, -0.03], [-0.16, 0.1]] }, 0.95, { beat: 7, speed: 0.5 }),
  grouper: () => F({ col: '#7c7a52', belly: '#c9c39a', fin: '#5e5c3d', prof: ROUND, w: 0.75, h: 1, bands: [[-0.05, 0.03, '#5e5c3d'], [-0.24, -0.17, '#5e5c3d']] }, 2.1, { beat: 2.4, speed: 0.45 }),
  arapaima: () => F({ col: '#5d6b55', belly: '#9aa38a', fin: '#3d4738', tail: '#a83a2c', prof: LONG, h: 1.3, w: 0.95, bands: [[-0.36, -0.22, '#a83a2c']], dorsal: [[-0.1, 0], [-0.4, -0.04], [-0.42, 0.05], [-0.16, 0.08]] }, 3.4, { beat: 2.6, speed: 0.7 }),
  piranha: () => F({ col: '#6d8194', belly: '#d8362f', fin: '#b22a26', h: 1.4, teeth: true }, 0.62, { beat: 11, speed: 1.2 }),
  axolotl: () => ({ parts: [(b) => {
    b.add(bodyGeo([[-0.25, 0.05], [0, 0.09], [0.15, 0.085], [0.22, 0.13], [0.36, 0.12], [0.43, 0]], 9), '#ffb3c6', trs(0, 0, 0)); eyes(b, 0.095, 0.045, 0.36, 0.02);
    for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) b.add(GEO.cone4, '#e0457b', trs(s * 0.17, 0.07 + k * 0.035, 0.2 - k * 0.03, 0, 0.03, 0.18, 0.02, -0.5, s * (-1.2 + k * 0.35))); for (const z of [0.12, -0.16]) b.add(GEO.cyl6, '#ff9db5', trs(s * 0.11, -0.07, z, 0, 0.025, 0.12, 0.025, 0, s * 0.6), { outline: false }); }
  }, (b) => b.add(vfin([[0.06, 0.05], [0.06, -0.05], [-0.36, 0], [-0.15, 0.1]], 0.03), '#ffb3c6', trs(0, 0, 0))], size: 0.95, move: 'crawl', rig: 'fish', pivot: -0.25, beat: 2 }),
  moonjelly: () => ({ parts: jellyParts('#cfe4ff', '#f3b8e6', '#e4d4ff'), size: 0.62, move: 'float', rig: 'jelly' }),
  lionsmane: () => ({ parts: jellyParts('#f08a3c', '#c2402b', '#ffc27a', 1.7), size: 0.85, move: 'float', rig: 'jelly' }),
  bluejelly: () => ({ parts: jellyParts('#4f7bff', '#a7c4ff', '#7ce0ff', 0.7), size: 0.5, move: 'float', rig: 'jelly' }),
  seahorse: () => ({ parts: [(b) => {
    const c = '#f4a836', d = '#c9761c';
    for (const [y, z, r] of [[0.1, 0, 0.09], [-0.02, 0.03, 0.12], [-0.14, 0.02, 0.1], [-0.25, -0.02, 0.07], [-0.34, -0.03, 0.05], [-0.42, 0.01, 0.038], [-0.45, 0.07, 0.03]]) b.sphere(0, y, z, r, c);
    b.add(GEO.ico1, c, trs(0, 0.24, 0.05, 0, 0.075, 0.085, 0.1)); b.add(GEO.cyl6, d, trs(0, 0.21, 0.19, 0, 0.022, 0.16, 0.022, Math.PI / 2 + 0.15)); eyes(b, 0.055, 0.26, 0.08, 0.018);
    for (let k = 0; k < 3; k++) b.add(GEO.cone4, d, trs(0, 0.34 - k * 0.03, -k * 0.045, 0, 0.018, 0.07, 0.018, -0.4 * k), { outline: false });
    b.add(vfin([[0, 0.1], [-0.13, 0.05], [-0.13, -0.07], [0, -0.1]], 0.015), '#ffe0a3', trs(0, -0.02, -0.08), { outline: false });
  }], size: 0.95, move: 'hover', rig: 'still' }),
  shrimp: () => ({ parts: [(b) => { for (let k = 0; k < 5; k++) b.sphere(0, Math.sin(k * 0.7) * 0.08, 0.2 - k * 0.1, 0.075 - k * 0.008, k % 2 ? '#fdfdf8' : '#e63946'); for (const s of [-1, 1]) { b.add(GEO.cone4, '#fdfdf8', trs(s * 0.1, 0.12, 0.42, 0, 0.008, 0.45, 0.008, 1.2, s * -0.3), { outline: false }); for (let k = 0; k < 3; k++) b.add(GEO.cyl6, '#f4a0a0', trs(s * 0.06, -0.09, 0.15 - k * 0.1, 0, 0.008, 0.16, 0.008, 0, s * 0.4), { outline: false }); } b.sphere(0.04, 0.07, 0.26, 0.02, DARK, { detail: 0, outline: false }); b.sphere(-0.04, 0.07, 0.26, 0.02, DARK, { detail: 0, outline: false }); }], size: 0.6, move: 'crawl', rig: 'still' }),
  anglerfish: () => F({ col: '#5b4636', fin: '#7d6049', prof: ROUND, w: 0.95, h: 1.05, teeth: true, lure: true, anal: false }, 1.35, { beat: 3, speed: 0.4 }),
  lanternfish: () => F({ col: '#38507d', fin: '#5a78ad', prof: LONG, h: 1.5 }, 0.42, { beat: 12 }),
  squid: () => ({ parts: [(b) => { b.add(bodyGeo([[-0.5, 0], [-0.35, 0.08], [0, 0.14], [0.2, 0.12], [0.25, 0]], 9), '#d86a7a', trs(0, 0, 0)); b.add(hfin([[0, 0.1], [-0.2, -0.05], [0, -0.16], [0.2, -0.05]], 0.02), '#f0a0aa', trs(0, 0, -0.34)); eyes(b, 0.1, 0, 0.24, 0.04); }, armPart('#e88d99', 0.5)], size: 1.3, move: 'swim', rig: 'arms', arms: 6, speed: 0.6 }),
  octopus: () => ({ parts: [(b) => { b.add(GEO.ico1, '#c8553d', trs(0, 0.28, -0.08, 0, 0.2, 0.26, 0.23)); b.sphere(0, 0.06, 0, 0.15, '#c8553d'); eyes(b, 0.11, 0.17, 0.12, 0.045); for (let k = 0; k < 6; k++) b.sphere((rnd(k) - 0.5) * 0.24, 0.4 + rnd(k, 1) * 0.1, -0.1 + (rnd(k, 2) - 0.5) * 0.2, 0.03, '#f0a07a', { detail: 0, outline: false }); }, armPart('#d9694f', 0.75)], size: 1.35, move: 'crawl', rig: 'arms', arms: 8 }),
  moray: () => ({ parts: [(b) => { b.add(bodyGeo([[-0.9, 0.12], [-0.3, 0.13], [0.1, 0.12], [0.3, 0.13], [0.46, 0.07], [0.5, 0]], 9), '#7f9a3a', trs(0, 0, 0)); for (let k = 0; k < 14; k++) b.sphere((k % 2 ? 1 : -1) * 0.1, (rnd(k) - 0.4) * 0.14, -0.6 + k * 0.065, 0.026, '#3d4d1c', { detail: 0, outline: false }); b.add(vfin([[0.1, 0], [-0.8, 0], [-0.8, 0.1], [0, 0.08]], 0.02), '#a8bf5a', trs(0, 0.1, 0)); eyes(b, 0.08, 0.06, 0.36, 0.02); b.box(0, -0.05, 0.43, 0.14, 0.012, 0.12, DARK, { outline: false }); }], size: 1.5, move: 'peek', rig: 'still' }),
  lobster: () => ({ parts: [(b) => { const c = '#c1272d'; b.add(bodyGeo([[-0.05, 0.1], [0.15, 0.11], [0.32, 0.04], [0.36, 0]], 8), c, trs(0, 0.1, 0)); for (let k = 0; k < 4; k++) b.box(0, 0.05, -0.12 - k * 0.09, 0.19 - k * 0.025, 0.1, 0.08, k % 2 ? c : '#9b1c22'); b.add(hfin([[-0.13, -0.12], [0.13, -0.12], [0.05, 0.04], [-0.05, 0.04]], 0.03), '#9b1c22', trs(0, 0.08, -0.48)); for (const s of [-1, 1]) { b.add(GEO.cyl6, c, trs(s * 0.17, 0.1, 0.32, s * 0.5, 0.025, 0.26, 0.025, Math.PI / 2)); b.add(GEO.ico1, c, trs(s * 0.23, 0.11, 0.53, 0, 0.07, 0.045, 0.14)); b.add(GEO.cone4, '#9b1c22', trs(s * 0.18, 0.11, 0.62, 0, 0.025, 0.16, 0.025, Math.PI / 2), { outline: false }); for (let k = 0; k < 4; k++) b.add(GEO.cyl6, c, trs(s * 0.17, 0.05, 0.18 - k * 0.08, 0, 0.012, 0.22, 0.012, 0, s * 1.1), { outline: false }); b.add(GEO.cyl6, '#e76f51', trs(s * 0.08, 0.22, 0.52, 0, 0.006, 0.5, 0.006, 1.2, s * -0.25), { outline: false }); } }], size: 1.1, move: 'crawl', rig: 'still' }),
  starfish: () => ({ parts: [(b) => { for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; b.add(GEO.cone4, '#ff8c42', trs(Math.sin(a) * 0.2, 0.05, Math.cos(a) * 0.2, a, 0.13, 0.42, 0.06, Math.PI / 2)); for (let j = 0; j < 3; j++) b.sphere(Math.sin(a) * (0.08 + j * 0.09), 0.1 - j * 0.015, Math.cos(a) * (0.08 + j * 0.09), 0.022, '#ffe0a3', { detail: 0, outline: false }); } b.sphere(0, 0.05, 0, 0.13, '#ff8c42', { sy: 0.5 }); }], size: 1.15, move: 'crawl', rig: 'still', speed: 0.12 }),
  crab: () => ({ parts: [(b) => { const c = '#e4572e'; b.add(GEO.ico1, c, trs(0, 0.16, 0, 0, 0.26, 0.12, 0.18)); eyes(b, 0.08, 0.3, 0.12, 0.04); for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) b.add(GEO.cyl6, c, trs(s * 0.32, 0.1, 0.08 - k * 0.1, 0, 0.02, 0.26, 0.02, 0, s * 0.8), { outline: false }); b.add(GEO.cyl6, c, trs(s * 0.27, 0.18, 0.18, s * 0.6, 0.03, 0.2, 0.03, Math.PI / 2)); b.add(GEO.ico1, '#f07a4f', trs(s * 0.31, 0.2, 0.33, 0, 0.09, 0.06, 0.12)); } }], size: 0.9, move: 'crawl', rig: 'still', speed: 0.5 }),
  clam: () => ({ parts: [(b) => { b.add(new THREE.SphereGeometry(0.4, 10, 4, 0, TAU, 0, Math.PI / 2), '#8d99a6', trs(0, 0.17, 0, 0, 1, -0.45, 0.85)); b.sphere(0, 0.2, 0, 0.32, '#f3dfe6', { sy: 0.2, outline: false }); b.sphere(0, 0.31, 0.05, 0.1, '#ffffff'); }, (b) => { b.add(new THREE.SphereGeometry(0.4, 10, 4, 0, TAU, 0, Math.PI / 2), '#a7b3bf', trs(0, 0, 0.34, 0, 1, 0.45, 0.85)); }], size: 1.2, move: 'hover', rig: 'jelly', low: 0, high: 0 }),
  nautilus: () => ({ parts: [(b) => { b.add(new THREE.TorusGeometry(0.17, 0.13, 7, 14).rotateY(Math.PI / 2), '#f6e7cf', trs(0, 0.05, -0.05)); b.sphere(0, 0.05, -0.05, 0.14, '#e8c9a0'); for (let k = 0; k < 6; k++) { const a = 1.4 + k * 0.5; b.add(GEO.box, '#b5532f', trs(0, 0.05 + Math.sin(a) * 0.19, -0.05 + Math.cos(a) * 0.19, 0, 0.27, 0.22, 0.04, -a + Math.PI / 2), { outline: false }); } eyes(b, 0.1, -0.02, 0.22, 0.03); for (let k = 0; k < 7; k++) b.add(GEO.cone4, '#f2b8a0', trs((k - 3) * 0.035, -0.08 + (k % 2) * 0.05, 0.33, 0, 0.018, 0.28, 0.018, Math.PI / 2), { outline: false }); }], size: 1, move: 'swim', rig: 'still', speed: 0.35 }),
  turtle: () => ({ parts: turtleParts(), size: 1.7, move: 'swim', rig: 'wing', beat: 1.6, speed: 0.6 }),
  babyturtle: () => ({ parts: turtleParts('#53663a', '#7a8f63'), size: 0.55, move: 'swim', rig: 'wing', beat: 5, speed: 0.6 }),
  stingray: () => ({ parts: rayParts('#a08560', '#f1e6d2', false, '#4a8fe0'), size: 1.2, move: 'swim', rig: 'wing', beat: 3, speed: 0.6, high: 0.45 }),
  sharkpup: () => ({ parts: sharkParts('#a58a6a', '#f3ead8', false, '#6d5740'), size: 1.6, move: 'swim', rig: 'fish', pivot: -0.24, beat: 4, speed: 0.8, high: 0.6 }),
  dolphin: () => ({ parts: dolphinParts(), size: 3.7, move: 'swim', rig: 'whale', pivot: -0.33, beat: 5 }),
  shark: () => ({ parts: sharkParts('#5d6b7a', '#eef1f1'), size: 5.6, move: 'swim', rig: 'fish', pivot: -0.24, beat: 2.6 }),
  hammerhead: () => ({ parts: sharkParts('#7c8791', '#e8ecec', true), size: 4.4, move: 'swim', rig: 'fish', pivot: -0.24, beat: 2.8 }),
  whale: () => ({ parts: whaleParts(), size: 21, move: 'swim', rig: 'whale', pivot: -0.29, beat: 0.9 }),
  manta: () => ({ parts: rayParts('#2f3d55', '#eef3f6', true), size: 4.6, move: 'swim', rig: 'wing', beat: 1.5 }),
};

const T = new THREE.Matrix4(), M = new THREE.Matrix4();
/** pasang satu hewan beserta bagian-bagiannya yang bergerak */
function pose(k: Kind, s: Swarm, arms: Swarm | null, i: number, x: number, y: number, z: number, yaw: number, t: number, size: number, pitch = 0, roll = 0): void {
  const beat = t * (k.beat ?? 1) * (0.9 + rnd(i, 7) * 0.2) + i * 1.7, w = Math.sin(beat);
  M.copy(trs(x, y, z, yaw + (k.rig === 'fish' ? w * 0.07 : 0), size, size, size, pitch, roll));
  if (k.rig === 'jelly' && k.move === 'float') { const p = Math.sin(t * 2.1 + i); s.set(0, i, T.copy(M).multiply(trs(0, 0, 0, 0, 1 - p * 0.12, 1 + p * 0.14, 1 - p * 0.12))); s.set(1, i, T.copy(M).multiply(trs(0, p * 0.04, 0, 0, 1 - p * 0.2, 1 + p * 0.1, 1 - p * 0.2, Math.sin(t + i) * 0.1))); return; }
  if (k.rig === 'jelly') { s.set(0, i, M); s.set(1, i, T.copy(M).multiply(trs(0, 0.24, -0.34, 0, 1, 1, 1, -0.55 - 0.35 * Math.sin(t * 0.7 + i)))); return; }
  s.set(0, i, M);
  if (k.rig === 'fish') s.set(1, i, T.copy(M).multiply(trs(0, 0, k.pivot!, w * 0.45)));
  else if (k.rig === 'whale') s.set(1, i, T.copy(M).multiply(trs(0, 0, k.pivot!, 0, 1, 1, 1, w * 0.32)));
  else if (k.rig === 'wing') { const edge = k.parts.length === 3 && k.size > 0 ? 0.08 : 0; s.set(1, i, T.copy(M).multiply(trs(edge, 0, 0.02, 0, 1, 1, 1, 0, w * 0.38))); s.set(2, i, T.copy(M).multiply(trs(-edge, 0, 0.02, 0, 1, 1, 1, 0, -w * 0.38))); }
  else if (k.rig === 'arms' && arms) { const n = k.arms!, sq = k.move === 'swim'; for (let a = 0; a < n; a++) { const an = (a / n) * TAU; arms.set(0, i * n + a, T.copy(M).multiply(sq ? trs(Math.cos(an) * 0.05, Math.sin(an) * 0.05, 0.2, Math.cos(an) * 0.35 + Math.sin(t * 2 + a) * 0.1, 1, 1, 1, -Math.sin(an) * 0.35) : trs(0, 0.05, 0, an + Math.sin(t * 0.9 + a) * 0.25, 1, 1, 1, Math.sin(t * 1.3 + a * 2 + i) * 0.16))); } }
}
const makeSwarm = (k: Kind, n: number): [Swarm, Swarm | null] => k.rig === 'arms' ? [buildSwarm(n, [k.parts[0]]), buildSwarm(n * k.arms!, [k.parts[1]])] : [buildSwarm(n, k.parts), null];
const ready = (g: THREE.Group) => g.traverse((o) => { o.castShadow = o.receiveShadow = false; });

export interface Shoal { tank: Tank; group: THREE.Group; update: (t: number, dt: number) => void; /** taburkan makanan: hewannya berkumpul di dekat kaca */ feed: () => void }
export const WATER0 = 0.95, WATER1 = 4.3;

/** isi satu akuarium dalam ruangan */
export function buildShoal(tk: Tank): Shoal {
  const k = KINDS[tk.id](), n = tk.n, group = new THREE.Group(), [s, arms] = makeSwarm(k, n);
  const food = buildSwarm(14, [(b) => b.sphere(0, 0, 0, 0.045, '#ffb35c', { detail: 0, outline: false })]);
  group.add(s.group, food.group); if (arms) group.add(arms.group);
  ready(group);
  // garis tinta terlalu tebal untuk hewan kecil: warnanya jadi tertutup hitam
  if (k.size < 1.3) group.traverse((o) => { o.userData.noComicEdge = true; });
  // cahaya buatan ikan laut dalam: selalu terang walau ruangannya gelap
  const lit = tk.id === 'anglerfish' ? [0, 0.56, 0.47, 0.13] : tk.id === 'lanternfish' ? [0, -0.1, 0.1, 0.07] : null;
  const bulbs = lit && new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: tk.id === 'anglerfish' ? '#fff3a0' : '#7ff6ff' }), n);
  if (bulbs) { bulbs.frustumCulled = false; bulbs.userData.noComicEdge = true; group.add(bulbs); }
  const pool = tk.kind === 'pool', cyl = tk.kind === 'cyl';
  const y0 = SEA_Y + (pool ? 0.18 : WATER0 + 0.12), H = pool ? 0.4 : WATER1 - WATER0 - 0.5, pad = k.size * 0.42 + 0.12;
  const hw = Math.max(0.1, tk.w / 2 - pad), hd = Math.max(0.08, tk.d / 2 - Math.min(pad, tk.d * 0.36));
  const fz = tk.face === 's' ? 1 : tk.face === 'n' ? -1 : 0, fx = tk.face === 'e' ? 1 : tk.face === 'w' ? -1 : 0, front = Math.atan2(fx, fz);
  /** 0…1 seberapa berkumpul di dekat kaca */
  let gather = 0, fed = -99, now = 0;
  const sp = (k.speed ?? 1) * 0.62;
  const at = (i: number, t: number): [number, number, number] => {
    const a = rnd(i, 1) * TAU, b = rnd(i, 2) * TAU, v = sp * (0.75 + rnd(i, 3) * 0.5), dir = i % 2 ? 1 : -1;
    const lo = (k.low ?? 0.1) * H, hi = (k.high ?? 1) * H;
    let x: number, z: number, y = lo + (hi - lo) * (0.5 + 0.5 * Math.sin(t * v * 0.37 + b * 3)) * (0.25 + 0.75 * rnd(i, 4)) + (hi - lo) * 0.12;
    if (cyl) { const r = Math.min(hw, tk.w / 2 - 0.5) * (0.45 + 0.55 * rnd(i, 5)); x = Math.cos(dir * t * v * 0.8 + a) * r; z = Math.sin(dir * t * v * 0.8 + a) * r; }
    else {
      const long = tk.w >= tk.d, L = long ? hw : hd, S = long ? hd : hw, om = (v * 1.15) / Math.max(1, L * 0.6);
      const u = Math.sin(t * om + a) * L, q = Math.cos(t * om + a) * S * (0.4 + 0.6 * rnd(i, 5)) + Math.sin(t * om * 0.5 + b) * S * 0.3;
      const c = Math.max(-S, Math.min(S, q)); x = long ? u : c; z = long ? c : u;
    }
    if (k.move === 'float') { y = H * (0.42 + 0.3 * Math.sin(t * 0.22 + a) + 0.16 * (rnd(i, 4) - 0.5)) + 0.35; x *= 0.95; z *= 0.95; if (cyl) { const w = t * 0.06 * dir; const r = hw * (0.25 + 0.7 * rnd(i, 5)); x = Math.cos(w + a) * r; z = Math.sin(w + a) * r; } }
    if (k.move === 'crawl') y = 0;
    return [x, y, z];
  };
  const set = (i: number, t: number) => {
    const size = k.size * (0.85 + rnd(i, 6) * 0.3);
    let x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0;
    if (k.move === 'hover' || k.move === 'peek') {
      const long = tk.w >= tk.d, u = ((i + 0.5) / n) * 2 - 1, side = rnd(i, 3) * 1.4 - 0.9;
      x = cyl ? Math.cos(u * 3) * 0.8 : long ? u * hw : side * hw * 0.5; z = cyl ? Math.sin(u * 3) * 0.8 : long ? side * hd * 0.5 : u * hd;
      const still = pool; y = still ? 0 : (0.25 + 0.55 * rnd(i, 4)) * H + Math.sin(t * 0.8 + i) * 0.12;
      yaw = front + (rnd(i, 5) - 0.5) * 1.4 + (still ? 0 : Math.sin(t * 0.3 + i * 2) * 0.5);
      if (k.move === 'peek') { const out = 0.5 + 0.5 * Math.sin(t * 0.5 + i * 2.1); yaw = front + Math.sin(t * 0.7 + i) * 0.35; x += fx * (out - 1) * 0.7; z += fz * (out - 1) * 0.7; y = 0.35 + (i % 2) * 0.9 + Math.sin(t + i) * 0.05; }
    } else {
      const p = at(i, t), q = at(i, t + 0.25); [x, y, z] = p;
      const dx = q[0] - x, dz = q[2] - z; yaw = Math.atan2(dx, dz);
      if (k.move === 'swim') pitch = -Math.atan2(q[1] - y, Math.hypot(dx, dz) + 0.05) * 0.6;
      if (k.move === 'float') { yaw = i; roll = Math.sin(t * 0.4 + i) * 0.12; }
      if (tk.id === 'crab') yaw += Math.PI / 2; // berjalan menyamping
      if (tk.id === 'starfish') yaw = i * 1.3 + t * 0.02;
    }
    if (gather > 0 && k.move === 'swim') {
      const a = i * 2.4 + t * 1.6, r = 0.25 + (i % 5) * 0.16, g = gather * (pool ? 0.3 : 0.85), along = Math.min(1.5, (tk.w >= tk.d ? hw : hd));
      const gx = fx * hw * 0.7 + (fz ? Math.cos(a) * Math.min(along, r + n * 0.03) : Math.cos(a) * 0.15), gz = fz * hd * 0.7 + (fx ? Math.sin(a) * Math.min(along, r + n * 0.03) : Math.sin(a) * 0.15);
      x += (gx - x) * g; z += (gz - z) * g; y += (H * 0.62 + Math.sin(a * 1.3) * 0.35 - y) * g;
    }
    pose(k, s, arms, i, tk.x + x, y0 + y + (k.move === 'crawl' ? 0 : 0.1), tk.z + z, yaw, t, size, pitch, roll);
    if (bulbs && lit) bulbs.setMatrixAt(i, T.copy(M).multiply(trs(lit[0], lit[1], lit[2], 0, lit[3], lit[3], lit[3])));
  };
  const update = (t: number, dt: number) => {
    now = t;
    const age = t - fed;
    gather += ((age < 6 ? 1 : 0) - gather) * Math.min(1, dt * 1.6);
    if (gather < 0.002) gather = 0;
    for (let i = 0; i < n; i++) set(i, t);
    s.commit(); arms?.commit();
    if (bulbs) bulbs.instanceMatrix.needsUpdate = true;
    food.group.visible = age < 7;
    if (food.group.visible) { for (let i = 0; i < 14; i++) { const f = age - i * 0.12, gone = f < 0 || f > 3.5 + rnd(i) * 2; const long = tk.w >= tk.d; food.set(0, i, gone ? trs(0, -99, 0, 0, 0, 0, 0) : trs(tk.x + (long ? (rnd(i, 1) - 0.5) * 2 : fx * hw * 0.7), Math.max(y0 + 0.05, y0 + H + 0.35 - f * 0.55), tk.z + (long ? fz * hd * 0.7 : (rnd(i, 1) - 0.5) * 2))); } food.commit(); }
  };
  update(0, 0);
  return { tank: tk, group, update, feed: () => { fed = now; } };
}
export const buildShoals = (): Shoal[] => TANKS.filter((t) => t.kind !== 'window').map(buildShoal);

// ================= LAUT LEPAS DI BALIK KACA =================
/** jalur elips: [pusat x, y, z, jari-jari x, z, laju m/detik] */
type Loop = [number, number, number, number, number, number];
const onLoop = ([cx, , cz, rx, rz, v]: Loop, t: number, phase: number): [number, number] => { const u = (t * v) / ((rx + rz) / 2) + phase * TAU; return [cx + Math.cos(u) * rx, cz + Math.sin(u) * rz]; };

export function buildOcean(): { group: THREE.Group; update: (t: number) => void } {
  const group = new THREE.Group();
  const crew: [string, number, Loop, number][] = [
    ['dolphin', 6, [-32, -9.6, 77, 8.6, 7.4, 3.4], 1.7], ['shark', 3, [32.5, -10.4, 77.6, 8.6, 7.4, -2.1], 1.3], ['whale', 1, [0, -8.5, 105, 26, 10, 2.4], 1.2], ['manta', 3, [0, -4.6, 73, 15, 7, 1.7], 0.35],
  ];
  const all = crew.map(([id, n, loop, sway]) => { const k = KINDS[id](), [s] = makeSwarm(k, n); group.add(s.group); return { id, n, loop, sway, k, s }; });
  // hiu martil mengitari kubah kaca: rapat di dalam, pulang lewat luar
  const path = new THREE.CatmullRomCurve3([[20, -11, 71], [20.5, -11, 80], [13, -10.6, 86.5], [0, -10.4, 87.5], [-13, -10.6, 86.5], [-20.5, -11, 80], [-20, -10.5, 71], [-22.5, -6.5, 72], [-24, -6, 82], [-14, -6, 92], [0, -6, 94], [14, -6, 92], [24, -6, 82], [22.5, -6.8, 72]].map((p) => new THREE.Vector3(...(p as [number, number, number]))), true);
  const hk = KINDS.hammerhead(), [hs] = makeSwarm(hk, 3), tk = KINDS.turtle(), [ts] = makeSwarm(tk, 4);
  // kawanan ikan perak & kuning
  const schools = [{ col: '#8fb4cf', belly: '#eef4f8', n: 70, c: [-34, -9.4, 88, 16, 8, 1.7] as Loop }, { col: '#ffd23f', belly: '#fff4c2', n: 46, c: [33, -8.4, 90, 15, 7, -1.5] as Loop }, { col: '#ff8a5c', belly: '#ffe0cf', n: 34, c: [0, -12.4, 84.5, 13, 2.2, 1.2] as Loop }]
    .map((q) => { const k = F({ col: q.col, belly: q.belly, fin: q.col, prof: LONG, h: 1.5 }, 0.6, { beat: 11 }), [s] = makeSwarm(k, q.n); group.add(s.group); return { ...q, k, s }; });
  // gelembung naik dari dasar laut
  const bub = buildSwarm(60, [(b) => b.sphere(0, 0, 0, 0.09, '#d8f6ff', { outline: false })]);
  group.add(hs.group, ts.group, bub.group);
  ready(group);
  for (const g of [...schools.map((q) => q.s.group), bub.group]) g.traverse((o) => { o.userData.noComicEdge = true; });
  const p = new THREE.Vector3(), q = new THREE.Vector3(), len = path.getLength();
  const update = (t: number) => {
    for (const { id, n, loop, sway, k, s } of all) {
      for (let i = 0; i < n; i++) {
        const lane: Loop = [...loop]; const f = 1 - (i % 3) * 0.17; lane[3] *= f; lane[4] *= f;
        const ph = id === 'dolphin' ? i * 0.055 + (i > 2 ? 0.42 : 0) : i / n, [x, z] = onLoop(lane, t, ph), [x2, z2] = onLoop(lane, t + 0.1, ph);
        const dy = (tt: number) => loop[1] + Math.sin(tt * (id === 'dolphin' ? 0.75 : 0.3) + i * 1.9) * sway + (i % 3) * (id === 'whale' ? 0 : 0.55);
        const y = dy(t), pit = -Math.atan2(dy(t + 0.1) - y, Math.hypot(x2 - x, z2 - z));
        // lumba-lumba sesekali berputar seperti gasing
        const spin = id === 'dolphin' ? smooth(((t + i * 3.7) % 13) / 1.4) * TAU : 0;
        pose(k, s, null, i, x, y, z, Math.atan2(x2 - x, z2 - z), t, k.size * (1 - (i % 3) * 0.08), pit, spin + Math.sign(loop[5]) * (id === 'whale' ? 0.04 : -0.16));
      }
      s.commit();
    }
    for (let i = 0; i < 3; i++) { const u = (((t * 2.2) / len + i / 3) % 1 + 1) % 1; path.getPointAt(u, p); path.getPointAt((u + 0.004) % 1, q); pose(hk, hs, null, i, p.x, p.y, p.z, Math.atan2(q.x - p.x, q.z - p.z), t, hk.size, -Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z)) * 0.7); }
    hs.commit();
    for (let i = 0; i < 4; i++) { const L: Loop = [i % 2 ? 30 : -30, -7, 81 + i * 3, 10, 6, i % 2 ? 0.9 : -0.9], [x, z] = onLoop(L, t, i / 4), [x2, z2] = onLoop(L, t + 0.2, i / 4); pose(tk, ts, null, i, x, -7 + Math.sin(t * 0.25 + i * 2) * 0.9 - (i >> 1) * 4, z, Math.atan2(x2 - x, z2 - z), t, 1.8); }
    ts.commit();
    for (const g of schools) {
      for (let i = 0; i < g.n; i++) {
        const lane: Loop = [...g.c], ph = rnd(i) * 0.22, [x, z] = onLoop(lane, t, ph), [x2, z2] = onLoop(lane, t + 0.15, ph), r = 1.7;
        const ox = (rnd(i, 1) - 0.5) * 2 * r + Math.sin(t * 0.8 + i) * 0.2, oy = (rnd(i, 2) - 0.5) * 2.6 + Math.sin(t * 0.7 + i * 2) * 0.2, oz = (rnd(i, 3) - 0.5) * 2 * Math.min(r, lane[4] * 0.5);
        pose(g.k, g.s, null, i, x + ox, g.c[1] + oy + Math.sin(t * 0.3) * 0.7, z + oz, Math.atan2(x2 - x, z2 - z), t, 0.6 + rnd(i, 4) * 0.2);
      }
      g.s.commit();
    }
    for (let i = 0; i < 60; i++) { const v = i % 5, bx = -40 + v * 20 + (v === 2 ? 0 : 0), life = (t * (0.5 + rnd(i) * 0.3) + rnd(i, 1) * 14) % 14, e = 0.4 + life * 0.09; bub.set(0, i, trs(bx + Math.sin(t * 2 + i) * 0.2 + (rnd(i, 2) - 0.5) * 1.6, -15 + life, (v === 2 ? 84 : 70.5) + rnd(i, 3) * 2, 0, e, e, e)); }
    bub.commit();
  };
  update(0);
  return { group, update };
}
