import * as THREE from 'three';
import { firCrown, leafCrown, palmCrown } from './Foliage';
import { PhysicsWorld } from '../engine/Physics';
import type { WeaponId } from '../weapons/WeaponDefs';
import type { TextureKind } from '../textures/ProceduralTextures';
import { MapBuilder, type BotRoute, type BuiltMap, type MapMeta, type PreviewRect, type SpawnPoint, type ZoneRect } from './MapBuilder';

/**
 * Data-driven maps: every solid is listed once and drives both the 3D build and the
 * lobby / radar preview, so the two can never disagree.
 */
export interface Solid {
  x: number; z: number; w: number; d: number; h: number;
  tex: TextureKind; y?: number;
  kind: 'wall' | 'cover' | 'container' | 'elevated';
  surface?: 'stone' | 'concrete' | 'metal' | 'wood';
}
export interface MapSpec {
  meta: Omit<MapMeta, 'previewRects' | 'previewSites' | 'previewSpawns'>;
  floor: { tex: TextureKind; tile?: number };
  perimeterTex: TextureKind; perimeterH: number;
  /** Unseen barrier above a low parapet, up to this height. */
  barrierH?: number;
  pickups?: [WeaponId, number, number][];
  solids: Solid[];
  stairs?: Parameters<MapBuilder['stairs']>[];
  decals?: { text: string; x: number; y: number; z: number; rot: number; color: string }[];
  sites: { id: 'A' | 'B'; x: number; z: number; y?: number }[];
  navPaths?: [number, number][][];
  ct: SpawnPoint[]; t: SpawnPoint[]; extraDm?: SpawnPoint[];
  zones: ZoneRect[];
  routes: BotRoute[];
  orbit: { r: number; h: number };
  /** Non-gameplay dressing (trees, lamps, cranes, snow); may return a per-frame tick. */
  extras?: (b: MapBuilder) => BuiltMap['tick'] | void;
}

export const W = (x: number, z: number, w: number, d: number, h: number, tex: TextureKind, surface: Solid['surface'] = 'stone'): Solid => ({ x, z, w, d, h, tex, kind: 'wall', surface });
export const C = (x: number, z: number, s = 1.1, h = s): Solid => ({ x, z, w: s, d: s, h, tex: 'crate', kind: 'cover', surface: 'wood' });
export const L = (x: number, z: number, w: number, d: number, h: number, tex: TextureKind): Solid => ({ x, z, w, d, h, tex, kind: 'cover', surface: 'stone' });
export const route = (team: 'ct' | 't', variant: number, pts: [number, number][], speed = 3): BotRoute =>
  ({ team, variant, waypoints: pts.map(([x, z], i) => ({ x, z, speed: speed + (i % 2) * 0.2, pause: 0.8 + (i % 3) * 0.4 })) });
export const sp = (x: number, z: number, team: 'ct' | 't', y = 0): SpawnPoint => ({ x, y, z, yaw: team === 'ct' ? Math.PI : 0 });

export function metaFor(spec: MapSpec): MapMeta {
  const previewRects: PreviewRect[] = spec.solids.map(s => ({ x: s.x, z: s.z, w: s.w, d: s.d, kind: s.kind }));
  return {
    ...spec.meta,
    previewRects,
    previewSites: spec.sites.map(s => ({ id: s.id, x: s.x, z: s.z })),
    previewSpawns: [
      { team: 'ct', x: spec.ct[0].x, z: spec.ct[0].z },
      { team: 't', x: spec.t[0].x, z: spec.t[0].z },
    ],
  };
}

export function build(spec: MapSpec, physics: PhysicsWorld): BuiltMap {
  const b = new MapBuilder(physics);
  const { minX, maxX, minZ, maxZ } = spec.meta.bounds;
  const w = maxX - minX, d = maxZ - minZ, cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  b.floor(w, d, spec.floor.tex, cx, 0, cz, spec.floor.tile ?? 3.2);
  const H = spec.perimeterH, T = spec.perimeterTex;
  b.wall(minX, minZ, maxX, minZ, H, 1.2, T);
  b.wall(minX, maxZ, maxX, maxZ, H, 1.2, T);
  b.wall(minX, minZ, minX, maxZ, H, 1.2, T);
  b.wall(maxX, minZ, maxX, maxZ, H, 1.2, T);
  if (spec.barrierH) {
    const bh = spec.barrierH - H, y = H + bh / 2;
    for (const [x, z, sx, sz] of [[cx, minZ, w, 1.2], [cx, maxZ, w, 1.2], [minX, cz, 1.2, d], [maxX, cz, 1.2, d]])
      physics.addBox(new THREE.Vector3(x, y, z), new THREE.Vector3(sx, bh, sz), 'stone', 'ignore');
  }
  for (const s of spec.solids) {
    const y0 = s.y ?? 0;
    if (s.kind === 'elevated') b.platform(s.x, y0 + s.h, s.z, s.w, s.d, s.tex, s.surface ?? 'concrete', y0 === 0);
    else b.block(s.x, y0 + s.h / 2, s.z, s.w, s.h, s.d, s.tex, s.surface ?? 'stone', s.kind === 'wall' ? 'wall' : 'cover');
  }
  for (const st of spec.stairs ?? []) b.stairs(...st);
  for (const dc of spec.decals ?? []) b.wallDecal(dc.text, dc.x, dc.y, dc.z, dc.rot, 2.8, 1.0, dc.color);
  for (const s of spec.sites) b.siteDecal(s.id, s.x, s.y ?? 0, s.z, 3.6);
  const tick = spec.extras?.(b) || undefined;
  return {
    tick,
    meta: metaFor(spec),
    group: b.group,
    ctSpawns: spec.ct,
    tSpawns: spec.t,
    dmSpawns: [...spec.ct, ...spec.t, ...(spec.extraDm ?? [])],
    sites: spec.sites.map(s => ({ id: s.id, x: s.x, y: s.y ?? 0, z: s.z, radius: 3.6 })),
    navPaths: spec.navPaths?.map(pl => pl.map(([x, z]) => ({ x, z }))),
    zones: spec.zones,
    botRoutes: spec.routes,
    pickups: spec.pickups,
    orbitCenter: new THREE.Vector3(cx, 1.5, cz),
    orbitRadius: spec.orbit.r,
    orbitHeight: spec.orbit.h,
  };
}

// ================= Dressing helpers (decoration only, cheap on mobile) =================
let glowTex: THREE.CanvasTexture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Plain material, shared between equal requests so the static batcher can merge the parts. */
export const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const key = color + JSON.stringify(extra);
  let m = matCache.get(key);
  if (!m) matCache.set(key, m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1, ...extra }));
  return m;
};
const DARK_METAL = mat(0x2b3036, { metalness: 0.7, roughness: 0.45 });

function glow(b: MapBuilder, x: number, y: number, z: number, color: number, size: number) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  sp.position.set(x, y, z); sp.scale.setScalar(size);
  b.group.add(sp);
  return sp;
}

/** Street / yard lamp: pole + warm emissive head + glow halo + light pool on the ground. */
export function lamp(b: MapBuilder, x: number, z: number, h = 5, color = 0xffd9a0, collide = true) {
  if (collide) b.block(x, h / 2, z, 0.22, h, 0.22, 'metal', 'metal', 'cover');
  else { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, h, 8), DARK_METAL); p.position.set(x, h / 2, z); b.group.add(p); }
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.12), DARK_METAL); arm.position.set(x + 0.4, h, z); b.group.add(arm);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.26), mat(color, { emissive: color, emissiveIntensity: 2.2 }));
  head.position.set(x + 0.78, h - 0.08, z); b.group.add(head);
  glow(b, x + 0.78, h - 0.25, z, color, 2.6);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(x + 0.78, 0.03, z); b.group.add(pool);
}

/** Solid but unseen: the visible trunk is thinner than its collider. */
function trunkCollider(b: MapBuilder, x: number, z: number) {
  b.physics.addBox(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0.45, 2.4, 0.45), 'wood', 'cover');
}

/** Snow-dusted pine; `collide` adds a trunk collider when it stands inside the play area. */
export function pine(b: MapBuilder, x: number, z: number, h = 6, collide = false) {
  if (collide) trunkCollider(b, x, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, h * 0.94, 8), mat(0x4a3a2c, { roughness: 0.95 }));
  trunk.position.set(x, h * 0.47, z); b.group.add(trunk);
  const crown = firCrown(h, true, Math.round(x * 7 + z * 13 + 5000));
  crown.position.set(x, 0, z); b.group.add(crown);
}

/** Water plane with a slow shimmer (outside the walls). */
export function water(b: MapBuilder, x: number, z: number, w: number, d: number) {
  const m = new THREE.MeshStandardMaterial({ color: 0x1d4a63, roughness: 0.12, metalness: 0.6, transparent: true, opacity: 0.92 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 1, 1), m);
  p.rotation.x = -Math.PI / 2; p.position.set(x, -0.6, z); b.group.add(p);
  return m;
}

/** Falling snow that follows the camera (one Points draw call). */
export function snowfall(b: MapBuilder) {
  const N = 900, R = 22, H = 14;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * R * 2; pos[i * 3 + 1] = Math.random() * H; pos[i * 3 + 2] = (Math.random() - 0.5) * R * 2; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.15, map: glowTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
  pts.frustumCulled = false;
  b.group.add(pts);
  return (dt: number, time: number, cam: THREE.Vector3) => {
    pts.position.set(cam.x, 0, cam.z);
    const a = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      let y = pos[i * 3 + 1] - dt * (1.1 + (i % 5) * 0.18);
      if (y < 0) y += H;
      pos[i * 3 + 1] = y;
      pos[i * 3] += Math.sin(time * 0.7 + i) * dt * 0.25;
    }
    a.needsUpdate = true;
  };
}

// ================= MORE MAPS (desert town, snowy base, green valley, city street) =================

/** Palm tree: curved trunk + fronds. `collide` gives the trunk a collider inside the play area. */
export function palm(b: MapBuilder, x: number, z: number, h = 6, collide = true) {
  if (collide) trunkCollider(b, x, z);
  const bark = mat(0x7a5a3a, { roughness: 0.95 });
  const lean = 0.25;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.17 - i * 0.012, 0.2 - i * 0.012, h / 6 + 0.05, 7), bark);
    seg.position.set(x + Math.sin(i / 6 * lean * 4) * 0.25 * i / 6, h / 12 + i * h / 6, z); b.group.add(seg);
  }
  const crown = palmCrown(Math.round(x * 7 + z * 13 + 5000));
  crown.position.set(x + 0.2, h - 0.1, z); b.group.add(crown);
}

/** Leafy tree for the green valley. */
export function tree(b: MapBuilder, x: number, z: number, h = 6, collide = false) {
  if (collide) trunkCollider(b, x, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, h * 0.66, 8), mat(0x55473a, { roughness: 0.95 }));
  trunk.position.set(x, h * 0.33, z); b.group.add(trunk);
  for (const [dx, dy, dz, r] of [[0, 0.64, 0, 0.27], [0.4, 0.54, 0.2, 0.19], [-0.38, 0.56, -0.22, 0.2], [0.05, 0.82, -0.1, 0.18]]) {
    b.group.add(leafCrown(x + dx * h * 0.4, h * dy, z + dz * h * 0.4, h * r));
  }
}

/** Parked car (collider + simple body, cabin, wheels, lights). */
export function car(b: MapBuilder, x: number, z: number, along: 'x' | 'z', color: number) {
  const L = 4.2, Wd = 1.8;
  const w = along === 'x' ? L : Wd, d = along === 'x' ? Wd : L;
  b.physics.addBox(new THREE.Vector3(x, 0.7, z), new THREE.Vector3(w, 1.4, d), 'metal', 'cover');
  const paint = mat(color, { metalness: 0.35, roughness: 0.28 });
  const glass = mat(0x10161d, { metalness: 0.9, roughness: 0.06 }), chrome = mat(0xb8bec6, { metalness: 0.9, roughness: 0.25 });
  const g = new THREE.Group();
  // Pressed-steel shell: side outline with wheel arches, extruded with rounded edges (front = +x)
  const outline = (pts: [number, number][], width: number, bevel: number, m: THREE.Material) => {
    const sh = new THREE.Shape();
    pts.forEach(([px, py], i) => (i ? sh.lineTo(px, py) : sh.moveTo(px, py)));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
    geo.translate(0, 0, -(width - bevel * 2) / 2);
    const me = new THREE.Mesh(geo, m); me.castShadow = me.receiveShadow = true; g.add(me);
  };
  const arch = (cx: number): [number, number][] => Array.from({ length: 7 }, (_, i) => { const a = Math.PI - (i / 6) * Math.PI; return [cx + Math.cos(a) * 0.42, 0.34 + Math.sin(a) * 0.42] as [number, number]; });
  const ax = L * 0.32;
  outline([[-2.02, 0.34], ...arch(-ax), ...arch(ax), [2.0, 0.34], [2.05, 0.62], [1.92, 0.8], [0.95, 0.92], [-1.45, 0.96], [-1.98, 0.9], [-2.06, 0.6]], Wd, 0.06, paint);
  outline([[0.98, 0.9], [0.32, 1.38], [-0.95, 1.4], [-1.55, 0.92]], Wd * 0.86, 0.08, glass);
  outline([[0.3, 1.37], [0.2, 1.45], [-0.85, 1.46], [-0.98, 1.39]], Wd * 0.84, 0.05, paint);
  for (const dz of [-1, 1]) {
    for (const px of [0.02, -0.68]) { const pil = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.04), paint); pil.position.set(px, 1.16, dz * Wd * 0.435); pil.rotation.z = px < -0.5 ? -0.35 : 0; g.add(pil); }
    for (const px of [-0.2, -0.95]) { const hd = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.03), chrome); hd.position.set(px, 0.8, dz * (Wd / 2 + 0.01)); g.add(hd); }
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.2), paint); mir.position.set(0.72, 1.0, dz * (Wd / 2 + 0.06)); g.add(mir);
  }
  const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 20), rim = new THREE.CylinderGeometry(0.2, 0.2, 0.23, 10);
  const rubber = mat(0x141516, { roughness: 0.92 });
  for (const dx of [-ax, ax]) for (const dz of [-Wd / 2 + 0.1, Wd / 2 - 0.1]) {
    const wh = new THREE.Mesh(wheel, rubber); wh.rotation.x = Math.PI / 2; wh.position.set(dx, 0.34, dz); g.add(wh);
    const ri = new THREE.Mesh(rim, chrome); ri.rotation.x = Math.PI / 2; ri.position.set(dx, 0.34, dz); g.add(ri);
  }
  const head = mat(0xfff4d0, { emissive: 0xfff0c0, emissiveIntensity: 0.35, roughness: 0.15 }), tail = mat(0x8a1414, { emissive: 0x4a0606, roughness: 0.2 });
  for (const dz of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.36), head); hl.position.set(2.03, 0.68, dz); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.34), tail); tl.position.set(-2.06, 0.74, dz); g.add(tl);
  }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.7), rubber); grille.position.set(2.08, 0.56, 0); g.add(grille);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.48), mat(0xe8eaec)); plate.position.set(-2.12, 0.56, 0); g.add(plate);
  g.position.set(x, 0, z); if (along === 'z') g.rotation.y = Math.PI / 2;
  // Straight into the map group, so the static batcher can merge all cars' parts
  g.updateMatrixWorld(true);
  for (const c of [...g.children]) { c.applyMatrix4(g.matrixWorld); b.group.add(c); }
}


/** Rows of window panes on one face of a building (decoration only). */
export function windows(b: MapBuilder, x: number, z: number, w: number, h: number, face: '+x' | '-x' | '+z' | '-z', lit = 0.07, from = 1.6) {
  const geo = new THREE.PlaneGeometry(1.1, 1.3);
  const dark = mat(0x7d93a8, { metalness: 0.95, roughness: 0.05, envMapIntensity: 1.1 }), warm = mat(0xd9c39a, { emissive: 0xffc070, emissiveIntensity: 0.25, roughness: 0.3 }), frame = mat(0x3c4046, { roughness: 0.6 }), frameGeo = new THREE.BoxGeometry(1.24, 1.44, 0.05);
  const cols = Math.max(1, Math.floor(w / 2.4)), rows = Math.max(1, Math.floor((h - from) / 3));
  let seed = Math.abs(Math.round(x * 13 + z * 7));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    seed = (seed * 9301 + 49297) % 233280;
    const m = new THREE.Mesh(geo, seed / 233280 < lit ? warm : dark);
    const off = -w / 2 + (c + 0.5) * (w / cols), y = from + r * 3 + 0.8;
    const fr = new THREE.Mesh(frameGeo, frame);
    if (face === '+x' || face === '-x') { m.position.set(x, y, z + off); m.rotation.y = face === '+x' ? Math.PI / 2 : -Math.PI / 2; }
    else { m.position.set(x + off, y, z); m.rotation.y = face === '+z' ? 0 : Math.PI; }
    fr.position.copy(m.position); fr.quaternion.copy(m.quaternion);
    m.translateZ(0.03); b.group.add(fr);
    b.group.add(m);
  }
}

