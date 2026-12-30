import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { GraphicsQuality } from './Settings';

export interface ColorGradePreset {
  /** Subtle multiplicative color tint (linear RGB around 1.0). */
  tint: [number, number, number];
  /** Contrast multiplier (1.0 = neutral). */
  contrast: number;
  /** Saturation multiplier (1.0 = neutral). */
  saturation: number;
  /** Edge vignette strength (0 = off, ~0.12 = subtle). */
  vignette: number;
  /** Bloom strength scale for this map. */
  bloomScale?: number;
}

export const DEFAULT_GRADE: ColorGradePreset = {
  tint: [1.01, 1.0, 0.99],
  contrast: 1.02,
  saturation: 1.01,
  vignette: 0.08,
  bloomScale: 0.75,
};

/**
 * Lightweight 12-tap depth-only SSAO shader (Three.js r188 compatible).
 * Samples the EffectComposer's attached DepthTexture to darken corners and
 * contact seams without needing the removed SSAOPass/GTAOPass addons.
 */
const DepthSSAOShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.DepthTexture | null },
    resolution: { value: new THREE.Vector2(1280, 720) },
    cameraNear: { value: 0.05 },
    cameraFar: { value: 350.0 },
    intensity: { value: 0.42 },
    radiusPx: { value: 14.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>

    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 resolution;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform float intensity;
    uniform float radiusPx;
    varying vec2 vUv;

    float getViewZ(vec2 uv) {
      float fragCoordZ = texture2D(tDepth, uv).x;
      return perspectiveDepthToViewZ(fragCoordZ, cameraNear, cameraFar);
    }

    float interleavedGradientNoise(vec2 pos) {
      return fract(52.9829189 * fract(dot(pos, vec2(0.06711056, 0.00583715))));
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      float rawDepth = texture2D(tDepth, vUv).x;
      if (rawDepth >= 0.9999) {
        gl_FragColor = base;
        return;
      }

      float centerZ = getViewZ(vUv);
      float dist = -centerZ;
      // Fade AO out smoothly at long distances to avoid horizon banding
      float distFade = 1.0 - smoothstep(28.0, 68.0, dist);
      if (distFade <= 0.001) {
        gl_FragColor = base;
        return;
      }

      vec2 texel = 1.0 / max(resolution, vec2(1.0));
      float scale = clamp(radiusPx * (4.5 / max(dist, 1.2)), 3.0, radiusPx);
      float angle0 = interleavedGradientNoise(gl_FragCoord.xy) * 6.2831853;

      float occ = 0.0;
      const int SAMPLES = 8;
      for (int i = 0; i < SAMPLES; i++) {
        float fi = (float(i) + 0.5) / float(SAMPLES);
        float ang = angle0 + float(i) * 2.3999632; // golden angle
        float rad = sqrt(fi) * scale;
        vec2 suv = clamp(vUv + vec2(cos(ang), sin(ang)) * rad * texel, vec2(0.001), vec2(0.999));
        float sampleZ = getViewZ(suv);
        float delta = sampleZ - centerZ; // positive if sample is closer to camera
        float rangeCheck = smoothstep(0.0, 1.0, 1.6 / max(abs(delta), 0.001));
        occ += step(0.035, delta) * (1.0 - smoothstep(0.035, 1.5, delta)) * rangeCheck;
      }

      float ao = 1.0 - (occ / float(SAMPLES)) * intensity * distFade;
      gl_FragColor = vec4(base.rgb * clamp(ao, 0.45, 1.0), base.a);
    }
  `,
};

/** Subtle per-map color grade + edge vignette in linear HDR space before OutputPass. */
const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    contrast: { value: 1.04 },
    saturation: { value: 1.03 },
    vignette: { value: 0.12 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 tint;
    uniform float contrast;
    uniform float saturation;
    uniform float vignette;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = max(tex.rgb, vec3(0.0));

      // Per-map tint
      c *= tint;

      // Saturation in linear space
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(luma), c, saturation);

      // Filmic-friendly gentle contrast around mid-grey (0.18)
      c = max(vec3(0.0), (c - 0.18) * contrast + 0.18);

      // Subtle corner vignette
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * vignette * 2.2;
      c *= clamp(vig, 0.72, 1.0);

      gl_FragColor = vec4(c, tex.a);
    }
  `,
};

/**
 * Quality-tiered Post-Processing Pipeline:
 * - Low: disabled (zero render-target overhead for mobile GPUs)
 * - Medium: UnrealBloomPass + per-map ColorGrade + OutputPass (ACES + sRGB)
 * - High: Depth SSAO + UnrealBloomPass + per-map ColorGrade + OutputPass
 */
export class PostFX {
  readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly ssaoPass: ShaderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;
  private readonly depthTexture: THREE.DepthTexture;

  enabled = false;
  private quality: GraphicsQuality = 'medium';
  private bloomScale = 1.0;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);

    this.depthTexture = new THREE.DepthTexture(w, h);
    this.depthTexture.format = THREE.DepthFormat;
    this.depthTexture.type = THREE.UnsignedIntType;

    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      depthTexture: this.depthTexture,
      samples: 0,
    });

    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(scene, camera);

    this.ssaoPass = new ShaderPass(DepthSSAOShader);
    this.ssaoPass.uniforms.tDepth.value = this.depthTexture;
    this.ssaoPass.uniforms.cameraNear.value = camera.near;
    this.ssaoPass.uniforms.cameraFar.value = camera.far;

    // Half-resolution bloom with high threshold so only muzzle flashes & bright glints bloom
    const halfW = Math.max(1, Math.floor(w * 0.5));
    const halfH = Math.max(1, Math.floor(h * 0.5));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(halfW, halfH), 0.18, 0.35, 1.35);
    this.gradePass = new ShaderPass(ColorGradeShader);
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.ssaoPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);

    this.setColorGrade(DEFAULT_GRADE);
    this.setQuality('medium');
  }

  setQuality(q: GraphicsQuality) {
    this.quality = q;
    this.enabled = q !== 'low';
    this.ssaoPass.enabled = q === 'high';
    this.bloomPass.enabled = q !== 'low';
    this.gradePass.enabled = q !== 'low';
    this.syncBloomStrength();
  }

  setColorGrade(preset: ColorGradePreset) {
    this.gradePass.uniforms.tint.value.set(preset.tint[0], preset.tint[1], preset.tint[2]);
    this.gradePass.uniforms.contrast.value = preset.contrast;
    this.gradePass.uniforms.saturation.value = preset.saturation;
    this.gradePass.uniforms.vignette.value = preset.vignette;
    this.bloomScale = preset.bloomScale ?? 1.0;
    this.syncBloomStrength();
  }

  private syncBloomStrength() {
    const base = this.quality === 'high' ? 0.22 : 0.15;
    this.bloomPass.strength = base * this.bloomScale;
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(cssWidth, cssHeight);
    const halfW = Math.max(1, Math.floor(cssWidth * pixelRatio * 0.5));
    const halfH = Math.max(1, Math.floor(cssHeight * pixelRatio * 0.5));
    this.ssaoPass.uniforms.resolution.value.set(halfW, halfH);
    this.ssaoPass.uniforms.cameraNear.value = this.camera.near;
    this.ssaoPass.uniforms.cameraFar.value = this.camera.far;
    this.bloomPass.resolution.set(halfW, halfH);
  }

  render() {
    this.composer.render();
  }
}
