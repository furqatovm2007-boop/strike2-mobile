import * as THREE from 'three';
import { texturedMaterial, type TextureKind } from '../textures/ProceduralTextures';
import type { MapBuilder } from './MapBuilder';
import { add, bar, cube } from './BigKit';
import { mat, type Solid } from './NewMaps';

/** Street architecture for the town maps: facades, arches, roofs, awnings. Decoration sits flat on walls or above head height. */
export type House = [x: number, z: number, w: number, d: number, h: number, color: number];
export interface TownStyle { wall: TextureKind; frame: number; shutter: number[]; plinth: number; trim: number; door: number[]; roof: 'flat' | 'tile'; glass?: number; tile?: number }

const tints = new Map<string, THREE.Material>();
export const tinted = (tex: TextureKind, color: number) => {
  const k = tex + color; let m = tints.get(k);
  if (!m) tints.set(k, m = texturedMaterial(tex, 4, 4, 2, { color }));
  return m;
};
export const houseSolid = ([x, z, w, d, h]: House, tex: TextureKind): Solid => ({ x, z, w, d, h, tex, kind: 'wall', surface: 'stone' });
/** Repeatable random numbers. */
export const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const inside = (s: Solid[], x: number, y: number, z: number) => s.some(o => { const y0 = o.y ?? 0; return Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2 && y > y0 && y < y0 + o.h; });

/** Doors, shuttered windows, balconies, plinth and cornice on every free face of a house. */
export function facade(b: MapBuilder, H: House, st: TownStyle, solids: Solid[], opts: { box?: boolean; faces?: string; doors?: boolean } = {}) {
  const [x, z, w, d, h, color] = H, r = dice(Math.abs(Math.round(x * 131 + z * 977)) + 11);
  const wall = tinted(st.wall, color), trim = mat(st.trim, { roughness: 0.9 }), frame = mat(st.frame, { roughness: 0.75 }), glass = mat(st.glass ?? 0x2b3a44, { metalness: 0.7, roughness: 0.12 }), iron = mat(0x25282b, { metalness: 0.7, roughness: 0.5 });
  if (opts.box) cube(b, w, h, d, wall, x, h / 2, z);
  else for (const o of b.group.children as THREE.Mesh[]) if (o.isMesh && o.geometry instanceof THREE.BoxGeometry && o.position.x === x && o.position.z === z && o.geometry.parameters.width === w && o.geometry.parameters.depth === d) o.material = wall;
  cube(b, w + 0.12, 0.62, d + 0.12, mat(st.plinth, { roughness: 1 }), x, 0.31, z);
  cube(b, w + 0.3, 0.16, d + 0.3, trim, x, h - 0.08, z);
  if (h > 5) cube(b, w + 0.14, 0.12, d + 0.14, trim, x, 2.95, z);
  if (st.roof === 'flat') for (const q of [-1, 1]) { cube(b, w + 0.2, 0.55, 0.28, wall, x, h + 0.27, z + q * (d / 2 - 0.05)); cube(b, 0.28, 0.55, d + 0.2, wall, x + q * (w / 2 - 0.05), h + 0.27, z); }
  else if (st.tile !== -1) tileRoof(b, x, z, w + 0.2, d + 0.2, h, st.tile ?? 0xa5523a);
  const shut = mat(st.shutter[Math.floor(r() * st.shutter.length)], { roughness: 0.8 }), leaf = mat(st.door[Math.floor(r() * st.door.length)], { roughness: 0.75 });
  for (const f of ['+x', '-x', '+z', '-z']) {
    if (opts.faces && !opts.faces.includes(f)) continue;
    const ax = f[1] === 'x', sg = f[0] === '+' ? 1 : -1, len = ax ? d : w, n = Math.max(1, Math.floor(len / 2.7)), hang = Math.floor(r() * n);
    // u runs along the face, o sticks out of it
    const put = (u: number, y: number, o: number, lu: number, hh: number, lo: number, m: THREE.Material, shadow = false) => ax
      ? cube(b, lo, hh, lu, m, x + sg * (w / 2 + o), y, z + u, shadow) : cube(b, lu, hh, lo, m, x + u, y, z + sg * (d / 2 + o), shadow);
    const free = (u: number, y: number, o = 0.7) => ![-0.75, 0.75].some(e => inside(solids, ax ? x + sg * (w / 2 + o) : x + u + e, y, ax ? z + u + e : z + sg * (d / 2 + o)));
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + (i + 0.5) * len / n, k = r();
      if (opts.doors !== false && k < 0.3 && free(u, 1) && h > 3) {
        // Panelled door with a stone surround, two steps of planks and an iron knocker
        put(u, 1.16, 0.03, 1.5, 2.32, 0.16, trim); put(u, 1.08, 0.08, 1.12, 2.12, 0.1, leaf);
        for (const q of [-0.27, 0.27]) for (const [y, hh] of [[0.55, 0.7], [1.5, 0.9]]) put(u + q, y, 0.14, 0.4, hh, 0.03, frame);
        put(u + 0.42, 1.08, 0.16, 0.06, 0.16, 0.06, iron); put(u, 2.42, 0.1, 1.7, 0.14, 0.28, trim);
      } else if (k > 0.72 && free(u, 1) && h > 3) {
        // Small barred ground-floor window
        put(u, 1.75, 0.02, 1.0, 0.95, 0.1, trim); put(u, 1.75, 0.06, 0.8, 0.75, 0.06, glass); for (const q of [-0.24, 0, 0.24]) put(u + q, 1.75, 0.11, 0.035, 0.8, 0.035, iron);
      }
      for (let y = 4.15; y < h - 0.7; y += 2.9) {
        if (!free(u, y)) continue;
        const door = i === hang && h - y > 0.9 && free(u, y - 0.6, 1.1), low = door ? y - 0.28 : y, hh = door ? 1.85 : 1.3;
        put(u, low, 0.02, 1.16, hh + 0.2, 0.1, trim); put(u, low, 0.06, 0.92, hh, 0.06, glass);
        put(u, low, 0.1, 0.05, hh, 0.05, frame); put(u, low + 0.1, 0.1, 0.92, 0.05, 0.05, frame);
        for (const q of [-1, 1]) { put(u + q * 0.76, low, 0.05, 0.5, hh, 0.07, shut); for (let s = 0; s < 5; s++) put(u + q * 0.76, low - hh * 0.38 + s * hh * 0.19, 0.1, 0.42, 0.05, 0.03, frame); }
        if (door) {
          // Balcony with an iron rail and a flower box
          put(u, y - 1.28, 0.42, 2.3, 0.14, 0.9, trim, true); put(u, y - 0.3, 0.82, 2.3, 0.05, 0.05, iron); for (let s = 0; s <= 10; s++) put(u - 1.12 + s * 0.224, y - 0.76, 0.82, 0.03, 0.92, 0.03, iron);
          for (const q of [-1.13, 1.13]) { put(u + q, y - 0.3, 0.42, 0.05, 0.05, 0.84, iron); put(u + q, y - 0.76, 0.42, 0.03, 0.92, 0.03, iron); }
        } else { put(u, low - hh / 2 - 0.12, 0.1, 1.4, 0.1, 0.26, trim); }
      }
    }
  }
}

/** Hipped roof of clay tiles with deep eaves. */
export function tileRoof(b: MapBuilder, x: number, z: number, w: number, d: number, y: number, color: number) {
  const m = mat(color, { roughness: 0.92, flatShading: true }), along = w >= d, W = w + 0.9, D = d + 0.9, rise = Math.min(1.9, Math.min(W, D) * 0.24), k = Math.min(W, D) / 2;
  const [L, S] = along ? [W, D] : [D, W], rx = Math.max(0.01, L / 2 - k);
  const P = [[-L / 2, 0, -S / 2], [L / 2, 0, -S / 2], [L / 2, 0, S / 2], [-L / 2, 0, S / 2], [-rx, rise, 0], [rx, rise, 0]], T = [[3, 2, 5], [3, 5, 4], [1, 0, 4], [1, 4, 5], [2, 1, 5], [0, 3, 4], [0, 1, 2], [0, 2, 3]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.flat().flatMap(i => P[i]), 3)); g.computeVertexNormals();
  const o = add(b, g, m, x, y + 0.02, z); if (!along) o.rotation.y = -Math.PI / 2;
  const turn = (px: number, py: number, pz: number): [number, number, number] => along ? [x + px, y + py + 0.03, z + pz] : [x - pz, y + py + 0.03, z + px];
  for (let u = -L / 2 + 0.25; u < L / 2; u += 0.5) { const t = Math.min(1, (L / 2 - Math.abs(u)) / k); for (const q of [-1, 1]) bar(b, turn(u, 0, q * S / 2), turn(u, rise * t, q * S / 2 * (1 - t)), 0.07, m); }
  for (let u = -S / 2 + 0.25; u < S / 2; u += 0.5) { const t = 1 - Math.abs(u) / (S / 2); for (const q of [-1, 1]) bar(b, turn(q * L / 2, 0, u), turn(q * (L / 2 - k * t), rise * t, u), 0.07, m); }
  bar(b, turn(-rx, rise, 0), turn(rx, rise, 0), 0.13, m);
}

/** Round stone arch over a passage. `across` is the axis the opening spans; the pillars and the top are solid. */
export function arch(b: MapBuilder, x: number, z: number, across: 'x' | 'z', width: number, thick: number, spring: number, top: number, m: THREE.Material, trimColor: number, pillar = 0.5) {
  const R = width / 2, rise = Math.min(R, top - spring - 0.4), s = new THREE.Shape();
  s.moveTo(-R - pillar, 0); s.lineTo(-R, 0); s.lineTo(-R, spring); s.absellipse(0, spring, R, rise, Math.PI, 0, true, 0); s.lineTo(R, 0); s.lineTo(R + pillar, 0); s.lineTo(R + pillar, top); s.lineTo(-R - pillar, top); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -thick / 2);
  const o = add(b, g, m, x, 0, z); if (across === 'z') o.rotation.y = Math.PI / 2;
  const box = (u: number, y: number, w: number, h: number) => b.physics.addBox(new THREE.Vector3(across === 'x' ? x + u : x, y, across === 'x' ? z : z + u), across === 'x' ? new THREE.Vector3(w, h, thick) : new THREE.Vector3(thick, h, w), 'stone', 'cover');
  for (const q of [-1, 1]) box(q * (R + pillar / 2), top / 2, pillar, top);
  box(0, (spring + rise * 0.8 + top) / 2, width, top - spring - rise * 0.8);
  // Wedge stones round the opening
  const vm = mat(trimColor, { roughness: 0.95 });
  for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI, u = Math.cos(a) * (R + 0.14), y = spring + Math.sin(a) * (rise + 0.14); const v = cube(b, 0.3, i === 6 ? 0.5 : 0.34, thick + 0.12, vm, across === 'x' ? x + u : x, y, across === 'x' ? z : z - u, false); if (across === 'z') v.rotation.set(0, Math.PI / 2, 0); v.rotateZ(a - Math.PI / 2); }
}

/** Sagging cloth shade on two poles or between walls. */
export function awning(b: MapBuilder, x: number, z: number, w: number, d: number, y: number, colors: [number, number], along: 'x' | 'z' = 'x', sag = 0.35) {
  const n = 8, L = along === 'x' ? w : d, S = along === 'x' ? d : w;
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(L / n, S, 1, 8), p = g.attributes.position; g.rotateX(-Math.PI / 2);
    for (let k = 0; k < p.count; k++) p.setY(k, -sag * (1 - (2 * p.getZ(k) / S) ** 2));
    g.computeVertexNormals(); if (along === 'z') g.rotateY(Math.PI / 2);
    const u = -L / 2 + (i + 0.5) * L / n; add(b, g, mat(colors[i % 2], { roughness: 1, side: THREE.DoubleSide }), along === 'x' ? x + u : x, y, along === 'x' ? z : z + u);
  }
}
/** Rope hung with cloths or bulbs across a street. */
export function rope(b: MapBuilder, a: [number, number, number], e: [number, number, number], hang: number[], bulbs = false) {
  const m = mat(0x2e2a25, { roughness: 1 }), N = 10, pt = (t: number): [number, number, number] => [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.45, a[2] + (e[2] - a[2]) * t];
  for (let i = 0; i < N; i++) bar(b, pt(i / N), pt((i + 1) / N), 0.018, m);
  const alongX = Math.abs(e[0] - a[0]) > Math.abs(e[2] - a[2]);
  hang.forEach((c, i) => { const p = pt((i + 1) / (hang.length + 1)); if (bulbs) add(b, new THREE.SphereGeometry(0.085, 10, 8), mat(c, { emissive: c, emissiveIntensity: 1.6 }), p[0], p[1] - 0.1, p[2], false); else { const hh = 0.7 + (i % 3) * 0.2; cube(b, alongX ? 0.62 : 0.02, hh, alongX ? 0.02 : 0.62, mat(c, { roughness: 1 }), p[0], p[1] - hh / 2, p[2]); } });
}
/** Barrel with hoops (solid). */
export function barrel(b: MapBuilder, x: number, z: number, y = 0, color = 0x6b4a2e) {
  const g = new THREE.LatheGeometry([[0, 0], [0.32, 0], [0.4, 0.28], [0.42, 0.52], [0.4, 0.76], [0.32, 1.04], [0, 1.04]].map(([r, h]) => new THREE.Vector2(r, h)), 16);
  add(b, g, mat(color, { roughness: 0.85 }), x, y, z); for (const h of [0.16, 0.36, 0.68, 0.88]) add(b, new THREE.CylinderGeometry(h > 0.3 && h < 0.7 ? 0.425 : 0.4, h > 0.3 && h < 0.7 ? 0.425 : 0.4, 0.05, 16, 1, true), mat(0x4e5256, { metalness: 0.8, roughness: 0.45 }), x, y + h, z, false);
  b.physics.addBox(new THREE.Vector3(x, y + 0.52, z), new THREE.Vector3(0.74, 1.04, 0.74), 'wood', 'cover');
}
/** Clay pot, empty or with a round shrub. */
export function pot(b: MapBuilder, x: number, z: number, s: number, clay: number, green = 0, y = 0) {
  add(b, new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.34, 0.3], [0.3, 0.55], [0.22, 0.66], [0.28, 0.72], [0.24, 0.72], [0.18, 0.6]].map(([r, h]) => new THREE.Vector2(r * s, h * s)), 16), mat(clay, { roughness: 0.9 }), x, y, z);
  if (green) for (const [dx, dy, dz, r] of [[0, 1.0, 0, 0.36], [0.18, 0.86, 0.1, 0.25], [-0.17, 0.88, -0.08, 0.26]]) add(b, new THREE.IcosahedronGeometry(r * s, 1), mat(green, { roughness: 1, flatShading: true }), x + dx * s, y + dy * s, z + dz * s);
}
/** Flat paving over the ground: slabs of slightly different tone, with a kerb. */
export function paving(b: MapBuilder, x: number, z: number, w: number, d: number, tex: TextureKind, color: number, y = 0.02) {
  const p = add(b, new THREE.PlaneGeometry(w, d), tinted(tex, color), x, y, z, false); p.rotation.x = -Math.PI / 2;
}
