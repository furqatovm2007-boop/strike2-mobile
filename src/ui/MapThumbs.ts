import * as THREE from 'three';
import { PhysicsWorld } from '../engine/Physics';
import { buildMapById } from '../maps/MapManager';
import type { MapId } from '../maps/MapBuilder';
import { makeSkyTexture } from '../textures/ProceduralTextures';

/**
 * Renders a small picture of each map (its real geometry, sky and light) for the lobby cards.
 * Done once per map, one at a time, off the main scene, then cached as an image URL.
 */
const cache = new Map<MapId, string>();
let queue: Promise<unknown> = Promise.resolve();

export function mapThumb(renderer: THREE.WebGLRenderer, env: THREE.Texture | null, id: MapId): Promise<string> {
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit);
  const job = queue.then(() => new Promise<string>(res => setTimeout(() => res(render(renderer, env, id)), 30)));
  queue = job.catch(() => undefined);
  return job;
}

function render(renderer: THREE.WebGLRenderer, env: THREE.Texture | null, id: MapId): string {
  const hit = cache.get(id);
  if (hit) return hit;
  const W = 400, H = 240;
  const built = buildMapById(id, new PhysicsWorld());
  const m = built.meta, a = m.atmo;
  const scene = new THREE.Scene();
  scene.background = makeSkyTexture(a?.sky);
  scene.fog = new THREE.FogExp2(m.fogColor, m.fogDensity * 0.45);
  scene.add(built.group);
  scene.add(new THREE.HemisphereLight(a?.hemi?.sky ?? 0xbcdbff, a?.hemi?.ground ?? 0x9e774d, (a?.hemi?.intensity ?? 0.78) * 1.1));
  const sun = new THREE.DirectionalLight(a?.sun?.color ?? 0xfff0d4, a?.sun?.intensity ?? 2.85);
  const sp = a?.sun?.pos ?? [32, 54, 24];
  sun.position.set(built.orbitCenter.x + sp[0], sp[1], built.orbitCenter.z + sp[2]);
  sun.target.position.copy(built.orbitCenter);
  scene.add(sun, sun.target);
  scene.environment = env;
  if (a?.night) scene.environmentIntensity = 0.3;

  const cam = new THREE.PerspectiveCamera(46, W / H, 0.5, 400);
  const c = built.orbitCenter, r = built.orbitRadius;
  cam.position.set(c.x + r * 0.42, built.orbitHeight * 0.62, c.z - r * 0.62);
  cam.lookAt(c.x - r * 0.05, 0.5, c.z + r * 0.12);

  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevExp = renderer.toneMappingExposure, prevShadow = renderer.shadowMap.enabled;
  renderer.toneMappingExposure = a?.exposure ?? 1.1;
  renderer.shadowMap.enabled = false;
  built.tick?.(0.016, 1, cam.position);
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  const px = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
  renderer.setRenderTarget(null);
  renderer.toneMappingExposure = prevExp;
  renderer.shadowMap.enabled = prevShadow;

  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  g.putImageData(img, 0, 0);
  const url = cv.toDataURL('image/jpeg', 0.82);

  rt.dispose();
  built.group.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh || (o as THREE.Points).isPoints) mesh.geometry?.dispose(); });
  cache.set(id, url);
  return url;
}
