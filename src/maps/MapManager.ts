import * as THREE from 'three';
import { Engine } from '../engine/Engine';
import { PhysicsWorld } from '../engine/Physics';
import { makeSkyTexture } from '../textures/ProceduralTextures';
import { createTacticalSoldier, type HitZone, type TacticalSoldier } from '../characters/ProceduralSoldier';
import type { BotWaypoint, BuiltMap, GameModeId, MapId, MapMeta, SpawnPoint } from './MapBuilder';
import { DUSTLINE_META, buildDustline } from './Dustline';
import { MIRAGE_YARD_META, buildMirageYard } from './MirageYard';
import { CARGO_AIM_META, buildCargoAim } from './CargoAim';

export interface GameModeMeta {
  id: GameModeId;
  name: string;
  badge: string;
  desc: string;
}

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'defusal',
    name: 'Bomb Defusal 5v5',
    badge: 'COMPETITIVE',
    desc: 'Classic CT vs T lanes with A & B bombsites',
  },
  {
    id: 'tdm',
    name: 'Team Deathmatch',
    badge: 'FAST RESPAWN',
    desc: 'High-tempo squad skirmishes across the map',
  },
  {
    id: 'gungame',
    name: 'Gun Game',
    badge: 'FREE-FOR-ALL',
    desc: 'Kill advances weapon tier: AK → M4 → AWP → Deagle → Knife',
  },
  {
    id: 'practice',
    name: 'Practice vs Bots',
    badge: 'WARMUP',
    desc: 'Explore lanes, ramps & angles with low-pressure bots',
  },
];

export const MAP_METAS: MapMeta[] = [
  DUSTLINE_META,
  MIRAGE_YARD_META,
  CARGO_AIM_META,
];

export interface BotTarget {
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
 * Runtime map & bot orchestrator:
 * - Loads/unloads the 3 multi-lane CS2-style tactical maps into scene + physics
 * - Refits sun shadows, fog, and radar metadata per map
 * - Runs articulated CT/T bots with elevation climbing (`getGroundY`) and LOS checks
 */
export class MapManager {
  currentMap: BuiltMap | null = null;
  currentMapId: MapId = 'dustline';
  currentModeId: GameModeId = 'defusal';
  readonly targets: BotTarget[] = [];

  onBotFire: ((from: THREE.Vector3, to: THREE.Vector3, team: 'ct' | 't') => void) | null = null;

  private tmpMuzzle = new THREE.Vector3();
  private tmpTarget = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();

  constructor(private engine: Engine, private physics: PhysicsWorld) {
    this.engine.scene.background = makeSkyTexture();
  }

  /** Builds and activates a map + mode, returning the player spawn point. */
  loadMap(mapId: MapId, modeId: GameModeId): SpawnPoint {
    // Clean old map group
    if (this.currentMap) {
      this.engine.scene.remove(this.currentMap.group);
      this.currentMap = null;
    }
    this.targets.length = 0;
    this.physics.clear();

    // Build selected map
    let built: BuiltMap;
    if (mapId === 'mirage_yard') built = buildMirageYard(this.physics);
    else if (mapId === 'cargo_aim') built = buildCargoAim(this.physics);
    else built = buildDustline(this.physics);

    this.currentMap = built;
    this.currentMapId = mapId;
    this.currentModeId = modeId;
    this.engine.scene.add(built.group);

    // Tune lighting shadow frustum & atmospheric fog per map
    const m = built.meta;
    this.engine.fitShadowFrustum(m.shadowHalfW, m.shadowHalfH, 6, 155);
    this.engine.sun.target.position.set(
      (m.bounds.minX + m.bounds.maxX) * 0.5,
      0,
      (m.bounds.minZ + m.bounds.maxZ) * 0.5,
    );
    this.engine.sun.target.updateMatrixWorld();
    this.engine.scene.fog = new THREE.FogExp2(m.fogColor, m.fogDensity);

    // Spawn articulated bots tuned to mode
    this.spawnBotsForMode(built, modeId);

    // Return appropriate player spawn
    const spawn = modeId === 'gungame'
      ? built.dmSpawns[0]
      : built.ctSpawns[0];
    return { ...spawn };
  }

  respawnAllBots() {
    if (!this.currentMap) return;
    for (const old of this.targets) {
      this.currentMap.group.remove(old.group);
    }
    this.targets.length = 0;
    this.spawnBotsForMode(this.currentMap, this.currentModeId);
  }

  private spawnBotsForMode(built: BuiltMap, modeId: GameModeId) {
    // Limit bot count in practice; full 5T + 4CT (player is 5th CT) in defusal/tdm
    const routes = modeId === 'practice'
      ? built.botRoutes.filter(r => r.team === 't').slice(0, 5)
      : built.botRoutes;

    for (const route of routes) {
      const start = route.waypoints[0];
      const groundY = this.physics.getGroundY(start.x, start.z, 10);
      const yaw = route.spawnYaw ?? (route.team === 't' ? Math.PI : 0);

      const soldier = createTacticalSoldier(route.team, route.variant);
      const group = soldier.root;
      group.position.set(start.x, groundY, start.z);
      group.rotation.y = yaw;
      built.group.add(group);

      const t: BotTarget = {
        soldier,
        group,
        hp: 100,
        maxHp: 100,
        downTimer: 0,
        waypoints: route.waypoints,
        wpIndex: route.waypoints.length > 1 ? 1 : 0,
        pauseTimer: 0.6 + Math.random() * 1.4,
        fireCd: 1.5 + Math.random() * 2.4,
        spawnPos: new THREE.Vector3(start.x, groundY, start.z),
        spawnYaw: yaw,
      };
      for (const hm of soldier.hitMeshes) {
        hm.userData.target = t;
      }
      this.targets.push(t);
    }
  }

  getZoneName(x: number, z: number): string {
    if (!this.currentMap) return 'STRIKE 2';
    for (const zn of this.currentMap.zones) {
      if (x >= zn.minX && x <= zn.maxX && z >= zn.minZ && z <= zn.maxZ) {
        return `${this.currentMap.meta.name} · ${zn.name}`;
      }
    }
    return this.currentMap.meta.name;
  }

  raycastTargets(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number) {
    const ray = new THREE.Raycaster(origin, dir, 0.1, maxDist);
    const meshes: THREE.Object3D[] = [];
    for (const t of this.targets) {
      if (t.downTimer <= 0) meshes.push(...t.soldier.hitMeshes);
    }
    const hits = ray.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const h = hits[0];
    const ud = h.object.userData as { target: BotTarget; hitZone: HitZone };
    return { target: ud.target, zone: ud.hitZone, point: h.point, distance: h.distance };
  }

  damageTarget(target: BotTarget, dmg: number, hitDir?: THREE.Vector3, headshot = false) {
    if (target.downTimer > 0) return false;
    target.hp -= dmg;
    if (target.hp <= 0) {
      target.hp = 0;
      target.downTimer = this.currentModeId === 'tdm' || this.currentModeId === 'gungame' ? 2.4 : 4.2;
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

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    this.tmpDir.copy(to).sub(from);
    const dist = this.tmpDir.length();
    if (dist < 0.5) return true;
    this.tmpDir.divideScalar(dist);
    const hit = this.physics.raycast(from, this.tmpDir, dist - 0.35);
    if (hit !== null) return false;
    return !this.sightBlocker?.(from, to);
  }

  /** Optional extra vision blocker (smoke clouds). */
  sightBlocker: ((from: THREE.Vector3, to: THREE.Vector3) => boolean) | null = null;

  update(dt: number, time: number, playerPos?: THREE.Vector3, menuMode = false) {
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
          t.wpIndex = t.waypoints.length > 1 ? 1 : 0;
          t.pauseTimer = 0.8 + Math.random() * 1.1;
          t.fireCd = 1.6 + Math.random() * 2.0;
          s.respawn();
        }
        continue;
      }

      // Waypoint patrol with smooth stairs/platform height following
      if (t.pauseTimer > 0) {
        t.pauseTimer -= dt;
        s.velocity.set(0, 0, 0);
      } else if (t.waypoints.length > 1) {
        const wp = t.waypoints[t.wpIndex];
        const dx = wp.x - t.group.position.x;
        const dz = wp.z - t.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.28) {
          t.pauseTimer = wp.pause;
          t.wpIndex = (t.wpIndex + 1) % t.waypoints.length;
          s.velocity.set(0, 0, 0);
        } else {
          const spd = Math.max(1.9, wp.speed);
          const vx = (dx / dist) * spd;
          const vz = (dz / dist) * spd;
          t.group.position.x += vx * dt;
          t.group.position.z += vz * dt;
          const targetY = this.physics.getGroundY(t.group.position.x, t.group.position.z, t.group.position.y + 0.78);
          t.group.position.y = THREE.MathUtils.lerp(t.group.position.y, targetY, Math.min(1, dt * 14));
          s.velocity.set(vx, 0, vz);
          const moveYaw = Math.atan2(dx, dz);
          t.group.rotation.y += this.shortestAngleDiff(t.group.rotation.y, moveYaw) * Math.min(1, dt * 6);
        }
      }

      // Skip combat targeting/firing while Play Menu orbits in the background
      if (menuMode) {
        s.aimYawOffset = THREE.MathUtils.lerp(s.aimYawOffset, 0, dt * 4);
        s.aimPitch = 0;
        s.update(dt, time);
        continue;
      }

      // Aim at nearest opposing bot or player (if T)
      let aimTarget: THREE.Vector3 | null = null;
      let bestDist = 42;
      const myEye = this.tmpMuzzle.set(t.group.position.x, t.group.position.y + 1.45, t.group.position.z);

      if (s.team === 't' && playerPos) {
        const pd = myEye.distanceTo(playerPos);
        if (pd < bestDist) {
          bestDist = pd;
          this.tmpTarget.set(playerPos.x, playerPos.y + 1.35, playerPos.z);
          aimTarget = this.tmpTarget;
        }
      }
      for (const foe of this.targets) {
        if (foe.soldier.team === s.team || foe.downTimer > 0) continue;
        const fd = t.group.position.distanceTo(foe.group.position);
        if (fd < bestDist) {
          bestDist = fd;
          this.tmpTarget.set(foe.group.position.x, foe.group.position.y + 1.35, foe.group.position.z);
          aimTarget = this.tmpTarget;
        }
      }

      if (aimTarget) {
        const ax = aimTarget.x - t.group.position.x;
        const az = aimTarget.z - t.group.position.z;
        const targetYaw = Math.atan2(ax, az);
        const relYaw = this.shortestAngleDiff(t.group.rotation.y, targetYaw);
        if (t.pauseTimer > 0 && Math.abs(relYaw) < 1.3) {
          t.group.rotation.y += relYaw * Math.min(1, dt * 3.5);
        }
        s.aimYawOffset = THREE.MathUtils.clamp(relYaw, -0.75, 0.75);
        s.aimPitch = THREE.MathUtils.clamp((aimTarget.y - (t.group.position.y + 1.45)) / Math.max(2, bestDist), -0.35, 0.35);
      } else {
        s.aimYawOffset = THREE.MathUtils.lerp(s.aimYawOffset, 0, dt * 5);
        s.aimPitch = 0;
      }

      // LOS-gated gunfire bursts so bots don't shoot through walls
      t.fireCd -= dt;
      if (t.fireCd <= 0 && aimTarget) {
        t.fireCd = 2.0 + Math.random() * 2.4;
        if (this.currentModeId !== 'practice' && this.hasLineOfSight(myEye, aimTarget)) {
          s.triggerShoot();
          s.muzzle.getWorldPosition(this.tmpMuzzle);
          const end = aimTarget.clone().add(new THREE.Vector3(
            (Math.random() - 0.5) * 1.1,
            (Math.random() - 0.5) * 0.45,
            (Math.random() - 0.5) * 1.1,
          ));
          this.onBotFire?.(this.tmpMuzzle.clone(), end, s.team);
        }
      }

      s.update(dt, time);
    }
  }
}
