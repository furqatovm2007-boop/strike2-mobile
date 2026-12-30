import * as THREE from 'three';
import { Settings } from './Settings';
import { setMaxAnisotropy, type SkyStyle } from '../textures/ProceduralTextures';
import { initMaterialLibrary, setWeatheringEnabled } from '../textures/MaterialLibrary';
import { EnvironmentManager } from './EnvironmentManager';
import { PostFX, DEFAULT_GRADE, type ColorGradePreset } from './PostFX';

/** Direction of the sun in each bundled sky photo (radians around Y, from its horizontal position). */
const HDRI_SUN_AZIMUTH: Record<string, number> = {
  day: (0.595 - 0.5) * Math.PI * 2, sunset: (0.666 - 0.5) * Math.PI * 2,
  winter: (0.603 - 0.5) * Math.PI * 2, field: (0.6 - 0.5) * Math.PI * 2,
};

export type UpdateFn = (dt: number, time: number) => void;

/**
 * Core WebGL Rendering Pipeline (Three.js 0.188):
 * - ACESFilmicToneMapping + sRGB output + soft PCFShadowMap
 * - Per-map HDRI PMREM image-based lighting shared by world & FP viewmodel scenes
 * - KTX2 PBR material library initialized with GPU compressed-format detection
 * - Quality-tiered PostFX (Low: off / Medium: Bloom + ColorGrade / High: Depth SSAO + Bloom + ColorGrade)
 * - Separate depth-cleared viewmodel pass + dynamic ADS zoom & shot FOV punch
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly viewScene = new THREE.Scene();
  readonly viewCamera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly envMgr: EnvironmentManager;
  readonly postFx: PostFX;

  private updaters: UpdateFn[] = [];
  private clock = new THREE.Clock();
  private fpsAcc = 0;
  private fpsFrames = 0;
  private baseEnvIntensity = 1.0;

  fps = 60;
  frameTimeMs = 16.7;

  /** Extra FOV divisor driven by ADS/scope zoom. */
  zoom = 1;
  /** Transient FOV kick in degrees on weapon fire (decays smoothly). */
  fovPunch = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    // Soft PCF shadows in Three.js r182+ / r188
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;
    setMaxAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    initMaterialLibrary(this.renderer);

    this.camera = new THREE.PerspectiveCamera(Settings.data.fov, 1, 0.05, 350);
    this.camera.rotation.order = 'YXZ';
    this.viewCamera = new THREE.PerspectiveCamera(58, 1, 0.01, 8);

    // Per-map HDRI PMREM manager (instant fallback + async .hdr upgrade)
    this.envMgr = new EnvironmentManager(this.renderer);
    this.scene.environment = this.envMgr.currentEnvMap;
    this.viewScene.environment = this.envMgr.currentEnvMap;

    // Modest sky-to-ground fill (kept balanced for r188 reflective HemisphereLight)
    this.hemi = new THREE.HemisphereLight(0xbcdbff, 0x9e774d, 0.78);
    this.scene.add(this.hemi);
    this.scene.fog = new THREE.FogExp2(0xdac6a3, 0.0085);

    // Primary directional sunlight with tightly fitted shadow frustum
    this.sun = new THREE.DirectionalLight(0xfff0d4, 2.85);
    this.sun.position.set(32, 54, 24);
    this.sun.target.position.set(0, 0, -4);
    this.fitShadowFrustum(32, 34, 6, 130);
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.028;
    this.sun.shadow.radius = 2.0;
    this.scene.add(this.sun, this.sun.target);

    // Viewmodel lighting (matched to HDRI + crisp key/rim so PBR metals pop)
    this.viewScene.add(new THREE.HemisphereLight(0xdbeafe, 0x8c6b48, 0.42));
    const vmKey = new THREE.DirectionalLight(0xfff0d6, 2.15);
    vmKey.position.set(1.8, 2.8, 1.4);
    const vmRim = new THREE.DirectionalLight(0x9ec5ff, 0.65);
    vmRim.position.set(-2.0, 1.2, -1.5);
    this.viewScene.add(vmKey, vmRim);

    this.postFx = new PostFX(this.renderer, this.scene, this.camera);

    this.applyQuality();
    Settings.onChange(() => this.applyQuality());
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    this.resize();
  }

  /** Active PMREM environment map (used by lobby map thumbnails & IBL). */
  get envMap(): THREE.Texture {
    return this.envMgr.currentEnvMap;
  }

  /** Loads and applies a map's HDRI environment map (with instant procedural fallback). */
  setMapEnvironment(hdriId: string, sky?: SkyStyle, envIntensity = 1.0, sunPos?: [number, number, number]) {
    // Turn the photo sky so its sun stands where this map's sunlight comes from
    const az = HDRI_SUN_AZIMUTH[hdriId];
    const rotY = az !== undefined && sunPos ? az - Math.atan2(sunPos[2], sunPos[0]) : 0;
    this.scene.environmentRotation.y = this.viewScene.environmentRotation.y = rotY;
    this.scene.backgroundRotation.y = 0;
    this.envMgr.loadSkyPhoto(hdriId, tex => {
      this.scene.background = tex;
      this.scene.backgroundRotation.y = rotY;
    });
    this.baseEnvIntensity = envIntensity;
    this.syncEnvironmentIntensity();
    this.envMgr.applyForMap(hdriId, sky, envTex => {
      this.scene.environment = envTex;
      this.viewScene.environment = envTex;
    });
  }

  /** Applies per-map color grading and bloom tuning to the PostFX chain. */
  setColorGrade(grade: ColorGradePreset = DEFAULT_GRADE) {
    this.postFx.setColorGrade(grade);
  }

  private syncEnvironmentIntensity() {
    const q = Settings.data.quality;
    const scale = q === 'low' ? 1.0 : q === 'medium' ? 1.0 : 1.02;
    this.scene.environmentIntensity = this.baseEnvIntensity * scale;
    this.viewScene.environmentIntensity = Math.min(1.25, this.baseEnvIntensity * 1.05);
  }

  /** Fits the directional shadow ortho frustum tightly around the active arena. */
  fitShadowFrustum(halfWidth: number, halfHeight: number, near = 6, far = 135) {
    const sc = this.sun.shadow.camera;
    sc.left = -halfWidth;
    sc.right = halfWidth;
    sc.top = halfHeight;
    sc.bottom = -halfHeight;
    sc.near = near;
    sc.far = far;
    sc.updateProjectionMatrix();
  }

  private shadowOff = new THREE.Vector3();
  /** Big maps: a tight, sharp shadow area that moves with the player, snapped to whole texels so edges don't crawl. */
  followShadow(p: THREE.Vector3, half: number) {
    const sc = this.sun.shadow.camera, t = this.sun.target.position;
    const off = this.shadowOff.copy(this.sun.position).sub(t);
    if (sc.right !== half) this.fitShadowFrustum(half, half, 1, off.length() + 90);
    const texel = (half * 2) / this.sun.shadow.mapSize.x;
    const z = off.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    const snap = (v: number) => Math.round(v / texel) * texel;
    t.copy(x.multiplyScalar(snap(p.dot(x)))).add(y.multiplyScalar(snap(p.dot(y)))).add(z.clone().multiplyScalar(p.dot(z)));
    this.sun.position.copy(t).add(off);
    this.sun.target.updateMatrixWorld();
  }

  /** Adds a crisp FOV impulse (in degrees) for weapon recoil impact. */
  punchFov(degrees: number) {
    this.fovPunch = Math.min(6.5, this.fovPunch + degrees);
  }

  applyQuality() {
    const s = Settings.data;
    const dprCap = s.quality === 'low' ? 1.0 : s.quality === 'medium' ? 1.5 : 2.0;
    const baseDpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const effectiveDpr = Math.max(0.5, baseDpr * s.resScale);
    this.renderer.setPixelRatio(effectiveDpr);

    const shadows = s.shadows && s.quality !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    this.sun.shadow.radius = s.quality === 'high' ? 2.6 : 1.8;

    const mapRes = s.quality === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== mapRes) {
      this.sun.shadow.mapSize.set(mapRes, mapRes);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
    }

    this.postFx.setQuality(s.quality);
    setWeatheringEnabled(s.quality !== 'low');
    this.syncEnvironmentIntensity();

    const vmFov = s.viewmodelPreset === 'desktop' ? 64 : s.viewmodelPreset === 'compact' ? 54 : 58;
    this.viewCamera.fov = vmFov;
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.viewCamera.aspect = w / h;
    this.updateFov();
    this.viewCamera.updateProjectionMatrix();
    this.postFx.resize(w, h, this.renderer.getPixelRatio());
  }

  /** Converts horizontal-ish FOV setting + transient shot FOV punch into vertical FOV. */
  updateFov() {
    const hFov = THREE.MathUtils.degToRad(Settings.data.fov + this.fovPunch);
    const aspect = Math.max(1, this.camera.aspect);
    const vFov = 2 * Math.atan(Math.tan(hFov / 2) / aspect);
    this.camera.fov = THREE.MathUtils.radToDeg(vFov) / this.zoom;
    this.camera.updateProjectionMatrix();
  }

  onUpdate(fn: UpdateFn) { this.updaters.push(fn); }

  start() {
    this.renderer.setAnimationLoop(() => {
      const dt = Math.min(0.05, this.clock.getDelta());
      const t = this.clock.elapsedTime;
      if (this.fovPunch > 0.001) {
        this.fovPunch *= Math.exp(-dt * 18);
        if (this.fovPunch < 0.002) this.fovPunch = 0;
      }
      for (const u of this.updaters) u(dt, t);
      this.render();
      this.fpsAcc += dt;
      this.fpsFrames++;
      if (this.fpsAcc >= 0.5) {
        this.fps = Math.round(this.fpsFrames / this.fpsAcc);
        this.frameTimeMs = Math.round((this.fpsAcc / this.fpsFrames) * 10000) / 10;
        this.fpsAcc = 0;
        this.fpsFrames = 0;
      }
    });
  }

  /** True while the home/menu showcase is on screen: post effects are skipped there. */
  menuMode = false;

  render() {
    if (this.postFx.enabled && !this.menuMode) {
      this.postFx.render();
    } else {
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
    }
    this.renderer.clearDepth();
    this.renderer.render(this.viewScene, this.viewCamera);
  }
}
