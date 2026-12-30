import * as THREE from 'three';
import { texturedMaterial } from '../textures/ProceduralTextures';
import type { PhysicsWorld } from '../engine/Physics';
import type { MapBuilder } from './MapBuilder';
import { build, C, L, mat, metaFor, route, sp, W, type MapSpec, type Solid } from './NewMaps';

/** Small, fast maps of our own: an indoor water park with guns on the floor and a rooftop for duels. */

const DECK = 1.2;
const deck = (x: number, z: number, w: number, d: number): Solid => ({ x, z, w, d, h: DECK, tex: 'tiles', kind: 'elevated', surface: 'stone' });
const up = (s: Solid): Solid => ({ ...s, y: DECK });
const mesh = (b: MapBuilder, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; b.group.add(o); return o;
};

// ---------------- AQUA HALL ----------------
// Two drained pools side by side, joined by a sluice; a raised deck runs all the way round.
const AQUA: MapSpec = {
  meta: {
    id: 'aqua', name: 'AQUA HALL', subtitle: 'Drained Pools · Slide Towers · Guns on the Floor', theme: 'WATER PARK',
    bounds: { minX: -21, maxX: 21, minZ: -18, maxZ: 18 }, radarScale: 2.1, shadowHalfW: 27, shadowHalfH: 24,
    fogColor: 0xd8eef2, fogDensity: 0.004, accent: '#2fd0e0',
    atmo: { sun: { color: 0xfff6e6, intensity: 2.6, pos: [14, 40, 10] }, hemi: { sky: 0xe2f6ff, ground: 0x8fc0c8, intensity: 1.05 } },
  },
  floor: { tex: 'tiles', tile: 3 }, perimeterTex: 'plaster', perimeterH: 7,
  solids: [
    deck(0, -13.5, 42, 9), deck(0, 13.5, 42, 9),
    deck(-18, 0, 6, 18), deck(18, 0, 6, 18),
    deck(0, -5.5, 6, 7), deck(0, 5.5, 6, 7),
    // Changing cabins and bars hide each team's start from the pools
    up(W(-9, -12.4, 7, 0.5, 2.7, 'planks', 'wood')), up(W(9, -12.4, 7, 0.5, 2.7, 'planks', 'wood')), up(L(0, -12, 4.4, 1, 1.15, 'planks')),
    up(W(-9, 12.4, 7, 0.5, 2.7, 'planks', 'wood')), up(W(9, 12.4, 7, 0.5, 2.7, 'planks', 'wood')), up(L(0, 12, 4.4, 1, 1.15, 'planks')),
    // Slide towers, one on each side
    up(W(19.2, -4.5, 3.2, 3.2, 4, 'concrete')), up(W(-19.2, 4.5, 3.2, 3.2, 4, 'concrete')),
    up(L(17.4, 4.5, 2.4, 0.8, 1.1, 'concrete')), up(L(-17.4, -4.5, 2.4, 0.8, 1.1, 'concrete')),
    // Pool islands, a tall one off-centre so the pools have no single long sightline
    L(-10, 0.5, 2.6, 2.6, 1.1, 'concrete'), L(10, -0.5, 2.6, 2.6, 1.1, 'concrete'),
    W(-5.6, -4, 1, 3, 2.4, 'concrete'), W(5.6, 4, 1, 3, 2.4, 'concrete'),
    up(C(0, -4.2, 1.1)), up(C(0, 4.2, 1.1)),
  ],
  stairs: [
    [-12.5, -5.8, '-z', 2.8, 3.2, 0, DECK, 'tiles', 'stone', true], [-7, 5.8, '+z', 2.8, 3.2, 0, DECK, 'tiles', 'stone', true],
    [12.5, 5.8, '+z', 2.8, 3.2, 0, DECK, 'tiles', 'stone', true], [7, -5.8, '-z', 2.8, 3.2, 0, DECK, 'tiles', 'stone', true],
  ],
  decals: [
    { text: 'A ←', x: -4.5, y: 4.6, z: 17.3, rot: Math.PI, color: '#f59e0b' },
    { text: 'B →', x: 4.5, y: 4.6, z: 17.3, rot: Math.PI, color: '#38bdf8' },
  ],
  sites: [{ id: 'A', x: -11, z: -2.6 }, { id: 'B', x: 11, z: -4.2 }],
  navPaths: [
    [[-12.5, -11], [-12.5, -9.6], [-12.5, -7.4], [-12.5, -5], [-12.5, -2]], [[-7, 11], [-7, 9.6], [-7, 7.4], [-7, 5], [-7, 2]],
    [[12.5, 11], [12.5, 9.6], [12.5, 7.4], [12.5, 5], [12.5, 2]], [[7, -11], [7, -9.6], [7, -7.4], [7, -5], [7, -2]],
    [[-7, 0], [0, 0], [7, 0]],
  ],
  ct: [sp(-3, -15.6, 'ct', DECK), sp(3, -15.6, 'ct', DECK), sp(0, -15.8, 'ct', DECK), sp(-8, -15.4, 'ct', DECK), sp(8, -15.4, 'ct', DECK)],
  t: [sp(3, 15.6, 't', DECK), sp(-3, 15.6, 't', DECK), sp(0, 15.8, 't', DECK), sp(8, 15.4, 't', DECK), sp(-8, 15.4, 't', DECK)],
  extraDm: [sp(-14, 3, 'ct'), sp(14, -3, 't'), sp(-17, 0, 'ct', DECK), sp(17, 0.5, 't', DECK)],
  zones: [
    { name: 'WEST POOL', minX: -15, maxX: -3, minZ: -9, maxZ: 9 }, { name: 'EAST POOL', minX: 3, maxX: 15, minZ: -9, maxZ: 9 },
    { name: 'SLUICE', minX: -3, maxX: 3, minZ: -9, maxZ: 9 },
    { name: 'WEST DECK', minX: -21, maxX: -15, minZ: -9, maxZ: 9 }, { name: 'EAST DECK', minX: 15, maxX: 21, minZ: -9, maxZ: 9 },
    { name: 'NORTH CABINS', minX: -21, maxX: 21, minZ: -18, maxZ: -9 }, { name: 'SOUTH CABINS', minX: -21, maxX: 21, minZ: 9, maxZ: 18 },
  ],
  routes: [
    route('t', 0, [[-6, 14.5], [-4, 10.6], [-7, 9.8], [-7, 5], [-8, 2.6], [0, 0]]),
    route('t', 1, [[6, 14.5], [4, 10.6], [12.5, 10.6], [12.5, 5], [12.5, 2]]),
    route('t', 2, [[13.8, 14.5], [13.8, 11], [15.7, 9.6], [15.6, 1]]),
    route('t', 3, [[-14.5, 14.5], [-16.4, 10], [-16.2, 1]]),
    route('t', 4, [[1.5, 14.5], [4, 10.6], [1.8, 7.5]]),
    route('ct', 0, [[6, -14.5], [4, -10.6], [7, -9.8], [7, -5], [8, -2.6], [0, 0]]),
    route('ct', 1, [[-6, -14.5], [-4, -10.6], [-12.5, -10.6], [-12.5, -5], [-12.5, -2]]),
    route('ct', 2, [[-13.8, -14.5], [-13.8, -11], [-15.7, -9.6], [-15.6, -1]]),
    route('ct', 3, [[14.5, -14.5], [16.4, -10], [16.2, -1]]),
  ],
  pickups: [
    ['ak47', -9, -2.6], ['m4a4', 9, 2.6], ['awp', 0, 0], ['mp9', -13.5, 4.5], ['ump45', 13.5, -4.5],
    ['nova', -4.6, 1.4], ['xm1014', 4.6, -1.4], ['famas', -16.6, -7], ['galil', 16.6, 7],
    ['mac10', -12.5, 14.6], ['mp5sd', 12.5, -14.6], ['sg553', 1.8, -6.6], ['aug', -1.8, 6.6],
  ],
  orbit: { r: 27, h: 17 },
  extras: b => {
    const steel = mat(0xdfe6ea, { metalness: 0.7, roughness: 0.3 }), white = mat(0xf3f6f7, { roughness: 0.5 });
    // Blue mosaic lining of the drained pools and a coloured coping round the edge
    const mosaic = texturedMaterial('tiles', 12, 18, 3, { color: 0x4fb7cf });
    for (const x of [-9, 9]) { const f = mesh(b, new THREE.PlaneGeometry(12, 18), mosaic, x, 0.012, 0, false); f.rotation.x = -Math.PI / 2; }
    const sl = mesh(b, new THREE.PlaneGeometry(6, 4), mosaic, 0, 0.012, 0, false); sl.rotation.x = -Math.PI / 2;
    const coping = mat(0x1f7f9c, { roughness: 0.4 });
    for (const x of [-9, 9]) for (const z of [-9.1, 9.1]) mesh(b, new THREE.BoxGeometry(12, 0.03, 0.2), coping, x, DECK + 0.012, z, false);
    for (const x of [-15.1, 15.1]) mesh(b, new THREE.BoxGeometry(0.2, 0.03, 18), coping, x, DECK + 0.012, 0, false);
    // Last puddles
    const wet = mat(0x3a8fa6, { roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.5 });
    for (const [x, z, r] of [[-12.5, 6, 1.7], [-6, -7, 1.3], [12.4, -7, 1.6], [6.2, 7, 1.4], [1, 1, 0.9]]) { const p = mesh(b, new THREE.CircleGeometry(r, 28), wet, x, 0.022, z, false); p.rotation.x = -Math.PI / 2; p.scale.set(1.3, 0.8, 1); }
    // Tube slides: out of each tower, one lazy turn over the pool, mouth on the pool floor
    const slide = (s: 1 | -1, color: number) => {
      const pts = [[17.6, 4.3, -4.5], [15, 4.1, -5.6], [12.2, 3.7, -4.2], [12.4, 3.2, -0.6], [15, 2.9, 2.6], [13.4, 2.4, 5.2], [10.4, 1.6, 5.4], [8.6, 0.85, 3.4], [8.4, 0.75, 2.2]]
        .map(([x, y, z]) => new THREE.Vector3(x * s, y + (y > 2 ? 1.6 : 0), z * s));
      const tube = mesh(b, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 70, 0.72, 14), new THREE.MeshStandardMaterial({ color, roughness: 0.28, side: THREE.DoubleSide }), 0, 0, 0);
      tube.name = 'slide';
      b.physics.addBox(new THREE.Vector3(8.6 * s, 0.75, 2.9 * s), new THREE.Vector3(1.6, 1.5, 1.6), 'metal', 'cover');
      b.physics.addBox(new THREE.Vector3(10.4 * s, 1.75, 5.3 * s), new THREE.Vector3(2.2, 3.3, 1.5), 'metal', 'cover');
      mesh(b, new THREE.CylinderGeometry(0.09, 0.09, 5, 10), steel, 12.3 * s, 2.5, -3.4 * s);
      b.physics.addBox(new THREE.Vector3(12.3 * s, 2.5, -3.4 * s), new THREE.Vector3(0.25, 5, 0.25), 'metal', 'cover');
      // Tower crown
      mesh(b, new THREE.ConeGeometry(2.6, 1.3, 4), mat(color, { roughness: 0.4 }), 19.2 * s, DECK + 4.9, -4.5 * s).rotation.y = Math.PI / 4;
    };
    slide(1, 0xf0a51e); slide(-1, 0xe2476a);
    // Swim rings, loungers and pot palms
    const ring = new THREE.TorusGeometry(0.42, 0.15, 12, 26);
    [[-13.8, -6.6, 0xe2476a], [-4.4, 7.4, 0xf4d03f], [14, 6.8, 0x35b36a], [4.6, -7.6, 0xf07b2a]].forEach(([x, z, c]) => { mesh(b, ring, mat(c, { roughness: 0.35 }), x, 0.16, z).rotation.x = Math.PI / 2; });
    for (const s of [1, -1]) for (const x of [15.5, 18]) {
      mesh(b, new THREE.BoxGeometry(0.7, 0.08, 1.3), white, x * s, DECK + 0.32, 12.2 * s); const back = mesh(b, new THREE.BoxGeometry(0.7, 0.08, 0.7), white, x * s, DECK + 0.55, 13.1 * s); back.rotation.x = -0.75 * s;
      b.physics.addBox(new THREE.Vector3(x * s, DECK + 0.3, 12.5 * s), new THREE.Vector3(0.75, 0.6, 1.9), 'wood', 'cover');
    }
    // Glass roof on white trusses: daylight stays, the hall still reads as indoors
    const glass = new THREE.MeshStandardMaterial({ color: 0xc8ecf4, transparent: true, opacity: 0.16, roughness: 0.1, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false });
    const roof = mesh(b, new THREE.PlaneGeometry(42, 36), glass, 0, 8.7, 0, false); roof.rotation.x = Math.PI / 2; roof.receiveShadow = false;
    for (let x = -18; x <= 18; x += 6) { mesh(b, new THREE.BoxGeometry(0.22, 0.5, 36), white, x, 8.4, 0); for (const z of [-17.5, 17.5]) mesh(b, new THREE.BoxGeometry(0.22, 1.6, 0.22), white, x, 7.8, z); }
    for (const z of [-12, 0, 12]) mesh(b, new THREE.BoxGeometry(42, 0.14, 0.14), white, 0, 8.2, z);
    // Clean enamel panels over the hall walls, with a wave stripe
    const panel = mat(0xdfecef, { roughness: 0.35 });
    for (const z of [-17.38, 17.38]) for (let x = -17; x <= 17; x += 6.8) mesh(b, new THREE.BoxGeometry(6.72, 5.7, 0.04), panel, x, DECK + 2.9, z, false);
    for (const x of [-20.38, 20.38]) for (let z = -14.4; z <= 14.4; z += 5.76) mesh(b, new THREE.BoxGeometry(0.04, 5.7, 5.68), panel, x, DECK + 2.9, z, false);
    const stripe = mat(0x26a5bd, { roughness: 0.5 });
    for (const z of [-17.36, 17.36]) mesh(b, new THREE.BoxGeometry(40.6, 0.7, 0.05), stripe, 0, 3.4, z, false);
    for (const x of [-20.36, 20.36]) mesh(b, new THREE.BoxGeometry(0.05, 0.7, 34.6), stripe, x, 3.4, 0, false);
  },
};

// ---------------- DUEL DECK ----------------
// A rooftop above the evening city. Same view for both sides (half-turn symmetry), short fights.
const DUEL: MapSpec = {
  meta: {
    id: 'duel_deck', name: 'DUEL DECK', subtitle: 'Rooftop Helipad · Pistols at Dusk', theme: 'DUEL ARENA',
    bounds: { minX: -10, maxX: 10, minZ: -17, maxZ: 17 }, radarScale: 2.4, shadowHalfW: 16, shadowHalfH: 22,
    fogColor: 0x8a6f86, fogDensity: 0.004, accent: '#ff7a45',
    atmo: {
      sky: { stops: [[0, '#1b2452'], [0.28, '#4a4a8c'], [0.42, '#b0688c'], [0.49, '#f59a63'], [0.53, '#7a4a5c'], [1, '#2a2430']], sun: { x: 380, y: 236, r: 80, color: '255, 190, 130' }, clouds: { n: 14, color: '235,160,150' }, stars: 90 },
      sun: { color: 0xffb27a, intensity: 2.3, pos: [30, 22, -8] }, hemi: { sky: 0xb0a6de, ground: 0x5a4a50, intensity: 1.1 }, exposure: 1.2,
    },
  },
  floor: { tex: 'concrete', tile: 4 }, perimeterTex: 'concrete', perimeterH: 1.1, barrierH: 7,
  solids: [
    W(0, 0, 3.4, 1.5, 2.3, 'metal', 'metal'),
    W(-6.4, -3.4, 2.2, 0.8, 2.3, 'concrete'), W(6.4, 3.4, 2.2, 0.8, 2.3, 'concrete'),
    L(5.6, -4, 2.8, 0.7, 1.1, 'concrete'), L(-5.6, 4, 2.8, 0.7, 1.1, 'concrete'),
    C(-2.6, -8.4, 1.2), C(2.6, 8.4, 1.2), C(7.8, -9.4, 1.2), C(-7.8, 9.4, 1.2),
    // Stairwell doors: each side starts out of sight
    W(-1.6, -12, 5.4, 0.6, 2.6, 'brick'), W(1.6, 12, 5.4, 0.6, 2.6, 'brick'),
  ],
  sites: [{ id: 'A', x: -5, z: 0 }, { id: 'B', x: 5, z: 0 }],
  ct: [sp(-2, -14.6, 'ct'), sp(1.5, -14.6, 'ct'), sp(5, -14.6, 'ct'), sp(-5.5, -14.6, 'ct'), sp(8, -14.6, 'ct')],
  t: [sp(2, 14.6, 't'), sp(-1.5, 14.6, 't'), sp(-5, 14.6, 't'), sp(5.5, 14.6, 't'), sp(-8, 14.6, 't')],
  extraDm: [sp(-8.2, 0, 'ct'), sp(8.2, 0, 't')],
  zones: [
    { name: 'NORTH STAIRS', minX: -10, maxX: 10, minZ: -17, maxZ: -7 }, { name: 'HELIPAD', minX: -10, maxX: 10, minZ: -7, maxZ: 7 }, { name: 'SOUTH STAIRS', minX: -10, maxX: 10, minZ: 7, maxZ: 17 },
  ],
  routes: [
    route('t', 0, [[2.5, 14.4], [6.2, 12], [5, 7], [3.6, 2], [3, -4]]),
    route('t', 1, [[-3, 14.4], [-5.4, 11.5], [-3, 6], [-3.2, 1], [-3.6, -5]]),
    route('t', 2, [[-7, 14.4], [-9, 6], [-8.8, 0]]), route('t', 3, [[6, 14.4], [8.8, 8], [8.8, 0]]), route('t', 4, [[0, 14.4], [0, 10], [0, 4]]),
    route('ct', 0, [[-2.5, -14.4], [-6.2, -12], [-5, -7], [-3.6, -2], [-3, 4]]),
    route('ct', 1, [[3, -14.4], [5.4, -11.5], [3, -6], [3.2, -1], [3.6, 5]]),
    route('ct', 2, [[7, -14.4], [9, -6], [8.8, 0]]), route('ct', 3, [[-6, -14.4], [-8.8, -8], [-8.8, 0]]),
  ],
  orbit: { r: 22, h: 12 },
  extras: b => {
    const paint = mat(0xf2c230, { roughness: 0.7 }), rail = mat(0xb9c0c6, { metalness: 0.8, roughness: 0.3 });
    // Helipad ring, worn hazard paint
    const flat = (g: THREE.BufferGeometry, x: number, z: number, rz = 0) => { const m = mesh(b, g, paint, x, 0.014, z, false); m.rotation.x = -Math.PI / 2; m.rotation.z = rz; };
    flat(new THREE.RingGeometry(5.9, 6.15, 56), 0, 0); flat(new THREE.PlaneGeometry(0.4, 2.2), -0.9, -3.4); flat(new THREE.PlaneGeometry(0.4, 2.2), 0.9, -3.4); flat(new THREE.PlaneGeometry(1.5, 0.4), 0, -3.4);
    // Handrail on the parapet
    for (const x of [-10, 10]) { const r = mesh(b, new THREE.CylinderGeometry(0.035, 0.035, 34, 8), rail, x, 1.55, 0); r.rotation.x = Math.PI / 2; for (let z = -16; z <= 16; z += 4) mesh(b, new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), rail, x, 1.32, z); }
    for (const z of [-17, 17]) { const r = mesh(b, new THREE.CylinderGeometry(0.035, 0.035, 20, 8), rail, 0, 1.55, z); r.rotation.z = Math.PI / 2; }
    // Cooling fan on the middle unit
    const fan = mesh(b, new THREE.BoxGeometry(1, 0.05, 0.14), mat(0x22262a, { metalness: 0.6 }), 0, 2.38, 0); fan.userData.s2SkipMerge = true;
    // Red obstruction lights
    const red = mat(0xff3020, { emissive: 0xff2010, emissiveIntensity: 2.4 });
    for (const x of [-10, 10]) for (const z of [-17, 17]) mesh(b, new THREE.SphereGeometry(0.12, 12, 8), red, x, 1.75, z, false);
    // City below and around: towers with lit windows
    const face = cityFace();
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      const a = i / 46 * Math.PI * 2 + rnd() * 0.1, r = 52 + rnd() * 60, w = 9 + rnd() * 9, h = 30 + rnd() * 34;
      mesh(b, new THREE.BoxGeometry(w, h, w), face, Math.cos(a) * r, h / 2 - 40 + rnd() * 6, Math.sin(a) * r, false).rotation.y = Math.floor(rnd() * 4) * 0.4;
    }
    const street = mesh(b, new THREE.PlaneGeometry(420, 420), mat(0x2a2832, { roughness: 1 }), 0, -40, 0, false); street.rotation.x = -Math.PI / 2;
    return dt => { fan.rotation.y += dt * 9; };
  },
};

let faceMat: THREE.MeshStandardMaterial | null = null;
function cityFace() {
  if (faceMat) return faceMat;
  const make = (lit: boolean) => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 512;
    const g = c.getContext('2d')!; g.fillStyle = lit ? '#000' : '#4a4658'; g.fillRect(0, 0, 128, 512);
    let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let y = 6; y < 506; y += 14) for (let x = 6; x < 122; x += 14) { const on = rnd() < 0.34; g.fillStyle = lit ? (on ? (rnd() < 0.7 ? '#ffc77a' : '#bcd8ff') : '#000') : '#262a3a'; g.fillRect(x, y, 9, 8); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  return faceMat = new THREE.MeshStandardMaterial({ map: make(false), emissiveMap: make(true), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.6 });
}

export const AQUA_META = metaFor(AQUA);
export const DUEL_META = metaFor(DUEL);
export const buildAqua = (p: PhysicsWorld) => build(AQUA, p);
export const buildDuelDeck = (p: PhysicsWorld) => build(DUEL, p);
