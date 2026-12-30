import { buildBazaar, buildOffice, buildArena, buildFrost, buildHarbor, buildRailyard, BAZAAR_META, OFFICE_META, ARENA_META, FROST_META, HARBOR_META, RAILYARD_META,
  buildOasis, buildCitadel, buildValley, buildDowntown, OASIS_META, CITADEL_META, VALLEY_META, DOWNTOWN_META } from './NewMaps';
import * as THREE from 'three';
import { Engine } from '../engine/Engine';
import { PhysicsWorld } from '../engine/Physics';
import { makeSkyTexture } from '../textures/ProceduralTextures';
import { createTacticalSoldier, type HitZone, type TacticalSoldier } from '../characters/ProceduralSoldier';
import type { BotWaypoint, BuiltMap, GameModeId, MapId, MapMeta, SpawnPoint } from './MapBuilder';
import { AssetLoader } from '../engine/AssetLoader';
import { AQUA_META, DUEL_META, buildAqua, buildDuelDeck } from './FunMaps';
import { SILK_META, DAM_META, LODGE_META, buildSilk, buildDam, buildLodge } from './CompMaps';
import { DUSTLINE_META, buildDustline } from './Dustline';
import { MIRAGE_YARD_META, buildMirageYard } from './MirageYard';
import { CARGO_AIM_META, buildCargoAim } from './CargoAim';
import type { ColorGradePreset } from '../engine/PostFX';
import { dressAndBatchMap } from './MapDresser';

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
    desc: 'Rounds, no respawn · plant or defuse the bomb at A or B',
  },
  {
    id: 'tdm',
    name: 'Team Deathmatch',
    badge: 'FAST RESPAWN',
    desc: 'Most team kills before the clock runs out',
  },
  {
    id: 'gungame',
    name: 'Gun Game',
    badge: 'FREE-FOR-ALL',
    desc: 'Kill advances weapon tier: AK → M4 → AWP → Deagle → Knife',
  },
  {
    id: 'zombie',
    name: 'Zombie Infection',
    badge: 'SURVIVAL',
    desc: 'Survive the clock · a bite turns humans into zombies',
  },
  {
    id: 'duel',
    name: 'Deagle Duel',
    badge: '1v1 · 2v2',
    desc: 'Deagle and knife only · quick rounds · first to 8',
  },
  {
    id: 'practice',
    name: 'Practice vs Bots',
    badge: 'WARMUP',
    desc: 'Explore lanes, ramps & angles with low-pressure bots',
  },
];

/** Per-map HDRI IBL + filmic color-grade profiles. */
const MAP_VISUAL_PROFILES: Record<MapId, { hdri: string; envIntensity: number; grade: ColorGradePreset }> = {
  dustline: {
    hdri: 'day',
    envIntensity: 1.0,
    grade: { tint: [1.02, 1.0, 0.98], contrast: 1.02, saturation: 1.02, vignette: 0.08, bloomScale: 0.75 },
  },
  mirage_yard: {
    hdri: 'day',
    envIntensity: 1.0,
    grade: { tint: [1.02, 1.0, 0.98], contrast: 1.02, saturation: 1.02, vignette: 0.08, bloomScale: 0.75 },
  },
  cargo_aim: {
    hdri: 'day',
    envIntensity: 1.0,
    grade: { tint: [0.98, 1.0, 1.02], contrast: 1.02, saturation: 1.02, vignette: 0.08, bloomScale: 0.8 },
  },
  bazaar: {
    hdri: 'day',
    envIntensity: 1.0,
    grade: { tint: [1.02, 1.0, 0.97], contrast: 1.02, saturation: 1.02, vignette: 0.08, bloomScale: 0.8 },
  },
  office: {
    hdri: 'day',
    envIntensity: 1.0,
    grade: { tint: [0.99, 1.0, 1.01], contrast: 1.01, saturation: 1.0, vignette: 0.07, bloomScale: 0.7 },
  },
  arena: {
    hdri: 'day',
    envIntensity: 1.0,
    grade: { tint: [0.99, 1.0, 1.02], contrast: 1.02, saturation: 1.02, vignette: 0.08, bloomScale: 0.8 },
  },
  frost: {
    hdri: 'winter',
    envIntensity: 1.0,
    grade: { tint: [0.97, 1.0, 1.03], contrast: 1.02, saturation: 1.01, vignette: 0.07, bloomScale: 0.65 },
  },
  harbor: {
    hdri: 'sunset',
    envIntensity: 1.0,
    grade: { tint: [1.0, 1.0, 1.0], contrast: 1.02, saturation: 1.03, vignette: 0.08, bloomScale: 0.8 },
  },
  oasis: { hdri: 'day', envIntensity: 1.0, grade: { tint: [1.02, 1.0, 0.98], contrast: 1.02, saturation: 1.03, vignette: 0.08, bloomScale: 0.7 } },
  citadel: { hdri: 'winter', envIntensity: 1.0, grade: { tint: [0.98, 1.0, 1.02], contrast: 1.02, saturation: 1.0, vignette: 0.07, bloomScale: 0.65 } },
  valley: { hdri: 'field', envIntensity: 1.0, grade: { tint: [1.0, 1.01, 0.99], contrast: 1.02, saturation: 1.04, vignette: 0.07, bloomScale: 0.6 } },
  downtown: { hdri: 'day', envIntensity: 1.0, grade: { tint: [0.99, 1.0, 1.01], contrast: 1.03, saturation: 1.01, vignette: 0.08, bloomScale: 0.75 } },
  aqua: { hdri: 'day', envIntensity: 1.0, grade: { tint: [0.99, 1.0, 1.01], contrast: 1.03, saturation: 1.05, vignette: 0.06, bloomScale: 0.6 } },
  duel_deck: { hdri: 'sunset', envIntensity: 1.0, grade: { tint: [1.02, 0.99, 1.01], contrast: 1.04, saturation: 1.04, vignette: 0.1, bloomScale: 0.9 } },
  silk: { hdri: 'day', envIntensity: 1.0, grade: { tint: [1.02, 1.0, 0.98], contrast: 1.03, saturation: 1.03, vignette: 0.08, bloomScale: 0.75 } },
  dam: { hdri: 'field', envIntensity: 1.0, grade: { tint: [0.99, 1.0, 1.02], contrast: 1.03, saturation: 1.02, vignette: 0.08, bloomScale: 0.7 } },
  lodge: { hdri: 'winter', envIntensity: 1.0, grade: { tint: [0.99, 1.0, 1.01], contrast: 1.02, saturation: 1.03, vignette: 0.07, bloomScale: 0.65 } },
  railyard: {
    hdri: 'sunset',
    envIntensity: 0.95,
    grade: { tint: [0.97, 0.99, 1.03], contrast: 1.03, saturation: 1.02, vignette: 0.10, bloomScale: 0.9 },
  },
};

export function buildMapById(mapId: MapId, physics: PhysicsWorld): BuiltMap {
  switch (mapId) {
    case 'mirage_yard': return buildMirageYard(physics);
    case 'cargo_aim': return buildCargoAim(physics);
    case 'bazaar': return buildBazaar(physics);
    case 'office': return buildOffice(physics);
    case 'arena': return buildArena(physics);
    case 'frost': return buildFrost(physics);
    case 'harbor': return buildHarbor(physics);
    case 'railyard': return buildRailyard(physics);
    case 'oasis': return buildOasis(physics);
    case 'citadel': return buildCitadel(physics);
    case 'valley': return buildValley(physics);
    case 'aqua': return buildAqua(physics);
    case 'duel_deck': return buildDuelDeck(physics);
    case 'silk': return buildSilk(physics);
    case 'dam': return buildDam(physics);
    case 'lodge': return buildLodge(physics);
    case 'downtown': return buildDowntown(physics);
    default: return buildDustline(physics);
  }
}

export const MAP_METAS: MapMeta[] = [
  AQUA_META,
  DUEL_META,
  SILK_META,
  DAM_META,
  LODGE_META,
  DUSTLINE_META,
  MIRAGE_YARD_META,
  CARGO_AIM_META,
  BAZAAR_META,
  OFFICE_META,
  ARENA_META,
  FROST_META,
  HARBOR_META,
  RAILYARD_META,
  OASIS_META,
  CITADEL_META,
  VALLEY_META,
  DOWNTOWN_META,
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
  /** Online player driven by network state instead of AI. */
  remoteId?: string;
  netPos?: THREE.Vector3;
  netYaw?: number;
  netPitch?: number;
  /** Seconds the bot has had its current target in sight (reaction time). */
  seeTimer?: number;
  burstLeft?: number;
  /** Bomb mode: a path that overrides the patrol route; `atGoal` once its end is reached. */
  path?: THREE.Vector3[] | null;
  /** Seconds left standing still to fight a target the bot can see. */
  engageT?: number;
  engageRun?: number;
  stuckT?: number;
  engageCool?: number;
  relYawRaw?: number;
  /** Seconds the bot stays alert after being hit (sees all around). */
  alertT?: number;
  /** Display name (kill feed, teammate tag). */
  name?: string;
  /** Angle (rad) between the bot's body and its target after turning this frame. */
  facing?: number;
  pathIdx?: number;
  atGoal?: boolean;
  /** Zombie mode: this bot has been infected. */
  zombie?: boolean;
}

export type Difficulty = 'easy' | 'normal' | 'hard';
/** Bot skill per difficulty: hit chance at close range, reaction time, pause between bursts, damage per hit. */
export const DIFFICULTY: Record<Difficulty, { hit: number; react: number; cd: [number, number]; burst: number; dmg: number; range: number }> = {
  easy: { hit: 0.22, react: 1.1, cd: [1.8, 3.2], burst: 2, dmg: 12, range: 30 },
  normal: { hit: 0.38, react: 0.65, cd: [1.1, 2.2], burst: 3, dmg: 17, range: 40 },
  hard: { hit: 0.55, react: 0.32, cd: [0.6, 1.3], burst: 4, dmg: 23, range: 50 },
};

/** Zombie strength per difficulty: health, run speed (m/s), bite damage to the player. */
export const ZOMBIE: Record<Difficulty, { hp: number; speed: number; dmg: number }> = {
  easy: { hp: 220, speed: 3.6, dmg: 20 },
  normal: { hp: 300, speed: 4.1, dmg: 28 },
  hard: { hp: 400, speed: 4.6, dmg: 36 },
};

/** Rotten skin, dark rags, glowing eyes, no gun. */
function zombify(s: TacticalSoldier) {
  const skin = new THREE.Color(0x7fae5a), rag = new THREE.Color(0x3b3a2a);
  s.root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]).map(mt => {
      const c = (mt as THREE.MeshStandardMaterial).clone();
      if ((m as unknown as THREE.SkinnedMesh).isSkinnedMesh) {
        if (mt.name === 'skin') c.color.setRGB(0.42, 0.56, 0.34);
        else if (mt.name === 'cloth') c.color.setRGB(0.55, 0.5, 0.42);
        else c.color.multiplyScalar(0.7);
        return c;
      }
      if (c.color) c.color.multiply(c.map ? skin : new THREE.Color(1, 1, 1)).lerp(c.map ? skin : rag, c.map ? 0.25 : 0.55);
      return c;
    });
    m.material = Array.isArray(m.material) ? mats : mats[0];
  });
  if (s.muzzle.parent) s.muzzle.parent.visible = false;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  const head = s.joints.headPivot;
  for (const dx of [-0.07, 0.07]) {
    const human = s.root.getObjectByProperty('isSkinnedMesh', true) !== undefined;
    const e = new THREE.Mesh(new THREE.SphereGeometry(human ? 0.0135 : 0.025, 8, 6), eyeMat);
    if (human) e.position.set(Math.sign(dx) * 0.032, 0.094, 0.121); else e.position.set(dx, 0.08, 0.13);
    head?.add(e);
  }
}

/** Duel bots hold a Deagle instead of their rifle. */
function givePistol(s: TacticalSoldier) {
  const gltf = AssetLoader.getCached('deagle_fp'), hold = s.muzzle.parent;
  if (!gltf || !hold) { void AssetLoader.ensure('deagle_fp').then(g => { if (g && s.muzzle.parent) givePistol(s); }); return; }
  for (const o of hold.children) if (o !== s.muzzle) o.visible = false;
  const gun = gltf.scene.clone();
  gun.rotation.y = Math.PI;
  hold.add(gun);
}

const BOT_NAMES = ['Aziz', 'Bobur', 'Sardor', 'Jasur', 'Timur', 'Dilshod', 'Rustam', 'Sanjar', 'Otabek', 'Ulug\'bek', 'Farrux', 'Botir'];

function makeNameTag(name: string, team: 'ct' | 't') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  g.font = 'bold 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(0,0,0,0.75)';
  g.strokeText(name, 128, 32);
  g.fillStyle = team === 'ct' ? '#8cc8ff' : '#ffc37a';
  g.fillText(name, 128, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(1.1, 0.275, 1);
  sprite.position.y = 2.25;
  sprite.renderOrder = 10;
  return sprite;
}

/**
 * Runtime map & bot orchestrator:
 * - Loads/unloads the 9 multi-lane tactical maps into scene + physics
 * - Refits sun shadows, HDRI IBL, fog, color grading, and radar metadata per map
 * - Runs articulated CT/T bots with elevation climbing (`getGroundY`) and LOS checks
 */
export class MapManager {
  currentMap: BuiltMap | null = null;
  currentMapId: MapId = 'dustline';
  currentModeId: GameModeId = 'defusal';
  readonly targets: BotTarget[] = [];

  onBotFire: ((from: THREE.Vector3, to: THREE.Vector3, team: 'ct' | 't') => void) | null = null;
  /** A bot bullet hit the player. */
  onPlayerHit: ((dmg: number, from: THREE.Vector3, headshot: boolean, team: 'ct' | 't', shooter?: BotTarget) => void) | null = null;
  difficulty: Difficulty = 'normal';
  /** Players per side in Deagle Duel. */
  duelSize = 1;
  /** Team the bots treat as "the player's" (enemy bots shoot at the player). */
  playerTeam: 'ct' | 't' = 'ct';
  /** A zombie bit a human bot (it is now a zombie). */
  onInfect: ((victim: BotTarget, by: BotTarget) => void) | null = null;

  private tmpMuzzle = new THREE.Vector3();
  private tmpTarget = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();

  constructor(private engine: Engine, private physics: PhysicsWorld) {
    this.engine.scene.background = makeSkyTexture();
  }

  /** Builds and activates a map + mode, returning the player spawn point. */
  loadMap(mapId: MapId, modeId: GameModeId, bots = true): SpawnPoint {
    // Clean old map group
    if (this.currentMap) {
      this.engine.scene.remove(this.currentMap.group);
      this.currentMap = null;
    }
    this.targets.length = 0;
    this.physics.clear();

    // Build selected map
    const built = buildMapById(mapId, this.physics);
    if (modeId === 'duel') built.group.children.filter(o => o.name === 'site-decal').forEach(o => o.removeFromParent());
    dressAndBatchMap(built, this.physics);

    this.currentMap = built;
    this.currentMapId = mapId;
    this.currentModeId = modeId;
    this.engine.scene.add(built.group);

    // Tune lighting shadow frustum, HDRI IBL, fog & color grade per map
    const m = built.meta;
    this.engine.fitShadowFrustum(m.shadowHalfW, m.shadowHalfH, 6, 155);
    this.engine.sun.target.position.set(
      (m.bounds.minX + m.bounds.maxX) * 0.5,
      0,
      (m.bounds.minZ + m.bounds.maxZ) * 0.5,
    );
    this.engine.sun.target.updateMatrixWorld();
    this.engine.scene.fog = new THREE.FogExp2(m.fogColor, m.fogDensity);
    this.applyAtmosphere(m.atmo, mapId);

    // Spawn articulated bots tuned to mode
    if (bots) this.spawnBotsForMode(built, modeId);

    // Return appropriate player spawn
    const spawn = modeId === 'gungame'
      ? built.dmSpawns[0]
      : (this.playerTeam === 't' ? built.tSpawns[0] : built.ctSpawns[0]);
    return { ...spawn };
  }

  private stepPos = new THREE.Vector3();
  private stepDelta = new THREE.Vector3();
  /**
   * Moves a bot with the same wall collision as the player (slides along walls, climbs steps).
   * Returns true when it has made almost no progress for a second (stuck).
   */
  private botStep(t: BotTarget, vx: number, vz: number, dt: number): boolean {
    const p = t.group.position;
    const before = this.stepPos.copy(p);
    const bx = before.x, bz = before.z;
    const d = this.stepDelta.set(vx * dt, -6 * dt, vz * dt);
    const pos = p.clone();
    const n = Math.max(1, Math.ceil(Math.hypot(d.x, d.z) / 0.2));
    d.divideScalar(n);
    for (let i = 0; i < n; i++) this.physics.moveBody(pos, d, 0.28, 1.7, 0.5);
    p.copy(pos);
    const moved = Math.hypot(p.x - bx, p.z - bz), want = Math.hypot(vx, vz) * dt;
    t.stuckT = moved < want * 0.3 ? (t.stuckT ?? 0) + dt : Math.max(0, (t.stuckT ?? 0) - dt * 2);
    if (t.stuckT > 1) { t.stuckT = 0; return true; }
    return false;
  }

  private applyAtmosphere(a: MapMeta['atmo'], mapId: MapId) {
    const e = this.engine;
    const profile = MAP_VISUAL_PROFILES[mapId] ?? MAP_VISUAL_PROFILES.dustline;

    e.scene.background = makeSkyTexture(a?.sky);
    e.setMapEnvironment(profile.hdri, a?.sky, profile.envIntensity, a?.sun?.pos ?? [32, 54, 24]);
    e.setColorGrade(profile.grade);

    e.sun.color.setHex(a?.sun?.color ?? 0xfff0d4);
    e.sun.intensity = a?.sun?.intensity ?? 2.85;
    const sp = a?.sun?.pos ?? [32, 54, 24];
    const t = e.sun.target.position;
    e.sun.position.set(t.x + sp[0], sp[1], t.z + sp[2]);

    e.hemi.color.setHex(a?.hemi?.sky ?? 0xbcdbff);
    e.hemi.groundColor.setHex(a?.hemi?.ground ?? 0x9e774d);
    e.hemi.intensity = (a?.hemi?.intensity ?? 0.78) * 0.55; // the photo sky already gives most of the fill light
    e.renderer.toneMappingExposure = a?.exposure ?? 1.05;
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
    // The player fills one slot of their own side, so that side gets one bot fewer
    let routes = modeId === 'practice'
      ? built.botRoutes.filter(r => r.team === 't').slice(0, 5)
      : built.botRoutes;
    if (modeId === 'duel') {
      const mine = built.botRoutes.filter(r => r.team === this.playerTeam), foes = built.botRoutes.filter(r => r.team !== this.playerTeam);
      routes = [...mine.slice(0, this.duelSize - 1), ...foes.slice(0, this.duelSize)];
    } else if (modeId !== 'practice' && modeId !== 'gungame' && this.playerTeam === 't') {
      const ts = built.botRoutes.filter(r => r.team === 't').slice(0, 4);
      const cts = built.botRoutes.filter(r => r.team === 'ct');
      routes = [...ts, ...cts, { ...cts[0], variant: cts[0].variant + 1 }];
    }

    for (const route of routes) {
      const start = route.waypoints[0];
      // Stand on the floor at the route start (never on a roof above it)
      const groundY = this.physics.getGroundY(start.x, start.z, 2.6);
      const yaw = route.spawnYaw ?? (route.team === 't' ? Math.PI : 0);

      // Zombie mode: everyone starts human, on the player's side
      const team = modeId === 'zombie' ? 'ct' : route.team;
      const soldier = createTacticalSoldier(team, route.variant + (modeId === 'zombie' && route.team === 't' ? 3 : 0));
      if (modeId === 'duel') givePistol(soldier);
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
      t.name = BOT_NAMES[this.targets.length % BOT_NAMES.length];
      // Teammates carry a floating name tag so you can tell friend from foe at a glance
      if (modeId !== 'gungame' && modeId !== 'practice' && team === this.playerTeam) group.add(makeNameTag(t.name, team));
      this.targets.push(t);
    }
  }

  /** Adds an online player's body; its pose follows `netPos/netYaw/netPitch`. */
  addRemote(id: string, team: 'ct' | 't', variant: number, name: string, showTag: boolean): BotTarget | null {
    if (!this.currentMap) return null;
    this.removeRemote(id);
    const soldier = createTacticalSoldier(team, variant);
    const group = soldier.root;
    if (showTag) group.add(makeNameTag(name, team));
    group.visible = false; // until the first state packet arrives
    this.currentMap.group.add(group);
    const t: BotTarget = {
      soldier, group, hp: 100, maxHp: 100, downTimer: 0, waypoints: [], wpIndex: 0, pauseTimer: 0, fireCd: 0,
      spawnPos: new THREE.Vector3(), spawnYaw: 0,
      remoteId: id, netPos: new THREE.Vector3(), netYaw: 0, netPitch: 0,
    };
    for (const hm of soldier.hitMeshes) hm.userData.target = t;
    this.targets.push(t);
    return t;
  }

  removeRemote(id: string) {
    const i = this.targets.findIndex(t => t.remoteId === id);
    if (i < 0) return;
    this.currentMap?.group.remove(this.targets[i].group);
    this.targets.splice(i, 1);
  }

  /** Bomb rounds: dead bots stay down until the next round. */
  noRespawn = false;
  /** Bots don't move or shoot (round freeze time). */
  frozen = false;
  /** Every bot/remote kill: victim and the killer's team. */
  onKill: ((victim: BotTarget, killerTeam: 'ct' | 't' | null, killer?: BotTarget, headshot?: boolean) => void) | null = null;

  /** Moves any bot standing on the player's spawn spot a few steps aside, so nobody blocks your view. */
  makeRoom(pos: THREE.Vector3) {
    for (const t of this.targets) {
      if (t.remoteId) continue;
      const p = t.group.position;
      if (Math.hypot(p.x - pos.x, p.z - pos.z) > 1.8 || Math.abs(p.y - pos.y) > 1.5) continue;
      found: for (const r of [2.4, 3.2, 4.2]) {
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + 0.3;
          const x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r;
          const y = this.physics.getGroundY(x, z, pos.y + 0.6);
          if (Math.abs(y - pos.y) > 0.6) continue;
          if (this.physics.colliders.some(c => x + 0.4 > c.min.x && x - 0.4 < c.max.x && z + 0.4 > c.min.z && z - 0.4 < c.max.z && y + 0.3 < c.max.y && y + 1.8 > c.min.y)) continue;
          if (this.targets.some(o => o !== t && Math.hypot(o.group.position.x - x, o.group.position.z - z) < 1.2)) continue;
          p.set(x, y, z);
          t.spawnPos.set(x, y, z);
          break found;
        }
      }
    }
  }

  resetBots() {
    for (const t of this.targets) {
      if (t.remoteId) continue;
      t.hp = t.maxHp;
      t.downTimer = 0;
      t.group.position.copy(t.spawnPos);
      t.group.rotation.y = t.spawnYaw;
      t.wpIndex = t.waypoints.length > 1 ? 1 : 0;
      t.pauseTimer = 0.3 + Math.random() * 1.2;
      t.fireCd = 1.2 + Math.random() * 1.5;
      t.path = null;
      t.atGoal = false;
      t.seeTimer = 0;
      t.soldier.respawn();
    }
  }

  /** Sends a bot along a path (bomb carrier, defuser, guard). */
  /** Zombie mode: turns a human bot into a zombie where it stands. */
  infect(t: BotTarget) {
    const map = this.currentMap;
    if (!map || t.zombie || t.remoteId) return;
    const pos = t.group.position.clone(), yaw = t.group.rotation.y;
    map.group.remove(t.group);
    const s = createTacticalSoldier('t', 40 + this.targets.indexOf(t));
    zombify(s);
    s.root.position.copy(pos);
    s.root.rotation.y = yaw;
    map.group.add(s.root);
    for (const hm of s.hitMeshes) hm.userData.target = t;
    t.soldier = s;
    t.group = s.root;
    t.zombie = true;
    t.hp = t.maxHp = ZOMBIE[this.difficulty].hp;
    t.path = null; t.engageT = 0; t.seeTimer = 0; t.burstLeft = 0; t.fireCd = 0.8;
    // Dead zombies come back at the Terrorist spawn
    const sp = map.tSpawns[this.targets.indexOf(t) % map.tSpawns.length];
    t.spawnPos = new THREE.Vector3(sp.x, sp.y, sp.z);
    t.spawnYaw = sp.yaw;
  }

  /** Zombie AI: run at the nearest human (straight when in sight, else along the planned path) and bite. */
  private updateZombie(t: BotTarget, dt: number, time: number, playerPos?: THREE.Vector3) {
    const s = t.soldier, Z = ZOMBIE[this.difficulty];
    const me = t.group.position;
    let prey: BotTarget | null = null, preyPos: THREE.Vector3 | null = null, bd = 1e9;
    if (playerPos) { bd = Math.hypot(playerPos.x - me.x, playerPos.z - me.z); preyPos = playerPos; }
    for (const h of this.targets) {
      if (h.zombie || h.remoteId || h.downTimer > 0) continue;
      const d = Math.hypot(h.group.position.x - me.x, h.group.position.z - me.z);
      if (d < bd) { bd = d; prey = h; preyPos = h.group.position; }
    }
    let goal: THREE.Vector3 | null = null;
    if (preyPos && bd < 16) {
      const eye = this.tmpMuzzle.set(me.x, me.y + 1.4, me.z);
      if (this.hasLineOfSight(eye, this.tmpTarget.set(preyPos.x, preyPos.y + 1.2, preyPos.z))) goal = preyPos;
    }
    if (!goal && t.path) {
      const wp = t.path[Math.min(t.pathIdx ?? 0, t.path.length - 1)];
      if (Math.hypot(wp.x - me.x, wp.z - me.z) < 0.5) {
        if ((t.pathIdx ?? 0) >= t.path.length - 1) t.atGoal = true; else t.pathIdx = (t.pathIdx ?? 0) + 1;
      }
      goal = wp;
    }
    if (goal && bd > 0.9 && !this.frozen) {
      const dx = goal.x - me.x, dz = goal.z - me.z, dist = Math.hypot(dx, dz) || 1;
      const vx = (dx / dist) * Z.speed, vz = (dz / dist) * Z.speed;
      if (this.botStep(t, vx, vz, dt)) { t.path = null; t.atGoal = true; }
      s.velocity.set(vx, 0, vz);
      t.group.rotation.y += this.shortestAngleDiff(t.group.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
    } else {
      s.velocity.set(0, 0, 0);
      if (preyPos) t.group.rotation.y += this.shortestAngleDiff(t.group.rotation.y, Math.atan2(preyPos.x - me.x, preyPos.z - me.z)) * Math.min(1, dt * 8);
    }
    s.aimYawOffset = 0;
    s.aimPitch = 0.25; // arms forward
    t.fireCd -= dt;
    if (preyPos && bd < 1.3 && Math.abs(preyPos.y - me.y) < 1.4 && t.fireCd <= 0) {
      t.fireCd = 0.9;
      if (prey) { this.infect(prey); this.onInfect?.(prey, t); }
      else this.onPlayerHit?.(Z.dmg, me.clone(), false, 't', t);
    }
    s.update(dt, time);
  }

  setPath(t: BotTarget, path: THREE.Vector3[] | null) {
    t.path = path && path.length ? path : null;
    t.pathIdx = 0;
    t.atGoal = false;
  }

  clearBots() {
    for (const t of this.targets) this.currentMap?.group.remove(t.group);
    this.targets.length = 0;
  }

  /** Called instead of applying damage when an online player is hit (their game decides). */
  onRemoteDamage: ((target: BotTarget, dmg: number, headshot: boolean, dir: THREE.Vector3) => void) | null = null;

  private updateRemote(t: BotTarget, dt: number, time: number) {
    const s = t.soldier;
    if (t.downTimer > 0) {
      s.velocity.set(0, 0, 0);
      s.update(dt, time);
      return;
    }
    const k = Math.min(1, dt * 14);
    const p = t.group.position;
    const dx = t.netPos!.x - p.x, dz = t.netPos!.z - p.z;
    if (dx * dx + dz * dz > 25) p.copy(t.netPos!); // teleport (respawn)
    else p.lerp(t.netPos!, k);
    s.velocity.set(dx * 10, 0, dz * 10).clampLength(0, 6);
    t.group.rotation.y += this.shortestAngleDiff(t.group.rotation.y, t.netYaw!) * k;
    s.aimYawOffset = 0;
    s.aimPitch = THREE.MathUtils.clamp(t.netPitch!, -0.6, 0.6);
    s.update(dt, time);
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
    // Arms holding the rifle cover the chest: a shot that carries on into the torso or head counts as that
    let zone = ud.hitZone;
    if (zone === 'limb') {
      const behind = hits.find(o => o.object.userData.target === ud.target && o.object.userData.hitZone !== 'limb' && o.distance - h.distance < 0.7);
      if (behind) zone = behind.object.userData.hitZone as HitZone;
    }
    return { target: ud.target, zone, point: h.point, distance: h.distance };
  }

  damageTarget(target: BotTarget, dmg: number, hitDir?: THREE.Vector3, headshot = false) {
    if (target.downTimer > 0) return false;
    if (target.remoteId) {
      this.onRemoteDamage?.(target, dmg, headshot, hitDir ?? new THREE.Vector3());
      return false;
    }
    target.hp -= dmg;
    target.alertT = 3;
    if (target.hp <= 0) {
      target.hp = 0;
      target.downTimer = target.zombie ? 3.5 : this.noRespawn ? 1e9 : this.currentModeId === 'tdm' || this.currentModeId === 'gungame' ? 2.4 : 4.2;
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
    this.currentMap?.tick?.(dt, time, this.engine.camera.position);
    for (const t of this.targets) {
      const s = t.soldier;
      if (t.remoteId) {
        this.updateRemote(t, dt, time);
        continue;
      }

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

      if (t.zombie) {
        if (menuMode) { s.velocity.set(0, 0, 0); s.update(dt, time); } else this.updateZombie(t, dt, time, playerPos);
        continue;
      }

      // Waypoint patrol with smooth stairs/platform height following
      if (this.frozen) {
        s.velocity.set(0, 0, 0);
      } else if ((t.engageT ?? 0) > 0) {
        // In a firefight: stand and shoot instead of walking on
        t.engageT! -= dt;
        s.velocity.set(0, 0, 0);
      } else if (t.path) {
        const wp = t.path[Math.min(t.pathIdx ?? 0, t.path.length - 1)];
        const dx = wp.x - t.group.position.x;
        const dz = wp.z - t.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.3) {
          if ((t.pathIdx ?? 0) >= t.path.length - 1) t.atGoal = true;
          else t.pathIdx = (t.pathIdx ?? 0) + 1;
          s.velocity.set(0, 0, 0);
        } else {
          const spd = 3.1;
          const vx = (dx / dist) * spd, vz = (dz / dist) * spd;
          if (this.botStep(t, vx, vz, dt)) {
            // Blocked for a while: let the round logic plan a new way from here
            t.path = null; t.atGoal = true;
          }
          s.velocity.set(vx, 0, vz);
          t.group.rotation.y += this.shortestAngleDiff(t.group.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
        }
      } else if (t.pauseTimer > 0) {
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
          if (this.botStep(t, vx, vz, dt)) {
            // Stuck on a corner: give up on this waypoint and head for the next one
            t.wpIndex = (t.wpIndex + 1) % t.waypoints.length;
          }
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

      let targetBot: BotTarget | null = null;
      if (s.team !== this.playerTeam && playerPos) {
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
          targetBot = foe;
        }
      }

      if (aimTarget) {
        const ax = aimTarget.x - t.group.position.x;
        const az = aimTarget.z - t.group.position.z;
        const targetYaw = Math.atan2(ax, az);
        let relYaw = this.shortestAngleDiff(t.group.rotation.y, targetYaw);
        t.relYawRaw = relYaw;
        // Turn the whole body toward a target in view (or a close one), so you see them face you first
        const seen = (t.seeTimer ?? 0) > 0;
        if (seen || (t.pauseTimer > 0 && Math.abs(relYaw) < 1.3)) {
          const turn = Math.sign(relYaw) * Math.min(Math.abs(relYaw), dt * (seen ? 5.5 : 3.5));
          t.group.rotation.y += turn;
          relYaw -= turn;
        }
        t.facing = Math.abs(relYaw);
        s.aimYawOffset = THREE.MathUtils.clamp(relYaw, -0.75, 0.75);
        s.aimPitch = THREE.MathUtils.clamp((aimTarget.y - (t.group.position.y + 1.45)) / Math.max(2, bestDist), -0.35, 0.35);
      } else {
        s.aimYawOffset = THREE.MathUtils.lerp(s.aimYawOffset, 0, dt * 5);
        s.aimPitch = 0;
      }

      // LOS-gated gunfire bursts so bots don't shoot through walls
      const D = DIFFICULTY[this.difficulty];
      const inView = (t.seeTimer ?? 0) > 0 || Math.abs(t.relYawRaw ?? 0) < 1.9 || bestDist < 5 || (t.alertT ?? 0) > 0;
      if (t.alertT) t.alertT = Math.max(0, t.alertT - dt);
      const visible = !!aimTarget && inView && bestDist < D.range && this.currentModeId !== 'practice' && this.hasLineOfSight(myEye, aimTarget);
      t.seeTimer = visible ? (t.seeTimer ?? 0) + dt : 0;
      t.engageCool = Math.max(0, (t.engageCool ?? 0) - dt);
      if (visible && !this.frozen && !t.path && t.engageCool <= 0) {
        t.engageT = 0.7;
        t.engageRun = (t.engageRun ?? 0) + dt;
        if (t.engageRun > 3) { t.engageRun = 0; t.engageT = 0; t.engageCool = 2.5; }
      } else if (!visible) t.engageRun = 0;
      t.fireCd -= dt;
      // Only shoots once the body actually faces the target
      if (visible && aimTarget && t.fireCd <= 0 && t.seeTimer >= D.react && !this.frozen && (t.facing ?? 0) < 0.3) {
        const duel = this.currentModeId === 'duel';
        if (!t.burstLeft) t.burstLeft = duel ? 1 : D.burst;
        t.burstLeft--;
        t.fireCd = t.burstLeft > 0 ? 0.11 : D.cd[0] + Math.random() * (D.cd[1] - D.cd[0]);
        s.triggerShoot();
        s.muzzle.getWorldPosition(this.tmpMuzzle);
        const moving = s.velocity.lengthSq() > 0.5 ? 0.7 : 1;
        const chance = D.hit * moving * THREE.MathUtils.clamp(1.25 - bestDist / D.range, 0.25, 1.1);
        const hit = Math.random() < chance;
        const spread = hit ? 0.25 : 1.4;
        const end = aimTarget.clone().add(new THREE.Vector3(
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * spread * 0.5,
          (Math.random() - 0.5) * spread,
        ));
        this.onBotFire?.(this.tmpMuzzle.clone(), end, s.team);
        if (hit) {
          const hs = Math.random() < 0.12;
          const dmg = Math.round(D.dmg * (duel ? 2.2 : 1) * (hs ? 2.5 : 1) * (0.85 + Math.random() * 0.3));
          if (targetBot) {
            this.tmpDir.copy(targetBot.group.position).sub(t.group.position).normalize();
            if (this.damageTarget(targetBot, dmg, this.tmpDir.clone(), hs)) this.onKill?.(targetBot, s.team, t, hs);
          } else {
            this.onPlayerHit?.(dmg, t.group.position.clone(), hs, s.team, t);
          }
        }
      } else if (!visible) {
        t.burstLeft = 0;
      }

      s.update(dt, time);
    }
  }
}
