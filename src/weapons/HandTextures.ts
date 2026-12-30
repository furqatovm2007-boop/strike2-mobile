import * as THREE from 'three';

/**
 * Generates crisp procedural PBR normal & roughness maps for first-person
 * tactical gloves, ripstop sleeves, and skin micro-detail.
 * Zero external network dependencies and tiny GPU footprint (128x128).
 */

export interface MicroPBRMaps {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeCanvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return { c, g: c.getContext('2d')! };
}

function heightToNormal(height: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  const { c, g } = makeCanvas(size);
  const img = g.createImageData(size, size);
  const d = img.data;

  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function heightToRoughness(height: Float32Array, size: number, minR: number, maxR: number): THREE.CanvasTexture {
  const { c, g } = makeCanvas(size);
  const img = g.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    // Raised ridges slightly smoother, recessed weave slightly rougher
    const r = Math.round((minR + (1 - height[i]) * (maxR - minR)) * 255);
    const idx = i * 4;
    d[idx] = d[idx + 1] = d[idx + 2] = Math.min(255, Math.max(0, r));
    d[idx + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

let cachedLeather: MicroPBRMaps | null = null;
let cachedRipstop: MicroPBRMaps | null = null;
let cachedSkin: MicroPBRMaps | null = null;

/** Pebbled synthetic leather for tactical glove palms & finger guards. */
export function getGloveLeatherMaps(): MicroPBRMaps {
  if (cachedLeather) return cachedLeather;
  const size = 128;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cell = Math.sin(x * 0.65) * Math.sin(y * 0.65) * 0.35 + 0.5;
      const grain = hash2(x, y) * 0.25;
      h[y * size + x] = Math.min(1, Math.max(0, cell + grain));
    }
  }
  cachedLeather = {
    normalMap: heightToNormal(h, size, 2.2),
    roughnessMap: heightToRoughness(h, size, 0.44, 0.72),
  };
  cachedLeather.normalMap.repeat.set(3, 3);
  cachedLeather.roughnessMap.repeat.set(3, 3);
  return cachedLeather;
}

/** Ripstop woven fabric for combat shirt sleeves & wrist cuffs. */
export function getRipstopMaps(): MicroPBRMaps {
  if (cachedRipstop) return cachedRipstop;
  const size = 128;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = ((x + y) % 4 < 2) ? 0.14 : -0.14;
      const grid = (x % 16 === 0 || y % 16 === 0) ? 0.22 : 0.0;
      const micro = hash2(x, y) * 0.12;
      h[y * size + x] = Math.min(1, Math.max(0, 0.48 + warp + grid + micro));
    }
  }
  cachedRipstop = {
    normalMap: heightToNormal(h, size, 2.4),
    roughnessMap: heightToRoughness(h, size, 0.74, 0.94),
  };
  cachedRipstop.normalMap.repeat.set(4, 4);
  cachedRipstop.roughnessMap.repeat.set(4, 4);
  return cachedRipstop;
}

/** Subtle matte skin micro-pore detail. */
export function getSkinMaps(): MicroPBRMaps {
  if (cachedSkin) return cachedSkin;
  const size = 64;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      h[y * size + x] = 0.45 + hash2(x, y) * 0.22;
    }
  }
  cachedSkin = {
    normalMap: heightToNormal(h, size, 1.0),
    roughnessMap: heightToRoughness(h, size, 0.56, 0.74),
  };
  return cachedSkin;
}
