import * as THREE from 'three';
import { texturedMaterial, type TextureKind } from '../textures/ProceduralTextures';
import type { PhysicsWorld } from '../engine/Physics';
import type { BotRoute, MapBuilder, SpawnPoint } from './MapBuilder';
import { build, C, car, L, lamp, mat, metaFor, sp, tree, W, water, type MapSpec, type Solid } from './NewMaps';
import { PORT_ROUTES, TERMINAL_ROUTES } from './BigRoutes';

/** Two big 8v8 maps of invented places: a cargo port with a ship you can fight inside, and an abandoned airport. */

const at = (s: Solid, y: number): Solid => ({ ...s, y });
const slab = (x: number, z: number, w: number, d: number, top: number, tex: TextureKind, surface: Solid['surface'] = 'concrete'): Solid => ({ x, z, w, d, h: 0.3, y: top - 0.3, tex, kind: 'elevated', surface });
/** Wall along x (or z) from a to b. */
const wx = (a: number, b: number, z: number, h: number, tex: TextureKind, y = 0, t = 0.6): Solid => ({ x: (a + b) / 2, z, w: b - a, d: t, h, y, tex, kind: 'wall', surface: tex === 'metal' ? 'metal' : 'concrete' });
const wz = (a: number, b: number, x: number, h: number, tex: TextureKind, y = 0, t = 0.6): Solid => ({ x, z: (a + b) / 2, w: t, d: b - a, h, y, tex, kind: 'wall', surface: tex === 'metal' ? 'metal' : 'concrete' });
const BOX_TEX: TextureKind[] = ['containerRed', 'containerBlue', 'containerGreen'];
/** Shipping container(s): 12.2 m or 6.1 m long, stacked. */
const cont = (x: number, z: number, along: 'x' | 'z', color: number, levels = 1, len = 12.2): Solid[] =>
  Array.from({ length: levels }, (_, i) => ({ x, z, w: along === 'x' ? len : 2.5, d: along === 'x' ? 2.5 : len, h: 2.6, y: i * 2.6, tex: BOX_TEX[(color + i) % 3], kind: 'container' as const, surface: 'metal' as const }));
const row = (team: 'ct' | 't', z: number, xs: number[]): SpawnPoint[] => xs.map(x => sp(x, z, team));
/** There-and-back patrol, so every leg is a walked one. */
const patrol = (team: 'ct' | 't', variant: number, pts: number[][]): BotRoute => ({
  team, variant,
  waypoints: [...pts, ...pts.slice(1, -1).reverse()].map(([x, z], i) => ({ x, z, speed: 3.4, pause: i && i % 4 === 0 ? 1 : i === pts.length - 1 ? 2.2 : 0.12 })),
});
const add = (b: MapBuilder, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; b.group.add(o); return o;
};
const cube = (b: MapBuilder, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, shadow = true) => add(b, new THREE.BoxGeometry(w, h, d), m, x, y, z, shadow);
const solid = (b: MapBuilder, x: number, y: number, z: number, w: number, h: number, d: number) => b.physics.addBox(new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d), 'metal', 'cover');
/** Straight bar between two points (cables, braces). */
const bar = (b: MapBuilder, a: [number, number, number], e: [number, number, number], r: number, m: THREE.Material) => {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...e), o = add(b, new THREE.CylinderGeometry(r, r, p.distanceTo(q), 6), m, 0, 0, 0);
  o.position.copy(p).lerp(q, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
};
/** Painted stripe on the ground. */
const paint = (b: MapBuilder, x: number, z: number, w: number, d: number, color: number, y = 0.02) => { const p = add(b, new THREE.PlaneGeometry(w, d), mat(color, { roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }), x, y, z, false); p.rotation.x = -Math.PI / 2; };
/** Strip light under a roof (glow only, no light source, so it stays cheap). */
const strip = (b: MapBuilder, x: number, y: number, z: number, w: number, d: number) => cube(b, w, 0.08, d, mat(0xf4f8ff, { emissive: 0xe6f0ff, emissiveIntensity: 2.2 }), x, y, z, false);
/** Sign with our own lettering. */
function sign(b: MapBuilder, text: string, x: number, y: number, z: number, w: number, h: number, rotY: number, bg = '#14304a', fg = '#f4f7fa') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const g = c.getContext('2d')!; g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  let s = c.height * 0.66; g.font = `800 ${s}px Arial, sans-serif`; s *= Math.min(1, 940 / g.measureText(text).width);
  g.font = `800 ${s}px Arial, sans-serif`; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, c.height * 0.53);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const p = add(b, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), x, y, z, false); p.rotation.y = rotY;
}

/** Gives already built boxes that pass the test a cleaner material (their colliders stay). */
const repaint = (b: MapBuilder, m: THREE.Material, test: (o: THREE.Mesh) => boolean) => { for (const o of b.group.children) if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry instanceof THREE.BoxGeometry && test(o as THREE.Mesh)) (o as THREE.Mesh).material = m; };
const isTex = (o: THREE.Mesh, kind: TextureKind) => { const n = (o.material as THREE.MeshStandardMaterial).normalMap; return !!n && n.source === texturedMaterial(kind, 4, 4).normalMap?.source; };

// ---------------- IRON PORT ----------------
const HULL = 3.7, DECK = 2.6;
const PORT: MapSpec = {
  meta: {
    id: 'port', name: 'IRON PORT', subtitle: 'Cargo Ship · Container Maze · Great Warehouse', theme: 'BIG MAP · 8v8', teamSize: 8,
    bounds: { minX: -58, maxX: 58, minZ: -58, maxZ: 58 }, radarScale: 1.15, shadowHalfW: 70, shadowHalfH: 70,
    fogColor: 0xd9b99a, fogDensity: 0.0042, accent: '#ff8a3c',
    atmo: { sun: { color: 0xffd2a0, intensity: 2.7, pos: [-34, 40, 26] }, hemi: { sky: 0xc9d6ea, ground: 0x7d736a, intensity: 1.0 } },
  },
  floor: { tex: 'concrete', tile: 5 }, perimeterTex: 'concrete', perimeterH: 1.3, barrierH: 16,
  solids: [
    // Great warehouse (site A): five doorways, a gallery along the west wall
    wx(-52, -37, -30, 8, 'metal'), wx(-31, -26, -30, 8, 'metal'), wx(-52, -45, 2, 8, 'metal'), wx(-39, -26, 2, 8, 'metal'),
    wz(-30, 2, -52, 8, 'metal'), wz(-30, -26, -26, 8, 'metal'), wz(-21, -9, -26, 8, 'metal'), wz(-4, 2, -26, 8, 'metal'),
    slab(-49, -17, 5.4, 22, 2.9, 'metal', 'metal'), at(L(-46.4, -14.8, 0.12, 17.4, 0.95, 'metal'), 2.9),
    W(-32, -15.5, 1.5, 8, 3, 'crate', 'wood'), W(-36.5, -25, 6, 1.4, 3, 'crate', 'wood'), L(-35.5, -6.5, 4.6, 1.2, 1.2, 'crate'),
    C(-43, -9.5, 1.3), C(-34.8, -19.6, 1.2), C(-43.2, -20.5, 1.2), at(C(-49.5, -14, 1.1), 2.9),
    // The ship lies along the whole quay: hull with three openings, foredeck, cargo hold (site B) and bridge
    ...([[-58, -48], [-44.5, -28], [-24, 6], [10, 58]] as const).map(([a, e]) => wz(a, e, 37, HULL, 'metal')),
    { x: 47.4, z: -47, w: 20.2, d: 22, h: DECK, tex: 'planks', kind: 'elevated', surface: 'wood' },
    { x: 47.4, z: 45, w: 20.2, d: 26, h: 12, tex: 'plaster', kind: 'wall', surface: 'metal' },
    slab(55.2, -2, 4.6, 68, DECK, 'metal', 'metal'), at(L(53, -21, 0.12, 16, 0.95, 'metal'), DECK), at(L(53, 6, 0.12, 20, 0.95, 'metal'), DECK),
    at(L(43, -40.5, 4, 1.4, 1.2, 'crate'), DECK), at(C(52, -45, 1.3), DECK), at(C(46.5, -51, 1.2), DECK),
    ...cont(42.5, 17, 'x', 0, 1, 6.1), ...cont(49, 22.5, 'z', 1, 1, 6.1), ...cont(41.2, -19, 'z', 2, 1, 6.1), ...cont(50.4, -18, 'z', 0, 1, 6.1),
    L(47, 2.5, 4, 1.2, 1.2, 'crate'), C(40.5, -3.5, 1.2), C(50.6, -5, 1.3), C(40.8, 25, 1.2),
    // Container maze
    ...cont(-14, -27, 'z', 0, 2), ...cont(-14, -7, 'z', 1, 2), ...cont(-14, 13, 'z', 2, 1),
    ...cont(-4, -18, 'z', 2, 2), ...cont(-4, 23, 'z', 0, 2), ...cont(-4.2, 3, 'x', 1, 1, 6.1),
    ...cont(6, -29, 'z', 1, 1), ...cont(6, -8, 'z', 0, 2), ...cont(6, 13, 'z', 1, 2),
    ...cont(16, -18, 'z', 1, 2), ...cont(16, 3, 'z', 2, 1), ...cont(16, 24, 'z', 0, 2),
    ...cont(25.5, -30, 'z', 2, 2), ...cont(25.5, -5, 'z', 1, 2), ...cont(25.5, 17, 'z', 2, 1),
    ...cont(-17, 36, 'x', 1, 2), ...cont(6, 38, 'x', 2, 2), ...cont(27, 35.5, 'x', 0, 1),
    C(1, -27, 1.2), C(11, 2.5, 1.2), C(-9, 2, 1.2), C(20.8, 11.5, 1.2), C(-9.2, 28, 1.3), C(31, 6, 1.2), C(21, -23, 1.2),
    // Offices, customs house and the tank yard
    W(-8, -45, 16, 6, 6.5, 'brick'), W(-46, -42, 11, 8, 5.5, 'plaster'), W(-38, 20, 15, 12, 6, 'brick'), W(-49, 47, 9, 7, 4, 'plaster'),
    ...cont(15, -44, 'x', 0, 2), ...cont(-27, -40, 'z', 2, 1), ...cont(-24, 47, 'z', 0, 1), W(25, 47, 7, 5, 3.6, 'plaster'),
    L(-20, -2, 0.8, 4, 1.1, 'concrete'), L(-22, 12, 4, 0.8, 1.1, 'concrete'), L(31, -34, 0.8, 4, 1.1, 'concrete'), L(-36, 36, 4, 0.8, 1.1, 'concrete'),
  ],
  stairs: [
    [-49.6, -0.3, '-z', 2.4, 5.8, 0, 2.9, 'metal', 'metal', true], [-40.6, -26.6, '-x', 2.4, 5.8, 0, 2.9, 'metal', 'metal', true],
    [31.4, -46.2, '+x', 3.2, 5.7, 0, DECK, 'metal', 'metal', true], [47, -30.6, '-z', 3, 5.5, 0, DECK, 'metal', 'metal', true], [47.5, 29.6, '+x', 2.4, 5.5, 0, DECK, 'metal', 'metal', true],
  ],
  decals: [{ text: '← A', x: -25.66, y: 5.2, z: -15, rot: Math.PI / 2, color: '#f59e0b' }, { text: 'B →', x: 36.66, y: 2.6, z: -14, rot: -Math.PI / 2, color: '#38bdf8' }],
  sites: [{ id: 'A', x: -39.5, z: -15 }, { id: 'B', x: 45.6, z: -9.5 }],
  navPaths: [
    [[-49.6, 0.8], [-49.6, -1], [-49.6, -3], [-49.6, -5], [-49.6, -7], [-49, -11]], [[-39.4, -26.6], [-41.5, -26.6], [-43.5, -26.6], [-45.5, -26.6], [-47.5, -26.6], [-49, -20]],
    [[29.8, -46.2], [32, -46.2], [34, -46.2], [36, -46.2], [38.5, -46.2], [42, -46.2]], [[47, -29], [47, -31.4], [47, -33.4], [47, -35.4], [47, -37.6], [47, -42]],
    [[45.8, 29.6], [48.2, 29.6], [50.2, 29.6], [52.2, 29.6], [54.5, 29.6], [55.4, 20], [55.4, 0], [55.4, -20], [55.4, -34], [55.4, -38], [50, -38]],
  ],
  ct: row('ct', -54, [0, 4, -4, 8, -8, 12, -12, 16]), t: row('t', 54, [0, -4, 4, -8, 8, -12, 12, -16]),
  extraDm: [sp(-49, 32, 't'), sp(31, 26, 't'), sp(-20, -20, 'ct'), sp(45, 10, 't'), sp(-49, -35, 'ct')],
  zones: [
    { name: 'A WAREHOUSE', minX: -52, maxX: -26, minZ: -30, maxZ: 2 }, { name: 'B CARGO HOLD', minX: 37, maxX: 58, minZ: -36, maxZ: 32 },
    { name: 'FOREDECK', minX: 37, maxX: 58, minZ: -58, maxZ: -36 }, { name: 'QUAY', minX: 27, maxX: 37, minZ: -58, maxZ: 58 },
    { name: 'CT PORT OFFICE', minX: -58, maxX: 27, minZ: -58, maxZ: -36 }, { name: 'CONTAINER MAZE', minX: -26, maxX: 27, minZ: -36, maxZ: 32 },
    { name: 'CUSTOMS', minX: -58, maxX: -26, minZ: 2, maxZ: 40 }, { name: 'T TRUCK GATE', minX: -58, maxX: 37, minZ: 32, maxZ: 58 },
  ],
  routes: PORT_ROUTES.map(([t, v, p]) => patrol(t, v, p)),
  orbit: { r: 76, h: 44 },
  extras: b => {
    const steel = mat(0x59636c, { metalness: 0.6, roughness: 0.5 }), yellow = mat(0xd79a1e, { roughness: 0.55, metalness: 0.25 }), red = mat(0x9c2f22, { roughness: 0.55, metalness: 0.3 }), dark = mat(0x23282d, { roughness: 0.6, metalness: 0.4 }), white = mat(0xe9ecec, { roughness: 0.6 }), glass = mat(0x16242e, { roughness: 0.1, metalness: 0.85 });
    // Warehouse: lintels over the doorways, roof with lit bays, trusses
    for (const [x, z, w, d] of [[-34, -30, 6, 0.6], [-42, 2, 6, 0.6], [-26, -23.5, 0.6, 5], [-26, -6.5, 0.6, 5]]) b.block(x, 6, z, w, 4, d, 'metal', 'metal', 'ignore');
    for (const z of [-25.5, -14, -2.5]) b.roof(-39, 8, z, 27, 9.4, 0.3, 'metal');
    const sky = new THREE.MeshStandardMaterial({ color: 0xcfe6f2, transparent: true, opacity: 0.35, roughness: 0.2 });
    for (const z of [-19.75, -8.25]) add(b, new THREE.BoxGeometry(27, 0.08, 2.3), sky, -39, 8.15, z, false);
    b.physics.addBox(new THREE.Vector3(-39, 8.15, -14), new THREE.Vector3(27, 0.3, 33), 'metal', 'ignore');
    for (let z = -28; z <= 0; z += 5.6) { cube(b, 26, 0.24, 0.2, steel, -39, 7.8, z); cube(b, 26, 0.14, 0.14, steel, -39, 6.9, z); for (let x = -50; x < -27; x += 3) bar(b, [x, 6.9, z], [x + 1.5, 7.75, z], 0.05, steel); }
    for (const z of [-24, -14, -4]) for (const x of [-46, -36, -30]) strip(b, x, 6.75, z, 2.2, 0.3);
    sign(b, 'WAREHOUSE 1', -39, 6.9, 2.34, 11, 1.5, 0, '#8d2f1d');
    paint(b, -39.5, -15, 9, 0.16, 0xe0b030); for (const x of [-44, -35]) paint(b, x, -15, 0.16, 11, 0xe0b030);
    // Ship: painted hull outside, waterline stripe, bow and stern beyond the yard, bridge and funnel
    for (const [z0, z1] of [[-58, -48], [-44.5, -28], [-24, 6], [10, 58]]) { cube(b, 0.05, 2.5, z1 - z0, red, 36.67, 1.25, (z0 + z1) / 2, false); cube(b, 0.06, 0.28, z1 - z0, white, 36.66, 2.62, (z0 + z1) / 2, false); }
    cube(b, 0.8, HULL + 2, 134, red, 58.6, HULL / 2 - 1, 0);
    const prow = new THREE.Shape(); prow.moveTo(-11, 0); prow.lineTo(11, 0); prow.quadraticCurveTo(9, 15, 0, 25); prow.quadraticCurveTo(-9, 15, -11, 0);
    const bow = add(b, new THREE.ExtrudeGeometry(prow, { depth: 6.4, bevelEnabled: false }), red, 47.7, -2.2, -58.4); bow.rotation.x = -Math.PI / 2;
    cube(b, 22, 6, 9, red, 47.7, 0.8, 63);
    for (let k = 0; k < 4; k++) { const y = 3.4 + k * 2.5; cube(b, 20.6, 0.2, 26.4, steel, 47.4, y - 0.5, 45); for (let x = 39.5; x < 57; x += 2.6) cube(b, 1.3, 0.9, 0.1, glass, x, y + 0.8, 31.95, false); for (let z = 34; z < 57; z += 3) cube(b, 0.1, 0.9, 1.3, glass, 37.25, y + 0.8, z, false); }
    cube(b, 24, 2.8, 8, white, 47.4, 13.4, 37); cube(b, 23.4, 1.3, 0.1, glass, 47.4, 13.7, 32.95, false); cube(b, 24.6, 0.3, 8.6, steel, 47.4, 14.9, 37);
    const fun = add(b, new THREE.CylinderGeometry(2, 2.5, 7, 24), red, 47.4, 15.4, 50); fun.scale.set(0.8, 1, 1.4); add(b, new THREE.CylinderGeometry(2.02, 2.1, 1.3, 24), dark, 47.4, 18.4, 50).scale.set(0.8, 1, 1.4);
    add(b, new THREE.CylinderGeometry(0.12, 0.2, 9, 8), white, 47.4, 19, 37);
    sign(b, 'NORTHERN TERN', 47.4, 11.4, 31.88, 10, 1.4, Math.PI, '#e9ecec', '#7c2419');
    repaint(b, white, o => Math.abs(o.position.x - 47.4) < 0.1 && Math.abs(o.position.z - 45) < 0.1 && (o.geometry as THREE.BoxGeometry).parameters.height > 10);
    // Hatch frames across the hold
    for (const z of [-22, -2, 14]) { cube(b, 20, 0.35, 0.5, yellow, 47.2, 6.2, z); for (const x of [37.2, 57]) cube(b, 0.35, 2.8, 0.5, yellow, x, 4.9, z); }
    cube(b, 20, 0.03, 68, texturedMaterial('metal', 20, 68), 47.2, 0.015, -2, false);
    for (const z of [-26, 8]) cube(b, 3.4, 0.06, z < 0 ? 4 : 4, texturedMaterial('metal', 4, 4), 35.8, 0.03, z, false);
    // Quay edge, bollards, crane rails
    for (let z = -54; z < 58; z += 9) { if (Math.abs(z + 46) < 4 || Math.abs(z + 26) < 4 || Math.abs(z - 8) < 4) continue; add(b, new THREE.CylinderGeometry(0.22, 0.28, 0.6, 14), dark, 35.4, 0.3, z); add(b, new THREE.CylinderGeometry(0.34, 0.3, 0.16, 14), dark, 35.4, 0.66, z); }
    for (const x of [21.4, 33.6]) cube(b, 0.14, 0.05, 116, steel, x, 0.03, 0, false);
    // Two ship-to-shore cranes over the hold
    for (const z of [-15, 28]) {
      for (const x of [21.4, 33.6]) for (const q of [-4, 4]) { cube(b, 0.9, 20, 0.9, yellow, x, 10, z + q); solid(b, x, 5, z + q, 1.1, 10, 1.1); cube(b, 1.5, 0.8, 1.9, dark, x, 0.4, z + q); }
      for (const q of [-4, 4]) { cube(b, 13, 0.8, 0.8, yellow, 27.5, 9, z + q); bar(b, [21.4, 9.4, z + q], [33.6, 19.6, z + q], 0.2, yellow); }
      for (const x of [21.4, 33.6]) for (const y of [13, 19.6]) cube(b, 0.7, 0.7, 8, yellow, x, y, z);
      for (const q of [-1.5, 1.5]) cube(b, 46, 0.9, 0.5, yellow, 34, 20.6, z + q);
      cube(b, 0.8, 9, 3.6, yellow, 33.6, 25, z); bar(b, [33.6, 29, z], [55.5, 21, z], 0.09, steel); bar(b, [33.6, 29, z], [13, 21, z], 0.09, steel);
      cube(b, 5, 2.6, 3.8, white, 18, 22.4, z); cube(b, 1.8, 2, 1.8, glass, 42, 19, z + 2.2);
      for (const q of [-1, 1]) bar(b, [46, 20.4, z + q], [46, 11.6, z + q], 0.04, dark);
      cube(b, 2.6, 0.4, 6.2, yellow, 46, 11.4, z); if (z > 0) cube(b, 2.5, 2.6, 6.1, texturedMaterial('containerBlue', 6, 3), 46, 9.8, z - 6 + 6);
    }
    // Yard gantry straddling the maze
    for (const x of [-19.5, 10.9]) for (const z of [-3, 5]) { cube(b, 0.7, 11, 0.7, red, x, 5.5, z); solid(b, x, 5, z, 0.8, 10, 0.8); }
    for (const z of [-3, 5]) cube(b, 32, 1.1, 0.8, red, -4.3, 11.4, z); for (const x of [-19.5, 10.9]) cube(b, 0.7, 0.7, 8, red, x, 10.8, 1); cube(b, 3, 1.4, 9, dark, -9, 12.4, 1);
    // Fuel tanks behind the customs house
    for (const [x, z] of [[-52, 12], [-52, 24]]) {
      add(b, new THREE.CylinderGeometry(4, 4, 7, 36), white, x, 3.5, z); add(b, new THREE.CylinderGeometry(4.05, 4.05, 0.5, 36), red, x, 5.6, z); add(b, new THREE.ConeGeometry(4.1, 0.9, 36), steel, x, 7.4, z);
      for (const [w, d] of [[7.8, 3.4], [6, 6], [3.4, 7.8]]) b.physics.addBox(new THREE.Vector3(x, 4, z), new THREE.Vector3(w, 8, d), 'metal', 'wall');
      for (let k = 0; k < 4; k++) add(b, new THREE.TorusGeometry(4.02, 0.035, 5, 36), steel, x, 1 + k * 1.6, z, false).rotation.x = Math.PI / 2;
    }
    // Container trucks and a forklift
    const wheel = new THREE.CylinderGeometry(0.5, 0.5, 0.34, 18);
    const truck = (x: number, z: number, s: 1 | -1, color: number) => {
      const m = mat(color, { roughness: 0.4, metalness: 0.3 });
      cube(b, 2.4, 2.1, 1.9, m, x, 1.75, z + s * 5.4); cube(b, 2.42, 0.8, 0.9, glass, x, 2.25, z + s * 5.95); cube(b, 2.3, 0.35, 11.6, dark, x, 0.95, z);
      cube(b, 2.5, 2.6, 8.4, texturedMaterial(color === 0x2f5f8f ? 'containerRed' : 'containerGreen', 8, 3), x, 2.45, z - s * 1.2);
      for (const q of [-4.4, -3.2, 2.4, 5.2]) for (const e of [-1, 1]) add(b, wheel, dark, x + e * 1.05, 0.5, z + s * q).rotation.z = Math.PI / 2;
      solid(b, x, 1.9, z, 2.5, 3.8, 12.6);
    };
    truck(-31, 47, -1, 0x2f5f8f); truck(34, 47, -1, 0xb8bec4);
    cube(b, 1.3, 0.9, 2, yellow, -30, 0.75, 6.2); cube(b, 1.2, 0.1, 1.4, dark, -30, 2.2, 6.4); for (const e of [-0.55, 0.55]) { cube(b, 0.08, 2.4, 0.1, dark, -30 + e, 1.3, 5.1); cube(b, 0.12, 0.06, 1.2, steel, -30 + e * 0.7, 0.12, 4.5); } solid(b, -30, 1.1, 6, 1.4, 2.2, 2.4);
    // Road paint
    for (let x = -22; x < 34; x += 4) paint(b, x, 32, 2, 0.18, 0xdedbd0); for (let z = -34; z < 44; z += 4) paint(b, 30, z, 0.18, 2, 0xe0b030);
    for (const [t, x, y, z, w, r] of [['PORT OFFICE', -8, 5.2, -41.9, 8, 0], ['CUSTOMS', -38, 4.8, 26.1, 7, 0]] as const) sign(b, t, x, y, z, w, 1, r);
    for (const [x, z] of [[-21, -34], [-21, 30], [11, -36], [31, 42], [-56, -52], [-10, 47], [-44, 32], [32, -52]]) lamp(b, x, z, 7, 0xffc890);
    // Sea to the east, port sheds, stacks and hills all round
    const sea = water(b, 190, 0, 262, 520); water(b, 47, -210, 28, 300); water(b, 47, 210, 28, 300);
    cube(b, 1, 0.1, 1, dark, 0, -5, 0, false);
    const ground = add(b, new THREE.PlaneGeometry(260, 520), mat(0x6d6a64, { roughness: 1 }), -98, -0.12, 0, false); ground.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 34; i++) {
      const side = i % 3, k = Math.floor(i / 3), x = side === 0 ? -66 - (k % 2) * 7 : -54 + k * 8, z = side === 0 ? -56 + k * 10 : side === 1 ? -66 - (k % 2) * 5 : 66 + (k % 2) * 5;
      if (x > 30) continue;
      for (let l = 0; l < 2 + (i * 7) % 3; l++) cube(b, side ? 6.1 : 2.5, 2.6, side ? 2.5 : 9, texturedMaterial(BOX_TEX[(i + l) % 3], 6, 3), x, 1.3 + l * 2.6, z, false);
    }
    for (const [x, z, w, d, h] of [[-92, -40, 26, 44, 13], [-94, 22, 28, 50, 11], [-30, -92, 54, 26, 14], [-22, 94, 60, 28, 12]]) { cube(b, w, h, d, texturedMaterial('metal', w, h), x, h / 2, z, false); cube(b, w + 1, 0.6, d + 1, steel, x, h, z, false); }
    for (let i = 0; i < 12; i++) { const h = add(b, new THREE.SphereGeometry(60, 20, 10), mat(0x5d6470, { roughness: 1 }), -190 - (i % 3) * 14, -34 + (i % 4) * 5, -200 + i * 36, false); h.scale.set(1, 0.9, 1); }
    return (_dt, time) => { sea.roughness = 0.12 + Math.sin(time * 0.6) * 0.03; };
  },
};

// ---------------- SKY TERMINAL ----------------
const UP = 3.4;
const TERMINAL: MapSpec = {
  meta: {
    id: 'terminal', name: 'SKY TERMINAL', subtitle: 'Two-Floor Hall · Airliner Cabin · Hangar', theme: 'BIG MAP · 8v8', teamSize: 8,
    bounds: { minX: -60, maxX: 60, minZ: -58, maxZ: 56 }, radarScale: 1.15, shadowHalfW: 72, shadowHalfH: 70,
    fogColor: 0xcfdbe4, fogDensity: 0.0036, accent: '#5cc8ff',
    atmo: { sun: { color: 0xfff1d8, intensity: 2.8, pos: [30, 44, -26] }, hemi: { sky: 0xd6e8ff, ground: 0x84878a, intensity: 1.0 } },
  },
  floor: { tex: 'asphalt', tile: 5 }, perimeterTex: 'concrete', perimeterH: 1.3, barrierH: 18,
  solids: [
    // Terminal shell
    ...([[-46, -40], [-36, -12], [-6, 8], [12, 16]] as const).map(([a, e]) => wx(a, e, 26, 8, 'plaster')),
    ...([[-46, -30], [-26, -22], [-19, -2], [3, 6], [9, 16]] as const).map(([a, e]) => wx(a, e, -4, 8, 'plaster')), wx(-22, -19, -4, UP, 'plaster'), wx(6, 9, -4, UP, 'plaster'),
    wz(-4, 8, -46, 8, 'plaster'), wz(12, 26, -46, 8, 'plaster'), wz(-4, 10, 16, 8, 'plaster'), wz(14, 26, 16, 8, 'plaster'),
    // Upper floor: gates along the north side, lounge to the west, open hall between them
    slab(-15, 0.15, 61.4, 7.7, UP, 'tiles', 'stone'), slab(-39, 14.85, 13.4, 21.7, UP, 'tiles', 'stone'),
    at(L(-19.2, 3.9, 26, 0.12, 1, 'metal'), UP), at(L(6.7, 3.9, 18, 0.12, 1, 'metal'), UP), at(L(-32.4, 10, 0.12, 12, 1, 'metal'), UP), at(L(-32.4, 22.8, 0.12, 5.6, 1, 'metal'), UP),
    at(L(-30, 0, 1, 4, 1.1, 'planks'), UP), at(L(-11, -1.4, 5, 0.9, 1, 'planks'), UP), at(L(11.5, 1.6, 4, 0.9, 1, 'planks'), UP), at(L(-41, 11, 5, 1, 1.1, 'planks'), UP), at(C(-37, 20.5, 1.2), UP),
    // Ground floor: columns, baggage belt (site A), check-in desks, kiosks
    ...([[-26, 8], [-26, 21], [-11, 21], [3, 8], [3, 21]] as const).map(([x, z]) => W(x, z, 0.9, 0.9, 8, 'concrete')),
    L(-17, 13.4, 9, 2.4, 0.7, 'metal'), L(8.5, 17, 1.2, 9, 1.15, 'planks'), L(-2, 14.5, 1.2, 6, 1.15, 'planks'), W(-41, 17, 5, 4, 2.9, 'planks', 'wood'), L(-37, 3, 4, 1, 1.1, 'planks'),
    C(-22.5, 19, 1.1), C(-10.4, 8.4, 1.1), C(12, 5, 1.2), C(-34, 22.5, 1.1),
    // Jet bridge and the airliner cabin
    slab(7.5, -11, 3, 13.8, UP, 'metal', 'metal'), wz(-17.8, -4.3, 5.9, 2.15, 'metal', UP, 0.2), wz(-17.8, -4.3, 9.1, 2.15, 'metal', UP, 0.2),
    slab(7, -20, 38, 4.2, UP, 'metal', 'metal'),
    wx(-12, -10.2, -18, 2.15, 'metal', UP, 0.2), wx(-7.3, 6, -18, 2.15, 'metal', UP, 0.2), wx(9, 26, -18, 2.15, 'metal', UP, 0.2),
    wx(-12, 21.8, -22, 2.15, 'metal', UP, 0.2), wx(24.7, 26, -22, 2.15, 'metal', UP, 0.2), wz(-22, -18, -12, 2.15, 'metal', UP, 0.2), wz(-22, -18, 26, 2.15, 'metal', UP, 0.2),
    ...[-5, -3.2, -1.4, 0.4, 2.2, 12, 13.8, 15.6, 17.4, 19.2].flatMap(x => [-21.2, -18.8].map(z => at(L(x, z, 0.7, 1.15, 1.05, 'planks'), UP))),
    // Hangar (site B)
    wz(-44, -36, 32, 10, 'metal'), wz(-22, -14, 32, 10, 'metal'), wx(32, 38, -44, 10, 'metal'), wx(42, 58, -44, 10, 'metal'), wx(32, 48.6, -14, 10, 'metal'), wx(52.6, 58, -14, 10, 'metal'), wz(-44, -14, 58, 10, 'metal'),
    slab(55.6, -31.6, 4.4, 23.6, 2.9, 'metal', 'metal'), at(L(53.5, -33.6, 0.12, 18.6, 0.95, 'metal'), 2.9), at(C(56, -36, 1.1), 2.9),
    L(37, -40, 5, 1.3, 1.2, 'crate'), C(36, -19, 1.3), C(38, -26.5, 1.2), L(48.5, -21, 1.2, 4, 1.2, 'crate'), C(51.5, -40, 1.3),
    // Control tower, cargo shed, fire station and the car park
    W(38, 8, 9, 9, 24, 'concrete'), W(46, 30, 15, 10, 6.5, 'metal', 'metal'), W(-54, -20, 8, 12, 6, 'brick'), W(-53, 36, 9, 10, 5, 'plaster'),
    ...cont(26, 24, 'z', 1, 1, 6.1), ...cont(25, 42, 'x', 0, 1), ...cont(48, 47, 'x', 2, 2), ...cont(-30, -30, 'x', 2, 1), ...cont(50, -4, 'x', 1, 1), ...cont(-42, -40, 'z', 0, 1, 6.1),
    L(-24, -44, 5, 0.8, 1.1, 'concrete'), L(4, -40, 5, 0.8, 1.1, 'concrete'), L(22, -36, 0.8, 4, 1.1, 'concrete'), L(-28, -14, 4, 0.8, 1.1, 'concrete'), L(24, -8, 0.8, 5, 1.1, 'concrete'),
    L(-14, 34, 6, 0.8, 1.1, 'concrete'), L(8, 36, 6, 0.8, 1.1, 'concrete'), C(24, 6, 1.3), C(-52, 10, 1.3), C(27, 33, 1.2), C(-40, -14, 1.2),
  ],
  stairs: [
    [-4, 10, '-z', 3, 6, 0, UP, 'metal', 'metal', true], [-26, 18, '-x', 3, 6.4, 0, UP, 'metal', 'metal', true],
    [-20.5, -10.6, '+z', 2.8, 6.4, 0, UP, 'metal', 'metal', true], [-8.75, -11.8, '-z', 2.6, 6.2, 0, UP, 'metal', 'metal', true], [23.25, -28.2, '+z', 2.6, 6.2, 0, UP, 'metal', 'metal', true],
    [55.8, -14.6, '-z', 2.2, 5.4, 0, 2.9, 'metal', 'metal', true],
  ],
  decals: [{ text: 'A ↑', x: -24, y: 5.4, z: 26.36, rot: 0, color: '#f59e0b' }, { text: 'B →', x: 31.66, y: 4.4, z: -18, rot: -Math.PI / 2, color: '#38bdf8' }],
  sites: [{ id: 'A', x: -17, z: 9 }, { id: 'B', x: 44, z: -29 }],
  navPaths: [
    [[-4, 11.4], [-4, 9.2], [-4, 7], [-4, 5], [-4, 3], [-4, 1], [2, 0.6], [7.5, 0], [7.5, -2], [7.5, -6], [7.5, -10], [7.5, -14], [7.5, -17], [7.5, -20]], [[-24.4, 18], [-26.8, 18], [-29, 18], [-31.4, 18], [-33.4, 18], [-36, 17.5], [-35, 12], [-35, 6], [-34, 1.5], [-27.6, 1.8], [-20.5, 1.4], [-14.6, 1.6], [-7, 1.6], [-4, 1]],
    [[-20.5, -12.4], [-20.5, -10], [-20.5, -8], [-20.5, -6], [-20.5, -4], [-20.5, -1.5]], [[-8.75, -10.2], [-8.75, -12.4], [-8.75, -14.4], [-8.75, -16.4], [-8.75, -18.4], [-8.75, -20], [-2, -20], [4, -20], [7.5, -20], [14, -20], [20, -20], [23.25, -20]],
    [[23.25, -30], [23.25, -27.6], [23.25, -25.6], [23.25, -23.6], [23.25, -21.6], [23.25, -20]], [[55.8, -13], [55.8, -15.2], [55.8, -17.2], [55.8, -19.2], [55.8, -21], [55.6, -26], [55.6, -41]],
  ],
  ct: row('ct', -53, [0, 4, -4, 8, -8, 12, -12, 16]), t: row('t', 51, [0, -4, 4, -8, 8, -12, 12, -16]),
  extraDm: [sp(-52, 2, 'ct'), sp(26, 14, 't'), sp(-36, -20, 'ct'), sp(54, 16, 't'), sp(39, -32, 'ct')],
  zones: [
    { name: 'A ARRIVALS HALL', minX: -46, maxX: 16, minZ: -4, maxZ: 26 }, { name: 'B HANGAR', minX: 32, maxX: 58, minZ: -44, maxZ: -14 },
    { name: 'AIRLINER', minX: -12, maxX: 26, minZ: -23, maxZ: -17 }, { name: 'RUNWAY', minX: -60, maxX: 60, minZ: -58, maxZ: -44 }, { name: 'APRON', minX: -60, maxX: 32, minZ: -44, maxZ: -4 },
    { name: 'CONTROL TOWER', minX: 16, maxX: 60, minZ: -14, maxZ: 24 }, { name: 'WEST SERVICE ROAD', minX: -60, maxX: -46, minZ: -14, maxZ: 26 }, { name: 'T CAR PARK', minX: -60, maxX: 60, minZ: 24, maxZ: 56 },
  ],
  routes: TERMINAL_ROUTES.map(([t, v, p]) => patrol(t, v, p)),
  orbit: { r: 78, h: 46 },
  extras: b => {
    const white = mat(0xeef1f3, { roughness: 0.35, metalness: 0.2 }), teal = mat(0x157a86, { roughness: 0.4, metalness: 0.2 }), steel = mat(0x68727a, { metalness: 0.6, roughness: 0.45 }), dark = mat(0x22272c, { roughness: 0.6, metalness: 0.4 }), glass = mat(0x15232d, { roughness: 0.08, metalness: 0.85 }), orange = mat(0xe07a1f, { roughness: 0.5 });
    // Terminal: lintels, roof bays with skylights between, ribs, lights
    for (const [x, z, w, d, y0] of [[-38, 26, 4, 0.6, 3.4], [-9, 26, 6, 0.6, 3.4], [10, 26, 4, 0.6, 3.4], [-28, -4, 4, 0.6, 2.95], [0.5, -4, 5, 0.6, 2.95], [-20.5, -4, 3, 0.6, 5.8], [7.5, -4, 3, 0.6, 5.8], [-46, 10, 0.6, 4, 2.95], [16, 12, 0.6, 4, 3.4]]) b.block(x, (y0 + 8) / 2, z, w, 8 - y0, d, 'plaster', 'concrete', 'ignore');
    for (const z of [-0.4, 11, 22.4]) b.roof(-15, 8, z, 63.4, 8.4, 0.35, 'plaster');
    const sky = new THREE.MeshStandardMaterial({ color: 0xd6ecf7, transparent: true, opacity: 0.3, roughness: 0.15 });
    for (const z of [5.3, 16.7]) add(b, new THREE.BoxGeometry(63, 0.08, 3.2), sky, -15, 8.2, z, false);
    b.physics.addBox(new THREE.Vector3(-15, 8.2, 11), new THREE.Vector3(63.4, 0.35, 31.4), 'metal', 'ignore');
    for (let x = -43; x < 16; x += 6) { cube(b, 0.22, 0.4, 30, steel, x, 7.75, 11); }
    for (let x = -40; x < 16; x += 9) for (const z of [0, 11, 22]) strip(b, x, 7.5, z, 2.6, 0.3);
    for (let x = -41; x < 16; x += 7) strip(b, x, UP - 0.5, 0, 2, 0.3);
    cube(b, 61, 0.02, 29.2, texturedMaterial('tiles', 61, 29, 3), -15, 0.012, 11, false);
    const wallPaint = texturedMaterial('concrete', 8, 8, 3, { color: 0xf4f1ea });
    repaint(b, wallPaint, o => isTex(o, 'plaster') && o.position.x < 17 && o.position.x > -47 && o.position.z > -5 && o.position.z < 27);
    // Glass bands on the outside walls
    const band = (x: number, z: number, w: number, y: number, h: number, face: 1 | -1) => { cube(b, w, h, 0.08, glass, x, y, z + face * 0.33, false); for (let i = 0; i <= w; i += 1.6) cube(b, 0.07, h, 0.1, steel, x - w / 2 + Math.min(i, w), y, z + face * 0.35, false); };
    for (const [x, w] of [[-43, 5], [-24, 22.4], [1, 13], [14, 3.4]]) { band(x, 26, w, 6.6, 1.9, 1); band(x, 26, w, 2, 1.7, 1); }
    for (const [x, w] of [[-38, 15], [-24, 3.4], [-10.5, 16], [12.5, 6]]) { band(x, -4, w, 6, 2.2, -1); band(x, -4, w, 1.7, 1.6, -1); }
    sign(b, 'SKY TERMINAL', -15, 9.6, 26.2, 22, 2.4, 0, '#0f4c5c'); for (const x of [-25, -5]) cube(b, 0.2, 2, 0.2, steel, x, 9.2, 25.9);
    sign(b, 'GATES 1 - 4', -14, 5.9, 3.7, 7, 0.9, 0, '#e0a21a', '#15181c'); sign(b, 'BAGGAGE CLAIM', -17, 2.95, 4.05, 6, 0.55, 0, '#e0a21a', '#15181c'); sign(b, 'CHECK-IN', 8.5, 5.4, 12.2, 5, 0.8, Math.PI, '#e0a21a', '#15181c');
    // Baggage belt: dark rubber slats and forgotten suitcases
    for (let x = -21; x < -12.6; x += 0.62) cube(b, 0.56, 0.05, 2.1, dark, x, 0.73, 13.4, false);
    [[-19.8, 13, 0x8d2f3a], [-17.2, 13.9, 0x2b5f8c], [-14.6, 13.1, 0x3c6b43], [-28.6, 6.2, 0x7a5a2e], [0.4, 19.5, 0x2b5f8c]].forEach(([x, z, c], i) => { const y = i < 3 ? 0.75 : 0; cube(b, 0.7, 0.45, 0.42, mat(c, { roughness: 0.5 }), x, y + 0.23, z).rotation.y = i; });
    // Seats upstairs in rows
    for (const [x, z, n] of [[-24, 2.6, 5], [-14, 2.6, 5], [12, -2.6, 4], [-42, 6, 4]]) for (let i = 0; i < n; i++) { cube(b, 0.55, 0.08, 0.5, teal, x + i * 0.62, UP + 0.45, z); cube(b, 0.55, 0.5, 0.07, teal, x + i * 0.62, UP + 0.72, z + 0.26); cube(b, 0.05, 0.42, 0.4, steel, x + i * 0.62, UP + 0.21, z); }
    // Airliner: round shell left open at the doors, wings, engines, tail
    const Y = 4.5, R = 2.5, Zc = -20;
    const tube = (x0: number, x1: number, openS: boolean, openN: boolean) => {
      const gap = 0.52, arcs: [number, number][] = openS ? [[gap, Math.PI * 2 - gap * 2]] : openN ? [[Math.PI + gap, Math.PI * 2 - gap * 2]] : [[0, Math.PI * 2]];
      // Around x: angle 0 points to +z (south)
      for (const [s, l] of arcs) { const g = new THREE.CylinderGeometry(R, R, x1 - x0, 40, 1, true, s, l); g.rotateZ(Math.PI / 2); const m = add(b, g, shell, (x0 + x1) / 2, Y, Zc); m.userData.s2SkipMerge = true; }
    };
    const shell = new THREE.MeshStandardMaterial({ color: 0xeef1f3, roughness: 0.32, metalness: 0.25, side: THREE.DoubleSide });
    tube(-12.2, -10.2, false, false); tube(-10.2, -7.3, true, false); tube(-7.3, 6, false, false); tube(6, 9, true, false); tube(9, 21.8, false, false); tube(21.8, 24.7, false, true); tube(24.7, 26.2, false, false);
    const nose = add(b, new THREE.SphereGeometry(R, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2), white, -12.2, Y, Zc); nose.rotation.z = Math.PI / 2; nose.scale.set(1, 2.1, 1);
    cube(b, 0.5, 0.6, 2.4, glass, -14.6, 5.75, Zc, false).rotation.z = 0.75;
    const tail = add(b, new THREE.CylinderGeometry(0.7, R, 5.2, 36), white, 28.7, Y + 0.45, Zc); tail.rotation.z = -Math.PI / 2 + 0.16;
    for (const z of [-22.53, -17.47]) { for (let x = -6; x < 21; x += 1.25) if (z < -20 || x < 5.2 || x > 9.8) cube(b, 0.34, 0.46, 0.06, glass, x, 5.05, z, false); }
    for (const [x0, x1] of [[-7.3, 6], [9, 21.8]]) for (const e of [-1, 1]) cube(b, x1 - x0, 0.3, 0.05, teal, (x0 + x1) / 2, 4.2, Zc + e * 2.52, false);
    b.block(7, 5.72, Zc, 38, 0.14, 4.2, 'plaster', 'metal', 'ignore'); for (let x = -10; x < 25; x += 4.4) strip(b, x, 5.62, Zc, 2, 0.4);
    for (const e of [-1, 1]) cube(b, 32, 0.4, 0.5, white, 7, 5.35, Zc + e * 1.6, false);
    const wing = (sign: 1 | -1, len: number) => { const s = new THREE.Shape(); s.moveTo(10, 0); s.lineTo(18, 0); s.lineTo(18 + len * 0.42, len); s.lineTo(15.4 + len * 0.42, len); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 2 }); g.rotateX(sign > 0 ? Math.PI / 2 : -Math.PI / 2); add(b, g, white, 0, sign > 0 ? 3.1 : 2.75, Zc + sign * 2); };
    wing(1, 11); wing(-1, 19);
    for (const z of [-11.4, -30]) { const x = 15.6; const e = add(b, new THREE.CylinderGeometry(1, 0.75, 3.4, 28), white, x, 1.75, z); e.rotation.z = Math.PI / 2; const f = add(b, new THREE.CylinderGeometry(0.88, 0.88, 0.1, 28), dark, x - 1.72, 1.75, z, false); f.rotation.z = Math.PI / 2; cube(b, 1.8, 0.8, 0.2, white, x + 0.6, 2.7, z); b.physics.addBox(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(3.4, 3, 1.9), 'metal', 'cover'); }
    const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(6.5, 0); fin.lineTo(9.4, 8); fin.lineTo(6.6, 8); fin.closePath();
    add(b, new THREE.ExtrudeGeometry(fin, { depth: 0.3, bevelEnabled: false }), teal, 21.7, Y + 2.1, Zc - 0.15);
    for (const e of [-1, 1]) { const s = add(b, new THREE.BoxGeometry(2, 0.2, 4.6), white, 29.4, Y + 1.1, Zc + e * 2.9); s.rotation.y = -e * 0.35; }
    const wheel = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 20);
    for (const [x, z] of [[-9.6, Zc], [14, -22], [14, -18]]) { cube(b, 0.25, 1.9, 0.25, steel, x, 1.4, z); for (const e of [-0.35, 0.35]) add(b, wheel, dark, x, 0.55, z + e).rotation.x = Math.PI / 2; solid(b, x, 1.2, z, 0.9, 2.4, 1.1); }
    // Cabin: cream wall panels, blue carpet, real seats in place of the plain cover boxes
    const cabin = (o: THREE.Mesh) => o.position.y > UP - 0.3 && o.position.y < 5.8 && Math.abs(o.position.z - Zc) < 2.15 && o.position.x > -12.2 && o.position.x < 26.2;
    const cream = mat(0xe9e6dd, { roughness: 0.6 }), fabric = mat(0x24507a, { roughness: 0.9 });
    for (const o of [...b.group.children] as THREE.Mesh[]) {
      if (!o.isMesh || !cabin(o) || !isTex(o, 'crate') && !isTex(o, 'planks')) continue;
      b.group.remove(o);
      const { x, z } = o.position;
      for (const q of [-0.29, 0.29]) {
        cube(b, 0.5, 0.16, 0.52, fabric, x - 0.08, UP + 0.45, z + q); cube(b, 0.14, 0.72, 0.5, fabric, x + 0.24, UP + 0.74, z + q).rotation.z = -0.12;
        cube(b, 0.09, 0.2, 0.34, mat(0xd9dee2, { roughness: 0.9 }), x + 0.24, UP + 1.02, z + q);
      }
      for (const q of [-0.57, 0, 0.57]) cube(b, 0.46, 0.07, 0.07, dark, x - 0.06, UP + 0.66, z + q); cube(b, 0.4, 0.38, 0.9, steel, x, UP + 0.19, z);
    }
    repaint(b, mat(0x2f3e52, { roughness: 1 }), o => cabin(o) && isTex(o, 'metal') && (o.geometry as THREE.BoxGeometry).parameters.height < 1);
    repaint(b, cream, o => cabin(o) && (isTex(o, 'metal') || isTex(o, 'plaster')));
    for (const z of [-21.88, -18.12]) for (let x = -6; x < 21; x += 1.25) if (z < -20 || x < 5.2 || x > 9.8) cube(b, 0.32, 0.44, 0.03, mat(0xbfe2f5, { emissive: 0x9fcfe8, emissiveIntensity: 0.6 }), x, 4.75, z, false);
    cube(b, 38, 0.02, 4, mat(0x2f4a66, { roughness: 1 }), 7, UP + 0.012, Zc, false); cube(b, 3, 0.02, 13.6, mat(0x59626a, { roughness: 1 }), 7.5, UP + 0.012, -11, false);
    repaint(b, mat(0xd5dadc, { roughness: 0.55 }), o => Math.abs(o.position.x - 7.5) < 1.8 && Math.abs(o.position.z + 11) < 0.4 && o.position.y > UP);
    // Jet bridge roof and legs
    b.block(7.5, 5.65, -11, 3.4, 0.2, 13.6, 'metal', 'metal', 'ignore'); for (const x of [5.9, 9.1]) for (const z of [-9, -14]) { cube(b, 0.3, 3.1, 0.3, steel, x, 1.55, z); solid(b, x, 1.5, z, 0.35, 3, 0.35); } for (const z of [-7, -13]) strip(b, 7.5, 5.5, z, 0.4, 1.6);
    // Hangar: arched roof, lintels, workshop lights, a small propeller plane in repair
    for (const [x, z, w, d, y0] of [[32, -29, 0.6, 14, 7.4], [40, -44, 4, 0.6, 3.6], [50.6, -14, 4, 0.6, 3.6]]) b.block(x, (y0 + 10) / 2, z, w, 10 - y0, d, 'metal', 'metal', 'ignore');
    const arch = new THREE.CylinderGeometry(16.6, 16.6, 30.6, 28, 1, true, -Math.PI / 2 + 0.665, Math.PI - 1.33); arch.rotateX(-Math.PI / 2); arch.rotateY(0);
    const vault = add(b, arch, texturedMaterial('metal', 30, 30, 3, { side: THREE.DoubleSide }), 45, -0.25, -29); vault.userData.s2SkipMerge = true;
    b.physics.addBox(new THREE.Vector3(45, 10.6, -29), new THREE.Vector3(26, 0.6, 30), 'metal', 'ignore');
    for (const z of [-40, -34, -28, -22, -17]) { cube(b, 26, 0.3, 0.3, steel, 45, 9.7, z); for (const x of [38, 46]) strip(b, x, 9.4, z, 2.6, 0.35); }
    sign(b, 'HANGAR B', 31.6, 8.8, -29, 9, 1.4, -Math.PI / 2, '#8d3a1d');
    const px = 45, pz = -36.5;
    const body = add(b, new THREE.CylinderGeometry(0.75, 0.3, 6, 22), orange, px, 1.7, pz); body.rotation.z = Math.PI / 2; add(b, new THREE.ConeGeometry(0.4, 0.8, 18), dark, px - 3.4, 1.7, pz).rotation.z = Math.PI / 2;
    cube(b, 1.4, 0.14, 9.4, white, px - 0.8, 2.3, pz); cube(b, 1.5, 0.6, 1.1, glass, px - 0.6, 2.35, pz); cube(b, 0.9, 1.3, 0.1, orange, px + 2.7, 2.3, pz); cube(b, 0.8, 0.08, 3, white, px + 2.6, 1.8, pz); cube(b, 0.06, 2.4, 0.2, dark, px - 3.5, 1.7, pz).rotation.x = 0.6;
    for (const z of [-1, 1]) { cube(b, 0.1, 1, 0.1, steel, px - 1, 0.8, pz + z); add(b, new THREE.CylinderGeometry(0.32, 0.32, 0.2, 16), dark, px - 1, 0.32, pz + z).rotation.x = Math.PI / 2; }
    solid(b, px, 1.2, pz, 6.4, 2.4, 1.4); solid(b, px - 0.8, 2.3, pz, 1.4, 0.3, 9.4);
    // Control tower cab
    add(b, new THREE.CylinderGeometry(7, 5, 2, 8), steel, 38, 24.8, 8); add(b, new THREE.CylinderGeometry(7.4, 6.6, 3.2, 8), glass, 38, 27.4, 8); add(b, new THREE.CylinderGeometry(7.8, 7.6, 0.7, 8), white, 38, 29.3, 8);
    const dish = cube(b, 5, 1.2, 0.3, orange, 38, 32, 8); dish.userData.s2SkipMerge = true; cube(b, 0.3, 2, 0.3, steel, 38, 30.6, 8);
    // Runway and stand markings
    for (let x = -56; x < 58; x += 9) paint(b, x, -47.5, 5, 0.5, 0xeeeeea); for (const x of [-57, 57]) for (let i = 0; i < 6; i++) paint(b, x, -56 + i * 1.6, 5, 0.8, 0xeeeeea);
    paint(b, -4, -30, 0.25, 26, 0xe0b030); paint(b, 7, -36, 44, 0.25, 0xe0b030); for (let x = -40; x < 44; x += 5.5) paint(b, x, 43, 0.16, 5.4, 0xeeeeea);
    for (let x = -56; x < 58; x += 7) add(b, new THREE.SphereGeometry(0.07, 8, 5), mat(0x9fe0ff, { emissive: 0x4fb8ff, emissiveIntensity: 1.6 }), x, 0.06, -45.2, false);
    // Baggage train, taxis and parked cars
    for (let i = 0; i < 4; i++) { const x = -34 + i * 2.7; cube(b, 2, 0.16, 1.4, orange, x, 0.55, -24); cube(b, 1.7, 0.8, 1.2, mat([0x2b5f8c, 0x7a3a2e, 0x3c6b43, 0x6a6f75][i]), x, 1.03, -24); for (const e of [-0.7, 0.7]) for (const q of [-0.6, 0.6]) add(b, new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12), dark, x + e, 0.2, -24 + q).rotation.x = Math.PI / 2; }
    solid(b, -29.95, 0.75, -24, 10.2, 1.5, 1.4);
    ([[-32, 43, 'z', 0x9a2f2a], [-21, 43, 'z', 0xc9ccd0], [15, 43.4, 'z', 0x2c5a8c], [36, 43, 'z', 0x30363c], [-26, 31, 'x', 0xe0b12a], [18, 31, 'x', 0xe0b12a], [-44, 46, 'z', 0x4d6b4a]] as const).forEach(([x, z, a, c]) => car(b, x, z, a, c));
    for (const [x, z] of [[-20, 38], [20, 48], [-36, 36], [44, 20], [-50, -34], [28, -46], [22, 0], [-50, 24]]) lamp(b, x, z, 7, 0xe8f2ff);
    // Grass, trees and hills beyond the fence
    const grass = add(b, new THREE.RingGeometry(84, 300, 48), mat(0x6f8450, { roughness: 1 }), 0, -0.1, 0, false); grass.rotation.x = -Math.PI / 2;
    const tar = add(b, new THREE.PlaneGeometry(260, 150), mat(0x4e5256, { roughness: 1 }), 0, -0.14, 0, false); tar.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; if (Math.sin(a) < -0.6) continue; tree(b, Math.cos(a) * (90 + i % 4 * 6), Math.sin(a) * (84 + i % 3 * 6), 9 + i % 4); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const h = add(b, new THREE.SphereGeometry(62, 22, 12), mat(i % 2 ? 0x6d8160 : 0x7b8c74, { roughness: 1 }), Math.cos(a) * 255, -36 + (i * 5) % 14, Math.sin(a) * 255, false); h.scale.set(1.2, 0.8, 1); }
    return (_dt, time) => { dish.rotation.y = time * 1.1; };
  },
};

export const PORT_META = metaFor(PORT), TERMINAL_META = metaFor(TERMINAL);
export const buildPort = (p: PhysicsWorld) => build(PORT, p);
export const buildTerminal = (p: PhysicsWorld) => build(TERMINAL, p);
