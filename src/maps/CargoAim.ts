import * as THREE from 'three';
import { PhysicsWorld } from '../engine/Physics';
import { MapBuilder, type BuiltMap, type MapMeta } from './MapBuilder';

export const CARGO_AIM_META: MapMeta = {
  id: 'cargo_aim',
  name: 'CARGO AIM',
  subtitle: 'Symmetrical Containers · Catwalks · Sniper Bridge',
  theme: 'PORT YARD TDM',
  bounds: { minX: -24, maxX: 24, minZ: -28, maxZ: 28 },
  radarScale: 1.9,
  shadowHalfW: 32,
  shadowHalfH: 36,
  fogColor: 0xcbd5df,
  fogDensity: 0.0085,
  previewRects: [
    // Elevated side catwalks
    { x: -19, z: 0, w: 6, d: 34, kind: 'elevated' },
    { x: 19, z: 0, w: 6, d: 34, kind: 'elevated' },
    // Central sniper bridge
    { x: 0, z: 0, w: 34, d: 5.2, kind: 'elevated' },
    // Symmetrical shipping containers
    { x: -10.5, z: -11, w: 3.0, d: 8.0, kind: 'container' },
    { x: 10.5, z: -11, w: 3.0, d: 8.0, kind: 'container' },
    { x: -10.5, z: 11, w: 3.0, d: 8.0, kind: 'container' },
    { x: 10.5, z: 11, w: 3.0, d: 8.0, kind: 'container' },
    { x: 0, z: -16, w: 7.5, d: 2.8, kind: 'container' },
    { x: 0, z: 16, w: 7.5, d: 2.8, kind: 'container' },
    // Center cover crates
    { x: -4.5, z: -4.5, w: 1.8, d: 1.8, kind: 'cover' },
    { x: 4.5, z: 4.5, w: 1.8, d: 1.8, kind: 'cover' },
  ],
  previewSites: [
    { id: 'A', x: -19, z: 0 },
    { id: 'B', x: 19, z: 0 },
  ],
  previewSpawns: [
    { team: 'ct', x: 0, z: -23 },
    { team: 't', x: 0, z: 23 },
  ],
};

/**
 * Cargo Aim (Fast symmetrical TDM / 1v1 shipping container port yard):
 * - Concrete industrial floor + high steel perimeter walls
 * - Corrugated red/blue/green shipping containers creating 3 crisp CQB lanes
 * - Elevated West & East catwalks (y = 2.4m) with smooth stair ramps at both ends
 * - Central Sniper Bridge (y = 3.2m) spanning East-West above Mid with waist cover
 */
export function buildCargoAim(physics: PhysicsWorld): BuiltMap {
  const b = new MapBuilder(physics);

  // Concrete port floor + industrial perimeter walls
  b.floor(48, 56, 'concrete', 0, 0, 0, 3.0);
  b.wall(-24, -28, 24, -28, 6.8, 1.4, 'metal', 'metal');
  b.wall(-24, 28, 24, 28, 6.8, 1.4, 'metal', 'metal');
  b.wall(-24, -28, -24, 28, 6.8, 1.4, 'metal', 'metal');
  b.wall(24, -28, 24, 28, 6.8, 1.4, 'metal', 'metal');

  // --- SYMMETRICAL SHIPPING CONTAINERS (3 CQB Lanes) ---
  // North half (CT side)
  b.container(-10.5, 0, -11.5, 8.2, 3.0, 3.0, 'containerBlue', false);
  b.container(10.5, 0, -11.5, 8.2, 3.0, 3.0, 'containerRed', false);
  b.container(0, 0, -16.8, 7.6, 2.8, 2.8, 'containerGreen', true);

  // South half (T side)
  b.container(-10.5, 0, 11.5, 8.2, 3.0, 3.0, 'containerRed', false);
  b.container(10.5, 0, 11.5, 8.2, 3.0, 3.0, 'containerBlue', false);
  b.container(0, 0, 16.8, 7.6, 2.8, 2.8, 'containerGreen', true);

  // Mid ground stacked jumpable crates (flanking under the sniper bridge)
  b.crateStack(-4.8, 0, -4.2);
  b.crateStack(4.8, 0, 4.2);
  b.crate(-5.0, 0, 5.2, 1.05);
  b.crate(5.0, 0, -5.2, 1.05);
  b.crate(-10.5, 3.0, -11.5, 1.0); // accent top box
  b.crate(10.5, 3.0, 11.5, 1.0);

  // --- ELEVATED SIDE CATWALKS (West & East, y = 2.4m) ---
  b.platform(-19.5, 2.4, 0, 6.0, 26.0, 'metal', 'metal', false, 0.45);
  b.platform(19.5, 2.4, 0, 6.0, 26.0, 'metal', 'metal', false, 0.45);

  // Steel support columns under catwalks
  for (const sx of [-19.5, 19.5]) {
    for (const sz of [-11.5, 0, 11.5]) {
      b.block(sx + (sx < 0 ? 2.4 : -2.4), 1.0, sz, 0.55, 2.0, 0.55, 'metal', 'metal', 'wall');
    }
  }

  // Smooth stair ramps at both North & South ends of both catwalks
  b.stairs(-19.5, -20.0, '+z', 4.6, 8.0, 0, 2.4, 'metal', 'metal', true);
  b.stairs(-19.5, 20.0, '-z', 4.6, 8.0, 0, 2.4, 'metal', 'metal', true);
  b.stairs(19.5, -20.0, '+z', 4.6, 8.0, 0, 2.4, 'metal', 'metal', true);
  b.stairs(19.5, 20.0, '-z', 4.6, 8.0, 0, 2.4, 'metal', 'metal', true);

  // Catwalk waist cover railings overlooking center yard
  b.block(-16.75, 2.95, 7.5, 0.4, 1.1, 7.0, 'metal', 'metal', 'cover');
  b.block(-16.75, 2.95, -7.5, 0.4, 1.1, 7.0, 'metal', 'metal', 'cover');
  b.block(16.75, 2.95, 7.5, 0.4, 1.1, 7.0, 'metal', 'metal', 'cover');
  b.block(16.75, 2.95, -7.5, 0.4, 1.1, 7.0, 'metal', 'metal', 'cover');

  // --- CENTRAL SNIPER BRIDGE (spanning East-West over Mid, y = 3.2m) ---
  b.platform(0, 3.2, 0, 25.0, 5.2, 'metal', 'metal', false, 0.45);
  // Stairs linking both catwalks (y = 2.4m) up onto the central bridge (y = 3.2m)
  b.stairs(-16.5, 0, '+x', 4.6, 4.0, 2.4, 3.2, 'metal', 'metal', false);
  b.stairs(16.5, 0, '-x', 4.6, 4.0, 2.4, 3.2, 'metal', 'metal', false);

  // Bridge sniper cover plates (North & South edges, leaving wide peek gaps)
  b.block(-5.5, 3.72, 2.35, 3.6, 1.04, 0.4, 'containerRed', 'metal', 'cover');
  b.block(5.5, 3.72, -2.35, 3.6, 1.04, 0.4, 'containerBlue', 'metal', 'cover');
  b.crate(0, 3.2, 0, 1.05);

  // Overhead gantry beams casting dynamic shadow stripes
  b.deco(0, 6.2, -14, 46, 0.6, 0.8, 'metal');
  b.deco(0, 6.2, 14, 46, 0.6, 0.8, 'metal');

  // Painted industrial yard decals
  b.wallDecal('BRIDGE ↑', -19.5, 4.5, 27.2, Math.PI, 3.2, 1.0, '#f59e0b');
  b.wallDecal('BRIDGE ↑', 19.5, 4.5, -27.2, 0, 3.2, 1.0, '#38bdf8');
  b.wallDecal('BAY A', -10.5, 4.6, -27.2, 0, 2.8, 1.0, '#ef4444');
  b.wallDecal('BAY B', 10.5, 4.6, 27.2, Math.PI, 2.8, 1.0, '#38bdf8');
  b.siteDecal('A', -19.5, 2.4, 0, 3.2);
  b.siteDecal('B', 19.5, 2.4, 0, 3.2);

  const ctSpawns = [
    { x: -5.5, y: 0, z: -22.5, yaw: Math.PI },
    { x: 5.5, y: 0, z: -22.5, yaw: Math.PI },
    { x: 0, y: 0, z: -23.0, yaw: Math.PI },
    { x: -12.0, y: 0, z: -23.0, yaw: Math.PI * 0.92 },
    { x: 12.0, y: 0, z: -23.0, yaw: -Math.PI * 0.92 },
  ];

  const tSpawns = [
    { x: 0, y: 0, z: 23.0, yaw: 0 },
    { x: -5.5, y: 0, z: 23.0, yaw: 0 },
    { x: 5.5, y: 0, z: 23.0, yaw: 0 },
    { x: -12.0, y: 0, z: 23.0, yaw: 0.25 },
    { x: 12.0, y: 0, z: 23.0, yaw: -0.25 },
  ];

  const dmSpawns = [
    ...ctSpawns,
    ...tSpawns,
    { x: -19.5, y: 2.4, z: 0, yaw: -Math.PI / 2 },
    { x: 19.5, y: 2.4, z: 0, yaw: Math.PI / 2 },
    { x: 0, y: 3.2, z: 0, yaw: 0 },
  ];

  return {
    meta: CARGO_AIM_META,
    group: b.group,
    ctSpawns,
    tSpawns,
    dmSpawns,
    // Walkable links from the yard round to the catwalk stairs (bomb carriers / defusers)
    navPaths: [
      [[-6, 14], [-12, 22.5], [-19.5, 22.5], [-19.5, 19], [-19.5, 12], [-19.5, 4], [-19.5, 0]],
      [[6, 14], [12, 22.5], [19.5, 22.5], [19.5, 19], [19.5, 12], [19.5, 4], [19.5, 0]],
      [[-5.5, -16], [-12, -22.5], [-19.5, -22.5], [-19.5, -19], [-19.5, -12], [-19.5, -4], [-19.5, 0]],
      [[5.5, -16], [12, -22.5], [19.5, -22.5], [19.5, -19], [19.5, -12], [19.5, -4], [19.5, 0]],
    ].map(pl => pl.map(([x, z]) => ({ x, z }))),
    sites: [
      { id: 'A', x: -19.5, y: 2.4, z: 0, radius: 3.6 },
      { id: 'B', x: 19.5, y: 2.4, z: 0, radius: 3.6 },
    ],
    zones: [
      { name: 'SNIPER BRIDGE', minX: -14, maxX: 14, minZ: -3.5, maxZ: 3.5 },
      { name: 'WEST CATWALK', minX: -24, maxX: -15, minZ: -15, maxZ: 15 },
      { name: 'EAST CATWALK', minX: 15, maxX: 24, minZ: -15, maxZ: 15 },
      { name: 'CT BASE', minX: -24, maxX: 24, minZ: -28, maxZ: -15 },
      { name: 'T BASE', minX: -24, maxX: 24, minZ: 15, maxZ: 28 },
      { name: 'CONTAINER YARD', minX: -15, maxX: 15, minZ: -15, maxZ: 15 },
    ],
    botRoutes: [
      // T pushing West lane
      {
        team: 't',
        variant: 0,
        waypoints: [
          { x: -6.0, z: 14.0, speed: 3.2, pause: 0.9 },
          { x: -6.0, z: 0.0, speed: 3.4, pause: 1.0 },
          { x: -6.0, z: -12.0, speed: 3.0, pause: 1.0 },
        ],
      },
      // T climbing West catwalk & sniper bridge
      {
        team: 't',
        variant: 1,
        waypoints: [
          { x: -19.5, z: 19.0, speed: 3.2, pause: 0.6 },
          { x: -19.5, z: 2.0, speed: 2.8, pause: 1.4 },
          { x: -7.5, z: 0.0, speed: 2.6, pause: 1.6 },
        ],
      },
      // T pushing East lane
      {
        team: 't',
        variant: 2,
        waypoints: [
          { x: 6.0, z: 14.0, speed: 3.2, pause: 0.9 },
          { x: 6.0, z: 0.0, speed: 3.4, pause: 1.0 },
          { x: 6.0, z: -12.0, speed: 3.0, pause: 1.0 },
        ],
      },
      // T peeking South mid
      {
        team: 't',
        variant: 0,
        waypoints: [
          { x: -4.8, z: 16.5, speed: 2.6, pause: 1.4 },
          { x: 4.8, z: 16.5, speed: 2.6, pause: 1.4 },
        ],
      },
      // T flanking East catwalk
      {
        team: 't',
        variant: 1,
        waypoints: [
          { x: 19.5, z: 18.0, speed: 3.0, pause: 0.8 },
          { x: 19.5, z: -4.0, speed: 2.8, pause: 1.4 },
        ],
      },
      // CT climbing East catwalk & sniper bridge
      {
        team: 'ct',
        variant: 0,
        waypoints: [
          { x: 19.5, z: -18.0, speed: 3.0, pause: 0.6 },
          { x: 19.5, z: 0.0, speed: 2.8, pause: 1.3 },
          { x: 7.5, z: 0.0, speed: 2.6, pause: 1.6 },
        ],
      },
      // CT patrolling North lane
      {
        team: 'ct',
        variant: 1,
        waypoints: [
          { x: -5.5, z: -16.0, speed: 2.6, pause: 1.4 },
          { x: 5.5, z: -16.0, speed: 2.6, pause: 1.4 },
        ],
      },
      // CT West lane duel
      {
        team: 'ct',
        variant: 2,
        waypoints: [
          { x: -15.0, z: -10.0, speed: 2.8, pause: 1.1 },
          { x: -6.0, z: -8.0, speed: 2.8, pause: 1.2 },
        ],
      },
      // CT East lane duel
      {
        team: 'ct',
        variant: 0,
        waypoints: [
          { x: 15.0, z: -10.0, speed: 2.8, pause: 1.1 },
          { x: 6.0, z: -8.0, speed: 2.8, pause: 1.2 },
        ],
      },
    ],
    orbitCenter: new THREE.Vector3(0, 1.5, 0),
    orbitRadius: 34,
    orbitHeight: 19,
  };
}
