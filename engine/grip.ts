import * as THREE from 'three';
import type { BuiltCharacter } from './character';

/**
 * Tangan memegang benda: lengan atas & bawah diputar supaya telapak tepat di titik pegangan
 * (setang motor, setir mobil, pinggang pengemudi), berapa pun ukuran karakter dan kendaraannya.
 * Dipanggil setelah klip animasi dan `BodyMotion`, karena menimpa putaran lengan.
 */
export interface Grip {
  /** titik yang digenggam tangan kiri & kanan (kiri = +X), dalam koordinat benda */
  hands: [THREE.Vector3Tuple, THREE.Vector3Tuple];
  /** badan condong ke depan (radian) */
  lean: number;
  /** arah siku menonjol: ke luar & ke bawah */
  out: number;
  down: number;
  /** telapak diputar menghadap bawah (radian; 0 = menghadap badan) */
  palm: number;
}

/** titik genggam dari siku: sejauh telapak, sedikit di depan permukaannya (tempat batang pegangan) */
const HAND = 0.27, PALM = 0.068;
const S = new THREE.Vector3(), T = new THREE.Vector3(), G = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Vector3(), H = new THREE.Vector3();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), D = new THREE.Vector3();
const inv = new THREE.Matrix4(), rot = new THREE.Matrix4(), eu = new THREE.Euler();

/** `base` = matriks benda yang dipegang; akar karakter harus sudah di tempatnya */
export function hold(ch: BuiltCharacter, base: THREE.Matrix4, grip: Grip): void {
  const { root, bones } = ch;
  bones.spine.quaternion.setFromEuler(eu.set(grip.lean, 0, 0));
  bones.head.quaternion.setFromEuler(eu.set(-grip.lean * 0.8, 0, 0)); // mata tetap ke jalan
  root.updateMatrixWorld(true);
  inv.copy(bones.spine.matrixWorld).invert().multiply(base);
  for (const [i, side] of (['L', 'R'] as const).entries()) {
    const s = i ? -1 : 1, arm = bones['arm' + side], fore = bones['fore' + side];
    const a = fore.position.length(), b = HAND;
    S.copy(arm.position);
    T.fromArray(grip.hands[i]).applyMatrix4(inv);
    G.copy(T);
    // letak siku di model .glb sedikit berbeda dari rig baku: ulangi dengan koreksi selisihnya
    for (let n = 0; n < 5; n++) {
      D.subVectors(G, S);
      const d = THREE.MathUtils.clamp(D.length(), 0.12, (a + b) * 0.998);
      D.normalize();
      const along = (a * a - b * b + d * d) / (2 * d), side2 = Math.sqrt(Math.max(0, a * a - along * along));
      P.set(s * grip.out, -grip.down, 0);
      P.addScaledVector(D, -P.dot(D)).normalize();
      E.copy(S).addScaledVector(D, along).addScaledVector(P, side2);
      // sumbu lengan atas: -Y ke siku, siku menekuk ke arah +Z
      Y.subVectors(S, E).normalize();
      H.copy(S).addScaledVector(D, d).sub(E).normalize();
      Z.copy(H).addScaledVector(Y, -H.dot(Y)).normalize();
      X.crossVectors(Y, Z);
      arm.quaternion.setFromRotationMatrix(rot.makeBasis(X, Y, Z));
      const bend = Math.acos(THREE.MathUtils.clamp(-H.dot(Y), -1, 1));
      fore.quaternion.setFromEuler(eu.set(-bend, 0, 0));
      fore.rotateY(-s * grip.palm);
      H.set(-s * PALM, -b, 0.01).applyQuaternion(fore.quaternion).add(fore.position).applyQuaternion(arm.quaternion).add(arm.position);
      G.add(T).sub(H);
    }
  }
}
