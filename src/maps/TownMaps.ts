import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texturedMaterial, type TextureKind } from '../textures/ProceduralTextures';
import type { PhysicsWorld } from '../engine/Physics';
import type { MapBuilder } from './MapBuilder';
import { build, C, L, lamp, mat, metaFor, palm, pine, route, sp, tree, W, windows, type MapSpec, type Solid } from './NewMaps';

/** Two bomb maps of our own, set in Uzbekistan: the old city of Khiva and a mountain village. */

const box = (x: number, z: number, w: number, d: number, h: number, y: number, tex: TextureKind, surface: Solid['surface'] = 'wood'): Solid => ({ x, z, w, d, h, y, tex, kind: 'wall', surface });
const add = (b: MapBuilder, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; b.group.add(o); return o;
};

/** Glazed tilework: eight-pointed stars and interlace in turquoise, cobalt and white. */
let girihTex: THREE.CanvasTexture | null = null;
function girih(rx: number, ry: number) {
  if (!girihTex) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d')!; g.fillStyle = '#127f8f'; g.fillRect(0, 0, 256, 256);
    const star = (x: number, y: number, r: number, fill: string, line: string) => {
      g.beginPath();
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = i % 2 ? r * 0.66 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
      g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = 5; g.stroke();
    };
    for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256]]) star(x, y, 74, '#1c3f8c', '#eaf3ee');
    star(128, 128, 82, '#1c3f8c', '#eaf3ee'); star(128, 128, 40, '#e9f2ec', '#2cb3bd');
    g.strokeStyle = '#bfe6e2'; g.lineWidth = 4;
    for (const [x, y] of [[128, 0], [0, 128], [256, 128], [128, 256]]) { g.beginPath(); g.arc(x, y, 30, 0, Math.PI * 2); g.stroke(); }
    girihTex = new THREE.CanvasTexture(c); girihTex.colorSpace = THREE.SRGBColorSpace; girihTex.wrapS = girihTex.wrapT = THREE.RepeatWrapping; girihTex.anisotropy = 4;
  }
  const t = girihTex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.25, metalness: 0.05 });
}

/** Khiva's sun-dried brick: thin, sand-coloured courses. One tile covers 1.6 x 1.6 m. */
let sandBrick: THREE.MeshStandardMaterial | null = null;
function khivaBrick() {
  if (sandBrick) return sandBrick;
  const S = 512, c = document.createElement('canvas'), h = document.createElement('canvas'); c.width = c.height = h.width = h.height = S;
  const g = c.getContext('2d')!, k = h.getContext('2d')!;
  g.fillStyle = '#a88a62'; g.fillRect(0, 0, S, S); k.fillStyle = '#303030'; k.fillRect(0, 0, S, S);
  let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rows = 16, rh = S / rows, bw = S / 5;
  for (let r = 0; r < rows; r++) for (let i = 0; i < 5; i++) {
    const x = i * bw + (r % 2 ? bw / 2 : 0), l = 62 + rnd() * 12, w = bw - 5;
    for (const q of [x, x - S]) {
      g.fillStyle = `hsl(${32 + rnd() * 6}, ${34 + rnd() * 10}%, ${l}%)`; g.fillRect(q + 2, r * rh + 2, w, rh - 5);
      const v = 150 + rnd() * 80; k.fillStyle = `rgb(${v},${v},${v})`; k.fillRect(q + 2, r * rh + 2, w, rh - 5);
    }
  }
  for (let i = 0; i < 9000; i++) { const x = rnd() * S, y = rnd() * S, q = 1 + rnd() * 2.4; g.fillStyle = rnd() < 0.55 ? 'rgba(90,64,36,0.16)' : 'rgba(255,240,208,0.18)'; g.fillRect(x, y, q, q); k.fillStyle = 'rgba(0,0,0,0.12)'; k.fillRect(x, y, q, q); }
  const t = new THREE.CanvasTexture(c), bump = new THREE.CanvasTexture(h); t.colorSpace = THREE.SRGBColorSpace;
  for (const x of [t, bump]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; }
  return sandBrick = new THREE.MeshStandardMaterial({ map: t, bumpMap: bump, bumpScale: 1.6, roughness: 0.92 });
}
/** Lays the brick over axis-aligned blocks by world position, so courses line up from wall to wall. */
function layKhivaBrick(b: MapBuilder) {
  const old = texturedMaterial('brick', 8, 8);
  for (const o of b.group.children) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !(m.geometry instanceof THREE.BoxGeometry) || (m.material as THREE.MeshStandardMaterial).normalMap?.source !== old.normalMap?.source) continue;
    const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + m.position.x, y = p.getY(i) + m.position.y, z = p.getZ(i) + m.position.z;
      if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / 1.6, y / 1.6); else if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, x / 1.6, y / 1.6); else uv.setXY(i, x / 1.6, z / 1.6);
    }
    m.material = khivaBrick();
  }
}

/** Rugs with an own border-and-medallion pattern, one colour per seed. */
function rugMat(ground: string, accent: string) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 192;
  const g = c.getContext('2d')!; g.fillStyle = ground; g.fillRect(0, 0, 128, 192);
  g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(9, 9, 110, 174); g.lineWidth = 2; g.strokeRect(20, 20, 88, 152);
  g.fillStyle = accent;
  for (let y = 40; y < 170; y += 28) { g.beginPath(); g.moveTo(64, y - 13); g.lineTo(86, y); g.lineTo(64, y + 13); g.lineTo(42, y); g.fill(); }
  g.fillStyle = '#efe2c4'; for (let y = 40; y < 170; y += 28) g.fillRect(60, y - 4, 8, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.DoubleSide });
}

// ---------------- KHIVA GATE ----------------
const KHIVA: MapSpec = {
  meta: {
    id: 'khiva', name: 'KHIVA GATE', subtitle: 'Madrasa Court · Blue Minaret · Rug Market', theme: 'OLD CITY DEFUSAL',
    bounds: { minX: -34, maxX: 34, minZ: -34, maxZ: 34 }, radarScale: 1.4, shadowHalfW: 42, shadowHalfH: 42,
    fogColor: 0xf1dcb6, fogDensity: 0.005, accent: '#22b5c0',
    atmo: { sun: { color: 0xffedcc, intensity: 3.0, pos: [30, 44, 24] }, hemi: { sky: 0xcfe4ff, ground: 0xb38a56, intensity: 0.85 } },
  },
  floor: { tex: 'sandFloor', tile: 3.6 }, perimeterTex: 'sandstone', perimeterH: 6.5,
  solids: [
    // Madrasa (site A): a walled court with three gates
    W(15.3, -4, 7.4, 0.8, 5.5, 'brick'), W(26.2, -4, 7.4, 0.8, 5.5, 'brick'),
    W(12, -17, 0.8, 7, 5.5, 'brick'), W(12, -7, 0.8, 6, 5.5, 'brick'),
    W(17.3, -20, 11.4, 0.8, 5.5, 'brick'), W(28.4, -20, 3.8, 0.8, 5.5, 'brick'), W(32.2, -12, 4.4, 17, 5.5, 'brick'),
    L(17, -8, 2.4, 2.4, 0.9, 'tiles'), C(26, -15, 1.3), C(16, -17.4, 1.2), C(25, -8, 1.2),
    // Rug market (site B): merchants' house on its east side, low wall to the south
    W(-14, -10, 5, 9, 5.5, 'plaster'), W(-30, -1, 8, 0.8, 4.5, 'sandstone'), W(-16.2, -1, 9.4, 0.8, 4.5, 'sandstone'),
    L(-28, -7.6, 3.2, 1.1, 1.1, 'planks'), L(-19.6, -12.6, 1.1, 3.2, 1.1, 'planks'), C(-30.5, -15, 1.3), C(-22.4, -5.6, 1.1),
    // Houses along the T streets
    W(-17, 14, 10, 11, 6, 'plaster'), W(15, 15, 11, 10, 6, 'sandstone'), W(29, 8, 6, 8, 5, 'plaster'), W(-30.5, 14, 5, 8, 5, 'sandstone'),
    // Terrace between the minaret and the madrasa
    { x: 16, z: 2, w: 8, d: 5, h: 1.2, tex: 'brick', kind: 'elevated', surface: 'stone' }, { ...L(16, 0.4, 3.4, 0.6, 1.0, 'sandstone'), y: 1.2 },
    // CT side
    W(2, -19, 8, 5, 5.5, 'plaster'), W(-22, -23, 9, 4, 5, 'sandstone'),
    L(-5, 9, 4, 0.7, 1.1, 'sandstone'), L(5, -10, 4, 0.7, 1.1, 'sandstone'), C(1.5, 12.5, 1.2), C(25.5, 17, 1.2), C(-25.6, 20.5, 1.2),
  ],
  stairs: [[8.8, 2, '+x', 3, 3.2, 0, 1.2, 'brick', 'stone', true], [23.2, 2, '-x', 3, 3.2, 0, 1.2, 'brick', 'stone', true]],
  decals: [{ text: '← B', x: -15.8, y: 2.6, z: -0.58, rot: 0, color: '#38bdf8' }, { text: 'A ↑', x: 26.2, y: 2.8, z: -3.58, rot: 0, color: '#f59e0b' }],
  sites: [{ id: 'A', x: 21, z: -13 }, { id: 'B', x: -24.5, z: -11.5 }],
  navPaths: [[[7.4, 2], [9.6, 2], [11, 2], [14, 2.6], [18, 2.6], [21, 2], [22.6, 2], [24.6, 2]]],
  ct: [sp(-3, -31, 'ct'), sp(3, -31, 'ct'), sp(0, -31.5, 'ct'), sp(-7, -31, 'ct'), sp(7, -31, 'ct')],
  t: [sp(0, 31, 't'), sp(-4, 31, 't'), sp(4, 31, 't'), sp(-8, 31, 't'), sp(8, 31, 't')],
  extraDm: [sp(-7, -2, 'ct'), sp(29, -1, 't'), sp(-31, 3, 't')],
  zones: [
    { name: 'A MADRASA', minX: 12, maxX: 34, minZ: -20, maxZ: -4 }, { name: 'B RUG MARKET', minX: -34, maxX: -11.5, minZ: -20, maxZ: -1 },
    { name: 'TERRACE', minX: 8.8, maxX: 24, minZ: -1, maxZ: 5 }, { name: 'MINARET', minX: -11.5, maxX: 9, minZ: -15, maxZ: 8 },
    { name: 'CT GARDENS', minX: -34, maxX: 34, minZ: -34, maxZ: -15 }, { name: 'WEST STREET', minX: -34, maxX: -12, minZ: -1, maxZ: 20 },
    { name: 'EAST STREET', minX: 9, maxX: 34, minZ: -4, maxZ: 20 }, { name: 'CITY GATE', minX: -34, maxX: 34, minZ: 8, maxZ: 34 },
  ],
  routes: [
    route('t', 0, [[-25, 28], [-25, 10], [-23.5, 1], [-24, -4], [-24.5, -10]]),
    route('t', 1, [[-3, 28], [-3, 18], [-9, 10], [-8, 0], [-8.5, -3.4], [-19, -3.4]]),
    route('t', 2, [[23.5, 28], [23.5, 9], [24.6, 1], [21, -2], [20.8, -6], [21, -11]]),
    route('t', 3, [[3.2, 28], [3.2, 18], [6, 10], [6, -4], [10, -11.7], [14, -11.7], [20, -12]]),
    route('t', 4, [[8.4, 28], [7.7, 8], [7.4, 2], [11, 2], [18, 2.6], [11, 2], [7.4, 2], [7.7, 8]]),
    route('ct', 0, [[-8, -28], [-9, -17], [-19, -16.5], [-23, -12.6]]),
    route('ct', 1, [[12, -28], [24.7, -23], [24.7, -18], [22, -12]]),
    route('ct', 2, [[-4, -28], [-4, -14], [-6, -3], [-7, 6]]),
    route('ct', 3, [[9, -28], [8.5, -15], [10, -11.7], [14.5, -11.7], [10, -11.7]]),
  ],
  orbit: { r: 50, h: 32 },
  extras: b => {
    const glaze = mat(0x1fa3b0, { roughness: 0.25, metalness: 0.1 }), wood = mat(0x6b4427, { roughness: 0.85 }), gold = mat(0xd8b25a, { metalness: 0.9, roughness: 0.3 });
    const round = (n: number, m: number) => { const q = khivaBrick().clone(); q.map = q.map!.clone(); q.map.repeat.set(n, m); q.bumpMap = q.bumpMap!.clone(); q.bumpMap.repeat.set(n, m); return q; };
    const brick = round(12, 8), post = round(2, 6);
    // The squat blue minaret in the middle, ringed with bands of tilework
    add(b, new THREE.CylinderGeometry(2.7, 3.5, 13, 40), brick, 0, 6.5, 0);
    b.physics.addBox(new THREE.Vector3(0, 6.5, 0), new THREE.Vector3(6.2, 13, 4.2), 'stone', 'wall');
    b.physics.addBox(new THREE.Vector3(0, 6.5, 0), new THREE.Vector3(4.2, 13, 6.2), 'stone', 'wall');
    for (const [y, h, n] of [[2.6, 1.2, 18], [5.6, 2.2, 10], [8.8, 1.2, 18], [11.4, 2.2, 10]]) {
      const r = (q: number) => 3.5 - 0.8 * (q / 13) + 0.03;
      add(b, new THREE.CylinderGeometry(r(y + h / 2), r(y - h / 2), h, 40, 1, true), girih(n, h > 2 ? 1 : 1), 0, y, 0, false);
    }
    add(b, new THREE.CylinderGeometry(2.95, 2.75, 0.4, 40), glaze, 0, 13.1, 0);
    // Tall portals: pointed niche framed in tiles, over the madrasa's south gate and the city gate
    const portal = (x: number, z: number, w: number, h: number, gap: number, gapH: number, face: 1 | -1) => {
      const side = (w - gap) / 2;
      for (const s of [-1, 1]) b.block(x + s * (gap + side) / 2, h / 2, z, side, h, 1.5, 'brick', 'stone', 'wall');
      b.block(x, gapH + (h - gapH) / 2, z, gap, h - gapH, 1.5, 'brick', 'stone', 'ignore');
      const fz = z + face * 0.79, tile = girih(1, Math.round((h - 1) / side));
      for (const s of [-1, 1]) { const p = add(b, new THREE.PlaneGeometry(side * 0.62, h - 1), tile, x + s * (gap + side) / 2, h / 2, fz, false); if (face < 0) p.rotation.y = Math.PI; }
      const top = add(b, new THREE.PlaneGeometry(gap, h - gapH - 0.9), girih(Math.max(2, Math.round(gap / 1.6)), Math.max(1, Math.round((h - gapH) / 1.6))), x, gapH + (h - gapH) / 2 + 0.1, fz, false); if (face < 0) top.rotation.y = Math.PI;
      for (const s of [-1, 1]) { add(b, new THREE.CylinderGeometry(0.42, 0.5, h + 1.6, 16), post, x + s * w / 2, h / 2 + 0.8, z); add(b, new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), glaze, x + s * w / 2, h + 1.6, z); }
    };
    portal(20.75, -4, 8.5, 8.6, 3.5, 4.2, 1); portal(0, 20, 14.4, 8.4, 8.8, 4.6, -1);
    // Domes on the madrasa and the houses
    for (const [x, z, r, y] of [[31.6, -9, 2, 5.5], [31.6, -15, 2, 5.5], [2, -19, 2.2, 5.5], [15, 15, 3, 6]]) {
      add(b, new THREE.CylinderGeometry(r, r, 0.9, 28), girih(8, 1), x, y + 0.45, z);
      const d = add(b, new THREE.SphereGeometry(r * 1.04, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), glaze, x, y + 0.9, z); d.scale.y = 1.2;
      add(b, new THREE.ConeGeometry(0.09, 0.9, 8), gold, x, y + 0.9 + r * 1.25 + 0.4, z);
    }
    // Carved wooden columns and shade over the rug stalls, rugs along the walls
    for (const [x, z] of [[-29.6, -9], [-26.4, -9], [-29.6, -6], [-26.4, -6]]) add(b, new THREE.CylinderGeometry(0.07, 0.12, 2.9, 10), wood, x, 1.45, z);
    const awn = add(b, new THREE.BoxGeometry(3.8, 0.05, 3.5), mat(0xb1392f, { roughness: 0.95 }), -28, 2.95, -7.5); awn.rotation.x = 0.07;
    const awn2 = add(b, new THREE.BoxGeometry(2.6, 0.05, 3.8), mat(0x1f6f86, { roughness: 0.95 }), -18, 2.9, -12.6); awn2.rotation.z = 0.1;
    for (const z of [-14.3, -10.9]) add(b, new THREE.CylinderGeometry(0.07, 0.12, 2.8, 10), wood, -19.1, 1.4, z);
    const rugs = [rugMat('#8d1f2b', '#d9a441'), rugMat('#1d3a63', '#c9573a'), rugMat('#5b2a1c', '#2c9aa0')];
    const hang = (x: number, z: number, ry: number, i: number) => { const r = add(b, new THREE.PlaneGeometry(1.7, 2.5), rugs[i % 3], x, 2, z, false); r.rotation.y = ry; };
    [-13, -10, -7].forEach((z, i) => hang(-16.53, z, -Math.PI / 2, i)); [-32, -29.6, -27.4].forEach((x, i) => hang(x, -1.43, Math.PI, i)); [10, 14, 18].forEach((z, i) => hang(-22.03, z, -Math.PI / 2, i));
    for (const [x, z, i] of [[-26.5, -13.4, 0], [-22, -9, 1]]) { const r = add(b, new THREE.PlaneGeometry(1.7, 2.5), rugs[i], x, 0.03, z, false); r.rotation.set(-Math.PI / 2, 0, 0.4 + i); }
    // Clay jars
    const clay = mat(0xa8633a, { roughness: 0.9 });
    const jar = new THREE.LatheGeometry([[0.01, 0], [0.24, 0], [0.4, 0.35], [0.36, 0.7], [0.18, 0.9], [0.23, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
    for (const [x, z] of [[-31.4, -4], [-30.6, -3.2], [-11, 7.6], [13.1, -5.4], [28.6, -5.4], [10, 19.4]]) { add(b, jar, clay, x, 0, z); b.physics.addBox(new THREE.Vector3(x, 0.5, z), new THREE.Vector3(0.6, 1, 0.6), 'stone', 'cover'); }
    // Beams under the eaves of the houses
    for (const [x, z, w, h] of [[-17, 19.5, 10, 6], [2, -16.5, 8, 5.5], [29, 12, 6, 5]]) for (let i = -w / 2 + 0.5; i < w / 2; i += 1) add(b, new THREE.BoxGeometry(0.14, 0.14, 0.7), wood, x + i, h - 0.6, z);
    windows(b, -17, 19.52, 10, 6, '+z'); windows(b, 15, 20.02, 11, 6, '+z'); windows(b, 2, -16.48, 8, 5.5, '+z');
    tree(b, 28, -12, 5.5, true); for (const [x, z] of [[-14, -29], [16, -27], [-31, -27], [30, 26], [-31, 27]]) palm(b, x, z, 6.5);
    // The old city beyond the walls
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, r = 46 + (i * 7) % 11, h = 7 + (i * 5) % 6, w = 7 + (i * 3) % 5;
      add(b, new THREE.BoxGeometry(w, h, w), texturedMaterial(i % 2 ? 'sandstone' : 'plaster', w, h), Math.cos(a) * r, h / 2, Math.sin(a) * r, false);
      if (i % 5 === 0) add(b, new THREE.SphereGeometry(w * 0.42, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glaze, Math.cos(a) * r, h, Math.sin(a) * r, false);
    }
    add(b, new THREE.CylinderGeometry(1.3, 2.6, 34, 28), brick, 44, 17, -36, false); add(b, new THREE.CylinderGeometry(1.75, 1.5, 3, 28), girih(10, 2), 44, 32, -36, false);
    for (const [x, z] of [[-11, -20], [10, -24], [-10.5, 22], [22, 22]]) lamp(b, x, z, 4.6);
    layKhivaBrick(b);
  },
};

// ---------------- ZOMIN VILLAGE ----------------
const stone = (x: number, z: number, w: number, d: number, h: number): Solid => W(x, z, w, d, h, 'sandstone');
const HOUSES: [number, number, number, number, number][] = [
  [-1, -9, 9, 10, 5], [10, 7, 9, 9, 5], [25, 8, 8, 10, 4.6], [-4, 10, 9, 8, 5], [-18, 10, 10, 9, 4.8],
  [-10, 21.5, 6, 3, 3.8], [10, 21, 7, 3, 3.8], [8, -23, 7, 3.5, 4.2], [-16, -23.5, 8, 3.5, 4.2],
];
const ZOMIN: MapSpec = {
  meta: {
    id: 'zomin', name: 'ZOMIN VILLAGE', subtitle: 'Two-Storey Manor · Cellar · Vineyard Terrace', theme: 'MOUNTAIN DEFUSAL',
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

export const KHIVA_META = metaFor(KHIVA), ZOMIN_META = metaFor(ZOMIN);
export const buildKhiva = (p: PhysicsWorld) => build(KHIVA, p);
export const buildZomin = (p: PhysicsWorld) => build(ZOMIN, p);
