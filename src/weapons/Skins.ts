import * as THREE from 'three';

export type SkinPattern = 'none' | 'camo' | 'digital' | 'stripes' | 'tiger' | 'carbon' | 'splash';
export interface WeaponSkin { c1: string; c2: string; p: SkinPattern; st?: string }

export const SKIN_PATTERNS: { id: SkinPattern; label: string }[] = [
  { id: 'none', label: 'SOLID' }, { id: 'camo', label: 'CAMO' }, { id: 'digital', label: 'DIGITAL' },
  { id: 'stripes', label: 'STRIPES' }, { id: 'tiger', label: 'TIGER' }, { id: 'carbon', label: 'CARBON' },
  { id: 'splash', label: 'SPLASH' },
];
export const SKIN_COLORS = [
  '#1f2329', '#e8e8e8', '#c8a55a', '#ffd23f', '#ff8a1f', '#e53935', '#c2185b', '#8e44ad',
  '#3f51b5', '#1e88e5', '#00bcd4', '#26a69a', '#43a047', '#7cb342', '#6d4c41', '#556b2f',
];
export const SKIN_STICKERS = ['', '⭐', '🔥', '💀', '⚡', '👑', '🐺', '🦅', '❤️', '🎯', '🇺🇿', '😈'];
const PATTERN_INDEX: Record<SkinPattern, number> = { none: 0, camo: 1, digital: 2, stripes: 3, tiger: 4, carbon: 5, splash: 6 };

const HEX = /^#[0-9a-f]{6}$/i;
/** Validates a skin from storage or from another player. */
export function cleanSkin(v: unknown): WeaponSkin | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.c1 !== 'string' || !HEX.test(o.c1) || typeof o.c2 !== 'string' || !HEX.test(o.c2)) return undefined;
  if (typeof o.p !== 'string' || !(o.p in PATTERN_INDEX)) return undefined;
  const st = typeof o.st === 'string' && SKIN_STICKERS.includes(o.st) ? o.st : '';
  return { c1: o.c1, c2: o.c2, p: o.p as SkinPattern, st };
}

const skinKey = (s?: WeaponSkin) => (s ? `${s.c1}${s.c2}${s.p}${s.st ?? ''}` : '');

const GLSL_FUNCS = /* glsl */`
varying vec3 vSkPos;
uniform vec3 uSkA; uniform vec3 uSkB; uniform int uSkP; uniform float uSkScale;
float skHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float skNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(skHash(i), skHash(i + vec3(1,0,0)), f.x), mix(skHash(i + vec3(0,1,0)), skHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(skHash(i + vec3(0,0,1)), skHash(i + vec3(1,0,1)), f.x), mix(skHash(i + vec3(0,1,1)), skHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float skFbm(vec3 p) { return skNoise(p) * 0.6 + skNoise(p * 2.1) * 0.3 + skNoise(p * 4.3) * 0.1; }
`;
const GLSL_APPLY = /* glsl */`
{
  vec3 q = vSkPos * uSkScale;
  float m = 0.0;
  if (uSkP == 1) m = smoothstep(0.47, 0.53, skFbm(q * 0.55));
  else if (uSkP == 2) m = step(0.55, skHash(floor(q * 1.6)));
  else if (uSkP == 3) m = step(0.5, fract((q.x + q.y + q.z) * 0.32));
  else if (uSkP == 4) m = smoothstep(0.62, 0.7, abs(sin(q.z * 0.9 + skFbm(q * 0.45) * 5.0)));
  else if (uSkP == 5) { vec3 g = floor(q * 3.0); m = mod(g.x + g.y + g.z, 2.0) * 0.55; }
  else if (uSkP == 6) m = smoothstep(0.62, 0.66, skFbm(q * 0.9 + 7.0));
  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(uSkA, uSkB, m) * (0.3 + 1.45 * lum);
}
`;

function paint(mat: THREE.MeshStandardMaterial, skin: WeaponSkin, scale: number): THREE.MeshStandardMaterial {
  const m = mat.clone();
  const a = new THREE.Color(skin.c1), b = new THREE.Color(skin.c2);
  const p = PATTERN_INDEX[skin.p];
  m.metalness = Math.min(m.metalness, 0.55);
  m.roughness = Math.max(m.roughness, 0.35);
  m.onBeforeCompile = shader => {
    shader.uniforms.uSkA = { value: a };
    shader.uniforms.uSkB = { value: b };
    shader.uniforms.uSkP = { value: p };
    shader.uniforms.uSkScale = { value: scale };
    shader.vertexShader = 'varying vec3 vSkPos;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkPos = position;');
    shader.fragmentShader = GLSL_FUNCS + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + GLSL_APPLY);
  };
  m.customProgramCacheKey = () => 's2skin';
  m.userData.skinned = true;
  return m;
}

let stickerCache = new Map<string, THREE.CanvasTexture>();
function stickerTexture(emoji: string) {
  let t = stickerCache.get(emoji);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(emoji, 64, 70);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  stickerCache.set(emoji, t);
  return t;
}

const isGunMesh = (o: THREE.Object3D): o is THREE.Mesh => {
  const m = o as THREE.Mesh;
  if (!m.isMesh || o.userData.procArm || o.userData.skinSticker) return false;
  const mat = m.material as THREE.Material;
  return !Array.isArray(mat) && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial === true && !mat.transparent && mat.blending === THREE.NormalBlending;
};

/**
 * Paints every gun part under `root` (not the gloved arms or the muzzle flash) with the skin.
 * Pass `undefined` to restore the factory finish. Cheap to call again with the same skin.
 * `sticker` false skips the decal (third-person guns are too small for one).
 */
export function applySkin(root: THREE.Object3D, skin: WeaponSkin | undefined, sticker = true) {
  const key = skinKey(skin);
  if (root.userData.skinKey === key) return;
  root.userData.skinKey = key;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rel = new THREE.Matrix4(), sc = new THREE.Vector3();
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  root.traverse(o => {
    if (o.userData.skinSticker) { o.visible = false; return; }
    if (!isGunMesh(o)) return;
    if (!o.userData.skinOrig) o.userData.skinOrig = o.material;
    const orig = o.userData.skinOrig as THREE.MeshStandardMaterial;
    if (o.material !== orig) (o.material as THREE.Material).dispose();
    if (!skin) { o.material = orig; return; }
    rel.multiplyMatrices(inv, o.matrixWorld);
    rel.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
    // Pattern density: about 45 cells per metre of real gun, whatever the model's own units are
    o.material = paint(orig, skin, Math.max(Math.abs(sc.x), Math.abs(sc.y), Math.abs(sc.z)) * 45);
    if (o.geometry.boundingBox === null) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox!).applyMatrix4(rel);
    box.union(tmp);
  });
  if (!sticker || !skin?.st || box.isEmpty()) return;
  // Decal on the gun's left side (the side the player sees), a bit behind the middle
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const s = Math.min(size.y * 0.55, size.z * 0.22);
  let decal = root.children.find(o => o.userData.skinSticker) as THREE.Mesh | undefined;
  if (!decal) {
    decal = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    decal.userData.skinSticker = true;
    decal.rotation.y = -Math.PI / 2;
    root.add(decal);
  }
  (decal.material as THREE.MeshBasicMaterial).map = stickerTexture(skin.st);
  (decal.material as THREE.MeshBasicMaterial).needsUpdate = true;
  decal.scale.setScalar(s);
  decal.position.set(box.min.x - 0.002, c.y + size.y * 0.05, c.z + size.z * 0.08);
  decal.visible = true;
}
