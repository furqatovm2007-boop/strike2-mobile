import * as THREE from 'three';
import type { TextureKind } from '../textures/ProceduralTextures';
import type { PhysicsWorld } from '../engine/Physics';
import type { MapBuilder } from './MapBuilder';
import { add, bar, cube, palm, peak, sign, solid } from './BigKit';
import { arch, awning, barrel, dice, facade, houseSolid, paving, pot, rope, tileRoof, tinted, type House, type TownStyle } from './TownKit';
import { build, C, L, lamp, mat, metaFor, route, sp, tree, W, water, type MapSpec, type Solid } from './NewMaps';

/** Two mid-size bomb maps of our own design: a salt traders' desert town and a stone harbour town. */

/** Wall along x or z with door gaps; each gap gets a lintel from `door` height up. */
const wallRun = (axis: 'x' | 'z', a: number, b: number, at: number, h: number, tex: TextureKind, gaps: [number, number][] = [], door = 2.7, t = 0.5): Solid[] => {
  const out: Solid[] = [], seg = (p: number, q: number, y: number, hh: number) => { if (q - p > 0.05 && hh > 0.05) out.push({ x: axis === 'x' ? (p + q) / 2 : at, z: axis === 'x' ? at : (p + q) / 2, w: axis === 'x' ? q - p : t, d: axis === 'x' ? t : q - p, h: hh, y, tex, kind: 'wall', surface: 'stone' }); };
  let p = a; for (const [g0, g1] of gaps) { seg(p, g0, 0, h); seg(g0, g1, door, h - door); p = g1; } seg(p, b, 0, h); return out;
};
const lid = (x0: number, x1: number, z0: number, z1: number, y: number, tex: TextureKind): Solid => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: 0.25, y, tex, kind: 'wall', surface: 'wood' });
/** Dark timber beams under a ceiling. */
const beams = (b: MapBuilder, x0: number, x1: number, z0: number, z1: number, y: number, color = 0x4a3422) => { for (let x = x0 + 0.6; x < x1; x += 1.6) cube(b, 0.2, 0.22, z1 - z0, mat(color, { roughness: 0.95 }), x, y - 0.11, (z0 + z1) / 2, false); };
/** Backdrop houses behind the outer wall, facing in. */
const backdrop = (b: MapBuilder, X: number, Z: number, st: TownStyle, colors: number[], seed: number, sides: string) => {
  const r = dice(seed);
  for (const s of sides) { const ns = s === 'n' || s === 's', R = ns ? X : Z, sg = s === 'n' || s === 'w' ? -1 : 1;
    for (let u = -R; u < R - 1;) { const len = Math.min(R - u, 6.5 + r() * 5), dep = 6, h = 5.2 + r() * 4.2, off = sg * ((ns ? Z : X) + 0.7 + dep / 2 + r() * 0.5), c = u + len / 2; facade(b, ns ? [c, off, len, dep, h, colors[Math.floor(r() * colors.length)]] : [off, c, dep, len, h, colors[Math.floor(r() * colors.length)]], st, [], { box: true, doors: false, faces: { n: '+z', s: '-z', w: '+x', e: '-x' }[s] }); u += len + (r() < 0.25 ? 1.2 : 0.02); } }
};

// ---------------- SALT TOWN ----------------
const CLAY = [0xfdf3e2, 0xf8e6cb, 0xffffff, 0xf3dcbc];
const SALT_ST: TownStyle = { wall: 'plaster', frame: 0x4a3a2c, shutter: [0x2f5f8a, 0x3f7f98, 0x6b4a30], plinth: 0xb59a74, trim: 0xd9c19a, door: [0x2f5f8a, 0x5a3b24, 0x3d6f6a], roof: 'flat' };
const SALT_H: House[] = [
  [-19, 21.5, 12, 9, 5.8, CLAY[0]], [-5.5, 22, 6, 8, 6.6, CLAY[1]], [6.75, 22, 8.5, 8, 5.6, CLAY[2]], [20.25, 21.5, 9.5, 9, 6.4, CLAY[3]],
  [-19.75, 8.5, 10.5, 9, 6.2, CLAY[2]], [17.75, 7, 14.5, 12, 5.8, CLAY[1]], [-7.5, -16.5, 9, 9, 6.4, CLAY[3]], [7.5, -18.5, 9, 7, 6, CLAY[0]], [7.5, -7.75, 9, 7.5, 5.6, CLAY[2]],
  [-32.5, 13, 3, 26, 5.6, CLAY[1]], [32.5, 13, 3, 26, 5.8, CLAY[0]],
];
const SALT: MapSpec = {
  meta: {
    id: 'salt', name: 'SALT TOWN', subtitle: 'Dye Works · Salt Yard · Traders\' Court', theme: 'DESERT DEFUSAL',
    bounds: { minX: -34, maxX: 34, minZ: -36, maxZ: 36 }, radarScale: 1.4, shadowHalfW: 42, shadowHalfH: 42,
    fogColor: 0xf0ddc0, fogDensity: 0.0045, accent: '#3f8fc0',
    atmo: { sun: { color: 0xffe6bd, intensity: 3.1, pos: [26, 40, 18] }, hemi: { sky: 0xcfe2f7, ground: 0xc9a878, intensity: 0.95 } },
  },
  floor: { tex: 'sandFloor', tile: 4 }, perimeterTex: 'plaster', perimeterH: 3.6, barrierH: 9,
  solids: [
    ...SALT_H.map(h => houseSolid(h, 'plaster')),
    // Low house with a roof terrace over the salt yard, reached by the alley steps
    W(-19.75, 1, 10.5, 6, 2.8, 'plaster'), W(-13.6, 2.2, 1.7, 2, 2.8, 'sandstone'),
    { ...L(-23.2, -1.8, 3.6, 0.35, 1, 'plaster'), y: 2.8 }, { ...L(-16.8, -1.8, 4.6, 0.35, 1, 'plaster'), y: 2.8 }, { ...L(-24.8, 1, 0.35, 5.9, 1, 'plaster'), y: 2.8 }, { ...C(-22.6, 2.6, 1), y: 2.8 },
    // Dye works: a walk-through hall with an open skylight
    ...wallRun('x', -10, 6, 11, 4.2, 'plaster', [[-4, -1]]), ...wallRun('x', -10, 6, -3, 4.2, 'plaster', [[0, 3]]), ...wallRun('z', -3, 11, -10, 4.2, 'plaster', [[2, 5]]), ...wallRun('z', -3, 11, 6, 4.2, 'plaster', [[6, 9]]),
    lid(-10.2, -5, -3.2, 11.2, 4.2, 'planks'), lid(1, 6.2, -3.2, 11.2, 4.2, 'planks'), lid(-5, 1, -3.2, 1, 4.2, 'planks'), lid(-5, 1, 7, 11.2, 4.2, 'planks'),
    // Salt yard (site A)
    ...wallRun('x', -34, -31, -7, 3.4, 'plaster'), ...wallRun('x', -25, -12, -7, 3.4, 'plaster', [[-19, -15.6]], 3.4), ...wallRun('z', -23, -21, -12, 3.4, 'plaster'), ...wallRun('z', -8.4, -6.8, -12, 3.4, 'plaster'),
    ...wallRun('x', -34, -11.8, -23, 3.4, 'plaster', [[-24, -20]], 3.4),
    { x: -30.25, z: -19, w: 7.5, d: 8, h: 1.2, tex: 'planks', kind: 'elevated', surface: 'wood' }, { ...C(-32.6, -16.2, 1.2), y: 1.2 }, { ...C(-28, -21.6, 1.3), y: 1.2 },
    C(-20.6, -9.6, 1.3), C(-19.2, -9.4, 1.1), { ...C(-20.4, -9.6, 1), y: 1.3 }, C(-13.4, -17.4, 1.2), L(-24.6, -17.2, 0.9, 2.4, 1.1, 'planks'),
    // Traders' court (site B): shaded platform
    ...wallRun('z', -24, -22, 12, 3.6, 'plaster'), ...wallRun('x', 12, 34, -24, 3.6, 'plaster', [[19, 23]], 3.6), ...wallRun('x', 12, 25, -4, 3.6, 'plaster', [[17, 20.4]], 3.6), ...wallRun('x', 31, 34, -4, 3.6, 'plaster'),
    { x: 22.5, z: -16, w: 11, d: 8, h: 0.9, tex: 'sandstone', kind: 'elevated', surface: 'stone' },
    ...[[17.4, -19.6], [27.6, -19.6], [17.4, -12.4], [27.6, -12.4]].map(([x, z]) => ({ ...L(x, z, 0.5, 0.5, 3.1, 'sandstone'), y: 0.9 })),
    { ...C(26.2, -18.4, 1.2), y: 0.9 }, { ...L(19, -13, 2.2, 0.7, 1, 'planks'), y: 0.9 }, C(14.2, -20.6, 1.3), C(31.6, -8.6, 1.3), { ...C(31.6, -8.6, 1.1), y: 1.3 }, C(30.3, -8.4, 1.1), L(16, -7.2, 0.8, 2.6, 1.1, 'planks'),
    // Room over the passage into the court
    { x: 7.5, z: -13.25, w: 9, d: 3.5, h: 2.6, y: 3, tex: 'plaster', kind: 'wall', surface: 'stone' },
    // Streets
    C(-26.2, 14.6, 1.2), C(-29.9, 3, 1.2), C(-11.2, 15.4, 1.1), L(1.4, 14.8, 2.8, 0.7, 1.1, 'sandstone'), C(12, 14.6, 1.2), C(26.2, 9, 1.2), C(29.8, 1.4, 1.1), C(2, -12.6, 1.2), C(-2.2, -6.2, 1.1), L(-7.6, -5.2, 2.4, 0.7, 1.1, 'sandstone'), C(-16.8, -27.2, 1.2), C(15.6, -27.4, 1.2),
  ],
  stairs: [
    [-13.6, 8.6, '-z', 1.7, 5.4, 0, 2.8, 'sandstone', 'stone', true], [-30, -12, '-z', 3, 3, 0, 1.2, 'planks', 'wood', true], [-23.5, -20, '-x', 3, 3, 0, 1.2, 'planks', 'wood', true],
    [23.6, -9.6, '-z', 3.4, 2.4, 0, 0.9, 'sandstone', 'stone', true], [14.6, -16.4, '+x', 3.4, 2.4, 0, 0.9, 'sandstone', 'stone', true], [30.4, -15.6, '-x', 3.4, 2.4, 0, 0.9, 'sandstone', 'stone', true], [21, -22.4, '+z', 3.2, 2.4, 0, 0.9, 'sandstone', 'stone', true],
  ],
  sites: [{ id: 'A', x: -20, z: -14.6 }, { id: 'B', x: 22.6, z: -16, y: 0.9 }],
  navPaths: [
    [[-12, 11], [-13.6, 9.6], [-13.6, 8.2], [-13.6, 6], [-13.6, 3.6], [-13.6, 2.2], [-16, 1.6], [-20, 0.4]],
    [[-30, -10.6], [-30, -12.4], [-30, -14.6], [-30, -17]], [[-22, -20], [-24, -20], [-26, -20], [-29, -19]],
    [[23.6, -8.4], [23.6, -10], [23.6, -11.6], [23.2, -14.4]], [[13.6, -16.4], [15, -16.4], [16.6, -16.4], [20, -16.2]], [[31.6, -15.6], [30, -15.6], [28.4, -15.6], [25, -15.8]], [[21, -23.4], [21, -22], [21, -20.6], [21.6, -18]],
  ],
  ct: [sp(-6, -33, 'ct'), sp(-3, -33, 'ct'), sp(0, -33.4, 'ct'), sp(3, -33, 'ct'), sp(6, -33, 'ct')],
  t: [sp(-6, 33, 't'), sp(-3, 33, 't'), sp(0, 33.4, 't'), sp(3, 33, 't'), sp(6, 33, 't')],
  extraDm: [sp(-28, 10, 't'), sp(28, 12, 't'), sp(-28, -27, 'ct'), sp(28, -28, 'ct')],
  zones: [
    { name: 'A SALT YARD', minX: -34, maxX: -12, minZ: -23, maxZ: -7 }, { name: 'B TRADERS\' COURT', minX: 12, maxX: 34, minZ: -24, maxZ: -4 }, { name: 'DYE WORKS', minX: -10, maxX: 6, minZ: -3, maxZ: 11 },
    { name: 'TERRACE', minX: -25, maxX: -12.7, minZ: -2, maxZ: 4 }, { name: 'SALT ROAD', minX: -34, maxX: -25, minZ: -7, maxZ: 26 }, { name: 'EAST ROAD', minX: 25, maxX: 34, minZ: -4, maxZ: 26 },
    { name: 'CT CAMP', minX: -34, maxX: 34, minZ: -36, maxZ: -22 }, { name: 'T CARAVAN', minX: -34, maxX: 34, minZ: 26, maxZ: 36 }, { name: 'MID', minX: -14.5, maxX: 14, minZ: -22, maxZ: 26 },
  ],
  routes: [
    route('t', 0, [[-6, 31], [-28, 29], [-28.4, 15], [-28, 4], [-28, -5], [-28, -9], [-21, -13]]),
    route('t', 1, [[-3, 31], [-10.8, 28.6], [-10.8, 17], [-11.4, 11], [-11.4, 0], [-11.4, -4.6], [-17.2, -5], [-17.2, -9], [-19, -13]]),
    route('t', 2, [[0, 31], [0, 17.5], [-2.5, 13], [-2.5, 9.4], [1.5, 0], [1.5, -4.6], [0, -10], [0, -13.2], [4, -13.2], [13.4, -13.2], [14, -16.4], [19.6, -16.4]]),
    route('t', 3, [[3, 31], [13.2, 28.6], [13.2, 17], [8.4, 14.6], [8.4, 0], [9, -1.6], [18.6, -1.6], [18.6, -6], [23.6, -8.4], [23.6, -13]]),
    route('t', 4, [[6, 31], [28, 29], [28, 12], [28, -1], [28, -7], [31.4, -13], [31.4, -15.6], [26, -15.6]]),
    route('ct', 0, [[-6, -31], [-22, -26], [-22, -20], [-20, -16]]),
    route('ct', 1, [[6, -31], [21, -27], [21, -23], [21.4, -17]]),
    route('ct', 2, [[0, -31], [0, -21], [0, -8], [1.5, -4.4], [0.6, 0]]),
    route('ct', 3, [[3, -31], [0, -22], [0, -13.2], [6, -13.2], [13.6, -13.2], [13.4, -9.4], [18.6, -8.4]]),
  ],
  orbit: { r: 50, h: 32 },
  extras: b => {
    SALT_H.forEach(h => facade(b, h, SALT_ST, SALT.solids));
    facade(b, [-19.75, 1, 10.5, 6, 2.8, CLAY[0]], { ...SALT_ST, roof: 'tile', tile: -1 }, SALT.solids, { faces: '-z' });
    backdrop(b, 34, 36, SALT_ST, CLAY, 77, 'nsew');
    const white = mat(0xf6f8fa, { roughness: 0.75 }), wood = mat(0x6a4a30, { roughness: 0.95 }), clay = tinted('plaster', CLAY[1]);
    // Trodden lanes and stone thresholds
    for (const [x, z, w, d] of [[-10.6, -4.8, 62, 4], [0, 15.4, 56, 4], [0, 28.8, 60, 5], [0, -28, 60, 6], [0, -13, 5.6, 18]]) paving(b, x, z, w, d, 'sandstone', 0xf0e4d0);
    paving(b, -2, 4, 15.5, 13.5, 'tiles', 0xd8c8b0, 0.03);
    // Wall caps, and timber beams in the hall
    for (const s of SALT.solids) if (s.tex === 'plaster' && (s.h === 3.4 || s.h === 3.6)) cube(b, s.w + 0.16, 0.14, s.d + 0.16, mat(0xd9c19a, { roughness: 0.9 }), s.x, s.h + 0.07, s.z);
    beams(b, -10, -5, -3, 11, 4.2); beams(b, 1, 6, -3, 11, 4.2); for (const z of [1, 7]) cube(b, 16, 0.3, 0.26, wood, -2, 4.05, z);
    // Dye vats, drying cloth under the skylight
    const vat = (x: number, z: number, r: number, c: number) => {
      const o = add(b, new THREE.CylinderGeometry(r, r * 0.92, 1.05, 24), clay, x, 0.525, z); o.receiveShadow = true; add(b, new THREE.TorusGeometry(r - 0.04, 0.09, 8, 28), mat(0xd9c19a), x, 1.06, z).rotation.x = Math.PI / 2;
      const w = add(b, new THREE.CircleGeometry(r - 0.1, 24), mat(c, { roughness: 0.4, metalness: 0 }), x, 0.98 + 0.02, z, false); w.rotation.x = -Math.PI / 2; const f = add(b, new THREE.CircleGeometry(r - 0.1, 24), mat(c, { roughness: 0.4, metalness: 0 }), x, 1.07, z, false); f.rotation.x = -Math.PI / 2;
      solid(b, x, 0.55, z, r * 1.8, 1.1, r * 1.8);
    };
    vat(-7, 8.4, 1.1, 0x1f3f9a); vat(-7.2, -0.6, 1, 0xb03a2e); vat(3.6, 3, 1.1, 0xe0a52a); vat(-2, 4, 1.25, 0x1f3f9a); vat(3.4, 9.2, 0.9, 0x2f8f86);
    rope(b, [-5, 3.9, 2.4], [1, 3.9, 2.4], [0x1f3f9a, 0xe0a52a, 0xb03a2e, 0x2f8f86, 0x1f3f9a]); rope(b, [-5, 3.9, 5.8], [1, 3.9, 5.8], [0xe0a52a, 0x1f3f9a, 0xf0e6d2, 0xb03a2e]);
    // Salt heaps and sacks
    const heap = (x: number, z: number, r: number, h: number) => { const g = new THREE.SphereGeometry(r, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = 1 + 0.07 * Math.sin(p.getX(i) * 4 + z) * Math.cos(p.getZ(i) * 3.6 + x), t = p.getY(i) / r; p.setXYZ(i, p.getX(i) * n, h * (t * t * 0.45 + t * 0.55), p.getZ(i) * n); } g.computeVertexNormals(); add(b, g, white, x, 0, z); solid(b, x, h * 0.36, z, r * 1.35, h * 0.72, r * 1.35); };
    heap(-15.2, -20, 1.9, 2); heap(-24.4, -11.4, 1.6, 1.7); heap(-32.4, -10.4, 1.5, 1.5);
    const sack = (x: number, z: number, y: number, ry = 0) => { const s = add(b, new THREE.SphereGeometry(0.36, 12, 8), mat(0xcdb98f, { roughness: 1 }), x, y + 0.2, z); s.scale.set(1.15, 0.58, 0.8); s.rotation.y = ry; };
    for (const [x, z, y] of [[-27.4, -16, 1.2], [-31.6, -21.8, 1.2], [-13.2, -10, 0], [15.2, -10.4, 0]]) { sack(x, z, y); sack(x + 0.7, z + 0.1, y, 0.4); sack(x + 0.35, z + 0.05, y + 0.36, 0.2); }
    // Arches over the lanes
    arch(b, -28, -7, 'x', 5, 0.8, 1.9, 4.6, clay, 0xd9c19a); arch(b, 28, -4, 'x', 5, 0.8, 1.9, 4.6, clay, 0xd9c19a); arch(b, 0, 24.5, 'x', 4, 1.2, 2.2, 4.9, clay, 0xd9c19a); arch(b, 0, -20.4, 'x', 5, 1, 2, 5, clay, 0xd9c19a);
    arch(b, -12, -10.2, 'z', 2.6, 0.6, 1.9, 3.9, clay, 0xd9c19a);
    beams(b, 3, 12, -15, -11.5, 3);
    // Shades, stalls and cloth between the houses
    awning(b, 22.5, -16, 10.6, 7.6, 4.1, [0x2f5f8a, 0xf0e6d2]); awning(b, 13.2, 21, 4.4, 5, 4.3, [0xb5533a, 0xf0e6d2], 'z'); awning(b, -10.8, 21.6, 4.4, 5, 4.4, [0x2f8f86, 0xf0e6d2], 'z'); awning(b, 8.2, 6, 4.2, 5, 4.4, [0xe0a52a, 0xf0e6d2], 'z');
    rope(b, [-25, 5, 10], [-31, 5, 10], [0xf0e6d2, 0x2f5f8a, 0xf0e6d2]); rope(b, [25, 4.9, 6], [31, 4.9, 6], [0xb5533a, 0xf0e6d2, 0x2f8f86, 0xf0e6d2]); rope(b, [-3, 5, -15], [3, 5, -15], [0x2f5f8a, 0xf0e6d2, 0xe0a52a]);
    // Wind towers: slatted chimneys that catch the breeze
    for (const [x, z, y] of [[-19, 22, 5.8], [20, 21, 6.4], [-7.5, -17, 6.4], [17, 6, 5.8], [46, -20, 0], [-46, 4, 0]]) { const base = y || 9; if (!y) cube(b, 7, 9, 7, clay, x, 4.5, z); cube(b, 2.2, 3.4, 2.2, clay, x, base + 1.7, z); for (let i = 0; i < 4; i++) for (const q of [-1, 1]) { cube(b, 0.16, 2, 0.08, wood, x - 0.75 + i * 0.5, base + 2.1, z + q * 1.12); cube(b, 0.08, 2, 0.16, wood, x + q * 1.12, base + 2.1, z - 0.75 + i * 0.5); } cube(b, 2.6, 0.2, 2.6, mat(0xd9c19a), x, base + 3.5, z); }
    // Barrels, pots, palms, handcart
    for (const [x, z, y] of [[-9.2, -5.4, 0], [14.4, -5, 0], [24.4, -4.9, 0], [-14, 15.8, 0], [18, -19, 0.9]]) barrel(b, x, z, y); for (const [x, z, s] of [[-24.4, 16.8, 1], [24.4, 16.8, 1.1], [11.4, 0.4, 0.9], [-3.6, -8.8, 0.9], [-26, -24, 1.1], [27, -25, 1]]) pot(b, x, z, s, 0xb5683f, 0x5f7a3a);
    palm(b, -31, 30, 7); palm(b, 31.5, 28.6, 7.6); palm(b, -31.4, -28, 7.2); palm(b, 31.4, -29, 6.8); palm(b, 32, -21.6, 6.4); for (const [x, z] of [[-50, 30], [48, 14], [-48, -26], [30, -52], [-14, 52]]) palm(b, x, z, 9 + (x & 3), false);
    sign(b, 'A  SALT YARD', -22.5, 2.7, 13.14, 2.4, 0.4, 0, '#2f5f8a'); sign(b, 'B  COURT', 20.6, 2.7, 13.14, 1.9, 0.4, 0, '#b5533a'); sign(b, 'DYE WORKS', -2.5, 3.45, 11.3, 3.4, 0.66, 0, '#3d2a1a', '#f0dca8');
    for (const [x, z] of [[-12.6, 27.4], [13.6, 27.4], [-3.4, -23.4], [31, -22.6]]) lamp(b, x, z, 4.2, 0xffd090);
    // Dunes on the horizon
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; peak(b, Math.cos(a) * (120 + i % 3 * 22), Math.sin(a) * (120 + i % 4 * 16), 46, 14 + i % 5 * 5, i % 2 ? 0xd8b27c : 0xcfa56e, i); }
    const sand = add(b, new THREE.RingGeometry(20, 220, 48), mat(0xd6b480, { roughness: 1 }), 0, -0.08, 0, false); sand.rotation.x = -Math.PI / 2;
  },
};

// ---------------- LEMON COAST ----------------
const WASH = [0xfbe3b8, 0xf9d8c4, 0xfff6de, 0xf8efe4, 0xf6cbb8];
const COAST_ST: TownStyle = { wall: 'plaster', frame: 0x3a4a40, shutter: [0x3f6f57, 0x4f7f8f, 0x7a4a34], plinth: 0x8f8678, trim: 0xe9dfcb, door: [0x3f6f57, 0x7a4a34, 0x2f5a78], roof: 'tile' };
const COAST_H: House[] = [
  [-23, 17.5, 8, 15, 6.6, WASH[0]], [-9.25, 18.5, 10.5, 13, 7.4, WASH[1]], [6, 18.5, 10, 13, 6.4, WASH[2]], [20.25, 16.5, 10.5, 17, 7, WASH[4]],
  [-19.5, 0.75, 15, 11.5, 6.4, WASH[2]], [-1.5, -17, 9, 14, 7.2, WASH[0]], [11.25, -20.1, 8.5, 11.8, 6.4, WASH[1]], [27.5, -20, 13, 12, 7, WASH[3]], [-33, 8, 2, 34, 5.8, WASH[3]],
];
const COAST: MapSpec = {
  meta: {
    id: 'coast', name: 'LEMON COAST', subtitle: 'Olive Press · Sea Terrace · Old Harbour', theme: 'SEASIDE DEFUSAL',
    bounds: { minX: -34, maxX: 34, minZ: -34, maxZ: 34 }, radarScale: 1.45, shadowHalfW: 42, shadowHalfH: 42,
    fogColor: 0xd9e8f2, fogDensity: 0.0038, accent: '#e8b530',
    atmo: { sun: { color: 0xffe9c4, intensity: 3, pos: [32, 36, 20] }, hemi: { sky: 0xcfe4fb, ground: 0xb8a488, intensity: 0.95 } },
  },
  floor: { tex: 'concrete', tile: 3 }, perimeterTex: 'sandstone', perimeterH: 1.15, barrierH: 9,
  solids: [
    ...COAST_H.map(h => houseSolid(h, 'plaster')),
    // Olive press hall (site A)
    W(-33.2, -17.5, 1.6, 17, 5.4, 'sandstone'),
    ...wallRun('x', -32.4, -10, -9, 5.4, 'sandstone', [[-30.6, -28.2], [-17.2, -13.8]], 3), ...wallRun('x', -32.4, -10, -26, 5.4, 'sandstone', [[-24, -21]], 2.6), ...wallRun('z', -26.2, -8.8, -10, 5.4, 'sandstone', [[-20, -16.6]], 3),
    lid(-32.4, -9.8, -26.2, -20, 5.4, 'planks'), lid(-32.4, -9.8, -15, -8.8, 5.4, 'planks'), lid(-32.4, -24, -20, -15, 5.4, 'planks'), lid(-14, -9.8, -20, -15, 5.4, 'planks'),
    { x: -29, z: -21.4, w: 6, d: 8.8, h: 0.3, y: 2.4, tex: 'planks', kind: 'elevated', surface: 'wood' }, { ...L(-26.1, -21.8, 0.16, 7.8, 0.95, 'planks'), y: 2.7 }, { ...L(-30.1, -17.1, 3.6, 0.16, 0.95, 'planks'), y: 2.7 }, { ...C(-31.2, -24.8, 1.1), y: 2.7 },
    ...[[-24, -20], [-14, -20], [-24, -15], [-14, -15]].map(([x, z]) => L(x, z, 0.5, 0.5, 5.4, 'sandstone')),
    C(-11.4, -24.6, 1.3), C(-12.7, -24.8, 1.1), { ...C(-11.5, -24.6, 1), y: 1.3 }, C(-20.4, -10.4, 1.2), L(-15.6, -12.4, 0.8, 1.6, 1.1, 'planks'),
    // Sea terrace (site B)
    { x: 22.7, z: -5, w: 21.4, d: 18, h: 1.2, tex: 'sandstone', kind: 'elevated', surface: 'stone' },
    { ...L(33.2, -5, 0.35, 18, 1, 'sandstone'), y: 1.2 }, { ...L(12.2, -10.6, 0.35, 6.8, 0.95, 'sandstone'), y: 1.2 }, { ...L(12.2, 0.6, 0.35, 6.8, 0.95, 'sandstone'), y: 1.2 }, { ...L(19.2, 3.8, 14, 0.35, 0.95, 'sandstone'), y: 1.2 },
    { ...L(16.6, -1.2, 1.7, 1.7, 0.8, 'sandstone'), y: 1.2 }, { ...L(28.8, -10.4, 1.7, 1.7, 0.8, 'sandstone'), y: 1.2 }, { ...L(29.4, 0.2, 1.7, 1.7, 0.8, 'sandstone'), y: 1.2 }, { ...C(24.6, -12.6, 1.25), y: 1.2 }, { ...C(25.9, -12.8, 1.1), y: 1.2 }, { ...L(20.4, 0.8, 2.6, 0.7, 1, 'planks'), y: 1.2 },
    // Cheek walls beside the terrace steps
    ...[-3.1, -6.9].map(z => L(10.1, z, 3.8, 0.35, 1.85, 'sandstone')), ...[16, 20.4].map(x => L(x, -15.9, 0.35, 3.6, 1.85, 'sandstone')), L(27, 5.8, 0.35, 3.8, 1.85, 'sandstone'), L(31.85, 5.8, 0.35, 3.8, 1.85, 'sandstone'),
    // Little square with the old olive tree
    L(1.2, -1, 3.2, 3.2, 0.85, 'sandstone'),
    // Rooms bridging the streets
    { x: -16.75, z: 19, w: 4.5, d: 4.4, h: 2.8, y: 3.4, tex: 'plaster', kind: 'wall', surface: 'stone' }, { x: 5, z: -15.6, w: 4, d: 4.2, h: 2.8, y: 3.2, tex: 'plaster', kind: 'wall', surface: 'stone' },
    // Streets
    C(-29.6, 13, 1.2), C(-17.6, 9.2, 1.2), C(-1.4, 20.6, 1.1), L(12, 9.6, 0.8, 2.4, 1.1, 'sandstone'), C(26.8, 15, 1.3), { ...C(26.8, 15, 1.1), y: 1.3 }, C(28.1, 15.3, 1.1), C(-10.8, 2.6, 1.2), C(-7.4, -12.4, 1.1), C(9.4, -11, 1.2), C(-16, -29.6, 1.2), C(17.6, -28.6, 1.2), C(3.8, 9, 1.1),
  ],
  stairs: [
    [-27.2, -12, '-z', 1.7, 5, 0, 2.7, 'planks', 'wood', true], [8.4, -5, '+x', 4, 3.6, 0, 1.2, 'sandstone', 'stone', true], [18.2, -17.6, '+z', 4, 3.6, 0, 1.2, 'sandstone', 'stone', true], [29.4, 7.6, '-z', 5, 3.6, 0, 1.2, 'sandstone', 'stone', true],
  ],
  sites: [{ id: 'A', x: -19, z: -17.4 }, { id: 'B', x: 22.4, z: -5.4, y: 1.2 }],
  navPaths: [
    [[-27.2, -10.6], [-27.2, -12.4], [-27.2, -14.6], [-27.2, -16.6], [-27.2, -18.4], [-29, -21]],
    [[7.4, -5], [8.8, -5], [10.4, -5], [12.6, -5], [18, -5.2]], [[18.2, -18.8], [18.2, -17], [18.2, -15.4], [18.2, -13], [20, -8]], [[29.4, 8.8], [29.4, 7], [29.4, 5.4], [28.6, 3], [25.6, -2]],
  ],
  ct: [sp(-6, -31, 'ct'), sp(-3, -31, 'ct'), sp(0, -31.4, 'ct'), sp(3, -31, 'ct'), sp(6, -31, 'ct')],
  t: [sp(-9, 30.6, 't'), sp(-6, 30.6, 't'), sp(-3, 31, 't'), sp(0, 30.6, 't'), sp(3, 30.6, 't')],
  extraDm: [sp(-29.6, 8, 't'), sp(29, 22, 't'), sp(-29, -30, 'ct'), sp(28, -30, 'ct')],
  zones: [
    { name: 'A OLIVE PRESS', minX: -32.4, maxX: -10, minZ: -26, maxZ: -9 }, { name: 'B SEA TERRACE', minX: 12, maxX: 34, minZ: -14, maxZ: 4 }, { name: 'PROMENADE', minX: 25.5, maxX: 34, minZ: 4, maxZ: 26 },
    { name: 'STEP STREET', minX: -34, maxX: -27, minZ: -9, maxZ: 26 }, { name: 'T HARBOUR', minX: -34, maxX: 34, minZ: 25, maxZ: 34 }, { name: 'CT PIAZZA', minX: -34, maxX: 34, minZ: -34, maxZ: -24 }, { name: 'OLIVE SQUARE', minX: -12, maxX: 12, minZ: -10, maxZ: 7 }, { name: 'OLD TOWN', minX: -27, maxX: 25.5, minZ: -24, maxZ: 25 },
  ],
  routes: [
    route('t', 0, [[-9, 28.6], [-29.4, 28.4], [-29.4, 16], [-29.4, 0], [-29.4, -7], [-29.4, -10.6], [-24.4, -12.6], [-20.6, -16]]),
    route('t', 1, [[-6, 28.6], [-16.8, 27.4], [-16.8, 11], [-14, 9.4], [-10, 9], [-9.6, 0], [-9.8, -7], [-15.6, -7], [-15.6, -10.2], [-18, -13.4], [-18.6, -16]]),
    route('t', 2, [[-3, 28.6], [-1.6, 23], [-1.6, 9.6], [-3, 3], [-3, -4], [1, -5], [7, -5], [13.6, -5], [20, -5.4]]),
    route('t', 3, [[0, 28.6], [13, 27.4], [13, 12.6], [13, 6], [9.6, 5], [7, -1], [7, -5], [13.6, -5], [20, -6]]),
    route('t', 4, [[3, 28.6], [30, 28.6], [30, 18], [29.4, 9], [29.4, 3], [26, -2], [23, -5]]),
    route('ct', 0, [[-6, -29], [-22.4, -29], [-22.4, -24], [-20.6, -18]]),
    route('ct', 1, [[6, -29], [18.2, -29], [18.2, -19], [18.2, -12.6], [21, -7]]),
    route('ct', 2, [[0, -29], [5, -26], [5, -12], [5.4, -6], [-2.4, -5]]),
    route('ct', 3, [[-3, -29], [-8, -26], [-8, -18.4], [-11.6, -18.2], [-16.6, -18.2]]),
  ],
  orbit: { r: 50, h: 32 },
  extras: b => {
    COAST_H.forEach(h => facade(b, h, COAST_ST, COAST.solids));
    backdrop(b, 34, 34, COAST_ST, WASH, 31, 'nsw');
    const stone = tinted('sandstone', 0xe6d8bd), wood = mat(0x5a4028, { roughness: 0.95 }), iron = mat(0x25282b, { metalness: 0.7, roughness: 0.5 }), leaf = 0x4f7a35;
    // Paved streets: a brick runner between stone edges
    for (const [x, z, w, d] of [[-29.6, 8, 4.6, 34], [-16.75, 19, 2.6, 15], [-1.5, 19, 2.8, 15], [13, 17, 2.4, 18], [0, 29, 62, 3], [0, -29.4, 62, 3], [-8, -17, 2.2, 15], [5, -17, 2.4, 15], [-2, 9.4, 50, 2.6], [-20, -7, 22, 2.4]]) paving(b, x, z, w, d, 'sandstone', 0xcbb49a);
    for (const [x, z, w, d] of [[1, -1.6, 13.6, 16]]) paving(b, x, z, w, d, 'tiles', 0xe8dcc6, 0.025); paving(b, 29.6, 17, 7.6, 18, 'tiles', 0xe8dcc6, 0.025);
    // Press hall: beams, millstones on a bed, screw press, oil jars, roof over the outer rim
    beams(b, -32, -10, -26, -20, 5.4); beams(b, -32, -10, -15, -9, 5.4); for (const z of [-20, -15]) cube(b, 22, 0.32, 0.3, wood, -21, 5.2, z); for (const x of [-24, -14]) cube(b, 0.3, 0.32, 5, wood, x, 5.2, -17.5);
    const mill = add(b, new THREE.CylinderGeometry(1.5, 1.6, 0.8, 26), stone, -16.6, 0.4, -22.4); mill.receiveShadow = true; for (const q of [-1, 1]) { const w = add(b, new THREE.CylinderGeometry(0.72, 0.72, 0.34, 26), mat(0x9a938a, { roughness: 1 }), -16.6 + q * 0.7, 1.5, -22.4); w.rotation.z = Math.PI / 2; } bar(b, [-18.4, 1.5, -22.4], [-14.8, 1.5, -22.4], 0.07, wood); bar(b, [-16.6, 0.8, -22.4], [-16.6, 2.5, -22.4], 0.11, wood); solid(b, -16.6, 0.9, -22.4, 2.7, 1.8, 2.7);
    for (const q of [-0.8, 0.8]) cube(b, 0.26, 2.6, 0.26, wood, -12 + q, 1.3, -11.2); cube(b, 2.1, 0.32, 0.36, wood, -12, 2.5, -11.2); cube(b, 1.6, 0.6, 1.2, stone, -12, 0.3, -11.2); add(b, new THREE.CylinderGeometry(0.5, 0.5, 0.7, 18), mat(0x8a7a50, { roughness: 1 }), -12, 0.95, -11.2); bar(b, [-12, 1.3, -11.2], [-12, 2.5, -11.2], 0.09, iron); solid(b, -12, 1.3, -11.2, 1.9, 2.6, 1.2);
    for (const [x, z] of [[-31.4, -12.2], [-31.4, -13.2], [-11, -21.4], [-19.8, -25.2], [-29.4, -15.4]]) barrel(b, x, z); pot(b, -25.2, -10.2, 1.5, 0xc07a4e); pot(b, -24, -10, 1.2, 0xb5683f);
    const warm = mat(0xffd08a, { emissive: 0xffb050, emissiveIntensity: 2 }); for (const [x, z] of [[-28.6, -11.6], [-12.4, -17.5]]) { cube(b, 0.22, 0.3, 0.22, warm, x, 3.9, z, false); bar(b, [x, 4.05, z], [x, 5.3, z], 0.015, iron); const l = new THREE.PointLight(0xffb566, 12, 11, 1.7); l.position.set(x, 3.6, z); b.group.add(l); }
    tileRoof(b, -21.2, -23.1, 22.8, 6.2, 5.65, 0xa5523a); tileRoof(b, -21.2, -11.9, 22.8, 6.2, 5.65, 0xa5523a);
    // Lemon trees: in the terrace beds, along the promenade
    const lemon = (x: number, z: number, y: number, s = 1) => { bar(b, [x, y, z], [x + 0.08, y + 1.3 * s, z], 0.08, wood); const r = dice(Math.round(Math.abs(x * 91 + z * 57)) + 3); for (const [dx, dy, dz, q] of [[0, 1.95, 0, 0.72], [0.45, 1.65, 0.2, 0.5], [-0.42, 1.7, -0.22, 0.52], [0.05, 1.6, 0.48, 0.45], [0, 2.4, -0.1, 0.45]]) add(b, new THREE.IcosahedronGeometry(q * s, 2), mat(leaf, { roughness: 1, flatShading: true }), x + dx * s, y + dy * s, z + dz * s); for (let i = 0; i < 12; i++) { const a = r() * 6.28, h = 1.35 + r() * 1.1; add(b, new THREE.SphereGeometry(0.075 * s, 8, 6), mat(0xf7cf2e, { roughness: 0.5 }), x + Math.cos(a) * 0.74 * s, y + h * s, z + Math.sin(a) * 0.74 * s, false); } };
    for (const [x, z] of [[16.6, -1.2], [28.8, -10.4], [29.4, 0.2]]) { cube(b, 1.4, 0.06, 1.4, mat(0x4a3a28, { roughness: 1 }), x, 2.02, z, false); lemon(x, z, 2); } for (const z of [12, 19, 25]) { pot(b, 32.4, z, 1.5, 0xc07a4e); lemon(32.4, z, 0.9, 0.8); solid(b, 32.4, 0.6, z, 0.9, 1.2, 0.9); }
    tree(b, 1.2, -1, 6.4); cube(b, 2.7, 0.06, 2.7, mat(0x5a4a34, { roughness: 1 }), 1.2, 0.87, -1, false); solid(b, 1.2, 2, -1, 0.5, 2.4, 0.5);
    // Terrace balustrade facing the sea, striped shades, cafe tables
    for (let z = -13.6; z < 4; z += 0.42) add(b, new THREE.CylinderGeometry(0.07, 0.11, 0.8, 8), mat(0xe9dfcb, { roughness: 0.9 }), 32.95, 1.62, z, false); cube(b, 0.6, 0.12, 18, mat(0xe9dfcb, { roughness: 0.9 }), 33.1, 2.24, -5);
    const poles = (x: number, z: number, w: number, d: number, y0: number, y: number) => { for (const a of [-1, 1]) for (const c of [-1, 1]) { bar(b, [x + a * w / 2, y0, z + c * d / 2], [x + a * w / 2, y + 0.05, z + c * d / 2], 0.05, iron); solid(b, x + a * w / 2, y0 + 1.2, z + c * d / 2, 0.14, 2.4, 0.14); } };
    awning(b, 20.4, 1, 6, 4, 4.1, [0xf2c42e, 0xfaf4e4], 'x', 0.25); poles(20.4, 1, 6, 4, 1.2, 4.1); awning(b, 5.4, 4.8, 4, 3, 3, [0x3f6f57, 0xfaf4e4], 'x', 0.2); poles(5.4, 4.8, 4, 3, 0, 3);
    const table = (x: number, z: number, y = 0) => { add(b, new THREE.CylinderGeometry(0.48, 0.48, 0.05, 20), mat(0xf2ede0), x, y + 0.76, z); bar(b, [x, y, z], [x, y + 0.75, z], 0.04, iron); for (const q of [-0.8, 0.8]) { cube(b, 0.42, 0.05, 0.42, wood, x + q, y + 0.46, z); cube(b, 0.05, 0.5, 0.42, wood, x + q * 1.24, y + 0.72, z); for (const e of [-0.16, 0.16]) for (const f of [-0.16, 0.16]) bar(b, [x + q + e, y, z + f], [x + q + e, y + 0.45, z + f], 0.016, iron); } solid(b, x, y + 0.4, z, 0.8, 0.8, 0.8); };
    table(5.4, 4.8); table(22.6, 2, 1.2); table(30.6, 21);
    // Arches, washing lines, festoon lights over the square
    const ochre = tinted('plaster', WASH[3]); arch(b, -29.5, -6.6, 'x', 4, 0.9, 2.1, 4.9, ochre, 0xe9dfcb); arch(b, -1.5, 13.6, 'x', 3.8, 1, 2.2, 4.8, ochre, 0xe9dfcb); arch(b, 13, 22, 'x', 3, 1, 2.2, 4.6, ochre, 0xe9dfcb, 0.5); arch(b, -8, -22, 'x', 3, 1, 2.1, 4.6, ochre, 0xe9dfcb);
    rope(b, [-27, 5.2, 21], [-32, 5.2, 21], [0xfaf4e4, 0xd8604a, 0xfaf4e4]); rope(b, [-14.5, 5.6, 14.4], [-19, 5.6, 14.4], [0x6fa3c0, 0xfaf4e4]); rope(b, [11, 5.4, 16], [15, 5.4, 16], [0xfaf4e4, 0xf2c42e, 0xfaf4e4]);
    rope(b, [-6, 4.6, -10], [1.2, 5, -1], [0xffd68a, 0xffd68a, 0xffd68a, 0xffd68a], true); rope(b, [-12, 4.6, 5], [1.2, 5, -1], [0xffd68a, 0xffd68a, 0xffd68a, 0xffd68a, 0xffd68a], true); rope(b, [11, 4.8, 12], [1.2, 5, -1], [0xffd68a, 0xffd68a, 0xffd68a, 0xffd68a], true);
    beams(b, -19, -14.5, 16.8, 21.2, 3.4); beams(b, 3, 7, -17.7, -13.5, 3.2);
    for (const [x, z, s] of [[-26.4, 9.4, 1], [-18.4, 26, 1.1], [-4.6, 26, 1], [11.6, 26, 1], [-11.4, -5.6, 1], [7.6, -9.2, 1], [-5.4, -24.8, 1], [15.2, -26.8, 1.1], [14.4, -12.8, 0]]) if (s) pot(b, x, z, s, 0xc07a4e, z % 2 ? 0x5f8a3c : 0xc7527a);
    for (const [x, z] of [[-31.4, 6], [24.4, 26.4], [-10.8, -27.4], [9.6, 7.2]]) lamp(b, x, z, 4, 0xffcf8a);
    sign(b, 'A  OLIVE PRESS', -21, 4.4, -8.68, 4, 0.8, 0, '#3f6f57'); sign(b, 'B  TERRACE', 13, 4.1, 21.44, 2.4, 0.5, 0, '#b0502e'); sign(b, 'CAFFE LIMONE', 6, 3.3, 11.9, 3.6, 0.6, Math.PI, '#3f6f57', '#f7e9b0');
    // The sea, fishing boats, headlands
    const sea = water(b, 134, 0, 200, 300); sea.color.set(0x1f6f92); const boats: THREE.Group[] = [];
    for (const [x, z, c] of [[45, 18, 0x2f6f9a], [52, -4, 0xd8604a], [43, -22, 0xf2c42e], [70, 30, 0xfaf4e4]]) { const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(-2.4, 0); s.quadraticCurveTo(0, -0.2, 2.6, 0.3); s.lineTo(2.9, 1.1); s.quadraticCurveTo(0, 0.7, -2.6, 0.9); s.closePath(); const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.35, bevelSegments: 2 }), mat(c, { roughness: 0.6 })); hull.position.z = -0.6; const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.4, 8), wood); mast.position.y = 2.6; const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1), mat(0xfaf4e4)); cab.position.set(-1.1, 1.4, 0); g.add(hull, mast, cab); g.position.set(x, -0.6, z); g.rotation.y = z * 0.1; b.group.add(g); boats.push(g); }
    for (const [x, z, r, h, k] of [[150, -120, 60, 44, 1], [175, -70, 50, 30, 2], [150, 125, 58, 38, 3], [190, 90, 46, 24, 4], [-110, -80, 60, 46, 5], [-130, 10, 66, 52, 6], [-105, 90, 60, 44, 7], [10, -130, 64, 48, 8], [-40, 130, 60, 40, 9]]) peak(b, x, z, r, h, k < 5 ? 0x7f9a86 : 0x6f8a58, k);
    const land = add(b, new THREE.PlaneGeometry(218, 300), mat(0x8f9a62, { roughness: 1 }), -75.5, -0.1, 0, false); land.rotation.x = -Math.PI / 2;
    return (_dt, time) => { boats.forEach((g, i) => { g.position.y = -0.6 + Math.sin(time * 0.9 + i * 2) * 0.12; g.rotation.z = Math.sin(time * 0.7 + i) * 0.04; }); };
  },
};

export const SALT_META = metaFor(SALT);
export const COAST_META = metaFor(COAST);
export const buildSalt = (p: PhysicsWorld) => build(SALT, p);
export const buildCoast = (p: PhysicsWorld) => build(COAST, p);
