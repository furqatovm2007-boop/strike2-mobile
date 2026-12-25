import * as THREE from 'three';
import { PhysicsWorld } from '../engine/Physics';
import { MapBuilder, type BuiltMap, type MapMeta } from './MapBuilder';

export const MIRAGE_YARD_META: MapMeta = {
  id: 'mirage_yard',
  name: 'MIRAGE YARD',
  subtitle: 'Palace · A Ramp · Sniper Window · Apartments',
  theme: 'PLASTER & BRICK ARCHES',
  bounds: { minX: -33, maxX: 33, minZ: -36, maxZ: 36 },
  radarScale: 1.6,
  shadowHalfW: 42,
  shadowHalfH: 46,
  fogColor: 0xdacbb4,
  fogDensity: 0.0078,
  previewRects: [
    // Palace elevated balcony
    { x: 24, z: -4, w: 12, d: 24, kind: 'elevated' },
    // Apartments elevated balcony
    { x: -24, z: -4, w: 12, d: 24, kind: 'elevated' },
    // CT Sniper Nest
    { x: 0, z: -20, w: 10, d: 7, kind: 'elevated' },
    // Mid / A / B dividers
    { x: 10, z: 6, w: 2, d: 24, kind: 'wall' },
    { x: -10, z: 6, w: 2, d: 24, kind: 'wall' },
    // Bombsite A brick colonnade & crates
    { x: 20, z: -22, w: 2.2, d: 2.2, kind: 'cover' },
    { x: 14, z: -18, w: 1.6, d: 1.6, kind: 'cover' },
    // Bombsite B cover & van/crates
    { x: -20, z: -22, w: 2.4, d: 2.4, kind: 'cover' },
    { x: -15, z: -16, w: 1.6, d: 1.6, kind: 'cover' },
    // Mid boxes
    { x: 0, z: 2, w: 2.4, d: 2.4, kind: 'cover' },
  ],
  previewSites: [
    { id: 'A', x: 20, z: -21 },
    { id: 'B', x: -21, z: -21 },
  ],
  previewSpawns: [
    { team: 'ct', x: 0, z: -30 },
    { team: 't', x: 0, z: 30 },
  ],
};

/**
 * Mirage Yard (Mirage inspired Mediterranean plaster & brick arch map):
 * - T Spawn square (+Z) with sightlines to Apartments, Mid & Palace/A-Ramp
 * - Palace (+X): covered elevated hallway (y = 2.2m) overlooking Bombsite A
 * - Bombsite A (NE): tiled plaza with brick arches, colonnade pillars, triple crate stack
 * - Mid + Connector + Sniper's Nest window (y = 1.8m) overlooking Mid
 * - B Apartments (-X): covered elevated interior + open Balcony overlooking Bombsite B
 * - Bombsite B (NW): brick arches, market window/doorway, cover crates
 */
export function buildMirageYard(physics: PhysicsWorld): BuiltMap {
  const b = new MapBuilder(physics);

  // Tiled Mediterranean courtyard ground + perimeter plaster walls
  b.floor(66, 72, 'tiles', 0, 0, 0, 3.0);
  b.wall(-33, -36, 33, -36, 7.2, 1.4, 'plaster', 'stone');
  b.wall(-33, 36, 33, 36, 7.2, 1.4, 'plaster', 'stone');
  b.wall(-33, -36, -33, 36, 7.2, 1.4, 'plaster', 'stone');
  b.wall(33, -36, 33, 36, 7.2, 1.4, 'plaster', 'stone');

  // --- T SPAWN PLAZA (South +Z) ---
  b.wallDecal('A →', 12, 3.0, 35.2, Math.PI, 3.0, 1.1, '#ef4444');
  b.wallDecal('← B', -12, 3.0, 35.2, Math.PI, 3.0, 1.1, '#f59e0b');
  b.crate(-5.5, 0, 25.5, 1.0);
  b.crate(5.5, 0, 25.5, 1.0);

  // --- MID SEPARATING WALLS WITH CONNECTOR & ARCHES ---
  b.wall(10.5, 20, 10.5, -2, 6.2, 1.3, 'plaster', 'stone');
  b.wall(-10.5, 20, -10.5, -6, 6.2, 1.3, 'plaster', 'stone');

  // Mid center cover & archways
  b.archway(0, 16, 'x', 20.0, 6.2, 4.4, 1.6, 1.4, 'brick', 'stone');
  b.wallDecal('MID', 0, 5.0, 16.8, 0, 2.6, 0.95, '#f59e0b');
  b.crateStack(0, 0, 3.5);
  b.block(-5.0, 0.58, -4.5, 2.8, 1.15, 0.8, 'brick', 'stone', 'cover');
  b.crate(5.5, 0, -4.5, 1.05);

  // --- MID SNIPER'S NEST (Elevated y = 1.8m window room overlooking Mid) ---
  b.platform(0, 1.8, -19.5, 13.0, 7.0, 'concrete', 'concrete', true);
  // Window opening facing South down Mid
  b.windowWall(0, -16.2, 'x', 13.0, 4.6, 1.0, 2.1, 4.4, 1.2, 'plaster', 'stone', 1.8);
  b.roof(0, 6.0, -19.5, 13.4, 7.4, 0.65, 'brick');
  // Stairs up from CT side
  b.stairs(0, -23.0, '-z', 4.8, 5.2, 0, 1.8, 'concrete', 'concrete', true);
  b.wallDecal('NEST', 0, 5.2, -15.5, 0, 2.6, 0.85, '#38bdf8');

  // Connector stairway linking Mid -> Bombsite A
  b.stairs(10.5, -10.5, '+x', 5.2, 4.6, 0, 1.2, 'tiles', 'concrete', true);
  b.archway(10.5, -10.5, 'z', 8.0, 5.8, 4.2, 1.3, 1.2, 'brick', 'stone');

  // --- PALACE (East elevated covered hall, y = 2.2m) ---
  b.platform(26.0, 2.2, 1.0, 12.6, 22.0, 'tiles', 'concrete', true);
  b.roof(26.0, 5.8, 1.0, 13.0, 22.4, 0.7, 'plaster');
  // Stairs up from T side into Palace
  b.stairs(26.0, 12.0, '+z', 5.2, 6.6, 0, 2.2, 'tiles', 'concrete', true);
  // Palace inner wall overlooking A-site with balcony doorway + arch
  b.doorway(19.7, -5.5, 'z', 11.0, 4.4, 4.0, 3.0, 1.1, 'brick', 'stone', 2.2, false);
  b.block(26.0, 2.75, -9.8, 5.5, 1.1, 0.6, 'brick', 'stone', 'cover');
  // Stairs down from Palace front to A-site flank
  b.stairs(20.0, -10.0, '-x', 4.2, 5.2, 2.2, 0, 'concrete', 'concrete', true);
  b.wallDecal('PALACE ↑', 26.0, 4.5, 19.6, 0, 3.2, 0.95, '#ef4444');

  // --- A RAMP & BOMBSITE A (NE Tiled Plaza) ---
  // A-Ramp lower entrance arch
  b.archway(15.2, 10.5, 'x', 9.2, 6.2, 4.4, 1.2, 1.3, 'brick', 'stone');
  b.wallDecal('A RAMP', 15.2, 5.0, 11.2, 0, 2.9, 0.9, '#ef4444');
  // Brick colonnade pillars framing Bombsite A
  b.block(15.0, 2.8, -26.5, 1.6, 5.6, 1.6, 'brick', 'stone', 'wall');
  b.block(22.0, 2.8, -26.5, 1.6, 5.6, 1.6, 'brick', 'stone', 'wall');
  b.block(29.0, 2.8, -26.5, 1.6, 5.6, 1.6, 'brick', 'stone', 'wall');
  b.deco(22.0, 5.6, -26.5, 16.5, 0.9, 1.8, 'sandstone');
  // Default / Triple jumpable crates + Firebox
  b.crateStack(21.5, 0, -21.0);
  b.crate(15.2, 0, -17.5, 1.05);
  b.crate(28.5, 0, -15.5, 1.1);
  b.block(16.0, 0.65, -22.5, 1.8, 1.3, 1.8, 'brick', 'stone', 'cover');
  // Raised CT-side A ledge (stairs up to y = 1.6m)
  b.platform(28.5, 1.6, -31.5, 8.0, 7.6, 'concrete', 'concrete', true);
  b.stairs(24.5, -31.5, '-x', 4.4, 4.8, 0, 1.6, 'concrete', 'concrete', true);
  b.siteDecal('A', 19.5, 0, -19.8, 4.2);
  b.wallDecal('SITE A', 22.0, 4.6, -35.2, 0, 3.6, 1.15, '#ef4444');

  // --- B APARTMENTS & BALCONY (West elevated interior, y = 2.2m) ---
  b.platform(-26.0, 2.2, 1.0, 12.6, 22.0, 'concrete', 'concrete', true);
  b.roof(-26.0, 5.8, 1.0, 13.0, 22.4, 0.7, 'plaster');
  // Stairs up from T side into Apartments
  b.stairs(-26.0, 12.0, '+z', 5.2, 6.6, 0, 2.2, 'concrete', 'concrete', true);
  // Open Balcony wall facing Bombsite B with window & stairs down
  b.windowWall(-26.0, -9.8, 'x', 12.6, 5.2, 0.95, 2.2, 3.8, 1.0, 'brick', 'stone', 2.2);
  b.doorway(-19.7, -5.5, 'z', 11.0, 4.0, 3.8, 2.9, 1.1, 'brick', 'stone', 2.2, false);
  b.stairs(-20.0, -10.5, '+x', 4.2, 5.4, 2.2, 0, 'concrete', 'concrete', true);
  b.wallDecal('APTS ↑', -26.0, 4.5, 19.6, 0, 3.2, 0.95, '#f59e0b');

  // --- BOMBSITE B (NW Courtyard with Brick Arches & Market Doorway) ---
  b.archway(-21.0, -15.5, 'x', 18.0, 6.0, 4.2, 1.5, 1.3, 'brick', 'stone');
  b.block(-14.5, 2.6, -24.5, 1.5, 5.2, 1.5, 'brick', 'stone', 'wall');
  b.block(-27.5, 2.6, -24.5, 1.5, 5.2, 1.5, 'brick', 'stone', 'wall');
  // Market wall separating B from CT Spawn with sniper window + doorway
  b.doorway(-10.5, -24.5, 'z', 14.0, 3.8, 5.8, 3.6, 1.3, 'plaster', 'stone', 0, false);
  b.windowWall(-10.5, -16.5, 'z', 8.0, 3.2, 1.05, 2.0, 5.6, 1.2, 'plaster', 'stone', 0);
  // Cover crates + van substitute box
  b.crateStack(-21.0, 0, -21.5);
  b.crate(-27.5, 0, -18.5, 1.05);
  b.crate(-16.0, 0, -28.0, 1.05);
  b.block(-28.5, 0.85, -14.0, 2.2, 1.7, 4.4, 'containerBlue', 'metal', 'cover');
  b.siteDecal('B', -21.0, 0, -25.8, 4.2);
  b.wallDecal('SITE B', -21.0, 4.6, -35.2, 0, 3.6, 1.15, '#f59e0b');

  // --- CT SPAWN COVER ---
  b.crate(-4.5, 0, -30.5, 1.0);
  b.crate(5.5, 0, -30.5, 1.0);

  const ctSpawns = [
    { x: 0, y: 0, z: -31.5, yaw: Math.PI },
    { x: 3.5, y: 0, z: -32.0, yaw: Math.PI },
    { x: -3.5, y: 0, z: -32.0, yaw: Math.PI },
    { x: 8.5, y: 0, z: -29.5, yaw: Math.PI * 0.85 },
    { x: -7.5, y: 0, z: -29.5, yaw: -Math.PI * 0.85 },
  ];

  const tSpawns = [
    { x: 0, y: 0, z: 30.5, yaw: 0 },
    { x: -4.0, y: 0, z: 31.0, yaw: 0 },
    { x: 4.0, y: 0, z: 31.0, yaw: 0 },
    { x: -8.5, y: 0, z: 29.5, yaw: 0.2 },
    { x: 8.5, y: 0, z: 29.5, yaw: -0.2 },
  ];

  const dmSpawns = [
    ...ctSpawns,
    ...tSpawns,
    { x: 24.5, y: 0, z: -18.0, yaw: 0.4 },
    { x: -24.5, y: 0, z: -28.0, yaw: Math.PI },
    { x: 26.0, y: 2.2, z: 0, yaw: 0 },
    { x: -26.0, y: 2.2, z: 0, yaw: 0 },
    { x: 0, y: 1.8, z: -19.5, yaw: Math.PI },
  ];

  return {
    meta: MIRAGE_YARD_META,
    group: b.group,
    ctSpawns,
    tSpawns,
    dmSpawns,
    sites: [
      { id: 'A', x: 19.5, y: 0, z: -19.8, radius: 4.5 },
      { id: 'B', x: -21.0, y: 0, z: -25.8, radius: 4.5 },
    ],
    zones: [
      { name: 'PALACE', minX: 19.5, maxX: 33, minZ: -11, maxZ: 14 },
      { name: 'BOMBSITE A', minX: 10.5, maxX: 33, minZ: -36, maxZ: -11 },
      { name: 'APARTMENTS', minX: -33, maxX: -19.5, minZ: -11, maxZ: 14 },
      { name: 'BOMBSITE B', minX: -33, maxX: -10.5, minZ: -36, maxZ: -11 },
      { name: 'SNIPER NEST', minX: -7, maxX: 7, minZ: -24, maxZ: -15 },
      { name: 'T SPAWN', minX: -18, maxX: 18, minZ: 22, maxZ: 36 },
      { name: 'CT SPAWN', minX: -12, maxX: 12, minZ: -36, maxZ: -23 },
      { name: 'MID', minX: -10.5, maxX: 10.5, minZ: -16, maxZ: 22 },
    ],
    botRoutes: [
      // T pushing Mid
      {
        team: 't',
        variant: 0,
        waypoints: [
          { x: 0.0, z: 10.0, speed: 2.8, pause: 1.4 },
          { x: 3.5, z: -1.5, speed: 3.0, pause: 1.4 },
          { x: -3.5, z: -1.5, speed: 2.6, pause: 1.5 },
        ],
      },
      // T climbing Palace (y = 2.2m)
      {
        team: 't',
        variant: 1,
        waypoints: [
          { x: 26.0, z: 16.0, speed: 3.0, pause: 0.8 },
          { x: 26.0, z: 2.0, speed: 2.7, pause: 1.4 },
          { x: 22.0, z: -5.5, speed: 2.5, pause: 1.4 },
        ],
      },
      // T pushing A Ramp onto site
      {
        team: 't',
        variant: 2,
        waypoints: [
          { x: 15.2, z: 15.0, speed: 3.2, pause: 0.9 },
          { x: 15.5, z: -4.0, speed: 3.0, pause: 1.2 },
          { x: 18.5, z: -16.5, speed: 2.6, pause: 1.6 },
        ],
      },
      // T climbing Apartments balcony (y = 2.2m)
      {
        team: 't',
        variant: 0,
        waypoints: [
          { x: -26.0, z: 16.0, speed: 3.0, pause: 0.8 },
          { x: -26.0, z: 1.0, speed: 2.8, pause: 1.5 },
          { x: -23.0, z: -6.5, speed: 2.5, pause: 1.5 },
        ],
      },
      // T flanking into B plaza
      {
        team: 't',
        variant: 1,
        waypoints: [
          { x: -15.5, z: -13.0, speed: 2.8, pause: 1.2 },
          { x: -22.5, z: -19.0, speed: 2.6, pause: 1.6 },
        ],
      },
      // CT in Sniper Nest (elevated y = 1.8m)
      {
        team: 'ct',
        variant: 0,
        waypoints: [
          { x: -2.0, z: -19.2, speed: 2.1, pause: 2.0 },
          { x: 2.0, z: -19.2, speed: 2.1, pause: 2.0 },
        ],
      },
      // CT holding Bombsite A
      {
        team: 'ct',
        variant: 1,
        waypoints: [
          { x: 18.5, z: -22.0, speed: 2.4, pause: 1.6 },
          { x: 25.0, z: -20.5, speed: 2.5, pause: 1.4 },
        ],
      },
      // CT holding Bombsite B
      {
        team: 'ct',
        variant: 2,
        waypoints: [
          { x: -18.5, z: -25.0, speed: 2.4, pause: 1.6 },
          { x: -24.5, z: -25.0, speed: 2.4, pause: 1.5 },
        ],
      },
      // CT patrolling Mid connector
      {
        team: 'ct',
        variant: 0,
        waypoints: [
          { x: 7.0, z: -11.0, speed: 2.6, pause: 1.4 },
          { x: 2.0, z: -9.5, speed: 2.6, pause: 1.4 },
        ],
      },
    ],
    orbitCenter: new THREE.Vector3(0, 1.5, -5),
    orbitRadius: 41,
    orbitHeight: 22,
  };
}
