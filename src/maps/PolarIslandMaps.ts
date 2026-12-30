import * as THREE from 'three';
import { texturedMaterial } from '../textures/ProceduralTextures';
import type { PhysicsWorld } from '../engine/Physics';
import { build, C, glow, L, lamp, mat, metaFor, pine, snowfall, sp, tree, W, type MapSpec, type Solid } from './NewMaps';
import { add, at, bar, cube, isTex, paint, palm, patrol, peak, repaint, rockWorld, row, sign, slab, solid, strip, wx, wz } from './BigKit';
import { ISLAND_ROUTES, POLAR_ROUTES } from './BigRoutes';

/** The last two big 8v8 maps of invented places: a polar research base under the aurora and a forgotten tropical island. */

const rock = (x: number, z: number, w: number, d: number, h: number): Solid => W(x, z, w, d, h, 'sandstone');

// ---------------- POLAR LAB ----------------
const UP = 3.4;
const POLAR: MapSpec = {
  meta: {
    id: 'polar', name: 'POLAR LAB', subtitle: 'Aurora · Laboratory · Ice Cave', theme: 'BIG MAP · 8v8', teamSize: 8,
    bounds: { minX: -58, maxX: 58, minZ: -58, maxZ: 58 }, radarScale: 1.15, shadowHalfW: 70, shadowHalfH: 70,
    fogColor: 0x7f98a8, fogDensity: 0.0062, accent: '#5ff0c0',
    atmo: {
      night: true, exposure: 1.05,
      sky: { stops: [[0, '#071328'], [0.28, '#0f2b4a'], [0.44, '#2c6480'], [0.5, '#7fa9ba'], [0.53, '#8fb0c0'], [1, '#8096a8']], stars: 420 },
      sun: { color: 0xfff2e4, intensity: 2.3, pos: [30, 40, 22] }, hemi: { sky: 0xd6e2ea, ground: 0xaeb2b8, intensity: 1.3 },
    },
  },
  floor: { tex: 'snow', tile: 4 }, perimeterTex: 'sandstone', perimeterH: 8, barrierH: 20,
  solids: [
    // Laboratory (site A) with a gallery along its east side
    wz(-28, -20, -20, 7.2, 'metal'), wz(-16, -11.6, -20, 7.2, 'metal'), wz(-11.6, -8.4, -20, UP - 0.3, 'metal'), wz(-8.4, -2, -20, 7.2, 'metal'), wz(2, 4, -20, 7.2, 'metal'),
    wx(-50, -38, -28, 7.2, 'metal'), wx(-34, -20, -28, 7.2, 'metal'), wx(-50, -30, 4, 7.2, 'metal'), wx(-26, -20, 4, 7.2, 'metal'), wz(-28, -14, -50, 7.2, 'metal'), wz(-10, 4, -50, 7.2, 'metal'),
    slab(-25, -12, 9.4, 31.4, UP, 'metal', 'metal'), at(L(-29.6, -11, 0.12, 18.8, 0.95, 'metal'), UP), at(L(-29.6, 2.65, 0.12, 2.1, 0.95, 'metal'), UP), at(L(-29.6, -25.65, 0.12, 4.1, 0.95, 'metal'), UP),
    W(-29.5, -15.4, 0.5, 0.5, UP - 0.3, 'metal'), W(-29.5, -6.4, 0.5, 0.5, UP - 0.3, 'metal'),
    W(-45, -13, 3.4, 3.4, 5.6, 'metal', 'metal'), L(-38, -15.4, 5, 1.1, 1.1, 'metal'), L(-33.6, -8, 1.1, 4, 1.1, 'metal'), W(-44.6, -23.4, 6, 1, 2.1, 'metal', 'metal'), L(-45.6, -1.4, 4.4, 1.1, 1.1, 'metal'), C(-47.6, -6, 1.2), C(-32, -17.6, 1.2),
    at(L(-24.4, -17, 1.1, 3, 1.1, 'metal'), UP), at(C(-22.4, -4.4, 1.2), UP), at(L(-25.6, -25.6, 3, 1.1, 1.1, 'metal'), UP),
    // Skywalk from the gallery to a ledge inside the cave
    slab(-1, -10, 38.2, 3.3, UP, 'metal', 'metal'), at(L(-1, -11.6, 38, 0.12, 0.95, 'metal'), UP), at(L(-1, -8.4, 38, 0.12, 0.95, 'metal'), UP),
    W(-9, -10, 1.2, 1.2, UP - 0.3, 'metal', 'metal'), W(7, -10, 1.2, 1.2, UP - 0.3, 'metal', 'metal'),
    // Ice cave (site B): thick ice walls, five ways in
    rock(19.5, -28, 3, 8, 7), rock(19.5, -15.35, 3, 7.3, 7), rock(19.5, -10, 3, 3.4, UP - 0.3), rock(19.5, -6.15, 3, 4.5, 7), rock(19.5, 1.05, 3, 1.9, 7),
    rock(27, -30.5, 12, 3, 7), rock(45, -30.5, 14, 3, 7), rock(28.5, 0.5, 15, 3, 7), rock(46.5, 0.5, 11, 3, 7), rock(50.5, -23.5, 3, 11, 7), rock(50.5, -6.9, 3, 11.8, 7),
    slab(19.5, -10, 3.2, 3.3, UP, 'metal', 'metal'), slab(23.4, -10, 4.8, 9, UP, 'metal', 'metal'),
    at(L(25.7, -8.5, 0.12, 6, 0.95, 'metal'), UP), at(L(23.4, -5.6, 4.8, 0.12, 0.95, 'metal'), UP), at(L(23.4, -14.4, 4.8, 0.12, 0.95, 'metal'), UP),
    W(45, -21.5, 3, 5.6, 2.8, 'metal', 'metal'), L(35.4, -5.4, 4, 1.4, 1.2, 'sandstone'), L(45.2, -7.4, 1.5, 4, 1.2, 'sandstone'), C(32.4, -22.6, 1.3), C(39.6, -17.4, 1.2), rock(28.6, -23.6, 2.4, 2.4, 7),
    // Greenhouse between the CT side and the middle
    wz(-40, -28, -7, 3.4, 'plaster', 0, 0.3), wz(-40, -28, 7, 3.4, 'plaster', 0, 0.3), wx(-7, -2, -40, 3.4, 'plaster', 0, 0.3), wx(2, 7, -40, 3.4, 'plaster', 0, 0.3), wx(-7, -2, -28, 3.4, 'plaster', 0, 0.3), wx(2, 7, -28, 3.4, 'plaster', 0, 0.3),
    L(-4.6, -34, 1.3, 8, 1, 'planks'), L(4.6, -34, 1.3, 8, 1, 'planks'), L(0.4, -34, 1.3, 4, 1, 'planks'),
    // Radar house in the middle, ice outcrops, cabins of the camp
    W(0, 14, 9, 9, 5, 'metal', 'metal'), rock(13, -26, 5, 5, 4.5), rock(-13, 24, 7, 6, 5), rock(16, 23, 6, 7, 5.5), rock(-36, -41, 8, 6, 5), rock(35, -43, 9, 6, 6), rock(0, 36, 8, 5, 5), rock(-13.5, -25, 3.6, 5, 4),
    W(-40, 24, 14, 6, 4, 'metal', 'metal'), W(-45, 41, 6, 11, 4, 'metal', 'metal'), W(40, 24, 14, 6, 4, 'metal', 'metal'), W(45, 42, 6, 10, 4, 'metal', 'metal'), W(20, 39, 6, 6, 4.4, 'metal', 'metal'), W(-48, -45, 9, 6, 4, 'metal', 'metal'), W(50, -48, 8, 6, 4, 'metal', 'metal'),
    L(-54.6, -20, 1.4, 3, 1.3, 'crate'), C(-53.4, 8, 1.3), C(55.4, -26, 1.3), L(54.8, 2, 3, 1.4, 1.2, 'sandstone'), L(-14, -2.6, 3, 1.2, 1.2, 'crate'), L(-4, -18, 4, 1.4, 1.2, 'sandstone'), C(13, -14.6, 1.2), C(-10, 5, 1.2), L(26, 9, 3, 1.4, 1.2, 'sandstone'), L(-34, 12, 3, 1.4, 1.2, 'crate'), C(-22, -36, 1.3), C(8, 44, 1.2), L(-10, 42, 4, 1.4, 1.2, 'sandstone'), L(10, -45, 4, 1.4, 1.2, 'sandstone'), L(46, 12, 1.4, 3.4, 1.2, 'crate'),
  ],
  stairs: [
    [-37.9, 0, '+x', 3, 8.2, 0, UP, 'metal', 'metal', true], [-37.9, -22, '+x', 3, 8.2, 0, UP, 'metal', 'metal', true], [34, -13, '-x', 2.8, 8.2, 0, UP, 'metal', 'metal', true],
  ],
  sites: [{ id: 'A', x: -39, z: -9 }, { id: 'B', x: 40, z: -11 }],
  navPaths: [
    [[-39.2, 0], [-37, 0], [-34.6, 0], [-32, 0], [-29.8, 0], [-27, 0], [-25, -4], [-23, -10], [-20, -10], [-15, -10], [-8, -10], [0, -10], [8, -10], [14, -10], [19.5, -10], [23, -10]],
    [[-39.2, -22], [-37, -22], [-34.6, -22], [-32, -22], [-29.8, -22], [-27, -22], [-26, -14], [-23, -10]],
    [[35.2, -13], [33, -13], [30.6, -13], [28, -13], [25.8, -13], [23.6, -12.6], [23, -10], [23, -7.4]],
  ],
  ct: row('ct', -54, [0, 4, -4, 8, -8, 12, -14, 16]), t: row('t', 54, [0, -4, 4, -8, 8, -14, 12, -18]),
  extraDm: [sp(-54, 40, 't'), sp(53, 34, 't'), sp(-16, -32, 'ct'), sp(36, 10, 't'), sp(-55, -36, 'ct')],
  zones: [
    { name: 'A LABORATORY', minX: -50, maxX: -20, minZ: -28, maxZ: 4 }, { name: 'B ICE CAVE', minX: 18, maxX: 52, minZ: -32, maxZ: 2 }, { name: 'GREENHOUSE', minX: -7, maxX: 7, minZ: -40, maxZ: -28 }, { name: 'SKYWALK', minX: -20, maxX: 18, minZ: -28, maxZ: 6 },
    { name: 'RADAR HOUSE', minX: -20, maxX: 24, minZ: 6, maxZ: 30 }, { name: 'WEST ICE PASS', minX: -58, maxX: -50, minZ: -36, maxZ: 18 }, { name: 'EAST ICE PASS', minX: 52, maxX: 58, minZ: -36, maxZ: 18 }, { name: 'CT AIRFIELD', minX: -58, maxX: 58, minZ: -58, maxZ: -28 }, { name: 'T BASE CAMP', minX: -58, maxX: 58, minZ: 2, maxZ: 58 },
  ],
  routes: POLAR_ROUTES.map(([t, v, p]) => patrol(t, v, p)),
  orbit: { r: 68, h: 46 },
  extras: b => {
    const steel = mat(0x59656f, { metalness: 0.6, roughness: 0.45 }), dark = mat(0x1c252d, { roughness: 0.6, metalness: 0.4 }), white = mat(0xe2e9ee, { roughness: 0.55 }), orange = mat(0xe0662a, { roughness: 0.6 }), snow = mat(0xf0f6fb, { roughness: 0.95 });
    const lit = (c: number, i = 2.2) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
    const TEAL = 0x3fffc4, BLUE = 0x55c8ff, AMBER = 0xffb050, PINK = 0xff6ad0;
    // Clean panels on the laboratory, orange cabins, frosted greenhouse
    const inLab = (o: THREE.Mesh) => o.position.x > -50.6 && o.position.x < -19.6 && o.position.z > -28.6 && o.position.z < 4.6;
    repaint(b, mat(0xc9d6de, { roughness: 0.6 }), o => isTex(o, 'metal') && inLab(o) && (o.geometry as THREE.BoxGeometry).parameters.height > 4.5);
    repaint(b, mat(0x8794a0, { metalness: 0.35, roughness: 0.5 }), o => isTex(o, 'metal') && o.position.x < 27 && o.position.z < 5 && (o.geometry as THREE.BoxGeometry).parameters.height !== 4);
    repaint(b, white, o => isTex(o, 'metal') && o.position.z > 10 && (o.geometry as THREE.BoxGeometry).parameters.height > 4.1);
    repaint(b, orange, o => isTex(o, 'metal') && Math.abs((o.geometry as THREE.BoxGeometry).parameters.height - 4) < 0.01);
    repaint(b, mat(0xe6f4f0, { roughness: 0.25, emissive: 0xb070c0, emissiveIntensity: 0.22 }), o => isTex(o, 'plaster'));
    // Ice walls
    const { rocky, blocks, finish } = rockWorld(b, 'snow', [0xa9c8da, 0xc6dce6, 0x9dbfd4, 0xd8e8ee, 0xb2cfde, 0xe4eff3], 0xffffff, 1.02, 0.92);
    blocks();
    let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 24; i++) { const side = i % 4, t = -62 + Math.floor(i / 4) * 24 + rnd() * 6, h = 11 + rnd() * 13, k = 72 + rnd() * 5, w = 22 + rnd() * 6; rocky(side < 2 ? (side ? k : -k) : t, h / 2 - 1, side < 2 ? t : (side === 2 ? k : -k), side < 2 ? 18 : w, h, side < 2 ? w : 18, 1.7, 3.4); }
    finish();
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = 170 + rnd() * 30, h = 40 + rnd() * 46; peak(b, Math.cos(a) * r, Math.sin(a) * r, 36 + rnd() * 18, h, 0xc8d6e2, i); }
    const plain = add(b, new THREE.RingGeometry(58, 330, 40), snow, 0, -0.12, 0, false); plain.rotation.x = -Math.PI / 2;
    // Aurora: tall soft curtains far away
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const g = cv.getContext('2d')!;
    for (let x = 0; x < 1024; x += 2) { const u = x / 1024 * Math.PI * 2, v = 0.42 + 0.3 * Math.sin(u * 3) + 0.2 * Math.sin(u * 11 + 1) + 0.12 * Math.sin(u * 37), q = g.createLinearGradient(0, 0, 0, 128); if (v <= 0) continue; q.addColorStop(0, 'rgba(120,80,255,0)'); q.addColorStop(0.35, `rgba(110,110,255,${v * 0.35})`); q.addColorStop(0.72, `rgba(60,255,170,${Math.min(1, v)})`); q.addColorStop(0.9, `rgba(90,255,200,${v * 0.7})`); q.addColorStop(1, 'rgba(60,255,170,0)'); g.fillStyle = q; g.fillRect(x, 0, 2, 128); }
    const at0 = new THREE.CanvasTexture(cv); at0.colorSpace = THREE.SRGBColorSpace; at0.wrapS = THREE.RepeatWrapping;
    const curtains = [[210, 120, 70, 0.75], [190, 96, 50, 0.5]].map(([r, y, h, o], i) => {
      const t = at0.clone(); t.offset.x = i * 0.37; const geo = new THREE.CylinderGeometry(r, r * 0.94, h, 96, 1, true), p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), q = 1 + 0.12 * Math.sin(a * 5 + i * 2) + 0.05 * Math.sin(a * 13); p.setX(k, p.getX(k) * q); p.setZ(k, p.getZ(k) * q); }
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.position.y = y; m.userData.s2SkipMerge = true; b.group.add(m); return t;
    });
    // Laboratory: lintels, roof, floor, lights, containment tank, glass tubes, screens
    for (const [x, z, w, d] of [[-20, -18, 0.6, 4], [-20, 0, 0.6, 4], [-36, -28, 4, 0.6], [-28, 4, 4, 0.6], [-50, -12, 0.6, 4]]) { { b.block(x, 5.15, z, w, 4.1, d, 'metal', 'metal', 'ignore'); repaint(b, mat(0xc9d6de, { roughness: 0.6 }), o => isTex(o, 'metal') && inLab(o) && Math.abs(o.position.y - 5.15) < 0.01); } cube(b, w + 0.1, 0.12, d + 0.1, lit(TEAL, 1.4), x, 3.04, z, false); }
    b.block(-20, 6.65, -10, 0.6, 1.1, 3.2, 'metal', 'metal', 'ignore'); b.roof(-35, 7.2, -12, 31, 33, 0.35, 'metal'); repaint(b, mat(0xa9b5be, { roughness: 0.7 }), o => isTex(o, 'metal') && inLab(o) && o.position.y > 6.9);
    cube(b, 29.4, 0.02, 31.4, mat(0x8d9aa4, { roughness: 0.55 }), -35, 0.012, -12, false); cube(b, 9.3, 0.02, 31.3, mat(0x74838e, { roughness: 0.7 }), -25, UP + 0.012, -12, false);
    for (let x = -46; x < -30; x += 6) for (let z = -24; z < 4; z += 7) strip(b, x, 7, z, 0.35, 3); for (let z = -24; z < 4; z += 7) { strip(b, -25, 7, z, 2.6, 0.3); strip(b, -25, UP - 0.36, z, 2.6, 0.2); }
    for (let z = -26; z < 4; z += 6) cube(b, 29, 0.3, 0.25, steel, -35, 6.95, z);
    const core = add(b, new THREE.CylinderGeometry(1.45, 1.45, 4.4, 28), mat(0x7fffe0, { emissive: 0x2fe8b8, emissiveIntensity: 0.85, roughness: 0.1 }), -45, 3, -13);
    b.group.children.filter(o => (o as THREE.Mesh).isMesh && o !== core && Math.abs(o.position.x + 45) < 0.01 && Math.abs(o.position.z + 13) < 0.01).forEach(o => b.group.remove(o));
    for (const y of [0.4, 5.4]) add(b, new THREE.CylinderGeometry(1.95, 1.95, 0.8, 28), steel, -45, y, -13); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(b, new THREE.CylinderGeometry(0.09, 0.09, 4.4, 8), dark, -45 + Math.cos(a) * 1.62, 3, -13 + Math.sin(a) * 1.62); }
    glow(b, -45, 3, -13, TEAL, 8).material.opacity = 0.35;
    for (let i = 0; i < 4; i++) { const x = -46.7 + i * 1.4; cube(b, 1.1, 1.3, 0.05, lit([BLUE, TEAL, BLUE, AMBER][i], 0.9), x, 1.35, -22.87, false); }
    for (const [x, z, r] of [[-39.4, -15.4, 0], [-37.6, -15.4, 0], [-33.6, -9, 1], [-33.6, -7, 1], [-46.8, -1.4, 0], [-44.6, -1.4, 0]] as const) { const q = cube(b, 0.9, 0.5, 0.06, lit(BLUE, 0.9), x, 1.42, z, false); q.rotation.y = r * Math.PI / 2; const f = cube(b, 0.98, 0.58, 0.05, dark, x - (r ? 0.05 : 0), 1.42, z - (r ? 0 : 0.05), false); f.rotation.y = r * Math.PI / 2; }
    sign(b, 'POLAR LAB', -28, 5.2, 4.34, 9, 1.4, 0, '#123240', '#8ffce0'); sign(b, 'A', -19.66, 3.8, 0, 1.4, 1.2, Math.PI / 2, '#a8601a'); sign(b, 'B', 38.5, 4.6, 2.5, 1.5, 1.3, 0, '#1b4f78');
    // Skywalk hoops; the cabins sit on legs with lit windows and snow on the roof
    for (let x = -18.4; x < 18; x += 3.06) { const o = add(b, new THREE.TorusGeometry(1.75, 0.07, 6, 18, Math.PI), white, x, UP + 1.0, -10); o.rotation.y = Math.PI / 2; for (const e of [-1.7, 1.7]) cube(b, 0.12, 1.1, 0.12, white, x, UP + 0.5, -10 + e); } for (const z of [-11.72, -8.28]) cube(b, 38, 0.06, 0.05, lit(TEAL, 1.8), -1, UP - 0.1, z, false); bar(b, [-20, UP + 2.75, -10], [18, UP + 2.75, -10], 0.06, white);
    for (const [x, z, w, d, h] of [[-40, 24, 14, 6, 4], [-45, 41, 6, 11, 4], [40, 24, 14, 6, 4], [45, 42, 6, 10, 4], [-48, -45, 9, 6, 4], [50, -48, 8, 6, 4], [20, 39, 6, 6, 4.4], [0, 14, 9, 9, 5]]) {
      cube(b, w + 0.5, 0.35, d + 0.5, snow, x, h + 0.16, z); cube(b, w + 0.1, 0.5, d + 0.1, dark, x, 0.25, z, false);
      for (const e of [-1, 1]) { for (let k = -w / 2 + 1.6; k < w / 2 - 0.8; k += 2.6) { cube(b, 1.1, 0.8, 0.06, lit(0xffdca0, 1), x + k, 2.2, z + e * (d / 2 + 0.03), false); cube(b, 1.3, 0.1, 0.12, white, x + k, 1.75, z + e * (d / 2 + 0.05), false); } for (let k = -d / 2 + 1.6; k < d / 2 - 0.8; k += 2.6) cube(b, 0.06, 0.8, 1.1, lit(0xffdca0, 1), x + e * (w / 2 + 0.03), 2.2, z + k, false); }
    }
    // Radar ball that sits on the middle house, mast with a red lamp
    add(b, new THREE.CylinderGeometry(2.4, 2.8, 1.2, 20), steel, 0, 5.9, 14); add(b, new THREE.IcosahedronGeometry(4.1, 2), mat(0xf0f5f8, { flatShading: true, roughness: 0.5 }), 0, 9.6, 14);
    for (const [x, z, h] of [[-22, -33, 15], [30, 40, 17]]) { for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; bar(b, [x + Math.cos(a) * 0.9, 0, z + Math.sin(a) * 0.9], [x, h, z], 0.06, orange); } for (let y = 1.6; y < h - 1; y += 1.8) add(b, new THREE.TorusGeometry(0.9 * (1 - y / h) + 0.05, 0.035, 4, 3), white, x, y, z, false).rotation.x = Math.PI / 2; solid(b, x, 1.5, z, 1.3, 3, 1.3); glow(b, x, h, z, 0xff4040, 2.4); }
    // Ice cave: roof, crystals, drill, lamps
    b.roof(35, 7, -15, 34.4, 34.4, 0.6, 'snow'); const crystal = mat(0x8fe4ff, { emissive: 0x2fa8e8, emissiveIntensity: 0.9, roughness: 0.1, flatShading: true });
    for (const [x, z, y, d] of [[22.6, -27.4, 0, 1], [47.6, -27.4, 0, 1], [47.8, -2.4, 0, 1], [30.4, -26, 0, 1], [26, -20, 7, -1], [38, -25, 7, -1], [44, -13, 7, -1], [33, -6, 7, -1], [36, -16, 7, -1], [47, -20, 7, -1]]) for (let i = 0; i < 5; i++) { const h = 0.8 + rnd() * 1.5, o = add(b, new THREE.ConeGeometry(0.16 + rnd() * 0.2, h, 6), crystal, x + (rnd() - 0.5) * 1.7, y + d * h * 0.45, z + (rnd() - 0.5) * 1.7, false); o.rotation.set((d < 0 ? Math.PI : 0) + (rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7); }
    for (const [x, y, z, c, i] of [[40, 5, -10, 0x6fd8ff, 60], [28, 4.6, -20, 0x9fb8ff, 45], [-40, 5.4, -10, 0xc8fff0, 55], [0, 2.8, -34, 0xff9ae0, 28]] as const) { const l = new THREE.PointLight(c, i, 24, 1.5); l.position.set(x, y, z); b.group.add(l); }
    const bit = new THREE.Group(); bit.add(new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.6, 8), steel)); for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(0.2 + i * 0.13, 0.05, 5, 14), dark); o.rotation.x = Math.PI / 2 + 0.2; o.position.y = 0.9 - i * 0.45; bit.add(o); } bit.position.set(45, 1.5, -26); bit.rotation.x = -Math.PI / 2; b.group.add(bit); cube(b, 3.1, 0.3, 5.7, orange, 45, 2.95, -21.5); cube(b, 2.2, 0.9, 0.06, lit(0xffdca0, 1), 45, 2, -18.68, false);
    // Greenhouse: roof ribs, plants under pink light
    for (let z = -40; z <= -28; z += 2) { bar(b, [-7, 3.4, z], [0, 5.2, z], 0.06, white); bar(b, [7, 3.4, z], [0, 5.2, z], 0.06, white); } for (const [x, y] of [[-7, 3.4], [0, 5.2], [7, 3.4], [-3.5, 4.3], [3.5, 4.3]]) bar(b, [x, y, -40], [x, y, -28], 0.06, white);
    for (const [x, w, y] of [[-4.6, 8, 1], [4.6, 8, 1], [0.4, 4, 1]]) { cube(b, 0.2, 0.06, w, lit(PINK, 2), x, 3, -34, false); for (let k = -w / 2 + 0.4; k < w / 2; k += 0.55) for (const e of [-0.32, 0.32]) { const o = add(b, new THREE.DodecahedronGeometry(0.2 + rnd() * 0.12), mat([0x4fa04a, 0x74b84c, 0x3c8a58][Math.floor(rnd() * 3)], { flatShading: true }), x + e, y + 0.16, -34 + k, false); o.rotation.y = k; } }
    // Snowcats, helicopter, sledges with fuel drums, pines, lamps, flags on the route
    const cat = (x: number, z: number, r: 0 | 1) => { const p = (w: number, h: number, d: number, m: THREE.Material, X: number, y: number, Z: number) => r ? cube(b, d, h, w, m, x + Z, y, z + X) : cube(b, w, h, d, m, x + X, y, z + Z); for (const e of [-1, 1]) { p(4.6, 0.8, 0.7, dark, 0, 0.45, e * 0.95); for (let k = -1.8; k < 2; k += 0.9) p(0.5, 0.5, 0.74, steel, k, 0.45, e * 0.95); } p(4, 0.8, 1.7, orange, 0, 1.15, 0); p(1.9, 1.15, 1.6, orange, 0.8, 2, 0); p(1.95, 0.6, 1.4, dark, 0.82, 2.15, 0); p(1.4, 0.6, 1.64, dark, 0.8, 2.15, 0); p(0.2, 0.7, 2.7, steel, 2.6, 0.5, 0); p(0.06, 0.2, 0.3, lit(0xfff0c8), 2.02, 1.3, 0.5); p(0.06, 0.2, 0.3, lit(0xfff0c8), 2.02, 1.3, -0.5); solid(b, x, 1.25, z, r ? 2.6 : 5, 2.5, r ? 5 : 2.6); };
    cat(9, 1, 0); cat(-22, 16, 1); cat(30, 15, 0); cat(-28, -34, 0);
    const hx = 20, hz = -42; add(b, new THREE.CapsuleGeometry(1.25, 2.6, 8, 18), white, hx, 1.75, hz).rotation.x = Math.PI / 2; cube(b, 2.3, 0.75, 1, dark, hx, 2.1, hz + 1.9); bar(b, [hx, 2.1, hz - 2], [hx, 2.6, hz - 7], 0.24, orange); cube(b, 0.12, 1.5, 0.8, orange, hx, 3.1, hz - 7); for (const e of [-1, 1]) { bar(b, [hx + e, 0.15, hz - 2], [hx + e, 0.15, hz + 2.2], 0.07, steel); for (const q of [-1, 1]) bar(b, [hx + e, 0.15, hz + q], [hx + e * 0.6, 1, hz + q], 0.05, steel); } add(b, new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8), steel, hx, 3.3, hz); for (const r of [0.5, 0.5 + Math.PI / 2]) cube(b, 0.24, 0.05, 9.4, dark, hx, 3.7, hz).rotation.y = r; solid(b, hx, 1.5, hz - 0.4, 2.5, 3, 5.4);
    { const o = add(b, new THREE.RingGeometry(4.6, 5, 40), mat(0xe0662a, { roughness: 0.9 }), hx, 0.03, hz, false); o.rotation.x = -Math.PI / 2; }
    for (const [x, z] of [[-24, 40], [-18, 40]]) { const o = add(b, new THREE.CylinderGeometry(1.5, 1.5, 4.8, 20), white, x, 1.9, z); o.rotation.x = Math.PI / 2; cube(b, 3.04, 0.3, 0.6, orange, x, 1.9, z); for (const e of [-1.4, 1.4]) cube(b, 2.4, 0.9, 0.3, steel, x, 0.45, z + e); solid(b, x, 1.7, z, 3, 3.4, 4.8); }
    for (const [x, z] of [[4, -20], [-33, 34], [33, 34], [-44, -36], [42, -36], [-52, 24]]) { for (const [dx, dz] of [[0, 0], [0.7, 0.1], [0.3, 0.65]]) add(b, new THREE.CylinderGeometry(0.31, 0.31, 0.92, 16), dx ? orange : mat(0x2a6f9a, { roughness: 0.6 }), x + dx, 0.46, z + dz); solid(b, x + 0.33, 0.46, z + 0.25, 1.35, 0.92, 1.3); }
    for (const [x, z, h] of [[-54, 52, 7], [-30, 51, 6], [34, 52, 6.6], [54, 50, 7.4], [-55, -52, 7], [40, -54, 6.4], [-34, -53, 6], [26, 31, 5.6], [-28, 30, 6]]) pine(b, x, z, h, true);
    for (const [x, z] of [[-17, -22], [15, 8], [-32, 9], [32, 7], [-12, 32], [12, 32], [-14, -42], [28, -36]]) lamp(b, x, z, 5, 0xd8f4ff);
    for (let i = 0; i < 9; i++) { const x = -24 + i * 6, z = 47.5 + Math.sin(i) * 1.2; cube(b, 0.05, 1.5, 0.05, dark, x, 0.75, z, false); cube(b, 0.4, 0.25, 0.03, orange, x + 0.2, 1.35, z, false); }
    const fall = snowfall(b);
    return (dt, time, cam) => { fall(dt, time, cam); curtains.forEach((t, i) => { t.offset.x += dt * (i ? -0.0035 : 0.005); }); core.scale.setScalar(1 + Math.sin(time * 2.2) * 0.008); bit.rotation.y = time * 0.5; };
  },
};

// ---------------- LOST ISLAND ----------------
const TOP = 3.9, PIER = 1;
const deck = (x: number, z: number, w: number, d: number): Solid => ({ x, z, w, d, h: PIER, tex: 'planks', kind: 'elevated', surface: 'wood' });
const hutX = (a: number, e: number, z: number): Solid => at(wx(a, e, z, 2.6, 'planks', 0, 0.25), PIER), hutZ = (a: number, e: number, x: number): Solid => at(wz(a, e, x, 2.6, 'planks', 0, 0.25), PIER);
const ISLAND: MapSpec = {
  meta: {
    id: 'island', name: 'LOST ISLAND', subtitle: 'Lighthouse · Old Bunker · Stilt Village', theme: 'BIG MAP · 8v8', teamSize: 8,
    bounds: { minX: -60, maxX: 60, minZ: -58, maxZ: 58 }, radarScale: 1.15, shadowHalfW: 72, shadowHalfH: 70,
    fogColor: 0xbfdfea, fogDensity: 0.0034, accent: '#ffcf4a',
    atmo: { sun: { color: 0xfff0d0, intensity: 3.0, pos: [30, 46, 24] }, hemi: { sky: 0xcfeaff, ground: 0x9a9468, intensity: 1.0 } },
  },
  floor: { tex: 'sandFloor', tile: 4 }, perimeterTex: 'sandstone', perimeterH: 2.6, barrierH: 20,
  solids: [
    // Old bunker (site A) with a roof you can hold
    wz(-26, -20, -22, 3.6, 'concrete'), wz(-16, -7, -22, 3.6, 'concrete'), wz(-3, 0, -22, 3.6, 'concrete'), wz(-26, -14, -48, 3.6, 'concrete'), wz(-10, 0, -48, 3.6, 'concrete'),
    wx(-48, -38, -26, 3.6, 'concrete'), wx(-34, -22, -26, 3.6, 'concrete'), wx(-48, -44, 0, 3.6, 'concrete'), wx(-40, -22, 0, 3.6, 'concrete'), slab(-35, -13, 26.6, 26.6, TOP, 'concrete'),
    ...([[-43, 0.15, 10.8, 0.3], [-28.1, 0.15, 12.6, 0.3], [-39, -26.15, 18.6, 0.3], [-24, -26.15, 4.6, 0.3], [-48.15, -13, 0.3, 26], [-21.85, -15.8, 0.3, 20.8], [-21.85, -1.3, 0.3, 2.6]] as const).map(([x, z, w, d]) => at(L(x, z, w, d, 0.95, 'concrete'), TOP)),
    W(-43.4, -20, 3, 4.4, 2.2, 'metal', 'metal'), L(-36, -17.6, 4, 1.1, 1.1, 'crate'), L(-28.6, -10.6, 1.1, 4, 1.1, 'concrete'), W(-41, -6.4, 0.8, 0.8, 3.6, 'concrete'), W(-29, -20, 0.8, 0.8, 3.6, 'concrete'), C(-32, -4.6, 1.2), C(-45.4, -7, 1.2),
    at(W(-42, -19, 3, 3, 2.2, 'concrete'), TOP), at(L(-31, -14, 4, 1.4, 1.2, 'concrete'), TOP), at(C(-26, -8.4, 1.2), TOP), at(C(-40, -6, 1.2), TOP),
    // Lighthouse hill, joined to the bunker roof by a plank bridge
    { x: 0, z: 1, w: 16, d: 18, h: TOP, tex: 'sandstone', kind: 'elevated', surface: 'stone' }, W(0, 2, 4, 4, 17 + TOP, 'plaster'), slab(-15, -4, 14.2, 2.6, TOP, 'planks', 'wood'), at(L(-15, -5.26, 13.8, 0.08, 0.95, 'planks'), TOP), at(L(-15, -2.74, 13.8, 0.08, 0.95, 'planks'), TOP),
    at(L(5.2, -5, 2.6, 1.4, 1.2, 'sandstone'), TOP), at(C(-5.6, 5.6, 1.2), TOP), at(C(5.6, 3, 1.1), TOP),
    // Stilt village in the lagoon (site B)
    deck(34, -14, 14, 14), deck(21.5, -14, 11, 6), deck(34, -26.5, 6, 11), deck(34, -1.5, 6, 11), deck(47, -14, 12, 10),
    hutZ(-18.7, -15.7, 42.2), hutZ(-12.3, -9.3, 42.2), hutZ(-18.7, -15.7, 52.4), hutZ(-12.3, -9.3, 52.4), hutX(42.2, 52.4, -18.7), hutX(42.2, 52.4, -9.3), hutZ(-30.4, -23, 31.2), hutZ(-30.4, -23, 36.8),
    at(L(29.6, -10.4, 3, 1.2, 1.2, 'crate'), PIER), at(C(38.6, -18.4, 1.3), PIER), at(L(38.6, -10.2, 1.2, 3, 1.1, 'crate'), PIER), at(C(29, -18.6, 1.2), PIER), at(L(47, -16.6, 3, 1.1, 1, 'crate'), PIER), at(C(32.2, -0.6, 1.1), PIER), at(C(22, -16, 1.1), PIER),
    // Rocks, huts of the two camps, cover
    rock(-14, -23, 6, 5, 4.5), rock(10, -30, 7, 6, 5), rock(-13, 24, 7, 6, 5), rock(13, 27, 7, 6, 5), rock(-54, 21, 6, 7, 5), rock(45, 19, 8, 6, 5), rock(-34, 19, 7, 5, 4.4), rock(-54, -34, 6, 6, 5), rock(20, -36, 4, 5, 4),
    W(-32, 33, 8, 6, 3.6, 'planks', 'wood'), W(30, 34, 8, 6, 3.6, 'planks', 'wood'), W(49, 40, 8, 7, 3.6, 'planks', 'wood'), W(-47, 44, 8, 7, 3.6, 'planks', 'wood'), W(3, 38, 6, 5, 3.4, 'planks', 'wood'), W(-20, -43, 9, 6, 4, 'concrete'), W(23, -46, 8, 5, 3.6, 'planks', 'wood'), W(47, -44, 8, 7, 3.6, 'planks', 'wood'), W(-46, -45, 8, 6, 3.6, 'planks', 'wood'),
    L(-16, 6, 3, 1.4, 1.2, 'sandstone'), C(-20, 13, 1.3), L(12.4, -21, 1.4, 3, 1.2, 'sandstone'), C(-17, -13.6, 1.3), L(-55, -4, 1.4, 3, 1.2, 'crate'), L(-28, 13, 3, 1.4, 1.2, 'crate'), C(3, -24, 1.3), L(-2, -38, 4, 1.4, 1.2, 'sandstone'), C(6, 45, 1.2), L(-18, 43, 4, 1.4, 1.2, 'sandstone'), L(20, 44, 1.4, 3, 1.2, 'crate'), C(57, 14, 1.2), C(56, -30, 1.3), C(-35, -36, 1.3),
  ],
  stairs: [
    [-36, 8.5, '-z', 3, 8.2, 0, TOP, 'concrete', 'stone', true], [-28, -34.5, '+z', 3, 8.2, 0, TOP, 'concrete', 'stone', true],
    [16.2, 7, '-x', 3.2, 8.2, 0, TOP, 'sandstone', 'stone', true], [-4, 18.2, '-z', 3.2, 8.2, 0, TOP, 'sandstone', 'stone', true], [4, -16.2, '+z', 3.2, 8.2, 0, TOP, 'sandstone', 'stone', true],
    [13.4, -14, '+x', 4, 2.6, 0, PIER, 'planks', 'wood', true], [34, -34.6, '+z', 4, 2.6, 0, PIER, 'planks', 'wood', true], [34, 6.6, '-z', 4, 2.6, 0, PIER, 'planks', 'wood', true], [55.6, -14, '-x', 3, 2.6, 0, PIER, 'planks', 'wood', true],
  ],
  sites: [{ id: 'A', x: -35, z: -12 }, { id: 'B', x: 34, z: -14, y: PIER }],
  navPaths: [
    [[-36, 9.8], [-36, 7.4], [-36, 5], [-36, 2.6], [-36, 0], [-36, -3], [-34, -9], [-26, -4], [-22, -4], [-15, -4], [-8, -4], [-5, -4], [0, -5], [4, -6.4]],
    [[-28, -35.8], [-28, -33.4], [-28, -31], [-28, -28.6], [-28, -26], [-28, -22], [-34, -9]], [[17.4, 7], [15, 7], [12.6, 7], [10, 7], [7.4, 7], [4, 6.6], [-4, 7.6]],
    [[-4, 19.4], [-4, 17], [-4, 14.6], [-4, 12], [-4, 9.4], [-4, 7.6], [-6, 0], [-5, -4]], [[4, -17.4], [4, -15], [4, -12.6], [4, -10], [4, -7.4], [4, -6.4], [0, -5]],
    [[12.4, -14], [14.7, -14], [17, -13], [22, -13], [27, -13], [31, -14], [34, -14]], [[34, -35.8], [34, -33.3], [34, -31], [34, -26], [34, -20], [34, -14]], [[34, 7.8], [34, 5.3], [34, 3], [34, -2], [34, -8], [34, -14]], [[57, -14], [54.3, -14], [52, -14], [47, -14], [42, -14], [38, -14], [34, -14]],
  ],
  ct: row('ct', -54, [0, 4, -4, 8, -8, 12, -12, 16]), t: row('t', 54, [0, -4, 4, -8, 8, -12, 12, -16]),
  extraDm: [sp(-56, 34, 't'), sp(57, 24, 't'), sp(-8, -32, 'ct'), sp(24, 12, 't'), sp(57, -46, 'ct')],
  zones: [
    { name: 'A OLD BUNKER', minX: -48, maxX: -22, minZ: -26, maxZ: 0 }, { name: 'B STILT VILLAGE', minX: 26, maxX: 54, minZ: -33, maxZ: 5 }, { name: 'LAGOON', minX: 13, maxX: 60, minZ: -33, maxZ: 6 }, { name: 'LIGHTHOUSE HILL', minX: -9, maxX: 9, minZ: -9, maxZ: 11 },
    { name: 'JUNGLE PATH', minX: -22, maxX: 13, minZ: -33, maxZ: 20 }, { name: 'WEST BEACH', minX: -60, maxX: -48, minZ: -36, maxZ: 28 }, { name: 'CT LANDING', minX: -60, maxX: 60, minZ: -58, maxZ: -26 }, { name: 'T SURVIVOR CAMP', minX: -60, maxX: 60, minZ: 0, maxZ: 58 },
  ],
  routes: ISLAND_ROUTES.map(([t, v, p]) => patrol(t, v, p)),
  orbit: { r: 74, h: 46 },
  extras: b => {
    const timber = mat(0x6f5236, { roughness: 0.92 }), pale = mat(0xa8885a, { roughness: 0.92 }), rope = mat(0xc4a878, { roughness: 1 }), iron = mat(0x5a5550, { metalness: 0.6, roughness: 0.55 }), dark = mat(0x191d1c, { roughness: 1 }), white = mat(0xf2ede0, { roughness: 0.7 }), red = mat(0xc23a2c, { roughness: 0.65 }), thatch = mat(0xb99a58, { roughness: 1, flatShading: true }), lit = mat(0xffe0a0, { emissive: 0xffc060, emissiveIntensity: 2 });
    let s = 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    // Hill, rocks and shore cliffs
    const { blocks, finish } = rockWorld(b, 'sandFloor', [0x8b97a8, 0xa4aebb, 0x78859a, 0xb2b8c0, 0x8f9bab], 0x5fae3c, 1.2, 0.85);
    blocks(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.2, r = 150 + rnd() * 100, h = 14 + rnd() * 30; peak(b, Math.cos(a) * r, Math.sin(a) * r, 16 + rnd() * 22, h, i % 3 ? 0x5f8a52 : 0x8a8f7c, i); } finish();
    // Grass under the trees, laid as uneven patches on the sand
    const grass = texturedMaterial('grass', 1, 1, 1, { polygonOffset: true, polygonOffsetFactor: -1 });
    const patch = (x: number, z: number, rx: number, rz: number, y = 0.02) => { const geo = new THREE.CircleGeometry(1, 40), p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = i ? 1 + 0.12 * Math.sin(a * 5 + x) + 0.07 * Math.sin(a * 11 + z) : 0; p.setXY(i, p.getX(i) * rx * k, p.getY(i) * rz * k); u.setXY(i, p.getX(i) / 4, p.getY(i) / 4); } const m = add(b, geo, grass, x, y, z, false); m.rotation.x = -Math.PI / 2; };
    for (const [x, z, rx, rz] of [[-15, 2, 9, 26], [-34, 14, 20, 11], [0, 24, 18, 12], [2, -26, 16, 12], [-34, -36, 22, 8], [30, 24, 20, 9], [-54, -14, 5, 22], [-30, 42, 24, 7], [30, 42, 26, 7], [34, -44, 22, 7], [-6, -44, 18, 6]]) patch(x, z, rx, rz, 0.015 + rnd() * 0.012); patch(0, 1, 7, 8, TOP + 0.03);
    // Lagoon and the open sea
    const wet = new THREE.MeshStandardMaterial({ color: 0x2fb4bc, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.6 }), waves = texturedMaterial('sandFloor', 1, 1, 1).normalMap; if (waves) { const n = waves.clone(); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(9, 9); wet.normalMap = n; wet.normalScale.set(0.35, 0.35); }
    { const geo = new THREE.CircleGeometry(1, 56), p = geo.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), q = (Math.abs(Math.cos(a)) ** 6 + Math.abs(Math.sin(a)) ** 6) ** (-1 / 6) * (1 + 0.03 * Math.sin(a * 7)); p.setXY(i, p.getX(i) * 21.5 * q, p.getY(i) * 17.6 * q); } const m = add(b, geo, wet, 36.4, 0.24, -14, false); m.rotation.x = -Math.PI / 2; m.userData.s2SkipMerge = true; const bed = add(b, geo.clone(), mat(0x3f9a94, { roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), 36.4, 0.03, -14, false); bed.rotation.x = -Math.PI / 2; }
    const shore = add(b, new THREE.RingGeometry(56, 78, 48), mat(0xdcc290, { roughness: 1 }), 0, -0.14, 0, false); shore.rotation.x = -Math.PI / 2;
    const sea = add(b, new THREE.RingGeometry(72, 420, 64), new THREE.MeshStandardMaterial({ color: 0x1c86a4, roughness: 0.2, metalness: 0.3 }), 0, -0.1, 0, false); sea.rotation.x = -Math.PI / 2; const foam = add(b, new THREE.RingGeometry(71, 73.5, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }), 0, -0.06, 0, false); foam.rotation.x = -Math.PI / 2; foam.userData.s2SkipMerge = true;
    // Lighthouse: round tapering tower with bands, balcony and a turning beam
    for (const o of [...b.group.children] as THREE.Mesh[]) if (o.isMesh && isTex(o, 'plaster') && Math.abs(o.position.x) < 0.1 && Math.abs(o.position.z - 2) < 0.1) b.group.remove(o);
    for (let i = 0; i < 6; i++) add(b, new THREE.CylinderGeometry(2.35 - (i + 1) * 0.15, 2.35 - i * 0.15, 2.7, 28), i % 2 ? red : white, 0, TOP + 1.35 + i * 2.7, 2);
    add(b, new THREE.CylinderGeometry(2.1, 1.8, 0.4, 24), iron, 0, TOP + 16.4, 2); for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI; add(b, new THREE.CylinderGeometry(0.04, 0.04, 1, 6), iron, Math.cos(a) * 2, TOP + 17.1, 2 + Math.sin(a) * 2, false); } add(b, new THREE.TorusGeometry(2, 0.05, 6, 28), iron, 0, TOP + 17.6, 2, false).rotation.x = Math.PI / 2;
    add(b, new THREE.CylinderGeometry(1, 1, 2, 16), mat(0xfff2c0, { emissive: 0xffe090, emissiveIntensity: 1.6 }), 0, TOP + 17.6, 2, false); add(b, new THREE.ConeGeometry(1.7, 1.4, 20), red, 0, TOP + 19.3, 2); cube(b, 1.2, 2.2, 0.1, timber, 0, TOP + 1.1, -0.32); cube(b, 0.7, 0.9, 0.1, dark, 0, TOP + 6.6, 0.02);
    const beam = new THREE.Group(); for (const e of [0, Math.PI]) { const geo = new THREE.ConeGeometry(3, 34, 20, 1, true); geo.translate(0, -17, 0); geo.rotateZ(Math.PI / 2); const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.03, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); o.rotation.y = e; beam.add(o); } beam.position.set(0, TOP + 17.6, 2); b.group.add(beam);
    // Waterfall down the west side of the hill into a small pool
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const g = cv.getContext('2d')!; g.fillStyle = 'rgba(235,250,255,0.3)'; g.fillRect(5, 0, 54, 256); for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${0.04 + rnd() * 0.16})`; const y = rnd() * 256, h = 40 + rnd() * 140, x = 2 + rnd() * 59, w = 0.6 + rnd() * 1.6; g.fillRect(x, y, w, h); g.fillRect(x, y - 256, w, h); }
    const ft = new THREE.CanvasTexture(cv); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; const fall = add(b, new THREE.PlaneGeometry(3, TOP + 0.1), new THREE.MeshStandardMaterial({ color: 0xc8f0f4, map: ft, transparent: true, opacity: 0.9, roughness: 0.2, side: THREE.DoubleSide }), -8.62, TOP / 2, 4, false); fall.rotation.y = -Math.PI / 2; fall.userData.s2SkipMerge = true;
    { const o = add(b, new THREE.CircleGeometry(2.6, 28), wet, -10.4, 0.06, 4, false); o.rotation.x = -Math.PI / 2; } glow(b, -8.9, 0.4, 4, 0xffffff, 3).material.opacity = 0.3;
    // Bunker: lintels, floor, lights, moss and vines, radio dish on the roof
    for (const [x, z, w, d] of [[-22, -18, 0.6, 4], [-22, -5, 0.6, 4], [-48, -12, 0.6, 4], [-36, -26, 4, 0.6], [-42, 0, 4, 0.6]]) b.block(x, 3.15, z, w, 0.9, d, 'concrete', 'concrete', 'ignore');
    cube(b, 25.4, 0.02, 25.4, mat(0x6d6f66, { roughness: 0.9 }), -35, 0.012, -13, false); for (const x of [-43, -35, -27]) for (const z of [-22, -13, -4]) { strip(b, x, 3.5, z, 1.8, 0.24); } for (const [x, z] of [[-35, -13]]) { const l = new THREE.PointLight(0xffe2b0, 40, 22, 1.5); l.position.set(x, 3, z); b.group.add(l); }
    const moss = mat(0x55783a, { roughness: 1 }); for (let i = 0; i < 46; i++) { const side = i % 4, t = rnd(), h = 0.6 + rnd() * 2.2, w = 0.25 + rnd() * 0.5, x = side < 2 ? -48 + t * 26 : side === 2 ? -48.34 : -21.66, z = side < 2 ? (side ? 0.34 : -26.34) : -26 + t * 26; if (side === 3 && z > -6.2 && z < -1.8) continue; cube(b, side < 2 ? w : 0.06, h, side < 2 ? 0.06 : w, moss, x, TOP + 0.9 - h / 2, z, false); }
    sign(b, 'STATION 7', -31, 2.9, 0.34, 5, 0.8, 0, '#3b4634', '#d8dcb8'); sign(b, 'A', -21.64, 2.9, -11, 1.3, 1.1, Math.PI / 2, '#a8601a'); { const p = add(b, new THREE.SphereGeometry(1.9, 22, 10, 0, Math.PI * 2, 0, 1.1), mat(0xb8b8a8, { side: THREE.DoubleSide, roughness: 0.7 }), -42, TOP + 3.6, -19); p.rotation.x = Math.PI - 0.8; bar(b, [-42, TOP + 2.2, -19], [-42, TOP + 3.4, -19.5], 0.12, iron); }
    // Plank bridge
    for (let x = -21.8; x <= -8; x += 0.42) cube(b, 0.36, 0.06, 2.7, Math.round(x * 10) % 3 ? timber : pale, x, TOP + 0.03, -4 + Math.sin(x * 5) * 0.04); for (const z of [-5.32, -2.68]) for (let x = -22; x < -8.2; x += 1.38) { const y = (q: number) => TOP + 1.05 + ((q + 15) / 7) ** 2 * 0.8; bar(b, [x, y(x), z], [x + 1.39, y(x + 1.39), z], 0.045, rope); bar(b, [x, y(x), z], [x, TOP, z], 0.02, rope); }
    // Village: posts under the decks, thatched roofs, nets, lanterns, boats
    const hip = (x: number, z: number, w: number, d: number, y: number, rise = 1.9) => { const geo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 5); geo.rotateY(Math.PI / 4); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (w + 1.4) + (rnd() - 0.5) * 0.12, (p.getY(i) + 0.5) * rise + (rnd() - 0.5) * 0.05, p.getZ(i) * (d + 1.4) + (rnd() - 0.5) * 0.12); geo.computeVertexNormals(); add(b, geo, thatch, x, y, z); };
    hip(47.3, -14, 10.4, 9.6, PIER + 2.5, 2.6); hip(34, -26.7, 6, 7.6, PIER + 2.5, 2.1); for (const [x, z] of [[42.2, -14], [52.4, -14]]) b.block(x, PIER + 2.4, z, 0.25, 0.4, 3.4, 'planks', 'wood', 'ignore');
    for (const [x, z, w, d, h] of [[-32, 33, 8, 6, 3.6], [30, 34, 8, 6, 3.6], [49, 40, 8, 7, 3.6], [-47, 44, 8, 7, 3.6], [3, 38, 6, 5, 3.4], [23, -46, 8, 5, 3.6], [47, -44, 8, 7, 3.6], [-46, -45, 8, 6, 3.6]]) { hip(x, z, w, d, h - 0.05, 2.1); for (const f of [-1, 1]) { const Z = z + f * (d / 2 + 0.04); cube(b, 1.1, 2.1, 0.08, dark, x, 1.05, Z, false); for (const e of [-1, 1]) { cube(b, 0.13, 2.2, 0.13, pale, x + e * 0.62, 1.1, Z); cube(b, 1, 0.8, 0.06, dark, x + e * w * 0.31, 1.8, Z, false); cube(b, 1.2, 0.1, 0.16, pale, x + e * w * 0.31, 1.36, Z); cube(b, 0.4, 0.86, 0.1, timber, x + e * w * 0.31 + 0.7, 1.8, Z); } } }
    for (const [x0, x1, z0, z1] of [[27, 41, -21, -7], [16, 27, -17, -11], [31, 37, -32, -21], [31, 37, -7, 4], [41, 53, -19, -9]]) for (let x = x0; x <= x1; x += (x1 - x0) / 2) for (const z of [z0, z1]) { add(b, new THREE.CylinderGeometry(0.14, 0.17, 1.9, 9), timber, x, 0.95, z); add(b, new THREE.TorusGeometry(0.17, 0.04, 5, 12), rope, x, 1.6, z, false).rotation.x = Math.PI / 2; }
    for (const [x, z] of [[27.4, -7.6], [40.6, -7.6], [27.4, -20.4], [40.6, -20.4]]) { cube(b, 0.14, 2.6, 0.14, timber, x, PIER + 1.3, z); cube(b, 0.24, 0.3, 0.24, lit, x, PIER + 2.4, z + 0.25, false); glow(b, x, PIER + 2.4, z + 0.25, 0xffc870, 1.5); } bar(b, [27.4, PIER + 2.5, -7.6], [40.6, PIER + 2.5, -7.6], 0.02, rope); for (let i = 0; i < 9; i++) cube(b, 0.4, 0.5, 0.02, [red, white, mat(0x2f7fa8), mat(0xe8b030)][i % 4], 28.8 + i * 1.3, PIER + 2.2, -7.6, false);
    const boat = (x: number, z: number, r: number, c: number, collide = true) => { const geo = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); geo.scale(0.85, 0.75, 2.5); const h = add(b, geo, mat(c, { side: THREE.DoubleSide, roughness: 0.7 }), x, 0.8, z); h.rotation.y = r; const n = new THREE.TorusGeometry(1, 0.05, 6, 28); n.rotateX(Math.PI / 2); n.scale(0.86, 1, 2.5); add(b, n, pale, x, 0.8, z).rotation.y = r; for (const q of [-0.9, 0.5]) { const o = cube(b, 1.5, 0.06, 0.3, timber, x + Math.sin(r) * q, 0.66, z + Math.cos(r) * q); o.rotation.y = r; } if (collide) { const w = Math.abs(Math.cos(r)) > 0.7; solid(b, x, 0.45, z, w ? 1.7 : 4.6, 0.9, w ? 4.6 : 1.7); } };
    boat(24, -23, 0.1, 0x2f7fa8); boat(43.4, -3.4, 1.5, 0xc9432f); boat(20, -5, 0, 0xe8c050); boat(-56, 10, 0, 0x4f8a68); boat(46, -26, 0.05, 0xf0e8d8); boat(-84, 12, 0.6, 0xc9432f, false); boat(82, 30, 2.1, 0xf0e8d8, false);
    // Seaplane wreck on the beach
    const px = 27, pz = 15, metal = mat(0xd8cfb0, { metalness: 0.35, roughness: 0.55 }), stripe = mat(0x2f7f8a, { roughness: 0.6 }); { const o = add(b, new THREE.CapsuleGeometry(1.15, 6, 8, 20), metal, px, 1.35, pz); o.rotation.z = Math.PI / 2 - 0.05; cube(b, 6.4, 0.22, 2.34, stripe, px, 1.5, pz, false).rotation.z = -0.05; cube(b, 1.6, 0.8, 1.9, dark, px - 2.4, 2.1, pz); cube(b, 1.7, 0.16, 11, metal, px - 0.8, 2.75, pz + 1).rotation.x = 0.1; cube(b, 0.9, 1.8, 0.14, stripe, px + 4, 2.7, pz); cube(b, 0.9, 0.12, 3.4, metal, px + 4, 2.1, pz); const n = add(b, new THREE.CylinderGeometry(0.8, 0.95, 1, 18), iron, px - 4.4, 1.6, pz); n.rotation.z = Math.PI / 2; for (const r of [0.4, 0.4 + Math.PI / 2]) cube(b, 0.07, 2.9, 0.24, dark, px - 5, 1.6, pz).rotation.x = r; solid(b, px, 1.3, pz, 9, 2.6, 2.4); }
    // Campfires, drums, tents, palms and jungle trees, bushes
    for (const [x, z] of [[-6, 46], [-30, -46], [12, 47]]) { for (let i = 0; i < 8; i++) { const a = i / 4 * Math.PI; add(b, new THREE.DodecahedronGeometry(0.19), iron, x + Math.cos(a) * 0.65, 0.1, z + Math.sin(a) * 0.65, false); } for (const r of [0, 1, 2]) { const o = add(b, new THREE.CylinderGeometry(0.07, 0.07, 1, 7), timber, x, 0.2, z, false); o.rotation.set(1.25, r * 2.1, 0); } glow(b, x, 0.45, z, 0xff8a30, 1.8); }
    for (const [x, z] of [[-38, 27], [38, 29], [16, -42], [-12, -40], [-52, 32], [52, -36]]) { for (const [dx, dz] of [[0, 0], [0.72, 0.1], [0.3, 0.66]]) add(b, new THREE.CylinderGeometry(0.31, 0.31, 0.92, 16), dx ? mat(0x8a5a34, { roughness: 0.9 }) : mat(0x3f7f8a, { roughness: 0.7 }), x + dx, 0.46, z + dz); solid(b, x + 0.33, 0.46, z + 0.25, 1.35, 0.92, 1.3); }
    for (const [x, z, h] of [[-18, 19, 7], [-11, 15, 6.2], [10, 14, 7.4], [18, 20, 6.6], [-25, 24, 7.8], [24, 27, 7], [-41, 12, 6.8], [-53, 13, 7.6], [38, 12, 7], [52, 8, 7.8], [-19, -20, 7], [10, -23, 7.6], [-7, -28, 6.6], [18, -30, 7.2], [-41, -32, 7.4], [28, -39, 7], [42, -36, 6.4], [-55, -22, 7], [56, -20.4, 7.2], [56, 32, 7.4], [-40, 38, 6.8], [16, 34, 6.4], [-22, 36, 7], [39, 44, 7.2], [-55, 50, 7.6], [54, 52, 7.4], [-55, -52, 7], [36, -52, 7.2], [-34, -52, 6.6]]) palm(b, x, z, h);
    palm(b, 6, 8, 5, true, TOP); palm(b, -6.4, 0, 4.6, true, TOP); for (const [x, z, h] of [[-24, 5, 7], [-8, 21, 6.4], [7, 21, 7], [-19, -30, 7.4], [-1, -20, 6], [-46, 28, 7], [38, 38, 6.6], [-28, 47, 7]]) tree(b, x, z, h, true); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; palm(b, Math.cos(a) * 66, Math.sin(a) * 64, 6.5 + rnd() * 2.5, false); }
    const bush = mat(0x3f7a34, { roughness: 1, flatShading: true }), fern = mat(0x5a9a42, { roughness: 1, flatShading: true }); for (let i = 0; i < 90; i++) { const x = -57 + rnd() * 114, z = -50 + rnd() * 100; if (x > 12 && z > -35 && z < 9 || Math.abs(x) < 10 && z > -18 && z < 20 || x < -20 && x > -50 && z > -36 && z < 11) continue; const r = 0.22 + rnd() * 0.3; for (const k of [0, 1, 2]) { const o = add(b, new THREE.ConeGeometry(r * 0.75, r * 2.1, 5), k ? fern : bush, x + Math.cos(k * 2.1) * r * 0.6, r * 0.85, z + Math.sin(k * 2.1) * r * 0.6, false); o.rotation.set(Math.sin(k * 2.1) * 0.5, k, -Math.cos(k * 2.1) * 0.5); } }
    for (let z = -46; z < 48; z += 5) if (Math.abs(z) > 34) paint(b, Math.sin(z) * 2, z, 0.5, 0.8, 0xb89a68, 0.03);
    // Gulls round the lighthouse
    const wing = mat(0xfafafa, { side: THREE.DoubleSide, roughness: 1 }), gulls = Array.from({ length: 6 }, () => { const o = new THREE.Group(); for (const e of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.26), wing); w.geometry.rotateX(-Math.PI / 2); w.geometry.translate(e * 0.4, 0, 0); w.userData.e = e; o.add(w); } const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.4, 4, 8), wing); body.geometry.rotateX(Math.PI / 2); o.add(body); b.group.add(o); return o; });
    return (dt, time) => {
      beam.rotation.y = time * 0.5; ft.offset.y += dt * 0.9; if (wet.normalMap) { wet.normalMap.offset.set(time * 0.012, time * 0.018); } foam.scale.setScalar(1 + Math.sin(time * 0.7) * 0.008);
      gulls.forEach((o, i) => { const a = time * (0.22 + i * 0.02) + i * 1.3, r = 11 + i * 3.2; o.position.set(Math.cos(a) * r, 17 + i * 1.4 + Math.sin(time + i), 2 + Math.sin(a) * r); o.rotation.y = -a; for (const w of o.children) if (w.userData.e) w.rotation.z = w.userData.e * Math.sin(time * 6 + i) * 0.45; });
    };
  },
};

export const POLAR_META = metaFor(POLAR), ISLAND_META = metaFor(ISLAND);
export const buildPolar = (p: PhysicsWorld) => build(POLAR, p);
export const buildIsland = (p: PhysicsWorld) => build(ISLAND, p);
