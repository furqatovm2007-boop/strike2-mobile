import * as THREE from 'three';
import { PhysicsWorld } from '../engine/Physics';
import { MapBuilder, type BuiltMap, type MapMeta } from './MapBuilder';

export const DUSTLINE_META: MapMeta = {
  id: 'dustline',
  name: 'DUSTLINE',
  subtitle: 'Long A · Mid Doors · Catwalk · B Tunnels',
  theme: 'DESERT SANDSTONE',
  bounds: { minX: -34, maxX: 34, minZ: -38, maxZ: 38 },
  radarScale: 1.55,
  shadowHalfW: 44,
  shadowHalfH: 48,
  fogColor: 0xdcc7a1,
  fogDensity: 0.0075,
  previewRects: [
    // T Spawn terrace
    { x: 0, z: 30, w: 30, d: 10, kind: 'elevated' },
    // Bombsite A platform
    { x: 22, z: -22, w: 16, d: 16, kind: 'elevated' },
    // Catwalk
    { x: 8.5, z: -10, w: 5, d: 24, kind: 'elevated' },
    // Bombsite B raised back
    { x: -25, z: -29, w: 12, d: 6, kind: 'elevated' },
    // Mid corridor dividers
    { x: -7, z: 2, w: 2, d: 34, kind: 'wall' },
    { x: 7, z: 10, w: 2, d: 18, kind: 'wall' },
    // B Tunnels walls
    { x: -16, z: 4, w: 2, d: 30, kind: 'wall' },
    // Long A divider
    { x: 16, z: 4, w: 2, d: 30, kind: 'wall' },
    // Cover crates & boxes
    { x: 24, z: -22, w: 2.2, d: 2.2, kind: 'cover' },
    { x: 19, z: -18, w: 1.6, d: 1.6, kind: 'cover' },
    { x: -22, z: -20, w: 2.2, d: 2.2, kind: 'cover' },
    { x: 0, z: -6, w: 2.8, d: 0.8, kind: 'cover' },
    { x: 26, z: 4, w: 2.2, d: 2.2, kind: 'cover' },
    { x: -24, z: 4, w: 2.0, d: 2.0, kind: 'cover' },
  ],
  previewSites: [
    { id: 'A', x: 22, z: -22 },
    { id: 'B', x: -23, z: -20 },
  ],
  previewSpawns: [
    { team: 'ct', x: 0, z: -31 },
    { team: 't', x: 0, z: 31 },
  ],
};

/**
 * Dustline (Dust 2 inspired multi-lane tactical defusal map):
 * - Elevated T Spawn terrace (+Z) with stairs down to Mid, Long A & B Tunnels
 * - Long A (+X) with double doors & jumpable crates leading to A-Ramp
 * - Mid corridor with iconic Mid Double Doors sniper gap & archway
 * - Elevated Catwalk (y = 2.0m) climbed from Mid onto Bombsite A
 * - Covered B Tunnels (-X) with roof shadows exiting to Bombsite B
 * - Bombsite A (elevated y = 2.0m) & Bombsite B (raised back platform + sniper window)
 */
export function buildDustline(physics: PhysicsWorld): BuiltMap {
  const b = new MapBuilder(physics);

  // Main desert sand floor + perimeter sandstone walls
  b.floor(68, 76, 'sandFloor', 0, 0, 0, 3.4);
  b.wall(-34, -38, 34, -38, 7.5, 1.4, 'sandstone', 'stone');
  b.wall(-34, 38, 34, 38, 7.5, 1.4, 'sandstone', 'stone');
  b.wall(-34, -38, -34, 38, 7.5, 1.4, 'sandstone', 'stone');
  b.wall(34, -38, 34, 38, 7.5, 1.4, 'sandstone', 'stone');

  // --- T SPAWN TERRACE (South, elevated y = 1.2m) ---
  b.platform(0, 1.2, 31, 34, 12, 'tiles', 'concrete', true);
  // Stairs down from T terrace into Mid, Long A, and B Tunnels
  b.stairs(0, 25, '-z', 5.2, 4.4, 1.2, 0, 'tiles', 'concrete', true);
  b.stairs(13.5, 25, '-z', 4.6, 4.4, 1.2, 0, 'tiles', 'concrete', true);
  b.stairs(-13.5, 25, '-z', 4.6, 4.4, 1.2, 0, 'tiles', 'concrete', true);
  // Back wall decals pointing toward sites
  b.wallDecal('A →', 9.5, 3.2, 37.2, Math.PI, 3.2, 1.15, '#ef4444');
  b.wallDecal('← B', -9.5, 3.2, 37.2, Math.PI, 3.2, 1.15, '#f59e0b');
  b.crate(-6, 1.2, 28, 1.05);
  b.crate(6, 1.2, 28, 1.05);

  // --- LANE SEPARATORS ---
  // East wall separating Mid & Long A
  b.wall(15.5, 20, 15.5, -10, 5.8, 1.4, 'sandstone', 'stone');
  // West wall separating Mid & B Tunnels
  b.wall(-15.5, 20, -15.5, -12, 5.8, 1.4, 'sandstone', 'stone');
  // Inner Mid West wall (leaves tunnel connector gap around z = -12..-18)
  b.wall(-7.5, 18, -7.5, -10, 5.6, 1.2, 'plaster', 'stone');
  // Inner Mid East lower wall (catwalk support edge)
  b.wall(6.5, 18, 6.5, 4, 5.4, 1.2, 'plaster', 'stone');

  // --- LONG A (East Corridor + Iconic Double Doors) ---
  b.doorway(24.75, 14.5, 'x', 18.5, 5.8, 6.0, 3.8, 1.4, 'sandstone', 'stone', 0, true);
  b.wallDecal('LONG A ↑', 24.5, 4.9, 15.3, 0, 3.4, 1.05, '#ef4444');
  b.wallDecal('A →', 16.3, 2.8, 22, -Math.PI / 2, 2.8, 1.0, '#ef4444');
  // Long A pit/cover crates & corner arch
  b.crate(29.5, 0, 7, 1.1);
  b.crate(29.5, 0, 5.9, 1.0);
  b.crateStack(21, 0, 1.5);
  b.crate(30.5, 0, -4, 1.1);
  b.archway(24.5, -6, 'x', 18.2, 6.2, 4.4, 1.4, 1.4, 'sandstone', 'stone');

  // --- MID CORRIDOR & MID DOUBLE DOORS ---
  // Classic Mid Double Doors with narrow sniper gap
  b.doorway(-0.5, -12, 'x', 14.0, 4.4, 5.8, 3.8, 1.3, 'sandstone', 'stone', 0, true);
  b.wallDecal('MID', -0.5, 4.8, -11.2, 0, 2.6, 0.95, '#f59e0b');
  // Low brick cover in Mid
  b.block(-0.5, 0.55, 6.5, 3.2, 1.1, 0.8, 'brick', 'stone', 'cover');
  // Mid Archway leading toward CT Spawn
  b.archway(-0.5, -23, 'x', 16.0, 6.0, 4.2, 1.6, 1.4, 'plaster', 'stone');
  b.crate(-4.2, 0, 0.5, 1.0);
  b.crate(3.4, 0, -4.5, 1.0);

  // --- ELEVATED CATWALK (Short A, y = 2.0m) ---
  b.platform(10.8, 2.0, -7, 6.8, 22, 'tiles', 'concrete', true);
  // Stairs up to Catwalk from Mid South (+Z)
  b.stairs(10.8, 4.0, '+z', 5.2, 6.8, 0, 2.0, 'tiles', 'concrete', true);
  // Parapet low wall overlooking Mid
  b.block(7.7, 2.48, -7, 0.45, 0.96, 18.5, 'sandstone', 'stone', 'cover');
  b.wallDecal('SHORT A →', 10.8, 2.6, 10.5, 0, 2.8, 0.85, '#ef4444');
  // Decorative arch over Catwalk entry
  b.archway(10.8, 3.6, 'x', 6.8, 4.2, 3.1, 0.9, 1.0, 'sandstone', 'stone', 2.0);
  // Bridge onto Bombsite A platform
  b.platform(14.5, 2.0, -16, 4.2, 5.2, 'tiles', 'concrete', true);

  // --- BOMBSITE A (Elevated NE Platform, y = 2.0m) ---
  b.platform(24.0, 2.0, -23.5, 18.0, 17.0, 'tiles', 'concrete', true);
  // A-Ramp from Long A
  b.stairs(24.5, -15.0, '+z', 6.2, 6.8, 0, 2.0, 'concrete', 'concrete', true);
  // CT-Ramp from CT Spawn (West side of A)
  b.stairs(15.0, -26.5, '-x', 5.2, 6.6, 0, 2.0, 'concrete', 'concrete', true);
  // Site cover crates & gooseneck corner wall
  b.crateStack(25.5, 2.0, -22.5);
  b.crate(20.5, 2.0, -18.5, 1.05);
  b.crate(28.5, 2.0, -27.5, 1.05);
  b.crate(20.5, 2.0, -27.5, 1.1);
  b.block(28.5, 2.6, -16.8, 3.6, 1.2, 0.7, 'brick', 'stone', 'cover');
  // Site spray decal + wall sign
  b.siteDecal('A', 22.8, 2.0, -22.2, 4.0);
  b.wallDecal('SITE A', 24.0, 4.8, -37.2, 0, 3.6, 1.15, '#ef4444');

  // --- B TUNNELS (West covered interior) ---
  // Interior pillars & roof slab casting dramatic tunnel shadows
  b.roof(-24.8, 4.4, 4.5, 18.4, 21.0, 0.75, 'concrete');
  b.block(-24.8, 2.2, 10, 1.5, 4.4, 1.5, 'plaster', 'stone', 'wall');
  b.block(-24.8, 2.2, -1, 1.5, 4.4, 1.5, 'plaster', 'stone', 'wall');
  b.crate(-29.5, 0, 8, 1.0);
  b.crate(-20.2, 0, 3, 1.05);
  // Tunnel exit doorway into Bombsite B
  b.doorway(-24.8, -6.5, 'x', 18.4, 5.2, 5.8, 3.8, 1.4, 'sandstone', 'stone', 0, false);
  b.wallDecal('← B', -16.3, 2.8, 22, Math.PI / 2, 2.8, 1.0, '#f59e0b');
  b.wallDecal('B TUNNELS', -24.8, 4.8, 15.6, 0, 3.4, 0.95, '#f59e0b');
  // Mid-to-B lower connector doorway
  b.doorway(-15.5, -14.5, 'z', 9.0, 4.2, 5.6, 3.6, 1.3, 'plaster', 'stone', 0, false);

  // --- BOMBSITE B (NW courtyard + raised back platform + sniper window) ---
  b.platform(-25.0, 1.2, -31.5, 16.0, 11.0, 'concrete', 'concrete', true);
  b.stairs(-22.5, -26.0, '+z', 4.8, 4.2, 0, 1.2, 'concrete', 'concrete', true);
  // Window wall facing CT Spawn
  b.windowWall(-14.5, -27.5, 'z', 14.0, 3.6, 1.1, 2.2, 5.4, 1.2, 'brick', 'stone', 0);
  // Cover crates + double stack + site spray
  b.crateStack(-25.5, 0, -18.5);
  b.crate(-19.5, 0, -15.5, 1.05);
  b.crate(-30.5, 0, -21.5, 1.0);
  b.crate(-29.0, 1.2, -29.5, 1.05);
  b.archway(-24.8, -12.0, 'x', 18.0, 5.8, 4.2, 1.4, 1.2, 'sandstone', 'stone');
  b.siteDecal('B', -23.0, 0, -21.5, 4.0);
  b.wallDecal('SITE B', -24.8, 4.6, -37.2, 0, 3.6, 1.15, '#f59e0b');

  // --- CT SPAWN COVER ---
  b.crate(-6.5, 0, -32.5, 1.05);
  b.crate(5.5, 0, -31.0, 1.05);
  b.block(-0.5, 0.55, -27.5, 3.0, 1.1, 0.8, 'brick', 'stone', 'cover');

  const ctSpawns = [
    { x: -1.0, y: 0, z: -31.5, yaw: Math.PI },
    { x: 2.5, y: 0, z: -32.5, yaw: Math.PI },
    { x: -4.5, y: 0, z: -32.0, yaw: Math.PI },
    { x: 6.5, y: 0, z: -29.5, yaw: Math.PI * 0.85 },
    { x: -8.5, y: 0, z: -29.5, yaw: -Math.PI * 0.85 },
  ];

  const tSpawns = [
    { x: 0, y: 1.2, z: 32.5, yaw: 0 },
    { x: -4.0, y: 1.2, z: 32.0, yaw: 0 },
    { x: 4.0, y: 1.2, z: 32.0, yaw: 0 },
    { x: -8.5, y: 1.2, z: 31.0, yaw: 0.2 },
    { x: 8.5, y: 1.2, z: 31.0, yaw: -0.2 },
  ];

  const dmSpawns = [
    ...ctSpawns,
    ...tSpawns,
    { x: 24.5, y: 2.0, z: -25.0, yaw: 0.4 },
    { x: -25.0, y: 0, z: -15.0, yaw: Math.PI },
    { x: 10.8, y: 2.0, z: -6.0, yaw: 0 },
    { x: 25.0, y: 0, z: 8.0, yaw: 0 },
    { x: -24.5, y: 0, z: 12.0, yaw: 0 },
  ];

  return {
    meta: DUSTLINE_META,
    group: b.group,
    ctSpawns,
    tSpawns,
    dmSpawns,
    sites: [
      { id: 'A', x: 22.8, y: 2.0, z: -22.2, radius: 4.5 },
      { id: 'B', x: -23.0, y: 0, z: -21.5, radius: 4.5 },
    ],
    zones: [
      { name: 'BOMBSITE A', minX: 15, maxX: 34, minZ: -36, maxZ: -14 },
      { name: 'BOMBSITE B', minX: -34, maxX: -14, minZ: -37, maxZ: -11 },
      { name: 'CATWALK', minX: 6.5, maxX: 15, minZ: -18, maxZ: 10 },
      { name: 'LONG A', minX: 15.5, maxX: 34, minZ: -14, maxZ: 24 },
      { name: 'B TUNNELS', minX: -34, maxX: -15.5, minZ: -11, maxZ: 22 },
      { name: 'T SPAWN', minX: -20, maxX: 20, minZ: 24, maxZ: 38 },
      { name: 'CT SPAWN', minX: -14, maxX: 14, minZ: -38, maxZ: -22 },
      { name: 'MID DOORS', minX: -15.5, maxX: 15.5, minZ: -22, maxZ: 24 },
    ],
    botRoutes: [
      // T pushing Mid
      {
        team: 't',
        variant: 0,
        waypoints: [
          { x: -0.5, z: -15.5, speed: 2.4, pause: 1.4 },
          { x: -0.5, z: -5.5, speed: 3.2, pause: 1.2 },
          { x: -2.0, z: 3.5, speed: 2.6, pause: 1.5 },
        ],
      },
      // T pushing Long A onto elevated A site via A-Ramp
      {
        team: 't',
        variant: 1,
        waypoints: [
          { x: 24.5, z: -2.0, speed: 3.4, pause: 1.0 },
          { x: 24.5, z: -12.0, speed: 3.0, pause: 0.9 },
          { x: 22.8, z: -20.5, speed: 2.6, pause: 1.8 },
        ],
      },
      // T climbing Catwalk (y = 2.0m)
      {
        team: 't',
        variant: 2,
        waypoints: [
          { x: 10.8, z: 12.0, speed: 3.0, pause: 1.0 },
          { x: 10.8, z: -4.0, speed: 2.8, pause: 1.5 },
          { x: 12.5, z: -15.0, speed: 2.6, pause: 1.5 },
        ],
      },
      // T rushing B Tunnels
      {
        team: 't',
        variant: 0,
        waypoints: [
          { x: -20.5, z: 14.0, speed: 3.3, pause: 0.8 },
          { x: -20.5, z: -2.0, speed: 3.1, pause: 1.0 },
          { x: -23.0, z: -14.5, speed: 2.7, pause: 1.6 },
        ],
      },
      // T holding Mid T terrace
      {
        team: 't',
        variant: 1,
        waypoints: [
          { x: 0.0, z: 22.0, speed: 2.5, pause: 1.6 },
          { x: -3.0, z: 14.0, speed: 2.6, pause: 1.4 },
        ],
      },
      // CT defending Mid Doors
      {
        team: 'ct',
        variant: 0,
        waypoints: [
          { x: 2.2, z: -24.5, speed: 2.4, pause: 1.6 },
          { x: -2.5, z: -18.5, speed: 2.4, pause: 1.4 },
        ],
      },
      // CT defending Bombsite A (elevated)
      {
        team: 'ct',
        variant: 1,
        waypoints: [
          { x: 21.5, z: -25.0, speed: 2.3, pause: 1.8 },
          { x: 18.0, z: -21.0, speed: 2.5, pause: 1.5 },
        ],
      },
      // CT rotating CT-Ramp to A
      {
        team: 'ct',
        variant: 2,
        waypoints: [
          { x: 9.5, z: -26.5, speed: 2.8, pause: 1.0 },
          { x: 18.5, z: -26.5, speed: 2.6, pause: 1.5 },
        ],
      },
      // CT defending Bombsite B
      {
        team: 'ct',
        variant: 0,
        waypoints: [
          { x: -22.5, z: -24.0, speed: 2.4, pause: 1.6 },
          { x: -26.5, z: -22.5, speed: 2.3, pause: 1.5 },
        ],
      },
    ],
    orbitCenter: new THREE.Vector3(2, 1.5, -6),
    orbitRadius: 42,
    orbitHeight: 22,
  };
}
