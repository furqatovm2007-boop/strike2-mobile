import * as THREE from 'three';
import { PhysicsWorld, type Collider } from '../engine/Physics';
import type { WeaponId } from '../weapons/WeaponDefs';
import { texturedMaterial, type TextureKind, type SkyStyle } from '../textures/ProceduralTextures';

export type MapId = 'salt' | 'coast' | 'polar' | 'island' | 'neon' | 'canyon' | 'port' | 'terminal' | 'village' | 'silk' | 'dam' | 'lodge' | 'aqua' | 'duel_deck';

/** Per-map light and sky. Anything left out keeps the default sunny desert look. */
export interface Atmosphere {
  sky?: SkyStyle;
  sun?: { color: number; intensity: number; pos?: [number, number, number] };
  hemi?: { sky: number; ground: number; intensity: number };
  exposure?: number;
  /** Dark map: the lobby picture turns the daylight reflections down. */
  night?: boolean;
}
export type GameModeId = 'defusal' | 'tdm' | 'gungame' | 'zombie' | 'practice' | 'duel';

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface BombsiteDef {
  id: 'A' | 'B';
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface ZoneRect {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BotWaypoint {
  x: number;
  z: number;
  speed: number;
  pause: number;
}

export interface BotRoute {
  team: 'ct' | 't';
  variant: number;
  waypoints: BotWaypoint[];
  spawnYaw?: number;
}

export interface PreviewRect {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'floor' | 'elevated' | 'wall' | 'cover' | 'container';
}

export interface MapMeta {
  id: MapId;
  name: string;
  subtitle: string;
  theme: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  radarScale: number;
  shadowHalfW: number;
  shadowHalfH: number;
  fogColor: number;
  fogDensity: number;
  atmo?: Atmosphere;
  /** Players per side on the big maps (5 when left out). */
  teamSize?: number;
  /** Lobby card accent (CSS colour). */
  accent?: string;
  previewRects: PreviewRect[];
  previewSites: { id: 'A' | 'B'; x: number; z: number }[];
  previewSpawns: { team: 'ct' | 't'; x: number; z: number }[];
}

export interface BuiltMap {
  meta: MapMeta;
  group: THREE.Group;
  ctSpawns: SpawnPoint[];
  tSpawns: SpawnPoint[];
  dmSpawns: SpawnPoint[];
  sites: BombsiteDef[];
  zones: ZoneRect[];
  botRoutes: BotRoute[];
  /** Extra walkable polylines for bomb-mode navigation (stairs onto raised sites). */
  navPaths?: { x: number; z: number }[][];
  /** Guns lying on the floor; a map with these has no shop. */
  pickups?: [WeaponId, number, number][];
  orbitCenter: THREE.Vector3;
  orbitRadius: number;
  orbitHeight: number;
  /** Per-frame animation for map effects (falling snow, blinking lights, waves). */
  tick?: (dt: number, time: number, camPos: THREE.Vector3) => void;
}

// Shared caches so switching maps is fast and uses minimal GPU memory
const wallDecalCache = new Map<string, THREE.CanvasTexture>();
const siteDecalCache = new Map<string, THREE.CanvasTexture>();

function getWallDecalTexture(text: string, accent: string): THREE.CanvasTexture {
  const key = `${text}|${accent}`;
  const cached = wallDecalCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);

  // Subtle distressed stencil plate border
  g.fillStyle = 'rgba(18, 20, 24, 0.34)';
  g.fillRect(18, 26, c.width - 36, c.height - 52);
  g.strokeStyle = accent;
  g.lineWidth = 6;
  g.strokeRect(18, 26, c.width - 36, c.height - 52);

  // Bold CS2 spray lettering
  g.font = '900 92px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0, 0, 0, 0.48)';
  g.fillText(text, c.width / 2 + 4, c.height / 2 + 6);
  g.fillStyle = accent;
  g.fillText(text, c.width / 2, c.height / 2 + 2);

  // Light spray speckle/wear
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * c.width;
    const y = Math.random() * c.height;
    const r = 0.8 + Math.random() * 2.2;
    g.fillStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.25})`;
    g.fillRect(x, y, r, r);
  }
  g.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  wallDecalCache.set(key, tex);
  return tex;
}

function getSiteDecalTexture(label: 'A' | 'B'): THREE.CanvasTexture {
  const cached = siteDecalCache.get(label);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  const accent = label === 'A' ? '#e63946' : '#f59e0b';

  g.clearRect(0, 0, 512, 512);
  g.fillStyle = 'rgba(20, 14, 12, 0.22)';
  g.fillRect(24, 24, 464, 464);

  // Dashed tactical perimeter
  g.strokeStyle = accent;
  g.lineWidth = 14;
  g.setLineDash([38, 22]);
  g.strokeRect(32, 32, 448, 448);
  g.setLineDash([]);

  // Corner brackets
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(255, 240, 210, 0.82)';
  g.strokeRect(64, 64, 384, 384);

  // Giant spray letter
  g.font = '900 265px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0, 0, 0, 0.35)';
  g.fillText(label, 260, 246);
  g.fillStyle = accent;
  g.fillText(label, 256, 240);

  // Sub-label
  g.font = '900 44px "Arial Black", Impact, sans-serif';
  g.fillStyle = 'rgba(255, 244, 222, 0.88)';
  g.fillText('BOMB SITE', 256, 400);

  // Spray distress dots
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 650; i++) {
    g.fillStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.28})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  g.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  siteDecalCache.set(label, tex);
  return tex;
}

/**
 * Modular tactical map builder: creates shadowed PBR meshes paired with
 * PhysicsWorld AABBs, smooth stair ramps, doorways, arches, sniper windows,
 * roofs, crates, shipping containers, and painted CS2 decals.
 */
export class MapBuilder {
  readonly group = new THREE.Group();

  constructor(readonly physics: PhysicsWorld) {}

  floor(w: number, d: number, tex: TextureKind, x = 0, y = 0, z = 0, tile = 3.2) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      texturedMaterial(tex, w, d, tile),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  block(
    x: number,
    yCenter: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tex: TextureKind,
    surface: Collider['surface'] = 'stone',
    radar: Collider['radar'] = 'wall',
    tile = 2.4,
    castShadow = true,
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      texturedMaterial(tex, Math.max(w, d), Math.max(h, Math.min(w, d) * 0.5), tile),
    );
    mesh.position.set(x, yCenter, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.physics.addBox(new THREE.Vector3(x, yCenter, z), new THREE.Vector3(w, h, d), surface, radar);
    return mesh;
  }

  /** Decorative mesh without physics collision (e.g. door trim, subtle corbels). */
  deco(
    x: number,
    yCenter: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tex: TextureKind,
    rotY = 0,
    castShadow = true,
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      texturedMaterial(tex, Math.max(w, d), h, 2.2),
    );
    mesh.position.set(x, yCenter, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  /** Axis-aligned wall segment from (x1, z1) to (x2, z2). */
  wall(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    height: number,
    thickness: number,
    tex: TextureKind,
    surface: Collider['surface'] = 'stone',
    baseY = 0,
    radar: Collider['radar'] = 'wall',
  ) {
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const dx = Math.abs(x2 - x1);
    const dz = Math.abs(z2 - z1);
    const w = dx >= dz ? Math.max(thickness, dx) : thickness;
    const d = dz > dx ? Math.max(thickness, dz) : thickness;
    return this.block(cx, baseY + height * 0.5, cz, w, height, d, tex, surface, radar);
  }

  /** Elevated deck or solid terrace platform registered with `radar: 'floor'`. */
  platform(
    x: number,
    topY: number,
    z: number,
    w: number,
    d: number,
    tex: TextureKind,
    surface: Collider['surface'] = 'concrete',
    solidBelow = true,
    thickness = 0.45,
  ) {
    const h = solidBelow ? topY : thickness;
    const cy = solidBelow ? topY * 0.5 : topY - thickness * 0.5;
    return this.block(x, cy, z, w, h, d, tex, surface, 'floor', 2.8);
  }

  /**
   * Generates smooth stair ramps made of AABB steps with rise <= 0.24m so
   * both player step-up and bot `getGroundY` climb/descend cleanly.
   */
  stairs(
    startX: number,
    startZ: number,
    dir: '+x' | '-x' | '+z' | '-z',
    width: number,
    length: number,
    yStart: number,
    yEnd: number,
    tex: TextureKind,
    surface: Collider['surface'] = 'concrete',
    solidBelow = true,
  ) {
    const riseTotal = Math.abs(yEnd - yStart);
    const steps = Math.max(4, Math.ceil(riseTotal / 0.24));
    const stepLen = length / steps;

    for (let i = 0; i < steps; i++) {
      const t = (i + 1) / steps;
      const topY = THREE.MathUtils.lerp(yStart, yEnd, t);
      const dist = (i + 0.5) * stepLen;

      let cx = startX;
      let cz = startZ;
      let w = width;
      let d = stepLen + 0.04;

      if (dir === '+x') { cx = startX + dist; w = stepLen + 0.04; d = width; }
      else if (dir === '-x') { cx = startX - dist; w = stepLen + 0.04; d = width; }
      else if (dir === '+z') { cz = startZ + dist; w = width; d = stepLen + 0.04; }
      else { cz = startZ - dist; w = width; d = stepLen + 0.04; }

      const h = solidBelow ? Math.max(0.18, topY) : Math.max(0.28, riseTotal / steps + 0.16);
      const cy = solidBelow ? topY - h * 0.5 : topY - h * 0.5;
      this.block(cx, cy, cz, w, h, d, tex, surface, 'floor', 2.4);
    }
  }

  /** Wall with centered doorway opening and optional angled wooden double doors. */
  doorway(
    cx: number,
    cz: number,
    axis: 'x' | 'z',
    totalLen: number,
    doorW: number,
    wallH: number,
    doorH: number,
    thickness: number,
    tex: TextureKind,
    surface: Collider['surface'] = 'stone',
    baseY = 0,
    doubleDoors = false,
  ) {
    const sideLen = Math.max(0.4, (totalLen - doorW) * 0.5);
    const sideOff = doorW * 0.5 + sideLen * 0.5;
    const lintelH = Math.max(0.3, wallH - doorH);

    if (axis === 'x') {
      this.block(cx - sideOff, baseY + wallH * 0.5, cz, sideLen, wallH, thickness, tex, surface, 'wall');
      this.block(cx + sideOff, baseY + wallH * 0.5, cz, sideLen, wallH, thickness, tex, surface, 'wall');
      this.block(cx, baseY + doorH + lintelH * 0.5, cz, doorW, lintelH, thickness, tex, surface, 'ignore');
      if (doubleDoors) {
        const panelW = doorW * 0.38;
        this.block(cx - doorW * 0.30, baseY + doorH * 0.5, cz + 0.18, panelW, doorH * 0.96, 0.22, 'crate', 'wood', 'cover');
        this.block(cx + doorW * 0.30, baseY + doorH * 0.5, cz - 0.18, panelW, doorH * 0.96, 0.22, 'crate', 'wood', 'cover');
      }
    } else {
      this.block(cx, baseY + wallH * 0.5, cz - sideOff, thickness, wallH, sideLen, tex, surface, 'wall');
      this.block(cx, baseY + wallH * 0.5, cz + sideOff, thickness, wallH, sideLen, tex, surface, 'wall');
      this.block(cx, baseY + doorH + lintelH * 0.5, cz, thickness, lintelH, doorW, tex, surface, 'ignore');
      if (doubleDoors) {
        const panelW = doorW * 0.38;
        this.block(cx + 0.18, baseY + doorH * 0.5, cz - doorW * 0.30, 0.22, doorH * 0.96, panelW, 'crate', 'wood', 'cover');
        this.block(cx - 0.18, baseY + doorH * 0.5, cz + doorW * 0.30, 0.22, doorH * 0.96, panelW, 'crate', 'wood', 'cover');
      }
    }
  }

  /** Architectural archway with two columns, decorative corner corbels, and overhead lintel. */
  archway(
    cx: number,
    cz: number,
    axis: 'x' | 'z',
    span: number,
    wallH: number,
    openH: number,
    pillarW: number,
    thickness: number,
    tex: TextureKind,
    surface: Collider['surface'] = 'stone',
    baseY = 0,
  ) {
    const off = span * 0.5 - pillarW * 0.5;
    const beamH = Math.max(0.55, wallH - openH);

    if (axis === 'x') {
      this.block(cx - off, baseY + wallH * 0.5, cz, pillarW, wallH, thickness, tex, surface, 'wall');
      this.block(cx + off, baseY + wallH * 0.5, cz, pillarW, wallH, thickness, tex, surface, 'wall');
      this.block(cx, baseY + openH + beamH * 0.5, cz, span, beamH, thickness + 0.1, tex, surface, 'ignore');
      // Beveled arch corbels
      this.deco(cx - off + pillarW * 0.65, baseY + openH - 0.35, cz, 0.7, 0.7, thickness, tex);
      this.deco(cx + off - pillarW * 0.65, baseY + openH - 0.35, cz, 0.7, 0.7, thickness, tex);
    } else {
      this.block(cx, baseY + wallH * 0.5, cz - off, thickness, wallH, pillarW, tex, surface, 'wall');
      this.block(cx, baseY + wallH * 0.5, cz + off, thickness, wallH, pillarW, tex, surface, 'wall');
      this.block(cx, baseY + openH + beamH * 0.5, cz, thickness + 0.1, beamH, span, tex, surface, 'ignore');
      this.deco(cx, baseY + openH - 0.35, cz - off + pillarW * 0.65, thickness, 0.7, 0.7, tex);
      this.deco(cx, baseY + openH - 0.35, cz + off - pillarW * 0.65, thickness, 0.7, 0.7, tex);
    }
  }

  /** Wall with sniper window / balcony aperture. */
  windowWall(
    cx: number,
    cz: number,
    axis: 'x' | 'z',
    totalLen: number,
    winW: number,
    sillH: number,
    winH: number,
    wallH: number,
    thickness: number,
    tex: TextureKind,
    surface: Collider['surface'] = 'stone',
    baseY = 0,
  ) {
    const sideLen = Math.max(0.4, (totalLen - winW) * 0.5);
    const sideOff = winW * 0.5 + sideLen * 0.5;
    const headH = Math.max(0.3, wallH - (sillH + winH));

    if (axis === 'x') {
      this.block(cx - sideOff, baseY + wallH * 0.5, cz, sideLen, wallH, thickness, tex, surface, 'wall');
      this.block(cx + sideOff, baseY + wallH * 0.5, cz, sideLen, wallH, thickness, tex, surface, 'wall');
      this.block(cx, baseY + sillH * 0.5, cz, winW, sillH, thickness, tex, surface, 'cover');
      this.block(cx, baseY + sillH + winH + headH * 0.5, cz, winW, headH, thickness, tex, surface, 'ignore');
    } else {
      this.block(cx, baseY + wallH * 0.5, cz - sideOff, thickness, wallH, sideLen, tex, surface, 'wall');
      this.block(cx, baseY + wallH * 0.5, cz + sideOff, thickness, wallH, sideLen, tex, surface, 'wall');
      this.block(cx, baseY + sillH * 0.5, cz, thickness, sillH, winW, tex, surface, 'cover');
      this.block(cx, baseY + sillH + winH + headH * 0.5, cz, thickness, headH, winW, tex, surface, 'ignore');
    }
  }

  /** Interior roof slab casting dramatic shadows (ignored on radar so corridor stays readable). */
  roof(x: number, yBottom: number, z: number, w: number, d: number, thickness: number, tex: TextureKind) {
    return this.block(x, yBottom + thickness * 0.5, z, w, thickness, d, tex, 'concrete', 'ignore', 3.2);
  }

  /** Jumpable wooden crate (default 1.0m cube). */
  crate(x: number, baseY: number, z: number, size = 1.0, height = size) {
    return this.block(x, baseY + height * 0.5, z, size, height, size, 'crate', 'wood', 'cover', 1.2);
  }

  /** Classic stacked tactical crate cluster (1m base step + taller cover crate). */
  crateStack(x: number, baseY: number, z: number) {
    this.crate(x - 0.58, baseY, z, 1.05, 1.05);
    this.crate(x + 0.55, baseY, z - 0.12, 1.15, 1.15);
    this.crate(x + 0.52, baseY + 1.15, z - 0.1, 1.05, 1.05);
  }

  /** Corrugated metallic shipping container. */
  container(
    x: number,
    baseY: number,
    z: number,
    length: number,
    width: number,
    height: number,
    color: 'containerRed' | 'containerBlue' | 'containerGreen',
    alongX = false,
  ) {
    const w = alongX ? length : width;
    const d = alongX ? width : length;
    return this.block(x, baseY + height * 0.5, z, w, height, d, color, 'metal', 'cover', 2.4);
  }

  /** Painted CS2-style wall stencil decal ("A →", "← B", "MID", etc.). */
  wallDecal(
    text: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    width = 2.6,
    height = 0.96,
    accentColor = '#f59e0b',
  ) {
    const mat = new THREE.MeshBasicMaterial({
      map: getWallDecalTexture(text, accentColor),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    this.group.add(mesh);
    return mesh;
  }

  /** Painted CS2-style bombsite ground spray marking. */
  siteDecal(label: 'A' | 'B', x: number, y: number, z: number, size = 3.6) {
    const mat = new THREE.MeshBasicMaterial({
      map: getSiteDecalTexture(label),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.025, z);
    mesh.name = 'site-decal';
    this.group.add(mesh);
    return mesh;
  }
}

/** Renders a stylized tactical top-down mini-map preview card onto a canvas. */
export function drawMapPreview(canvas: HTMLCanvasElement, meta: MapMeta) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const W = canvas.width;
  const H = canvas.height;
  g.clearRect(0, 0, W, H);

  g.fillStyle = '#0d131c';
  g.fillRect(0, 0, W, H);

  // Subtle tactical grid
  g.strokeStyle = 'rgba(255,255,255,0.045)';
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 18) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
  }
  for (let y = 0; y < H; y += 18) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
  }

  const { minX, maxX, minZ, maxZ } = meta.bounds;
  const worldW = maxX - minX;
  const worldD = maxZ - minZ;
  const pad = 10;
  const scale = Math.min((W - pad * 2) / worldW, (H - pad * 2) / worldD);
  const ox = (W - worldW * scale) * 0.5 - minX * scale;
  const oz = (H - worldD * scale) * 0.5 - minZ * scale;

  const drawOrder: PreviewRect['kind'][] = ['floor', 'elevated', 'wall', 'container', 'cover'];
  for (const kind of drawOrder) {
    for (const r of meta.previewRects) {
      if (r.kind !== kind) continue;
      const rx = (r.x - r.w * 0.5) * scale + ox;
      const rz = (r.z - r.d * 0.5) * scale + oz;
      const rw = Math.max(1.5, r.w * scale);
      const rd = Math.max(1.5, r.d * scale);
      if (kind === 'floor') g.fillStyle = '#1f2937';
      else if (kind === 'elevated') g.fillStyle = '#334155';
      else if (kind === 'wall') g.fillStyle = '#64748b';
      else if (kind === 'container') g.fillStyle = '#3b82f6';
      else g.fillStyle = '#b4834b';
      g.fillRect(rx, rz, rw, rd);
    }
  }

  // Spawns
  for (const sp of meta.previewSpawns) {
    const sx = sp.x * scale + ox;
    const sz = sp.z * scale + oz;
    g.fillStyle = sp.team === 'ct' ? '#5eb2ff' : '#f6b94c';
    g.beginPath();
    g.arc(sx, sz, 3.2, 0, Math.PI * 2);
    g.fill();
  }

  // Bombsite badges
  for (const site of meta.previewSites) {
    const sx = site.x * scale + ox;
    const sz = site.z * scale + oz;
    g.fillStyle = site.id === 'A' ? 'rgba(230,57,70,0.88)' : 'rgba(245,158,11,0.88)';
    g.beginPath();
    g.arc(sx, sz, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = 'bold 10px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(site.id, sx, sz + 0.5);
  }
}
