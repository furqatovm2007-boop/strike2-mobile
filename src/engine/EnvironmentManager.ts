import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import {
  buildDesertPMREMEnvironment,
  type SkyStyle,
} from '../textures/ProceduralTextures';

/** Light of a city at night, drawn here: dark blue sky, coloured shop light round the horizon. */
function nightGlow(ice: boolean) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!, sky = g.createLinearGradient(0, 0, 0, 256);
  for (const [o, k] of (ice ? [[0, '#2a4a70'], [0.4, '#48769a'], [0.5, '#8fb4c8'], [0.54, '#b4c8d8'], [1, '#93a8bc']] : [[0, '#26345c'], [0.4, '#33406e'], [0.52, '#4a3f66'], [0.6, '#20222e'], [1, '#17181f']]) as [number, string][]) sky.addColorStop(o, k);
  g.fillStyle = sky; g.fillRect(0, 0, 512, 256);
  g.globalCompositeOperation = 'lighter';
  (ice ? ['60,255,170', '40,200,255', '70,255,200', '120,110,255'] : ['255,60,170', '40,200,255', '255,170,70', '150,90,255', '60,255,200', '255,90,90', '90,150,255', '255,210,140']).forEach((k, i) => {
    const x = 32 + i * (ice ? 128 : 64), y = ice ? 60 : 108 + (i * 37) % 22, r = 40 + (i * 13) % 18, d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, `rgba(${k},0.95)`); d.addColorStop(0.35, `rgba(${k},0.4)`); d.addColorStop(1, `rgba(${k},0)`);
    g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2);
  });
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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

    if (id === 'night' || id === 'aurora') {
      const rt = this.pmrem.fromEquirectangular(nightGlow(id === 'aurora'));
      this.cache.set(`hdr:${id}`, rt.texture);
      return Promise.resolve(rt.texture);
    }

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
    if (id === 'night' || id === 'aurora') return; // the drawn sky stays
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
