import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { WeaponId } from '../weapons/WeaponDefs';

export type CharacterClipName = 'Idle' | 'Walk' | 'Run' | 'Shoot' | 'Death';
export type ViewmodelClipName = 'Idle' | 'Shoot' | 'Reload' | 'Inspect' | 'Draw';

const FP_WEAPONS = [
  'ak47', 'm4a4', 'm4a1s', 'galil', 'famas', 'sg553', 'aug', 'awp', 'ssg08', 'g3sg1',
  'mp9', 'mac10', 'ump45', 'mp5sd', 'bizon', 'nova', 'xm1014', 'mag7', 'sawedoff',
  'deagle', 'usps', 'glock', 'p2000', 'p250', 'fiveseven', 'cz75', 'tec9',
  'knife', 'zeus', 'frag', 'flash', 'smoke',
] as const satisfies readonly WeaponId[];

type FpKey = `${(typeof FP_WEAPONS)[number]}_fp`;

export const MODEL_FILES = {
  soldier_ct: 'soldier_ct.glb',
  soldier_t: 'soldier_t.glb',
  /** Single shared CC0 rigged human skeleton used by all 12 agents (e.g. Quaternius/Kenney). */
  soldier: 'soldier.glb',
  /** Realistic human body, clothes and gear pieces (tools/realism). */
  soldier_human: 'soldier_human.glb',
  /** Simplified rifles for other soldiers' hands. */
  ak47_tp: 'ak47_tp.glb',
  m4a1s_tp: 'm4a1s_tp.glb',
  /** Blocky character (head mesh + face UVs); bodies and outfits are built in code. */
  soldier_noob: 'soldier_noob.glb',
  ...(Object.fromEntries(FP_WEAPONS.map(w => [`${w}_fp`, `${w}_fp.glb`])) as Record<FpKey, string>),
};

export type ModelKey = keyof typeof MODEL_FILES;

export const WEAPON_FP_MODEL_KEY = { ...Object.fromEntries(FP_WEAPONS.map(w => [w, `${w}_fp`])), dualies: 'glock_fp' } as Record<WeaponId, ModelKey>;

export interface AnimatedInstance<Clip extends string = string> {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  isExternalGLB: boolean;
  activeClip: Clip | null;
  play: (clip: Clip, opts?: { loopOnce?: boolean; fade?: number; timeScale?: number }) => boolean;
  update: (dt: number) => void;
}

const GLB_MAGIC = 0x46546c67; // ASCII "glTF" little-endian

/**
 * Modular GLB Asset Loader with Draco mesh decompression & AnimationMixer controller.
 * Automatically loads `.glb` assets from `/public/models/<name>.glb` when present,
 * verifies binary glTF magic bytes (preventing Vite SPA HTML fallback errors),
 * and degrades gracefully to high-detail procedural PBR rigs when absent.
 */
class AssetLoaderImpl {
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private ktx2Loader: KTX2Loader;
  private cache = new Map<string, Promise<GLTF | null>>();
  private resolved = new Map<string, GLTF | null>();

  constructor() {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('./draco/');
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    // KTX2 / Basis Universal textures (KHR_texture_basisu): stay GPU-compressed (ASTC / ETC2 / BC7 / PVRTC)
    this.ktx2Loader = new KTX2Loader();
    this.ktx2Loader.setTranscoderPath('./basis/');
    this.gltfLoader.setKTX2Loader(this.ktx2Loader);
  }

  /** Must be called once with the renderer BEFORE loading, so KTX2 can pick the GPU's compressed format. */
  useRenderer(renderer: THREE.WebGLRenderer) {
    this.ktx2Loader.detectSupport(renderer);
  }

  /**
   * Attempts to fetch and parse `/models/<filename>`.
   * Returns `null` cleanly (and caches the miss) if the `.glb` has not been dropped in yet.
   */
  loadGLB(filename: string): Promise<GLTF | null> {
    const existing = this.cache.get(filename);
    if (existing) return existing;

    const url = `./models/${filename}`;
    const task = (async (): Promise<GLTF | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          this.resolved.set(filename, null);
          return null;
        }
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) {
          // Vite dev/preview SPA fallback when file does not exist in /public/models/
          this.resolved.set(filename, null);
          return null;
        }
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 12 || new DataView(buf).getUint32(0, true) !== GLB_MAGIC) {
          this.resolved.set(filename, null);
          return null;
        }
        const gltf = await this.gltfLoader.parseAsync(buf, './models/');
        this.preparePBRScene(gltf.scene);
        this.resolved.set(filename, gltf);
        return gltf;
      } catch {
        this.resolved.set(filename, null);
        return null;
      }
    })();

    this.cache.set(filename, task);
    return task;
  }

  /**
   * Pre-probes `.glb` files in parallel (with optional progress callback).
   * Pass `keys` to load only those (e.g. characters + the current loadout); other weapons load on demand via `ensure`.
   */
  async preloadAll(onProgress?: (loaded: number, total: number, filename: string) => void, keys?: ModelKey[]) {
    const files = (keys ?? (Object.keys(MODEL_FILES) as ModelKey[])).map(k => MODEL_FILES[k]);
    let done = 0;
    await Promise.all(
      files.map(async f => {
        await this.loadGLB(f);
        done++;
        onProgress?.(done, files.length, f);
      }),
    );
  }

  /** Loads one model on demand (cached; resolves `null` if the file is absent). */
  ensure(key: ModelKey): Promise<GLTF | null> {
    return this.loadGLB(MODEL_FILES[key]);
  }

  /** True once a model has finished loading (or is known to be missing). */
  isSettled(key: ModelKey): boolean {
    return this.resolved.has(MODEL_FILES[key]);
  }

  /** Returns a cached GLTF synchronously if already preloaded (or `null` if missing). */
  getCached(key: ModelKey): GLTF | null {
    return this.resolved.get(MODEL_FILES[key]) ?? null;
  }

  /** Clones a loaded GLTF (preserving skinned meshes) and wires an AnimationMixer + crossfade controller. */
  createAnimatedFromGLTF<Clip extends string>(
    gltf: GLTF,
    opts: { castShadow?: boolean; receiveShadow?: boolean; envIntensity?: number } = {},
  ): AnimatedInstance<Clip> {
    const root = SkeletonUtils.clone(gltf.scene);
    this.preparePBRScene(root, opts.castShadow ?? true, opts.receiveShadow ?? true, opts.envIntensity ?? 1.15);

    const mixer = gltf.animations.length > 0 ? new THREE.AnimationMixer(root) : null;
    const actions = new Map<string, THREE.AnimationAction>();
    if (mixer) {
      for (const clip of gltf.animations) {
        actions.set(clip.name.toLowerCase(), mixer.clipAction(clip));
      }
    }

    let currentAction: THREE.AnimationAction | null = null;
    const instance: AnimatedInstance<Clip> = {
      root,
      mixer,
      isExternalGLB: true,
      activeClip: null,
      play(clip, playOpts = {}) {
        if (!mixer) return false;
        const target = actions.get(clip.toLowerCase());
        if (!target) return false;
        if (currentAction === target && !playOpts.loopOnce) return true;

        const fade = playOpts.fade ?? 0.14;
        target.reset();
        target.timeScale = playOpts.timeScale ?? 1;
        if (playOpts.loopOnce) {
          target.setLoop(THREE.LoopOnce, 1);
          target.clampWhenFinished = true;
        } else {
          target.setLoop(THREE.LoopRepeat, Infinity);
          target.clampWhenFinished = false;
        }
        target.play();
        if (currentAction && currentAction !== target) {
          currentAction.crossFadeTo(target, fade, false);
        }
        currentAction = target;
        instance.activeClip = clip;
        return true;
      },
      update(dt) {
        mixer?.update(dt);
      },
    };
    return instance;
  }

  /** Finds a child bone/empty node by case-insensitive name (e.g. `Muzzle`, `Eject`, `Head`). */
  findNode(root: THREE.Object3D, ...names: string[]): THREE.Object3D | null {
    const targets = names.map(n => n.toLowerCase());
    let found: THREE.Object3D | null = null;
    root.traverse(obj => {
      if (found) return;
      const nm = obj.name.toLowerCase();
      if (targets.some(t => nm === t || nm.includes(t))) found = obj;
    });
    return found;
  }

  private preparePBRScene(root: THREE.Object3D, castShadow = true, receiveShadow = true, envIntensity = 1.15) {
    root.traverse(obj => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (std && 'envMapIntensity' in std) {
          std.envMapIntensity = envIntensity;
        }
      }
    });
  }
}

export const AssetLoader = new AssetLoaderImpl();
