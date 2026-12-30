import * as THREE from 'three';
import { AssetLoader, WEAPON_FP_MODEL_KEY } from '../engine/AssetLoader';
import type { BuiltMap } from '../maps/MapBuilder';
import type { PhysicsWorld } from '../engine/Physics';
import type { WeaponId } from '../weapons/WeaponDefs';

const RESPAWN = 12;
interface Item { id: WeaponId; group: THREE.Group; pos: THREE.Vector3; gone: number }

/** Guns lying on the floor of a map. Each game keeps its own, so friends never steal each other's gun. */
export class Pickups {
  private items: Item[] = [];
  /** The gun within reach right now. */
  near: Item | null = null;
  private ring = new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.55, depthWrite: false });

  get active() { return this.items.length > 0; }

  load(map: BuiltMap | null, physics: PhysicsWorld) {
    this.items = [];
    this.near = null;
    if (!map?.pickups) return;
    for (const [id, x, z] of map.pickups) {
      const y = physics.getGroundY(x, z, 1.3);
      const group = new THREE.Group();
      group.position.set(x, y, z);
      group.rotation.y = x * 1.7 + z * 0.9;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.5, 32), this.ring);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      group.add(ring);
      map.group.add(group);
      const it: Item = { id, group, pos: group.position, gone: 0 };
      this.items.push(it);
      void AssetLoader.ensure(WEAPON_FP_MODEL_KEY[id]).then(gltf => {
        if (!gltf || !this.items.includes(it)) return;
        // The real gun model, laid flat on its side and centred on its spot
        const gun = gltf.scene.clone();
        const lay = new THREE.Group();
        gun.rotation.z = Math.PI / 2;
        lay.add(gun);
        lay.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(lay), c = box.getCenter(new THREE.Vector3());
        lay.position.set(-c.x, 0.025 - box.min.y, -c.z);
        group.add(lay);
      });
    }
  }

  /** Every gun is back (new round). */
  reset() { for (const it of this.items) { it.gone = 0; it.group.visible = true; } }

  update(dt: number, pos: THREE.Vector3 | null) {
    this.ring.opacity = 0.4 + Math.sin(performance.now() / 260) * 0.2;
    this.near = null;
    let best = 1.25;
    for (const it of this.items) {
      if (it.gone > 0) {
        it.gone -= dt;
        if (it.gone <= 0) it.group.visible = true;
        continue;
      }
      if (!pos || Math.abs(pos.y - it.pos.y) > 0.8) continue;
      const d = Math.hypot(pos.x - it.pos.x, pos.z - it.pos.z);
      if (d < best) { best = d; this.near = it; }
    }
  }

  take(): WeaponId | null {
    const it = this.near;
    if (!it) return null;
    it.gone = RESPAWN;
    it.group.visible = false;
    this.near = null;
    return it.id;
  }
}
