import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Trees built from see-through leaf cards (painted once in code) instead of solid blobs. */

type Kind = 'leaf' | 'pine' | 'pineSnow' | 'palm';
const mats = new Map<Kind, THREE.MeshStandardMaterial>();

function rand(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function paint(kind: Kind): THREE.CanvasTexture {
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!, r = rand(kind.length * 977 + 5);
  if (kind === 'leaf') {
    for (let i = 0; i < 520; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (N * 0.43), x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, s = 6 + r() * 8;
      const l = 17 + r() * 20 + (1 - y / N) * 10;
      g.save(); g.translate(x, y); g.rotate(r() * 6.28);
      g.fillStyle = `hsl(${82 + r() * 24} ${32 + r() * 18}% ${l}%)`;
      g.beginPath(); g.ellipse(0, 0, s, s * 0.45, 0, 0, 6.28); g.fill();
      g.restore();
    }
  } else if (kind === 'palm') {
    // One frond: base at the bottom, tip at the top
    g.strokeStyle = '#6d6a34'; g.lineWidth = 5; g.beginPath(); g.moveTo(N / 2, N); g.lineTo(N / 2, 6); g.stroke();
    for (let y = N - 12; y > 4; y -= 5) for (const s of [-1, 1]) {
      const t = 1 - y / N, len = N * 0.46 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) + 6;
      g.strokeStyle = `hsl(${78 + r() * 18} ${34 + r() * 14}% ${20 + r() * 16}%)`; g.lineWidth = 3.6;
      g.beginPath(); g.moveTo(N / 2, y); g.quadraticCurveTo(N / 2 + s * len * 0.6, y - 16, N / 2 + s * len, y - 6 + r() * 8); g.stroke();
    }
  } else {
    // One fir branch: base at the bottom, tip at the top
    g.strokeStyle = '#3a2a1c'; g.lineWidth = 5; g.beginPath(); g.moveTo(N / 2, N); g.lineTo(N / 2, 10); g.stroke();
    for (let y = N - 8; y > 10; y -= 11) for (const s of [-1, 1]) {
      const len = (y / N) * N * 0.44 + 10, ex = N / 2 + s * len, ey = y - len * 0.45;
      for (let k = 0; k <= 1; k += 0.045) {
        const px = N / 2 + (ex - N / 2) * k, py = y + (ey - y) * k;
        const snow = kind === 'pineSnow' && r() < 0.24;
        g.strokeStyle = snow ? `hsl(212 30% ${84 + r() * 12}%)` : `hsl(${135 + r() * 25} ${22 + r() * 14}% ${13 + r() * 13}%)`;
        g.lineWidth = snow ? 3.4 : 2.2;
        for (const q of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + s * (5 + r() * 4), py + q * (7 + r() * 5) - 5); g.stroke(); }
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function material(kind: Kind) {
  let m = mats.get(kind);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: paint(kind), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.92, color: kind === 'leaf' ? 0xfff0c4 : 0xffffff, envMapIntensity: 0.4 });
    mats.set(kind, m);
  }
  return m;
}

/** Leafy crown at (x, y, z), radius r. Normals point outward so the crown shades like one soft volume. */
export function leafCrown(x: number, y: number, z: number, r: number, cards = 34): THREE.Mesh {
  const rnd = rand(Math.round(x * 31 + z * 17 + 9999)), list: THREE.BufferGeometry[] = [];
  const o = new THREE.Object3D(), n = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    const s = r * (0.75 + rnd() * 0.5), g = new THREE.PlaneGeometry(s, s);
    const u = rnd() * 2 - 1, a = i * 2.39996, q = Math.sqrt(1 - u * u), d = r * (0.45 + rnd() * 0.45);
    o.position.set(Math.cos(a) * q * d, u * d * 0.72, Math.sin(a) * q * d);
    o.rotation.set((rnd() - 0.5) * 1.6, rnd() * 6.28, (rnd() - 0.5) * 1.2);
    o.updateMatrix(); g.applyMatrix4(o.matrix);
    const p = g.attributes.position, nor = g.attributes.normal;
    for (let k = 0; k < p.count; k++) { n.set(p.getX(k), p.getY(k) + r * 0.35, p.getZ(k)).normalize(); nor.setXYZ(k, n.x, n.y, n.z); }
    list.push(g);
  }
  const m = new THREE.Mesh(mergeGeometries(list)!, material('leaf'));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Ring tiers of drooping branch cards (fir) or bent fronds (palm). */
function branches(kind: Kind, tiers: { y: number; len: number; w: number; n: number; tilt: number; bend: number }[], seed: number) {
  const rnd = rand(seed), list: THREE.BufferGeometry[] = [], o = new THREE.Object3D();
  for (const t of tiers) for (let k = 0; k < t.n; k++) {
    const g = new THREE.PlaneGeometry(t.w, t.len, 1, 4), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = p.getY(i) + t.len / 2; p.setXYZ(i, p.getX(i), v, t.bend * (v / t.len) ** 2 * t.len); }
    g.computeVertexNormals();
    o.position.set(0, t.y, 0); o.rotation.order = 'YXZ';
    o.rotation.set(Math.PI / 2 - t.tilt + (rnd() - 0.5) * 0.16, (k / t.n) * Math.PI * 2 + rnd() * 0.5, 0);
    o.updateMatrix(); g.applyMatrix4(o.matrix);
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    list.push(g);
  }
  const m = new THREE.Mesh(mergeGeometries(list)!, material(kind));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function firCrown(h: number, snow: boolean, seed: number) {
  return branches(snow ? 'pineSnow' : 'pine', Array.from({ length: 8 }, (_, i) => {
    const t = i / 7, len = h * (0.36 - t * 0.29);
    return { y: h * (0.2 + t * 0.74), len, w: len * 1.15, n: 9 - Math.floor(t * 3), tilt: -0.28 + t * 0.95, bend: 0.12 };
  }), seed);
}

export const palmCrown = (seed: number) => branches('palm', [
  { y: 0, len: 2.9, w: 1.15, n: 8, tilt: 0.42, bend: 0.55 },
  { y: 0.05, len: 2.4, w: 1, n: 6, tilt: 0.95, bend: 0.5 },
], seed);
