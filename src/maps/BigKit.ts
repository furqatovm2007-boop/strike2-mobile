import * as THREE from 'three';
import { texturedMaterial, type TextureKind } from '../textures/ProceduralTextures';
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
