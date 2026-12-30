import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texturedMaterial } from '../textures/ProceduralTextures';
import type { PhysicsWorld } from '../engine/Physics';
import { build, C, car, glow, glowTexture, L, lamp, mat, metaFor, sp, W, type MapSpec, type Solid } from './NewMaps';
import { add, at, bar, cube, isTex, paint, patrol, row, sign, slab, solid, strip, wx, wz } from './BigKit';
import { CANYON_ROUTES, NEON_ROUTES } from './BigRoutes';

/** Two more big 8v8 maps of invented places: a rainy city at night and a red-rock mining canyon. */

// ---------------- NEON DISTRICT ----------------
const ROOF = 4.2, PLAT = 1;
const NEON: MapSpec = {
  meta: {
    id: 'neon', name: 'NEON DISTRICT', subtitle: 'Rain · Metro Station · Linked Rooftops', theme: 'BIG MAP · 8v8', teamSize: 8,
    bounds: { minX: -58, maxX: 58, minZ: -58, maxZ: 58 }, radarScale: 1.15, shadowHalfW: 70, shadowHalfH: 70,
    fogColor: 0x1c2145, fogDensity: 0.0075, accent: '#ff3fb4',
    atmo: {
      night: true, exposure: 1.4,
      sky: { stops: [[0, '#0a1030'], [0.3, '#151c48'], [0.47, '#3a2c66'], [0.52, '#4a2f62'], [1, '#14152a']], stars: 160, clouds: { n: 18, color: '90,70,140' } },
      sun: { color: 0xc8d2ff, intensity: 2.1, pos: [-26, 46, -30] }, hemi: { sky: 0xb4bcf0, ground: 0x8a6a86, intensity: 2.3 },
    },
  },
  floor: { tex: 'asphalt', tile: 5 }, perimeterTex: 'concrete', perimeterH: 4, barrierH: 18,
  solids: [
    // Metro station (site B): four entrances, an island platform and a train standing at it
    wz(-24, -16, -25, 7.5, 'tiles'), wz(-11, 4, -25, 7.5, 'tiles'), wz(9, 16, -25, 7.5, 'tiles'), wz(-24, 16, -50, 7.5, 'tiles'),
    wx(-50, -44, -24, 7.5, 'tiles'), wx(-39, -25, -24, 7.5, 'tiles'), wx(-50, -42, 16, 7.5, 'tiles'), wx(-37, -25, 16, 7.5, 'tiles'),
    { x: -40, z: -4, w: 10.4, d: 32, h: PLAT, tex: 'tiles', kind: 'elevated', surface: 'stone' },
    { x: -47.5, z: -4, w: 4.6, d: 26, h: PLAT, tex: 'metal', kind: 'elevated', surface: 'metal' },
    ...([[-17, -12.5], [-9.7, -3], [-0.2, 5.5], [8.3, 9]] as const).map(([a, e]) => wz(a, e, -45.3, 2.15, 'metal', PLAT, 0.2)), wx(-49.7, -45.2, -17, 2.15, 'metal', PLAT, 0.2), wx(-49.7, -45.2, 9, 2.15, 'metal', PLAT, 0.2),
    at(W(-40, -14, 0.9, 0.9, 6.5, 'concrete'), PLAT), at(W(-40, 6.5, 0.9, 0.9, 6.5, 'concrete'), PLAT), at(L(-37, -9.6, 1, 3, 1.1, 'planks'), PLAT), at(L(-42.6, 1.5, 1, 3, 1.1, 'planks'), PLAT), at(C(-37.4, 3, 1.1), PLAT),
    W(-29, -20.5, 4, 3, 2.8, 'planks', 'wood'), L(-28.6, -6, 0.7, 5, 1.1, 'metal'), L(-28.6, 1, 0.7, 3, 1.1, 'metal'), C(-31, 12.5, 1.2),
    // Arcade (site A) with a walkable roof
    wz(-30, -24, 14, 3.75, 'brick'), wz(-20, -4, 14, 3.75, 'brick'), wz(-30, -12, 44, 3.75, 'brick'), wz(-8, -4, 44, 3.75, 'brick'),
    wx(14, 30, -30, 3.75, 'brick'), wx(34, 44, -30, 3.75, 'brick'), wx(14, 18, -4, 3.75, 'brick'), wx(22, 36, -4, 3.75, 'brick'), wx(40, 44, -4, 3.75, 'brick'),
    slab(29, -17, 30.6, 26.6, ROOF, 'concrete'),
    W(21.5, -13.4, 5.4, 1, 1.9, 'metal', 'metal'), W(21.5, -20, 5.4, 1, 1.9, 'metal', 'metal'), W(39.6, -24, 1, 5.4, 1.9, 'metal', 'metal'), W(39.6, -16.4, 1, 4.2, 1.9, 'metal', 'metal'),
    L(30.5, -7.6, 6, 1, 1.1, 'planks'), L(25.6, -25.6, 5, 1, 1.1, 'planks'), W(26.4, -16.4, 0.7, 0.7, 3.75, 'concrete'), W(35.4, -21.4, 0.7, 0.7, 3.75, 'concrete'), C(34.4, -11.8, 1.2),
    // Shop block across the side street, same roof height, joined by a footbridge
    { x: 29, z: 16, w: 30, d: 20, h: ROOF, tex: 'brick', kind: 'elevated', surface: 'concrete' }, slab(27.8, 1, 3.4, 10.4, ROOF, 'metal', 'metal'),
    at(L(26.2, 1, 0.12, 9.6, 0.95, 'metal'), ROOF), at(L(29.4, 1, 0.12, 9.6, 0.95, 'metal'), ROOF),
    ...([[29, -30.1, 30.4, 0.4], [20, -3.9, 12, 0.4], [36.8, -3.9, 14.4, 0.4], [13.9, -20.5, 0.4, 19.6], [13.9, -5.8, 0.4, 3.8], [44.1, -25.9, 0.4, 8.6], [44.1, -11.2, 0.4, 14.4],
      [20, 6.2, 12, 0.4], [36.8, 6.2, 14.4, 0.4], [24, 25.8, 20, 0.4], [41, 25.8, 6, 0.4], [14.2, 16, 0.4, 19.6], [43.8, 16, 0.4, 19.6]] as const).map(([x, z, w, d]) => at(L(x, z, w, d, 0.95, 'concrete'), ROOF)),
    at(W(21, -23, 3, 3, 2.4, 'metal', 'metal'), ROOF), at(L(35, -13, 4, 1.6, 1.3, 'metal'), ROOF), at(C(23, -11, 1.2), ROOF), at(L(22, 16, 1.6, 4, 1.3, 'metal'), ROOF), at(W(38, 14, 4, 3, 2.4, 'concrete'), ROOF), at(C(30.5, 20, 1.2), ROOF),
    // Towers
    W(3, -17, 10, 16, 30, 'concrete'), W(2, 20, 10, 14, 24, 'concrete'), W(26, -44, 14, 10, 20, 'concrete'), W(-34, -42, 16, 10, 16, 'concrete'), W(50, -43, 11, 12, 24, 'concrete'),
    W(-36, 34, 18, 12, 18, 'concrete'), W(15, 42, 12, 8, 15, 'concrete'), W(51, 40, 10, 14, 22, 'concrete'),
    // Monorail pillars down the main street, stalls, barriers, bins
    ...[-38, -20, -2, 16, 34].map(z => W(-12, z, 1.4, 1.4, 9, 'concrete')),
    L(-17, -8, 1.6, 4, 1.1, 'planks'), L(-7, 5.6, 4, 1.6, 1.1, 'planks'), L(-18.5, 21, 1.6, 4, 1.1, 'planks'), L(-7, -30, 4, 1.6, 1.1, 'planks'), L(-6, 33, 4, 1.6, 1.1, 'planks'),
    L(10.8, 9, 0.8, 3.4, 1.1, 'concrete'), L(35, 33.8, 0.8, 0.8, 1.1, 'concrete'), L(48.4, 2, 1.4, 3.2, 1.3, 'metal'), L(55, 16, 1.4, 3.2, 1.3, 'metal'), L(-54.6, -4, 1.4, 3.2, 1.3, 'metal'), L(-52.6, 26, 3.2, 1.4, 1.3, 'metal'),
    C(20.4, 1.5, 1.2), C(47, 24, 1.2), C(-22, -30, 1.2), C(9.4, -30.5, 1.2), C(-23, 40, 1.2), L(12, -40, 0.8, 4, 1.1, 'concrete'), L(-18, 44, 4, 0.8, 1.1, 'concrete'),
  ],
  stairs: [
    [-41.5, -23.2, '+z', 4, 3, 0, PLAT, 'tiles', 'stone', true], [-39.5, 15.2, '-z', 4, 3, 0, PLAT, 'tiles', 'stone', true],
    [-32, -13, '-x', 4, 2.8, 0, PLAT, 'tiles', 'stone', true], [-32, -2, '-x', 4, 2.8, 0, PLAT, 'tiles', 'stone', true], [-32, 8, '-x', 3, 2.8, 0, PLAT, 'tiles', 'stone', true],
    [12.6, -18.4, '+z', 2.4, 8, 0, ROOF, 'metal', 'metal', true], [12.6, -10.4, '+z', 2.4, 2.7, ROOF, ROOF, 'metal', 'metal', false], [36, 34, '-z', 3, 8, 0, ROOF, 'metal', 'metal', true], [52.4, -20, '-x', 2.8, 8, 0, ROOF, 'metal', 'metal', true],
  ],
  decals: [{ text: '← B', x: -24.66, y: 4.8, z: -3.5, rot: Math.PI / 2, color: '#38bdf8' }, { text: 'A ↑', x: 29, y: 2.7, z: -3.66, rot: 0, color: '#f59e0b' }],
  sites: [{ id: 'A', x: 30.6, z: -16.4 }, { id: 'B', x: -40, z: -4, y: PLAT }],
  navPaths: [
    [[-41.5, -26], [-41.5, -23.4], [-41.5, -21.6], [-41.5, -19]], [[-39.5, 18], [-39.5, 15.4], [-39.5, 13.4], [-39.5, 10.5]], [[-30.6, -13], [-32.4, -13], [-34, -13], [-36.6, -13]], [[-30.6, -2], [-32.4, -2], [-34, -2], [-36.6, -2]], [[-30.6, 8], [-32.4, 8], [-34, 8], [-36.6, 8]],
    [[-41.5, -19], [-43.5, -11.1], [-46.6, -11.1], [-47.5, -6], [-47.5, -1.6], [-47.5, 3], [-46.6, 6.9], [-43.5, 6.9]], [[-46.6, -1.6], [-44.2, -1.6], [-42.6, -1.6]],
    [[12.6, -20], [12.6, -17.6], [12.6, -15], [12.6, -12.4], [12.6, -9.2], [15.6, -9.2], [18, -9]],
    [[36, 35.6], [36, 33], [36, 30.4], [36, 27.8], [36, 24.6], [33, 18], [27.8, 9], [27.8, 5], [27.8, 1], [27.8, -3], [27.8, -7]],
    [[54, -20], [51.6, -20], [49, -20], [46.4, -20], [43, -20], [38, -19]],
  ],
  ct: row('ct', -54, [0, 4, -4, 8, -8, 12, -14, 16]), t: row('t', 54, [0, -4, 4, -8, 8, -14, 12, -18]),
  extraDm: [sp(-54, 40, 't'), sp(52, 28, 't'), sp(-20, -8, 'ct'), sp(38, 1, 't'), sp(-55, -40, 'ct')],
  zones: [
    { name: 'B METRO', minX: -50, maxX: -25, minZ: -24, maxZ: 16 }, { name: 'A ARCADE', minX: 14, maxX: 44, minZ: -30, maxZ: -4 }, { name: 'SHOP BLOCK', minX: 14, maxX: 44, minZ: 6, maxZ: 26 },
    { name: 'FOOTBRIDGE STREET', minX: 8, maxX: 58, minZ: -4, maxZ: 6 }, { name: 'MAIN STREET', minX: -25, maxX: -2, minZ: -34, maxZ: 34 }, { name: 'EAST ALLEY', minX: 44, maxX: 58, minZ: -34, maxZ: 34 },
    { name: 'WEST ALLEY', minX: -58, maxX: -50, minZ: -34, maxZ: 30 }, { name: 'CT HOTEL ROW', minX: -58, maxX: 58, minZ: -58, maxZ: -24 }, { name: 'T NIGHT MARKET', minX: -58, maxX: 58, minZ: 16, maxZ: 58 },
  ],
  routes: NEON_ROUTES.map(([t, v, p]) => patrol(t, v, p)),
  orbit: { r: 66, h: 52 },
  extras: b => {
    const steel = mat(0x4a5262, { metalness: 0.7, roughness: 0.4 }), dark = mat(0x171a24, { roughness: 0.5, metalness: 0.4 }), white = mat(0xd8dfe8, { roughness: 0.4, metalness: 0.2 });
    const neonMat = (c: number, i = 2.6) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
    const PINK = 0xff2fa8, CYAN = 0x22d8ff, AMBER = 0xffa12e, VIOLET = 0x9a5bff, GREEN = 0x37ffb0, RED = 0xff3b4a;
    // Wet road: the asphalt turns glossy, so signs and sky shine in it
    const wet = texturedMaterial('asphalt', 116, 116, 5, { roughness: 0.4, metalness: 0.1, color: 0xc2c2cc });
    b.group.children.forEach(o => { const m = o as THREE.Mesh; if (m.isMesh && isTex(m, 'asphalt')) m.material = wet; });
    const pool = (x: number, z: number, w: number, d: number, color: number, opacity = 0.3, y = 0.035) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
      p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); b.group.add(p);
    };
    /** Lit sign with a glow round it and a long reflection on the wet street below. */
    const neon = (text: string, color: number, x: number, y: number, z: number, w: number, h: number, rotY: number, vertical = false, reflect = true) => {
      const cv = document.createElement('canvas'); cv.width = vertical ? 192 : 768; cv.height = Math.round(cv.width * h / w);
      const g = cv.getContext('2d')!, css = '#' + color.toString(16).padStart(6, '0'); g.fillStyle = '#0a0b14'; g.fillRect(0, 0, cv.width, cv.height);
      g.strokeStyle = css; g.lineWidth = 8; g.shadowColor = css; g.shadowBlur = 24; g.strokeRect(16, 16, cv.width - 32, cv.height - 32);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const put = (t: string, cy: number, size: number) => { g.font = `800 ${size}px Arial, sans-serif`; const s = size * Math.min(1, (cv.width - 80) / g.measureText(t).width); g.font = `800 ${s}px Arial, sans-serif`; g.fillStyle = css; g.fillText(t, cv.width / 2, cy); g.shadowBlur = 6; g.fillStyle = '#ffffff'; g.globalAlpha = 0.75; g.fillText(t, cv.width / 2, cy); g.globalAlpha = 1; g.shadowBlur = 24; };
      if (vertical) [...text].forEach((t, i) => put(t, cv.height * (i + 0.5 + 0.12) / (text.length + 0.24), Math.min(150, cv.height / text.length * 0.8))); else put(text, cv.height * 0.53, cv.height * 0.6);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5) });
      const nx = Math.sin(rotY), nz = Math.cos(rotY);
      const p = add(b, new THREE.PlaneGeometry(w, h), m, x + nx * 0.09, y, z + nz * 0.09, false); p.rotation.y = rotY;
      const back = cube(b, w + 0.12, h + 0.12, 0.14, dark, x, y, z, false); back.rotation.y = rotY;
      glow(b, x + nx * 0.5, y, z + nz * 0.5, color, Math.max(w, h) * 1.5).material.opacity = 0.32;
      if (reflect) pool(x + nx * 3.2, z + nz * 3.2, Math.abs(nz) > 0.5 ? w * 1.3 : 7, Math.abs(nz) > 0.5 ? 7 : w * 1.3 + 1, color, 0.42);
      return m;
    };
    // Office and hotel fronts: rows of windows, some lit, sized in metres on every tower
    const win = (emissive: boolean) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d')!; let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      g.fillStyle = emissive ? '#000' : '#4b5068'; g.fillRect(0, 0, 512, 512);
      if (!emissive) for (let i = 0; i < 4; i++) { g.fillStyle = '#353a50'; g.fillRect(0, i * 128, 512, 12); }
      for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) {
        const on = r() < 0.42, c = ['#ffd9a0', '#ffe9c8', '#9fd8ff', '#ffb8d8'][Math.floor(r() * 4)], X = x * 85.3 + 14, Y = y * 128 + 30;
        g.fillStyle = emissive ? (on ? c : '#05070f') : '#141a2c'; g.globalAlpha = emissive && on ? 0.55 + r() * 0.45 : 1; g.fillRect(X, Y, 58, 74); g.globalAlpha = 1;
        if (on && emissive) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(X + 27, Y, 4, 74); if (r() < 0.4) g.fillRect(X, Y, 58, 20 + r() * 26); }
      }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
    };
    const facade = new THREE.MeshStandardMaterial({ map: win(false), emissiveMap: win(true), emissive: 0xffffff, emissiveIntensity: 1.15, roughness: 0.55, metalness: 0.15 });
    const sizeUv = (m: THREE.Mesh) => { const p = (m.geometry as THREE.BoxGeometry).parameters, n = m.geometry.attributes.normal, uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) { const top = Math.abs(n.getY(i)) > 0.5, w = Math.abs(n.getX(i)) > 0.5 ? p.depth : p.width; uv.setXY(i, top ? 0.01 : uv.getX(i) * Math.round(w / 2.1) / 6, top ? 0.99 : uv.getY(i) * Math.round(p.height / 3) / 4); } m.material = facade; };
    for (const o of b.group.children as THREE.Mesh[]) if (o.isMesh && o.geometry instanceof THREE.BoxGeometry && o.geometry.parameters.height >= 14) sizeUv(o);
    const towers: [number, number, number, number, number, number][] = [[3, -17, 10, 16, 30, CYAN], [2, 20, 10, 14, 24, PINK], [26, -44, 14, 10, 20, VIOLET], [-34, -42, 16, 10, 16, AMBER], [50, -43, 11, 12, 24, CYAN], [-36, 34, 18, 12, 18, PINK], [15, 42, 12, 8, 15, GREEN], [51, 40, 10, 14, 22, VIOLET]];
    const shop = (x: number, z: number, w: number, face: 0 | 1 | 2 | 3, i: number) => { const r = face * Math.PI / 2, nx = Math.sin(r), nz = Math.cos(r); const c = [0xffd8a0, 0xbfe8ff, 0xffc4e0][i % 3]; const g = cube(b, w, 2.1, 0.06, mat(c, { emissive: c, emissiveIntensity: 0.75, roughness: 0.3 }), x + nx * 0.04, 1.45, z + nz * 0.04, false); g.rotation.y = r; for (let k = 0; k <= 4; k++) { const f = cube(b, 0.09, 2.3, 0.12, dark, x + nx * 0.07 + Math.abs(nz) * (k / 4 - 0.5) * w, 1.45, z + nz * 0.07 + Math.abs(nx) * (k / 4 - 0.5) * w, false); f.rotation.y = r; } const a = cube(b, w + 0.4, 0.16, 1, dark, x + nx * 0.5, 2.85, z + nz * 0.5); a.rotation.y = r; pool(x + nx * 2.2, z + nz * 2.2, nz ? w * 1.4 : 5, nz ? 5 : w * 1.4, c, 0.24); };
    towers.forEach(([x, z, w, d, h, c], i) => {
      for (const e of [-1, 1]) { cube(b, w + 0.3, 0.16, 0.16, neonMat(c), x, h - 0.1, z + e * (d / 2 + 0.08), false); cube(b, 0.16, 0.16, d + 0.3, neonMat(c), x + e * (w / 2 + 0.08), h - 0.1, z, false); }
      cube(b, w * 0.4, 2, d * 0.4, dark, x, h + 1, z, false); shop(x, z + d / 2, w * 0.7, 0, i); shop(x + (x < 0 ? w / 2 : -w / 2), z, d * 0.6, x < 0 ? 1 : 3, i + 1); shop(x, z - d / 2, w * 0.7, 2, i + 2);
    });
    [18.5, 28, 38].forEach((x, i) => { shop(x, 6, 6, 2, i); shop(x === 38 ? 21 : x, 26, 6, 0, i + 1); }); shop(44, 12, 6, 1, 1); shop(14, 16, 8, 3, 2);
    // Signs (invented names)
    const flick = neon('NOODLE 9', AMBER, 18.5, 3.6, 5.94, 6, 1.1, Math.PI);
    neon('PIXEL ARCADE', PINK, 29, 6.4, -3.6, 11, 1.9, 0); for (const x of [25, 33]) cube(b, 0.16, 1.6, 0.16, steel, x, 5.2, -3.9);
    neon('METRO', CYAN, -24.62, 6.2, -13.5, 6, 1.5, Math.PI / 2); neon('METRO', CYAN, -24.62, 6.2, 6.5, 6, 1.5, Math.PI / 2); neon('METRO', CYAN, -39.5, 6.2, 16.36, 6, 1.5, 0);
    neon('HOTEL LUNA', VIOLET, -2.4, 13, -17, 1.8, 13, -Math.PI / 2, true); neon('TEA', GREEN, 8.4, 8, 17, 1.6, 5, Math.PI / 2, true); neon('24H', RED, -3.4, 8, 22, 1.8, 4.6, -Math.PI / 2, true);
    neon('KARAOKE', PINK, -26.6, 9, 34, 1.8, 9, Math.PI / 2, true); neon('RADIO CITY', CYAN, 26, 11, -38.6, 10, 2, 0); neon('LOTUS SPA', VIOLET, -34, 10, -36.6, 9, 1.8, 0); neon('NIGHT BANK', AMBER, 50, 12, -36.6, 8, 1.7, 0); neon('COMET CLUB', PINK, 15, 9, 37.6, 9, 1.8, Math.PI); neon('ZEN GYM', GREEN, 45.6, 9, 40, 1.8, 9, -Math.PI / 2, true);
    neon('SHOPS', CYAN, 43.96, 3.6, 18, 4, 0.9, Math.PI / 2);
    // Neon tubes along the arcade, the footbridge and the station roof edge
    for (const [w, d, x, y, z, c] of [[30, 0.1, 29, 3.5, -3.62, PINK], [0.1, 9.8, 26.05, ROOF - 0.35, 1, CYAN], [0.1, 9.8, 29.55, ROOF - 0.35, 1, CYAN], [0.1, 40, -24.62, 7.2, -4, CYAN], [25, 0.1, -37.5, 7.2, 16.36, CYAN], [30, 0.1, 29, 3.5, 26.06, VIOLET]] as const) cube(b, w, 0.1, d, neonMat(c, 3), x, y, z, false);
    pool(27.8, 1, 6, 12, CYAN, 0.3); pool(29, -1.4, 34, 7, PINK, 0.32); pool(29, 29, 34, 6, VIOLET, 0.26); pool(-21.6, -4, 7, 44, CYAN, 0.24);
    // Station: lintels, roof, lights, name boards, train skin
    for (const [x, z, w, d, y] of [[-25, -13.5, 0.6, 5, 3.4], [-25, 6.5, 0.6, 5, 3.4], [-41.5, -24, 5, 0.6, 3.6], [-39.5, 16, 5, 0.6, 3.6]]) b.block(x, (y + 7.5) / 2, z, w, 7.5 - y, d, 'tiles', 'concrete', 'ignore');
    b.roof(-37.5, 7.5, -4, 25.8, 40.8, 0.4, 'concrete'); for (let z = -22; z < 16; z += 5) cube(b, 25, 0.35, 0.3, steel, -37.5, 7.3, z);
    for (const x of [-42.5, -37.5, -30]) for (let z = -20; z < 15; z += 7) strip(b, x, 6.9, z, 0.3, 3);
    cube(b, 0.12, 0.03, 31, mat(0xffc52e, { roughness: 0.8 }), -44.6, PLAT + 0.015, -4, false); cube(b, 0.12, 0.03, 31, mat(0xffc52e, { roughness: 0.8 }), -35.2, PLAT + 0.015, -4, false);
    neon('LUNA SQUARE', CYAN, -40, 5.2, -14.6, 5, 0.8, Math.PI, false, false); neon('LUNA SQUARE', CYAN, -40, 5.2, 7.1, 5, 0.8, 0, false, false); neon('MAP', AMBER, -25.34, 2.2, 0, 2.4, 1.6, -Math.PI / 2, false, false);
    b.block(-47.5, 3.24, -4, 4.6, 0.18, 26, 'metal', 'metal', 'ignore'); for (let z = -14; z < 8; z += 4) strip(b, -47.6, 3.1, z, 0.4, 2);
    for (const [z0, z1] of [[-17, -12.5], [-9.7, -3], [-0.2, 5.5]]) { cube(b, 0.05, 1.9, z1 - z0, white, -45.17, 2.05, (z0 + z1) / 2, false); cube(b, 0.06, 0.7, z1 - z0 - 0.8, mat(0xbfe6ff, { emissive: 0x9fd8ff, emissiveIntensity: 0.7 }), -45.15, 2.4, (z0 + z1) / 2, false); cube(b, 0.07, 0.16, z1 - z0, neonMat(PINK, 1.6), -45.14, 1.45, (z0 + z1) / 2, false); }
    for (let z = -15.5; z < 8; z += 2.6) { cube(b, 0.7, 0.12, 1.9, mat(0x7a2f6a, { roughness: 0.8 }), -49.2, PLAT + 0.45, z); cube(b, 0.12, 0.7, 1.9, mat(0x7a2f6a, { roughness: 0.8 }), -49.6, PLAT + 0.8, z); }
    for (const x of [-28.6]) for (const z of [-8, -4, 0, 2.4]) cube(b, 0.5, 0.06, 0.06, neonMat(GREEN, 2), x - 0.4, 0.9, z, false);
    // Arcade: roof lights and game cabinets with glowing screens on the solid rows
    for (const x of [19, 26, 33, 40]) for (const z of [-26, -17, -8]) { strip(b, x, 3.68, z, 2, 0.2); }
    const cab = (x: number, z: number, ry: number, i: number) => { const g = new THREE.Group(), c = [PINK, CYAN, AMBER, GREEN, VIOLET][i % 5]; const p = (w: number, h: number, d: number, m: THREE.Material, X: number, Y: number, Z: number, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(X, Y, Z); o.rotation.x = rx; g.add(o); }; p(0.76, 0.62, 0.05, neonMat(c, 1.3), 0, 1.4, 0.53, -0.16); p(0.8, 0.26, 0.08, neonMat([AMBER, PINK, CYAN][i % 3], 1.8), 0, 1.78, 0.52); p(0.8, 0.08, 0.36, dark, 0, 0.98, 0.64, 0.2); for (const q of [-0.2, 0.1, 0.24]) p(0.06, 0.06, 0.06, neonMat(q < 0 ? RED : GREEN, 1.5), q, 1.06, 0.66); g.position.set(x, 0, z); g.rotation.y = ry; g.updateMatrixWorld(true); for (const o of [...g.children] as THREE.Mesh[]) { o.geometry.applyMatrix4(o.matrixWorld); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); b.group.add(o); } };
    let n = 0; for (const z of [-13.4, -20]) for (let k = 0; k < 5; k++) for (const e of [0, Math.PI]) cab(19.3 + k * 1.08, z, e, n++);
    for (const [z0, k0] of [[-26.2, 5], [-18, 4]]) for (let k = 0; k < k0; k++) for (const e of [Math.PI / 2, -Math.PI / 2]) cab(39.6, z0 + k * 1.05, e, n++);
    neon('PRIZES', AMBER, 30.5, 2.8, -4.4, 4, 0.8, Math.PI, false, false); neon('PLAY', CYAN, 22, 2.8, -29.6, 5, 0.9, 0, false, false); cube(b, 29.4, 0.02, 25.4, mat(0x2a2346, { roughness: 0.35, metalness: 0.2 }), 29, 0.012, -17, false);
    pool(21.5, -16.7, 9, 8, PINK, 0.4, 0.04); pool(38, -20, 7, 12, CYAN, 0.4, 0.04); pool(30.6, -9, 10, 5, AMBER, 0.3, 0.04);
    // Roof landing, stalls with awnings, lanterns across the market
    [[-17, -8, 2.4, 4.6, PINK], [-7, 5.6, 4.6, 2.4, CYAN], [-18.5, 21, 2.4, 4.6, AMBER], [-7, -30, 4.6, 2.4, GREEN], [-6, 33, 4.6, 2.4, PINK]].forEach(([x, z, w, d, c]) => { for (const e of [-1, 1]) for (const q of [-1, 1]) cube(b, 0.07, 2.5, 0.07, steel, x + e * (w / 2 - 0.2), 1.25, z + q * (d / 2 - 0.2)); cube(b, w, 0.1, d, mat(c, { roughness: 0.8 }), x, 2.55, z); cube(b, w * 0.8, 0.06, 0.08, neonMat(c), x, 2.44, z, false); pool(x, z, w * 2.2, d * 2.2, c, 0.34); });
    for (const z of [28, 40]) { bar(b, [-27, 6, z], [-3, 6, z], 0.02, dark); for (let x = -25; x < -4; x += 3) { const o = add(b, new THREE.SphereGeometry(0.28, 12, 8), mat([0xd8202c, 0xe07a10][Math.abs(x) % 2], { emissive: [0xd8202c, 0xe07a10][Math.abs(x) % 2], emissiveIntensity: 0.9, roughness: 0.6 }), x, 5.6, z, false); o.scale.y = 1.2; } }
    // Monorail: beam on the pillars and a train that passes overhead
    cube(b, 1.2, 1, 130, steel, -12, 9.5, 0); cube(b, 0.1, 0.12, 130, neonMat(VIOLET, 2.4), -11.36, 9.5, 0, false); cube(b, 0.1, 0.12, 130, neonMat(VIOLET, 2.4), -12.64, 9.5, 0, false);
    const train = new THREE.Group(); for (let i = 0; i < 4; i++) { const p = (w: number, h: number, d: number, m: THREE.Material, y: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(0, y, i * 9.4 - 14); train.add(o); }; p(2.6, 2.6, 9, white, 11.4); p(2.66, 0.9, 8.2, mat(0xffe6b8, { emissive: 0xffdca0, emissiveIntensity: 1.6 }), 11.8); p(2.68, 0.14, 9, neonMat(PINK), 10.7); } b.group.add(train);
    // Coloured light in the four busiest spots, and long streaks of it on the wet street
    for (const [x, y, z, c, i] of [[-15, 5, 27, 0xff9a4a, 70], [29, 5.4, 0.5, 0xff4ab8, 70], [-19, 5.5, -4, 0x4ad4ff, 80], [-4, 5, -34, 0xa070ff, 70]] as const) { const l = new THREE.PointLight(c, i, 26, 1.5); l.position.set(x, y, z); b.group.add(l); }
    for (const [x, z, w, d, c] of [[-15, 28, 24, 5, AMBER], [-15, 40, 24, 5, RED], [-5.5, 20, 6, 16, PINK], [-5, -17, 6, 18, VIOLET], [-19, -30, 9, 12, GREEN], [-14, 6, 10, 10, CYAN], [0, 36, 14, 8, PINK], [15, 33, 14, 7, GREEN], [26, -35.4, 16, 6, CYAN], [-34, -33, 16, 7, VIOLET], [48, -12, 7, 26, VIOLET], [50, 24, 9, 16, AMBER], [-54, 0, 7, 40, PINK], [6, 4, 10, 8, AMBER]] as const) pool(x, z, w, d, c, 0.34);
    // Cars, crossings, lamps
    ([[-20.6, -32, 'z', 0x8f1f3a], [-3.6, -40, 'z', 0x20304f], [-20.6, 12, 'z', 0xd8dde4], [47, -30, 'z', 0x2b6f7a], [-14, 44, 'x', 0x5b2a7a], [30, 40, 'x', 0xe0a81e], [40, 48, 'x', 0x2a2f3a]] as const).forEach(([x, z, a, c]) => car(b, x, z, a, c));
    for (let z = -52; z < 56; z += 6) paint(b, -9, z, 0.18, 3, 0xaeb4c8); for (let i = 0; i < 7; i++) { paint(b, -22 + i * 3, 1.5, 1.1, 5, 0xaeb4c8); }
    for (const [x, z, c] of [[-22.5, -40, 0xffc890], [-2.8, 9, 0xffc890], [-23, 24, 0xbfe0ff], [10, 31, 0xffc890], [46, 4, 0xbfe0ff], [56, -28, 0xffc890], [18, -35, 0xbfe0ff], [30, 32, 0xffc890], [-55, 20, 0xbfe0ff], [-55, -30, 0xffc890]] as const) lamp(b, x, z, 6, c);
    // Skyline all round
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, r = 98 + (i % 3) * 20, h = 26 + rnd() * 44, w = 11 + rnd() * 8, m = cube(b, w, h, w, facade, Math.cos(a) * r, h / 2, Math.sin(a) * r, false); sizeUv(m); if (i % 3 === 0) cube(b, w + 0.4, 0.5, w + 0.4, neonMat([PINK, CYAN, VIOLET, AMBER][i % 4], 1.8), Math.cos(a) * r, h, Math.sin(a) * r, false); }
    const ground = add(b, new THREE.RingGeometry(58, 220, 40), mat(0x14172a, { roughness: 0.7 }), 0, -0.1, 0, false); ground.rotation.x = -Math.PI / 2;
    // Rain round the camera; none under a roof
    const N = 620, R = 15, H = 12, pos = new Float32Array(N * 6), drop = Array.from({ length: N }, () => [(Math.random() - 0.5) * 2 * R, Math.random() * H, (Math.random() - 0.5) * 2 * R]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xaec6ff, transparent: true, opacity: 0.36, depthWrite: false })); rain.frustumCulled = false; b.group.add(rain);
    const upDir = new THREE.Vector3(0, 1, 0); let check = 0;
    return (dt, time, cam) => {
      check -= dt; if (check <= 0) { check = 0.15; rain.visible = !b.physics.raycast(cam, upDir, 40); }
      if (rain.visible) {
        rain.position.set(cam.x, Math.max(0, cam.y - 5), cam.z);
        for (let i = 0; i < N; i++) { const d = drop[i]; d[1] -= dt * 17; if (d[1] < 0) d[1] += H; pos.set([d[0], d[1], d[2], d[0] + 0.05, d[1] + 0.5, d[2]], i * 6); }
        geo.attributes.position.needsUpdate = true;
      }
      train.position.set(-12, 0, ((time * 22) % 420) - 210);
      flick.color.setScalar(Math.sin(time * 31) * Math.sin(time * 7.3) > 0.72 ? 0.35 : 1.5);
    };
  },
};

// ---------------- RED CANYON ----------------
const MESA = 4.4;
const rock = (x: number, z: number, w: number, d: number, h: number): Solid => W(x, z, w, d, h, 'sandstone');
const mesa = (x: number, z: number, w: number, d: number): Solid => ({ x, z, w, d, h: MESA, tex: 'sandstone', kind: 'elevated', surface: 'stone' });
const CANYON: MapSpec = {
  meta: {
    id: 'canyon', name: 'RED CANYON', subtitle: 'Rope Bridge · Mine Tunnels · Timber Store', theme: 'BIG MAP · 8v8', teamSize: 8,
    bounds: { minX: -60, maxX: 60, minZ: -58, maxZ: 58 }, radarScale: 1.15, shadowHalfW: 72, shadowHalfH: 70,
    fogColor: 0xe8b48c, fogDensity: 0.0038, accent: '#e2603a',
    atmo: { sun: { color: 0xffe2b8, intensity: 3.1, pos: [34, 42, 18] }, hemi: { sky: 0xd4e2ff, ground: 0xb0653f, intensity: 0.95 } },
  },
  floor: { tex: 'sandFloor', tile: 4 }, perimeterTex: 'sandstone', perimeterH: 10, barrierH: 20,
  solids: [
    // Two mesas with a gorge between them; a tunnel runs through each
    mesa(-19, -7, 22, 10), mesa(-19, 8, 22, 12), slab(-19, 0, 22, 4.1, MESA, 'planks', 'wood'),
    mesa(12.5, -1, 9, 26), mesa(25.5, -1, 9, 26), slab(19, -1, 4.1, 26, MESA, 'planks', 'wood'),
    slab(0, 0, 16.2, 2.6, MESA, 'planks', 'wood'), at(L(0, 1.26, 16, 0.08, 0.95, 'planks'), MESA), at(L(0, -1.26, 16, 0.08, 0.95, 'planks'), MESA),
    at(rock(-14, -8.5, 3, 2.4, 1.5), MESA), at(rock(-24, 4.6, 2.4, 3, 1.4), MESA), at(C(-13, 9.4, 1.2), MESA), at(rock(13, 6.6, 3, 2.4, 1.5), MESA), at(rock(25.4, -10.6, 2.6, 2.2, 1.4), MESA), at(C(13.4, -7.4, 1.2), MESA),
    // Rock islands and side walls
    rock(0, -22, 7, 6, 7), rock(-1, 23, 8, 6, 6.5), rock(-17, -31, 8, 7, 8), rock(9.5, -33, 7, 6, 7), rock(-17, 31, 9, 6, 7), rock(9, 34, 7, 6, 6.5),
    rock(-49, 0, 7, 13, 8), rock(50, -1, 7, 13, 8), rock(-33, -28, 4, 9, 6), rock(30, -38, 4, 8, 6), rock(-31, 44, 10, 5, 6.5), rock(31, 46, 9, 5, 6),
    L(-4.4, -8, 3.4, 1.6, 1.2, 'sandstone'), L(4, 8.5, 1.6, 3, 1.2, 'sandstone'), L(-2, 14, 3, 1.4, 1.1, 'sandstone'),
    // Mine yard (site A)
    W(-54, -36, 9, 9, 6, 'planks', 'wood'), W(-39, -42, 8, 5, 4.4, 'planks', 'wood'), L(-50.5, -20, 1.4, 4.4, 1.2, 'planks'), L(-41, -17.4, 4, 1.2, 1.2, 'planks'), C(-38.6, -29, 1.3), C(-49.4, -28, 1.2), C(-54, -14, 1.3),
    // Timber store (site B): four doorways and a loft
    wx(34, 41, -38, 5, 'planks'), wx(45, 54, -38, 5, 'planks'), wx(34, 44, -18, 5, 'planks'), wx(48, 54, -18, 5, 'planks'), wz(-38, -24, 34, 5, 'planks'), wz(-20, -18, 34, 5, 'planks'), wz(-38, -26, 54, 5, 'planks'), wz(-22, -18, 54, 5, 'planks'),
    slab(43.9, -35.6, 19.4, 4.4, 2.8, 'planks', 'wood'), at(L(45.4, -33.5, 16.2, 0.12, 0.95, 'planks'), 2.8),
    L(50.6, -30, 1.4, 4, 1.2, 'crate'), L(39.6, -29.6, 3, 1.2, 1.2, 'crate'), C(38.4, -21.4, 1.3), C(50.4, -20.6, 1.2), at(C(50, -36, 1.1), 2.8),
    // Settlement on the T side
    W(-46, 24, 9, 8, 5, 'planks', 'wood'), W(-52, 42, 8, 8, 4.6, 'planks', 'wood'), W(45, 23, 10, 8, 5, 'planks', 'wood'), W(50, 42, 8, 9, 4.6, 'planks', 'wood'), W(-10, 42, 7, 5, 4.2, 'planks', 'wood'),
    L(-26, 26, 3.4, 1.2, 1.2, 'planks'), L(34, 33, 3.4, 1.2, 1.2, 'planks'), C(-38, 14, 1.3), C(39.4, 3.5, 1.3), C(4, 28.8, 1.2), C(-6, -33, 1.2), C(24, -44, 1.2), L(0, -42, 4, 1.2, 1.2, 'planks'), C(-26, -20, 1.2), C(-37, -4, 1.2), C(56, 16, 1.2),
  ],
  stairs: [
    [-38.2, 8, '+x', 3.2, 8.2, 0, MESA, 'sandstone', 'stone', true], [-20, -20.4, '+z', 3.2, 8.4, 0, MESA, 'sandstone', 'stone', true],
    [38.2, -8, '-x', 3.2, 8.2, 0, MESA, 'sandstone', 'stone', true], [26, 20.4, '-z', 3.2, 8.4, 0, MESA, 'sandstone', 'stone', true], [35.6, -27.2, '-z', 2.2, 6.2, 0, 2.8, 'planks', 'wood', true],
  ],
  decals: [],
  sites: [{ id: 'A', x: -44.4, z: -24.4 }, { id: 'B', x: 44.6, z: -25.6 }],
  navPaths: [
    [[-39.6, 8], [-37.4, 8], [-35, 8], [-32.6, 8], [-28, 8], [-20, 9], [-15, 4], [-11, 0], [-7, 0], [0, 0], [7, 0], [11, 0]], [[-20, -22], [-20, -19.6], [-20, -17], [-20, -14.4], [-20, -10], [-19, -4], [-15, 4]],
    [[39.6, -8], [37.4, -8], [35, -8], [32.6, -8], [28, -7], [20, -4], [11, 0]], [[26, 22], [26, 19.6], [26, 17], [26, 14.4], [26, 10], [20, 3], [11, 0]], [[35.6, -25.6], [35.6, -28], [35.6, -30.4], [35.6, -32.4], [36.2, -35.4], [43, -35.8], [48, -35.8]],
  ],
  ct: row('ct', -54, [0, 4, -4, 8, -8, 12, -12, 16]), t: row('t', 54, [0, -4, 4, -8, 8, -12, 12, -16]),
  extraDm: [sp(-56, 14, 't'), sp(56, 8, 't'), sp(-24, -26, 'ct'), sp(38, 28, 't'), sp(56, -44, 'ct')],
  zones: [
    { name: 'A MINE YARD', minX: -60, maxX: -31, minZ: -46, maxZ: -12 }, { name: 'B TIMBER STORE', minX: 34, maxX: 54, minZ: -38, maxZ: -18 }, { name: 'WEST MESA', minX: -30, maxX: -8, minZ: -12, maxZ: 14 }, { name: 'EAST MESA', minX: 8, maxX: 30, minZ: -14, maxZ: 12 },
    { name: 'GORGE', minX: -8, maxX: 8, minZ: -20, maxZ: 20 }, { name: 'CT RIDGE', minX: -60, maxX: 60, minZ: -58, maxZ: -20 }, { name: 'WEST PASS', minX: -60, maxX: -30, minZ: -12, maxZ: 18 }, { name: 'EAST PASS', minX: 30, maxX: 60, minZ: -20, maxZ: 18 }, { name: 'T SETTLEMENT', minX: -60, maxX: 60, minZ: 12, maxZ: 58 },
  ],
  routes: CANYON_ROUTES.map(([t, v, p]) => patrol(t, v, p)),
  orbit: { r: 72, h: 46 },
  extras: b => {
    const timber = mat(0x6d4a2e, { roughness: 0.9 }), pale = mat(0x9a7348, { roughness: 0.92 }), iron = mat(0x4a4745, { metalness: 0.7, roughness: 0.5 }), rope = mat(0xb99a66, { roughness: 1 }), dark = mat(0x1a1512, { roughness: 1 }), lit = mat(0xffd08a, { emissive: 0xffb050, emissiveIntensity: 2.4 });
    // Red sand
    const sand = texturedMaterial('sandFloor', 120, 116, 4, { color: 0xe39a74 });
    b.group.children.forEach(o => { const m = o as THREE.Mesh; if (m.isMesh && isTex(m, 'sandFloor')) m.material = sand; });
    // Every sandstone block becomes layered rock. Points move with their place in the world, so faces stay joined.
    const skin = texturedMaterial('sandFloor', 1, 1, 1, { vertexColors: true, flatShading: true, color: 0xffffff }); skin.normalMap = null;
    const layers = [0xa8482c, 0xc4633a, 0xb5502f, 0xd98a58, 0xa3422a, 0xcf7446, 0xe2a578, 0xb0502f].map(c => new THREE.Color(c));
    const tiles = new Map<string, THREE.BufferGeometry[]>(), col = new THREE.Color();
    const rocky = (x: number, y: number, z: number, w: number, h: number, d: number, amp: number, step = 1.5) => {
      const seg = (v: number) => Math.max(1, Math.min(40, Math.round(v / step)));
      const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d)).toNonIndexed(), p = g.attributes.position, uv = g.attributes.uv, c = new Float32Array(p.count * 3), flatTop = y + h / 2;
      const nrm = g.attributes.normal.clone();
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z;
        const ledge = Math.sin(Y * 2.1 + Math.sin(X * 0.13 + Z * 0.11) * 1.5) * 0.35, n = Math.sin(X * 0.71 + Z * 0.37 + Y * 0.33) * 0.6 + Math.sin(X * 1.63 - Z * 1.31 + Y * 0.9) * 0.4;
        const out = amp * (0.25 + 0.45 * n + ledge), edge = amp > 0.5 ? 1 : 0.6;
        const sx = Math.abs(p.getX(i)) > w / 2 - 0.01 ? Math.sign(p.getX(i)) : 0, sz = Math.abs(p.getZ(i)) > d / 2 - 0.01 ? Math.sign(p.getZ(i)) : 0;
        const ny = Y > flatTop - 0.01 && amp > 0.45 ? Y + n * amp * 1.4 : Y;
        uv.setXY(i, Math.abs(nrm.getY(i)) > 0.5 ? X / 3.5 : (X + Z) / 3.5, Math.abs(nrm.getY(i)) > 0.5 ? Z / 3.5 : Y / 3.5);
        p.setXYZ(i, X + sx * out * edge, ny, Z + sz * out * edge);
        const band = (Y + Math.sin(X * 0.09) * 0.5 + Math.sin(Z * 0.12) * 0.5 + 40) / 1.15, k = Math.floor(band), f = Math.min(1, (band - k) * 4);
        col.copy(layers[k % 8]).lerp(layers[(k + 1) % 8], f); if (Math.abs(nrm.getY(i)) > 0.5) col.lerp(layers[3], 0.55); { const q = (col.r + col.g + col.b) / 3; col.lerp(new THREE.Color(q, q, q), 0.16); } col.multiplyScalar(1.5); c.set([col.r, col.g, col.b], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
      const key = Math.floor(x / 60) + '|' + Math.floor(z / 60) + (Math.abs(x) > 62 || Math.abs(z) > 60 ? 'far' : ''); const l = tiles.get(key); if (l) l.push(g); else tiles.set(key, [g]);
    };
    for (const o of [...b.group.children] as THREE.Mesh[]) if (o.isMesh && o.geometry instanceof THREE.BoxGeometry && isTex(o, 'sandstone')) {
      const { width: w, height: h, depth: d } = o.geometry.parameters; b.group.remove(o);
      const step = w < 1 || d < 1 || h < 1 && w < 4; rocky(o.position.x, o.position.y, o.position.z, w, h, d, step ? 0.05 : Math.max(w, d) > 100 ? 0.9 : Math.min(w, h, d) < 2 ? 0.16 : 0.4, Math.max(w, d) > 100 ? 3 : 1.5);
    }
    // Cliffs and buttes beyond the edge
    let s = 9; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) { const side = i % 4, t = -62 + Math.floor(i / 4) * 21 + rnd() * 6, h = 15 + rnd() * 15, k = 72 + rnd() * 5, w = 20 + rnd() * 6; rocky(side < 2 ? (side ? k : -k) : t, h / 2 - 1, side < 2 ? t : (side === 2 ? k : -k), side < 2 ? 18 : w, h, side < 2 ? w : 18, 1.7, 3.4); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.3, h = 34 + rnd() * 26, w = 22 + rnd() * 20; rocky(Math.cos(a) * 160, h / 2 - 2, Math.sin(a) * 160, w, h, w * 0.8, 3, 7); }
    for (const [k, l] of tiles) { const m = add(b, mergeGeometries(l)!, skin, 0, 0, 0, !k.endsWith('far')); m.userData.s2SkipMerge = true; }
    const plain = add(b, new THREE.RingGeometry(58, 320, 40), mat(0xb9673f, { roughness: 1 }), 0, -0.12, 0, false); plain.rotation.x = -Math.PI / 2;
    // Rope bridge: planks, sagging hand ropes, posts and hangers
    for (let x = -8; x <= 8; x += 0.42) cube(b, 0.36, 0.07, 2.7, Math.round(x * 10) % 3 ? timber : pale, x, MESA + 0.03 + Math.sin(x * 9) * 0.01, Math.sin(x * 5) * 0.04);
    for (const z of [-1.32, 1.32]) {
      for (const x of [-8.3, 8.3]) { add(b, new THREE.CylinderGeometry(0.13, 0.16, 2.4, 10), timber, x, MESA + 1.2, z); }
      const y = (x: number) => MESA + 1.05 + (x / 8.3) ** 2 * 1.05;
      for (let x = -8.3; x < 8.2; x += 1.185) { bar(b, [x, y(x), z], [x + 1.186, y(x + 1.186), z], 0.045, rope); bar(b, [x, y(x), z], [x, MESA, z], 0.02, rope); bar(b, [x, MESA + 0.5, z], [x + 1.186, MESA + 0.5, z], 0.025, rope); }
      bar(b, [-8, MESA - 0.45, z], [8, MESA - 0.45, z], 0.07, rope);
    }
    // Tunnel timbering, lanterns and a track for the ore carts
    const frame = (x: number, z: number, along: 'x' | 'z') => { for (const e of [-1.8, 1.8]) { cube(b, 0.28, 3.7, 0.28, timber, along === 'x' ? x : x + e, 1.85, along === 'x' ? z + e : z); } cube(b, along === 'x' ? 0.3 : 4, 0.3, along === 'x' ? 4 : 0.3, timber, x, 3.75, z); };
    for (let x = -29.6; x < -8; x += 4.24) { frame(x, 0, 'x'); if (x > -29 && x < -9) { cube(b, 0.16, 0.24, 0.16, lit, x, 3.4, 1.5, false); glow(b, x, 3.35, 1.4, 0xffb060, 1.8); } }
    for (let z = -13.6; z < 12; z += 4.24) { frame(19, z, 'z'); if (z > -13 && z < 11) { cube(b, 0.16, 0.24, 0.16, lit, 17.5, 3.4, z, false); glow(b, 17.6, 3.35, z, 0xffb060, 1.8); } }
    for (const [x, z] of [[-19, 0], [19, -1]]) { const l = new THREE.PointLight(0xffa850, 16, 15, 1.7); l.position.set(x, 2.8, z); b.group.add(l); }
    for (const e of [-0.45, 0.45]) { cube(b, 0.08, 0.1, 78, iron, 19 + e, 0.1, 0, false); cube(b, 52, 0.1, 0.08, iron, -28, 0.1, -13.9 + e, false); } for (let z = -38.5; z < 39; z += 1.1) cube(b, 1.4, 0.06, 0.22, timber, 19, 0.04, z, false); for (let x = -53.5; x < -2; x += 1.1) cube(b, 0.22, 0.06, 1.4, timber, x, 0.04, -13.9, false);
    const wheel = new THREE.CylinderGeometry(0.19, 0.19, 0.1, 14), ore = mat(0xc98a3a, { metalness: 0.5, roughness: 0.5, flatShading: true });
    const cart = (x: number, z: number, along: 'x' | 'z') => { const [w, d] = along === 'x' ? [1.7, 1.1] : [1.1, 1.7]; cube(b, w, 0.75, d, iron, x, 0.78, z); cube(b, w + 0.12, 0.08, d + 0.12, timber, x, 1.16, z); for (const e of [-1, 1]) for (const q of [-1, 1]) { const o = add(b, wheel, dark, x + e * w * 0.3, 0.27, z + q * d * 0.3, false); if (along === 'x') o.rotation.x = Math.PI / 2; else o.rotation.z = Math.PI / 2; } for (let i = 0; i < 7; i++) add(b, new THREE.DodecahedronGeometry(0.22 + (i % 3) * 0.05), ore, x + Math.cos(i * 2.4) * w * 0.27, 1.22, z + Math.sin(i * 2.4) * d * 0.27); solid(b, x, 0.7, z, w, 1.4, d); };
    cart(19, 25, 'z'); cart(19, -27, 'z'); cart(-45, -13.9, 'x'); cart(-28.6, -13.9, 'x');
    // Mine head: derrick with a turning wheel, ore heaps
    const hx = -54, hz = -26; for (const e of [-1, 1]) for (const q of [-1, 1]) bar(b, [hx + e * 2.2, 0, hz + q * 2.2], [hx + e * 0.8, 11, hz + q * 0.8], 0.17, timber);
    for (const y of [2.6, 5.4, 8.2]) { const r = 2.2 - y * 0.127; for (const e of [-1, 1]) { cube(b, r * 2, 0.18, 0.18, timber, hx, y, hz + e * r); cube(b, 0.18, 0.18, r * 2, timber, hx + e * r, y, hz); bar(b, [hx - r, y, hz + e * r], [hx + r * 0.85, y + 2.7, hz + e * r * 0.85], 0.07, timber); } }
    solid(b, hx, 1.5, hz, 3.6, 3, 3.6); add(b, new THREE.CylinderGeometry(1.5, 1.7, 1, 16), pale, hx, 0.5, hz);
    const big = new THREE.Group(); big.add(new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.1, 8, 30), iron)); for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.08), iron); o.rotation.z = i * Math.PI / 4; big.add(o); } big.position.set(hx, 11.6, hz); b.group.add(big);
    for (const [x, z, r] of [[-57, -46, 2.6], [-36.4, -36, 1.3], [-58, -8, 1.6]]) { const m = add(b, new THREE.ConeGeometry(r * 1.3, r, 9, 3), mat(0x8a5a36, { roughness: 1, flatShading: true }), x, r / 2, z); m.rotation.y = x; b.physics.addBox(new THREE.Vector3(x, r * 0.35, z), new THREE.Vector3(r * 1.5, r * 0.7, r * 1.5), 'stone', 'cover'); }
    // Pitched roofs, porches, doors and windows on the timber buildings
    const roof = (x: number, z: number, w: number, d: number, y: number) => { const along = w >= d, len = (along ? w : d) + 1, span = (along ? d : w) + 1.2, rise = span * 0.24; const sh = new THREE.Shape(); sh.moveTo(-span / 2, 0); sh.lineTo(0, rise); sh.lineTo(span / 2, 0); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); const m = add(b, g, mat(0x7d4a38, { roughness: 0.75, metalness: 0.25 }), x, y, z); if (along) m.rotation.y = Math.PI / 2; };
    ([[-54, -36, 9, 9, 6], [-39, -42, 8, 5, 4.4], [-46, 24, 9, 8, 5], [-52, 42, 8, 8, 4.6], [45, 23, 10, 8, 5], [50, 42, 8, 9, 4.6], [-10, 42, 7, 5, 4.2]] as const).forEach(([x, z, w, d, h], i) => {
      roof(x, z, w, d, h);
      for (const f of [-1, 1]) { const Z = z + f * (d / 2 + 0.04); cube(b, 1.2, 2.2, 0.08, dark, x, 1.1, Z, false); cube(b, 1.5, 0.14, 0.14, pale, x, 2.28, Z); for (const e of [-1, 1]) { cube(b, 0.14, 2.3, 0.14, pale, x + e * 0.68, 1.15, Z); const X = x + e * w * 0.3; cube(b, 1.1, 1, 0.06, i % 2 ? lit : dark, X, 1.9, Z, false); cube(b, 1.3, 0.12, 0.14, pale, X, 2.45, Z); cube(b, 1.3, 0.12, 0.2, pale, X, 1.35, Z); cube(b, 0.07, 1, 0.1, pale, X, 1.9, Z); } }
    });
    for (const [x, z, w, d] of [[43, -38, 4, 0.6], [46, -18, 4, 0.6], [34, -22, 0.6, 4], [54, -24, 0.6, 4]]) b.block(x, 4.2, z, w, 1.6, d, 'planks', 'wood', 'ignore');
    b.block(44, 5.1, -28, 20.8, 0.2, 20.8, 'planks', 'wood', 'ignore'); roof(44, -28, 20.4, 20.4, 5.2); for (let x = 36; x < 54; x += 3) cube(b, 0.2, 0.26, 19.6, timber, x, 4.86, -28);
    for (const [x, z] of [[40, -24], [48, -24], [44, -31]]) { bar(b, [x, 4.9, z], [x, 4, z], 0.02, dark); cube(b, 0.22, 0.3, 0.22, lit, x, 3.85, z, false); glow(b, x, 3.8, z, 0xffb060, 2.2); } const hall = new THREE.PointLight(0xffb468, 22, 20, 1.6); hall.position.set(44, 3.9, -26); b.group.add(hall);
    sign(b, 'TIMBER STORE', 46, 4.6, -17.62, 7, 0.9, 0, '#5d3a22', '#f0d9ac'); sign(b, 'COPPER HOLLOW MINE', -39, 3.7, -39.42, 6, 0.8, 0, '#5d3a22', '#f0d9ac'); sign(b, 'B', 33.62, 4.2, -22, 1.4, 1.2, -Math.PI / 2, '#1b4f78'); sign(b, 'A', -31.3 + 0.1, 3, -28, 1.4, 1.2, Math.PI / 2, '#a8601a');
    // Water tower, wind pump, barrels, cacti, tumbleweed
    for (const e of [-1, 1]) for (const q of [-1, 1]) bar(b, [34 + e * 1.4, 0, 22 + q * 1.4], [34 + e, 5, 22 + q], 0.13, timber); add(b, new THREE.CylinderGeometry(1.9, 1.9, 2.8, 24), pale, 34, 6.4, 22); add(b, new THREE.ConeGeometry(2.2, 1.1, 24), mat(0x7d4a38, { roughness: 0.75, metalness: 0.25 }), 34, 8.35, 22); for (const y of [5.4, 6.4, 7.4]) add(b, new THREE.TorusGeometry(1.92, 0.04, 5, 28), iron, 34, y, 22, false).rotation.x = Math.PI / 2; solid(b, 34, 1.4, 22, 2.6, 2.8, 2.6);
    for (const e of [-1, 1]) for (const q of [-1, 1]) bar(b, [-34 + e * 1.1, 0, 32 + q * 1.1], [-34, 9, 32], 0.08, iron); solid(b, -34, 1.2, 32, 1.8, 2.4, 1.8);
    const vane = new THREE.Group(); for (let i = 0; i < 12; i++) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.5, 0.04), mat(0xb8b0a4, { metalness: 0.5, roughness: 0.5 })); o.position.set(Math.sin(i / 6 * Math.PI) * 1.05, Math.cos(i / 6 * Math.PI) * 1.05, 0); o.rotation.set(0, 0.4, -i / 6 * Math.PI); vane.add(o); } vane.position.set(-34, 9.1, 32.3); b.group.add(vane);
    for (const [x, z] of [[-41, 28.6], [39.2, 27.8], [-34.6, -40], [36, -40.6], [-14.4, 38.6], [55.4, -16]]) { for (const [dx, dz] of [[0, 0], [0.85, 0.2]]) { add(b, new THREE.CylinderGeometry(0.36, 0.36, 1.05, 18), timber, x + dx, 0.52, z + dz); for (const y of [0.22, 0.82]) add(b, new THREE.TorusGeometry(0.365, 0.022, 5, 20), iron, x + dx, y, z + dz, false).rotation.x = Math.PI / 2; } solid(b, x + 0.42, 0.52, z + 0.1, 1.5, 1.04, 0.9); }
    const cactus = mat(0x5f7d45, { roughness: 0.9 }); const cact = (x: number, z: number, h: number, y = 0) => { add(b, new THREE.CapsuleGeometry(0.24, h, 5, 10), cactus, x, y + h / 2, z); for (const e of [-1, 1]) { const q = h * (e > 0 ? 0.5 : 0.38); const o = add(b, new THREE.CapsuleGeometry(0.14, 0.5, 4, 8), cactus, x + e * 0.42, y + q, z); o.rotation.z = Math.PI / 2; add(b, new THREE.CapsuleGeometry(0.14, h * 0.32, 4, 8), cactus, x + e * 0.72, y + q + h * 0.18, z); } solid(b, x, y + h / 2, z, 0.5, h, 0.5); };
    cact(-26, 18, 2.6); cact(6.4, -17, 2.2); cact(41, 40, 2.8); cact(-58, 30, 3); cact(58, -52, 2.8); cact(-28, 12, 1.8, MESA); cact(28.6, 5, 1.8, MESA); cact(-46, -52, 2.6);
    const weeds = [0, 1, 2].map(i => { const w = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshStandardMaterial({ color: 0xa88450, wireframe: true, roughness: 1 })); w.userData.s2SkipMerge = true; w.userData.z = [17.5, -46, 47][i]; b.group.add(w); return w; });
    for (const [x, z] of [[-30, -36], [30, 15], [-36, 37], [32, -15]]) lamp(b, x, z, 4.4, 0xffb868);
    return (_dt, time) => { big.rotation.z = time * 0.7; vane.rotation.z = -time * 1.6; weeds.forEach((w, i) => { const x = ((time * 2.6 + i * 43) % 112) - 56; w.position.set(x, 0.42 + Math.abs(Math.sin(time * 3 + i)) * 0.35, w.userData.z + Math.sin(time * 0.5 + i) * 0.8); w.rotation.z = -x * 2; }); };
  },
};

export const NEON_META = metaFor(NEON), CANYON_META = metaFor(CANYON);
export const buildNeon = (p: PhysicsWorld) => build(NEON, p);
export const buildCanyon = (p: PhysicsWorld) => build(CANYON, p);
