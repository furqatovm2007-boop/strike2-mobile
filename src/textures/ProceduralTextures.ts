import * as THREE from 'three';
import { applyWorldWeathering, registerMaterialForKTX2Upgrade, isWorldMapped } from './MaterialLibrary';

/**
 * Procedural PBR Texture & HDRI Environment Pipeline.
 * Generates seeded albedo, height-derived 3x3 Sobel normalMap, and roughnessMap
 * for every tactical surface, plus a PMREM desert HDRI environment map for
 * realistic metallic weapon and container reflections.
 */

export type TextureKind =
  | 'sandstone' | 'concrete' | 'crate' | 'containerRed' | 'containerBlue'
  | 'containerGreen' | 'brick' | 'metal' | 'sandFloor' | 'tiles' | 'plaster'
  | 'snow' | 'asphalt' | 'planks' | 'grass';

interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  return { c, g };
}

function grain(g: CanvasRenderingContext2D, size: number, r: () => number, amount: number, alpha = 0.08) {
  for (let i = 0; i < amount; i++) {
    const v = r() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    const s = 1 + r() * 2;
    g.fillRect(r() * size, r() * size, s, s);
  }
}

function blotches(g: CanvasRenderingContext2D, size: number, r: () => number, n: number, color: string, maxR: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size, rad = maxR * (0.3 + r() * 0.7);
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, color);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

/** Per-surface PBR parameters: Sobel normal strength and [minRough, maxRough] range. */
const SURFACE_PBR: Record<TextureKind, { strength: number; roughMin: number; roughMax: number; metalness: number; envIntensity: number }> = {
  sandstone:      { strength: 3.2, roughMin: 0.72, roughMax: 0.98, metalness: 0.02, envIntensity: 0.45 },
  sandFloor:      { strength: 2.2, roughMin: 0.78, roughMax: 0.99, metalness: 0.01, envIntensity: 0.35 },
  concrete:       { strength: 2.6, roughMin: 0.62, roughMax: 0.94, metalness: 0.04, envIntensity: 0.55 },
  plaster:        { strength: 2.5, roughMin: 0.68, roughMax: 0.95, metalness: 0.02, envIntensity: 0.45 },
  brick:          { strength: 3.6, roughMin: 0.68, roughMax: 0.96, metalness: 0.03, envIntensity: 0.45 },
  crate:          { strength: 3.1, roughMin: 0.52, roughMax: 0.88, metalness: 0.06, envIntensity: 0.60 },
  containerRed:   { strength: 4.0, roughMin: 0.30, roughMax: 0.74, metalness: 0.62, envIntensity: 1.15 },
  containerBlue:  { strength: 4.0, roughMin: 0.30, roughMax: 0.74, metalness: 0.62, envIntensity: 1.15 },
  containerGreen: { strength: 4.0, roughMin: 0.30, roughMax: 0.74, metalness: 0.62, envIntensity: 1.15 },
  metal:          { strength: 3.0, roughMin: 0.24, roughMax: 0.62, metalness: 0.78, envIntensity: 1.30 },
  tiles:          { strength: 2.8, roughMin: 0.38, roughMax: 0.78, metalness: 0.08, envIntensity: 0.75 },
  snow:           { strength: 1.6, roughMin: 0.55, roughMax: 0.92, metalness: 0.0, envIntensity: 0.6 },
  asphalt:        { strength: 2.4, roughMin: 0.70, roughMax: 0.97, metalness: 0.02, envIntensity: 0.4 },
  planks:         { strength: 3.4, roughMin: 0.60, roughMax: 0.92, metalness: 0.02, envIntensity: 0.45 },
  grass:          { strength: 2.0, roughMin: 0.80, roughMax: 0.99, metalness: 0.0, envIntensity: 0.3 },
};

/**
 * Draws both Albedo (`g`) and Height (`hg`, grayscale 0=deep groove, 255=raised peak)
 * so Sobel normals reflect real structural geometry rather than paint brightness alone.
 */
const generators: Record<TextureKind, (g: CanvasRenderingContext2D, hg: CanvasRenderingContext2D, s: number, r: () => number) => void> = {
  grass(g, hg, s, r) {
    g.fillStyle = '#4f7a34'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#808080'; hg.fillRect(0, 0, s, s);
    blotches(g, s, r, 28, 'rgba(98,140,60,0.4)', s * 0.16);
    blotches(g, s, r, 20, 'rgba(48,78,30,0.35)', s * 0.12);
    blotches(g, s, r, 8, 'rgba(126,104,66,0.28)', s * 0.08); // worn dirt patches
    // Grass blades
    for (let i = 0; i < 9000; i++) {
      const x = r() * s, y = r() * s, l = 3 + r() * 5, hue = 80 + r() * 30, li = 22 + r() * 22;
      g.strokeStyle = `hsla(${hue}, 45%, ${li}%, 0.75)`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - l); g.stroke();
      hg.strokeStyle = `rgba(${150 + r() * 80},${150 + r() * 80},${150 + r() * 80},0.5)`;
      hg.beginPath(); hg.moveTo(x, y); hg.lineTo(x + (r() - 0.5) * 3, y - l); hg.stroke();
    }
    grain(hg, s, r, 6000, 0.2);
  },

  snow(g, hg, s, r) {
    g.fillStyle = '#e9eff6'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#9a9a9a'; hg.fillRect(0, 0, s, s);
    blotches(g, s, r, 30, 'rgba(178,198,222,0.32)', s * 0.16);
    blotches(g, s, r, 22, 'rgba(255,255,255,0.55)', s * 0.12);
    blotches(hg, s, r, 40, 'rgba(220,220,220,0.4)', s * 0.14);
    blotches(hg, s, r, 26, 'rgba(60,60,60,0.25)', s * 0.1);
    // Boot prints / tyre scuffs
    for (let i = 0; i < 18; i++) {
      const x = r() * s, y = r() * s;
      g.fillStyle = 'rgba(150,170,196,0.35)';
      g.beginPath(); g.ellipse(x, y, 4, 8, r() * 3, 0, Math.PI * 2); g.fill();
      hg.fillStyle = 'rgba(40,40,40,0.5)';
      hg.beginPath(); hg.ellipse(x, y, 4, 8, r() * 3, 0, Math.PI * 2); hg.fill();
    }
    grain(g, s, r, 7000, 0.05);
    grain(hg, s, r, 9000, 0.2);
  },

  asphalt(g, hg, s, r) {
    g.fillStyle = '#3b3e42'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#909090'; hg.fillRect(0, 0, s, s);
    blotches(g, s, r, 26, 'rgba(20,22,24,0.35)', s * 0.18);
    blotches(g, s, r, 18, 'rgba(110,112,108,0.22)', s * 0.12);
    // Cracks
    g.strokeStyle = 'rgba(14,15,16,0.7)'; hg.strokeStyle = '#202020';
    for (let i = 0; i < 5; i++) {
      let x = r() * s, y = r() * s;
      g.lineWidth = hg.lineWidth = 1.4;
      g.beginPath(); hg.beginPath(); g.moveTo(x, y); hg.moveTo(x, y);
      for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); hg.lineTo(x, y); }
      g.stroke(); hg.stroke();
    }
    // Faded yellow road marking
    g.fillStyle = 'rgba(214,170,48,0.3)'; g.fillRect(s * 0.47, 0, s * 0.06, s * 0.42);
    g.fillRect(s * 0.47, s * 0.58, s * 0.06, s * 0.42);
    for (let i = 0; i < 9000; i++) {
      const v = 40 + r() * 90;
      g.fillStyle = `rgba(${v},${v},${v},0.28)`; g.fillRect(r() * s, r() * s, 1.3, 1.3);
    }
    grain(hg, s, r, 12000, 0.3);
  },

  planks(g, hg, s, r) {
    const rows = 6, bh = s / rows;
    for (let y = 0; y < rows; y++) {
      const l = 30 + r() * 10;
      g.fillStyle = `hsl(${24 + r() * 6}, ${34 + r() * 10}%, ${l}%)`;
      g.fillRect(0, y * bh, s, bh);
      hg.fillStyle = '#b0b0b0'; hg.fillRect(0, y * bh, s, bh);
      // grain lines
      for (let k = 0; k < 12; k++) {
        const yy = y * bh + r() * bh;
        g.strokeStyle = `rgba(40,22,10,${0.15 + r() * 0.2})`; g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(s * 0.3, yy + (r() - 0.5) * 6, s * 0.7, yy + (r() - 0.5) * 6, s, yy); g.stroke();
      }
      // gap + nails
      g.fillStyle = 'rgba(16,9,4,0.85)'; g.fillRect(0, y * bh, s, 2.5);
      hg.fillStyle = '#1a1a1a'; hg.fillRect(0, y * bh, s, 3);
      const cut = r() * s;
      g.fillRect(cut, y * bh, 2, bh); hg.fillRect(cut, y * bh, 2, bh);
      for (const nx of [cut + 8, cut - 10]) {
        g.fillStyle = 'rgba(70,70,74,0.9)'; g.fillRect(nx, y * bh + 6, 3, 3); g.fillRect(nx, y * bh + bh - 9, 3, 3);
      }
    }
    grain(g, s, r, 5000, 0.08);
    grain(hg, s, r, 6000, 0.14);
  },

  sandstone(g, hg, s, r) {
    g.fillStyle = '#8b6f4a'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#262626'; hg.fillRect(0, 0, s, s); // recessed mortar
    const rows = 8, bh = s / rows;
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (s / 8);
      for (let x = -1; x < 5; x++) {
        const bw = s / 4;
        const l = 66 + r() * 14;
        const hVal = Math.floor(175 + r() * 55);
        g.fillStyle = `hsl(${34 + r() * 6}, ${38 + r() * 10}%, ${l}%)`;
        g.fillRect(x * bw + off + 2.5, y * bh + 2.5, bw - 5, bh - 5);
        // Beveled stone block height
        hg.fillStyle = `rgb(${hVal - 35},${hVal - 35},${hVal - 35})`;
        hg.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, bh - 4);
        hg.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
        hg.fillRect(x * bw + off + 5, y * bh + 5, bw - 10, bh - 10);
      }
    }
    g.globalCompositeOperation = 'multiply';
    blotches(g, s, r, 18, 'rgba(145,108,68,0.32)', s * 0.18);
    g.globalCompositeOperation = 'source-over';
    grain(g, s, r, 6000, 0.12);
    grain(hg, s, r, 5000, 0.16);
  },

  sandFloor(g, hg, s, r) {
    g.fillStyle = '#c8aa7a'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#808080'; hg.fillRect(0, 0, s, s);
    // Wind-blown sand ripples across floor
    for (let y = 0; y < s; y += 2) {
      const wave = Math.sin((y / s) * Math.PI * 12) * 0.5 + 0.5;
      const hv = Math.floor(105 + wave * 65);
      hg.fillStyle = `rgb(${hv},${hv},${hv})`;
      hg.fillRect(0, y, s, 2);
      g.fillStyle = `rgba(245,222,182,${wave * 0.08})`;
      g.fillRect(0, y, s, 2);
    }
    blotches(g, s, r, 38, 'rgba(165,130,86,0.45)', s * 0.14);
    blotches(g, s, r, 24, 'rgba(232,208,168,0.38)', s * 0.11);
    blotches(hg, s, r, 28, 'rgba(210,210,210,0.28)', s * 0.12);
    for (let i = 0; i < 160; i++) {
      const px = r() * s, py = r() * s, pr = 1 + r() * 2.4;
      g.fillStyle = `rgba(105,80,50,${0.22 + r() * 0.3})`;
      g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
      hg.fillStyle = 'rgba(235,235,235,0.6)';
      hg.beginPath(); hg.arc(px, py, pr, 0, Math.PI * 2); hg.fill();
    }
    grain(g, s, r, 9000, 0.1);
    grain(hg, s, r, 8000, 0.15);
  },

  concrete(g, hg, s, r) {
    g.fillStyle = '#969895'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#b4b4b4'; hg.fillRect(0, 0, s, s);
    blotches(g, s, r, 30, 'rgba(65,67,68,0.24)', s * 0.16);
    blotches(g, s, r, 22, 'rgba(210,210,204,0.22)', s * 0.12);
    blotches(hg, s, r, 32, 'rgba(90,90,90,0.32)', s * 0.12);
    // Panel seam grooves
    g.strokeStyle = 'rgba(38,40,42,0.55)'; g.lineWidth = 2.5;
    g.strokeRect(1.5, 1.5, s - 3, s - 3);
    g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
    hg.strokeStyle = '#282828'; hg.lineWidth = 4;
    hg.strokeRect(2, 2, s - 4, s - 4);
    hg.beginPath(); hg.moveTo(0, s / 2); hg.lineTo(s, s / 2); hg.stroke();
    // Tie-rod form holes
    for (const [fx, fy] of [[24, s * 0.25], [s - 24, s * 0.25], [24, s * 0.75], [s - 24, s * 0.75]]) {
      g.fillStyle = 'rgba(32,34,36,0.55)';
      g.beginPath(); g.arc(fx, fy, 3.5, 0, Math.PI * 2); g.fill();
      hg.fillStyle = '#181818';
      hg.beginPath(); hg.arc(fx, fy, 4, 0, Math.PI * 2); hg.fill();
    }
    grain(g, s, r, 8000, 0.11);
    grain(hg, s, r, 8000, 0.18);
  },

  plaster(g, hg, s, r) {
    g.fillStyle = '#dac5a2'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#c8c8c8'; hg.fillRect(0, 0, s, s);
    blotches(g, s, r, 26, 'rgba(158,128,92,0.3)', s * 0.2);
    for (let i = 0; i < 3; i++) {
      const px = r() * s * 0.68, py = r() * s * 0.65;
      hg.fillStyle = '#555555';
      hg.fillRect(px - 2, py - 2, 58, 24);
      for (let k = 0; k < 6; k++) {
        g.fillStyle = `hsl(${18 + r() * 8},46%,${40 + r() * 9}%)`;
        g.fillRect(px + (k % 3) * 18, py + Math.floor(k / 3) * 10, 16, 8);
        hg.fillStyle = '#8c8c8c';
        hg.fillRect(px + (k % 3) * 18, py + Math.floor(k / 3) * 10, 16, 8);
      }
    }
    g.fillStyle = 'rgba(116,92,64,0.62)'; g.fillRect(0, s * 0.86, s, s * 0.14);
    hg.fillStyle = '#a0a0a0'; hg.fillRect(0, s * 0.86, s, s * 0.14);
    grain(g, s, r, 6000, 0.1);
    grain(hg, s, r, 6000, 0.14);
  },

  brick(g, hg, s, r) {
    g.fillStyle = '#4e3326'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#222222'; hg.fillRect(0, 0, s, s);
    const rows = 14, bh = s / rows, bw = s / 6;
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * bw * 0.5;
      for (let x = -1; x < 7; x++) {
        const hv = Math.floor(170 + r() * 65);
        g.fillStyle = `hsl(${10 + r() * 10}, ${46 + r() * 14}%, ${30 + r() * 12}%)`;
        g.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, bh - 4);
        hg.fillStyle = `rgb(${hv},${hv},${hv})`;
        hg.fillRect(x * bw + off + 2.5, y * bh + 2.5, bw - 5, bh - 5);
      }
    }
    grain(g, s, r, 6000, 0.12);
    grain(hg, s, r, 6000, 0.16);
  },

  crate(g, hg, s, r) {
    g.fillStyle = '#8a6135'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#787878'; hg.fillRect(0, 0, s, s);
    const planks = 6, ph = s / planks;
    for (let i = 0; i < planks; i++) {
      g.fillStyle = `hsl(30, ${44 + r() * 10}%, ${34 + r() * 8}%)`;
      g.fillRect(0, i * ph + 1.5, s, ph - 3);
      hg.fillStyle = '#9c9c9c';
      hg.fillRect(0, i * ph + 2, s, ph - 4);
      for (let k = 0; k < 22; k++) {
        const yy = i * ph + r() * ph;
        g.strokeStyle = `rgba(55,32,12,${0.18 + r() * 0.2})`;
        g.beginPath();
        g.moveTo(0, yy); g.bezierCurveTo(s * 0.3, yy + r() * 4 - 2, s * 0.6, yy + r() * 4 - 2, s, yy);
        g.stroke();
        hg.strokeStyle = 'rgba(110,110,110,0.4)';
        hg.beginPath(); hg.moveTo(0, yy); hg.lineTo(s, yy); hg.stroke();
      }
    }
    // Raised timber outer frame + diagonal brace
    const fw = s * 0.105;
    g.fillStyle = '#6c4923';
    g.fillRect(0, 0, s, fw); g.fillRect(0, s - fw, s, fw);
    g.fillRect(0, 0, fw, s); g.fillRect(s - fw, 0, fw, s);
    hg.fillStyle = '#dcdcdc';
    hg.fillRect(0, 0, s, fw); hg.fillRect(0, s - fw, s, fw);
    hg.fillRect(0, 0, fw, s); hg.fillRect(s - fw, 0, fw, s);

    g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4);
    g.fillRect(-s * 0.72, -fw * 0.45, s * 1.44, fw * 0.9); g.restore();
    hg.save(); hg.translate(s / 2, s / 2); hg.rotate(Math.PI / 4);
    hg.fillStyle = '#cfcfcf';
    hg.fillRect(-s * 0.72, -fw * 0.45, s * 1.44, fw * 0.9); hg.restore();

    // Steel corner brackets & bolts
    for (const [x, y] of [[fw * 0.5, fw * 0.5], [s - fw * 0.5, fw * 0.5], [fw * 0.5, s - fw * 0.5], [s - fw * 0.5, s - fw * 0.5]]) {
      g.fillStyle = '#2d3136';
      g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
      hg.fillStyle = '#ffffff';
      hg.beginPath(); hg.arc(x, y, 4, 0, Math.PI * 2); hg.fill();
    }
    grain(g, s, r, 4000, 0.1);
    grain(hg, s, r, 3500, 0.1);
  },

  containerRed(g, hg, s, r) { container(g, hg, s, r, 5, '#9e2f24'); },
  containerBlue(g, hg, s, r) { container(g, hg, s, r, 212, '#1f507c'); },
  containerGreen(g, hg, s, r) { container(g, hg, s, r, 142, '#2d6a44'); },

  metal(g, hg, s, r) {
    g.fillStyle = '#626c77'; g.fillRect(0, 0, s, s);
    hg.fillStyle = '#9a9a9a'; hg.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 2) {
      g.fillStyle = `rgba(255,255,255,${r() * 0.06})`; g.fillRect(0, i, s, 1);
    }
    g.strokeStyle = 'rgba(22,26,32,0.65)'; g.lineWidth = 3;
    g.strokeRect(2, 2, s - 4, s - 4);
    hg.strokeStyle = '#303030'; hg.lineWidth = 4;
    hg.strokeRect(2, 2, s - 4, s - 4);
    for (let x = 16; x < s; x += s / 4) {
      for (const y of [12, s - 12]) {
        g.fillStyle = '#394048';
        g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill();
        hg.fillStyle = '#f2f2f2';
        hg.beginPath(); hg.arc(x, y, 3.5, 0, Math.PI * 2); hg.fill();
      }
    }
    blotches(g, s, r, 10, 'rgba(120,72,42,0.22)', s * 0.1);
    grain(g, s, r, 2500, 0.08);
    grain(hg, s, r, 2500, 0.09);
  },

  tiles(g, hg, s, r) {
    hg.fillStyle = '#282828'; hg.fillRect(0, 0, s, s);
    const n = 8, t = s / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        g.fillStyle = (x + y) % 2 ? `hsl(30,20%,${52 + r() * 6}%)` : `hsl(28,25%,${62 + r() * 6}%)`;
        g.fillRect(x * t, y * t, t, t);
        const hv = 185 + Math.floor(r() * 35);
        hg.fillStyle = `rgb(${hv},${hv},${hv})`;
        hg.fillRect(x * t + 2, y * t + 2, t - 4, t - 4);
      }
    }
    g.strokeStyle = 'rgba(40,30,20,0.45)'; g.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(i * t, 0); g.lineTo(i * t, s); g.stroke();
      g.beginPath(); g.moveTo(0, i * t); g.lineTo(s, i * t); g.stroke();
    }
    grain(g, s, r, 4500, 0.09);
  },
};

function container(
  g: CanvasRenderingContext2D,
  hg: CanvasRenderingContext2D,
  s: number,
  r: () => number,
  hue: number,
  base: string,
) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  hg.fillStyle = '#808080'; hg.fillRect(0, 0, s, s);

  // Trapezoidal corrugated steel ribs (crisp Sobel normals!)
  const ribs = 14, rw = s / ribs;
  for (let i = 0; i < ribs; i++) {
    const x0 = i * rw;
    const grd = g.createLinearGradient(x0, 0, x0 + rw, 0);
    grd.addColorStop(0, `hsla(${hue},46%,22%,0.75)`);
    grd.addColorStop(0.35, `hsla(${hue},52%,48%,0.3)`);
    grd.addColorStop(0.7, `hsla(${hue},50%,44%,0.2)`);
    grd.addColorStop(1, `hsla(${hue},46%,18%,0.8)`);
    g.fillStyle = grd;
    g.fillRect(x0, 0, rw, s);

    const hGrd = hg.createLinearGradient(x0, 0, x0 + rw, 0);
    hGrd.addColorStop(0, '#303030');
    hGrd.addColorStop(0.28, '#e8e8e8');
    hGrd.addColorStop(0.72, '#e8e8e8');
    hGrd.addColorStop(1, '#303030');
    hg.fillStyle = hGrd;
    hg.fillRect(x0, 0, rw, s);
  }

  // Top & bottom heavy structural frame rails
  g.fillStyle = 'rgba(18,22,26,0.68)';
  g.fillRect(0, 0, s, 10); g.fillRect(0, s - 10, s, 10);
  hg.fillStyle = '#ffffff';
  hg.fillRect(0, 0, s, 10); hg.fillRect(0, s - 10, s, 10);

  blotches(g, s, r, 14, 'rgba(115,62,32,0.38)', s * 0.08);
  g.fillStyle = 'rgba(255,255,255,0.82)';
  g.font = `bold ${Math.round(s * 0.068)}px monospace`;
  g.fillText('STRK-2 // 44219', s * 0.08, s * 0.17);
  grain(g, s, r, 3200, 0.08);
}

/**
 * Generates a tileable tangent-space NormalMap (via 3x3 wrapped Sobel filter)
 * and a PBR RoughnessMap from the height canvas + albedo micro-contrast.
 */
function buildNormalAndRoughness(
  heightCtx: CanvasRenderingContext2D,
  albedoCtx: CanvasRenderingContext2D,
  size: number,
  strength: number,
  roughMin: number,
  roughMax: number,
) {
  const hData = heightCtx.getImageData(0, 0, size, size).data;
  const aData = albedoCtx.getImageData(0, 0, size, size).data;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const nOut = nImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const rOut = rImg.data;

  const mask = size - 1; // power-of-two wrap
  const sampleH = (x: number, y: number) => {
    const idx = (((y & mask) * size) + (x & mask)) * 4;
    // Blend 78% structural height + 22% albedo luma for crisp fine surface grain
    const h = hData[idx] / 255;
    const lum = (aData[idx] * 0.299 + aData[idx + 1] * 0.587 + aData[idx + 2] * 0.114) / 255;
    return h * 0.78 + lum * 0.22;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t  = sampleH(x,     y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l  = sampleH(x - 1, y);
      const c  = sampleH(x,     y);
      const r  = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b  = sampleH(x,     y + 1);
      const br = sampleH(x + 1, y + 1);

      // 3x3 Sobel gradient
      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;

      const idx = (y * size + x) * 4;
      nOut[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      nOut[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nOut[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nOut[idx + 3] = 255;

      // Recessed grooves/dust are rougher; raised peaks/ribs are smoother
      const rough = THREE.MathUtils.lerp(roughMax, roughMin, THREE.MathUtils.clamp(c, 0, 1));
      const rv = Math.round(rough * 255);
      rOut[idx] = rv;
      rOut[idx + 1] = rv;
      rOut[idx + 2] = rv;
      rOut[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return { normCanvas, roughCanvas };
}

const pbrCache = new Map<string, PBRTextureSet>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();
let maxAniso = 4;

export function setMaxAnisotropy(v: number) { maxAniso = v; }

export function getPBRTextures(kind: TextureKind, size = 256): PBRTextureSet {
  const key = `${kind}_${size}`;
  const hit = pbrCache.get(key);
  if (hit) return hit;

  const { c: albedoC, g: albedoG } = makeCanvas(size);
  const { c: heightC, g: heightG } = makeCanvas(size);
  void heightC;
  generators[kind](albedoG, heightG, size, rng(kind.length * 9973 + size));

  const cfg = SURFACE_PBR[kind];
  const { normCanvas, roughCanvas } = buildNormalAndRoughness(
    heightG, albedoG, size, cfg.strength, cfg.roughMin, cfg.roughMax,
  );

  const map = new THREE.CanvasTexture(albedoC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAniso;

  const set = { map, normalMap, roughnessMap };
  pbrCache.set(key, set);
  return set;
}

export function getTexture(kind: TextureKind, size = 256): THREE.CanvasTexture {
  return getPBRTextures(kind, size).map;
}

function cloneRepeated(tex: THREE.CanvasTexture, rx: number, ry: number) {
  const t = tex.clone();
  t.source = tex.source; // share underlying GPU image source
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

/**
 * Full PBR material with Albedo + Sobel NormalMap + RoughnessMap + HDRI env reflections.
 * Cached by (kind, quantized repeat) to minimize draw-state switches on mobile GPUs.
 */
export function texturedMaterial(
  kind: TextureKind,
  w: number,
  h: number,
  tile = 2,
  extra: Partial<THREE.MeshStandardMaterialParameters> = {},
) {
  // World-mapped surfaces ignore repeat: one shared material per kind, so static walls batch together
  const shared = isWorldMapped(kind);
  const rx = shared ? 1 : Math.max(1, Math.round(w / tile));
  const ry = shared ? 1 : Math.max(1, Math.round(h / tile));
  const hasExtra = Object.keys(extra).length > 0;
  const cacheKey = `${kind}_${rx}_${ry}`;
  if (!hasExtra) {
    const cached = matCache.get(cacheKey);
    if (cached) return cached;
  }

  const pbr = getPBRTextures(kind);
  const cfg = SURFACE_PBR[kind];
  const mat = new THREE.MeshStandardMaterial({
    map: cloneRepeated(pbr.map, rx, ry),
    normalMap: cloneRepeated(pbr.normalMap, rx, ry),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: cloneRepeated(pbr.roughnessMap, rx, ry),
    roughness: 1.0,
    metalness: cfg.metalness,
    envMapIntensity: cfg.envIntensity,
    ...extra,
  });

  applyWorldWeathering(mat, kind);
  registerMaterialForKTX2Upgrade(kind, mat, rx, ry, extra.color !== undefined);

  if (!hasExtra) matCache.set(cacheKey, mat);
  return mat;
}

/** High-resolution atmospheric sky dome texture. */
/** Sky look for one map: gradient stops (top → bottom), sun glow, cloud tint and count, optional stars. */
export interface SkyStyle {
  stops: [number, string][];
  sun?: { x: number; y: number; r: number; color: string };
  clouds?: { n: number; color: string };
  stars?: number;
}
const DEFAULT_SKY: SkyStyle = {
  stops: [[0, '#1e579c'], [0.28, '#4e8fd1'], [0.47, '#b5d6ef'], [0.51, '#ead5b3'], [0.62, '#c8a578'], [1, '#8d6b45']],
  sun: { x: 355, y: 145, r: 95, color: '255, 240, 210' },
  clouds: { n: 28, color: '255,252,246' },
};
const skyCache = new Map<string, THREE.CanvasTexture>();

export function makeSkyTexture(style: SkyStyle = DEFAULT_SKY): THREE.CanvasTexture {
  const key = JSON.stringify(style);
  const hit = skyCache.get(key);
  if (hit) return hit;
  const { c, g } = makeCanvas(512);
  const grd = g.createLinearGradient(0, 0, 0, 512);
  for (const [o, col] of style.stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 512);
  const r = rng(777);

  if (style.stars) {
    for (let i = 0; i < style.stars; i++) {
      const a = 0.3 + r() * 0.7;
      g.fillStyle = `rgba(255,255,255,${a})`;
      g.fillRect(r() * 512, r() * 220, r() < 0.1 ? 2 : 1, r() < 0.1 ? 2 : 1);
    }
  }
  if (style.sun) {
    const { x, y, r: sr, color } = style.sun;
    const sunGrd = g.createRadialGradient(x, y, 2, x, y, sr);
    sunGrd.addColorStop(0, `rgba(${color}, 0.98)`);
    sunGrd.addColorStop(0.18, `rgba(${color}, 0.6)`);
    sunGrd.addColorStop(1, `rgba(${color}, 0)`);
    g.fillStyle = sunGrd;
    g.fillRect(x - sr, y - sr, sr * 2, sr * 2);
  }

  const cl = style.clouds ?? { n: 0, color: '255,255,255' };
  for (let i = 0; i < cl.n; i++) {
    const x = r() * 512, y = 75 + r() * 140, rad = 28 + r() * 44;
    const grdC = g.createRadialGradient(x, y, 0, x, y, rad);
    grdC.addColorStop(0, `rgba(${cl.color},0.42)`);
    grdC.addColorStop(1, `rgba(${cl.color},0)`);
    g.fillStyle = grdC;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  skyCache.set(key, tex);
  return tex;
}

/**
 * Generates an HDRI-like prefiltered PMREM environment map (sky dome + bright
 * solar disc + warm desert sand bounce + sandstone horizon structures) so
 * metallic guns, scopes, and shipping containers show crisp specular reflections.
 */
export function buildDesertPMREMEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Inverted sky + desert ground sphere
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 20),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide }),
  );
  envScene.add(skyDome);

  // High-intensity HDR solar disc (>1.0 RGB values produce glossy specular highlights)
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 16, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(6.0, 5.3, 4.1) }),
  );
  sunDisc.position.set(24, 38, 18);
  envScene.add(sunDisc);

  // Warm desert sand floor bounce plane
  const groundBounce = new THREE.Mesh(
    new THREE.CircleGeometry(45, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.86, 0.68, 0.46) }),
  );
  groundBounce.rotation.x = -Math.PI / 2;
  groundBounce.position.y = -4;
  envScene.add(groundBounce);

  // Horizon sandstone silhouette blocks for rich anisotropic gun-metal reflections
  const wallColors = [
    new THREE.Color(0.78, 0.64, 0.45),
    new THREE.Color(0.55, 0.45, 0.34),
    new THREE.Color(0.88, 0.75, 0.56),
  ];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(14, 7 + (i % 3) * 3, 4),
      new THREE.MeshBasicMaterial({ color: wallColors[i % wallColors.length] }),
    );
    block.position.set(Math.cos(ang) * 28, -1, Math.sin(ang) * 28);
    block.lookAt(0, 0, 0);
    envScene.add(block);
  }

  const rt = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();
  return rt.texture;
}

/** Procedural bullet-hole decal texture (dark cavity + radial cracks + chipped rim). */
let bulletHoleTex: THREE.CanvasTexture | null = null;
export function getBulletHoleTexture(): THREE.CanvasTexture {
  if (bulletHoleTex) return bulletHoleTex;
  const { c, g } = makeCanvas(64);
  const r = rng(404);

  // Soft outer powder scorch
  const scorch = g.createRadialGradient(32, 32, 4, 32, 32, 28);
  scorch.addColorStop(0, 'rgba(18, 16, 15, 0.96)');
  scorch.addColorStop(0.35, 'rgba(48, 44, 40, 0.78)');
  scorch.addColorStop(0.7, 'rgba(120, 112, 102, 0.28)');
  scorch.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = scorch;
  g.fillRect(0, 0, 64, 64);

  // Chipped crater rim highlight
  g.strokeStyle = 'rgba(210, 198, 180, 0.42)';
  g.lineWidth = 1.8;
  g.beginPath(); g.arc(32, 32, 10, 0, Math.PI * 2); g.stroke();

  // Radial micro-cracks
  g.strokeStyle = 'rgba(24, 22, 20, 0.65)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const len = 12 + r() * 13;
    g.beginPath();
    g.moveTo(32 + Math.cos(a) * 6, 32 + Math.sin(a) * 6);
    g.lineTo(32 + Math.cos(a + 0.12) * len, 32 + Math.sin(a + 0.12) * len);
    g.stroke();
  }

  // Deep dark bullet core
  g.fillStyle = '#090909';
  g.beginPath(); g.arc(32, 32, 6.2, 0, Math.PI * 2); g.fill();

  bulletHoleTex = new THREE.CanvasTexture(c);
  bulletHoleTex.colorSpace = THREE.SRGBColorSpace;
  return bulletHoleTex;
}

/** Soft radial puff sprite texture for impact dust & muzzle smoke. */
let dustPuffTex: THREE.CanvasTexture | null = null;
export function getDustPuffTexture(): THREE.CanvasTexture {
  if (dustPuffTex) return dustPuffTex;
  const { c, g } = makeCanvas(64);
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  grd.addColorStop(0.45, 'rgba(240, 232, 220, 0.45)');
  grd.addColorStop(1, 'rgba(240, 232, 220, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  dustPuffTex = new THREE.CanvasTexture(c);
  dustPuffTex.colorSpace = THREE.SRGBColorSpace;
  return dustPuffTex;
}
