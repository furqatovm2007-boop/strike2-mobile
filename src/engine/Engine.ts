import * as THREE from 'three';
import { Settings } from './Settings';
import { buildDesertPMREMEnvironment, setMaxAnisotropy } from '../textures/ProceduralTextures';

export type UpdateFn = (dt: number, time: number) => void;

/**
 * Core WebGL Rendering Pipeline:
 * - ACESFilmicToneMapping (exposure 1.1), SRGBColorSpace, MSAA, PCFSoftShadowMap
 * - Procedural HDRI-like PMREM environment map shared by world & FP viewmodel scenes
 * - Fitted warm directional sunlight shadow frustum + sky/sand HemisphereLight + FogExp2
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
  readonly envMap: THREE.Texture;

  private updaters: UpdateFn[] = [];
  private clock = new THREE.Clock();
  private fpsAcc = 0;
  private fpsFrames = 0;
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
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    setMaxAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));

    this.camera = new THREE.PerspectiveCamera(Settings.data.fov, 1, 0.05, 350);
    this.camera.rotation.order = 'YXZ';
    this.viewCamera = new THREE.PerspectiveCamera(58, 1, 0.01, 8);

    // Procedural HDRI PMREM reflections for metallic guns, scopes & containers
    this.envMap = buildDesertPMREMEnvironment(this.renderer);
    this.scene.environment = this.envMap;
    this.viewScene.environment = this.envMap;

    // Atmospheric sky-to-desert bounce + exponential distance haze
    this.hemi = new THREE.HemisphereLight(0xbcdbff, 0x9e774d, 0.78);
    this.scene.add(this.hemi);
    this.scene.fog = new THREE.FogExp2(0xdac6a3, 0.0095);

    // Warm desert sunlight with tightly fitted shadow frustum
    this.sun = new THREE.DirectionalLight(0xfff0d4, 2.85);
    this.sun.position.set(32, 54, 24);
    this.sun.target.position.set(0, 0, -4);
    this.fitShadowFrustum(32, 34, 6, 130);
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.024;
    this.scene.add(this.sun, this.sun.target);

    // Viewmodel lighting (matched to sun azimuth + warm sand rim so PBR metals pop)
    this.viewScene.add(new THREE.HemisphereLight(0xdbeafe, 0x8c6b48, 0.85));
    const vmKey = new THREE.DirectionalLight(0xfff0d6, 2.1);
    vmKey.position.set(1.8, 2.8, 1.4);
    const vmRim = new THREE.DirectionalLight(0x9ec5ff, 0.65);
    vmRim.position.set(-2.0, 1.2, -1.5);
    this.viewScene.add(vmKey, vmRim);

    this.applyQuality();
    Settings.onChange(() => this.applyQuality());
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    this.resize();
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

  /** Adds a crisp FOV impulse (in degrees) for weapon recoil impact. */
  punchFov(degrees: number) {
    this.fovPunch = Math.min(6.5, this.fovPunch + degrees);
  }

  applyQuality() {
    const s = Settings.data;
    const dprCap = s.quality === 'low' ? 1.0 : s.quality === 'medium' ? 1.5 : 2.0;
    const baseDpr = Math.min(window.devicePixelRatio || 1, dprCap);
    this.renderer.setPixelRatio(Math.max(0.5, baseDpr * s.resScale));

    const shadows = s.shadows && s.quality !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    const mapRes = s.quality === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== mapRes) {
      this.sun.shadow.mapSize.set(mapRes, mapRes);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
    }

    const vmFov = s.viewmodelPreset === 'desktop' ? 64 : s.viewmodelPreset === 'compact' ? 54 : 58;
    this.viewCamera.fov = vmFov;
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.viewCamera.aspect = w / h;
    this.updateFov();
    this.viewCamera.updateProjectionMatrix();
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

  render() {
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.viewScene, this.viewCamera);
  }
}
