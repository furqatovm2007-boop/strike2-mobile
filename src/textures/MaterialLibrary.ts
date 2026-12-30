import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import type { TextureKind } from './ProceduralTextures';
import { Settings } from '../engine/Settings';

/**
 * PBR Material Library + World-Space Weathering Pipeline.
 * - Loads the bundled CC0 photo-scan sets (`albedo/normal/orm.webp`, built by `tools/realism/build_textures.py`);
 *   KTX2 or JPG sets still work, and `ProceduralTextures.ts` shows until a set has loaded.
 * - Most surfaces are projected from world space, so walls of any size keep real-life brick and tile sizes.
 * - Adds light macro variation, ground-contact grime and edge wear.
 */

interface SurfaceSpec {
  /** Subfolder under `/public/textures/`. */
  folder: string;
  /** Albedo file name when several paints share one folder (shipping containers). */
  albedo?: string;
  /** Metres covered by one texture tile: projected from world space, so no face is ever stretched. */
  world?: number;
  normalScale: number;
  aoIntensity: number;
  /** Macro variation strength (0 = none, ~0.12 = subtle natural). */
  breakup: number;
  /** Wall-base grime strength. */
  grime: number;
  /** Top-edge wear / dust highlight strength. */
  edgeWear: number;
}

const SURFACE_SPECS: Record<TextureKind, SurfaceSpec> = {
  sandstone:      { folder: 'sandstone',   world: 2.6, normalScale: 1.1, aoIntensity: 0.9, breakup: 0.14, grime: 0.30, edgeWear: 0.10 },
  sandFloor:      { folder: 'sand_floor',  world: 3.2, normalScale: 1.0, aoIntensity: 0.9, breakup: 0.16, grime: 0.08, edgeWear: 0.0 },
  concrete:       { folder: 'concrete',    world: 3.6, normalScale: 1.0, aoIntensity: 0.9, breakup: 0.14, grime: 0.30, edgeWear: 0.08 },
  plaster:        { folder: 'plaster',     world: 3.4, normalScale: 1.0, aoIntensity: 0.9, breakup: 0.12, grime: 0.32, edgeWear: 0.08 },
  brick:          { folder: 'brick',       world: 1.7, normalScale: 1.1, aoIntensity: 0.9, breakup: 0.14, grime: 0.28, edgeWear: 0.08 },
  crate:          { folder: 'wood_crate',              normalScale: 1.0, aoIntensity: 0.9, breakup: 0.12, grime: 0.18, edgeWear: 0.06 },
  containerRed:   { folder: 'container', albedo: 'albedo_red',   normalScale: 1.0, aoIntensity: 0.9, breakup: 0.10, grime: 0.22, edgeWear: 0.08 },
  containerBlue:  { folder: 'container', albedo: 'albedo_blue',  normalScale: 1.0, aoIntensity: 0.9, breakup: 0.10, grime: 0.22, edgeWear: 0.08 },
  containerGreen: { folder: 'container', albedo: 'albedo_green', normalScale: 1.0, aoIntensity: 0.9, breakup: 0.10, grime: 0.22, edgeWear: 0.08 },
  metal:          { folder: 'metal',       world: 2.2, normalScale: 0.9, aoIntensity: 0.9, breakup: 0.12, grime: 0.18, edgeWear: 0.08 },
  tiles:          { folder: 'tiles',       world: 2.4, normalScale: 1.0, aoIntensity: 0.9, breakup: 0.08, grime: 0.12, edgeWear: 0.0 },
  grass:          { folder: 'grass',       world: 2.8, normalScale: 1.0, aoIntensity: 0.9, breakup: 0.22, grime: 0.04, edgeWear: 0.0 },
  snow:           { folder: 'snow',        world: 4.0, normalScale: 1.0, aoIntensity: 0.8, breakup: 0.08, grime: 0.05, edgeWear: 0.0 },
  asphalt:        { folder: 'asphalt',     world: 3.0, normalScale: 1.0, aoIntensity: 0.9, breakup: 0.20, grime: 0.10, edgeWear: 0.0 },
  planks:         { folder: 'wood_planks', world: 1.8, normalScale: 1.0, aoIntensity: 0.9, breakup: 0.12, grime: 0.20, edgeWear: 0.06 },
};

/** True when a surface is projected from world space (its mesh UVs and repeat are ignored). */
export const isWorldMapped = (kind: TextureKind) => SURFACE_SPECS[kind].world !== undefined;

interface LoadedPBRSet {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  /** Packed ORM (R=AO, G=Roughness, B=Metalness) when loaded from KTX2. */
  ormMap: THREE.Texture | null;
  /** Separate JPG/PNG maps when loaded from fetch-assets output. */
  roughnessMap: THREE.Texture | null;
  aoMap: THREE.Texture | null;
  metalnessMap: THREE.Texture | null;
}

interface TrackedMat {
  mat: THREE.MeshStandardMaterial;
  rx: number;
  ry: number;
  hasCustomColor: boolean;
}

// KTX2 magic header bytes: 0xAB, 'K', 'T', 'X'
const KTX2_MAGIC_0 = 0xab;
const KTX2_MAGIC_1 = 0x4b;
const KTX2_MAGIC_2 = 0x54;
const KTX2_MAGIC_3 = 0x58;

let ktx2Loader: KTX2Loader | null = null;
const texLoader = new THREE.TextureLoader();
let maxAniso = 4;

const folderPromises = new Map<string, Promise<LoadedPBRSet>>();
const folderResolved = new Map<string, LoadedPBRSet>();
const subscribers = new Map<TextureKind, Set<TrackedMat>>();

/** Must be called once in `Engine` constructor before maps are built. */
export function initMaterialLibrary(renderer: THREE.WebGLRenderer) {
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (!ktx2Loader) {
    ktx2Loader = new KTX2Loader();
    ktx2Loader.setTranscoderPath('./basis/');
  }
  ktx2Loader.detectSupport(renderer);
}

function configureTexture(tex: THREE.Texture, colorSpace: THREE.ColorSpace): THREE.Texture {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = colorSpace;
  tex.anisotropy = maxAniso;
  tex.channel = 0;
  tex.needsUpdate = true;
  return tex;
}

async function fetchKTX2(url: string, colorSpace: THREE.ColorSpace): Promise<THREE.CompressedTexture | null> {
  if (!ktx2Loader) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return null;

    const buf = await res.arrayBuffer();
    if (buf.byteLength < 12) return null;
    const head = new Uint8Array(buf, 0, 4);
    if (
      head[0] !== KTX2_MAGIC_0 ||
      head[1] !== KTX2_MAGIC_1 ||
      head[2] !== KTX2_MAGIC_2 ||
      head[3] !== KTX2_MAGIC_3
    ) {
      return null;
    }

    const tex = await new Promise<THREE.CompressedTexture>((resolve, reject) => {
      ktx2Loader!.parse(buf, resolve, reject);
    });
    return configureTexture(tex, colorSpace) as THREE.CompressedTexture;
  } catch {
    return null;
  }
}

async function fetchRasterTexture(url: string, colorSpace: THREE.ColorSpace): Promise<THREE.Texture | null> {
  try {
    // Check response first so Vite SPA HTML fallbacks are skipped cleanly
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return null;

    const tex = await new Promise<THREE.Texture>((resolve, reject) => {
      texLoader.load(url, resolve, undefined, reject);
    });
    return configureTexture(tex, colorSpace);
  } catch {
    return null;
  }
}

const setKey = (spec: SurfaceSpec) => `${spec.folder}/${spec.albedo ?? 'albedo'}`;
const webpCache = new Map<string, Promise<THREE.Texture | null>>();

/** Loads one bundled WebP map (halved on Low quality to save phone memory). Shared between paints. */
function fetchWebp(url: string, colorSpace: THREE.ColorSpace): Promise<THREE.Texture | null> {
  let p = webpCache.get(url);
  if (!p) {
    p = texLoader.loadAsync(url).then(tex => {
      const img = tex.image as HTMLImageElement;
      if (Settings.data.quality === 'low' && img.width > 512) {
        const c = document.createElement('canvas');
        c.width = c.height = 512;
        c.getContext('2d')!.drawImage(img, 0, 0, 512, 512);
        tex.dispose();
        return configureTexture(new THREE.CanvasTexture(c), colorSpace);
      }
      return configureTexture(tex, colorSpace);
    }).catch(() => { webpCache.delete(url); return null; });
    webpCache.set(url, p);
  }
  return p;
}

function loadFolderSet(spec: SurfaceSpec): Promise<LoadedPBRSet> {
  const folder = setKey(spec);
  const existing = folderPromises.get(folder);
  if (existing) return existing;

  const base = `./textures/${spec.folder}`;
  const task = (async (): Promise<LoadedPBRSet> => {
    // 0. Bundled CC0 photo-scan sets (albedo / normal / packed occlusion-roughness-metalness)
    const [wMap, wNormal, wOrm] = await Promise.all([
      fetchWebp(`${base}/${spec.albedo ?? 'albedo'}.webp`, THREE.SRGBColorSpace),
      fetchWebp(`${base}/normal.webp`, THREE.NoColorSpace),
      fetchWebp(`${base}/orm.webp`, THREE.NoColorSpace),
    ]);
    if (wMap) {
      const set: LoadedPBRSet = { map: wMap, normalMap: wNormal, ormMap: wOrm, roughnessMap: null, aoMap: null, metalnessMap: null };
      folderResolved.set(folder, set);
      return set;
    }

    // 1. Prefer GPU-compressed KTX2 texture sets
    const [kMap, kNormal, kOrm] = await Promise.all([
      fetchKTX2(`${base}/albedo.ktx2`, THREE.SRGBColorSpace),
      fetchKTX2(`${base}/normal.ktx2`, THREE.NoColorSpace),
      fetchKTX2(`${base}/orm.ktx2`, THREE.NoColorSpace),
    ]);

    if (kMap || kNormal || kOrm) {
      const set: LoadedPBRSet = {
        map: kMap,
        normalMap: kNormal,
        ormMap: kOrm,
        roughnessMap: null,
        aoMap: null,
        metalnessMap: null,
      };
      folderResolved.set(folder, set);
      return set;
    }

    // 2. Fallback to standard JPG/PNG maps from `npm run fetch-assets`
    const [jMap, jNormal, jRough, jAo, jMetal] = await Promise.all([
      fetchRasterTexture(`${base}/albedo.jpg`, THREE.SRGBColorSpace),
      fetchRasterTexture(`${base}/normal.jpg`, THREE.NoColorSpace),
      fetchRasterTexture(`${base}/roughness.jpg`, THREE.NoColorSpace),
      fetchRasterTexture(`${base}/ao.jpg`, THREE.NoColorSpace),
      fetchRasterTexture(`${base}/metalness.jpg`, THREE.NoColorSpace),
    ]);

    const set: LoadedPBRSet = {
      map: jMap,
      normalMap: jNormal,
      ormMap: null,
      roughnessMap: jRough,
      aoMap: jAo,
      metalnessMap: jMetal,
    };
    folderResolved.set(folder, set);
    return set;
  })();

  folderPromises.set(folder, task);
  return task;
}

function cloneRepeated(tex: THREE.Texture, rx: number, ry: number): THREE.Texture {
  const t = tex.clone();
  t.source = tex.source;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = tex.colorSpace;
  t.anisotropy = maxAniso;
  t.channel = 0;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

function applySetToMaterial(kind: TextureKind, entry: TrackedMat, set: LoadedPBRSet) {
  const spec = SURFACE_SPECS[kind];
  const { mat, rx, ry } = entry;
  let changed = false;

  if (set.map) {
    mat.map?.dispose();
    mat.map = cloneRepeated(set.map, rx, ry);
    changed = true;
  }
  if (set.normalMap) {
    mat.normalMap?.dispose();
    mat.normalMap = cloneRepeated(set.normalMap, rx, ry);
    mat.normalScale.set(spec.normalScale, spec.normalScale);
    changed = true;
  }
  if (set.ormMap) {
    const orm = cloneRepeated(set.ormMap, rx, ry);
    mat.roughnessMap?.dispose();
    mat.roughnessMap = orm;
    mat.roughness = 1.0;
    mat.aoMap = orm;
    mat.aoMapIntensity = spec.aoIntensity;
    if (mat.metalness > 0.25) {
      mat.metalnessMap = orm;
      mat.metalness = 1.0;
    }
    changed = true;
  } else {
    if (set.roughnessMap) {
      mat.roughnessMap?.dispose();
      mat.roughnessMap = cloneRepeated(set.roughnessMap, rx, ry);
      mat.roughness = 1.0;
      changed = true;
    }
    if (set.aoMap) {
      mat.aoMap?.dispose();
      mat.aoMap = cloneRepeated(set.aoMap, rx, ry);
      mat.aoMapIntensity = spec.aoIntensity;
      changed = true;
    }
    if (set.metalnessMap && mat.metalness > 0.25) {
      mat.metalnessMap?.dispose();
      mat.metalnessMap = cloneRepeated(set.metalnessMap, rx, ry);
      mat.metalness = 1.0;
      changed = true;
    }
  }

  if (changed) mat.needsUpdate = true;
}

/**
 * Injects world-space macro tiling breakup, ground-contact grime, and subtle
 * top-edge wear into any `MeshStandardMaterial`.
 */
/** Shared on/off switch for the weathering shader (off on Low quality to keep Low as fast as before). */
export const WEATHERING_ON = { value: 1 };
export function setWeatheringEnabled(on: boolean) { WEATHERING_ON.value = on ? 1 : 0; }

export function applyWorldWeathering(mat: THREE.MeshStandardMaterial, kind: TextureKind) {
  const spec = SURFACE_SPECS[kind];
  if (!spec) return;

  mat.onBeforeCompile = shader => {
    shader.uniforms.uS2Breakup = { value: spec.breakup };
    shader.uniforms.uS2Grime = { value: spec.grime };
    shader.uniforms.uS2EdgeWear = { value: spec.edgeWear };
    shader.uniforms.uS2On = WEATHERING_ON;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec3 vS2WorldPos;
        varying vec3 vS2WorldNormal;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 s2LocalPos = vec4(transformed, 1.0);
        vec3 s2LocalNor = objectNormal;
        #ifdef USE_INSTANCING
          s2LocalPos = instanceMatrix * s2LocalPos;
          s2LocalNor = mat3(instanceMatrix) * s2LocalNor;
        #endif
        vS2WorldPos = (modelMatrix * s2LocalPos).xyz;
        vS2WorldNormal = normalize(mat3(modelMatrix) * s2LocalNor);
        ${spec.world ? `
        vec3 s2An = abs(vS2WorldNormal);
        vec2 s2Uv = s2An.y > max(s2An.x, s2An.z) ? vec2(vS2WorldPos.x, -vS2WorldPos.z)
          : s2An.x > s2An.z ? vec2(-sign(vS2WorldNormal.x) * vS2WorldPos.z, vS2WorldPos.y)
          : vec2(sign(vS2WorldNormal.z) * vS2WorldPos.x, vS2WorldPos.y);
        s2Uv *= ${(1 / spec.world).toFixed(5)};
        #ifdef USE_MAP
          vMapUv = s2Uv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = s2Uv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = s2Uv;
        #endif
        #ifdef USE_METALNESSMAP
          vMetalnessMapUv = s2Uv;
        #endif
        #ifdef USE_AOMAP
          vAoMapUv = s2Uv;
        #endif` : ''}
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uS2Breakup;
        uniform float uS2Grime;
        uniform float uS2EdgeWear;
        uniform float uS2On;
        varying vec3 vS2WorldPos;
        varying vec3 vS2WorldNormal;

        float s2Hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float s2Noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(s2Hash(i + vec3(0,0,0)), s2Hash(i + vec3(1,0,0)), f.x),
              mix(s2Hash(i + vec3(0,1,0)), s2Hash(i + vec3(1,1,0)), f.x),
              f.y
            ),
            mix(
              mix(s2Hash(i + vec3(0,0,1)), s2Hash(i + vec3(1,0,1)), f.x),
              mix(s2Hash(i + vec3(0,1,1)), s2Hash(i + vec3(1,1,1)), f.x),
              f.y
            ),
            f.z
          );
        }
        `,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        if (uS2On > 0.5) {
        float s2Macro = s2Noise(vS2WorldPos * 0.24) * 0.65 + s2Noise(vS2WorldPos * 0.85) * 0.35;
        // 1. Subtle macro tiling variation so large walls & floors never look uniform
        float s2Tone = 1.0 + (s2Macro - 0.5) * 2.0 * uS2Breakup;
        diffuseColor.rgb *= s2Tone;

        // 2. Light ground-contact dirt near base of vertical walls
        float s2WallMask = 1.0 - abs(vS2WorldNormal.y);
        float s2BaseMask = 1.0 - smoothstep(0.0, 0.75 + s2Macro * 0.35, max(vS2WorldPos.y, 0.0));
        float s2GrimeFactor = s2WallMask * s2BaseMask * uS2Grime;
        diffuseColor.rgb *= (1.0 - s2GrimeFactor);

        // 3. Subtle dust/sunlit edge wear on upward-facing ledges
        float s2TopMask = smoothstep(0.55, 0.95, vS2WorldNormal.y);
        float s2Edge = s2TopMask * smoothstep(0.45, 0.82, s2Macro) * uS2EdgeWear;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.12 + vec3(0.02), s2Edge);
        }
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        if (uS2On > 0.5) {
        float s2RoughNoise = s2Noise(vS2WorldPos * 0.42);
        roughnessFactor = clamp(roughnessFactor + (s2RoughNoise - 0.5) * 0.12, 0.08, 0.98);
        }
        `,
      );
  };

  mat.customProgramCacheKey = () => `s2-weathering-${kind}`;
}

/**
 * Registers a procedural fallback material for automatic hot-swap upgrade
 * as soon as its KTX2 or JPG PBR texture set loads from `/public/textures/<folder>/`.
 */
export function registerMaterialForKTX2Upgrade(
  kind: TextureKind,
  mat: THREE.MeshStandardMaterial,
  rx: number,
  ry: number,
  hasCustomColor: boolean,
) {
  const spec = SURFACE_SPECS[kind];
  if (!spec) return;

  const entry: TrackedMat = { mat, rx, ry, hasCustomColor };
  const resolved = folderResolved.get(setKey(spec));
  if (resolved) {
    applySetToMaterial(kind, entry, resolved);
    return;
  }

  let list = subscribers.get(kind);
  if (!list) {
    list = new Set();
    subscribers.set(kind, list);
  }
  list.add(entry);

  void loadFolderSet(spec).then(set => {
    const waiting = subscribers.get(kind);
    if (!waiting) return;
    for (const item of waiting) {
      applySetToMaterial(kind, item, set);
    }
    waiting.clear();
  });
}
