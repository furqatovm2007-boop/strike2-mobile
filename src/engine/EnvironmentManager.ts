import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import {
  buildDesertPMREMEnvironment,
  type SkyStyle,
} from '../textures/ProceduralTextures';

/**
 * Lazy-loads per-map CC0 HDRI environment maps from `/public/hdri/<id>.hdr`,
 * converts them into GPU PMREM cubemaps for image-based lighting (IBL), and
 * falls back cleanly to a map-matched procedural PMREM sky if an `.hdr` file
 * is absent or offline.
 */
export class EnvironmentManager {
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly hdrLoader = new HDRLoader();
  private readonly cache = new Map<string, THREE.Texture>();
  private readonly pending = new Map<string, Promise<THREE.Texture | null>>();
  private activeRequestId = 0;

  readonly defaultEnvMap: THREE.Texture;
  currentEnvMap: THREE.Texture;

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.defaultEnvMap = buildDesertPMREMEnvironment(renderer);
    this.currentEnvMap = this.defaultEnvMap;
  }

  /**
   * Environment used until (or instead of) a real HDRI file.
   * The neutral desert PMREM keeps material colours true; a sky-tinted fallback
   * (e.g. an orange sunset) turned blue containers grey.
   */
  private getProceduralFallback(_key: string, _sky?: SkyStyle): THREE.Texture {
    return this.defaultEnvMap;
  }

  /** Fetches `/hdri/<id>.hdr` once, guarding against Vite SPA HTML fallbacks. */
  private loadHDRI(id: string): Promise<THREE.Texture | null> {
    const cached = this.cache.get(`hdr:${id}`);
    if (cached) return Promise.resolve(cached);

    const inflight = this.pending.get(id);
    if (inflight) return inflight;

    const task = (async (): Promise<THREE.Texture | null> => {
      try {
        const url = `./hdri/${id}.hdr`;
        const res = await fetch(url);
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) return null;

        const buf = await res.arrayBuffer();
        if (buf.byteLength < 64) return null;
        // Radiance HDR files start with "#?RADIANCE" or "#?RGBE"
        const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 10));
        if (!magic.startsWith('#?')) return null;

        const parsed = this.hdrLoader.parse(buf);
        const tex = new THREE.DataTexture(parsed.data, parsed.width, parsed.height, THREE.RGBAFormat, parsed.type);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.LinearSRGBColorSpace;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;

        const rt = this.pmrem.fromEquirectangular(tex);
        tex.dispose();
        this.cache.set(`hdr:${id}`, rt.texture);
        return rt.texture;
      } catch {
        return null;
      } finally {
        this.pending.delete(id);
      }
    })();

    this.pending.set(id, task);
    return task;
  }

  private readonly skies = new Map<string, Promise<THREE.Texture | null>>();
  private skyRequest = 0;

  /** Swaps in the real sky photo that belongs to an HDRI (the drawn sky shows until it arrives). */
  loadSkyPhoto(id: string, onReady: (tex: THREE.Texture) => void) {
    const req = ++this.skyRequest;
    let p = this.skies.get(id);
    if (!p) {
      p = new THREE.TextureLoader().loadAsync(`./hdri/${id}_sky.webp`).then(t => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        t.colorSpace = THREE.SRGBColorSpace;
        return t as THREE.Texture;
      }).catch(() => { this.skies.delete(id); return null; });
      this.skies.set(id, p);
    }
    void p.then(t => { if (t && req === this.skyRequest) onReady(t); });
  }

  /**
   * Immediately applies a cached HDRI or map-matched procedural fallback, then
   * upgrades `scene.environment` and `viewScene.environment` asynchronously
   * once `/public/hdri/<id>.hdr` finishes loading.
   */
  applyForMap(
    hdriId: string,
    sky: SkyStyle | undefined,
    onReady: (envMap: THREE.Texture) => void,
  ) {
    const reqId = ++this.activeRequestId;

    const cachedHdr = this.cache.get(`hdr:${hdriId}`);
    if (cachedHdr) {
      this.currentEnvMap = cachedHdr;
      onReady(cachedHdr);
      return;
    }

    const fallback = this.getProceduralFallback(hdriId, sky);
    this.currentEnvMap = fallback;
    onReady(fallback);

    void this.loadHDRI(hdriId).then(hdrTex => {
      if (!hdrTex || reqId !== this.activeRequestId) return;
      this.currentEnvMap = hdrTex;
      onReady(hdrTex);
    });
  }
}
