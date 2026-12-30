import * as THREE from 'three';
import { leafCrown } from './Foliage';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PhysicsWorld, Collider } from '../engine/Physics';
import type { BuiltMap, MapId } from './MapBuilder';

/**
 * Visual-only Architectural Dressing & Static Batching Pass.
 *
 * - Reads `physics.colliders` strictly READ-ONLY (never moves, resizes, or adds colliders).
 * - Adds instanced trims/coping ledges, recessed window frames, vertical conduits/pipes,
 *   AC units, industrial emissive wall lamps, sandbag clusters, debris, and biome vegetation.
 * - Batches static same-material meshes inside `built.group` via `mergeGeometries` to cut draw calls.
 */

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashMapId(id: MapId): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const BIOME_PALETTE: Record<MapId, {
  trim: number;
  pipe: number;
  windowGlass: number;
  lampColor: number;
  lampIntensity: number;
  shrub: number;
  indoor?: boolean;
  /** Natural rock: no windows, pipes or trim on the walls. */
  plain?: boolean;
  snow?: boolean;
}> = {
  salt:        { trim: 0xd9c19a, pipe: 0x5a4030, windowGlass: 0x2a201a, lampColor: 0xffd090, lampIntensity: 2.3, shrub: 0x7a7a42, plain: true },
  coast:       { trim: 0xe9dfcb, pipe: 0x4f4a44, windowGlass: 0x1a2630, lampColor: 0xffcf8a, lampIntensity: 2.3, shrub: 0x5f8a3c, plain: true },
  silk:        { trim: 0xa08468, pipe: 0x4f4a46, windowGlass: 0x1a2630, lampColor: 0xffd9a0, lampIntensity: 2.3, shrub: 0x5f7038 },
  dam:         { trim: 0x929a9e, pipe: 0x3f6473, windowGlass: 0x1d2a38, lampColor: 0xe6f0ff, lampIntensity: 2.2, shrub: 0x4b6a3e },
  lodge:       { trim: 0x8b6a48, pipe: 0x4a5562, windowGlass: 0x2c2a26, lampColor: 0xffc880, lampIntensity: 2.6, shrub: 0xd9e3ee, snow: true },
  polar:       { trim: 0xc4d0da, pipe: 0x5a6a78, windowGlass: 0x1c3040, lampColor: 0xd8f0ff, lampIntensity: 2.4, shrub: 0xd9e6f2, indoor: true, snow: true, plain: true },
  island:      { trim: 0x8a8468, pipe: 0x5a5a48, windowGlass: 0x1e2c28, lampColor: 0xffe0a8, lampIntensity: 2.2, shrub: 0x3f7a34, plain: true },
  neon:        { trim: 0x3c404c, pipe: 0x353a46, windowGlass: 0x1a2236, lampColor: 0x8fe8ff, lampIntensity: 3, shrub: 0x33483a, indoor: true },
  canyon:      { trim: 0x9a5a3c, pipe: 0x5a4030, windowGlass: 0x2a201a, lampColor: 0xffc070, lampIntensity: 2.4, shrub: 0x7a7a42, plain: true },
  port:        { trim: 0x7f8488, pipe: 0x4c545b, windowGlass: 0x1c2a34, lampColor: 0xffc890, lampIntensity: 2.6, shrub: 0x5d6a48, indoor: true },
  terminal:    { trim: 0xb4bbc0, pipe: 0x5d666d, windowGlass: 0x1c2c38, lampColor: 0xe8f2ff, lampIntensity: 2.2, shrub: 0x5d7a45, indoor: true },
  village:     { trim: 0x8b7a60, pipe: 0x4f4a44, windowGlass: 0x1a2630, lampColor: 0xffc880, lampIntensity: 2.4, shrub: 0x3f6b30 },
  aqua:        { trim: 0xe4ecee, pipe: 0x8fa3aa, windowGlass: 0x2a5866, lampColor: 0xf2fbff, lampIntensity: 2.0, shrub: 0x3f7a43, indoor: true },
  duel_deck:   { trim: 0x6d6a78, pipe: 0x4a4854, windowGlass: 0x1a1d2e, lampColor: 0xffc890, lampIntensity: 3.0, shrub: 0x48523d, indoor: true },
};

function addInstanced(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  matrices: THREE.Matrix4[],
  castShadow = false,
  receiveShadow = true,
) {
  if (!matrices.length) {
    geo.dispose();
    return;
  }
  const im = new THREE.InstancedMesh(geo, mat, matrices.length);
  for (let i = 0; i < matrices.length; i++) im.setMatrixAt(i, matrices[i]);
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = castShadow;
  im.receiveShadow = receiveShadow;
  im.frustumCulled = false;
  im.userData.s2SkipMerge = true;
  parent.add(im);
}

/** Big maps: props are split into floor tiles, so tiles behind you are skipped and far ones can be hidden. */
const TILE = 45;
function addTiled(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[], cast = false, receive = true) {
  const tiles = new Map<string, THREE.Matrix4[]>();
  for (const m of matrices) { const k = Math.floor(m.elements[12] / TILE) + '|' + Math.floor(m.elements[14] / TILE); const l = tiles.get(k); if (l) l.push(m); else tiles.set(k, [m]); }
  for (const [k, list] of tiles) {
    const before = parent.children.length;
    addInstanced(parent, geo, mat, list, cast, receive);
    const im = parent.children[before] as THREE.InstancedMesh;
    im.frustumCulled = true; im.computeBoundingSphere();
    const [x, z] = k.split('|').map(Number);
    im.userData.farTile = [(x + 0.5) * TILE, (z + 0.5) * TILE];
  }
}

/**
 * Merges static non-instanced meshes inside `group` that share the exact same
 * material instance and shadow flags. Preserves animated/tagged children untouched.
 */
function batchStaticMeshes(group: THREE.Group, tiled = false) {
  const buckets = new Map<string, {
    mat: THREE.Material;
    cast: boolean;
    receive: boolean;
    meshes: THREE.Mesh[];
  }>();

  group.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(group.matrixWorld).invert();

  for (const child of group.children) {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) continue;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) continue;
    if (mesh.userData?.s2SkipMerge) continue;
    if (Array.isArray(mesh.material)) continue;
    if (!mesh.geometry || !mesh.geometry.attributes.position || !mesh.geometry.attributes.normal) continue;
    // Skip transparent decals/glass so sorting stays accurate
    if (mesh.material.transparent) continue;

    const key = `${mesh.material.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}` + (tiled ? `|${Math.floor(mesh.position.x / 60)}|${Math.floor(mesh.position.z / 60)}` : '');
    let b = buckets.get(key);
    if (!b) {
      b = { mat: mesh.material, cast: mesh.castShadow, receive: mesh.receiveShadow, meshes: [] };
      buckets.set(key, b);
    }
    b.meshes.push(mesh);
  }

  for (const b of buckets.values()) {
    if (b.meshes.length < 3) continue;

    const geos: THREE.BufferGeometry[] = [];
    const m4 = new THREE.Matrix4();
    let ok = true;

    for (const m of b.meshes) {
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      m4.multiplyMatrices(invRoot, m.matrixWorld);
      g.applyMatrix4(m4);
      // Ensure uniform attributes (position, normal, uv) so mergeGeometries succeeds
      if (!g.attributes.uv) {
        const count = g.attributes.position.count;
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      // Strip unexpected extra attributes (like color/tangent) for compatibility
      for (const attr of Object.keys(g.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') g.deleteAttribute(attr);
      }
      if (!g.attributes.position || !g.attributes.normal || !g.attributes.uv) {
        g.dispose();
        ok = false;
        break;
      }
      geos.push(g);
    }

    if (!ok || geos.length < 3) {
      geos.forEach(g => g.dispose());
      continue;
    }

    const merged = mergeGeometries(geos, false);
    geos.forEach(g => g.dispose());
    if (!merged) continue;

    const batched = new THREE.Mesh(merged, b.mat);
    batched.castShadow = b.cast;
    batched.receiveShadow = b.receive;
    batched.userData.s2SkipMerge = true;

    for (const old of b.meshes) {
      group.remove(old);
      old.geometry.dispose();
    }
    group.add(batched);
  }
}

function isNearZoneOrSpawn(x: number, z: number, built: BuiltMap, minDist: number): boolean {
  for (const s of built.ctSpawns) if (Math.hypot(x - s.x, z - s.z) < minDist) return true;
  for (const s of built.tSpawns) if (Math.hypot(x - s.x, z - s.z) < minDist) return true;
  for (const site of built.sites) if (Math.hypot(x - site.x, z - site.z) < minDist) return true;
  return false;
}

/**
 * Adds rich visual-only props to any map using its existing colliders as anchors,
 * then batches static meshes for high mobile & PC frame rates.
 */
export function dressAndBatchMap(built: BuiltMap, physics: PhysicsWorld) {
  const mapId = built.meta.id;
  const pal = BIOME_PALETTE[mapId] ?? BIOME_PALETTE.port;
  const rand = makeRng(hashMapId(mapId));

  const decoGroup = new THREE.Group();
  decoGroup.name = 's2_map_dressing';

  const trimMats: THREE.Matrix4[] = [];
  const winFrameMats: THREE.Matrix4[] = [];
  const winGlassMats: THREE.Matrix4[] = [];
  const pipeMats: THREE.Matrix4[] = [];
  const acBodyMats: THREE.Matrix4[] = [];
  const acFanMats: THREE.Matrix4[] = [];
  const lampHoodMats: THREE.Matrix4[] = [];
  const lampBulbMats: THREE.Matrix4[] = [];
  const sandbagMats: THREE.Matrix4[] = [];
  const debrisMats: THREE.Matrix4[] = [];
  const shrubMats: THREE.Matrix4[] = [];

  const q = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();

  const pushM = (arr: THREE.Matrix4[], px: number, py: number, pz: number, sx: number, sy: number, sz: number, rotY = 0) => {
    const m = new THREE.Matrix4();
    q.setFromAxisAngle(yAxis, rotY);
    pos.set(px, py, pz);
    scl.set(sx, sy, sz);
    m.compose(pos, q, scl);
    arr.push(m);
  };

  for (const c of physics.colliders as Collider[]) {
    if (pal.plain) break;
    const w = c.max.x - c.min.x;
    const h = c.max.y - c.min.y;
    const d = c.max.z - c.min.z;
    const cx = (c.min.x + c.max.x) * 0.5;
    const cz = (c.min.z + c.max.z) * 0.5;
    const longX = w >= d;
    const len = longX ? w : d;
    const thick = longX ? d : w;

    // 1. Coping / top bevel trim on walls and tall cover blocks
    if (c.radar === 'wall' && h >= 2.2 && len >= 2.0 && thick <= 4.0) {
      pushM(trimMats, cx, c.max.y + 0.08, cz, w + 0.14, 0.16, d + 0.14, 0);
    }

    // 2. Vertical drainpipes / electrical conduits along taller wall ends
    if (c.radar === 'wall' && h >= 3.2 && len >= 4.0 && thick <= 3.0 && rand() < 0.55) {
      const side = rand() < 0.5 ? 1 : -1;
      const edgeOff = len * 0.44 * side;
      const faceSign = rand() < 0.5 ? 1 : -1;
      const px = longX ? cx + edgeOff : cx + (thick * 0.5 + 0.07) * faceSign;
      const pz = longX ? cz + (thick * 0.5 + 0.07) * faceSign : cz + edgeOff;
      pushM(pipeMats, px, c.min.y + h * 0.5, pz, 0.09, h - 0.1, 0.09, 0);
    }

    // 3. Recessed window frames + dark glass panes on tall facade walls
    if (c.radar === 'wall' && h >= 3.8 && len >= 5.5 && thick <= 3.2) {
      const winCount = Math.min(3, Math.floor(len / 4.2));
      for (let i = 0; i < winCount; i++) {
        if (rand() < 0.25) continue;
        const along = (i - (winCount - 1) * 0.5) * 3.8;
        const wy = c.min.y + Math.min(h - 1.1, Math.max(2.35, h * 0.58));
        const rotY = longX ? 0 : Math.PI * 0.5;
        for (const faceSign of [-1, 1]) {
          const offset = thick * 0.5 + 0.03;
          const wx = longX ? cx + along : cx + offset * faceSign;
          const wz = longX ? cz + offset * faceSign : cz + along;
          pushM(winFrameMats, wx, wy, wz, 1.38, 1.08, 0.10, rotY);
          const gOff = thick * 0.5 + 0.07;
          const gx = longX ? cx + along : cx + gOff * faceSign;
          const gz = longX ? cz + gOff * faceSign : cz + along;
          pushM(winGlassMats, gx, wy, gz, 1.18, 0.88, 0.04, rotY);
        }
      }
    }

    // 4. Wall-mounted AC condenser units on mid-to-tall structures
    if (c.radar === 'wall' && h >= 3.2 && len >= 4.5 && thick <= 3.2 && rand() < 0.38) {
      const faceSign = rand() < 0.5 ? 1 : -1;
      const along = (rand() - 0.5) * (len * 0.45);
      const ay = c.min.y + Math.min(h - 0.9, 2.55 + rand() * 0.7);
      const rotY = longX ? 0 : Math.PI * 0.5;
      const ax = longX ? cx + along : cx + (thick * 0.5 + 0.22) * faceSign;
      const az = longX ? cz + (thick * 0.5 + 0.22) * faceSign : cz + along;
      pushM(acBodyMats, ax, ay, az, 0.82, 0.56, 0.42, rotY);
      const fx = longX ? cx + along : cx + (thick * 0.5 + 0.44) * faceSign;
      const fz = longX ? cz + (thick * 0.5 + 0.44) * faceSign : cz + along;
      pushM(acFanMats, fx, ay, fz, 0.38, 0.38, 0.04, rotY);
    }

    // 5. Industrial emissive wall lamps (subtle bloom on Medium/High)
    if (c.radar === 'wall' && h >= 3.0 && len >= 5.0 && thick <= 3.2 && rand() < 0.42) {
      const faceSign = rand() < 0.5 ? 1 : -1;
      const rotY = longX ? 0 : Math.PI * 0.5;
      const ly = c.min.y + Math.min(h - 0.5, 3.05);
      const lx = longX ? cx : cx + (thick * 0.5 + 0.16) * faceSign;
      const lz = longX ? cz + (thick * 0.5 + 0.16) * faceSign : cz;
      pushM(lampHoodMats, lx, ly + 0.06, lz, 0.46, 0.12, 0.24, rotY);
      pushM(lampBulbMats, lx, ly - 0.02, lz, 0.34, 0.08, 0.16, rotY);
    }

    // 6. Visual sandbag clusters & small debris flush at base of grounded cover/walls
    if (c.min.y <= 0.15 && h >= 1.1 && len >= 1.4 && len <= 12) {
      const baseOff = thick * 0.5 + 0.18;
      const faceSign = rand() < 0.5 ? 1 : -1;
      const bx = longX ? cx + (rand() - 0.5) * len * 0.3 : cx + baseOff * faceSign;
      const bz = longX ? cz + baseOff * faceSign : cz + (rand() - 0.5) * len * 0.3;
      if (!isNearZoneOrSpawn(bx, bz, built, 3.0)) {
        if (c.radar === 'cover' && !pal.indoor && rand() < 0.45) {
          const rotY = longX ? 0 : Math.PI * 0.5;
          for (let row = 0; row < 2; row++) {
            for (let col = -1; col <= 1; col++) {
              const ox = longX ? col * 0.36 : 0;
              const oz = longX ? 0 : col * 0.36;
              pushM(sandbagMats, bx + ox, 0.09 + row * 0.15, bz + oz, 0.34, 0.15, 0.22, rotY + (rand() - 0.5) * 0.18);
            }
          }
        } else if (rand() < 0.35) {
          // Small debris / trash / fallen brick cluster
          for (let k = 0; k < 2; k++) {
            pushM(
              debrisMats,
              bx + (rand() - 0.5) * 0.65,
              0.055,
              bz + (rand() - 0.5) * 0.65,
              0.16 + rand() * 0.22,
              0.08 + rand() * 0.08,
              0.14 + rand() * 0.2,
              rand() * Math.PI,
            );
          }
        }
      }
    }

    // 7. Biome vegetation / snow drifts near outer grounded walls
    if (c.min.y <= 0.15 && c.radar === 'wall' && len >= 4.0 && !pal.indoor && rand() < 0.4) {
      const faceSign = rand() < 0.5 ? 1 : -1;
      const sx = longX ? cx + (rand() - 0.5) * len * 0.55 : cx + (thick * 0.5 + 0.34) * faceSign;
      const sz = longX ? cz + (thick * 0.5 + 0.34) * faceSign : cz + (rand() - 0.5) * len * 0.55;
      if (!isNearZoneOrSpawn(sx, sz, built, 3.2)) {
        const sc = 0.28 + rand() * 0.24;
        pushM(shrubMats, sx, sc * (pal.snow ? 0.35 : 0.65), sz, sc * 1.4, sc * (pal.snow ? 0.7 : 1.1), sc * 1.3, rand() * Math.PI * 2);
      }
    }
  }

  // Shared materials (kept low-count for minimal draw calls)
  const trimMat = new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.86, metalness: 0.04 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.62, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: pal.windowGlass, roughness: 0.12, metalness: 0.88, envMapIntensity: 1.5 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: pal.pipe, roughness: 0.48, metalness: 0.72, envMapIntensity: 1.1 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xbec3c7, roughness: 0.58, metalness: 0.32 });
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.5, metalness: 0.55 });
  const lampHoodMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.5, metalness: 0.68 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: pal.lampColor,
    emissive: pal.lampColor,
    emissiveIntensity: pal.lampIntensity,
    roughness: 0.2,
    metalness: 0.0,
  });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x9b8b6d, roughness: 0.94, metalness: 0.0 });
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x6f685e, roughness: 0.92, metalness: 0.05 });
  // Leafy bush made of the same leaf cards as the trees, tinted per map
  const bush = leafCrown(0, 0, 0, 0.62, 16), shrubGeo = bush.geometry;
  const shrubLeaf = (bush.material as THREE.MeshStandardMaterial).clone();
  shrubLeaf.color.setHex(pal.shrub).multiplyScalar(pal.snow ? 1.6 : 2.4);

  const big = !!built.meta.teamSize, place = big ? addTiled : addInstanced;
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), trimMat, trimMats, true, true);
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), frameMat, winFrameMats, false, true);
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), glassMat, winGlassMats, false, false);
  place(decoGroup, new THREE.CylinderGeometry(0.5, 0.5, 1, 6), pipeMat, pipeMats, false, true);
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), acMat, acBodyMats, true, true);
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), fanMat, acFanMats, false, false);
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), lampHoodMat, lampHoodMats, false, true);
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), lampBulbMat, lampBulbMats, false, false);
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), bagMat, sandbagMats, true, true);
  place(decoGroup, new THREE.BoxGeometry(1, 1, 1), debrisMat, debrisMats, false, true);
  place(decoGroup, shrubGeo, shrubLeaf, shrubMats, true, true);

  // Batch original static map meshes first so draw calls stay minimal
  batchStaticMeshes(built.group, big);
  built.group.add(decoGroup);
}
