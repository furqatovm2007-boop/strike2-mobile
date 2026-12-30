import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texturedMaterial, type TextureKind } from '../textures/ProceduralTextures';
import type { PhysicsWorld } from '../engine/Physics';
import type { MapBuilder } from './MapBuilder';
import { build, C, L, lamp, mat, metaFor, pine, route, sp, tree, W, windows, type MapSpec, type Solid } from './NewMaps';

/** A mountain village of our own invention. */

const box = (x: number, z: number, w: number, d: number, h: number, y: number, tex: TextureKind, surface: Solid['surface'] = 'wood'): Solid => ({ x, z, w, d, h, y, tex, kind: 'wall', surface });
const add = (b: MapBuilder, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; b.group.add(o); return o;
};

// ---------------- STONE VILLAGE ----------------
const stone = (x: number, z: number, w: number, d: number, h: number): Solid => W(x, z, w, d, h, 'sandstone');
const HOUSES: [number, number, number, number, number][] = [
  [-1, -9, 9, 10, 5], [10, 7, 9, 9, 5], [25, 8, 8, 10, 4.6], [-4, 10, 9, 8, 5], [-18, 10, 10, 9, 4.8],
  [-10, 21.5, 6, 3, 3.8], [10, 21, 7, 3, 3.8], [8, -23, 7, 3.5, 4.2], [-16, -23.5, 8, 3.5, 4.2],
];
const VILLAGE: MapSpec = {
  meta: {
    id: 'village', name: 'STONE VILLAGE', subtitle: 'Two-Storey Manor · Cellar · Vineyard Terrace', theme: 'MOUNTAIN DEFUSAL',
    bounds: { minX: -32, maxX: 32, minZ: -32, maxZ: 32 }, radarScale: 1.5, shadowHalfW: 40, shadowHalfH: 40,
    fogColor: 0xd5e0ea, fogDensity: 0.004, accent: '#7fb84e',
    atmo: { sun: { color: 0xffeccc, intensity: 2.8, pos: [-28, 36, 26] }, hemi: { sky: 0xd4e6fb, ground: 0x7d8560, intensity: 0.9 } },
  },
  floor: { tex: 'grass', tile: 4 }, perimeterTex: 'sandstone', perimeterH: 3.4, barrierH: 7,
  solids: [
    ...HOUSES.map(([x, z, w, d, h], i) => i % 2 ? W(x, z, w, d, h, 'plaster') : stone(x, z, w, d, h)),
    // Manor (site A): walled court, gallery on the first floor, cellar underneath it
    stone(-18, -18, 16.6, 0.6, 6.4), stone(-10, -15.75, 0.6, 4.5, 6.4), stone(-10, -7, 0.6, 6, 6.4),
    stone(-21.7, -4, 8.6, 0.6, 6.4), stone(-12, -4, 4, 0.6, 6.4), stone(-26, -13.5, 0.6, 9, 6.4), stone(-26, -5, 0.6, 2, 6.4),
    box(-26, -7.5, 0.6, 3, 3.9, 2.5, 'sandstone', 'stone'),
    { x: -22, z: -11, w: 7.8, d: 13.6, h: 0.3, y: 2.5, tex: 'planks', kind: 'elevated', surface: 'wood' },
    W(-18.2, -12.5, 0.4, 4.6, 2.5, 'sandstone'), box(-18.2, -9.6, 0.14, 11.2, 0.95, 2.8, 'planks'),
    box(-22, -11, 8.2, 14.2, 0.25, 6.4, 'planks'),
    C(-11.3, -5.4, 1.2), C(-24.4, -14.6, 1.2), { ...C(-24.6, -8, 1.1), y: 2.8 },
    // Vineyard terrace (site B)
    { x: 20, z: -11, w: 16, d: 12, h: 1.2, tex: 'sandstone', kind: 'elevated', surface: 'stone' },
    { ...L(14, -8, 0.7, 4, 1.2, 'planks'), y: 1.2 }, { ...L(25.6, -10.5, 3.4, 0.7, 1.2, 'planks'), y: 1.2 }, { ...C(17.2, -15.4, 1.2), y: 1.2 }, { ...C(21.8, -7, 1.1), y: 1.2 },
    // Streets
    L(-30.3, -2, 3, 0.7, 1.1, 'sandstone'), L(-2, -1, 4, 0.7, 1.1, 'sandstone'), C(8.6, -1.6, 1.2), C(20.2, 16, 1.2), C(-28.5, 18, 1.2), C(24, -0.5, 1.2), C(1.6, 18.5, 1.2),
  ],
  stairs: [
    [-13, -16.4, '-x', 2.2, 5.1, 0, 2.8, 'planks', 'wood', true],
    [16, -1.7, '-z', 3.2, 3.3, 0, 1.2, 'sandstone', 'stone', true], [8.7, -12, '+x', 3.2, 3.3, 0, 1.2, 'sandstone', 'stone', true], [24, -20.3, '+z', 3.2, 3.3, 0, 1.2, 'sandstone', 'stone', true],
  ],
  decals: [{ text: 'A ↑', x: -12, y: 2.8, z: -3.68, rot: 0, color: '#f59e0b' }, { text: 'B →', x: -1, y: 2.4, z: -3.98, rot: 0, color: '#38bdf8' }],
  sites: [{ id: 'A', x: -14, z: -9.6 }, { id: 'B', x: 20, z: -11, y: 1.2 }],
  navPaths: [
    [[-11.6, -13], [-11.6, -16.4], [-13.4, -16.4], [-15.5, -16.4], [-17.6, -16.4], [-20, -16.2], [-20.5, -10], [-21, -6]],
    [[-27.8, -7.5], [-24, -7.5], [-20, -7.2], [-16, -7.4], [-14, -9.6]],
    [[16, 0], [16, -2.2], [16, -4], [16, -6], [19, -10]], [[7.4, -12], [9.2, -12], [11, -12], [13, -12], [19, -11.6]], [[24, -22], [24, -19.8], [24, -18], [24, -15.6], [20.5, -12]],
  ],
  ct: [sp(-3, -29, 'ct'), sp(3, -29, 'ct'), sp(0, -29.5, 'ct'), sp(-7, -29, 'ct'), sp(7, -29, 'ct')],
  t: [sp(0, 29, 't'), sp(-4, 29, 't'), sp(4, 29, 't'), sp(-8, 29, 't'), sp(8, 29, 't')],
  extraDm: [sp(-29, -14, 'ct'), sp(30, 0, 't'), sp(-11, 1, 't')],
  zones: [
    { name: 'A MANOR', minX: -18, maxX: -10, minZ: -18, maxZ: -4 }, { name: 'CELLAR', minX: -26, maxX: -18, minZ: -18, maxZ: -4 },
    { name: 'B VINEYARD', minX: 11, maxX: 32, minZ: -18, maxZ: -4 }, { name: 'WEST PATH', minX: -32, maxX: -23, minZ: -18, maxZ: 15 },
    { name: 'CT ORCHARD', minX: -32, maxX: 32, minZ: -32, maxZ: -17 }, { name: 'VILLAGE STREET', minX: -23, maxX: 14, minZ: -17, maxZ: 15 },
    { name: 'EAST PATH', minX: 14, maxX: 32, minZ: -4, maxZ: 15 }, { name: 'T MEADOW', minX: -32, maxX: 32, minZ: 14, maxZ: 32 },
  ],
  routes: [
    route('t', 0, [[-26, 28], [-26, 16], [-27.4, 8], [-27.4, -7.5], [-24, -7.5], [-16, -7.4], [-14, -9.6]]),
    route('t', 1, [[-4, 28], [-5, 17], [-10.8, 15.6], [-10.8, 4], [-15.7, 1], [-15.7, -6], [-14, -9.6]]),
    route('t', 2, [[3.4, 28], [3.4, 16], [3, 3], [5.8, -2], [6, -12], [10.4, -12], [14, -12]]),
    route('t', 3, [[17.7, 28], [17.7, 12], [17.7, 1], [16, -1], [16, -6.4], [19, -10]]),
    route('t', 4, [[25, 28], [30.4, 15], [30.4, -2], [30, -20], [24, -22], [24, -15.6]]),
    route('ct', 0, [[-10, -28], [-8, -17], [-7.6, -11.8], [-11.5, -11.8], [-14, -9.6]]),
    route('ct', 1, [[15, -28], [24, -23], [24, -15.6], [20, -11.5]]),
    route('ct', 2, [[2, -28], [6, -17], [6, -4], [3.4, 2]]),
    route('ct', 3, [[-7.6, -20], [-7.6, -11.8], [-11.6, -12], [-11.6, -16.4], [-17.6, -16.4], [-20, -16.2], [-20.5, -8], [-20, -16.2], [-17.6, -16.4], [-11.6, -16.4], [-11.6, -12], [-7.6, -11.8]]),
  ],
  orbit: { r: 47, h: 30 },
  extras: b => {
    const roofTile = mat(0x8f4630, { roughness: 0.9 }), beam = mat(0x5a3d26, { roughness: 0.9 }), leaf = mat(0x4f7a32, { roughness: 0.95 });
    // Pitched tile roofs with deep eaves
    const gable = (x: number, z: number, w: number, d: number, y: number) => {
      const along = w >= d, len = (along ? w : d) + 1, span = (along ? d : w) + 1.2, rise = Math.min(2.4, span * 0.26);
      const s = new THREE.Shape(); s.moveTo(-span / 2, 0); s.lineTo(0, rise); s.lineTo(span / 2, 0); s.lineTo(span / 2, -0.18); s.lineTo(-span / 2, -0.18);
      const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2);
      const m = add(b, g, roofTile, x, y + 0.18, z); if (along) m.rotation.y = Math.PI / 2;
      for (let i = -len / 2 + 0.3; i < len / 2; i += 0.62) for (const q of [-1, 1]) {
        const rib = add(b, new THREE.CylinderGeometry(0.075, 0.075, Math.hypot(span / 2, rise), 6), roofTile, 0, 0, 0, false);
        rib.position.set(along ? x + i : x + q * span / 4, y + 0.2 + rise / 2, along ? z + q * span / 4 : z + i);
        const t = Math.atan2(span / 2, rise); if (along) rib.rotation.x = -q * t; else rib.rotation.z = q * t;
      }
    };
    HOUSES.forEach(([x, z, w, d, h]) => gable(x, z, w, d, h)); gable(-22, -11, 8.2, 14.2, 6.65);
    // Cobbled lanes over the grass
    const cobble = texturedMaterial('concrete', 6, 6, 1.6, { color: 0xb9b2a4 });
    ([[3, 8, 4.6, 40], [-10.8, 8, 4, 18], [6, -9, 4.4, 24], [17.7, 9, 5, 26], [-27.6, 4, 4, 40], [-7.6, -14, 3.6, 24], [0, 25, 54, 4], [0, -26.6, 54, 3.4], [-14, -9.6, 7.4, 10.6]] as const).forEach(([x, z, w, d], i) => { const p = add(b, new THREE.PlaneGeometry(w, d), cobble, x, 0.012 + i * 0.0015, z, false); p.rotation.x = -Math.PI / 2; });
    const cellarFloor = add(b, new THREE.PlaneGeometry(7.6, 13.4), texturedMaterial('planks', 8, 13), -22, 0.03, -11, false); cellarFloor.rotation.x = -Math.PI / 2;
    // Timber posts, a well and firewood in the manor court; lanterns in the cellar
    for (const z of [-15, -10, -4.6]) add(b, new THREE.BoxGeometry(0.22, 3.6, 0.22), beam, -18.2, 4.6, z);
    for (let i = 0; i < 6; i++) add(b, new THREE.BoxGeometry(0.16, 0.2, 13.4), beam, -25 + i * 1.3, 2.4, -11, false);
    const warm = mat(0xffd08a, { emissive: 0xffb050, emissiveIntensity: 2 });
    for (const [x, z] of [[-22, -8.5], [-22, -14]]) { add(b, new THREE.BoxGeometry(0.18, 0.24, 0.18), warm, x, 2.12, z, false); const l = new THREE.PointLight(0xffb566, 9, 8, 1.8); l.position.set(x, 1.9, z); b.group.add(l); }
    // Wine barrels in the cellar
    for (const [x, z] of [[-25.1, -11.6], [-25.1, -10.4]]) { add(b, new THREE.CylinderGeometry(0.42, 0.42, 1.1, 18), beam, x, 0.55, z); for (const y of [0.2, 0.55, 0.9]) add(b, new THREE.TorusGeometry(0.425, 0.022, 6, 22), mat(0x5c6166, { metalness: 0.8, roughness: 0.4 }), x, y, z, false).rotation.x = Math.PI / 2; add(b, new THREE.CylinderGeometry(0.36, 0.36, 0.02, 18), mat(0x8a6238, { roughness: 0.9 }), x, 1.105, z, false); b.physics.addBox(new THREE.Vector3(x, 0.55, z), new THREE.Vector3(0.8, 1.1, 0.8), 'wood', 'cover'); }
    // Vine rows on the terrace trellises
    const vine = (x: number, z: number, w: number, d: number) => { for (let i = 0; i < 9; i++) { const s = add(b, new THREE.IcosahedronGeometry(0.34, 1), leaf, x + (w > d ? (i / 8 - 0.5) * w : 0), 2.35 + (i % 3) * 0.1, z + (w > d ? 0 : (i / 8 - 0.5) * d)); s.scale.set(1, 0.7, 1); } };
    vine(14, -8, 0.7, 4); vine(25.6, -10.5, 3.4, 0.7);
    windows(b, -1, -3.98, 9, 5, '+z', 0.3); windows(b, 10, 11.52, 9, 5, '+z', 0.3); windows(b, -4, 14.02, 9, 5, '+z', 0.3); windows(b, 25, 13.02, 8, 4.6, '+z', 0.3); windows(b, -18, 14.52, 10, 4.8, '+z', 0.3); windows(b, -21.7, -3.68, 8, 6.4, '+z', 0.3, 3.2);
    // Orchard and hillside
    for (const [x, z] of [[-27, -24], [18, -22.5], [28.5, 20], [-20, 21], [-29.5, 25]]) tree(b, x, z, 6.5, true);
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2 + 0.1; (i % 3 ? pine(b, Math.cos(a) * (38 + i % 4 * 3), Math.sin(a) * (38 + i % 3 * 4), 9 + i % 4) : tree(b, Math.cos(a) * 38, Math.sin(a) * 38, 8)); }
    // Snow-topped range all around
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const peaks: THREE.BufferGeometry[] = [];
    const rock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2, r = 130 + rnd() * 40, h = 42 + rnd() * 46, w = 42 + rnd() * 22;
      const g = new THREE.ConeGeometry(w, h, 13, 6).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      for (let k = 0; k < p.count; k++) {
        // Same offset for shared corners, so the facets stay closed
        const x = p.getX(k), y = p.getY(k), z = p.getZ(k), n = Math.sin(x * 0.37 + i) * Math.cos(z * 0.31 + y * 0.2 + i * 2);
        if (y < h / 2 - 1) p.setXYZ(k, x * (1 + n * 0.2), y + n * 4, z * (1 + n * 0.2));
        c.set(y > h * 0.14 + n * 6 ? 0xf0f4f8 : y > -h * 0.22 ? 0x7f8a92 : 0x5f7350); col.set([c.r, c.g, c.b], k * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
      g.translate(Math.cos(a) * r, h / 2 - 9, Math.sin(a) * r); peaks.push(g);
    }
    const range = add(b, mergeGeometries(peaks)!, rock, 0, 0, 0, false); range.receiveShadow = false; range.userData.s2SkipMerge = true;
    const meadow = add(b, new THREE.RingGeometry(31, 190, 48), mat(0x66803f, { roughness: 1 }), 0, -0.08, 0, false); meadow.rotation.x = -Math.PI / 2;
    for (const [x, z] of [[-6.4, 3.4], [15.4, 13.6], [-9, -21], [14, -20]]) lamp(b, x, z, 4.2, 0xffc880);
  },
};

export const VILLAGE_META = metaFor(VILLAGE);
export const buildVillage = (p: PhysicsWorld) => build(VILLAGE, p);
