import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';

THREE.Mesh.prototype.raycast = acceleratedRaycast;

/**
 * Pengendali karakter berbentuk kapsul di atas BVH (three-mesh-bvh).
 * Menangani tanah, tanjakan, anak tangga rendah, dan dinding.
 */
export class PhysicsWorld {
  bvh: MeshBVH;
  colliderMesh: THREE.Mesh;

  constructor(geometry: THREE.BufferGeometry) {
    this.bvh = new MeshBVH(geometry);
    geometry.boundsTree = this.bvh;
    this.colliderMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ visible: false }));
  }

  /** tinggi tanah di (x,z) — dipakai untuk menaruh NPC/objek */
  groundAt(x: number, z: number, from = 130): number {
    const ray = new THREE.Ray(new THREE.Vector3(x, from, z), new THREE.Vector3(0, -1, 0));
    const hit = this.bvh.raycastFirst(ray, THREE.DoubleSide);
    return hit ? hit.point.y : 0;
  }

  /** jarak bebas dari `origin` ke arah `dir` (untuk kamera) */
  castDistance(origin: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    const ray = new THREE.Ray(origin, dir);
    const hit = this.bvh.raycastFirst(ray, THREE.DoubleSide);
    return hit && hit.distance < max ? hit.distance : max;
  }
}

const tmpBox = new THREE.Box3();
const tmpSeg = new THREE.Line3();
const triPoint = new THREE.Vector3();
const capPoint = new THREE.Vector3();
const delta = new THREE.Vector3();

export class CapsuleController {
  /** posisi = pusat bola bawah kapsul */
  position = new THREE.Vector3();
  velocity = new THREE.Vector3();
  radius = 0.3;
  height = 1.1;
  onGround = false;
  gravity = -26;
  lastSafe = new THREE.Vector3();
  private groundTimer = 0;

  constructor(private world: PhysicsWorld) {}

  get feetY(): number { return this.position.y - this.radius; }

  jump(power = 8.6): boolean {
    if (this.groundTimer > 0) {
      this.velocity.y = power;
      this.onGround = false;
      this.groundTimer = 0;
      return true;
    }
    return false;
  }

  /** move: kecepatan horizontal yang diinginkan (m/s) */
  update(dt: number, move: THREE.Vector3): void {
    const steps = 5;
    const h = Math.min(dt, 0.05) / steps;
    for (let s = 0; s < steps; s++) this.step(h, move);
    this.groundTimer -= dt;
    if (this.onGround) {
      this.groundTimer = 0.12;
      this.lastSafe.copy(this.position);
    }
  }

  private step(dt: number, move: THREE.Vector3): void {
    if (this.onGround) this.velocity.y = dt * this.gravity;
    else this.velocity.y += dt * this.gravity;
    this.velocity.y = Math.max(this.velocity.y, -30);
    this.position.addScaledVector(this.velocity, dt);
    this.position.x += move.x * dt;
    this.position.z += move.z * dt;

    tmpSeg.start.copy(this.position);
    tmpSeg.end.copy(this.position).y += this.height;
    tmpBox.makeEmpty();
    tmpBox.expandByPoint(tmpSeg.start);
    tmpBox.expandByPoint(tmpSeg.end);
    tmpBox.min.addScalar(-this.radius);
    tmpBox.max.addScalar(this.radius);
    const r = this.radius;
    this.world.bvh.shapecast({
      intersectsBounds: (box) => box.intersectsBox(tmpBox),
      intersectsTriangle: (tri) => {
        const dist = tri.closestPointToSegment(tmpSeg, triPoint, capPoint);
        if (dist < r) {
          const depth = r - dist;
          const dir = capPoint.sub(triPoint).normalize();
          tmpSeg.start.addScaledVector(dir, depth);
          tmpSeg.end.addScaledVector(dir, depth);
        }
      },
    });
    delta.subVectors(tmpSeg.start, this.position);
    this.onGround = delta.y > Math.abs(dt * this.velocity.y * 0.25);
    const offset = Math.max(0, delta.length() - 1e-5);
    delta.normalize().multiplyScalar(offset);
    this.position.add(delta);
    if (!this.onGround) {
      delta.normalize();
      this.velocity.addScaledVector(delta, -delta.dot(this.velocity));
    } else {
      this.velocity.set(0, 0, 0);
    }
  }
}
