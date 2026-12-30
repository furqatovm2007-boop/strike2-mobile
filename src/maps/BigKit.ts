import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texturedMaterial, type TextureKind } from '../textures/ProceduralTextures';
import { palmCrown } from './Foliage';
import type { BotRoute, MapBuilder, SpawnPoint } from './MapBuilder';
import { mat, sp, type Solid } from './NewMaps';

/** Building blocks shared by the big 8v8 maps. */

export const at = (s: Solid, y: number): Solid => ({ ...s, y });
export const slab = (x: number, z: number, w: number, d: number, top: number, tex: TextureKind, surface: Solid['surface'] = 'concrete'): Solid => ({ x, z, w, d, h: 0.3, y: top - 0.3, tex, kind: 'elevated', surface });
/** Wall along x (or z) from a to b. */
export const wx = (a: number, b: number, z: number, h: number, tex: TextureKind, y = 0, t = 0.6): Solid => ({ x: (a + b) / 2, z, w: b - a, d: t, h, y, tex, kind: 'wall', surface: tex === 'metal' ? 'metal' : 'concrete' });
export const wz = (a: number, b: number, x: number, h: number, tex: TextureKind, y = 0, t = 0.6): Solid => ({ x, z: (a + b) / 2, w: t, d: b - a, h, y, tex, kind: 'wall', surface: tex === 'metal' ? 'metal' : 'concrete' });
export const BOX_TEX: TextureKind[] = ['containerRed', 'containerBlue', 'containerGreen'];
/** Shipping container(s): 12.2 m or 6.1 m long, stacked. */
export const cont = (x: number, z: number, along: 'x' | 'z', color: number, levels = 1, len = 12.2): Solid[] =>
  Array.from({ length: levels }, (_, i) => ({ x, z, w: along === 'x' ? len : 2.5, d: along === 'x' ? 2.5 : len, h: 2.6, y: i * 2.6, tex: BOX_TEX[(color + i) % 3], kind: 'container' as const, surface: 'metal' as const }));
export const row = (team: 'ct' | 't', z: number, xs: number[]): SpawnPoint[] => xs.map(x => sp(x, z, team));
/** There-and-back patrol, so every leg is a walked one. */
export const patrol = (team: 'ct' | 't', variant: number, pts: number[][]): BotRoute => ({
  team, variant,
  waypoints: [...pts, ...pts.slice(1, -1).reverse()].map(([x, z], i) => ({ x, z, speed: 3.4, pause: i && i % 4 === 0 ? 1 : i === pts.length - 1 ? 2.2 : 0.12 })),
});
export const add = (b: MapBuilder, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; b.group.add(o); return o;
};
export const cube = (b: MapBuilder, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, shadow = true) => add(b, new THREE.BoxGeometry(w, h, d), m, x, y, z, shadow);
export const solid = (b: MapBuilder, x: number, y: number, z: number, w: number, h: number, d: number) => b.physics.addBox(new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d), 'metal', 'cover');
/** Straight bar between two points (cables, braces). */
export const bar = (b: MapBuilder, a: [number, number, number], e: [number, number, number], r: number, m: THREE.Material) => {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...e), o = add(b, new THREE.CylinderGeometry(r, r, p.distanceTo(q), 6), m, 0, 0, 0);
  o.position.copy(p).lerp(q, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
};
/** Painted stripe on the ground. */
export const paint = (b: MapBuilder, x: number, z: number, w: number, d: number, color: number, y = 0.02) => { const p = add(b, new THREE.PlaneGeometry(w, d), mat(color, { roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }), x, y, z, false); p.rotation.x = -Math.PI / 2; };
/** Strip light under a roof (glow only, no light source, so it stays cheap). */
export const strip = (b: MapBuilder, x: number, y: number, z: number, w: number, d: number) => cube(b, w, 0.08, d, mat(0xf4f8ff, { emissive: 0xe6f0ff, emissiveIntensity: 2.2 }), x, y, z, false);
/** Sign with our own lettering. */
export function sign(b: MapBuilder, text: string, x: number, y: number, z: number, w: number, h: number, rotY: number, bg = '#14304a', fg = '#f4f7fa') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const g = c.getContext('2d')!; g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  let s = c.height * 0.66; g.font = `800 ${s}px Arial, sans-serif`; s *= Math.min(1, 940 / g.measureText(text).width);
  g.font = `800 ${s}px Arial, sans-serif`; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, c.height * 0.53);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const p = add(b, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), x, y, z, false); p.rotation.y = rotY;
}

/** Gives already built boxes that pass the test a cleaner material (their colliders stay). */
export const repaint = (b: MapBuilder, m: THREE.Material, test: (o: THREE.Mesh) => boolean) => { for (const o of b.group.children) if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry instanceof THREE.BoxGeometry && test(o as THREE.Mesh)) (o as THREE.Mesh).material = m; };
export const isTex = (o: THREE.Mesh, kind: TextureKind) => { const n = (o.material as THREE.MeshStandardMaterial).normalMap; return !!n && n.source === texturedMaterial(kind, 4, 4).normalMap?.source; };

/** Turns plain blocks into layered rock (or ice). Points move with their place in the world, so faces stay joined. */
export function rockWorld(b: MapBuilder, kind: TextureKind, colors: number[], topColor: number, bright: number, topMix = 0.55) {
  const skin = texturedMaterial(kind, 1, 1, 1, { vertexColors: true, flatShading: true, color: 0xffffff }); skin.normalMap = null;
  const layers = colors.map(c => new THREE.Color(c)), top = new THREE.Color(topColor), tiles = new Map<string, THREE.BufferGeometry[]>(), col = new THREE.Color(), grey = new THREE.Color();
  const rocky = (x: number, y: number, z: number, w: number, h: number, d: number, amp: number, step = 1.5) => {
    const seg = (v: number) => Math.max(1, Math.min(40, Math.round(v / step)));
    const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d)).toNonIndexed(), p = g.attributes.position, uv = g.attributes.uv, c = new Float32Array(p.count * 3), flatTop = y + h / 2;
    const nrm = g.attributes.normal.clone(), n8 = layers.length;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i) + x, Y = p.getY(i) + y, Z = p.getZ(i) + z, up = Math.abs(nrm.getY(i)) > 0.5;
      const ledge = Math.sin(Y * 2.1 + Math.sin(X * 0.13 + Z * 0.11) * 1.5) * 0.35, n = Math.sin(X * 0.71 + Z * 0.37 + Y * 0.33) * 0.6 + Math.sin(X * 1.63 - Z * 1.31 + Y * 0.9) * 0.4;
      const out = amp * (0.25 + 0.45 * n + ledge) * (amp > 0.5 ? 1 : 0.6);
      const sx = Math.abs(p.getX(i)) > w / 2 - 0.01 ? Math.sign(p.getX(i)) : 0, sz = Math.abs(p.getZ(i)) > d / 2 - 0.01 ? Math.sign(p.getZ(i)) : 0;
      const ny = Y > flatTop - 0.01 && amp > 0.45 ? Y + n * amp * 1.4 : Y;
      uv.setXY(i, up ? X / 3.5 : (X + Z) / 3.5, up ? Z / 3.5 : Y / 3.5);
      p.setXYZ(i, X + sx * out, ny, Z + sz * out);
      const band = (Y + Math.sin(X * 0.09) * 0.5 + Math.sin(Z * 0.12) * 0.5 + 40) / 1.15, k = Math.floor(band), f = Math.min(1, (band - k) * 4);
      col.copy(layers[k % n8]).lerp(layers[(k + 1) % n8], f); if (up) col.lerp(top, topMix);
      const q = (col.r + col.g + col.b) / 3; col.lerp(grey.setRGB(q, q, q), 0.16).multiplyScalar(bright); c.set([col.r, col.g, col.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
    const key = Math.floor(x / 60) + '|' + Math.floor(z / 60) + (Math.abs(x) > 62 || Math.abs(z) > 60 ? 'far' : ''); const l = tiles.get(key); if (l) l.push(g); else tiles.set(key, [g]);
  };
  /** Replaces every sandstone box of the map. */
  const blocks = () => {
    for (const o of [...b.group.children] as THREE.Mesh[]) if (o.isMesh && o.geometry instanceof THREE.BoxGeometry && isTex(o, 'sandstone')) {
      const { width: w, height: h, depth: d } = o.geometry.parameters; b.group.remove(o);
      const step = w < 1 || d < 1 || h < 1 && w < 4; rocky(o.position.x, o.position.y, o.position.z, w, h, d, step ? 0.05 : Math.max(w, d) > 100 ? 0.9 : Math.min(w, h, d) < 2 ? 0.16 : 0.4, Math.max(w, d) > 100 ? 3 : 1.5);
    }
  };
  const finish = () => { for (const [k, l] of tiles) { const m = add(b, mergeGeometries(l)!, skin, 0, 0, 0, !k.endsWith('far')); m.userData.s2SkipMerge = true; } };
  return { rocky, blocks, finish };
}

/** Far mountain or islet: a cone with uneven sides. */
export function peak(b: MapBuilder, x: number, z: number, r: number, h: number, color: number, seed: number) {
  const g = new THREE.ConeGeometry(r, h, 11, 4).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), k = 1 + 0.22 * Math.sin(X * 0.31 + seed * 2.3 + Y * 0.12) + 0.16 * Math.sin(Z * 0.43 + seed); p.setXYZ(i, X * k + h * 0.08 * Math.sin(seed + Y * 0.09), Y + r * 0.1 * Math.sin(X * 0.5 + Z * 0.37 + seed), Z * k); }
  g.computeVertexNormals(); return add(b, g, mat(color, { roughness: 1, flatShading: true }), x, h / 2 - 4, z, false);
}

/** Leaning palm; `collide` gives the trunk a collider. */
export function palm(b: MapBuilder, x: number, z: number, h = 6, collide = true, y = 0) {
  if (collide) b.physics.addBox(new THREE.Vector3(x, y + 1.2, z), new THREE.Vector3(0.45, 2.4, 0.45), 'wood', 'cover');
  const bark = mat(0x7a5a3a, { roughness: 0.95 }), a = x * 1.7 + z, dx = Math.cos(a) * h * 0.13, dz = Math.sin(a) * h * 0.13, at = (t: number): [number, number, number] => [x + dx * t * t, y + h * t, z + dz * t * t];
  for (let i = 0; i < 4; i++) bar(b, at(i / 4), at((i + 1) / 4 + 0.01), 0.19 - i * 0.022, bark);
  const crown = palmCrown(Math.round(Math.abs(x * 7 + z * 13)) + 5000), t = at(1); crown.position.set(t[0], t[1] - 0.08, t[2]); b.group.add(crown);
}
