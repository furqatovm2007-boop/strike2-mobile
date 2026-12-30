import * as THREE from 'three';
import { firCrown, leafCrown, palmCrown } from './Foliage';
import { PhysicsWorld } from '../engine/Physics';
import type { WeaponId } from '../weapons/WeaponDefs';
import type { TextureKind } from '../textures/ProceduralTextures';
import { MapBuilder, type BotRoute, type BuiltMap, type MapMeta, type PreviewRect, type SpawnPoint, type ZoneRect } from './MapBuilder';

/**
 * Data-driven maps: every solid is listed once and drives both the 3D build and the
 * lobby / radar preview, so the two can never disagree.
 */
export interface Solid {
  x: number; z: number; w: number; d: number; h: number;
  tex: TextureKind; y?: number;
  kind: 'wall' | 'cover' | 'container' | 'elevated';
  surface?: 'stone' | 'concrete' | 'metal' | 'wood';
}
export interface MapSpec {
  meta: Omit<MapMeta, 'previewRects' | 'previewSites' | 'previewSpawns'>;
  floor: { tex: TextureKind; tile?: number };
  perimeterTex: TextureKind; perimeterH: number;
  /** Unseen barrier above a low parapet, up to this height. */
  barrierH?: number;
  pickups?: [WeaponId, number, number][];
  solids: Solid[];
  stairs?: Parameters<MapBuilder['stairs']>[];
  decals?: { text: string; x: number; y: number; z: number; rot: number; color: string }[];
  sites: { id: 'A' | 'B'; x: number; z: number; y?: number }[];
  navPaths?: [number, number][][];
  ct: SpawnPoint[]; t: SpawnPoint[]; extraDm?: SpawnPoint[];
  zones: ZoneRect[];
  routes: BotRoute[];
  orbit: { r: number; h: number };
  /** Non-gameplay dressing (trees, lamps, cranes, snow); may return a per-frame tick. */
  extras?: (b: MapBuilder) => BuiltMap['tick'] | void;
}

export const W = (x: number, z: number, w: number, d: number, h: number, tex: TextureKind, surface: Solid['surface'] = 'stone'): Solid => ({ x, z, w, d, h, tex, kind: 'wall', surface });
export const C = (x: number, z: number, s = 1.1, h = s): Solid => ({ x, z, w: s, d: s, h, tex: 'crate', kind: 'cover', surface: 'wood' });
export const L = (x: number, z: number, w: number, d: number, h: number, tex: TextureKind): Solid => ({ x, z, w, d, h, tex, kind: 'cover', surface: 'stone' });
export const route = (team: 'ct' | 't', variant: number, pts: [number, number][], speed = 3): BotRoute =>
  ({ team, variant, waypoints: pts.map(([x, z], i) => ({ x, z, speed: speed + (i % 2) * 0.2, pause: 0.8 + (i % 3) * 0.4 })) });
export const sp = (x: number, z: number, team: 'ct' | 't', y = 0): SpawnPoint => ({ x, y, z, yaw: team === 'ct' ? Math.PI : 0 });

export function metaFor(spec: MapSpec): MapMeta {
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

export function build(spec: MapSpec, physics: PhysicsWorld): BuiltMap {
  const b = new MapBuilder(physics);
  const { minX, maxX, minZ, maxZ } = spec.meta.bounds;
  const w = maxX - minX, d = maxZ - minZ, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  b.floor(w, d, spec.floor.tex, cx, 0, cz, spec.floor.tile ?? 3.2);
  const H = spec.perimeterH, T = spec.perimeterTex;
  b.wall(minX, minZ, maxX, minZ, H, 1.2, T);
  b.wall(minX, maxZ, maxX, maxZ, H, 1.2, T);
  b.wall(minX, minZ, minX, maxZ, H, 1.2, T);
  b.wall(maxX, minZ, maxX, maxZ, H, 1.2, T);
  if (spec.barrierH) {
    const bh = spec.barrierH - H, y = H + bh / 2;
    for (const [x, z, sx, sz] of [[cx, minZ, w, 1.2], [cx, maxZ, w, 1.2], [minX, cz, 1.2, d], [maxX, cz, 1.2, d]])
      physics.addBox(new THREE.Vector3(x, y, z), new THREE.Vector3(sx, bh, sz), 'stone', 'ignore');
  }
  for (const s of spec.solids) {
    const y0 = s.y ?? 0;
    if (s.kind === 'elevated') b.platform(s.x, y0 + s.h, s.z, s.w, s.d, s.tex, s.surface ?? 'concrete', y0 === 0);
    else b.block(s.x, y0 + s.h / 2, s.z, s.w, s.h, s.d, s.tex, s.surface ?? 'stone', s.kind === 'wall' ? 'wall' : 'cover');
  }
  for (const st of spec.stairs ?? []) b.stairs(...st);
  for (const dc of spec.decals ?? []) b.wallDecal(dc.text, dc.x, dc.y, dc.z, dc.rot, 2.8, 1.0, dc.color);
  for (const s of spec.sites) b.siteDecal(s.id, s.x, s.y ?? 0, s.z, 3.6);
  const tick = spec.extras?.(b) || undefined;
  return {
    tick,
    meta: metaFor(spec),
    group: b.group,
    ctSpawns: spec.ct,
    tSpawns: spec.t,
    dmSpawns: [...spec.ct, ...spec.t, ...(spec.extraDm ?? [])],
    sites: spec.sites.map(s => ({ id: s.id, x: s.x, y: s.y ?? 0, z: s.z, radius: 3.6 })),
    navPaths: spec.navPaths?.map(pl => pl.map(([x, z]) => ({ x, z }))),
    zones: spec.zones,
    botRoutes: spec.routes,
    pickups: spec.pickups,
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
    fogColor: 0xf0d2a4, fogDensity: 0.0075, accent: '#f5b041',
    atmo: {
      sky: { stops: [[0, '#2a5d9c'], [0.3, '#76a7d8'], [0.46, '#f3d7a8'], [0.51, '#f6c486'], [0.62, '#c99a63'], [1, '#8a6440']], sun: { x: 330, y: 195, r: 110, color: '255, 214, 150' }, clouds: { n: 24, color: '255,236,210' } },
      sun: { color: 0xffd29a, intensity: 2.9, pos: [36, 34, 26] },
      hemi: { sky: 0xc6dcff, ground: 0xa87a48, intensity: 0.8 },
    },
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
    fogColor: 0xd6dde6, fogDensity: 0.006, accent: '#9fb4c8',
    atmo: {
      sky: { stops: [[0, '#5c7ea6'], [0.4, '#a9c2dc'], [0.5, '#dfe7ef'], [1, '#8d97a3']], clouds: { n: 34, color: '245,248,252' } },
      sun: { color: 0xf4f8ff, intensity: 2.3 },
      hemi: { sky: 0xe6eef8, ground: 0x8a8e94, intensity: 1.05 },
    },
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
    fogColor: 0xbac6d2, fogDensity: 0.009, accent: '#e74c3c',
    atmo: {
      sky: { stops: [[0, '#3c4a5e'], [0.35, '#7c8ba0'], [0.5, '#c4ccd6'], [1, '#5f6670']], clouds: { n: 46, color: '210,216,224' } },
      sun: { color: 0xe8eef8, intensity: 2.0, pos: [20, 60, 30] },
      hemi: { sky: 0xc8d4e4, ground: 0x6c6460, intensity: 1.0 },
    },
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


// ================= Dressing helpers (decoration only, cheap on mobile) =================
let glowTex: THREE.CanvasTexture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Plain material, shared between equal requests so the static batcher can merge the parts. */
export const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const key = color + JSON.stringify(extra);
  let m = matCache.get(key);
  if (!m) matCache.set(key, m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1, ...extra }));
  return m;
};
const DARK_METAL = mat(0x2b3036, { metalness: 0.7, roughness: 0.45 });

function glow(b: MapBuilder, x: number, y: number, z: number, color: number, size: number) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  sp.position.set(x, y, z); sp.scale.setScalar(size);
  b.group.add(sp);
  return sp;
}

/** Street / yard lamp: pole + warm emissive head + glow halo + light pool on the ground. */
export function lamp(b: MapBuilder, x: number, z: number, h = 5, color = 0xffd9a0, collide = true) {
  if (collide) b.block(x, h / 2, z, 0.22, h, 0.22, 'metal', 'metal', 'cover');
  else { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, h, 8), DARK_METAL); p.position.set(x, h / 2, z); b.group.add(p); }
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.12), DARK_METAL); arm.position.set(x + 0.4, h, z); b.group.add(arm);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.26), mat(color, { emissive: color, emissiveIntensity: 2.2 }));
  head.position.set(x + 0.78, h - 0.08, z); b.group.add(head);
  glow(b, x + 0.78, h - 0.25, z, color, 2.6);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(x + 0.78, 0.03, z); b.group.add(pool);
}

/** Solid but unseen: the visible trunk is thinner than its collider. */
function trunkCollider(b: MapBuilder, x: number, z: number) {
  b.physics.addBox(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0.45, 2.4, 0.45), 'wood', 'cover');
}

/** Snow-dusted pine; `collide` adds a trunk collider when it stands inside the play area. */
export function pine(b: MapBuilder, x: number, z: number, h = 6, collide = false) {
  if (collide) trunkCollider(b, x, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, h * 0.94, 8), mat(0x4a3a2c, { roughness: 0.95 }));
  trunk.position.set(x, h * 0.47, z); b.group.add(trunk);
  const crown = firCrown(h, true, Math.round(x * 7 + z * 13 + 5000));
  crown.position.set(x, 0, z); b.group.add(crown);
}

/** Gantry crane towering over the yard (decoration, outside the walls). */
function crane(b: MapBuilder, x: number, z: number, rotY: number, color = 0xd9a21b) {
  const g = new THREE.Group();
  const m = mat(color, { metalness: 0.5, roughness: 0.5 });
  for (const [lx, lz] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 18, 0.5), m); leg.position.set(lx, 9, lz); g.add(leg);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 30), m); beam.position.set(0, 18.5, 6); g.add(beam);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2), mat(0xe8e2d0)); cab.position.set(0, 17, 4); g.add(cab);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.06, 8, 0.06), DARK_METAL); cable.position.set(0, 13.5, 12); g.add(cable);
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 6), mat(0x2c6aa0, { metalness: 0.5 })); box.position.set(0, 8.4, 12); g.add(box);
  const tip = glow(b, 0, 0, 0, 0xff3030, 1.4); g.add(tip); tip.position.set(0, 19.6, 20.5);
  g.position.set(x, 0, z); g.rotation.y = rotY;
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = false; });
  b.group.add(g);
  return tip;
}

/** Railway track along X (sleepers + two rails), flat on the floor. */
function track(b: MapBuilder, z: number, x0: number, x1: number) {
  const len = x1 - x0, cx = (x0 + x1) / 2;
  const wood = mat(0x4b3a2c), steel = mat(0x9aa1a8, { metalness: 0.85, roughness: 0.35 });
  const n = Math.floor(len / 0.9);
  const sleeper = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.08, 2.4), wood, n);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { m4.makeTranslation(x0 + 0.45 + i * 0.9, 0.04, z); sleeper.setMatrixAt(i, m4); }
  sleeper.receiveShadow = true; b.group.add(sleeper);
  for (const dz of [-0.72, 0.72]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.1), steel); rail.position.set(cx, 0.12, z + dz); b.group.add(rail);
  }
}

/** Wheels + couplers under a container to make it read as a rail wagon. */
function wagonDress(b: MapBuilder, x: number, z: number, len: number) {
  const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.18, 14);
  const wm = DARK_METAL;
  for (const dx of [-len / 2 + 1.2, -len / 2 + 2.2, len / 2 - 2.2, len / 2 - 1.2]) for (const dz of [-0.72, 0.72]) {
    const w = new THREE.Mesh(wheel, wm); w.rotation.x = Math.PI / 2; w.position.set(x + dx, 0.42, z + dz); b.group.add(w);
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(len + 0.8, 0.25, 2.2), wm); frame.position.set(x, 0.86, z); b.group.add(frame);
}

/** Water plane with a slow shimmer (outside the walls). */
export function water(b: MapBuilder, x: number, z: number, w: number, d: number) {
  const m = new THREE.MeshStandardMaterial({ color: 0x1d4a63, roughness: 0.12, metalness: 0.6, transparent: true, opacity: 0.92 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 1, 1), m);
  p.rotation.x = -Math.PI / 2; p.position.set(x, -0.6, z); b.group.add(p);
  return m;
}

/** Falling snow that follows the camera (one Points draw call). */
export function snowfall(b: MapBuilder) {
  const N = 900, R = 22, H = 14;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * R * 2; pos[i * 3 + 1] = Math.random() * H; pos[i * 3 + 2] = (Math.random() - 0.5) * R * 2; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.15, map: glowTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
  pts.frustumCulled = false;
  b.group.add(pts);
  return (dt: number, time: number, cam: THREE.Vector3) => {
    pts.position.set(cam.x, 0, cam.z);
    const a = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      let y = pos[i * 3 + 1] - dt * (1.1 + (i % 5) * 0.18);
      if (y < 0) y += H;
      pos[i * 3 + 1] = y;
      pos[i * 3] += Math.sin(time * 0.7 + i) * dt * 0.25;
    }
    a.needsUpdate = true;
  };
}

// ---------------- FROST OUTPOST ----------------
const cabin = (x: number, z: number, w: number, d: number, h = 4.2): Solid[] => [
  W(x, z, w, d, h, 'planks', 'wood'),
  { x, z, w: w + 0.6, d: d + 0.6, h: 0.35, y: h, tex: 'snow', kind: 'wall', surface: 'stone' },
];
const FROST: MapSpec = {
  meta: {
    id: 'frost', name: 'FROST OUTPOST', subtitle: 'Snowy Cabins · Fuel Depot · Radar Hill', theme: 'WINTER DEFUSAL',
    bounds: { minX: -28, maxX: 28, minZ: -28, maxZ: 28 }, radarScale: 1.65, shadowHalfW: 36, shadowHalfH: 36,
    fogColor: 0xd9e3ee, fogDensity: 0.0125, accent: '#7cc4ff',
    atmo: {
      sky: { stops: [[0, '#4f6f9c'], [0.3, '#8eaed3'], [0.48, '#e3e9f2'], [0.52, '#f2e4e0'], [0.62, '#d9e2ec'], [1, '#c3cfdc']], sun: { x: 120, y: 205, r: 80, color: '255, 214, 180' }, clouds: { n: 40, color: '240,244,250' } },
      sun: { color: 0xffe1c4, intensity: 2.1, pos: [-40, 30, -26] },
      hemi: { sky: 0xdbe8ff, ground: 0xc7d3e2, intensity: 1.0 },
      exposure: 1.02,
    },
  },
  floor: { tex: 'snow', tile: 4 }, perimeterTex: 'concrete', perimeterH: 3.6,
  solids: [
    ...cabin(-11, -12, 9, 10), ...cabin(11, -12, 9, 10),
    ...cabin(-11, 12, 9, 10), ...cabin(11, 12, 9, 10),
    // Mid: snowed-in supply truck bed + low rock walls
    { x: 0, z: 0, w: 2.6, d: 6.5, h: 2.6, tex: 'containerGreen', kind: 'container', surface: 'metal' },
    L(-3.6, 8.5, 3, 1, 1.0, 'concrete'), L(3.6, -8.5, 3, 1, 1.0, 'concrete'),
    // A: fuel depot (west)
    { x: -22, z: -13, w: 6, d: 2.4, h: 2.4, tex: 'containerRed', kind: 'container', surface: 'metal' },
    C(-19, -9.5, 1.2, 1.2), C(-24.2, -8.8), C(-18.4, -14.8, 1.0),
    // B: radar station (east)
    W(23, -13, 4, 4, 2.2, 'concrete'), C(19.4, -9.6, 1.2, 1.4), C(24.4, -8.8), C(18.6, -14.6, 1.0),
    // Lane cover (snow drifts + crates)
    L(-22, 4, 2.6, 1.4, 1.1, 'snow'), L(22, 3, 2.6, 1.4, 1.1, 'snow'),
    C(-24, 16), C(24, 15), C(-2.8, 18), C(2.8, -18), C(-19, -1, 1.0), C(19, 1, 1.0),
  ],
  decals: [
    { text: 'A ←', x: -15.8, y: 2.2, z: -4, rot: Math.PI / 2, color: '#f59e0b' },
    { text: 'B →', x: 15.8, y: 2.2, z: -4, rot: -Math.PI / 2, color: '#38bdf8' },
  ],
  sites: [{ id: 'A', x: -21, z: -10.5 }, { id: 'B', x: 21, z: -10.5 }],
  ct: [sp(0, -25, 'ct'), sp(4, -24, 'ct'), sp(-4, -24, 'ct'), sp(-8, -24, 'ct'), sp(8, -24, 'ct')],
  t: [sp(0, 24, 't'), sp(-4, 24, 't'), sp(4, 24, 't'), sp(-8, 24, 't'), sp(8, 24, 't')],
  extraDm: [sp(-20, 2, 'ct'), sp(20, 2, 't'), sp(0, -6, 'ct')],
  zones: [
    { name: 'FUEL DEPOT', minX: -28, maxX: -15.5, minZ: -18, maxZ: -4 },
    { name: 'RADAR', minX: 15.5, maxX: 28, minZ: -18, maxZ: -4 },
    { name: 'MID', minX: -6.5, maxX: 6.5, minZ: -17, maxZ: 17 },
    { name: 'CT CAMP', minX: -28, maxX: 28, minZ: -28, maxZ: -17 },
    { name: 'T CAMP', minX: -28, maxX: 28, minZ: 17, maxZ: 28 },
    { name: 'WEST WOODS', minX: -28, maxX: -15.5, minZ: -4, maxZ: 17 },
    { name: 'EAST WOODS', minX: 15.5, maxX: 28, minZ: -4, maxZ: 17 },
  ],
  routes: [
    route('t', 0, [[-20, 22], [-19.5, 6], [-20, -7]]),
    route('t', 1, [[2.4, 22], [2.4, 6], [2.6, -6]]),
    route('t', 2, [[20, 22], [19.5, 6], [20, -7]]),
    route('t', 3, [[-1, 22], [-1, 5], [-17, 4.5], [-1, 5]]),
    route('t', 4, [[4.5, 22], [4.5, 4], [17, 4.5], [4.5, 4]]),
    route('ct', 0, [[-17, -23], [-17, -12], [-17, -4]]),
    route('ct', 1, [[17, -23], [17, -12], [17, -4]]),
    route('ct', 2, [[0, -23], [-2.4, -9], [-2.4, -4]]),
    route('ct', 3, [[-3, -23], [-3, -4], [-15, -2], [-3, -4]]),
  ],
  orbit: { r: 38, h: 22 },
  extras: b => {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, rr = 33 + (i % 3) * 3;
      pine(b, Math.cos(a) * rr, Math.sin(a) * rr, 7 + (i % 4) * 1.5);
    }
    pine(b, -21, 9, 5.5, true); pine(b, 21, 10, 5.5, true);
    // Radar dish on the B roof
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), mat(0xdfe5ea, { side: THREE.DoubleSide, metalness: 0.3 }));
    dish.position.set(23, 3.4, -13); dish.rotation.x = -0.9; b.group.add(dish);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6), DARK_METAL); mast.position.set(23, 2.9, -13); b.group.add(mast);
    const beacon = glow(b, 23, 4.3, -13, 0xff4040, 1.1);
    lamp(b, -6.6, -20, 4.6, 0xffe0b0); lamp(b, 6.6, 20, 4.6, 0xffe0b0);
    const snow = snowfall(b);
    return (dt, time, cam) => { snow(dt, time, cam); beacon.material.opacity = 0.35 + 0.65 * (Math.sin(time * 4) > 0 ? 1 : 0); dish.rotation.y = time * 0.4; };
  },
};

// ---------------- HARBOR DOCKS ----------------
const box = (x: number, z: number, along: 'x' | 'z', tex: TextureKind, y = 0, len = 6.1): Solid =>
  ({ x, z, w: along === 'x' ? len : 2.45, d: along === 'x' ? 2.45 : len, h: 2.6, y, tex, kind: 'container', surface: 'metal' });
const HARBOR: MapSpec = {
  meta: {
    id: 'harbor', name: 'HARBOR DOCKS', subtitle: 'Container Maze · Cranes · Sunset Pier', theme: 'PORT DEFUSAL',
    bounds: { minX: -30, maxX: 30, minZ: -27, maxZ: 27 }, radarScale: 1.55, shadowHalfW: 38, shadowHalfH: 36,
    fogColor: 0xe8b58c, fogDensity: 0.0085, accent: '#ff9a4a',
    atmo: {
      sky: { stops: [[0, '#2d3e6e'], [0.25, '#7a6c9a'], [0.42, '#f09a6a'], [0.5, '#ffd08a'], [0.53, '#e98f5e'], [0.7, '#6b4a4a'], [1, '#2e2a30']], sun: { x: 80, y: 250, r: 120, color: '255, 196, 120' }, clouds: { n: 22, color: '255,190,160' } },
      sun: { color: 0xffb27a, intensity: 2.5, pos: [-55, 22, 8] },
      hemi: { sky: 0xffc6a0, ground: 0x4c3f3a, intensity: 0.85 },
      exposure: 1.08,
    },
  },
  floor: { tex: 'asphalt', tile: 5 }, perimeterTex: 'concrete', perimeterH: 4.5,
  solids: [
    // West stacks (toward A)
    box(-12, -12, 'x', 'containerRed'), box(-12, -12, 'x', 'containerBlue', 2.6),
    box(-12, -5, 'x', 'containerGreen'),
    box(-12, 6, 'x', 'containerBlue'), box(-12, 12, 'x', 'containerRed'), box(-12, 12, 'x', 'containerGreen', 2.6),
    // East stacks (toward B)
    box(12, -12, 'x', 'containerBlue'), box(12, -12, 'x', 'containerRed', 2.6),
    box(12, -5, 'x', 'containerRed'),
    box(12, 6, 'x', 'containerGreen'), box(12, 12, 'x', 'containerBlue'), box(12, 12, 'x', 'containerRed', 2.6),
    // Mid warehouse + loading dock
    W(0, 16, 12, 6, 6, 'metal', 'metal'),
    L(0, -2, 4, 1.2, 1.1, 'crate'),
    // A: pier office
    W(-25, -21, 7, 6, 4, 'brick'), box(-20, -11, 'z', 'containerGreen'), C(-24, -8.5), C(-25.2, -14, 1.2, 1.6), C(-17, -15.6, 1.0),
    // B: fuel/cargo
    box(20, -11, 'z', 'containerRed'), C(24, -8.5), C(25.2, -14, 1.2, 1.6), C(17, -15.6, 1.0),
    W(25, -21, 7, 6, 4, 'brick'),
    // Lane cover
    C(-24, 6), C(24, 7), C(-20, 18, 1.2), C(20, 19, 1.2), C(-3.5, -14), C(3.5, 10),
  ],
  decals: [
    { text: 'A ←', x: -12, y: 1.6, z: -3.74, rot: 0, color: '#f59e0b' },
    { text: 'B →', x: 12, y: 1.6, z: -3.74, rot: 0, color: '#38bdf8' },
    { text: 'PIER 7', x: 0, y: 4, z: 12.9, rot: Math.PI, color: '#ff9a4a' },
  ],
  sites: [{ id: 'A', x: -24, z: -11.5 }, { id: 'B', x: 24, z: -11.5 }],
  ct: [sp(-4, -24, 'ct'), sp(4, -24, 'ct'), sp(0, -25, 'ct'), sp(-9, -24, 'ct'), sp(9, -24, 'ct')],
  t: [sp(-6, 24, 't'), sp(6, 24, 't'), sp(-10, 24, 't'), sp(10, 24, 't'), sp(-14, 24, 't')],
  extraDm: [sp(-22, 0, 'ct'), sp(22, 0, 't'), sp(0, -8, 'ct')],
  zones: [
    { name: 'A PIER', minX: -30, maxX: -15, minZ: -27, maxZ: -4 },
    { name: 'B CARGO', minX: 15, maxX: 30, minZ: -27, maxZ: -4 },
    { name: 'CONTAINERS', minX: -15, maxX: 15, minZ: -15, maxZ: 15 },
    { name: 'WAREHOUSE', minX: -7, maxX: 7, minZ: 13, maxZ: 19 },
    { name: 'CT DOCK', minX: -15, maxX: 15, minZ: -27, maxZ: -15 },
    { name: 'T YARD', minX: -30, maxX: 30, minZ: 19, maxZ: 27 },
    { name: 'WEST QUAY', minX: -30, maxX: -15, minZ: -4, maxZ: 19 },
    { name: 'EAST QUAY', minX: 15, maxX: 30, minZ: -4, maxZ: 19 },
  ],
  routes: [
    route('t', 0, [[-12, 23], [-21, 21], [-21, 2], [-21, -6]]),
    route('t', 1, [[12, 23], [21, 21], [21, 2], [21, -6]]),
    route('t', 2, [[-8, 22], [-8, 9], [-4, 0], [-8, -8], [-17, -8]]),
    route('t', 3, [[8, 22], [8, 9], [4, 0], [8, -8], [17, -8]]),
    route('t', 4, [[0, 22], [-8, 21], [-6, 9], [0, 4]]),
    route('ct', 0, [[-8, -23], [-17, -18], [-20, -6]]),
    route('ct', 1, [[8, -23], [17, -18], [20, -6]]),
    route('ct', 2, [[0, -23], [0, -8], [-6, 0]]),
    route('ct', 3, [[3, -23], [5, -8], [6.5, 3], [5, -8]]),
  ],
  orbit: { r: 40, h: 24 },
  extras: b => {
    const tips = [crane(b, -18, 36, 0), crane(b, 16, 37, 0.15, 0xc23b2b), crane(b, 40, -6, -Math.PI / 2)];
    const wm = water(b, 0, 0, 260, 260);
    // Moored ship hull beyond the north wall
    const hull = new THREE.Mesh(new THREE.BoxGeometry(46, 7, 10), mat(0x24324a, { metalness: 0.4 }));
    hull.position.set(0, 2.5, 52); b.group.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 8), mat(0xe9e4da)); deck.position.set(-14, 9, 52); b.group.add(deck);
    for (const [x, z] of [[-22, -3], [22, -3], [-7, -20], [7, -20], [-24, 22], [24, 22]]) lamp(b, x, z, 5, 0xffc27a);
    return (_dt, time) => {
      const on = Math.sin(time * 3) > 0.2;
      for (const t of tips) t.material.opacity = on ? 1 : 0.15;
      wm.color.setHSL(0.56, 0.55, 0.22 + Math.sin(time * 0.8) * 0.02);
    };
  },
};

// ---------------- DUSK RAILYARD ----------------
const wagon = (x: number, z: number, tex: TextureKind, len = 9): Solid =>
  ({ x, z, w: len, d: 2.5, h: 2.7, y: 0.98, tex, kind: 'container', surface: 'metal' });
const wagonBase = (x: number, z: number, len = 9): Solid =>
  ({ x, z, w: len - 1.2, d: 1.6, h: 0.98, tex: 'metal', kind: 'cover', surface: 'metal' });
const RAILYARD: MapSpec = {
  meta: {
    id: 'railyard', name: 'DUSK RAILYARD', subtitle: 'Freight Wagons · Signal Tower · Station', theme: 'NIGHT DEFUSAL',
    bounds: { minX: -32, maxX: 32, minZ: -25, maxZ: 25 }, radarScale: 1.5, shadowHalfW: 40, shadowHalfH: 32,
    fogColor: 0x4a4f6e, fogDensity: 0.011, accent: '#b48cff',
    atmo: {
      sky: { stops: [[0, '#0d1230'], [0.3, '#2b2f63'], [0.44, '#7a4f7f'], [0.5, '#e07a5c'], [0.53, '#5a3c52'], [1, '#18161e']], sun: { x: 400, y: 250, r: 70, color: '255, 150, 110' }, clouds: { n: 10, color: '160,120,170' }, stars: 260 },
      sun: { color: 0xff9d76, intensity: 1.45, pos: [55, 18, -10] },
      hemi: { sky: 0x7d86c4, ground: 0x3a3442, intensity: 1.05 },
      exposure: 1.3,
    },
  },
  floor: { tex: 'concrete', tile: 3.4 }, perimeterTex: 'brick', perimeterH: 5,
  solids: [
    // Three tracks with wagon trains and gaps to cross
    wagonBase(-20, -6), wagon(-20, -6, 'containerRed'), wagonBase(-8, -6), wagon(-8, -6, 'containerBlue'),
    wagonBase(14, -6), wagon(14, -6, 'containerGreen'),
    wagonBase(-14, 2), wagon(-14, 2, 'containerGreen'), wagonBase(8, 2), wagon(8, 2, 'containerRed'), wagonBase(20, 2), wagon(20, 2, 'containerBlue'),
    wagonBase(-4, 10), wagon(-4, 10, 'containerBlue'), wagonBase(-22, 10), wagon(-22, 10, 'containerRed'),
    // Station (CT side) and signal tower (T side)
    W(0, -19, 16, 6, 5, 'brick'),
    W(16, 17, 4, 4, 6, 'concrete'),
    W(-14, 18, 8, 5, 4, 'brick'),
    // A: freight platform (west)
    L(-26, -15, 6, 3, 1.0, 'concrete'), C(-22, -18.5), C(-28.4, -11.5, 1.2, 1.6), C(-21, -12.5, 1.0),
    // B: workshop (east)
    W(27, -17, 5, 5, 4, 'metal', 'metal'), C(22, -12.5, 1.2, 1.4), C(28.4, -10.8), C(21.4, -19, 1.0),
    // Lane cover
    C(-4, -13), C(4, 15), C(28, 8), C(-29, 2),
  ],
  decals: [
    { text: 'A ←', x: -8, y: 1.8, z: -19 + 3.01, rot: 0, color: '#f59e0b' },
    { text: 'B →', x: 8, y: 1.8, z: -19 + 3.01, rot: 0, color: '#38bdf8' },
    { text: 'STATION', x: 0, y: 4, z: -15.99, rot: 0, color: '#b48cff' },
  ],
  sites: [{ id: 'A', x: -25, z: -12 }, { id: 'B', x: 25, z: -12 }],
  ct: [sp(-8, -23, 'ct'), sp(8, -23, 'ct'), sp(-12, -23, 'ct'), sp(12, -23, 'ct'), sp(-16, -23, 'ct')],
  t: [sp(0, 22, 't'), sp(-4, 22, 't'), sp(4, 22, 't'), sp(8, 22, 't'), sp(-8, 22.5, 't')],
  extraDm: [sp(-27, 0, 'ct'), sp(27, 0, 't'), sp(0, -2, 'ct')],
  zones: [
    { name: 'A PLATFORM', minX: -32, maxX: -17, minZ: -25, maxZ: -9 },
    { name: 'B WORKSHOP', minX: 17, maxX: 32, minZ: -25, maxZ: -9 },
    { name: 'STATION', minX: -17, maxX: 17, minZ: -25, maxZ: -15 },
    { name: 'TRACKS', minX: -32, maxX: 32, minZ: -9, maxZ: 13 },
    { name: 'T YARD', minX: -32, maxX: 32, minZ: 13, maxZ: 25 },
  ],
  routes: [
    route('t', 0, [[-4, 21], [-10, 14], [-10, 6], [-14, -2], [-22, -9]]),
    route('t', 1, [[4, 21], [6, 13], [14, 6], [20, -2], [24, -8]]),
    route('t', 2, [[-24, 21], [-29, 14], [-29, -1], [-27, -8]]),
    route('t', 3, [[26, 21], [29, 12], [29, -2], [27, -8]]),
    route('t', 4, [[0, 21], [2, 6], [2, -2], [-1, -11]]),
    route('ct', 0, [[-10, -22], [-20, -22], [-24, -9]]),
    route('ct', 1, [[10, -22], [20, -22], [24, -9]]),
    route('ct', 2, [[-3, -14], [2, -10], [2, -2], [2, -10]]),
    route('ct', 3, [[3, -14], [-1, -10], [-8, -2], [-1, -10]]),
  ],
  orbit: { r: 40, h: 22 },
  extras: b => {
    for (const z of [-6, 2, 10]) track(b, z, -31.4, 31.4);
    wagonDress(b, -20, -6, 9); wagonDress(b, -8, -6, 9); wagonDress(b, 14, -6, 9);
    wagonDress(b, -14, 2, 9); wagonDress(b, 8, 2, 9); wagonDress(b, 20, 2, 9);
    wagonDress(b, -4, 10, 9); wagonDress(b, -22, 10, 9);
    for (const [x, z] of [[-30, -4], [30, -4], [-30, 6], [30, 6], [-10, -15.4], [10, -15.4], [0, 14.5], [-26, 14.5]]) lamp(b, x, z, 5.2, 0xffc47a);
    // Signal tower lights (blink red/green)
    const red = glow(b, 16, 6.8, 14.8, 0xff3030, 1.8), green = glow(b, 16.8, 6.8, 14.8, 0x40ff70, 1.8);
    // Station windows glow
    for (let i = -3; i <= 3; i++) glow(b, i * 2.1, 2.6, -15.9, 0xffd28a, 1.2);
    return (_dt, time) => {
      const ph = Math.floor(time / 1.6) % 2;
      red.material.opacity = ph ? 1 : 0.15; green.material.opacity = ph ? 0.15 : 1;
    };
  },
};

export const FROST_META = metaFor(FROST);
export const HARBOR_META = metaFor(HARBOR);
export const RAILYARD_META = metaFor(RAILYARD);
export const buildFrost = (p: PhysicsWorld) => build(FROST, p);
export const buildHarbor = (p: PhysicsWorld) => build(HARBOR, p);
export const buildRailyard = (p: PhysicsWorld) => build(RAILYARD, p);


// ================= MORE MAPS (desert town, snowy base, green valley, city street) =================

/** Palm tree: curved trunk + fronds. `collide` gives the trunk a collider inside the play area. */
function palm(b: MapBuilder, x: number, z: number, h = 6, collide = true) {
  if (collide) trunkCollider(b, x, z);
  const bark = mat(0x7a5a3a, { roughness: 0.95 });
  const lean = 0.25;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.17 - i * 0.012, 0.2 - i * 0.012, h / 6 + 0.05, 7), bark);
    seg.position.set(x + Math.sin(i / 6 * lean * 4) * 0.25 * i / 6, h / 12 + i * h / 6, z); b.group.add(seg);
  }
  const crown = palmCrown(Math.round(x * 7 + z * 13 + 5000));
  crown.position.set(x + 0.2, h - 0.1, z); b.group.add(crown);
}

/** Leafy tree for the green valley. */
export function tree(b: MapBuilder, x: number, z: number, h = 6, collide = false) {
  if (collide) trunkCollider(b, x, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, h * 0.66, 8), mat(0x55473a, { roughness: 0.95 }));
  trunk.position.set(x, h * 0.33, z); b.group.add(trunk);
  for (const [dx, dy, dz, r] of [[0, 0.64, 0, 0.27], [0.4, 0.54, 0.2, 0.19], [-0.38, 0.56, -0.22, 0.2], [0.05, 0.82, -0.1, 0.18]]) {
    b.group.add(leafCrown(x + dx * h * 0.4, h * dy, z + dz * h * 0.4, h * r));
  }
}

/** Parked car (collider + simple body, cabin, wheels, lights). */
export function car(b: MapBuilder, x: number, z: number, along: 'x' | 'z', color: number) {
  const L = 4.2, Wd = 1.8;
  const w = along === 'x' ? L : Wd, d = along === 'x' ? Wd : L;
  b.physics.addBox(new THREE.Vector3(x, 0.7, z), new THREE.Vector3(w, 1.4, d), 'metal', 'cover');
  const paint = mat(color, { metalness: 0.35, roughness: 0.28 });
  const glass = mat(0x10161d, { metalness: 0.9, roughness: 0.06 }), chrome = mat(0xb8bec6, { metalness: 0.9, roughness: 0.25 });
  const g = new THREE.Group();
  // Pressed-steel shell: side outline with wheel arches, extruded with rounded edges (front = +x)
  const outline = (pts: [number, number][], width: number, bevel: number, m: THREE.Material) => {
    const sh = new THREE.Shape();
    pts.forEach(([px, py], i) => (i ? sh.lineTo(px, py) : sh.moveTo(px, py)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
    geo.translate(0, 0, -(width - bevel * 2) / 2);
    const me = new THREE.Mesh(geo, m); me.castShadow = me.receiveShadow = true; g.add(me);
  };
  const arch = (cx: number): [number, number][] => Array.from({ length: 7 }, (_, i) => { const a = Math.PI - (i / 6) * Math.PI; return [cx + Math.cos(a) * 0.42, 0.34 + Math.sin(a) * 0.42] as [number, number]; });
  const ax = L * 0.32;
  outline([[-2.02, 0.34], ...arch(-ax), ...arch(ax), [2.0, 0.34], [2.05, 0.62], [1.92, 0.8], [0.95, 0.92], [-1.45, 0.96], [-1.98, 0.9], [-2.06, 0.6]], Wd, 0.06, paint);
  outline([[0.98, 0.9], [0.32, 1.38], [-0.95, 1.4], [-1.55, 0.92]], Wd * 0.86, 0.08, glass);
  outline([[0.3, 1.37], [0.2, 1.45], [-0.85, 1.46], [-0.98, 1.39]], Wd * 0.84, 0.05, paint);
  for (const dz of [-1, 1]) {
    for (const px of [0.02, -0.68]) { const pil = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.04), paint); pil.position.set(px, 1.16, dz * Wd * 0.435); pil.rotation.z = px < -0.5 ? -0.35 : 0; g.add(pil); }
    for (const px of [-0.2, -0.95]) { const hd = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.03), chrome); hd.position.set(px, 0.8, dz * (Wd / 2 + 0.01)); g.add(hd); }
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.2), paint); mir.position.set(0.72, 1.0, dz * (Wd / 2 + 0.06)); g.add(mir);
  }
  const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 20), rim = new THREE.CylinderGeometry(0.2, 0.2, 0.23, 10);
  const rubber = mat(0x141516, { roughness: 0.92 });
  for (const dx of [-ax, ax]) for (const dz of [-Wd / 2 + 0.1, Wd / 2 - 0.1]) {
    const wh = new THREE.Mesh(wheel, rubber); wh.rotation.x = Math.PI / 2; wh.position.set(dx, 0.34, dz); g.add(wh);
    const ri = new THREE.Mesh(rim, chrome); ri.rotation.x = Math.PI / 2; ri.position.set(dx, 0.34, dz); g.add(ri);
  }
  const head = mat(0xfff4d0, { emissive: 0xfff0c0, emissiveIntensity: 0.35, roughness: 0.15 }), tail = mat(0x8a1414, { emissive: 0x4a0606, roughness: 0.2 });
  for (const dz of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.36), head); hl.position.set(2.03, 0.68, dz); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.34), tail); tl.position.set(-2.06, 0.74, dz); g.add(tl);
  }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.7), rubber); grille.position.set(2.08, 0.56, 0); g.add(grille);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.48), mat(0xe8eaec)); plate.position.set(-2.12, 0.56, 0); g.add(plate);
  g.position.set(x, 0, z); if (along === 'z') g.rotation.y = Math.PI / 2;
  // Straight into the map group, so the static batcher can merge all cars' parts
  g.updateMatrixWorld(true);
  for (const c of [...g.children]) { c.applyMatrix4(g.matrixWorld); b.group.add(c); }
}

/** Office-block facade for the distant skyline. */
function towerTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8b9098'; g.fillRect(0, 0, 128, 512);
  for (let y = 6; y < 506; y += 16) for (let x = 6; x < 120; x += 15) {
    const v = 58 + ((x * 31 + y * 17) % 37);
    g.fillStyle = `rgb(${v},${v + 14},${v + 28})`; g.fillRect(x, y, 11, 10);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Rows of window panes on one face of a building (decoration only). */
export function windows(b: MapBuilder, x: number, z: number, w: number, h: number, face: '+x' | '-x' | '+z' | '-z', lit = 0.07, from = 1.6) {
  const geo = new THREE.PlaneGeometry(1.1, 1.3);
  const dark = mat(0x7d93a8, { metalness: 0.95, roughness: 0.05, envMapIntensity: 1.1 }), warm = mat(0xd9c39a, { emissive: 0xffc070, emissiveIntensity: 0.25, roughness: 0.3 }), frame = mat(0x3c4046, { roughness: 0.6 }), frameGeo = new THREE.BoxGeometry(1.24, 1.44, 0.05);
  const cols = Math.max(1, Math.floor(w / 2.4)), rows = Math.max(1, Math.floor((h - from) / 3));
  let seed = Math.abs(Math.round(x * 13 + z * 7));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    seed = (seed * 9301 + 49297) % 233280;
    const m = new THREE.Mesh(geo, seed / 233280 < lit ? warm : dark);
    const off = -w / 2 + (c + 0.5) * (w / cols), y = from + r * 3 + 0.8;
    const fr = new THREE.Mesh(frameGeo, frame);
    if (face === '+x' || face === '-x') { m.position.set(x, y, z + off); m.rotation.y = face === '+x' ? Math.PI / 2 : -Math.PI / 2; }
    else { m.position.set(x + off, y, z); m.rotation.y = face === '+z' ? 0 : Math.PI; }
    fr.position.copy(m.position); fr.quaternion.copy(m.quaternion);
    m.translateZ(0.03); b.group.add(fr);
    b.group.add(m);
  }
}

// ---------------- OASIS TOWN ----------------
const house = (x: number, z: number, w: number, d: number, h: number, tex: TextureKind = 'sandstone'): Solid[] => [
  W(x, z, w, d, h, tex),
  { x, z, w: w + 0.5, d: d + 0.5, h: 0.3, y: h, tex: 'plaster', kind: 'wall', surface: 'stone' },
];
const OASIS: MapSpec = {
  meta: {
    id: 'oasis', name: 'OASIS TOWN', subtitle: 'Desert Houses · Palm Square · Old Well', theme: 'DESERT DEFUSAL',
    bounds: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 }, radarScale: 1.55, shadowHalfW: 38, shadowHalfH: 38,
    fogColor: 0xf2ddb4, fogDensity: 0.0065, accent: '#e8b04a',
    atmo: {
      sky: { stops: [[0, '#1f63b8'], [0.32, '#5ea3e6'], [0.48, '#cfe4f5'], [0.52, '#f3e2c0'], [0.65, '#d8b27a'], [1, '#9c7448']], sun: { x: 300, y: 150, r: 90, color: '255, 236, 190' }, clouds: { n: 12, color: '255,250,240' } },
      sun: { color: 0xfff0d0, intensity: 3.0, pos: [30, 48, 20] },
      hemi: { sky: 0xcfe2ff, ground: 0xb08450, intensity: 0.85 },
    },
  },
  floor: { tex: 'sandFloor', tile: 3.6 }, perimeterTex: 'sandstone', perimeterH: 6.5,
  solids: [
    ...house(-12, -13, 9, 11, 5.5), ...house(12, -13, 9, 11, 5.5),
    ...house(-12, 13, 9, 11, 5.5, 'plaster'), ...house(12, 13, 9, 11, 5.5, 'plaster'),
    ...house(-25, 22, 7, 6, 4.5), ...house(25, 22, 7, 6, 4.5),
    ...house(-25.5, -24, 6, 5, 4.2, 'plaster'), ...house(25.5, -24, 6, 5, 4.2, 'plaster'),
    // Old well in the palm square + market carts
    L(0, 0, 2.4, 2.4, 1.0, 'sandstone'),
    L(-4, 8.5, 2.6, 1.2, 1.2, 'crate'), L(4, -8.5, 2.6, 1.2, 1.2, 'crate'),
    // Bombsite A (west) and B (east)
    C(-22, -10), C(-20, -12.6, 1.2, 1.6), C(-24, -13.4, 1.0), L(-19, -7, 3, 1, 1.0, 'sandstone'),
    C(22, -10), C(20, -12.6, 1.2, 1.6), C(24, -13.4, 1.0), L(19, -7, 3, 1, 1.0, 'sandstone'),
    // Lane cover
    C(-22, 12), C(22, 10), C(-2.5, 17), C(2.5, -18), C(-19, 2, 1.0), C(19, -1, 1.0),
  ],
  decals: [
    { text: 'A ←', x: -16.6, y: 2.2, z: -4, rot: Math.PI / 2, color: '#f59e0b' },
    { text: 'B →', x: 16.6, y: 2.2, z: -4, rot: -Math.PI / 2, color: '#38bdf8' },
  ],
  sites: [{ id: 'A', x: -22, z: -11.5 }, { id: 'B', x: 22, z: -11.5 }],
  ct: [sp(-4, -26, 'ct'), sp(4, -26, 'ct'), sp(0, -27, 'ct'), sp(-8, -26.5, 'ct'), sp(8, -26.5, 'ct')],
  t: [sp(0, 26, 't'), sp(-4, 26, 't'), sp(4, 26, 't'), sp(-8, 26.5, 't'), sp(8, 26.5, 't')],
  extraDm: [sp(-21, 0, 'ct'), sp(21, 0, 't'), sp(0, -4, 'ct')],
  zones: [
    { name: 'A HOUSES', minX: -30, maxX: -16.5, minZ: -19, maxZ: -4 },
    { name: 'B HOUSES', minX: 16.5, maxX: 30, minZ: -19, maxZ: -4 },
    { name: 'PALM SQUARE', minX: -7.5, maxX: 7.5, minZ: -7.5, maxZ: 7.5 },
    { name: 'CT ROAD', minX: -30, maxX: 30, minZ: -30, maxZ: -19 },
    { name: 'T ROAD', minX: -30, maxX: 30, minZ: 19, maxZ: 30 },
    { name: 'WEST STREET', minX: -30, maxX: -16.5, minZ: -4, maxZ: 19 },
    { name: 'EAST STREET', minX: 16.5, maxX: 30, minZ: -4, maxZ: 19 },
    { name: 'MID', minX: -7.5, maxX: 7.5, minZ: -19, maxZ: 19 },
  ],
  routes: [
    route('t', 0, [[-21, 24], [-21, 4], [-20, -8]]),
    route('t', 1, [[2.4, 24], [2.4, 7], [2.4, -6]]),
    route('t', 2, [[21, 24], [21, 4], [20, -8]]),
    route('t', 3, [[-1, 24], [-1, 4], [-18, 4], [-1, 4]]),
    route('t', 4, [[5, 24], [5, 2], [18, 2], [5, 2]]),
    route('ct', 0, [[-17.5, -26], [-17.5, -12], [-17.5, -4]]),
    route('ct', 1, [[17.5, -26], [17.5, -12], [17.5, -4]]),
    route('ct', 2, [[0, -26], [-2.4, -9], [-2.4, -5]]),
    route('ct', 3, [[-3, -26], [-3, -4], [-15, -1], [-3, -4]]),
  ],
  orbit: { r: 40, h: 24 },
  extras: b => {
    for (const [x, z, h] of [[-5, -4, 6.5], [5, 4, 6], [-5, 5, 5.5], [5.2, -5.5, 6.8], [-22, 4, 6], [22, 6, 6.4]] as [number, number, number][]) palm(b, x, z, h);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; palm(b, Math.cos(a) * 36, Math.sin(a) * 36, 7 + (i % 3), false); }
    // Little domes on the corner houses
    const dome = mat(0x3d8fb0, { roughness: 0.4, metalness: 0.2 });
    for (const [x, z] of [[-12, -13], [12, -13]]) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(2.2, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), dome); d.position.set(x, 5.8, z); b.group.add(d);
    }
    lamp(b, -7.3, -21, 4.4); lamp(b, 7.3, 21, 4.4);
  },
};

// ---------------- NORTH CITADEL (snowy military base) ----------------
const NORTH: MapSpec = {
  meta: {
    id: 'citadel', name: 'NORTH CITADEL', subtitle: 'Snowy Base · Hangar · Bunkers', theme: 'WINTER BASE',
    bounds: { minX: -30, maxX: 30, minZ: -28, maxZ: 28 }, radarScale: 1.6, shadowHalfW: 38, shadowHalfH: 36,
    fogColor: 0xdfe6ee, fogDensity: 0.011, accent: '#9cc8ff',
    atmo: {
      sky: { stops: [[0, '#5a718c'], [0.35, '#9fb3c9'], [0.5, '#e8edf2'], [1, '#bcc7d3']], clouds: { n: 50, color: '236,240,246' } },
      sun: { color: 0xeef3ff, intensity: 1.9, pos: [-30, 40, -20] },
      hemi: { sky: 0xdde8f8, ground: 0xc9d3de, intensity: 1.05 },
    },
  },
  floor: { tex: 'snow', tile: 4 }, perimeterTex: 'concrete', perimeterH: 4,
  solids: [
    // Big hangar in the middle with two wide doors (north + south openings)
    W(-8, -6, 0.8, 10, 6, 'metal', 'metal'), W(8, -6, 0.8, 10, 6, 'metal', 'metal'),
    W(-5.5, -1.4, 4.2, 0.8, 6, 'metal', 'metal'), W(5.5, -1.4, 4.2, 0.8, 6, 'metal', 'metal'),
    { x: 0, z: -6, w: 17, d: 10.8, h: 0.4, y: 6, tex: 'metal', kind: 'wall', surface: 'metal' },
    // Bunkers
    W(-19, 10, 8, 6, 3.2, 'concrete', 'concrete'), W(19, 10, 8, 6, 3.2, 'concrete', 'concrete'),
    W(-13, 19, 6, 4, 3.2, 'concrete', 'concrete'), W(13, 19, 6, 4, 3.2, 'concrete', 'concrete'),
    W(-20, -20, 7, 5, 3.6, 'concrete', 'concrete'), W(20, -20, 7, 5, 3.6, 'concrete', 'concrete'),
    // Sites: A = fuel tanks west, B = radar truck yard east
    { x: -22, z: -6, w: 2.6, d: 6.1, h: 2.6, tex: 'containerGreen', kind: 'container', surface: 'metal' },
    C(-26, -10), C(-18, -10.5, 1.2, 1.5), C(-25.5, -2, 1.0),
    { x: 22, z: -6, w: 2.6, d: 6.1, h: 2.6, tex: 'containerBlue', kind: 'container', surface: 'metal' },
    C(26, -10), C(18, -10.5, 1.2, 1.5), C(25.5, -2, 1.0),
    // Sandbag walls and crates in lanes
    L(-12, 3, 3.4, 0.9, 1.1, 'sandFloor'), L(12, 3, 3.4, 0.9, 1.1, 'sandFloor'),
    L(0, 8, 4, 0.9, 1.1, 'sandFloor'), C(0, -6, 1.3, 1.1), C(-3, -9), C(3, -3),
    C(-24, 18), C(24, 18), C(-6, 22, 1.2), C(6, -22, 1.2),
  ],
  decals: [
    { text: 'A ←', x: -8.45, y: 2.4, z: -6, rot: -Math.PI / 2, color: '#f59e0b' },
    { text: 'B →', x: 8.45, y: 2.4, z: -6, rot: Math.PI / 2, color: '#38bdf8' },
    { text: 'HANGAR 2', x: 0, y: 4.6, z: -11.35, rot: Math.PI, color: '#9cc8ff' },
  ],
  sites: [{ id: 'A', x: -22, z: -10 }, { id: 'B', x: 22, z: -10 }],
  ct: [sp(-4, -25, 'ct'), sp(4, -25, 'ct'), sp(0, -25.5, 'ct'), sp(-9, -25, 'ct'), sp(9, -25, 'ct')],
  t: [sp(0, 25, 't'), sp(-4, 25, 't'), sp(4, 25, 't'), sp(-8, 25.5, 't'), sp(8, 25.5, 't')],
  extraDm: [sp(0, -6, 'ct'), sp(-14, 0, 't'), sp(14, 0, 'ct')],
  zones: [
    { name: 'A FUEL', minX: -30, maxX: -15, minZ: -17, maxZ: 0 },
    { name: 'B RADAR', minX: 15, maxX: 30, minZ: -17, maxZ: 0 },
    { name: 'HANGAR', minX: -8, maxX: 8, minZ: -11, maxZ: -1 },
    { name: 'BUNKERS', minX: -30, maxX: 30, minZ: 0, maxZ: 17 },
    { name: 'CT GATE', minX: -30, maxX: 30, minZ: -28, maxZ: -17 },
    { name: 'T GATE', minX: -30, maxX: 30, minZ: 17, maxZ: 28 },
  ],
  routes: [
    route('t', 0, [[-24, 23], [-25, 4], [-23, -6]]),
    route('t', 1, [[0, 23], [0, 4], [0, -6], [0, -12]]),
    route('t', 2, [[24, 23], [25, 4], [23, -6]]),
    route('t', 3, [[-4, 23], [-11, 6], [-14, -4], [-11, 6]]),
    route('t', 4, [[4, 23], [11, 6], [14, -4], [11, 6]]),
    route('ct', 0, [[-12, -24], [-14, -12], [-14, -2]]),
    route('ct', 1, [[12, -24], [14, -12], [14, -2]]),
    route('ct', 2, [[0, -24], [0, -13], [0, -6]]),
    route('ct', 3, [[-3, -24], [-26, -16], [-26, 0], [-26, -16]]),
  ],
  orbit: { r: 40, h: 24 },
  extras: b => {
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, rr = 35 + (i % 3) * 3; pine(b, Math.cos(a) * rr, Math.sin(a) * rr, 7 + (i % 4) * 1.4); }
    // Watch towers outside the corners
    for (const [x, z] of [[-33, -31], [33, -31], [-33, 31], [33, 31]]) {
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 8, 0.2), DARK_METAL); leg.position.set(x + dx, 4, z + dz); b.group.add(leg); }
      const hut = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 3), mat(0x5b6168)); hut.position.set(x, 9, z); b.group.add(hut);
    }
    lamp(b, -8.6, 0.2, 5, 0xe8f0ff); lamp(b, 8.6, 0.2, 5, 0xe8f0ff);
    const beacon = glow(b, 0, 6.8, -6, 0xff4040, 1.3);
    const snow = snowfall(b);
    return (dt, time, cam) => { snow(dt, time, cam); beacon.material.opacity = Math.sin(time * 3) > 0 ? 1 : 0.2; };
  },
};

// ---------------- GREEN VALLEY ----------------
const VALLEY: MapSpec = {
  meta: {
    id: 'valley', name: 'GREEN VALLEY', subtitle: 'Farm · Barn · Stone Walls · Open Fields', theme: 'LONG RANGE',
    bounds: { minX: -32, maxX: 32, minZ: -30, maxZ: 30 }, radarScale: 1.45, shadowHalfW: 40, shadowHalfH: 38,
    fogColor: 0xc9dcec, fogDensity: 0.006, accent: '#7bc96f',
    atmo: {
      sky: { stops: [[0, '#2f6fb8'], [0.35, '#79b0e3'], [0.5, '#d9ebf7'], [0.54, '#cfe0c4'], [1, '#6f8f5a']], sun: { x: 360, y: 140, r: 90, color: '255, 248, 220' }, clouds: { n: 30, color: '255,255,255' } },
      sun: { color: 0xfff6e0, intensity: 2.8, pos: [34, 46, 18] },
      hemi: { sky: 0xd4e6ff, ground: 0x5d7a40, intensity: 0.85 },
    },
  },
  floor: { tex: 'grass', tile: 4 }, perimeterTex: 'brick', perimeterH: 2.6,
  solids: [
    // Barn (A side) and farmhouse (B side)
    W(-18, -8, 10, 0.6, 5.5, 'planks', 'wood'), W(-18, 4, 10, 0.6, 5.5, 'planks', 'wood'),
    W(-23, -2, 0.6, 12.6, 5.5, 'planks', 'wood'),
    { x: -18, z: -2, w: 10.6, d: 12.8, h: 0.4, y: 5.5, tex: 'planks', kind: 'wall', surface: 'wood' },
    ...house(18, -2, 8, 8, 4.6, 'brick'),
    // Dry-stone walls cutting the fields
    L(-6, -14, 10, 0.8, 1.2, 'sandstone'), L(8, -14, 8, 0.8, 1.2, 'sandstone'),
    L(-8, 12, 8, 0.8, 1.2, 'sandstone'), L(6, 12, 10, 0.8, 1.2, 'sandstone'),
    L(0, -2, 0.8, 8, 1.2, 'sandstone'),
    // Hay bales and crates
    C(-12, -16, 1.3, 1.2), C(-10.4, -17.4, 1.3, 1.2), C(12, 16, 1.3, 1.2), C(13.6, 17.4, 1.3, 1.2),
    C(-27, -12), C(-26, 8), C(27, -12, 1.2), C(26, 9), C(5, 3), C(-5, -6),
    { x: 26, z: -20, w: 2.6, d: 6.1, h: 2.6, tex: 'containerGreen', kind: 'container', surface: 'metal' },
  ],
  sites: [{ id: 'A', x: -18, z: -2 }, { id: 'B', x: 24, z: -12 }],
  ct: [sp(-4, -27, 'ct'), sp(4, -27, 'ct'), sp(0, -27.5, 'ct'), sp(-9, -27, 'ct'), sp(9, -27, 'ct')],
  t: [sp(0, 27, 't'), sp(-4, 27, 't'), sp(4, 27, 't'), sp(-9, 27, 't'), sp(9, 27, 't')],
  extraDm: [sp(-18, -2, 'ct'), sp(0, 6, 't'), sp(24, 4, 'ct')],
  zones: [
    { name: 'A BARN', minX: -23, maxX: -13, minZ: -8, maxZ: 4 },
    { name: 'B FARM', minX: 14, maxX: 32, minZ: -18, maxZ: 4 },
    { name: 'FIELDS', minX: -13, maxX: 14, minZ: -14, maxZ: 12 },
    { name: 'CT ROAD', minX: -32, maxX: 32, minZ: -30, maxZ: -14 },
    { name: 'T ROAD', minX: -32, maxX: 32, minZ: 12, maxZ: 30 },
    { name: 'WEST FIELD', minX: -32, maxX: -23, minZ: -14, maxZ: 12 },
  ],
  routes: [
    route('t', 0, [[-12, 25], [-12, 8], [-14, -1]]),
    route('t', 1, [[3, 25], [3, 7], [3, -8]]),
    route('t', 2, [[22, 25], [22, 6], [24, -8]]),
    route('t', 3, [[-26, 25], [-27, 2], [-24, -10]]),
    route('ct', 0, [[-14, -26], [-16, -12], [-14, -4]]),
    route('ct', 1, [[16, -26], [22, -16], [26, -6]]),
    route('ct', 2, [[0, -26], [2, -10], [3, 4]]),
  ],
  orbit: { r: 44, h: 26 },
  extras: b => {
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2 + 0.1; tree(b, Math.cos(a) * 38, Math.sin(a) * 36, 6 + (i % 3) * 1.5); }
    tree(b, -6, 20, 6, true); tree(b, 8, -21, 6.5, true); tree(b, -28, -24, 6, true);
    // Barn roof ridge + windmill
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 7.4, 3, 4, 1), mat(0x8a2c24)); roof.rotation.y = Math.PI / 4; roof.scale.z = 1.2;
    roof.position.set(-18, 7.4, -2); b.group.add(roof);
    const mill = new THREE.Group(); mill.position.set(-40, 0, 18);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.8, 12, 8), mat(0xe8e0d0)); tower.position.y = 6; mill.add(tower);
    const blades = new THREE.Group(); blades.position.set(1.9, 11, 0);
    for (let k = 0; k < 4; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 7, 0.9), mat(0xb9b0a0)); bl.position.y = 3.5; const arm = new THREE.Group(); arm.rotation.x = k * Math.PI / 2; arm.add(bl); blades.add(arm); }
    mill.add(blades); b.group.add(mill);
    return (dt: number) => { blades.rotation.x += dt * 0.8; };
  },
};

// ---------------- DOWNTOWN (city street) ----------------
const tower = (x: number, z: number, w: number, d: number, h: number, tex: TextureKind): Solid => W(x, z, w, d, h, tex, 'concrete');
const DOWNTOWN: MapSpec = {
  meta: {
    id: 'downtown', name: 'DOWNTOWN', subtitle: 'Main Street · Tall Buildings · Parked Cars', theme: 'CITY DEFUSAL',
    bounds: { minX: -24, maxX: 24, minZ: -34, maxZ: 34 }, radarScale: 1.45, shadowHalfW: 32, shadowHalfH: 42,
    fogColor: 0xc8d0da, fogDensity: 0.0075, accent: '#5cc8ff',
    atmo: {
      sky: { stops: [[0, '#3d6aa3'], [0.35, '#8db4dc'], [0.5, '#e6eef6'], [1, '#8f98a3']], clouds: { n: 28, color: '246,248,252' } },
      sun: { color: 0xfff4e0, intensity: 2.6, pos: [24, 52, 14] },
      hemi: { sky: 0xd9e6f6, ground: 0x7d7a76, intensity: 0.95 },
    },
  },
  floor: { tex: 'asphalt', tile: 5 }, perimeterTex: 'concrete', perimeterH: 6,
  solids: [
    // Tall buildings either side of the main street (x ∈ -6..6)
    tower(-15, -24, 14, 12, 16, 'concrete'), tower(15, -24, 14, 12, 18, 'brick'),
    tower(-15, -4, 14, 14, 20, 'brick'), tower(15, -4, 14, 14, 15, 'concrete'),
    tower(-15, 20, 14, 12, 17, 'plaster'), tower(15, 20, 14, 12, 19, 'concrete'),
    // Shop counters / kiosks narrowing the side alleys (z ≈ -15.5 and z ≈ 9.5 cross streets)
    L(-21, 9.5, 1.2, 3, 1.2, 'metal'), L(21, -15.5, 1.2, 3, 1.2, 'metal'),
    // Bus stop + barriers mid street
    L(-4.6, 0, 0.4, 5, 2.2, 'metal'), L(4.6, 6, 0.4, 4, 1.1, 'concrete'),
    L(0, -10, 3, 0.6, 1.0, 'concrete'), L(0, 14, 3, 0.6, 1.0, 'concrete'),
    // Site crates (A = west cross street, B = east cross street)
    C(-12, -15.5, 1.2, 1.5), C(-17, -14.5), C(-19.5, -16.4, 1.0),
    C(12, 9.5, 1.2, 1.5), C(17, 10.5), C(19.5, 8.6, 1.0),
  ],
  decals: [
    { text: 'A ←', x: -7.95, y: 2.3, z: -11, rot: Math.PI / 2, color: '#f59e0b' },
    { text: 'B →', x: 7.95, y: 2.3, z: 4, rot: -Math.PI / 2, color: '#38bdf8' },
    { text: 'MAIN ST', x: -7.95, y: 4.5, z: 22, rot: Math.PI / 2, color: '#5cc8ff' },
  ],
  sites: [{ id: 'A', x: -16, z: -15.5 }, { id: 'B', x: 16, z: 9.5 }],
  ct: [sp(-3, -31, 'ct'), sp(3, -31, 'ct'), sp(0, -32, 'ct'), sp(-5, -32, 'ct'), sp(5, -32, 'ct')],
  t: [sp(0, 31, 't'), sp(-3, 31, 't'), sp(3, 31, 't'), sp(-5, 32, 't'), sp(5, 32, 't')],
  extraDm: [sp(-16, -15.5, 'ct'), sp(16, 9.5, 't'), sp(0, 0, 'ct'), sp(16, -15.5, 't'), sp(-16, 9.5, 'ct')],
  zones: [
    { name: 'A STREET', minX: -24, maxX: -6, minZ: -18.5, maxZ: -11 },
    { name: 'B STREET', minX: 6, maxX: 24, minZ: 3, maxZ: 14 },
    { name: 'MAIN STREET', minX: -6, maxX: 6, minZ: -30, maxZ: 30 },
    { name: 'CT END', minX: -24, maxX: 24, minZ: -34, maxZ: -30 },
    { name: 'T END', minX: -24, maxX: 24, minZ: 26, maxZ: 34 },
    { name: 'BACK ALLEY', minX: -24, maxX: 24, minZ: -18, maxZ: 26 },
  ],
  routes: [
    route('t', 0, [[-3, 29], [-3, 12], [-3, -15], [-14, -15.5]]),
    route('t', 1, [[3, 29], [3, 9.5], [14, 9.5]]),
    route('t', 2, [[0, 29], [0, 2], [0, -8]]),
    route('t', 3, [[-4, 29], [-4, 9.5], [-20, 9.5], [-4, 9.5]]),
    route('ct', 0, [[-3, -30], [-3, -15.5], [-14, -15.5]]),
    route('ct', 1, [[3, -30], [3, -2], [3, 9.5], [14, 9.5]]),
    route('ct', 2, [[0, -30], [0, -12], [0, 4]]),
    route('ct', 3, [[4, -30], [4, -15.5], [20, -15.5], [4, -15.5]]),
  ],
  orbit: { r: 46, h: 34 },
  extras: b => {
    car(b, -3.5, -21, 'z', 0xb3242a); car(b, 3.4, -4, 'z', 0x2457a8); car(b, -3.2, 20, 'z', 0xe0e0e0);
    car(b, 3.6, 24, 'z', 0x222222); car(b, -14, 9.5, 'x', 0xd4a017); car(b, 14, -15.5, 'x', 0x3f7d3a);
    // Road markings: worn yellow centre line, white zebra crossings
    const paintMat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const stripe = (list: [number, number, number, number][], c: number) => {
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), paintMat(c), list.length), m = new THREE.Matrix4();
      list.forEach(([x, z, w, d], i) => im.setMatrixAt(i, m.makeScale(w, 1, d).setPosition(x, 0.012, z)));
      im.receiveShadow = true; b.group.add(im);
    };
    stripe(Array.from({ length: 16 }, (_, i) => [0, -28 + i * 3.7, 0.16, 1.9]), 0xd8a92a);
    stripe([-17.5, 25].flatMap(z => Array.from({ length: 9 }, (_, i) => [-4.8 + i * 1.2, z, 0.55, 2.4] as [number, number, number, number])), 0xe4e6e6);
    // Windows on the street-facing sides of every tower
    for (const [x, z, w, d, h] of [[-15, -24, 14, 12, 16], [15, -24, 14, 12, 18], [-15, -4, 14, 14, 20], [15, -4, 14, 14, 15], [-15, 20, 14, 12, 17], [15, 20, 14, 12, 19]] as [number, number, number, number, number][]) {
      windows(b, x + (x < 0 ? w / 2 + 0.02 : -w / 2 - 0.02), z, d, h, x < 0 ? '+x' : '-x');
      windows(b, x, z - d / 2 - 0.02, w, h, '-z');
      windows(b, x, z + d / 2 + 0.02, w, h, '+z');
    }
    // Skyline beyond the walls
    const far = new THREE.MeshStandardMaterial({ map: towerTexture(), roughness: 0.7 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = 50 + (i % 3) * 6, h = 20 + ((i * 7) % 5) * 8;
      const bld = new THREE.Mesh(new THREE.BoxGeometry(10, h, 10), far); bld.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); b.group.add(bld);
    }
    for (const z of [-28, -8, 12, 28]) { lamp(b, -6.2, z, 5); lamp(b, 6.2, z + 6, 5); }
  },
};

export const OASIS_META = metaFor(OASIS);
export const CITADEL_META = metaFor(NORTH);
export const VALLEY_META = metaFor(VALLEY);
export const DOWNTOWN_META = metaFor(DOWNTOWN);
export const buildOasis = (p: PhysicsWorld) => build(OASIS, p);
export const buildCitadel = (p: PhysicsWorld) => build(NORTH, p);
export const buildValley = (p: PhysicsWorld) => build(VALLEY, p);
export const buildDowntown = (p: PhysicsWorld) => build(DOWNTOWN, p);
