import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import type { TextureKind } from './ProceduralTextures';

/**
 * PBR Material Library + World-Space Weathering Pipeline.
 *
 * - Lazy-loads real CC0 PBR texture sets from `/public/textures/<folder>/`:
 *     1. Prefers GPU-compressed KTX2 (`albedo.ktx2`, `normal.ktx2`, `orm.ktx2`) when present.
 *     2. Falls back cleanly to standard JPG/PNG PBR maps (`albedo.jpg`, `normal.jpg`,
 *        `roughness.jpg`, `ao.jpg`, `metalness.jpg`) produced by `npm run fetch-assets`.
 *     3. Falls back to `ProceduralTextures.ts` if a texture folder is absent.
 * - Injects lightweight world-space macro breakup, ground-contact grime, and edge wear
 *   without darkening colors or washing out painted shipping containers.
 */

interface SurfaceSpec {
  /** Subfolder under `/public/textures/`. */
  folder: string;
  /** Optional tint multiplied over the albedo (e.g. painted shipping containers). */
  tint?: number;
  /** Normal strength when real PBR normal map is active. */
  normalScale: number;
  /** AO intensity when AO/ORM map is active (kept modest for Three.js r188). */
  aoIntensity: number;
  /** Macro variation strength (0 = none, ~0.12 = subtle natural). */
  breakup: number;
  /** Wall-base grime strength (0 = none, ~0.16 = light weathered). */
  grime: number;
  /** Top-edge wear / dust highlight strength. */
  edgeWear: number;
}

const SURFACE_SPECS: Record<TextureKind, SurfaceSpec> = {
  sandstone:      { folder: 'sandstone',        normalScale: 0.95, aoIntensity: 0.65, breakup: 0.12, grime: 0.18, edgeWear: 0.10 },
  sandFloor:      { folder: 'sand_floor',       normalScale: 0.80, aoIntensity: 0.55, breakup: 0.15, grime: 0.08, edgeWear: 0.06 },
  concrete:       { folder: 'concrete',         normalScale: 0.90, aoIntensity: 0.68, breakup: 0.12, grime: 0.18, edgeWear: 0.10 },
  plaster:        { folder: 'plaster',          normalScale: 0.85, aoIntensity: 0.62, breakup: 0.12, grime: 0.16, edgeWear: 0.09 },
  brick:          { folder: 'brick',            normalScale: 1.05, aoIntensity: 0.70, breakup: 0.10, grime: 0.18, edgeWear: 0.10 },
  crate:          { folder: 'wood_crate',       normalScale: 0.95, aoIntensity: 0.65, breakup: 0.10, grime: 0.14, edgeWear: 0.12 },
  containerRed:   { folder: 'corrugated_metal', tint: 0xc9483b, normalScale: 0.95, aoIntensity: 0.65, breakup: 0.10, grime: 0.12, edgeWear: 0.10 },
  containerBlue:  { folder: 'corrugated_metal', tint: 0x3b7ec2, normalScale: 0.95, aoIntensity: 0.65, breakup: 0.10, grime: 0.12, edgeWear: 0.10 },
  containerGreen: { folder: 'corrugated_metal', tint: 0x488a5e, normalScale: 0.95, aoIntensity: 0.65, breakup: 0.10, grime: 0.12, edgeWear: 0.10 },
  metal:          { folder: 'metal',            normalScale: 0.85, aoIntensity: 0.62, breakup: 0.10, grime: 0.14, edgeWear: 0.12 },
  tiles:          { folder: 'tiles',            normalScale: 0.80, aoIntensity: 0.60, breakup: 0.08, grime: 0.10, edgeWear: 0.06 },
  grass:          { folder: 'grass',            normalScale: 0.80, aoIntensity: 0.55, breakup: 0.18, grime: 0.04, edgeWear: 0.02 },
  snow:           { folder: 'snow',             normalScale: 0.65, aoIntensity: 0.45, breakup: 0.10, grime: 0.05, edgeWear: 0.04 },
  asphalt:        { folder: 'asphalt',          normalScale: 0.90, aoIntensity: 0.62, breakup: 0.14, grime: 0.10, edgeWear: 0.06 },
  planks:         { folder: 'wood_planks',      normalScale: 0.95, aoIntensity: 0.65, breakup: 0.10, grime: 0.14, edgeWear: 0.10 },
};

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

function loadFolderSet(folder: string): Promise<LoadedPBRSet> {
  const existing = folderPromises.get(folder);
  if (existing) return existing;

  const base = `./textures/${folder}`;
  const task = (async (): Promise<LoadedPBRSet> => {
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

  // Painted surfaces (tinted containers) keep their own coloured albedo: multiplying a
  // rusty photo texture by the paint colour made them almost black. They still get the
  // real normal / roughness / AO maps for surface detail.
  if (set.map && spec.tint === undefined) {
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
  const resolved = folderResolved.get(spec.folder);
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

  void loadFolderSet(spec.folder).then(set => {
    const waiting = subscribers.get(kind);
    if (!waiting) return;
    for (const item of waiting) {
      applySetToMaterial(kind, item, set);
    }
    waiting.clear();
  });
}
