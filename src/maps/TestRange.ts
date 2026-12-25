import * as THREE from 'three';
import { PhysicsWorld, type Collider } from '../engine/Physics';
import { texturedMaterial, makeSkyTexture, type TextureKind } from '../textures/ProceduralTextures';
import { createTacticalSoldier, type HitZone, type TacticalSoldier } from '../characters/ProceduralSoldier';

interface BotWaypoint {
  x: number;
  z: number;
  speed: number;
  pause: number;
}

export interface RangeTarget {
  soldier: TacticalSoldier;
  group: THREE.Group;
  hp: number;
  maxHp: number;
  downTimer: number;
  waypoints: BotWaypoint[];
  wpIndex: number;
  pauseTimer: number;
  fireCd: number;
  spawnPos: THREE.Vector3;
  spawnYaw: number;
}

/**
 * Tactical Firing Range (PBR + Sobel Normal/Roughness + PMREM HDRI Showcase):
 * sandstone walls, sand floor with wind ripples, wooden crates, corrugated
 * metallic shipping containers, stepped sniper ramp, and articulated 3D
 * CT/T tactical bots patrolling, aiming, shooting with barrel muzzle flash,
 * and collapsing onto the ground when eliminated.
 */
export class TestRange {
  readonly group = new THREE.Group();
  readonly targets: RangeTarget[] = [];

  onBotFire: ((from: THREE.Vector3, to: THREE.Vector3, team: 'ct' | 't') => void) | null = null;

  private tmpMuzzle = new THREE.Vector3();
  private tmpTarget = new THREE.Vector3();

  constructor(scene: THREE.Scene, private physics: PhysicsWorld) {
    scene.background = makeSkyTexture();
    scene.add(this.group);

    // Sand floor with Sobel normal ripples
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 60),
      texturedMaterial('sandFloor', 54, 60, 3),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Perimeter sandstone walls
    this.addBlock(0, 2.5, -28, 54, 5, 1.4, 'sandstone', 'stone');
    this.addBlock(0, 2.5, 22, 54, 5, 1.4, 'sandstone', 'stone');
    this.addBlock(-26, 2.5, -3, 1.4, 5, 52, 'sandstone', 'stone');
    this.addBlock(26, 2.5, -3, 1.4, 5, 52, 'sandstone', 'stone');

    // Concrete firing bay dividers & architectural arch pillars
    this.addBlock(-10, 1.2, 6, 0.5, 2.4, 6, 'concrete', 'concrete');
    this.addBlock(10, 1.2, 6, 0.5, 2.4, 6, 'concrete', 'concrete');
    this.addBlock(-7, 2.2, -18, 1.2, 4.4, 1.2, 'plaster', 'stone');
    this.addBlock(7, 2.2, -18, 1.2, 4.4, 1.2, 'plaster', 'stone');
    this.addBlock(0, 4.1, -18, 15.2, 0.7, 1.2, 'sandstone', 'stone');

    // Reflective corrugated steel shipping containers
    this.addBlock(-14, 1.6, -10, 3.2, 3.2, 8.5, 'containerRed', 'metal');
    this.addBlock(14, 1.6, -12, 3.2, 3.2, 8.5, 'containerBlue', 'metal');
    this.addBlock(14, 4.8, -12, 3.2, 3.2, 8.5, 'containerGreen', 'metal');

    // Stacked wooden crates & brick half-wall cover
    this.addBlock(-4.5, 0.75, -5, 1.5, 1.5, 1.5, 'crate', 'wood');
    this.addBlock(-3.0, 0.75, -5.2, 1.5, 1.5, 1.5, 'crate', 'wood');
    this.addBlock(-3.8, 2.25, -5.1, 1.5, 1.5, 1.5, 'crate', 'wood');
    this.addBlock(5.5, 0.75, -7, 1.6, 1.5, 1.6, 'crate', 'wood');
    this.addBlock(0, 0.60, -13, 3.2, 1.2, 0.7, 'brick', 'stone');

    // Stepped sniper platform + ramp on the right
    this.addBlock(18, 1.2, 2, 6, 2.4, 6, 'concrete', 'concrete');
    for (let i = 0; i < 6; i++) {
      this.addBlock(18, 0.2 + i * 0.4, 6.2 + (5 - i) * 0.75, 4, 0.4, 0.8, 'tiles', 'concrete');
    }

    this.spawnTargets();
  }

  spawnTargets() {
    for (const old of this.targets) this.group.remove(old.group);
    this.targets.length = 0;

    // 6 articulated operators (3 CT, 3 T) — close pair shows detailed faces & rifles immediately
    const configs: {
      team: 'ct' | 't';
      variant: number;
      waypoints: BotWaypoint[];
      spawnYaw: number;
    }[] = [
      // Close CT operator facing player-ish (+Z angle) so helmet/goggles/mask/boom mic read clearly
      {
        team: 'ct',
        variant: 0,
        spawnYaw: 0.32,
        waypoints: [
          { x: -1.8, z: 6.2, speed: 0, pause: 2.2 },
          { x: -3.6, z: 4.8, speed: 2.1, pause: 1.6 },
        ],
      },
      // Close T operator facing player (+Z) so balaclava eye slit, eyes, brows & AK-47 are unmistakably clear
      {
        team: 't',
        variant: 0,
        spawnYaw: -0.22,
        waypoints: [
          { x: 1.7, z: 5.4, speed: 0, pause: 2.0 },
          { x: 3.1, z: 2.6, speed: 2.3, pause: 1.4 },
          { x: 0.6, z: 1.4, speed: 3.2, pause: 1.5 },
        ],
      },
      // Mid-lane T runner (demonstrates running lean + knee bend)
      {
        team: 't',
        variant: 1,
        spawnYaw: 0,
        waypoints: [
          { x: -2.4, z: -9.5, speed: 4.2, pause: 0.8 },
          { x: 3.2, z: -9.5, speed: 4.2, pause: 0.8 },
        ],
      },
      // Mid-range CT defender near crate
      {
        team: 'ct',
        variant: 1,
        spawnYaw: 0,
        waypoints: [
          { x: 7.4, z: -12.0, speed: 2.4, pause: 1.8 },
          { x: 4.2, z: -12.0, speed: 2.4, pause: 1.5 },
        ],
      },
      // Far archway T patrol
      {
        team: 't',
        variant: 2,
        spawnYaw: 0,
        waypoints: [
          { x: -8.0, z: -20.5, speed: 3.9, pause: 1.0 },
          { x: -1.0, z: -20.5, speed: 3.9, pause: 1.0 },
        ],
      },
      // Far archway CT patrol
      {
        team: 'ct',
        variant: 0,
        spawnYaw: 0,
        waypoints: [
          { x: 3.5, z: -22.5, speed: 2.6, pause: 1.4 },
          { x: 8.5, z: -22.5, speed: 2.6, pause: 1.4 },
        ],
      },
    ];

    for (const cfg of configs) {
      const start = cfg.waypoints[0];
      this.spawnSoldierBot(cfg.team, cfg.variant, start.x, start.z, cfg.spawnYaw, cfg.waypoints);
    }
  }

  private addBlock(
    x: number, y: number, z: number,
    w: number, h: number, d: number,
    tex: TextureKind, surface: Collider['surface'],
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      texturedMaterial(tex, Math.max(w, d), h, 2.2),
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.physics.addBox(new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d), surface);
  }

  private spawnSoldierBot(
    team: 'ct' | 't',
    variant: number,
    x: number,
    z: number,
    yaw: number,
    waypoints: BotWaypoint[],
  ) {
    const soldier = createTacticalSoldier(team, variant);
    const group = soldier.root;
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    this.group.add(group);

    const t: RangeTarget = {
      soldier,
      group,
      hp: 100,
      maxHp: 100,
      downTimer: 0,
      waypoints,
      wpIndex: waypoints.length > 1 ? 1 : 0,
      pauseTimer: 1.2 + Math.random() * 1.4,
      fireCd: 1.2 + Math.random() * 2.2,
      spawnPos: new THREE.Vector3(x, 0, z),
      spawnYaw: yaw,
    };
    for (const hm of soldier.hitMeshes) {
      hm.userData.target = t;
    }
    this.targets.push(t);
  }

  /** Raycasts against articulated soldier Head (4x), Body (1x), and Limb (0.75x) hitboxes. */
  raycastTargets(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) {
    const ray = new THREE.Raycaster(origin, dir, 0.1, maxDist);
    const meshes: THREE.Object3D[] = [];
    for (const t of this.targets) {
      if (t.downTimer <= 0) meshes.push(...t.soldier.hitMeshes);
    }
    const hits = ray.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const h = hits[0];
    const ud = h.object.userData as { target: RangeTarget; hitZone: HitZone };
    return { target: ud.target, zone: ud.hitZone, point: h.point, distance: h.distance };
  }

  damageTarget(target: RangeTarget, dmg: number, hitDir?: THREE.Vector3, headshot = false) {
    if (target.downTimer > 0) return false;
    target.hp -= dmg;
    if (target.hp <= 0) {
      target.hp = 0;
      target.downTimer = 3.0;
      target.soldier.velocity.set(0, 0, 0);
      target.soldier.triggerDeath(hitDir, headshot);
      return true;
    }
    return false;
  }

  private shortestAngleDiff(from: number, to: number) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  update(dt: number, time: number, playerPos?: THREE.Vector3) {
    for (const t of this.targets) {
      const s = t.soldier;

      if (t.downTimer > 0) {
        t.downTimer -= dt;
        s.velocity.set(0, 0, 0);
        s.update(dt, time);
        if (t.downTimer <= 0) {
          t.hp = t.maxHp;
          t.group.position.copy(t.spawnPos);
          t.group.rotation.y = t.spawnYaw;
          t.pauseTimer = 1.0 + Math.random() * 1.2;
          t.fireCd = 1.5 + Math.random() * 1.8;
          s.respawn();
        }
        continue;
      }

      // Waypoint patrol with pause / walk / run transitions
      if (t.pauseTimer > 0) {
        t.pauseTimer -= dt;
        s.velocity.set(0, 0, 0);
      } else if (t.waypoints.length > 1) {
        const wp = t.waypoints[t.wpIndex];
        const dx = wp.x - t.group.position.x;
        const dz = wp.z - t.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.2) {
          t.pauseTimer = wp.pause;
          t.wpIndex = (t.wpIndex + 1) % t.waypoints.length;
          s.velocity.set(0, 0, 0);
        } else {
          const spd = Math.max(2.0, wp.speed);
          const vx = (dx / dist) * spd;
          const vz = (dz / dist) * spd;
          t.group.position.x += vx * dt;
          t.group.position.z += vz * dt;
          s.velocity.set(vx, 0, vz);
          // Turn body slightly toward travel direction unless close showcase bot pausing
          const moveYaw = Math.atan2(dx, dz);
          t.group.rotation.y += this.shortestAngleDiff(t.group.rotation.y, moveYaw) * Math.min(1, dt * 6);
        }
      }

      // Aim upper body toward player (when facing T) or opposing bot downrange
      let aimTarget: THREE.Vector3 | null = null;
      if (s.team === 't' && playerPos) {
        aimTarget = playerPos;
      } else {
        const foe = this.targets.find(o => o.soldier.team !== s.team && o.downTimer <= 0);
        if (foe) {
          this.tmpTarget.copy(foe.group.position).add(new THREE.Vector3(0, 1.35, 0));
          aimTarget = this.tmpTarget;
        }
      }

      if (aimTarget) {
        const ax = aimTarget.x - t.group.position.x;
        const az = aimTarget.z - t.group.position.z;
        const targetYaw = Math.atan2(ax, az);
        const relYaw = this.shortestAngleDiff(t.group.rotation.y, targetYaw);
        if (t.pauseTimer > 0 && s.team === 't' && Math.abs(relYaw) < 1.2) {
          t.group.rotation.y += relYaw * Math.min(1, dt * 3.5);
        }
        s.aimYawOffset = THREE.MathUtils.clamp(relYaw, -0.75, 0.75);
        s.aimPitch = 0;
      } else {
        s.aimYawOffset = THREE.MathUtils.lerp(s.aimYawOffset, 0, dt * 5);
        s.aimPitch = 0;
      }

      // Periodic tactical gunfire bursts (muzzle flash + world tracer)
      t.fireCd -= dt;
      if (t.fireCd <= 0 && aimTarget) {
        t.fireCd = 2.0 + Math.random() * 2.4;
        s.triggerShoot();
        s.muzzle.getWorldPosition(this.tmpMuzzle);
        const miss = new THREE.Vector3(
          (Math.random() - 0.5) * 1.4,
          1.25 + (Math.random() - 0.5) * 0.5,
          (Math.random() - 0.5) * 1.4,
        );
        const end = s.team === 't' && playerPos
          ? new THREE.Vector3(playerPos.x, 0, playerPos.z).add(miss)
          : aimTarget.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.9));
        this.onBotFire?.(this.tmpMuzzle.clone(), end, s.team);
      }

      // Drive live every-frame velocity animation
      s.update(dt, time);
    }
  }
}
