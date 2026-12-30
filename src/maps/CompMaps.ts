import * as THREE from 'three';
import { texturedMaterial } from '../textures/ProceduralTextures';
import type { PhysicsWorld } from '../engine/Physics';
import type { MapBuilder } from './MapBuilder';
import { build, C, car, L, lamp, mat, metaFor, pine, route, snowfall, sp, tree, W, water, windows, type MapSpec, type Solid } from './NewMaps';

/** Our own five-a-side bomb maps: three lanes, a contested middle and two sites, each with a place and layout of its own. */

const box = (x: number, z: number, w: number, d: number, h: number, y: number, tex: Solid['tex'], surface: Solid['surface'] = 'wood'): Solid => ({ x, z, w, d, h, y, tex, kind: 'wall', surface });
/** Round solid (vat, turbine, boulder): seen as a cylinder, collides as a box. */
function drum(b: MapBuilder, x: number, z: number, r: number, h: number, m: THREE.Material, y = 0) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), m);
  c.position.set(x, y + h / 2, z); c.castShadow = c.receiveShadow = true; b.group.add(c);
  b.physics.addBox(new THREE.Vector3(x, y + h / 2, z), new THREE.Vector3(r * 1.75, h, r * 1.75), 'metal', 'cover');
}
function disc(b: MapBuilder, x: number, y: number, z: number, r: number, m: THREE.Material) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 24), m); c.position.set(x, y, z); b.group.add(c);
}

// ---------------- SILK FACTORY ----------------
const SILK: MapSpec = {
  meta: {
    id: 'silk', name: 'SILK FACTORY', subtitle: 'Weaving Hall · Dye Yard · Loading Dock', theme: 'FACTORY DEFUSAL',
    bounds: { minX: -32, maxX: 32, minZ: -32, maxZ: 32 }, radarScale: 1.5, shadowHalfW: 40, shadowHalfH: 40,
    fogColor: 0xe6d8c4, fogDensity: 0.007, accent: '#e8567c',
    atmo: { sun: { color: 0xffe2b8, intensity: 2.8, pos: [30, 38, 20] }, hemi: { sky: 0xd2e2fa, ground: 0x94805f, intensity: 0.85 } },
  },
  floor: { tex: 'concrete', tile: 4 }, perimeterTex: 'brick', perimeterH: 5.5,
  solids: [
    // Weaving hall across the middle, a doorway on every side
    W(-5.5, -10, 7.6, 0.6, 5, 'brick'), W(5.5, -10, 7.6, 0.6, 5, 'brick'),
    W(-5.5, 10, 7.6, 0.6, 5, 'brick'), W(5.5, 10, 7.6, 0.6, 5, 'brick'),
    W(-9, -6.2, 0.6, 7.6, 5, 'brick'), W(-9, 6.2, 0.6, 7.6, 5, 'brick'),
    W(9, -6.2, 0.6, 7.6, 5, 'brick'), W(9, 6.2, 0.6, 7.6, 5, 'brick'),
    ...[-8, -4, 0, 4, 8].map(z => box(0, z, 18.6, 1.5, 0.3, 5, 'metal', 'metal')),
    L(-4.6, -4.5, 1.4, 4, 1.3, 'metal'), L(4.6, -4.5, 1.4, 4, 1.3, 'metal'),
    L(-4.6, 4.5, 1.4, 4, 1.3, 'metal'), L(4.6, 4.5, 1.4, 4, 1.3, 'metal'),
    // West: cocoon store and boiler house around the dye yard
    W(-20, 8, 10, 8, 6, 'plaster'), W(-19, -22, 10, 5, 5.5, 'plaster'),
    C(-14, -14), C(-28.5, -16, 1.2), C(-29, 2), C(-27.8, 3.2, 1.0),
    // East: raised loading dock (site B), spinning mill south of it
    { x: 23, z: -6, w: 12, d: 10, h: 1.2, tex: 'concrete', kind: 'elevated' },
    W(21, 13, 10, 9, 6, 'brick'), W(15, -23, 9, 5, 5.5, 'brick'),
    { ...C(26.5, -8.6, 1.3), y: 1.2 }, { ...C(19, -3, 1.1), y: 1.2 },
    { x: 28.6, z: 3.5, w: 2.6, d: 5.5, h: 2.6, tex: 'containerRed', kind: 'container', surface: 'metal' },
    // Lane cover near both ends
    L(-6, 17, 4, 0.7, 1.1, 'concrete'), L(6, -16, 4, 0.7, 1.1, 'concrete'), C(9, 20, 1.2), C(-9, -18, 1.2), C(13, 3, 1.1),
  ],
  stairs: [
    [22, 2.4, '-z', 3.4, 3.4, 0, 1.2, 'concrete', 'concrete', true],
    [24, -14.4, '+z', 3.4, 3.4, 0, 1.2, 'concrete', 'concrete', true],
    [13.6, -6, '+x', 3.2, 3.4, 0, 1.2, 'concrete', 'concrete', true],
  ],
  decals: [
    { text: 'A ←', x: -5.5, y: 2.6, z: 10.33, rot: 0, color: '#f59e0b' },
    { text: 'B →', x: 5.5, y: 2.6, z: 10.33, rot: 0, color: '#38bdf8' },
  ],
  sites: [{ id: 'A', x: -21, z: -9 }, { id: 'B', x: 23, z: -6, y: 1.2 }],
  navPaths: [
    [[22, 4.4], [22, 2], [22, 0.6], [22, -1.6], [23, -6]],
    [[24, -16.4], [24, -14], [24, -12.6], [24, -10.4], [23, -6]],
    [[11.8, -6], [14, -6], [15.4, -6], [17.6, -6], [23, -6]],
  ],
  ct: [sp(-3, -29, 'ct'), sp(3, -29, 'ct'), sp(0, -29.5, 'ct'), sp(-6.5, -29, 'ct'), sp(6.5, -29, 'ct')],
  t: [sp(0, 29, 't'), sp(-4, 29, 't'), sp(4, 29, 't'), sp(-8, 29, 't'), sp(8, 29, 't')],
  extraDm: [sp(0, 0, 'ct'), sp(-29, -8, 't'), sp(29, -14, 't')],
  zones: [
    { name: 'WEAVING HALL', minX: -9, maxX: 9, minZ: -10, maxZ: 10 },
    { name: 'A DYE YARD', minX: -32, maxX: -9, minZ: -19, maxZ: 4 },
    { name: 'B DOCK', minX: 9, maxX: 32, minZ: -20, maxZ: 6 },
    { name: 'CT GATE', minX: -32, maxX: 32, minZ: -32, maxZ: -19 },
    { name: 'T GATE', minX: -32, maxX: 32, minZ: 10, maxZ: 32 },
    { name: 'WEST LANE', minX: -32, maxX: -9, minZ: 4, maxZ: 10 },
  ],
  routes: [
    route('t', 0, [[-12, 27], [-12, 8], [-13, -4], [-20, -8]]),
    route('t', 1, [[0, 27], [0, 12], [0, 0], [0, -8]]),
    route('t', 2, [[13, 27], [13, 10], [13, 0]]),
    route('t', 3, [[-29, 27], [-28.5, 8], [-26, -2]]),
    route('ct', 0, [[-10, -27], [-11, -15], [-18, -8]]),
    route('ct', 1, [[8, -27], [10, -13], [12, -9]]),
    route('ct', 2, [[0, -27], [0, -12], [0, 0]]),
  ],
  orbit: { r: 46, h: 30 },
  extras: b => {
    // Dye vats with coloured liquor, silk hung to dry over the yard
    const steel = mat(0x8a9096, { metalness: 0.7, roughness: 0.4 });
    ([[-26, -7, 0x9c1f3f], [-26, -11.5, 0x1f4f9c], [-16.5, -5, 0xc78a1a]] as const).forEach(([x, z, c]) => { drum(b, x, z, 1.15, 1.2, steel); disc(b, x, 1.18, z, 1.02, mat(c, { roughness: 0.12 })); });
    const silk: THREE.Mesh[] = [];
    [0xb8274c, 0x2c5fb0, 0xd9a02c, 0x2f8a5b, 0x8a3fa0].forEach((c, i) => {
      const g = new THREE.PlaneGeometry(1.5, 2.6, 6, 8); g.translate(0, -1.3, 0);
      const s = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.45 }));
      s.position.set(-27 + i * 3, 5.2, -14.5); s.castShadow = true; s.userData.s2SkipMerge = true; b.group.add(s); silk.push(s);
    });
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 18, 5), mat(0x2a2a2a)); line.rotation.z = Math.PI / 2; line.position.set(-21, 5.2, -14.5); b.group.add(line);
    for (const x of [-30, -12]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 5.3, 8), steel); p.position.set(x, 2.65, -14.5); b.group.add(p); }
    // Chimneys and trees beyond the wall
    for (const [x, z] of [[-38, -10], [39, 14]]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.6, 20, 16), mat(0x8a4a38, { roughness: 0.95 })); ch.position.set(x, 10, z); b.group.add(ch); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.2; tree(b, Math.cos(a) * 42, Math.sin(a) * 42, 9 + i % 3); }
    windows(b, -20, 12.02, 10, 6, '+z'); windows(b, 21, 17.52, 10, 6, '+z'); windows(b, -19, -19.48, 10, 5.5, '+z');
    car(b, -14, 22, 'x', 0x6f7c86);
    for (const [x, z] of [[-11, 14], [11.5, -15], [-13, -18], [12, 18]]) lamp(b, x, z, 5);
    return (_dt, time) => silk.forEach((s, i) => { s.rotation.x = Math.sin(time * 1.1 + i) * 0.09; });
  },
};

// ---------------- CHARVAK DAM ----------------
const DAM: MapSpec = {
  meta: {
    id: 'dam', name: 'CHARVAK DAM', subtitle: 'Spillway Crossings · Turbines · Control Deck', theme: 'DAM DEFUSAL',
    bounds: { minX: -34, maxX: 34, minZ: -28, maxZ: 28 }, radarScale: 1.45, shadowHalfW: 42, shadowHalfH: 36,
    fogColor: 0xcfdce6, fogDensity: 0.006, accent: '#35b6d6',
    atmo: { sun: { color: 0xfff2dc, intensity: 2.7, pos: [-26, 42, 24] }, hemi: { sky: 0xd4e8fb, ground: 0x7c8285, intensity: 0.9 } },
  },
  floor: { tex: 'concrete', tile: 5 }, perimeterTex: 'concrete', perimeterH: 4.5,
  solids: [
    // Spillway wall splits the map; three crossings of different widths
    W(-31.2, 0, 5.6, 2.4, 4, 'concrete'), W(-12.8, 0, 20.4, 2.4, 4, 'concrete'),
    W(11, 1.5, 17, 2.4, 4, 'concrete'), W(31.5, 1.5, 5, 2.4, 4, 'concrete'),
    // Control building between the sites, pump house and stores on the T side
    W(1, -13, 7, 7, 5.5, 'plaster'),
    W(-15, 13, 9, 7, 5, 'plaster'), W(13, 14.5, 11, 6, 5, 'brick'),
    // Control deck (site B)
    { x: 21, z: -14, w: 11, d: 9, h: 1.2, tex: 'metal', kind: 'elevated', surface: 'metal' },
    { ...C(25, -16.8, 1.3), y: 1.2 }, { ...L(18, -11, 2.4, 0.8, 1.1, 'metal'), y: 1.2 },
    // Cover
    L(-27, -8, 0.7, 4, 1.1, 'concrete'), L(-8, -5.5, 4, 0.7, 1.1, 'concrete'), C(-10.5, -17, 1.2), C(-29, -19, 1.3),
    L(0, 7.5, 4, 0.7, 1.1, 'concrete'), C(-25.5, 8, 1.2), C(27, 9, 1.2), C(30, -5, 1.2), C(-4, 19, 1.2), C(9.5, -5, 1.1),
    { x: 28.5, z: 18, w: 2.6, d: 6, h: 2.6, tex: 'containerBlue', kind: 'container', surface: 'metal' },
  ],
  stairs: [
    [20, -6.1, '-z', 3.4, 3.4, 0, 1.2, 'metal', 'metal', true],
    [12.1, -15, '+x', 3.2, 3.4, 0, 1.2, 'metal', 'metal', true],
    [29.9, -14, '-x', 3.2, 3.4, 0, 1.2, 'metal', 'metal', true],
  ],
  decals: [
    { text: 'A ←', x: -7, y: 2.4, z: 1.24, rot: 0, color: '#f59e0b' },
    { text: 'B →', x: 7, y: 2.4, z: 2.74, rot: 0, color: '#38bdf8' },
  ],
  sites: [{ id: 'A', x: -18, z: -12 }, { id: 'B', x: 21, z: -14, y: 1.2 }],
  navPaths: [
    [[20, -4.2], [20, -6.6], [20, -8], [20, -10.4], [21, -14]],
    [[10.4, -15], [12.6, -15], [14, -15], [16.2, -15], [21, -14]],
    [[31.6, -14], [29.4, -14], [28, -14], [25.6, -14], [21, -14]],
  ],
  ct: [sp(-3, -25, 'ct'), sp(3, -25, 'ct'), sp(0, -25.5, 'ct'), sp(-7, -25, 'ct'), sp(7, -25, 'ct')],
  t: [sp(0, 25, 't'), sp(-4, 25, 't'), sp(4, 25, 't'), sp(-8, 25, 't'), sp(8, 25, 't')],
  extraDm: [sp(-31, -12, 'ct'), sp(31, 4.5, 't'), sp(-31, 14, 't')],
  zones: [
    { name: 'A TURBINES', minX: -34, maxX: -3, minZ: -20, maxZ: -1 },
    { name: 'B CONTROL DECK', minX: 5, maxX: 34, minZ: -20, maxZ: 0 },
    { name: 'CT ROAD', minX: -34, maxX: 34, minZ: -28, maxZ: -20 },
    { name: 'SPILLWAY', minX: -34, maxX: 34, minZ: -1, maxZ: 9 },
    { name: 'T ROAD', minX: -34, maxX: 34, minZ: 9, maxZ: 28 },
  ],
  routes: [
    route('t', 0, [[-23, 24], [-25, 5], [-26, -4], [-20, -9]]),
    route('t', 1, [[2, 24], [2, 10], [0, 0], [-3, -7]]),
    route('t', 2, [[22, 24], [23, 6], [24, -3]]),
    route('ct', 0, [[-12, -24], [-14, -19], [-14, -9]]),
    route('ct', 1, [[10, -24], [9, -18], [9, -8]]),
    route('ct', 2, [[-5, -24], [-6, -14], [0, -6], [0, 3]]),
  ],
  orbit: { r: 46, h: 28 },
  extras: b => {
    const casing = mat(0x2f6f86, { metalness: 0.5, roughness: 0.35 }), steel = mat(0x9aa2a8, { metalness: 0.8, roughness: 0.3 }), yellow = mat(0xd9a51c, { roughness: 0.6 });
    const rotors: THREE.Mesh[] = [];
    for (const [x, z] of [[-22.5, -14.5], [-14, -8]]) {
      drum(b, x, z, 1.8, 1.4, casing);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 0.5, 20), steel); cap.position.set(x, 1.65, z); b.group.add(cap);
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.16), yellow); rotor.position.set(x, 1.95, z); rotor.userData.s2SkipMerge = true; b.group.add(rotor); rotors.push(rotor);
    }
    // Penstock pipes along the spillway, railings on top
    for (const [x, z, len] of [[-12.8, 0, 20.4], [11, 1.5, 17]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, len, 20), casing); p.rotation.z = Math.PI / 2; p.position.set(x, 4.5, z); p.castShadow = true; b.group.add(p);
      for (let i = -1; i <= 1; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.08, 8, 20), steel); r.rotation.y = Math.PI / 2; r.position.set(x + i * len * 0.35, 4.5, z); b.group.add(r); }
    }
    // The dam itself towers behind the CT road, the reservoir lies beyond the T road
    const face = new THREE.Mesh(new THREE.BoxGeometry(110, 24, 6), texturedMaterial('concrete', 110, 24)); face.position.set(0, 11, -36); b.group.add(face);
    for (let i = -4; i <= 4; i++) { const rib = new THREE.Mesh(new THREE.BoxGeometry(2.4, 24, 5), texturedMaterial('concrete', 5, 24)); rib.position.set(i * 12, 9, -32.4); rib.rotation.x = -0.12; b.group.add(rib); }
    water(b, 0, 62, 140, 60);
    for (let i = 0; i < 8; i++) { tree(b, -42 - (i % 2) * 5, -20 + i * 6, 8 + i % 3); tree(b, 42 + (i % 2) * 5, -20 + i * 6, 8 + i % 3); }
    windows(b, 1, -9.48, 7, 5.5, '+z'); windows(b, -15, 16.52, 9, 5, '+z'); windows(b, 13, 17.52, 11, 5, '+z');
    for (const [x, z] of [[-6, -20], [9, -20], [-22, 17], [22, 21]]) lamp(b, x, z, 5.5);
    return dt => rotors.forEach((r, i) => { r.rotation.y += dt * (5 + i); });
  },
};

// ---------------- CHIMGAN LODGE ----------------
const LODGE: MapSpec = {
  meta: {
    id: 'lodge', name: 'CHIMGAN LODGE', subtitle: 'Ski Lodge · Lift Station · Snowy Cabins', theme: 'MOUNTAIN DEFUSAL',
    bounds: { minX: -30, maxX: 30, minZ: -32, maxZ: 32 }, radarScale: 1.5, shadowHalfW: 38, shadowHalfH: 40,
    fogColor: 0xdce6f0, fogDensity: 0.009, accent: '#9fd4ff',
    atmo: { sun: { color: 0xfff0dc, intensity: 2.3, pos: [28, 34, 22] }, hemi: { sky: 0xdcebff, ground: 0xb4c0cc, intensity: 0.95 } },
  },
  floor: { tex: 'snow', tile: 4 }, perimeterTex: 'planks', perimeterH: 3.2,
  solids: [
    // Lodge (site A inside): great room with three doors and a stone fireplace
    W(-19.5, -15, 6, 0.5, 4.6, 'planks', 'wood'), W(-10.3, -15, 6.4, 0.5, 4.6, 'planks', 'wood'),
    W(-22.5, -7, 0.5, 16.4, 4.6, 'planks', 'wood'),
    W(-7, -12.2, 0.5, 6, 4.6, 'planks', 'wood'), W(-7, -1.6, 0.5, 5.6, 4.6, 'planks', 'wood'),
    W(-19.8, 1, 5.4, 0.5, 4.6, 'planks', 'wood'), W(-10.5, 1, 7, 0.5, 4.6, 'planks', 'wood'),
    ...[-13, -8, -3].map(z => box(-14.75, z, 16, 0.5, 0.4, 4.6, 'planks')),
    W(-21.4, -7, 1.7, 3.4, 4.6, 'sandstone'), L(-15.6, -10.6, 3.2, 1.1, 1.0, 'planks'), C(-9, -2, 1.1), C(-9.2, -13, 1.2),
    // Rock spine through the middle with a gap
    W(1.5, -9, 3, 8, 3.6, 'sandstone'), W(3, 5.5, 3.4, 8, 3.6, 'sandstone'),
    // Lift station (site B)
    W(24, -18, 7, 5, 4.6, 'concrete'), L(12.5, -8, 0.8, 4, 1.1, 'planks'), C(22, -8.5, 1.2), C(14, -15.5, 1.3),
    // Rental cabins
    W(-15, 15, 9, 7, 4.2, 'planks', 'wood'), W(17, 11, 8, 8, 4.2, 'planks', 'wood'),
    L(-3, 16, 4, 0.8, 1.1, 'planks'), L(8, -21, 4, 0.8, 1.1, 'planks'), C(7, 21, 1.2), C(-26, 6, 1.2), C(26.5, 2, 1.2), C(-6, -21, 1.2),
  ],
  decals: [
    { text: 'A ←', x: -10.5, y: 2.5, z: 1.28, rot: 0, color: '#f59e0b' },
    { text: 'B →', x: 3, y: 2.3, z: 9.53, rot: 0, color: '#38bdf8' },
  ],
  sites: [{ id: 'A', x: -14, z: -6 }, { id: 'B', x: 18, z: -11 }],
  ct: [sp(-3, -29, 'ct'), sp(3, -29, 'ct'), sp(0, -29.5, 'ct'), sp(-8, -29, 'ct'), sp(8, -29, 'ct')],
  t: [sp(0, 29, 't'), sp(-4, 29, 't'), sp(4, 29, 't'), sp(-8, 29, 't'), sp(8, 29, 't')],
  extraDm: [sp(-14, -5, 'ct'), sp(26, -6, 'ct'), sp(-26, 14, 't')],
  zones: [
    { name: 'A LODGE', minX: -23, maxX: -7, minZ: -15, maxZ: 1 },
    { name: 'B LIFT STATION', minX: 6, maxX: 30, minZ: -21, maxZ: -3 },
    { name: 'ROCK PASS', minX: -7, maxX: 6, minZ: -15, maxZ: 11 },
    { name: 'CT PARKING', minX: -30, maxX: 30, minZ: -32, maxZ: -15 },
    { name: 'CABINS', minX: -30, maxX: 30, minZ: 1, maxZ: 32 },
  ],
  routes: [
    route('t', 0, [[-8, 27], [-8, 8], [-15.5, 4], [-15.5, -4]]),
    route('t', 1, [[1, 27], [-2, 12], [-3, 0], [3, -2]]),
    route('t', 2, [[11, 27], [10.5, 10], [12, -1], [17, -8]]),
    route('t', 3, [[-24, 27], [-26, 10], [-26, -10]]),
    route('ct', 0, [[-14, -27], [-15, -17], [-15, -12.5]]),
    route('ct', 1, [[12, -27], [16, -19], [18, -13]]),
    route('ct', 2, [[-2, -27], [-3, -16], [-3.5, -5], [-2, 4]]),
  ],
  orbit: { r: 44, h: 28 },
  extras: b => {
    const snow = snowfall(b);
    const steel = mat(0x5a656f, { metalness: 0.6, roughness: 0.45 }), white = mat(0xf2f6fa, { roughness: 0.95 });
    // Snow lying on roofs and rocks
    for (const [x, z, w, d, y] of [[24, -18, 7.3, 5.3, 4.6], [-15, 15, 9.4, 7.4, 4.2], [17, 11, 8.4, 8.4, 4.2], [1.5, -9, 3.1, 8.1, 3.6], [3, 5.5, 3.5, 8.1, 3.6]]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), white); s.position.set(x, y + 0.14, z); s.receiveShadow = true; b.group.add(s);
    }
    // Chair lift climbing out over the wall
    const chairs: THREE.Group[] = [];
    for (const [x, z, h] of [[24, -12.4, 7], [44, -4, 13], [64, 4, 20]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, h, 10), steel); p.position.set(x, h / 2, z); b.group.add(p); const bar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 3), steel); bar.position.set(x, h, z); b.group.add(bar); }
    b.physics.addBox(new THREE.Vector3(24, 2, -12.4), new THREE.Vector3(0.6, 4, 0.6), 'metal', 'cover');
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group(), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 5), steel); rod.position.y = -0.8;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 1.3), mat(0xb3342c)), back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 1.3), mat(0xb3342c)); seat.position.y = -1.6; back.position.set(0.25, -1.35, 0);
      g.add(rod, seat, back); b.group.add(g); chairs.push(g);
    }
    for (const side of [-1.3, 1.3]) { const a = new THREE.Vector3(24, 7, -12.4 + side), e = new THREE.Vector3(64, 20, 4 + side); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, a.distanceTo(e), 5), steel); c.position.copy(a).lerp(e, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.sub(a).normalize()); b.group.add(c); }
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; pine(b, Math.cos(a) * (37 + i % 3 * 3), Math.sin(a) * (39 + i % 2 * 4), 8 + i % 4 * 1.5); }
    pine(b, -25, -22, 7, true); pine(b, 26, 20, 7.5, true); pine(b, -26, 22, 6.5, true); pine(b, 9, 2, 6, true);
    car(b, -14, -23.5, 'x', 0x2c5a8c); car(b, 24, -26, 'x', 0xc8ccd0);
    windows(b, -15, 18.52, 9, 4.2, '+z', 0.5); windows(b, 17, 15.02, 8, 4.2, '+z', 0.5); windows(b, -15, 11.48, 9, 4.2, '-z', 0.5);
    for (const [x, z] of [[-6, 8], [9, -17], [-5, -17], [12, 18]]) lamp(b, x, z, 4.6);
    return (dt, time, cam) => { snow(dt, time, cam); chairs.forEach((c, i) => { const t = (time * 0.02 + i / 5) % 1; c.position.set(24 + 40 * t, 7 + 13 * t, -11.1 + 16.4 * t); }); };
  },
};

export const SILK_META = metaFor(SILK), DAM_META = metaFor(DAM), LODGE_META = metaFor(LODGE);
export const buildSilk = (p: PhysicsWorld) => build(SILK, p);
export const buildDam = (p: PhysicsWorld) => build(DAM, p);
export const buildLodge = (p: PhysicsWorld) => build(LODGE, p);
