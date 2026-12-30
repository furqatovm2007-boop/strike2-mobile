import * as THREE from 'three';

/** Axis-aligned collision box with optional surface tag (for impact FX / footsteps). */
export interface Collider {
  min: THREE.Vector3;
  max: THREE.Vector3;
  surface: 'stone' | 'wood' | 'metal' | 'concrete';
  radar?: 'wall' | 'cover' | 'floor' | 'ignore';
}

export interface RayHit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
  collider: Collider;
}

/**
 * Lightweight static-world physics: AABB colliders, swept capsule-ish
 * movement (player as AABB), and ray casts (slab method).
 */
export class PhysicsWorld {
  colliders: Collider[] = [];

  clear() { this.colliders.length = 0; this.indexed = -1; }

  /** Floor grid (8 m cells) of collider numbers, rebuilt when boxes were added; keeps big maps fast. */
  private cells = new Map<number, number[]>();
  private indexed = -1;
  private stamp = new Int32Array(0);
  private tick = 0;
  private reindex() {
    this.cells.clear();
    this.colliders.forEach((c, i) => {
      for (let x = Math.floor(c.min.x / 8); x <= Math.floor(c.max.x / 8); x++) for (let z = Math.floor(c.min.z / 8); z <= Math.floor(c.max.z / 8); z++) {
        const k = x * 4096 + z, l = this.cells.get(k);
        if (l) l.push(i); else this.cells.set(k, [i]);
      }
    });
    this.indexed = this.colliders.length;
    this.stamp = new Int32Array(this.indexed);
    this.tick = 0;
  }
  /** Colliders that may touch this floor rectangle, in the order they were added. */
  near(minX: number, maxX: number, minZ: number, maxZ: number): Collider[] {
    if (this.indexed !== this.colliders.length) this.reindex();
    const x0 = Math.floor(minX / 8), x1 = Math.floor(maxX / 8), z0 = Math.floor(minZ / 8), z1 = Math.floor(maxZ / 8);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 30) return this.colliders;
    const ids: number[] = [], t = ++this.tick;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const l = this.cells.get(x * 4096 + z);
      if (l) for (const i of l) if (this.stamp[i] !== t) { this.stamp[i] = t; ids.push(i); }
    }
    if (x1 > x0 || z1 > z0) ids.sort((a, b) => a - b);
    return ids.map(i => this.colliders[i]);
  }

  addBox(
    center: THREE.Vector3,
    size: THREE.Vector3,
    surface: Collider['surface'] = 'stone',
    radar: Collider['radar'] = 'wall',
  ) {
    const half = size.clone().multiplyScalar(0.5);
    const c: Collider = { min: center.clone().sub(half), max: center.clone().add(half), surface, radar };
    this.colliders.push(c);
    return c;
  }

  /** Adds a collider matching a mesh's world bounding box. */
  addFromMesh(mesh: THREE.Object3D, surface: Collider['surface'] = 'stone', radar: Collider['radar'] = 'wall') {
    mesh.updateWorldMatrix(true, true);
    const b = new THREE.Box3().setFromObject(mesh);
    const c: Collider = { min: b.min.clone(), max: b.max.clone(), surface, radar };
    this.colliders.push(c);
    return c;
  }

  /** Returns the highest walkable surface Y under (x, z) at or below maxY. */
  getGroundY(x: number, z: number, maxY = 100): number {
    let best = 0;
    for (const c of this.near(x, x, z, z)) {
      if (x >= c.min.x && x <= c.max.x && z >= c.min.z && z <= c.max.z) {
        if (c.max.y <= maxY && c.max.y > best) best = c.max.y;
      }
    }
    return best;
  }

  private overlaps(min: THREE.Vector3, max: THREE.Vector3, c: Collider) {
    return min.x < c.max.x && max.x > c.min.x && min.y < c.max.y && max.y > c.min.y && min.z < c.max.z && max.z > c.min.z;
  }

  /**
   * Moves an AABB (feet position + radius/height) by `delta`, resolving per-axis.
   * Supports auto step-up for stairs/ramps, crisp ledge step-up on jumpable crates,
   * and smooth snap-down when descending stairs.
   */
  moveBody(pos: THREE.Vector3, delta: THREE.Vector3, radius: number, height: number, stepHeight = 0.45) {
    const result = { grounded: false, hitCeiling: false };
    const min = new THREE.Vector3(), max = new THREE.Vector3();
    const setBox = () => {
      min.set(pos.x - radius, pos.y, pos.z - radius);
      max.set(pos.x + radius, pos.y + height, pos.z + radius);
    };

    const m = radius + 1, close = this.near(pos.x - m - Math.abs(delta.x), pos.x + m + Math.abs(delta.x), pos.z - m - Math.abs(delta.z), pos.z + m + Math.abs(delta.z));

    // Vertical
    pos.y += delta.y;
    setBox();
    for (const c of close) {
      if (!this.overlaps(min, max, c)) continue;
      const depthUp = c.max.y - pos.y;
      if (delta.y <= 0 && depthUp <= -delta.y + stepHeight + 0.02) { pos.y = c.max.y; result.grounded = true; }
      else if (delta.y > 0 && pos.y + height - c.min.y <= delta.y + 0.02) { pos.y = c.min.y - height; result.hitCeiling = true; }
      else {
        // Stuck inside a wall (never lift a body onto its top): push out sideways the short way
        const ox1 = max.x - c.min.x, ox2 = c.max.x - min.x, oz1 = max.z - c.min.z, oz2 = c.max.z - min.z;
        const m = Math.min(ox1, ox2, oz1, oz2);
        if (m === ox1) pos.x -= ox1 + 1e-4; else if (m === ox2) pos.x += ox2 + 1e-4;
        else if (m === oz1) pos.z -= oz1 + 1e-4; else pos.z += oz2 + 1e-4;
      }
      setBox();
    }
    if (pos.y <= 0) { pos.y = 0; result.grounded = true; }

    const wasGrounded = result.grounded;

    // Horizontal axes with step-up (stairs/ramps & jump-ledge assist on crates)
    for (const axis of ['x', 'z'] as const) {
      const d = delta[axis];
      if (d === 0) continue;
      pos[axis] += d;
      setBox();
      for (const c of close) {
        if (!this.overlaps(min, max, c)) continue;
        const stepUp = c.max.y - pos.y;
        const groundStep = result.grounded && stepUp > 0 && stepUp <= stepHeight;
        const ledgeStep = !result.grounded && stepUp > 0 && stepUp <= 0.26 && delta.y <= 0.12;
        if ((groundStep || ledgeStep) && this.canStand(pos, radius, height, c.max.y)) {
          pos.y = c.max.y;
          result.grounded = true;
        } else {
          pos[axis] = d > 0 ? c.min[axis] - radius - 1e-4 : c.max[axis] + radius + 1e-4;
        }
        setBox();
      }
    }

    // Smooth snap-down when walking down stair steps (drop <= 0.35m)
    if (wasGrounded && delta.y <= 0 && pos.y > 0) {
      const supportY = this.getGroundY(pos.x, pos.z, pos.y + 0.01);
      const drop = pos.y - supportY;
      if (drop > 0.001 && drop <= 0.35) {
        pos.y = supportY;
        result.grounded = true;
      }
    }

    return result;
  }

  private canStand(pos: THREE.Vector3, radius: number, height: number, y: number) {
    const min = new THREE.Vector3(pos.x - radius, y + 0.01, pos.z - radius);
    const max = new THREE.Vector3(pos.x + radius, y + height, pos.z + radius);
    return !this.near(min.x, max.x, min.z, max.z).some(c => this.overlaps(min, max, c));
  }

  /** Ray vs all colliders + ground plane. */
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist = 200): RayHit | null {
    let best: RayHit | null = null;
    const ex = origin.x + dir.x * maxDist, ez = origin.z + dir.z * maxDist;
    for (const c of this.near(Math.min(origin.x, ex), Math.max(origin.x, ex), Math.min(origin.z, ez), Math.max(origin.z, ez))) {
      const h = rayBox(origin, dir, c.min, c.max, maxDist);
      if (h && (!best || h.t < best.distance)) {
        best = { distance: h.t, point: origin.clone().addScaledVector(dir, h.t), normal: h.n, collider: c };
      }
    }
    if (dir.y < -1e-5) {
      const t = -origin.y / dir.y;
      if (t > 0 && t < maxDist && (!best || t < best.distance)) {
        best = {
          distance: t, point: origin.clone().addScaledVector(dir, t), normal: new THREE.Vector3(0, 1, 0),
          collider: { min: new THREE.Vector3(), max: new THREE.Vector3(), surface: 'stone' },
        };
      }
    }
    return best;
  }
}

function rayBox(o: THREE.Vector3, d: THREE.Vector3, mn: THREE.Vector3, mx: THREE.Vector3, maxT: number) {
  let tmin = 0, tmax = maxT;
  const n = new THREE.Vector3();
  let axisHit = -1, signHit = 0;
  for (let i = 0; i < 3; i++) {
    const oi = o.getComponent(i), di = d.getComponent(i);
    const lo = mn.getComponent(i), hi = mx.getComponent(i);
    if (Math.abs(di) < 1e-9) {
      if (oi < lo || oi > hi) return null;
      continue;
    }
    let t1 = (lo - oi) / di, t2 = (hi - oi) / di, s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tmin) { tmin = t1; axisHit = i; signHit = s; }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (axisHit < 0) return null; // origin inside box
  n.setComponent(axisHit, signHit);
  return { t: tmin, n };
}
