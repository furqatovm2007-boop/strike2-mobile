import * as THREE from 'three';
import { PhysicsWorld } from '../engine/Physics';
import type { TextureKind } from '../textures/ProceduralTextures';
import { MapBuilder, type BotRoute, type BuiltMap, type MapMeta, type PreviewRect, type SpawnPoint, type ZoneRect } from './MapBuilder';

/**
 * Data-driven maps: every solid is listed once and drives both the 3D build and the
 * lobby / radar preview, so the two can never disagree.
 */
interface Solid {
  x: number; z: number; w: number; d: number; h: number;
  tex: TextureKind; y?: number;
  kind: 'wall' | 'cover' | 'container' | 'elevated';
  surface?: 'stone' | 'concrete' | 'metal' | 'wood';
}
interface MapSpec {
  meta: Omit<MapMeta, 'previewRects' | 'previewSites' | 'previewSpawns'>;
  floor: { tex: TextureKind; tile?: number };
  perimeterTex: TextureKind; perimeterH: number;
  solids: Solid[];
  stairs?: Parameters<MapBuilder['stairs']>[];
  decals?: { text: string; x: number; y: number; z: number; rot: number; color: string }[];
  sites: { id: 'A' | 'B'; x: number; z: number; y?: number }[];
  navPaths?: [number, number][][];
  ct: SpawnPoint[]; t: SpawnPoint[]; extraDm?: SpawnPoint[];
  zones: ZoneRect[];
  routes: BotRoute[];
  orbit: { r: number; h: number };
}

const W = (x: number, z: number, w: number, d: number, h: number, tex: TextureKind, surface: Solid['surface'] = 'stone'): Solid => ({ x, z, w, d, h, tex, kind: 'wall', surface });
const C = (x: number, z: number, s = 1.1, h = s): Solid => ({ x, z, w: s, d: s, h, tex: 'crate', kind: 'cover', surface: 'wood' });
const L = (x: number, z: number, w: number, d: number, h: number, tex: TextureKind): Solid => ({ x, z, w, d, h, tex, kind: 'cover', surface: 'stone' });
const route = (team: 'ct' | 't', variant: number, pts: [number, number][], speed = 3): BotRoute =>
  ({ team, variant, waypoints: pts.map(([x, z], i) => ({ x, z, speed: speed + (i % 2) * 0.2, pause: 0.8 + (i % 3) * 0.4 })) });
const sp = (x: number, z: number, team: 'ct' | 't', y = 0): SpawnPoint => ({ x, y, z, yaw: team === 'ct' ? Math.PI : 0 });

function metaFor(spec: MapSpec): MapMeta {
  const previewRects: PreviewRect[] = spec.solids.map(s => ({ x: s.x, z: s.z, w: s.w, d: s.d, kind: s.kind }));
  return {
    ...spec.meta,
    previewRects,
    previewSites: spec.sites.map(s => ({ id: s.id, x: s.x, z: s.z })),
    previewSpawns: [
      { team: 'ct', x: spec.ct[0].x, z: spec.ct[0].z },
      { team: 't', x: spec.t[0].x, z: spec.t[0].z },
    ],
  };
}

function build(spec: MapSpec, physics: PhysicsWorld): BuiltMap {
  const b = new MapBuilder(physics);
  const { minX, maxX, minZ, maxZ } = spec.meta.bounds;
  const w = maxX - minX, d = maxZ - minZ, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  b.floor(w, d, spec.floor.tex, cx, 0, cz, spec.floor.tile ?? 3.2);
  const H = spec.perimeterH, T = spec.perimeterTex;
  b.wall(minX, minZ, maxX, minZ, H, 1.2, T);
  b.wall(minX, maxZ, maxX, maxZ, H, 1.2, T);
  b.wall(minX, minZ, minX, maxZ, H, 1.2, T);
  b.wall(maxX, minZ, maxX, maxZ, H, 1.2, T);
  for (const s of spec.solids) {
    const y0 = s.y ?? 0;
    if (s.kind === 'elevated') b.platform(s.x, y0 + s.h, s.z, s.w, s.d, s.tex, s.surface ?? 'concrete', y0 === 0);
    else b.block(s.x, y0 + s.h / 2, s.z, s.w, s.h, s.d, s.tex, s.surface ?? 'stone', s.kind === 'wall' ? 'wall' : 'cover');
  }
  for (const st of spec.stairs ?? []) b.stairs(...st);
  for (const dc of spec.decals ?? []) b.wallDecal(dc.text, dc.x, dc.y, dc.z, dc.rot, 2.8, 1.0, dc.color);
  for (const s of spec.sites) b.siteDecal(s.id, s.x, s.y ?? 0, s.z, 3.6);
  return {
    meta: metaFor(spec),
    group: b.group,
    ctSpawns: spec.ct,
    tSpawns: spec.t,
    dmSpawns: [...spec.ct, ...spec.t, ...(spec.extraDm ?? [])],
    sites: spec.sites.map(s => ({ id: s.id, x: s.x, y: s.y ?? 0, z: s.z, radius: 3.6 })),
    navPaths: spec.navPaths?.map(pl => pl.map(([x, z]) => ({ x, z }))),
    zones: spec.zones,
    botRoutes: spec.routes,
    orbitCenter: new THREE.Vector3(cx, 1.5, cz),
    orbitRadius: spec.orbit.r,
    orbitHeight: spec.orbit.h,
  };
}

// ---------------- SAMARKAND BAZAAR ----------------
const BAZAAR: MapSpec = {
  meta: {
    id: 'bazaar', name: 'SAMARKAND BAZAAR', subtitle: 'Market Alleys · Domed Plaza · Two Bombsites', theme: 'OLD CITY DEFUSAL',
    bounds: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 }, radarScale: 1.55, shadowHalfW: 38, shadowHalfH: 38,
    fogColor: 0xe9d8b8, fogDensity: 0.0075,
  },
  floor: { tex: 'sandFloor', tile: 3.4 }, perimeterTex: 'sandstone', perimeterH: 7.5,
  solids: [
    // Four market blocks framing three lanes + a cross street
    W(-11, -12, 10, 13, 6.5, 'plaster'), W(-11, 12, 10, 13, 6.5, 'plaster'),
    W(11, -12, 10, 13, 6.5, 'plaster'), W(11, 12, 10, 13, 6.5, 'plaster'),
    // Corner houses narrowing the alleys
    W(-26, -19, 6, 8, 5.5, 'brick'), W(26, 19, 6, 8, 5.5, 'brick'),
    W(-26, 21, 6, 6, 5.5, 'sandstone'), W(26, -21, 6, 6, 5.5, 'sandstone'),
    // Plaza fountain + market stall counters
    L(0, 0, 3, 3, 1.0, 'tiles'),
    L(-3.5, 9.5, 3.2, 1.0, 1.1, 'crate'), L(3.5, -9.5, 3.2, 1.0, 1.1, 'crate'),
    L(-22, 6, 1.0, 3.2, 1.1, 'crate'), L(22, -6, 1.0, 3.2, 1.1, 'crate'),
    // Bombsite A (west, CT side) and B (east, CT side) cover
    C(-22, -10), C(-19.8, -12.2, 1.2, 1.6), C(-23.6, -13, 1.0),
    C(22, -10), C(19.8, -12.2, 1.2, 1.6), C(23.6, -13, 1.0),
    // Lane cover
    C(-24, 14), C(24, 12), C(-2.6, 16), C(2.8, -17), C(-19, 0, 1.0), C(19, 2, 1.0),
  ],
  decals: [
    { text: 'A ←', x: -16.4, y: 2.2, z: -4, rot: Math.PI / 2, color: '#f59e0b' },
    { text: 'B →', x: 16.4, y: 2.2, z: -4, rot: -Math.PI / 2, color: '#38bdf8' },
    { text: 'REGISTAN', x: 0, y: 4.5, z: 29.3, rot: Math.PI, color: '#f59e0b' },
  ],
  sites: [{ id: 'A', x: -21.5, z: -11.5 }, { id: 'B', x: 21.5, z: -11.5 }],
  ct: [sp(-4, -26, 'ct'), sp(4, -26, 'ct'), sp(0, -27, 'ct'), sp(-8, -26, 'ct'), sp(8, -26, 'ct')],
  t: [sp(0, 26, 't'), sp(-4, 26, 't'), sp(4, 26, 't'), sp(-8, 26, 't'), sp(8, 26, 't')],
  extraDm: [sp(-21, 0, 'ct'), sp(21, 0, 't'), sp(0, -4, 'ct')],
  zones: [
    { name: 'A SITE', minX: -30, maxX: -16, minZ: -18, maxZ: -4 },
    { name: 'B SITE', minX: 16, maxX: 30, minZ: -18, maxZ: -4 },
    { name: 'PLAZA', minX: -6, maxX: 6, minZ: -6, maxZ: 6 },
    { name: 'CT SPAWN', minX: -30, maxX: 30, minZ: -30, maxZ: -19 },
    { name: 'T SPAWN', minX: -30, maxX: 30, minZ: 19, maxZ: 30 },
    { name: 'WEST ALLEY', minX: -30, maxX: -16, minZ: -4, maxZ: 19 },
    { name: 'EAST ALLEY', minX: 16, maxX: 30, minZ: -4, maxZ: 19 },
    { name: 'MID', minX: -6, maxX: 6, minZ: -19, maxZ: 19 },
  ],
  routes: [
    route('t', 0, [[-21, 24], [-21, 4], [-20, -8]]),
    route('t', 1, [[2.2, 24], [2.2, 7], [2.2, -6]]),
    route('t', 2, [[21, 24], [21, 4], [20, -8]]),
    route('t', 3, [[-1, 24], [-1, 4], [-18, 3], [-1, 4]]),
    route('t', 4, [[4, 24], [4, 1], [18, 1], [4, 1]]),
    route('ct', 0, [[-17.5, -25], [-17.5, -12], [-17.5, -4]]),
    route('ct', 1, [[17.5, -25], [17.5, -12], [17.5, -4]]),
    route('ct', 2, [[0, -25], [0, -9], [0, -5]]),
    route('ct', 3, [[-3, -25], [-3, -4], [-15, -1], [-3, -4]]),
  ],
  orbit: { r: 40, h: 24 },
};

// ---------------- HIGHRISE OFFICE ----------------
const zLine = (z: number, tex: TextureKind): Solid[] => [
  W(-19.5, z, 9, 0.5, 3.4, tex), W(-7, z, 8, 0.5, 3.4, tex), W(7, z, 8, 0.5, 3.4, tex), W(19.5, z, 9, 0.5, 3.4, tex),
];
const OFFICE: MapSpec = {
  meta: {
    id: 'office', name: 'HIGHRISE OFFICE', subtitle: 'Cubicles · Glass Rooms · Tight Doors', theme: 'INDOOR CQB',
    bounds: { minX: -24, maxX: 24, minZ: -21, maxZ: 21 }, radarScale: 1.75, shadowHalfW: 30, shadowHalfH: 28,
    fogColor: 0xd6dde6, fogDensity: 0.006,
  },
  floor: { tex: 'tiles', tile: 2.2 }, perimeterTex: 'plaster', perimeterH: 4.2,
  solids: [
    ...zLine(-7, 'plaster'), ...zLine(7, 'plaster'),
    // Meeting-room dividers in the CT and T wings
    W(-8, -14, 0.5, 6, 3.4, 'plaster'), W(8, -14, 0.5, 6, 3.4, 'plaster'),
    W(-8, 14, 0.5, 6, 3.4, 'plaster'), W(8, 14, 0.5, 6, 3.4, 'plaster'),
    // Open-plan cubicles (waist-high partitions)
    L(-6, -3, 3.4, 0.25, 1.35, 'plaster'), L(-6, 3, 3.4, 0.25, 1.35, 'plaster'),
    L(6, -3, 3.4, 0.25, 1.35, 'plaster'), L(6, 3, 3.4, 0.25, 1.35, 'plaster'),
    L(-7.6, 0, 0.25, 6, 1.35, 'plaster'), L(7.6, 0, 0.25, 6, 1.35, 'plaster'),
    // Server racks at the sites
    L(-21, -2.5, 1.0, 2.2, 2.2, 'metal'), L(-17.5, 2.6, 2.2, 1.0, 2.2, 'metal'),
    L(21, 2.5, 1.0, 2.2, 2.2, 'metal'), L(17.5, -2.6, 2.2, 1.0, 2.2, 'metal'),
    // Desks
    L(-16, -15, 2.4, 1.2, 0.8, 'crate'), L(16, -15, 2.4, 1.2, 0.8, 'crate'),
    L(-16, 15, 2.4, 1.2, 0.8, 'crate'), L(16, 15, 2.4, 1.2, 0.8, 'crate'),
    C(-1.8, -12), C(1.8, 12),
  ],
  decals: [
    { text: 'A ←', x: -13, y: 2.0, z: -6.7, rot: 0, color: '#f59e0b' },
    { text: 'B →', x: 13, y: 2.0, z: -6.7, rot: 0, color: '#38bdf8' },
  ],
  sites: [{ id: 'A', x: -19, z: 0 }, { id: 'B', x: 19, z: 0 }],
  ct: [sp(-3, -18, 'ct'), sp(3, -18, 'ct'), sp(0, -19, 'ct'), sp(-12, -18, 'ct'), sp(12, -18, 'ct')],
  t: [sp(0, 18, 't'), sp(-3, 18, 't'), sp(3, 18, 't'), sp(-12, 18, 't'), sp(12, 18, 't')],
  zones: [
    { name: 'A SERVERS', minX: -24, maxX: -11, minZ: -7, maxZ: 7 },
    { name: 'B SERVERS', minX: 11, maxX: 24, minZ: -7, maxZ: 7 },
    { name: 'OPEN PLAN', minX: -11, maxX: 11, minZ: -7, maxZ: 7 },
    { name: 'CT WING', minX: -24, maxX: 24, minZ: -21, maxZ: -7 },
    { name: 'T WING', minX: -24, maxX: 24, minZ: 7, maxZ: 21 },
  ],
  routes: [
    route('t', 0, [[-13, 17], [-13, 8], [-13, 0], [-18, 0], [-13, 0]], 2.8),
    route('t', 1, [[0, 17], [0, 7], [0, -5]], 2.8),
    route('t', 2, [[13, 17], [13, 8], [13, 0], [18, 0], [13, 0]], 2.8),
    route('t', 3, [[-1, 17], [-1, 5], [-9, 5], [-9.5, 0], [-9, 5], [-1, 5]], 2.8),
    route('ct', 0, [[-13, -18], [-13, -8], [-13, 0]], 2.8),
    route('ct', 1, [[13, -18], [13, -8], [13, 0]], 2.8),
    route('ct', 2, [[0, -18], [0, -8], [0, -1]], 2.8),
  ],
  orbit: { r: 34, h: 26 },
};

// ---------------- PIT ARENA ----------------
const ARENA: MapSpec = {
  meta: {
    id: 'arena', name: 'PIT ARENA', subtitle: 'Symmetric Towers · Center Bridge · Fast Rounds', theme: 'AIM / TDM',
    bounds: { minX: -20, maxX: 20, minZ: -24, maxZ: 24 }, radarScale: 2.0, shadowHalfW: 26, shadowHalfH: 30,
    fogColor: 0xc9d3dd, fogDensity: 0.008,
  },
  floor: { tex: 'concrete', tile: 3.0 }, perimeterTex: 'brick', perimeterH: 6,
  solids: [
    // Side towers you can climb
    { x: -14, z: 0, w: 6, d: 10, h: 2.6, tex: 'concrete', kind: 'elevated' },
    { x: 14, z: 0, w: 6, d: 10, h: 2.6, tex: 'concrete', kind: 'elevated' },
    // Center pillars ring
    W(-4, -4, 1.4, 1.4, 4.5, 'brick'), W(4, -4, 1.4, 1.4, 4.5, 'brick'),
    W(-4, 4, 1.4, 1.4, 4.5, 'brick'), W(4, 4, 1.4, 1.4, 4.5, 'brick'),
    // Lane walls
    W(-8, -13, 6, 0.8, 3, 'brick'), W(8, 13, 6, 0.8, 3, 'brick'),
    W(8, -13, 6, 0.8, 3, 'brick'), W(-8, 13, 6, 0.8, 3, 'brick'),
    { x: 0, z: -17, w: 7.5, d: 2.6, h: 2.6, tex: 'containerBlue', kind: 'container', surface: 'metal' },
    { x: 0, z: 17, w: 7.5, d: 2.6, h: 2.6, tex: 'containerRed', kind: 'container', surface: 'metal' },
    C(0, 0, 1.3, 1.0), C(-9, -6), C(9, 6), C(-9, 7, 1.0), C(9, -7, 1.0),
  ],
  stairs: [
    // Start low out in the lane and climb onto the tower tops
    [-14, -10, '+z', 3.2, 5, 0, 2.6, 'concrete', 'concrete', true],
    [14, 10, '-z', 3.2, 5, 0, 2.6, 'concrete', 'concrete', true],
  ],
  sites: [{ id: 'A', x: -14, z: 0, y: 2.6 }, { id: 'B', x: 14, z: 0, y: 2.6 }],
  navPaths: [
    [[-18.2, 8], [-18.2, -9], [-14, -12], [-14, -9], [-14, -6], [-14, -3], [-14, 0]],
    [[18.2, -8], [18.2, 9], [14, 12], [14, 9], [14, 6], [14, 3], [14, 0]],
  ],
  ct: [sp(-4, -21, 'ct'), sp(4, -21, 'ct'), sp(0, -21.5, 'ct'), sp(-10, -21, 'ct'), sp(10, -21, 'ct')],
  t: [sp(0, 21, 't'), sp(-4, 21, 't'), sp(4, 21, 't'), sp(-10, 21, 't'), sp(10, 21, 't')],
  extraDm: [sp(-14, 0, 'ct', 2.6), sp(14, 0, 't', 2.6)],
  zones: [
    { name: 'WEST TOWER', minX: -20, maxX: -10, minZ: -8, maxZ: 8 },
    { name: 'EAST TOWER', minX: 10, maxX: 20, minZ: -8, maxZ: 8 },
    { name: 'PIT', minX: -10, maxX: 10, minZ: -10, maxZ: 10 },
    { name: 'CT BASE', minX: -20, maxX: 20, minZ: -24, maxZ: -10 },
    { name: 'T BASE', minX: -20, maxX: 20, minZ: 10, maxZ: 24 },
  ],
  routes: [
    route('t', 0, [[-6, 20], [-2.5, 10], [-2.5, -8], [-2.5, 10]]),
    route('t', 1, [[6, 20], [2.5, 10], [2.5, -8], [2.5, 10]]),
    route('t', 2, [[-18.2, 20], [-18.2, 7]]),
    route('t', 3, [[18.2, 20], [18.2, -7]]),
    route('ct', 0, [[-6, -20], [-2.5, -10], [-2, 0], [-2.5, -10]]),
    route('ct', 1, [[6, -20], [2.5, -10], [2, 0], [2.5, -10]]),
    route('ct', 2, [[-18.2, -20], [-18.2, -7]]),
  ],
  orbit: { r: 30, h: 20 },
};

export const BAZAAR_META = metaFor(BAZAAR);
export const OFFICE_META = metaFor(OFFICE);
export const ARENA_META = metaFor(ARENA);
export const buildBazaar = (p: PhysicsWorld) => build(BAZAAR, p);
export const buildOffice = (p: PhysicsWorld) => build(OFFICE, p);
export const buildArena = (p: PhysicsWorld) => build(ARENA, p);
