import * as THREE from 'three';
import type { Grip } from '../engine/grip';
import type { VehicleDef } from '../game/data/vehicles';
import { trs } from '../engine/builder';
import { Hull, Kit, steps, vAll, wheel, type HullSpec, type Pen, type WheelLook } from './vehicleShapes';

/**
 * Model kendaraan: motor matik & sport, roadster, jip, mobil kota, taksi, dan angkot.
 * Depan = +Z, kiri = +X (pengemudi duduk di kanan). Bagian bergerak punya simpul sendiri:
 *   bodi (memantul), setang/garpu, roda depan & belakang, lengan ayun, setir, pintu, standar, jarum spidometer.
 * `animateVehicle` menggerakkan semuanya dari laju dan belokan; lampu rem & sein menyala sesuai keadaan.
 */
export type Kind = 'car' | 'taxi' | 'angkot' | 'moto';

const D = '#1f2026', M = '#b4bac1', CHROME = '#e4e8ec', LENS = '#fff4d8', RED = '#b3121d', AMBER = '#d9801a', GLASS = '#16222c', TAN = '#8a5a3c';
// letak pegangan setang dan setir; tangan pengemudi (gripFor) memakai angka yang sama
const BAR = { x: 0.34, y: 1.105, z: 0.24 };
const WHEEL = { x: -0.4, y: 0.64, z: 0.13, r: 0.19, tilt: -1.1 };
const carFloor = (def: VehicleDef) => (def.model === 'jeep' ? 0.42 : 0.26);
/** sumbu putar setang: dari as roda depan ke atas-belakang */
const AXLE = 0.68, RAKE = -0.353, HEAD = { y: 0.98, z: 0.44 };

// ================================================================ MOTOR
/** rangka simpul motor: bodi → setang → garpu bawah → roda; bodi → lengan ayun → roda */
function motoNodes(k: Kit, r: number) {
  const body = k.node('bodi'), bar = (k.node('garpu', 'bodi', 0, HEAD.y, HEAD.z, RAKE), k.node('setang', 'garpu'));
  const slide = k.node('luncur', 'setang'), local = new THREE.Vector3(0, r, AXLE).sub(new THREE.Vector3(0, HEAD.y, HEAD.z)).applyEuler(new THREE.Euler(-RAKE, 0, 0));
  const front = k.node('rodaF', 'luncur', local.x, local.y, local.z), swing = k.node('ayun', 'bodi', 0, 0.36, -0.14), rear = k.node('rodaR', 'ayun', 0, r - 0.36, -AXLE + 0.14);
  const stand = k.node('standar', 'bodi', 0.1, 0.27, -0.08);
  stand.tube([[0.1, 0.27, -0.08], [0.2, 0.13, -0.05], [0.27, 0.015, -0.03]], 0.012, D, 'steel'); stand.box(0.28, 0.012, -0.03, 0.07, 0.014, 0.05, D, 'steel', 0.005);
  return { body, bar, slide, front, swing, rear };
}
/** pegangan, tuas, dan spion di kedua sisi */
function controls(bar: Pen, grip: string, mirror: string, y = 1.07): void {
  for (const s of [-1, 1]) {
    bar.tube([[s * 0.03, y, 0.4], [s * 0.14, y + 0.02, 0.385], [s * 0.24, BAR.y, 0.275], [s * (BAR.x + 0.08), BAR.y, BAR.z - 0.012]], 0.0125, M, 'steel');
    bar.cyl(s * (BAR.x + 0.005), BAR.y, BAR.z, 0.02, 0.15, 'x', grip, 'rubber');
    bar.ball(s * (BAR.x + 0.085), BAR.y, BAR.z - 0.004, 0.013, 0.021, 0.021, CHROME, 'chrome');
    bar.box(s * 0.255, BAR.y + 0.004, 0.268, 0.05, 0.045, 0.045, D, 'plastic', 0.015);
    bar.tube([[s * 0.25, BAR.y, 0.3], [s * 0.3, BAR.y, 0.315], [s * 0.41, BAR.y - 0.008, 0.288]], 0.0065, M, 'steel');
    bar.tube([[s * 0.24, BAR.y + 0.015, 0.29], [s * 0.27, BAR.y + 0.1, 0.32], [s * 0.33, BAR.y + 0.17, 0.33]], 0.006, D, 'steel');
    bar.ball(s * 0.355, BAR.y + 0.2, 0.33, 0.062, 0.042, 0.022, mirror, 'paint', { ry: s * 0.15 });
    bar.ball(s * 0.355, BAR.y + 0.2, 0.319, 0.053, 0.034, 0.017, '#cfdde6', 'chrome', { ry: s * 0.15 });
  }
}
const plate = (p: Pen, x: number, y: number, z: number, w = 0.2, rx = 0) => { p.box(x, y, z, w, w * 0.5, 0.012, '#15161a', 'plastic', 0.005, { rx }); p.box(x, y, z + Math.sign(z) * 0.005, w * 0.92, w * 0.42, 0.008, '#e9e9e4', 'matte', 0.003, { rx }); };

/** skutik: tameng depan melengkung, lantai pijakan rata, bodi belakang membulat */
function matic(k: Kit, col: string): void {
  const r = 0.31, { body, bar, slide, front, swing, rear } = motoNodes(k, r), arc = (R: number, a: number, b: number, n: number): [number, number, number][] => steps(a, b, n).map((t) => [0, r + Math.sin(t) * R, AXLE + Math.cos(t) * R]);
  wheel(front, 0, r, AXLE, r, 0.11, { rim: 0.62, spokes: 5, thin: true, out: 0, col: '#2b2d33', fin: 'gold' }); wheel(rear, 0, r, -AXLE, r, 0.12, { rim: 0.62, spokes: 5, thin: true, col: '#2b2d33', fin: 'gold', disc: false });
  // garpu + spatbor depan
  for (const s of [-1, 1]) { slide.tube([[s * 0.075, r, AXLE], [s * 0.075, 0.62, 0.572]], 0.021, M, 'steel'); bar.tube([[s * 0.075, 0.58, 0.587], [s * 0.07, 0.86, 0.484]], 0.026, D, 'plastic'); }
  slide.cyl(0, r, AXLE, 0.016, 0.19, 'x', M, 'steel'); slide.box(0.055, r + 0.09, AXLE - 0.09, 0.035, 0.09, 0.05, '#c9a227', 'gold', 0.012);
  slide.flow(arc(r + 0.05, -0.25, 2.25, 7).map((p, i) => [p, 0.07 + 0.018 * Math.sin((i / 7) * Math.PI), 0.018]), col, 'paint', { up: (i) => { const t = -0.25 + (2.5 * THREE.MathUtils.clamp(i - 3, 0, 7)) / 7; return [0, Math.sin(t), Math.cos(t)]; } });
  // tameng: depan dicat, belakang plastik gelap
  body.flow([[[0, 0.29, 0.3], 0.13, 0.05], [[0, 0.42, 0.38], 0.2, 0.055], [[0, 0.62, 0.42], 0.235, 0.06], [[0, 0.82, 0.41], 0.21, 0.06], [[0, 0.95, 0.4], 0.14, 0.055]], col, 'paint', { up: [0, 0, 1], pow: 2.5 });
  body.flow([[[0, 0.34, 0.31], 0.15, 0.04], [[0, 0.6, 0.355], 0.19, 0.04], [[0, 0.86, 0.36], 0.14, 0.04]], D, 'plastic', { up: [0, 0, 1], pow: 3 });
  body.flow([[[0, 0.52, 0.475], 0.03, 0.012], [[0, 0.68, 0.488], 0.05, 0.014], [[0, 0.84, 0.47], 0.035, 0.012]], '#f2efe6', 'paint', { up: [0, 0, 1] });
  for (const s of [-1, 1]) body.ball(s * 0.15, 0.73, 0.452, 0.05, 0.022, 0.022, AMBER, 'lamp', { rz: s * 0.5, ry: s * 0.5 });
  body.box(0, 0.75, 0.315, 0.03, 0.03, 0.03, M, 'steel', 0.01);
  // lantai pijakan
  body.box(0, 0.295, 0.13, 0.36, 0.1, 0.5, col, 'paint', 0.04); body.box(0, 0.345, 0.13, 0.31, 0.02, 0.44, D, 'rubber', 0.008);
  for (const s of steps(-0.12, 0.12, 5)) body.box(s, 0.357, 0.13, 0.012, 0.006, 0.4, '#33353c', 'rubber', 0.002);
  // bodi belakang + jok
  body.flow([[[0, 0.42, -0.06], 0.12, 0.12], [[0, 0.5, -0.2], 0.165, 0.2], [[0, 0.59, -0.45], 0.185, 0.16], [[0, 0.64, -0.72], 0.165, 0.12], [[0, 0.68, -0.94], 0.105, 0.07]], col, 'paint', { pow: 2.7 });
  body.flow([[[0, 0.745, -0.04], 0.1, 0.045], [[0, 0.765, -0.2], 0.145, 0.055], [[0, 0.768, -0.42], 0.155, 0.055], [[0, 0.785, -0.6], 0.15, 0.06], [[0, 0.79, -0.84], 0.11, 0.05]], '#26262c', 'leather', { pow: 3 });
  body.flow([[[0, 0.725, -0.06], 0.108, 0.02], [[0, 0.735, -0.42], 0.165, 0.024], [[0, 0.755, -0.86], 0.116, 0.02]], '#5b1015', 'leather', { pow: 3 });
  for (const s of [-1, 1]) {
    body.tube([[s * 0.125, 0.74, -0.7], [s * 0.15, 0.8, -0.86], [s * 0.1, 0.84, -1.0], [0, 0.85, -1.03]], 0.014, CHROME, 'chrome');
    body.flow([[[s * 0.163, 0.56, -0.24], 0.012, 0.02], [[s * 0.186, 0.6, -0.5], 0.012, 0.026], [[s * 0.15, 0.665, -0.8], 0.012, 0.012]], CHROME, 'chrome');
    body.ball(s * 0.085, 0.66, -0.985, 0.04, 0.022, 0.03, AMBER, 'lamp');
    body.tube([[s * 0.16, 0.33, -0.18], [s * 0.24, 0.33, -0.24]], 0.012, M, 'steel');
  }
  body.ball(0, 0.665, -1.0, 0.065, 0.034, 0.04, RED, 'lamp');
  body.flow([[[0, 0.56, -0.9], 0.07, 0.015], [[0, 0.46, -1.0], 0.075, 0.012], [[0, 0.36, -1.06], 0.07, 0.01]], D, 'plastic', { up: [0, 0, -1] }); plate(body, 0, 0.47, -1.022, 0.19, 0.35);
  // mesin & knalpot ikut lengan ayun
  swing.flow([[[0.105, 0.33, -0.12], 0.06, 0.1], [[0.115, 0.32, -0.38], 0.055, 0.105], [[0.11, r, -0.72], 0.04, 0.085]], '#4a4d55', 'steel', { pow: 3.4 });
  swing.cyl(0.165, 0.33, -0.2, 0.075, 0.02, 'x', '#6d717a', 'steel'); swing.cyl(0.158, r, -0.66, 0.06, 0.02, 'x', '#6d717a', 'steel');
  for (let i = 0; i < 5; i++) swing.box(-0.02, 0.3 + i * 0.026, -0.18, 0.2, 0.01, 0.15, '#8f949c', 'steel', 0.003);
  swing.tube([[-0.05, 0.29, -0.12], [-0.13, 0.22, -0.2], [-0.15, 0.24, -0.4]], 0.017, M, 'steel');
  swing.flow([[[-0.155, 0.27, -0.4], 0.04, 0.05], [[-0.165, 0.32, -0.65], 0.048, 0.062], [[-0.165, 0.36, -0.9], 0.044, 0.056]], '#2a2b31', 'steel', { pow: 2.6 });
  swing.flow([[[-0.208, 0.3, -0.48], 0.008, 0.035], [[-0.215, 0.345, -0.8], 0.008, 0.04]], CHROME, 'chrome'); swing.cyl(-0.165, 0.375, -0.955, 0.02, 0.05, 'z', CHROME, 'chrome');
  spring(swing, 0.12, 0.36, -0.66, 0.115, 0.6, -0.58);
  // batok lampu + spidometer
  bar.flow([[[-0.17, 1.075, 0.37], 0.05, 0.035], [[-0.09, 1.06, 0.41], 0.085, 0.07], [[0, 1.055, 0.425], 0.095, 0.082], [[0.09, 1.06, 0.41], 0.085, 0.07], [[0.17, 1.075, 0.37], 0.05, 0.035]], col, 'paint', { pow: 2.4 });
  bar.flow([[[0, 0.92, 0.445], 0.05, 0.05], [[0, 1.02, 0.42], 0.06, 0.06]], D, 'plastic', { up: [0, 0, 1] });
  bar.ball(0, 1.05, 0.488, 0.085, 0.054, 0.045, CHROME, 'chrome'); bar.ball(0, 1.05, 0.5, 0.074, 0.045, 0.046, LENS, 'lamp');
  bar.box(0, 1.125, 0.37, 0.15, 0.02, 0.075, D, 'glass', 0.009, { rx: 0.5 });
  k.node('jarum', 'setang', 0, 0.147, 0.018).box(0, 1.137, 0.365, 0.005, 0.004, 0.05, '#ff5a3c', 'lamp', 0.001, { rx: 0.5 });
  controls(bar, '#c98a2b', col, 1.08);
  motoLamps(k, (p) => p.ball(0, 0.665, -1.004, 0.066, 0.035, 0.041, RED, 'lamp'), (p, s) => { p.ball(s * 0.15, 0.73, 0.454, 0.051, 0.023, 0.023, AMBER, 'lamp', { rz: s * 0.5, ry: s * 0.5 }); p.ball(s * 0.085, 0.66, -0.988, 0.041, 0.023, 0.031, AMBER, 'lamp'); });
}
/** pegas ulir di sekeliling batang peredam */
function spring(p: Pen, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col = '#c62f2f'): void {
  p.tube([[x0, y0, z0], [x1, y1, z1]], 0.012, CHROME, 'chrome');
  const a = new THREE.Vector3(x0, y0, z0), d = new THREE.Vector3(x1, y1, z1).sub(a), u = new THREE.Vector3(1, 0, 0), w = d.clone().cross(u).normalize(), n = p.q ? 20 : 8;
  p.tube(steps(0, 1, n).map((t) => a.clone().addScaledVector(d, 0.15 + t * 0.7).addScaledVector(u, Math.cos(t * 31) * 0.026).addScaledVector(w, Math.sin(t * 31) * 0.026).toArray()), 0.0065, col, 'paint', n * 1.4);
}
function motoLamps(k: Kit, brake: (p: Pen) => void, turn: (p: Pen, s: number) => void): void {
  k.lamp('rem', 'bodi', brake); k.lamp('seinL', 'bodi', (p) => turn(p, 1)); k.lamp('seinR', 'bodi', (p) => turn(p, -1));
}
/** motor sport: tangki berotot, fairing runcing bermata ganda, buntut terangkat */
function sport(k: Kit, col: string): void {
  const r = 0.32, { body, bar, slide, front, swing, rear } = motoNodes(k, r);
  wheel(front, 0, r, AXLE, r, 0.13, { rim: 0.72, spokes: 6, thin: true, col: '#d9dce0' }); wheel(rear, 0, r, -AXLE, r, 0.17, { rim: 0.72, spokes: 6, thin: true, col: '#d9dce0' });
  for (const s of [-1, 1]) {
    front.cyl(s * 0.075, r, AXLE, 0.135, 0.006, 'x', '#a5abb2', 'steel'); front.ring(s * 0.08, r, AXLE, 0.085, 0.008, D, 'steel', { ry: Math.PI / 2 });
    slide.tube([[s * 0.105, r - 0.01, AXLE + 0.003], [s * 0.105, 0.6, 0.58]], 0.019, CHROME, 'chrome'); bar.tube([[s * 0.105, 0.52, 0.609], [s * 0.105, 0.98, 0.44]], 0.028, '#c9962b', 'gold');
    slide.box(s * 0.092, r + 0.075, AXLE - 0.105, 0.035, 0.11, 0.055, '#c62f2f', 'paint', 0.014);
  }
  slide.cyl(0, r, AXLE, 0.016, 0.25, 'x', M, 'steel');
  slide.flow(steps(0.55, 2.35, 6).map((t, i) => [[0, r + Math.sin(t) * (r + 0.04), AXLE + Math.cos(t) * (r + 0.04)], 0.07 + 0.015 * Math.sin((i / 6) * Math.PI), 0.014]), col, 'paint', { up: (i) => { const t = 0.55 + (1.8 * THREE.MathUtils.clamp(i - 3, 0, 6)) / 6; return [0, Math.sin(t), Math.cos(t)]; } });
  bar.box(0, 0.99, 0.43, 0.25, 0.03, 0.09, D, 'steel', 0.012, { rx: RAKE });
  controls(bar, D, col, 1.05);
  // rangka teralis + mesin
  for (const s of [-1, 1]) {
    body.tube([[s * 0.05, 0.86, 0.4], [s * 0.14, 0.7, 0.18], [s * 0.15, 0.52, -0.12], [s * 0.1, 0.36, -0.16]], 0.02, '#8d1b22', 'paint');
    body.tube([[s * 0.05, 0.72, 0.44], [s * 0.13, 0.56, 0.2], [s * 0.15, 0.6, -0.08]], 0.014, '#8d1b22', 'paint');
    body.tube([[s * 0.14, 0.66, 0.1], [s * 0.14, 0.52, 0.02]], 0.012, '#8d1b22', 'paint');
    body.box(s * 0.165, 0.36, -0.2, 0.09, 0.02, 0.035, M, 'steel', 0.006);
  }
  body.box(0, 0.42, 0.06, 0.24, 0.22, 0.34, '#3b3e46', 'steel', 0.05); body.box(0, 0.6, 0.17, 0.17, 0.2, 0.17, '#6d717a', 'steel', 0.02, { rx: 0.35 });
  for (let i = 0; i < 6; i++) body.box(0, 0.53 + i * 0.028, 0.16 + i * 0.01, 0.21, 0.009, 0.19, '#8f949c', 'steel', 0.003, { rx: 0.35 });
  for (const s of [-1, 1]) { body.cyl(s * 0.128, 0.41, 0.0, 0.085, 0.03, 'x', '#565a63', 'steel'); body.cyl(s * 0.146, 0.41, 0.0, 0.05, 0.012, 'x', '#c9962b', 'gold'); }
  body.box(0, 0.58, 0.385, 0.2, 0.24, 0.035, '#24262c', 'steel', 0.008, { rx: -0.2 });
  // tangki
  body.flow([[[0, 0.76, 0.34], 0.07, 0.06], [[0, 0.83, 0.24], 0.135, 0.095], [[0, 0.84, 0.1], 0.155, 0.1], [[0, 0.79, -0.05], 0.115, 0.075], [[0, 0.745, -0.16], 0.075, 0.045]], col, 'paint', { pow: 2.5 });
  body.flow([[[0, 0.935, 0.2], 0.035, 0.008], [[0, 0.944, 0.1], 0.04, 0.008], [[0, 0.88, -0.05], 0.03, 0.008]], '#f2f4f7', 'paint'); body.cyl(0, 0.944, 0.17, 0.034, 0.014, 'y', CHROME, 'chrome');
  // fairing
  body.flow([[[0, 0.82, 0.38], 0.15, 0.09], [[0, 0.85, 0.52], 0.18, 0.105], [[0, 0.82, 0.68], 0.14, 0.085], [[0, 0.77, 0.83], 0.05, 0.04]], col, 'paint', { pow: 2.3 });
  body.flow([[[0, 0.735, 0.5], 0.11, 0.03], [[0, 0.735, 0.7], 0.09, 0.035], [[0, 0.74, 0.82], 0.04, 0.022]], D, 'plastic');
  for (const s of [-1, 1]) {
    body.flow([[[s * 0.15, 0.78, 0.5], 0.02, 0.09], [[s * 0.185, 0.64, 0.36], 0.018, 0.13], [[s * 0.18, 0.48, 0.2], 0.016, 0.12], [[s * 0.15, 0.35, -0.02], 0.014, 0.05]], col, 'paint', { up: [0, 0.75, 0.66], pow: 2.4 });
    body.flow([[[s * 0.203, 0.64, 0.4], 0.006, 0.022], [[s * 0.2, 0.52, 0.26], 0.006, 0.03], [[s * 0.172, 0.4, 0.06], 0.006, 0.014]], '#f2f4f7', 'paint', { up: [0, 0.75, 0.66] });
    body.ball(s * 0.078, 0.822, 0.735, 0.05, 0.02, 0.055, D, 'glass', { ry: s * 0.45, rx: 0.25, rz: s * 0.25 }); body.ball(s * 0.078, 0.822, 0.752, 0.038, 0.013, 0.047, LENS, 'lamp', { ry: s * 0.45, rx: 0.25, rz: s * 0.25 });
    body.ball(s * 0.2, 0.72, 0.52, 0.018, 0.014, 0.034, AMBER, 'lamp');
    body.ball(s * 0.075, 0.82, -0.93, 0.024, 0.014, 0.04, AMBER, 'lamp');
    // buntut
    body.flow([[[s * 0.1, 0.68, -0.12], 0.02, 0.04], [[s * 0.13, 0.7, -0.4], 0.022, 0.075], [[s * 0.105, 0.78, -0.75], 0.02, 0.06], [[s * 0.05, 0.86, -1.0], 0.014, 0.03]], col, 'paint');
  }
  const shield = new Hull({ z: [0.36, 0.7], top: [[0.36, 1.16], [0.5, 1.06], [0.7, 0.87]], half: [[0.36, 0.13], [0.5, 0.155], [0.7, 0.1]], bot: 0.84, r: 0.09, crown: 0.02, round: [0.001, 0.001], inset: 0 });
  k.glass('bodi', shield.patch(steps(0.36, 0.7, 12), steps(-0.72, 0.72, 12)));
  body.flow([[[0, 0.7, -0.1], 0.1, 0.04], [[0, 0.72, -0.4], 0.12, 0.05], [[0, 0.79, -0.75], 0.09, 0.045], [[0, 0.87, -1.02], 0.045, 0.024]], '#24262c', 'plastic');
  body.flow([[[0, 0.785, -0.14], 0.07, 0.035], [[0, 0.785, -0.3], 0.13, 0.04], [[0, 0.79, -0.5], 0.135, 0.045]], '#202127', 'leather', { pow: 3 });
  body.flow([[[0, 0.83, -0.58], 0.11, 0.035], [[0, 0.868, -0.74], 0.1, 0.034], [[0, 0.9, -0.9], 0.065, 0.024]], '#202127', 'leather', { pow: 3 });
  body.ball(0, 0.872, -1.02, 0.048, 0.02, 0.028, RED, 'lamp');
  body.tube([[0, 0.8, -0.95], [0, 0.66, -1.04], [0, 0.56, -1.05]], 0.016, D, 'plastic'); plate(body, 0, 0.56, -1.06, 0.18, 0.3);
  // lengan ayun, rantai, peredam, knalpot
  for (const s of [-1, 1]) swing.flow([[[s * 0.09, 0.37, -0.14], 0.022, 0.045], [[s * 0.115, 0.37, -0.42], 0.018, 0.034], [[s * 0.115, r, -AXLE - 0.05], 0.016, 0.03]], '#c3c8ce', 'steel', { pow: 3.4 });
  swing.box(0, 0.37, -0.3, 0.2, 0.05, 0.05, '#c3c8ce', 'steel', 0.015); swing.cyl(0, r, -AXLE, 0.014, 0.29, 'x', M, 'steel');
  for (const y of [0.05, -0.05]) swing.tube([[0.14, 0.375 + y * 0.6, -0.12], [0.14, r + y * 1.5, -AXLE]], 0.008, '#3a3d44', 'steel');
  rear.ring(0.14, r, -AXLE, 0.075, 0.008, '#c9962b', 'gold', { ry: Math.PI / 2 });
  spring(body, 0, 0.42, -0.24, 0, 0.68, -0.36, '#e0b22e');
  body.tube([[-0.05, 0.56, 0.27], [-0.07, 0.4, 0.33], [-0.09, 0.27, 0.2], [-0.12, 0.26, -0.08], [-0.15, 0.32, -0.3]], 0.022, '#a98b6a', 'steel');
  body.flow([[[-0.165, 0.35, -0.34], 0.036, 0.04], [[-0.185, 0.45, -0.58], 0.05, 0.058], [[-0.19, 0.55, -0.82], 0.046, 0.054]], '#aeb4bb', 'steel', { pow: 2.3 }); body.cyl(-0.19, 0.572, -0.88, 0.028, 0.05, 'z', D, 'steel');
  body.box(0, 1.0, 0.46, 0.15, 0.08, 0.025, D, 'glass', 0.01, { rx: 0.75 });
  k.node('jarum', 'bodi', 0, 1.004, 0.445).box(0, 1.012, 0.446, 0.006, 0.045, 0.004, '#ff5a3c', 'lamp', 0.001, { rx: 0.75 });
  motoLamps(k, (p) => p.ball(0, 0.872, -1.023, 0.049, 0.021, 0.029, RED, 'lamp'), (p, s) => { p.ball(s * 0.2, 0.72, 0.52, 0.02, 0.016, 0.036, AMBER, 'lamp'); p.ball(s * 0.075, 0.82, -0.932, 0.026, 0.016, 0.042, AMBER, 'lamp'); });
}
/** pengendara motor lalu lintas: helm, jaket, sarung tangan di setang */
function rider(p: Pen, seed: number): void {
  const jacket = ['#e63946', '#2a9d8f', '#3d405b', '#f4a261', '#6d597a'][seed % 5], helmet = ['#ffd166', '#e63946', '#f6f3ea', '#118ab2'][seed % 4], up = { up: [0, 0, 1] as [number, number, number], pow: 2.4 };
  p.flow([[[0, 0.84, -0.32], 0.16, 0.12], [[0, 1.02, -0.29], 0.155, 0.11], [[0, 1.24, -0.22], 0.2, 0.12], [[0, 1.37, -0.19], 0.13, 0.09], [[0, 1.42, -0.18], 0.06, 0.06]], jacket, 'cloth', up);
  for (const s of [-1, 1]) {
    p.flow([[[s * 0.2, 1.32, -0.2], 0.065, 0.065], [[s * 0.31, 1.12, -0.1], 0.052, 0.052], [[s * 0.335, 1.12, 0.17], 0.04, 0.04]], jacket, 'cloth', { up: [0, 1, 0.3] }); p.ball(s * BAR.x, BAR.y + 0.008, BAR.z, 0.05, 0.036, 0.045, D, 'leather');
    p.flow([[[s * 0.1, 0.85, -0.3], 0.085, 0.085], [[s * 0.17, 0.79, 0.08], 0.075, 0.075], [[s * 0.16, 0.6, 0.07], 0.06, 0.062], [[s * 0.15, 0.42, -0.02], 0.045, 0.05]], '#2f4858', 'cloth', { up: [0, 0.7, 0.7] }); p.flow([[[s * 0.15, 0.4, -0.05], 0.04, 0.035], [[s * 0.155, 0.385, 0.11], 0.042, 0.028]], D, 'leather');
  }
  // helm: cangkang, pelindung dagu, kaca, dan garis tengah = potongan bola yang sama, sedikit diangkat
  const cap = (k: number, a0: number, a1: number, t0: number, t1: number, c: string, f: 'paint' | 'glass' | 'plastic') => p.geo(new THREE.SphereGeometry(1, [6, 14, 20][p.q], [3, 8, 12][p.q], Math.PI / 2 * -1 + a0, a1 - a0, t0, t1 - t0).rotateY(Math.PI), c, f, trs(0, 1.56, -0.15, 0, 0.158 * k, 0.18 * k, 0.178 * k));
  p.ball(0, 1.56, -0.15, 0.158, 0.18, 0.178, helmet, 'paint'); cap(1.03, -1.25, 1.25, 1.12, 1.9, D, 'plastic'); cap(1.045, -1.12, 1.12, 1.2, 1.8, '#1b2a38', 'glass'); cap(1.06, -0.95, 0.95, 1.9, 2.55, helmet, 'paint'); cap(1.015, -0.16, 0.16, 0.05, 1.1, '#f6f3ea', 'paint');
  for (const s of [-1, 1]) p.ball(s * 0.185, 1.31, -0.2, 0.08, 0.08, 0.08, jacket, 'cloth');
}

// ================================================================ MOBIL
/** simpul mobil: bodi memantul di atas empat roda; roda depan membelok lalu berputar */
function carNodes(k: Kit, x: number, z: number, r: number, w: number, o: WheelLook) {
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R'; k.node('belok' + n, '', s * x, r, z);
    wheel(k.node('rodaF' + n, 'belok' + n), s * x, r, z, r, w, { ...o, out: s });
    k.pen('belok' + n).box(s * (x - w * 0.55), r + 0.06, z - r * 0.36, 0.05, r * 0.4, r * 0.28, '#c62f2f', 'paint', 0.015); // kaliper
  }
  const rear = k.node('rodaR', '', 0, r, -z);
  for (const s of [1, -1]) wheel(rear, s * x, r, -z, r, w, { ...o, out: s });
  rear.cyl(0, r, -z, 0.035, x * 2 - w, 'x', '#2e3036', 'steel');
  return k.node('bodi');
}
interface CarLamps { head: [number, number, number]; tail: [number, number, number]; size: [number, number]; round?: boolean }
/** kontur lampu, plat nomor, lampu rem & sein */
function carLamps(k: Kit, p: Pen, l: CarLamps): void {
  const [w, h] = l.size, turn = (q: Pen, s: number, e = 0) => { q.ball(s * (l.head[0] + w * (l.round ? 0.2 : 0.8)), l.head[1] - h * (l.round ? 1.75 : 0.1), l.head[2] - (l.round ? 0.03 : 0.075), 0.055 + e, 0.03 + e, 0.05 + e, AMBER, 'lamp'); q.ball(s * (l.tail[0] + (l.round ? 0 : w * 0.45)), l.tail[1] - (l.round ? h * 1.5 : 0), l.tail[2] + 0.02, 0.055 + e, 0.045 + e, 0.05 + e, AMBER, 'lamp'); };
  const tail = (q: Pen, s: number, e = 0) => q.ball(s * l.tail[0], l.tail[1], l.tail[2], w * (l.round ? 0.75 : 1) + e, h * (l.round ? 0.75 : 1) + e, 0.05 + e, RED, 'lamp');
  for (const s of [-1, 1]) {
    if (l.round) { p.ring(s * l.head[0], l.head[1], l.head[2] + 0.01, w, 0.016, CHROME, 'chrome'); p.ball(s * l.head[0], l.head[1], l.head[2], w, h, 0.055, LENS, 'lamp'); p.ring(s * l.tail[0], l.tail[1], l.tail[2], w * 0.78, 0.012, CHROME, 'chrome'); }
    else { p.ball(s * l.head[0], l.head[1], l.head[2], w, h, 0.09, '#20262c', 'glass', { ry: s * 0.35 }); p.ball(s * (l.head[0] - w * 0.25), l.head[1], l.head[2] + 0.02, w * 0.5, h * 0.72, 0.085, LENS, 'lamp', { ry: s * 0.35 }); }
    turn(p, s); tail(p, s);
  }
  k.lamp('rem', 'bodi', (q) => { tail(q, 1, 0.004); tail(q, -1, 0.004); }); k.lamp('seinL', 'bodi', (q) => turn(q, 1, 0.004)); k.lamp('seinR', 'bodi', (q) => turn(q, -1, 0.004));
}
/** bibir lengkung roda + rongga gelap di dalamnya */
function arches(p: Pen, h: Hull, x: (z: number) => number, list: [number, number, number][], t: number, col: string, fin: 'paint' | 'plastic', w: number): void {
  for (const [z, y, r] of list) {
    const lo = typeof h.s.bot === 'number' ? h.s.bot : y, a0 = Math.asin(THREE.MathUtils.clamp((lo - y) / r, -1, 1));
    for (const s of [-1, 1]) p.tube(steps(a0, Math.PI - a0, 12).map((a) => { const Z = z + Math.cos(a) * r; return [s * x(Z), y + Math.sin(a) * r, Z]; }), t, col, fin, 14);
    const n = [6, 12, 20][p.q]; // rongga
    p.geo(new THREE.CylinderGeometry(r * 1.01, r * 1.01, w, n, 1, true, 0, Math.PI).scale(-1, 1, 1), '#0e0f12', 'rubber', new THREE.Matrix4().makeTranslation(0, y, z).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
  }
}
const mirror = (p: Pen, x: number, y: number, z: number, col: string, fin: 'paint' | 'chrome' = 'paint') => { const s = Math.sign(x); p.tube([[x - s * 0.1, y - 0.05, z], [x - s * 0.02, y - 0.01, z]], 0.014, D, 'plastic', 3); p.ball(x + s * 0.03, y + 0.02, z, 0.075, 0.055, 0.05, col, fin); p.ball(x + s * 0.03, y + 0.02, z - 0.014, 0.064, 0.045, 0.043, '#cfdde6', 'chrome'); };

/** mobil kota (hatchback), taksi (sedan), dan angkot (minibus) untuk lalu lintas & tempat parkir */
function cityCar(k: Kit, kind: Exclude<Kind, 'moto'>, col: string): void {
  const van = kind === 'angkot', taxi = kind === 'taxi', { q } = k, r = van ? 0.3 : 0.31, zw = van ? 1.3 : 1.2, L = van ? 2.1 : 1.95, xw = 0.75, R = r + 0.065, ar: [number, number, number][] = [[zw, r, R], [-zw, r, R]];
  const p = carNodes(k, xw, zw, r, 0.2, { spokes: van ? 8 : 5, rim: van ? 0.6 : 0.68, col: van ? '#e8e8e4' : '#c3c8ce' });
  const spec: HullSpec = van
    ? { z: [-L, L], bot: 0.24, arches: ar, half: [[-L, 0.82], [-1.7, 0.86], [1.2, 0.86], [1.8, 0.84], [L, 0.79]], top: [[-L, 1.8], [-1.9, 1.88], [-1, 1.93], [0.7, 1.93], [1.08, 1.86], [1.3, 1.67], [1.7, 1.13], [1.88, 1.02], [L, 0.88]], r: 0.13, crown: 0.045, barrel: 0.035, lean: 0.075, crease: [0.78, 0.016], round: [0.12, 0.16], inset: 0.1 }
    : { z: [-L, L], bot: 0.21, arches: ar, half: [[-L, 0.8], [-1.4, 0.87], [0, 0.865], [1.3, 0.87], [L, 0.78]], top: taxi ? [[-L, 0.86], [-1.75, 0.95], [-1.2, 0.97], [0.6, 0.93], [1, 0.89], [1.5, 0.82], [L, 0.7]] : [[-L, 0.9], [-1.7, 0.95], [-0.9, 0.96], [0.6, 0.93], [1, 0.89], [1.5, 0.8], [L, 0.67]], r: 0.1, crown: 0.035, barrel: 0.05, crease: [0.7, 0.022], round: [0.16, 0.24], inset: 0.13 };
  const h = new Hull(spec), zs = h.cuts([12, 26, 40][q], -L, L, q), v = vAll(q), edge = (z: number) => Math.abs(h.point(z, 1).x);
  p.geo(h.patch(zs, v), col, 'paint'); p.geo(h.cap(true), col, 'paint'); p.geo(h.cap(false), col, 'paint');
  p.box(0, 0.3, 0, 1.3, 0.2, L * 2 - 0.3, '#121317', 'plastic', 0.02); p.box(0, 0.24, 0, 1.6, 0.08, zw * 2 - R * 2 - 0.04, '#121317', 'plastic', 0.02);
  arches(p, h, (z) => edge(z) + 0.002, ar, 0.02, q ? col : D, 'paint', 1.66);
  // sudut bawah gelap: bemper & sill
  for (const s of [-1, 1]) p.geo(h.side(s, h.cuts(8, -zw + R + 0.02, zw - R - 0.02, 0), spec.bot as number, 0.31, 0.008, 1), D, 'plastic');
  for (const e of [1, -1]) { p.box(0, 0.3, e * (L - 0.05), 1.42, 0.15, 0.16, D, 'plastic', 0.06); p.box(0, 0.37, e * (L - 0.015), 0.5, 0.012, 0.13, M, 'chrome', 0.005); plate(p, 0, e > 0 ? 0.4 : 0.52, e * (L + 0.018), 0.34); }
  p.box(0, van ? 0.62 : 0.56, L - 0.02, van ? 0.9 : 0.78, 0.09, 0.05, D, 'plastic', 0.03);
  for (const y of [-0.02, 0.018]) p.box(0, (van ? 0.62 : 0.56) + y, L + 0.006, van ? 0.84 : 0.72, 0.008, 0.02, M, 'chrome', 0.003);
  carLamps(k, p, { head: [0.56, van ? 0.66 : 0.6, L - 0.06], tail: [0.6, van ? 0.72 : 0.72, -L + 0.03], size: [0.14, van ? 0.075 : 0.06] });
  const seam = (z: number, y0: number, y1: number) => { for (const s of [-1, 1]) p.geo(h.side(s, [z - 0.006, z + 0.006], y0, y1, 0.0035, 4), '#141519', 'plastic'); };
  const handle = (z: number, y: number) => { for (const s of [-1, 1]) p.box(s * (Math.abs(h.point(z, h.vy(z, y)).x) + 0.012), y, z, 0.022, 0.026, 0.13, CHROME, 'chrome', 0.01); };
  if (van) {
    const win = (a: number, b: number, y0: number, y1: number) => { for (const s of [-1, 1]) { p.geo(h.side(s, h.cuts(5, a - 0.03, b + 0.03, 0), y0 - 0.03, y1 + 0.03, 0.004, 3), D, 'plastic'); p.geo(h.side(s, h.cuts(5, a, b, 0), y0, y1, 0.008, 3), GLASS, 'glass'); } };
    win(-1.86, -1.02, 1.12, 1.6); win(-0.94, -0.06, 1.12, 1.6); win(0.1, 0.92, 1.1, 1.6);
    const ws = steps(1.17, 1.67, 8); p.geo(h.patch(steps(1.13, 1.71, 8), (z) => steps(-h.vx(z, 0.7), h.vx(z, 0.7), 8), 0.004), D, 'plastic'); p.geo(h.patch(ws, (z) => steps(-h.vx(z, 0.66), h.vx(z, 0.66), 8), 0.009), GLASS, 'glass');
    p.box(0, 1.36, -L + 0.01, 1.25, 0.46, 0.05, D, 'plastic', 0.03, { rx: 0.03 }); p.box(0, 1.36, -L - 0.004, 1.16, 0.38, 0.05, GLASS, 'glass', 0.03, { rx: 0.03 });
    for (const s of [-1, 1]) { const a = h.side(s, h.cuts(12, -L + 0.12, L - 0.15, 0), 0.87, 0.99, 0.005, 2); p.geo(a, '#f6f3ea', 'paint'); p.geo(h.side(s, h.cuts(12, -L + 0.12, L - 0.15, 0), 0.82, 0.85, 0.005, 1), '#ffd166', 'paint'); }
    seam(1.0, 0.36, 1.66); seam(0.02, 0.33, 1.66); seam(-0.98, 0.45, 1.66); handle(0.14, 0.93); handle(-0.14, 0.93);
    p.box(0.72, 1.74, -0.5, 0.03, 0.035, 1.1, M, 'steel', 0.01); p.box(0, 2.0, 0.75, 0.62, 0.14, 0.1, '#f6f3ea', 'plastic', 0.03); p.box(0, 2.0, 0.803, 0.5, 0.07, 0.01, '#1d3557', 'matte', 0.004);
    for (const s of [-1, 1]) { mirror(p, s * 0.93, 1.2, 1.28, D); p.tube([[s * 0.55, 1.99, 0.4], [s * 0.55, 2.02, -0.4], [s * 0.55, 1.99, -1.4]], 0.016, M, 'steel'); }
    for (const z of [0.3, -0.45, -1.2]) p.tube([[-0.58, 2.0, z], [0, 2.045, z], [0.58, 2.0, z]], 0.012, M, 'steel');
    for (const s of [-1, 1]) wiper(p, h, s * 0.12 - 0.12, 1.69);
    return;
  }
  // kabin: kubah kaca gelap, lalu atap & pilar dicat
  const zc: [number, number] = taxi ? [-1.52, 1.08] : [-1.9, 1.12];
  const c = new Hull({ z: zc, bot: taxi ? 0.93 : 0.91, half: [[zc[0], 0.74], [-0.9, 0.815], [0.5, 0.815], [zc[1], 0.76]], r: 0.1, crown: 0.03, lean: 0.3, barrel: 0.01, round: [0.001, 0.001], inset: 0,
    top: taxi ? [[-1.52, 0.955], [-1.05, 1.3], [-0.72, 1.45], [-0.1, 1.49], [0.3, 1.43], [0.75, 1.13], [1.08, 0.91]] : [[-1.9, 0.94], [-1.76, 1.2], [-1.5, 1.45], [-0.9, 1.52], [-0.1, 1.52], [0.33, 1.44], [0.78, 1.12], [1.12, 0.9]] });
  const cz = c.cuts([10, 24, 36][q], zc[0], zc[1], 0), roof: [number, number] = taxi ? [-0.78, 0.27] : [-1.5, 0.3];
  p.geo(c.patch(cz, v), GLASS, 'glass'); p.geo(c.patch(c.cuts(q ? 14 : 5, roof[0], roof[1], 0), v.filter((a) => Math.abs(a) <= 0.7), 0.007), col, 'paint');
  for (const s of [-1, 1]) {
    p.geo(c.patch(cz, steps(s * 0.44, s * 0.76, q ? 5 : 2), 0.006), col, 'paint');
    p.geo(c.side(s, steps(-0.36, -0.26, 1), 0.9, 1.4, 0.005, 3), D, 'plastic');
    p.geo(c.side(s, taxi ? steps(-1.5, -0.98, 5) : steps(-1.89, -1.32, 6), 0.9, (z) => c.point(z, 0.7).y, 0.007, 3), col, 'paint');
    p.geo(h.side(s, h.cuts(8, taxi ? -1.4 : -1.75, 1.0, 0), (z) => h.point(z, 0.7).y - 0.02, (z) => h.point(z, 0.7).y + 0.0, 0.006, 1), CHROME, 'chrome');
    mirror(p, s * 0.92, 1.02, 0.68, col);
  }
  seam(0.72, 0.36, 0.84); seam(-0.31, 0.33, 0.86); if (taxi) seam(-0.92, 0.6, 0.86); handle(-0.18, 0.79); handle(-0.78, 0.79);
  for (const s of [-1, 1]) wiper(p, c, s * 0.1 - 0.14, 1.04);
  for (const s of [-1, 1]) p.geo(h.patch(steps(1.1, L - 0.26, 5), (z) => [h.vx(z, s * 0.42), h.vx(z, s * 0.44)], 0.003), D, 'plastic'); // garis kap mesin
  p.flow([[[0, 1.53, -0.72], 0.008, 0.008], [[0, 1.6, -0.86], 0.006, 0.02]], D, 'plastic');
  if (taxi) {
    p.box(0, 1.52, -0.2, 0.2, 0.05, 0.12, D, 'plastic', 0.02); p.box(0, 1.6, -0.2, 0.56, 0.16, 0.2, '#fff6df', 'lamp', 0.05); for (const e of [1, -1]) p.box(0, 1.6, -0.2 + e * 0.102, 0.4, 0.07, 0.006, D, 'matte', 0.003);
    const n = 20; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const z = -0.8 + (i * 1.6) / n; p.geo(h.side(s, [z, z + 1.6 / n], i % 2 ? 0.5 : 0.55, i % 2 ? 0.55 : 0.6, 0.005, 1), D, 'matte'); }
  } else { p.flow([[[-0.52, 1.455, -1.6], 0.09, 0.014], [[0, 1.49, -1.62], 0.1, 0.014], [[0.52, 1.455, -1.6], 0.09, 0.014]], col, 'paint'); p.box(-0.45, 0.24, -L + 0.02, 0.07, 0.05, 0.16, CHROME, 'chrome', 0.02); }
}
function wiper(p: Pen, h: Hull, x: number, z: number): void { const at = (X: number, Z: number): [number, number, number] => { const a = h.point(Z, h.vx(Z, X)); return [a.x, a.y + 0.016, a.z + 0.012]; }; p.tube([at(x, z), at(x + 0.3, z - 0.07)], 0.007, D, 'plastic', 3); }

/** isi kabin terbuka: lantai, dasbor, setir (berputar), jok, tuas, spion tengah */
function cockpit(k: Kit, p: Pen, y0: number, seat: string, trim: string): void {
  p.box(0, y0 + 0.05, -0.35, 1.5, 0.08, 2.5, '#25262c', 'cloth', 0.02);
  p.flow([[[-0.7, y0 + 0.48, 0.5], 0.14, 0.09], [[-0.4, y0 + 0.5, 0.48], 0.15, 0.115], [[0, y0 + 0.47, 0.5], 0.14, 0.1], [[0.7, y0 + 0.48, 0.5], 0.14, 0.09]], '#24252b', 'leather', { pow: 3 });
  p.flow([[[-0.68, y0 + 0.4, 0.375], 0.014, 0.03], [[0.68, y0 + 0.4, 0.375], 0.014, 0.03]], trim, 'chrome');
  for (const x of [-0.47, -0.33]) { p.cyl(x, y0 + 0.53, 0.35, 0.055, 0.03, 'z', D, 'glass'); p.ring(x, y0 + 0.53, 0.334, 0.055, 0.006, CHROME, 'chrome'); }
  k.node('jarum', 'bodi', -0.47, y0 + 0.53, 0.33).box(-0.47, y0 + 0.548, 0.33, 0.006, 0.045, 0.005, '#ff5a3c', 'lamp', 0.001);
  p.box(0.05, y0 + 0.44, 0.355, 0.2, 0.12, 0.02, '#1a3440', 'glass', 0.01); p.box(0, y0 + 0.17, -0.25, 0.2, 0.2, 0.9, '#2b2c33', 'leather', 0.05);
  p.tube([[0, y0 + 0.26, 0.02], [-0.01, y0 + 0.4, -0.02]], 0.01, CHROME, 'chrome'); p.ball(-0.01, y0 + 0.42, -0.025, 0.026, 0.028, 0.026, D, 'leather');
  const chair = (x: number, z: number, y: number, h: number) => {
    p.flow([[[x, y, z - 0.24], 0.24, 0.075], [[x, y - 0.005, z], 0.25, 0.085], [[x, y + 0.01, z + 0.22], 0.235, 0.075]], seat, 'leather', { pow: 3.6 });
    p.flow([[[x, y + 0.05, z - 0.28], 0.23, 0.07], [[x, y + 0.05 + h * 0.5, z - 0.33], 0.245, 0.075], [[x, y + 0.05 + h, z - 0.39], 0.2, 0.06]], seat, 'leather', { up: [0, 0, 1], pow: 3.2 });
    for (const s of [-0.1, 0, 0.1]) p.box(x + s, y + 0.082, z, 0.008, 0.012, 0.4, trim, 'leather', 0.003);
    for (const s of [-1, 1]) p.flow([[[x + s * 0.235, y + 0.04, z - 0.2], 0.035, 0.06], [[x + s * 0.24, y + 0.03, z + 0.15], 0.03, 0.05]], seat, 'leather');
  };
  for (const s of [-1, 1]) { chair(s * 0.4, -0.45, y0 + 0.215, 0.46); chair(s * 0.38, -1.27, y0 + 0.255, 0.4); p.flow([[[s * 0.4 - 0.05, y0 + 0.83, -0.865], 0.03, 0.05], [[s * 0.4 + 0.05, y0 + 0.83, -0.865], 0.03, 0.05]], seat, 'leather', { up: [0, 1, 0] }); }
  // setir: berputar pada batangnya
  const w = k.node('setir', 'bodi', WHEEL.x, y0 + WHEEL.y, WHEEL.z, WHEEL.tilt), c = new THREE.Vector3(WHEEL.x, y0 + WHEEL.y, WHEEL.z), ax = new THREE.Vector3(0, Math.cos(WHEEL.tilt), Math.sin(WHEEL.tilt)), up = new THREE.Vector3(0, -Math.sin(WHEEL.tilt), Math.cos(WHEEL.tilt));
  w.ring(c.x, c.y, c.z, WHEEL.r, 0.017, D, 'leather', { rx: WHEEL.tilt + Math.PI / 2 });
  for (const a of [0, 2.2, -2.2]) { const e = c.clone().addScaledVector(new THREE.Vector3(1, 0, 0), Math.sin(a) * WHEEL.r).addScaledVector(up, -Math.cos(a) * WHEEL.r); w.tube([c.clone().addScaledVector(ax, -0.02).toArray(), e.toArray()], 0.012, CHROME, 'steel', 3); }
  w.ball(c.x, c.y, c.z, 0.05, 0.05, 0.03, trim, 'chrome', { rx: WHEEL.tilt + Math.PI / 2 });
  p.tube([c.clone().addScaledVector(ax, -0.03).toArray(), c.clone().addScaledVector(ax, -0.36).toArray()], 0.024, D, 'plastic');
}
/** pintu di simpul berengsel depan: kulit luar + lapisan dalam + gagang */
function doors(k: Kit, h: Hull, z0: number, z1: number, y0: number, col: string, inner: string, hd: (p: Pen, s: number, x: number) => void): void {
  for (const s of [1, -1]) {
    const x = Math.abs(h.point(z1, h.vy(z1, y0 + 0.3)).x), n = 'pintu' + (s > 0 ? 'L' : 'R'), p = k.node(n, 'bodi', s * x, y0 + 0.3, z1);
    p.geo(h.patch(h.cuts(9, z0 + 0.006, z1 - 0.006, 0), [0.52, 0.58, 0.64, 0.7, 0.76, 0.82, 0.88, 0.94, 1].map((v) => v * s)), col, 'paint');
    const mid = (z0 + z1) / 2, top = h.point(mid, 0.55).y;
    p.box(s * (x - 0.085), (y0 + 0.06 + top) / 2, mid, 0.06, top - y0 - 0.08, z1 - z0 - 0.02, inner, 'leather', 0.025); p.box(s * (x - 0.13), y0 + 0.36, mid, 0.05, 0.05, 0.4, '#24252b', 'leather', 0.02); p.box(s * (x - 0.118), y0 + 0.46, mid + 0.2, 0.02, 0.02, 0.1, CHROME, 'chrome', 0.008);
    hd(p, s, x);
  }
}
/** roadster retro: moncong panjang, spatbor membulat, bingkai kaca krom, garis balap */
function cabrio(k: Kit, col: string): void {
  const y0 = 0.26, r = 0.32, zw = 1.22, R = 0.385, ar: [number, number, number][] = [[zw, r, R], [-zw, r, R]], { q } = k, p = carNodes(k, 0.75, zw, r, 0.2, { rim: 0.7, spokes: 8, col: '#dfe3e8', fin: 'chrome' });
  const h = new Hull({ z: [-1.95, 1.95], bot: 0.2, arches: ar, half: [[-1.95, 0.7], [-1.6, 0.81], [-1.2, 0.86], [0, 0.815], [1.2, 0.86], [1.6, 0.8], [1.95, 0.66]], top: [[-1.95, 0.72], [-1.65, 0.85], [-1.15, 0.905], [-0.4, 0.85], [0.4, 0.87], [1, 0.88], [1.5, 0.81], [1.95, 0.64]], r: 0.17, crown: 0.05, barrel: 0.06, crease: [0.6, 0.02], round: [0.22, 0.26], inset: 0.17 });
  const v = vAll(q), n = [10, 18, 30][q], z = { hood: 0.56, deck: -1.68, d0: -0.42, d1: 0.5 }, sideV = v.filter((a) => a >= 0.52), low = [0.52, ...sideV];
  p.geo(h.patch(h.cuts(n, z.hood, 1.95, q), v), col, 'paint'); p.geo(h.patch(h.cuts(5, -1.95, z.deck, q), v), col, 'paint'); p.geo(h.cap(true), col, 'paint'); p.geo(h.cap(false), col, 'paint');
  for (const s of [-1, 1]) for (const [a, b] of [[z.deck, z.d0], [z.d1, z.hood]]) p.geo(h.patch(h.cuts(b - a > 0.3 ? n : 2, a, b, q), [...new Set(low)].map((x) => x * s)), col, 'paint');
  for (const s of [-1, 1]) { p.box(s * 0.7, 0.6, -1.05, 0.08, 0.46, 1.24, TAN, 'leather', 0.03); }
  p.box(0, 0.3, 0, 1.3, 0.16, 3.4, '#121317', 'plastic', 0.02); p.box(0, 0.24, 0, 1.52, 0.07, zw * 2 - R * 2 - 0.04, '#121317', 'plastic', 0.02);
  arches(p, h, (c) => Math.abs(h.point(c, 1).x) + 0.002, ar, 0.018, col, 'paint', 1.6);
  for (const s of [-1, 1]) p.geo(h.side(s, h.cuts(8, -zw + R + 0.02, zw - R - 0.02, 0), 0.2, 0.255, 0.012, 1), CHROME, 'chrome');
  doors(k, h, z.d0, z.d1, y0, col, TAN, (d, s, x) => { d.box(s * (x + 0.016), 0.74, z.d0 + 0.13, 0.022, 0.024, 0.13, CHROME, 'chrome', 0.01); d.tube([[s * (x - 0.05), 0.86, 0.36], [s * (x + 0.02), 0.95, 0.36]], 0.009, CHROME, 'chrome', 3); d.cyl(s * (x + 0.045), 0.985, 0.36, 0.062, 0.035, 'z', CHROME, 'chrome'); d.cyl(s * (x + 0.045), 0.985, 0.341, 0.053, 0.008, 'z', '#cfdde6', 'chrome'); });
  // garis balap
  for (const s of [-1, 1]) for (const [a, b] of [[z.hood + 0.02, 1.9], [-1.9, z.deck]]) p.geo(h.patch(h.cuts(12, a, b, 0), (c) => steps(h.vx(c, s * 0.07), h.vx(c, s * 0.2), 2), 0.004), '#f6f3ea', 'paint');
  // gril, bemper, lampu
  p.flow([[[-0.3, 0.44, 1.93], 0.04, 0.075], [[0, 0.44, 1.96], 0.045, 0.085], [[0.3, 0.44, 1.93], 0.04, 0.075]], '#15161a', 'plastic', { up: [0, 1, 0] });
  for (const y of [0.4, 0.44, 0.48]) p.tube([[-0.32, y, 1.955], [0, y, 1.99], [0.32, y, 1.955]], 0.007, CHROME, 'chrome');
  for (const e of [1, -1]) { const b = e > 0 ? 1.98 : -2.0; p.flow([[[-0.78, 0.33, b - e * 0.24], 0.026, 0.04], [[-0.6, 0.33, b - e * 0.06], 0.026, 0.045], [[0, 0.33, b + e * 0.03], 0.026, 0.045], [[0.6, 0.33, b - e * 0.06], 0.026, 0.045], [[0.78, 0.33, b - e * 0.24], 0.026, 0.04]], CHROME, 'chrome', { up: [0, 1, 0] }); for (const s of [-1, 1]) p.flow([[[s * 0.34, 0.26, b + e * 0.03], 0.03, 0.03], [[s * 0.34, 0.41, b + e * 0.03], 0.03, 0.03]], CHROME, 'chrome', { up: [0, 0, 1] }); plate(p, 0, e > 0 ? 0.3 : 0.5, b + e * (e > 0 ? 0.07 : 0.0), 0.32); }
  carLamps(k, p, { head: [0.56, 0.62, 1.83], tail: [0.56, 0.62, -1.9], size: [0.105, 0.105], round: true });
  for (const s of [-1, 1]) p.cyl(s * 0.42, 0.22, -1.96, 0.035, 0.16, 'z', CHROME, 'chrome');
  cockpit(k, p, y0, TAN, '#d9b36a');
  p.flow([[[-0.7, 0.86, -1.64], 0.07, 0.05], [[-0.4, 0.92, -1.68], 0.1, 0.07], [[0.4, 0.92, -1.68], 0.1, 0.07], [[0.7, 0.86, -1.64], 0.07, 0.05]], '#2a2320', 'cloth', { up: [0, 1, 0] }); // atap kain terlipat
  windshield(k, p, 0.7, 0.86, 0.7, 0.62, 1.3, 0.42, CHROME, 'chrome');
}
/** kaca depan bening dalam bingkai pipa: bawah (x0, y0, z0) → atas (x1, y1, z1) */
function windshield(k: Kit, p: Pen, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: string, fin: 'chrome' | 'plastic', bow = 0.07): void {
  const at = (u: number, t: number): [number, number, number] => { const x = x0 + (x1 - x0) * t; return [u * x, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t + bow * (1 - u * u)]; }, n = 10, m = 5, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) pos.push(...at(-1 + (2 * i) / n, j / m));
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); k.glass('bodi', g);
  p.tube([at(-1, 0), at(-1, 0.5), at(-0.99, 0.93), at(-0.9, 1), at(-0.4, 1.01), at(0.4, 1.01), at(0.9, 1), at(0.99, 0.93), at(1, 0.5), at(1, 0)], 0.018, col, fin, 26); p.tube([at(-1, 0), at(-0.5, 0), at(0.5, 0), at(1, 0)], 0.02, D, 'plastic', 8);
  p.box(0, y1 - 0.07, z1 + bow - 0.03, 0.2, 0.06, 0.025, D, 'plastic', 0.012); p.box(0, y1 - 0.07, z1 + bow - 0.045, 0.18, 0.045, 0.006, '#cfdde6', 'chrome', 0.003);
  for (const u of [-0.55, 0.12]) p.tube([at(u, 0.02).map((v, i) => v + (i === 2 ? 0.02 : 0)) as [number, number, number], at(u + 0.42, 0.14).map((v, i) => v + (i === 2 ? 0.02 : 0)) as [number, number, number]], 0.007, D, 'plastic', 3);
}
/** jip: bodi kotak, spatbor lebar, gril tujuh celah, rangka guling, ban serep */
function jeep(k: Kit, col: string): void {
  const y0 = 0.42, r = 0.42, zw = 1.22, R = 0.5, ar: [number, number, number][] = [[zw, r, R], [-zw, r, R]], { q } = k, p = carNodes(k, 0.76, zw, r, 0.26, { rim: 0.56, spokes: 5, col: '#3a3d44', knob: true });
  const h = new Hull({ z: [-1.88, 0.62], bot: 0.4, arches: [ar[1]], half: [[-1.88, 0.8], [0.62, 0.8]], top: [[-1.88, 1.03], [0.62, 1.03]], r: 0.05, crown: 0.005, barrel: 0.012, crease: [0.9, 0.012], round: [0.07, 0.001], inset: 0.05 }), v = vAll(q), n = [8, 14, 22][q], d0 = -0.48, d1 = 0.5;
  const sv = [...new Set([0.52, ...v.filter((a) => a >= 0.52)])];
  p.geo(h.patch(h.cuts(4, -1.88, -1.7, q), v), col, 'paint'); p.geo(h.cap(false), col, 'paint'); p.box(0, 0.78, 0.58, 1.58, 0.46, 0.08, col, 'paint', 0.03);
  for (const s of [-1, 1]) { for (const [a, b] of [[-1.7, d0], [d1, 0.62]]) p.geo(h.patch(h.cuts(b - a > 0.3 ? n : 2, a, b, q), sv.map((x) => x * s)), col, 'paint'); p.box(s * 0.69, 0.78, -1.08, 0.1, 0.46, 1.2, '#2b2c33', 'plastic', 0.02); }
  const hood = new Hull({ z: [0.58, 1.84], bot: 0.56, half: [[0.58, 0.66], [1.84, 0.56]], top: [[0.58, 1.07], [1.4, 1.05], [1.84, 1.0]], r: 0.07, crown: 0.035, round: [0.001, 0.06], inset: 0.04 });
  p.geo(hood.patch(hood.cuts(n, 0.58, 1.84, q), v), col, 'paint'); p.geo(hood.cap(true), col, 'paint');
  p.geo(hood.patch(steps(0.75, 1.5, 8), (z) => steps(-hood.vx(z, 0.24), hood.vx(z, 0.24), 5), 0.014), col, 'paint'); for (const s of [-1, 1]) { p.box(s * 0.2, 1.085, 0.95, 0.1, 0.02, 0.2, D, 'plastic', 0.006); p.box(s * 0.62, 0.92, 1.3, 0.025, 0.1, 0.05, D, 'steel', 0.008); }
  // gril tujuh celah
  p.box(0, 0.8, 1.86, 1.16, 0.4, 0.07, col, 'paint', 0.05); for (let i = -3; i <= 3; i++) { p.box(i * 0.085, 0.81, 1.885, 0.045, 0.27, 0.03, '#0f1013', 'plastic', 0.018); }
  carLamps(k, p, { head: [0.44, 0.82, 1.885], tail: [0.68, 0.76, -1.9], size: [0.095, 0.095], round: true });
  // spatbor
  for (const s of [-1, 1]) {
    const arc = (z: number, a: number, b: number): [number, number, number][] => steps(a, b, 7).map((t) => [s * 0.78, r + Math.sin(t) * (R + 0.03), z + Math.cos(t) * (R + 0.03)]), up = (a: number, b: number) => (i: number): [number, number, number] => { const t = a + ((b - a) * THREE.MathUtils.clamp(i - 3, 0, 7)) / 7; return [0, Math.sin(t), Math.cos(t)]; };
    p.flow(arc(zw, 0.35, 2.95).map((a) => [a, 0.17, 0.026]), D, 'plastic', { up: up(0.35, 2.95), pow: 4 }); p.flow(arc(-zw, 0.2, 2.9).map((a) => [[a[0] + s * 0.03, a[1], a[2]], 0.13, 0.026]), D, 'plastic', { up: up(0.2, 2.9), pow: 4 });
    p.box(s * 0.66, 0.68, 1.15, 0.12, 0.34, 1.0, '#121317', 'plastic', 0.02);
    p.tube([[s * 0.8, 0.45, 0.62], [s * 0.88, 0.36, 0.5], [s * 0.88, 0.36, -0.5], [s * 0.8, 0.45, -0.62]], 0.034, D, 'steel'); for (const z of [-0.2, 0.2]) p.box(s * 0.88, 0.395, z, 0.05, 0.012, 0.22, '#3a3d44', 'rubber', 0.004);
    p.tube([[s * 0.7, 1.03, -0.98], [s * 0.7, 1.7, -0.98], [s * 0.66, 2.06, -0.96], [s * 0.5, 2.12, -0.95], [0, 2.13, -0.95]], 0.033, D, 'steel', 12); p.tube([[s * 0.68, 2.0, -0.97], [s * 0.7, 1.6, -1.35], [s * 0.7, 1.05, -1.74]], 0.028, D, 'steel'); p.box(s * 0.42, 0.45, 2.0, 0.05, 0.05, 0.12, '#c62f2f', 'paint', 0.015); p.ring(s * 0.42, 0.45, 2.08, 0.04, 0.012, '#c62f2f', 'paint', { ry: Math.PI / 2 });
    p.ball(s * 0.3, 2.2, -0.9, 0.09, 0.09, 0.05, D, 'plastic'); p.ball(s * 0.3, 2.2, -0.87, 0.078, 0.078, 0.045, LENS, 'lamp'); // lampu sorot
  }
  p.box(0, 0.5, 0, 1.2, 0.16, 3.5, '#121317', 'plastic', 0.02); p.box(0, 0.45, 0, 1.52, 0.08, zw * 2 - R * 2, '#121317', 'plastic', 0.02);
  arches(p, h, () => 0.805, [ar[1]], 0.02, D, 'plastic', 1.5);
  for (const e of [1, -1]) { p.box(0, 0.5, e * 1.98, 1.66, 0.15, 0.12, '#2a2c32', 'steel', 0.045); if (e > 0) plate(p, 0, 0.5, 2.045, 0.32); } plate(p, -0.55, 0.62, -1.925, 0.28);
  p.box(0, 0.62, 2.0, 0.34, 0.1, 0.1, '#3a3d44', 'steel', 0.03); p.cyl(0, 0.62, 2.01, 0.045, 0.24, 'x', '#8c8678', 'steel');
  // ban serep
  { const S = new Kit(q, true), w = S.pen(''); wheel(w, 0, 0, 0, 0.39, 0.22, { rim: 0.56, spokes: 5, col: '#3a3d44', knob: true, out: 1 }); const g = (S.finish().children[0] as THREE.Mesh).geometry; spare(p, g, new THREE.Matrix4().makeTranslation(0, 0.86, -2.03).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2))); p.box(0, 0.86, -1.92, 0.24, 0.24, 0.1, D, 'steel', 0.03); }
  doors(k, h, d0, d1, y0, col, '#2b2c33', (d, s, x) => { d.box(s * (x + 0.014), 0.9, d0 + 0.13, 0.024, 0.03, 0.12, D, 'plastic', 0.01); for (const y of [0.62, 0.9]) d.box(s * (x + 0.008), y, d1 - 0.05, 0.025, 0.05, 0.1, D, 'steel', 0.01); mirror(d, s * (x + 0.12), 1.13, 0.4, D); });
  cockpit(k, p, y0, '#6b4a33', '#c9c3b5');
  windshield(k, p, 0.7, 1.07, 0.62, 0.68, 1.56, 0.46, D, 'plastic', 0.02);
}
/** salin geometri jadi beserta warnanya (ban serep) */
function spare(p: Pen, g: THREE.BufferGeometry, m: THREE.Matrix4): void { p.b.merge(g, m); }

// ================================================================ PERAKITAN
const store = new Map<string, THREE.Group>();
const DRAW: Record<VehicleDef['model'], (k: Kit, col: string) => void> = { matic, sport, cabrio, jeep };
function template(key: string, make: () => THREE.Group): THREE.Group {
  let t = store.get(key);
  if (!t) { store.set(key, t = make()); t.traverse((o) => { o.frustumCulled = false; }); }
  const g = t.clone(); g.rotation.order = 'YXZ'; g.userData.rig = rigOf(g);
  return g;
}
function drawKind(kind: Kind, color: string, q: number, flat: boolean, seed: number, ride: boolean): THREE.Group {
  const k = new Kit(q, flat);
  if (kind === 'moto') { (seed % 2 ? sport : matic)(k, color); if (ride) rider(k.pen('bodi'), seed); } else cityCar(k, kind, color);
  return k.finish();
}
/** kendaraan lalu lintas: `dekat` = lengkap dengan bagian bergerak, `jauh` = satu mesh ringkas */
export function makeVehicle(kind: Kind, color: string, seed = 0): THREE.Group {
  const s = kind === 'moto' ? seed % 20 : 0, id = `${kind}|${color}|${s}`, g = template('d' + id, () => drawKind(kind, color, 1, false, s, true));
  const near = new THREE.Group(), out = new THREE.Group(), far = template('j' + id, () => drawKind(kind, color, 0, true, s, true));
  near.name = 'dekat'; far.name = 'jauh'; far.visible = false; near.add(g); out.add(near, far); out.userData.rig = g.userData.rig;
  return out;
}
/** kendaraan parkir untuk satu petak: [versi dekat, versi jauh], semuanya sudah disatukan */
export interface Parked { kind: Kind; color: string; x: number; z: number; ry: number }
export function parkedGeometry(list: Parked[], q: number): THREE.Group {
  const k = new Kit(q, true), p = k.pen('');
  list.forEach((v, i) => {
    const s = v.kind === 'moto' ? i : 0, t = template(`p${q}|${v.kind}|${v.color}|${s % 2}`, () => drawKind(v.kind, v.color, q, true, s, false)), m = new THREE.Matrix4().makeTranslation(v.x, 0, v.z).multiply(new THREE.Matrix4().makeRotationY(v.ry));
    if (v.kind === 'moto') m.multiply(new THREE.Matrix4().makeRotationZ(-0.1));
    p.b.merge((t.children[0] as THREE.Mesh).geometry, m);
  });
  return k.finish();
}
/** ukuran tabrakan kendaraan parkir */
export const parkedSize = (kind: Kind): [number, number, number] => (kind === 'moto' ? [0.5, 1.1, 1.5] : kind === 'angkot' ? [1.8, 2.0, 4.3] : [1.8, 1.4, 4.0]);
/** kendaraan yang dikemudikan pemain (tanpa pengendara; Wira duduk di `def.seat`) */
export function makePlayerVehicle(def: VehicleDef): THREE.Group {
  return template('m' + def.id, () => { const k = new Kit(2); DRAW[def.model](k, def.color); return k.finish(); });
}
/** geometri dipakai bersama oleh semua salinan, jadi cukup dilepas dari dunia */
export function disposeVehicle(g: THREE.Group): void { g.removeFromParent(); }

// ================================================================ GERAK
interface Rig {
  part: Record<string, THREE.Object3D | undefined>;
  moto: boolean; r: number; roll: number; steer: number; dip: number; pitch: number; sway: number; v: number; t: number; blink: number; door: [number, number]; doorT: [number, number]; stand: number;
}
const NAMES = ['bodi', 'setang', 'luncur', 'rodaF', 'rodaFL', 'rodaFR', 'rodaR', 'belokL', 'belokR', 'ayun', 'setir', 'pintuL', 'pintuR', 'standar', 'jarum', 'rem', 'seinL', 'seinR'];
function rigOf(g: THREE.Group): Rig {
  const part: Rig['part'] = {}; for (const n of NAMES) part[n] = g.getObjectByName(n);
  const inv = part.rodaR?.userData.inv as number[] | undefined;
  return { part, moto: !!part.setang, r: inv ? -inv[13] : 0.32, roll: 0, steer: 0, dip: 0, pitch: 0, sway: 0, v: 0, t: Math.random() * 9, blink: 0, door: [0, 0], doorT: [0, 0], stand: 1 };
}
export interface Motion {
  /** laju (m/dtk, negatif = mundur) */
  speed: number;
  /** sudut roda depan (radian, positif = belok ke kiri) */
  steer: number;
  brake?: boolean;
  /** sein: 1 = kiri, −1 = kanan */
  turn?: number;
  /** ada pengemudinya (standar motor dilipat, mesin bergetar) */
  on?: boolean;
}
export const rigged = (g: THREE.Object3D): Rig | undefined => g.userData.rig as Rig | undefined;
/** gerakkan semua bagian kendaraan */
export function animateVehicle(g: THREE.Object3D, dt: number, m: Motion): void {
  const rig = rigged(g); if (!rig || dt <= 0) return;
  const { part: p } = rig, damp = THREE.MathUtils.damp, C = THREE.MathUtils.clamp, on = m.on ?? true, acc = C((m.speed - rig.v) / dt, -14, 9);
  rig.v = m.speed; rig.t += dt;
  // roda berputar sejauh jarak yang ditempuh
  rig.roll = (rig.roll + (m.speed * dt) / rig.r) % (Math.PI * 2);
  for (const n of ['rodaF', 'rodaFL', 'rodaFR', 'rodaR']) if (p[n]) p[n]!.rotation.x = rig.roll;
  rig.steer = damp(rig.steer, C(m.steer, -0.6, 0.6), 10, dt);
  if (p.setang) p.setang.rotation.y = rig.steer;
  if (p.belokL) p.belokL.rotation.y = p.belokR!.rotation.y = rig.steer;
  if (p.setir) p.setir.rotation.y = rig.steer * 2.6;
  // suspensi: mengangguk saat gas & rem, oleng di tikungan, bergetar halus oleh jalan dan mesin
  const v = Math.abs(m.speed), bump = Math.min(1, v / 8) * (Math.sin(rig.t * 11.3) * 0.5 + Math.sin(rig.t * 17.9 + 1) * 0.3 + Math.sin(rig.t * 5.1 + 2) * 0.4) * 0.006 + (on ? Math.sin(rig.t * 55) * 0.0007 : 0);
  rig.pitch = damp(rig.pitch, -acc * (rig.moto ? 0.0035 : 0.0038), 7, dt); rig.sway = damp(rig.sway, rig.moto ? 0 : C(rig.steer * v * 0.02, -0.05, 0.05), 5, dt); rig.dip = damp(rig.dip, on ? -0.012 : 0, 6, dt);
  const b = p.bodi;
  if (b) {
    const y = rig.dip + bump, z = 0.65 * Math.sin(rig.pitch); b.position.y = y; b.rotation.set(rig.pitch, 0, rig.sway);
    if (p.luncur) p.luncur.position.y = C((-y + z) / Math.cos(RAKE), -0.05, 0.05);     // garpu memendek saat bodi turun
    if (p.ayun) p.ayun.rotation.x = C((y + z) / 0.54, -0.12, 0.12);                        // roda belakang tetap di jalan
  }
  if (p.standar) { rig.stand = damp(rig.stand, on ? 0 : 1, 8, dt); p.standar.rotation.x = (1 - rig.stand) * 1.45; }
  if (p.jarum) p.jarum.rotation.z = (2.1 - Math.min(1, v / 18) * 4.2);
  for (const [i, n] of (['pintuL', 'pintuR'] as const).entries()) if (p[n]) {
    rig.doorT[i] = Math.max(0, rig.doorT[i] - dt); rig.door[i] = damp(rig.door[i], rig.doorT[i] > 0 ? 1 : 0, rig.doorT[i] > 0 ? 9 : 7, dt);
    p[n]!.rotation.y = (i ? 1 : -1) * rig.door[i] * 1.05;
  }
  if (p.rem) p.rem.visible = !!m.brake;
  rig.blink = m.turn ? rig.blink + dt : 0; const lit = rig.blink % 0.72 < 0.38;
  if (p.seinL) p.seinL.visible = m.turn === 1 && lit;
  if (p.seinR) p.seinR.visible = m.turn === -1 && lit;
}
/** buka pintu lalu menutup sendiri; `side` 1 = kiri, −1 = kanan (pengemudi) */
export function openDoor(g: THREE.Object3D, side: number, secs = 0.55): void { const r = rigged(g); if (r) r.doorT[side > 0 ? 0 : 1] = secs; }
/** pengemudi & penumpang ikut gerak bodi */
export function chassis(g: THREE.Object3D, out = new THREE.Matrix4()): THREE.Matrix4 { g.updateMatrix(); out.copy(g.matrix); const b = rigged(g)?.part.bodi; if (b) { b.updateMatrix(); out.multiply(b.matrix); } return out; }

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
/** tempat tangan pengemudi (`seat` < 0) atau penumpang; null = tidak memegang apa-apa. `g` = kendaraannya, supaya tangan ikut setang/setir yang berputar */
export function gripFor(def: VehicleDef, seat = -1, g?: THREE.Object3D): Grip | null {
  const steer = (g && rigged(g)?.steer) || 0;
  if (def.kind === 'car') {
    if (seat >= 0) return null;
    // jam 10 dan jam 2 pada lingkar setir; tangan ikut memutar secukupnya
    const c = new THREE.Vector3(WHEEL.x, carFloor(def) + WHEEL.y, WHEEL.z), up = WHEEL.r * 0.35, dx = WHEEL.r * 0.94;
    _q.setFromAxisAngle(_ax.set(0, Math.cos(WHEEL.tilt), Math.sin(WHEEL.tilt)), THREE.MathUtils.clamp(steer * 2.6, -0.7, 0.7));
    const at = (s: number): THREE.Vector3Tuple => _v.set(s * dx, up * Math.sin(-WHEEL.tilt), up * Math.cos(WHEEL.tilt)).applyQuaternion(_q).add(c).toArray();
    return { hands: [at(1), at(-1)], lean: 0.16, out: 0.8, down: 1, palm: 0.5 };
  }
  if (seat < 0) {
    _q.setFromAxisAngle(_ax.set(0, Math.cos(RAKE), Math.sin(RAKE)), steer);
    const at = (s: number): THREE.Vector3Tuple => _v.set(s * BAR.x, BAR.y - HEAD.y, BAR.z - HEAD.z).applyQuaternion(_q).add(_ax.clone().set(0, HEAD.y, HEAD.z)).toArray();
    return { hands: [at(1), at(-1)], lean: def.model === 'sport' ? 0.3 : 0.2, out: 1, down: 0.8, palm: 1.4 };
  }
  // penumpang berpegangan di pinggang pengemudi
  const d = def.seat, at = (s: number): THREE.Vector3Tuple => [d.x + s * 0.16, d.y + 0.68, d.z - 0.02];
  return { hands: [at(1), at(-1)], lean: 0.16, out: 1, down: 0.7, palm: 0.1 };
}
