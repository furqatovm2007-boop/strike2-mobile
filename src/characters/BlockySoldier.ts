import * as THREE from 'three';
import { AssetLoader } from '../engine/AssetLoader';
import {
  box, buildThirdPersonRifle, registerBlockyBuilder,
  type HitZone, type SoldierBody, type SoldierJoints,
} from './ProceduralSoldier';

/**
 * Blocky (Roblox-proportion) soldiers built around the `soldier_noob.glb` head:
 * the body is rebuilt from boxes in the same 1-2-2 stud proportions so every limb can animate,
 * the face is redrawn per soldier on a small canvas, and clothing / headgear / beards are 3D parts.
 * CT always wear blue + a blue armband, T always wear desert/olive/brown + a red armband.
 */

const STUD = 1.85 / 5.1;               // model is 5.1 studs tall -> 1.85 m
const S = (v: number) => v * STUD;

// ---------- Head mesh (taken once from the GLB) ----------
let headGeo: THREE.BufferGeometry | null = null;

function getHeadGeometry(): THREE.BufferGeometry | null {
  if (headGeo) return headGeo;
  const gltf = AssetLoader.getCached('soldier_noob');
  if (!gltf) return null;
  gltf.scene.updateMatrixWorld(true);
  let src: THREE.Mesh | null = null;
  gltf.scene.traverse(o => { if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh; });
  if (!src) return null;
  const mesh = src as THREE.Mesh;
  const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).toNonIndexed();
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  // Head = triangles whose three corners all sit above the neck line (1.9 studs in model space)
  const P: number[] = [], N: number[] = [], U: number[] = [];
  let cx = 0, cz = 0, minY = Infinity, n = 0;
  for (let t = 0; t < pos.count; t += 3) {
    if (pos.getY(t) > 1.9 && pos.getY(t + 1) > 1.9 && pos.getY(t + 2) > 1.9) {
      for (let k = 0; k < 3; k++) { cx += pos.getX(t + k); cz += pos.getZ(t + k); minY = Math.min(minY, pos.getY(t + k)); n++; }
    }
  }
  if (!n) return null;
  cx /= n; cz /= n;
  for (let t = 0; t < pos.count; t += 3) {
    if (!(pos.getY(t) > 1.9 && pos.getY(t + 1) > 1.9 && pos.getY(t + 2) > 1.9)) continue;
    for (let k = 0; k < 3; k++) {
      const i = t + k;
      // Model faces -X: remap to the engine's +Z forward / +X left, neck at the origin
      P.push(S(pos.getZ(i) - cz), S(pos.getY(i) - minY), S(-(pos.getX(i) - cx)));
      N.push(nor.getZ(i), nor.getY(i), -nor.getX(i));
      // Face square of the atlas (128 px at the bottom-right) -> 0..1 of a per-soldier face canvas
      U.push((uv.getX(i) - 0.874) / 0.126, (uv.getY(i) - 0.75) / 0.25);
    }
  }
  headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  headGeo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  headGeo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  headGeo.computeBoundingBox();
  return headGeo;
}

// ---------- Outfits ----------
type Rand = () => number;
function rng(seed: number): Rand {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = <T,>(r: Rand, arr: T[]) => arr[Math.floor(r() * arr.length)];
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

const SKIN = [0xffdbac, 0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xd9a67e];
const HAIR = [0x1b1510, 0x3b2a1a, 0x5a3b22, 0x2a2a2a, 0x8a6a3a];

interface Outfit {
  skin: number; hair: number;
  shirt: number; pants: number; vest: number; pouch: number; boots: number; gloves: number;
  band: number;
  headgear: 'helmet' | 'cap' | 'capBack' | 'beret' | 'beanie' | 'balaclava' | 'shemagh' | 'none';
  headgearColor: number;
  beard: 'none' | 'full' | 'goatee' | 'stubble' | 'mustache';
  glasses: boolean; goggles: boolean; headset: boolean; backpack: boolean; kneepads: boolean;
}

function makeOutfit(team: 'ct' | 't', r: Rand): Outfit {
  const skin = pick(r, SKIN), hair = pick(r, HAIR);
  if (team === 'ct') {
    const headgear = pick(r, ['helmet', 'helmet', 'cap', 'capBack', 'beret', 'none'] as const);
    return {
      skin, hair,
      shirt: pick(r, [0x1f3a5f, 0x22304a, 0x2c4766, 0x1b2b40]),
      pants: pick(r, [0x1a2433, 0x232a36, 0x2b3a52]),
      vest: pick(r, [0x111a26, 0x1d2d44, 0x2a3442]),
      pouch: pick(r, [0x2d445f, 0x34495e]),
      boots: 0x14171c, gloves: pick(r, [0x14171c, 0x23262c]),
      band: 0x2f8cff,
      headgear, headgearColor: headgear === 'beret' ? 0x1e4fa0 : pick(r, [0x1a2638, 0x22324a, 0x101820]),
      beard: pick(r, ['none', 'none', 'none', 'stubble', 'mustache', 'goatee'] as const),
      glasses: r() < 0.35, goggles: headgear === 'helmet' && r() < 0.6, headset: r() < 0.6,
      backpack: r() < 0.3, kneepads: r() < 0.6,
    };
  }
  const headgear = pick(r, ['balaclava', 'balaclava', 'shemagh', 'beanie', 'cap', 'none'] as const);
  return {
    skin, hair,
    shirt: pick(r, [0x9c8559, 0x5e6440, 0x6b4d33, 0x7d6a4a, 0x2b2620]),
    pants: pick(r, [0x4b4234, 0x5a4a35, 0x4f5236, 0x3a332a]),
    vest: pick(r, [0x4a3f2e, 0x3d3a2a, 0x5a4b36]),
    pouch: pick(r, [0x6b5a40, 0x5b5236]),
    boots: pick(r, [0x2a2219, 0x14171c]), gloves: pick(r, [0x2a2219, 0x3b3226, 0x14171c]),
    band: 0xe0352b,
    headgear,
    headgearColor: headgear === 'shemagh' ? pick(r, [0xb9522e, 0xd8cfb8, 0xa83a32]) : pick(r, [0x2a2725, 0x473d32, 0x5d5a3c, 0x1a1a1a]),
    beard: pick(r, ['full', 'full', 'goatee', 'stubble', 'mustache', 'none'] as const),
    glasses: r() < 0.25, goggles: false, headset: false,
    backpack: r() < 0.35, kneepads: r() < 0.3,
  };
}

// ---------- Face canvas (128 px; drawn upright, then mapped onto the head) ----------
function drawFace(o: Outfit, team: 'ct' | 't', r: Rand): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // Author with y down = down the head (the head's UV v grows upward)
  g.setTransform(1, 0, 0, -1, 0, 128);
  const cx = 62;
  g.fillStyle = hex(o.skin);
  g.fillRect(0, 0, 128, 128);

  const masked = o.headgear === 'balaclava';
  if (masked) {
    g.fillStyle = hex(o.headgearColor);
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = hex(o.skin);
    g.fillRect(cx - 24, 33, 48, 18);           // eye slit
  } else {
    // Hair line on top / sides
    if (o.headgear === 'none' || o.headgear === 'beret' || o.headgear === 'capBack') {
      g.fillStyle = hex(o.hair);
      g.fillRect(0, 0, 128, team === 't' ? 22 : 18);
      g.fillRect(0, 0, 16, 60); g.fillRect(112, 0, 16, 60);
    }
    // Beards
    g.fillStyle = hex(o.hair);
    if (o.beard === 'full') {
      g.fillRect(cx - 36, 70, 72, 40);
      g.fillRect(cx - 40, 52, 10, 30); g.fillRect(cx + 30, 52, 10, 30);
    } else if (o.beard === 'goatee') {
      g.fillRect(cx - 12, 86, 24, 20);
      g.fillRect(cx - 16, 76, 32, 6);
    } else if (o.beard === 'mustache') {
      g.fillRect(cx - 16, 74, 32, 7);
    } else if (o.beard === 'stubble') {
      g.globalAlpha = 0.35;
      g.fillRect(cx - 34, 70, 68, 38);
      g.globalAlpha = 1;
    }
    // Mouth
    g.strokeStyle = o.beard === 'full' ? '#1a0f08' : '#3a1e14';
    g.lineWidth = 3;
    g.beginPath();
    if (team === 't' && r() < 0.6) { g.moveTo(cx - 9, 89); g.lineTo(cx + 9, 89); }       // stern
    else g.arc(cx, 82, 10, 0.25 * Math.PI, 0.75 * Math.PI);                                // slight smile
    g.stroke();
  }
  // Eyes + brows
  g.fillStyle = '#ffffff';
  g.fillRect(cx - 15, 38, 9, 8); g.fillRect(cx + 6, 38, 9, 8);
  g.fillStyle = '#1b1b1b';
  g.fillRect(cx - 12, 39, 5, 7); g.fillRect(cx + 8, 39, 5, 7);
  if (!masked) {
    g.fillStyle = hex(o.hair);
    const tilt = team === 't' ? 3 : 0;               // T: angrier brows
    g.beginPath(); g.moveTo(cx - 18, 31); g.lineTo(cx - 5, 31 + tilt); g.lineTo(cx - 5, 35 + tilt); g.lineTo(cx - 18, 35); g.fill();
    g.beginPath(); g.moveTo(cx + 18, 31); g.lineTo(cx + 5, 31 + tilt); g.lineTo(cx + 5, 35 + tilt); g.lineTo(cx + 18, 35); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

const std = (color: number, rough = 0.8, metal = 0.05) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

// ---------- Body ----------
function buildBlockyBody(
  team: 'ct' | 't',
  variant: number,
  root: THREE.Group,
  tagHit: (m: THREE.Mesh, z: HitZone) => THREE.Mesh,
): SoldierBody {
  const r = rng(variant * 977 + (team === 'ct' ? 13 : 71) + Math.floor(Math.random() * 1e6));
  const o = makeOutfit(team, r);
  const mShirt = std(o.shirt), mPants = std(o.pants, 0.86), mVest = std(o.vest, 0.66, 0.15);
  const mPouch = std(o.pouch, 0.78), mBoot = std(o.boots, 0.6, 0.15), mGlove = std(o.gloves, 0.7, 0.1);
  const mSkin = std(o.skin, 0.72), mHair = std(o.hair, 0.9), mGear = std(o.headgearColor, 0.7, 0.1);
  const mBand = new THREE.MeshStandardMaterial({ color: o.band, roughness: 0.5, emissive: o.band, emissiveIntensity: 0.35 });
  const mDark = std(0x111111, 0.35, 0.4);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, S(2), 0);
  root.add(pelvis);
  const torso = new THREE.Group();
  pelvis.add(torso);

  // Torso 2 x 2 x 1 studs + belt + vest
  torso.add(tagHit(box(S(2), S(2), S(1), mShirt, 0, S(1), 0), 'body'));
  torso.add(box(S(2.04), S(0.18), S(1.04), mBoot, 0, S(0.1), 0));
  const vestT = S(0.14);
  torso.add(tagHit(box(S(1.8), S(1.3), vestT, mVest, 0, S(1.15), S(0.5) + vestT / 2), 'body'));
  torso.add(tagHit(box(S(1.8), S(1.3), vestT, mVest, 0, S(1.15), -S(0.5) - vestT / 2), 'body'));
  for (const px of [-0.55, 0, 0.55]) torso.add(box(S(0.42), S(0.5), S(0.16), mPouch, S(px), S(0.85), S(0.5) + vestT + S(0.08)));
  if (team === 'ct') {
    // Blue chest patch so CT read at a glance from the front
    torso.add(box(S(0.9), S(0.22), S(0.02), mBand, 0, S(1.6), S(0.5) + vestT + S(0.01)));
  } else {
    // Bandolier strap
    const strap = box(S(0.22), S(2.4), S(0.06), std(0x3a2c1c, 0.8), 0, S(1.05), S(0.5) + vestT + S(0.03));
    strap.rotation.z = 0.75;
    torso.add(strap);
  }
  if (o.backpack) torso.add(box(S(1.3), S(1.4), S(0.6), mPouch, 0, S(1.05), -S(0.5) - vestT - S(0.3)));

  // Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, S(2), 0);
  torso.add(headPivot);
  const hg = getHeadGeometry();
  const headMat = new THREE.MeshStandardMaterial({ map: drawFace(o, team, r), roughness: 0.75 });
  const head = hg ? new THREE.Mesh(hg, headMat) : box(S(1.2), S(1), S(1.2), headMat, 0, S(0.5), 0);
  tagHit(head, 'head');
  headPivot.add(head);
  addHeadgear(headPivot, o, team, { mGear, mHair, mDark, mSkin, mBand });

  // Weapon held out front, Roblox-style straight arms
  const weaponRest: [number, number, number] = [-S(0.6), S(1.55), S(1.45)];
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(...weaponRest);
  const rifleObj = buildThirdPersonRifle(team);
  rifleObj.group.scale.setScalar(1.35);
  weaponPivot.add(rifleObj.group);
  torso.add(weaponPivot);

  const buildArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.rotation.order = 'YXZ';
    shoulder.position.set(side * S(1.5), S(1.5), 0);
    shoulder.add(tagHit(box(S(1), S(1.6), S(1), mShirt, 0, -S(0.3), 0), 'limb'));
    shoulder.add(box(S(1.06), S(0.25), S(1.06), mBand, 0, -S(0.15), 0));        // team armband
    shoulder.add(tagHit(box(S(1.02), S(0.42), S(1.02), mGlove, 0, -S(1.3), 0), 'limb'));
    const elbow = new THREE.Group();                                              // kept for the shared rig API
    elbow.position.set(0, -S(1), 0);
    shoulder.add(elbow);
    torso.add(shoulder);
    return { shoulder, elbow };
  };
  const right = buildArm(-1);
  const left = buildArm(1);

  const buildLeg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(side * S(0.5), 0, 0);
    hip.add(tagHit(box(S(1), S(1.6), S(1), mPants, 0, -S(0.8), 0), 'limb'));
    hip.add(tagHit(box(S(1.04), S(0.42), S(1.25), mBoot, 0, -S(1.79), S(0.12)), 'limb'));
    if (o.kneepads) hip.add(box(S(0.8), S(0.4), S(0.12), mDark, 0, -S(1.05), S(0.55)));
    if (team === 't' && side === -1) hip.add(box(S(0.4), S(0.55), S(0.3), mPouch, -S(0.55), -S(0.45), 0));
    const knee = new THREE.Group();
    knee.position.set(0, -S(1), 0);
    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };
  const rightLeg = buildLeg(-1);
  const leftLeg = buildLeg(1);

  const joints: SoldierJoints = {
    pelvis, torso, headPivot, weaponPivot,
    leftShoulder: left.shoulder, leftElbow: left.elbow,
    rightShoulder: right.shoulder, rightElbow: right.elbow,
    leftHip: leftLeg.hip, leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip, rightKnee: rightLeg.knee,
  };

  const applyWeaponStance = (recoil: number, breath: number) => {
    weaponPivot.position.set(weaponRest[0], weaponRest[1] + breath * 0.008, weaponRest[2] - recoil * 0.07);
    weaponPivot.rotation.set(-recoil * 0.15, 0, 0);
    right.shoulder.rotation.set(-1.42 - recoil * 0.12, 0.22, 0);
    left.shoulder.rotation.set(-1.38 - recoil * 0.1, -0.72, 0);
  };
  applyWeaponStance(0, 0);

  return { joints, leftLeg, rightLeg, rifleObj, pelvisY: S(2), weaponRest, applyWeaponStance };
}

function addHeadgear(
  hp: THREE.Group, o: Outfit, team: 'ct' | 't',
  m: { mGear: THREE.Material; mHair: THREE.Material; mDark: THREE.Material; mSkin: THREE.Material; mBand: THREE.Material },
) {
  const W = S(1.2), H = S(1.02);
  const front = W / 2;
  switch (o.headgear) {
    case 'helmet': {
      hp.add(box(W * 1.12, H * 0.42, W * 1.12, m.mGear, 0, H * 0.86, 0));
      hp.add(box(W * 1.16, H * 0.12, W * 1.16, m.mGear, 0, H * 0.66, 0));
      hp.add(box(W * 0.5, H * 0.08, W * 0.06, m.mBand, 0, H * 0.86, front * 1.13));
      if (o.goggles) {
        hp.add(box(W * 0.8, H * 0.18, W * 0.1, m.mDark, 0, H * 0.83, front * 1.1));
      }
      break;
    }
    case 'cap':
    case 'capBack': {
      const dir = o.headgear === 'cap' ? 1 : -1;
      hp.add(box(W * 1.06, H * 0.3, W * 1.06, m.mGear, 0, H * 0.9, 0));
      hp.add(box(W * 0.9, H * 0.06, W * 0.45, m.mGear, 0, H * 0.76, dir * (front + W * 0.2)));
      if (team === 'ct') hp.add(box(W * 0.4, H * 0.1, W * 0.02, m.mBand, 0, H * 0.92, dir * front * 1.07));
      break;
    }
    case 'beret': {
      const b = box(W * 1.1, H * 0.16, W * 1.05, m.mGear, -W * 0.06, H * 0.98, 0);
      b.rotation.z = 0.12;
      hp.add(b);
      break;
    }
    case 'beanie':
      hp.add(box(W * 1.06, H * 0.38, W * 1.06, m.mGear, 0, H * 0.86, 0));
      hp.add(box(W * 1.1, H * 0.1, W * 1.1, m.mGear, 0, H * 0.68, 0));
      break;
    case 'balaclava':
      hp.add(box(W * 1.04, H * 0.2, W * 1.04, m.mGear, 0, H * 0.94, 0));
      break;
    case 'shemagh': {
      hp.add(box(W * 1.1, H * 0.42, W * 1.1, m.mGear, 0, H * 0.84, 0));
      // Face wrap over nose and mouth
      hp.add(box(W * 1.08, H * 0.36, W * 1.08, m.mGear, 0, H * 0.2, 0));
      const tail = box(W * 0.3, H * 0.6, W * 0.12, m.mGear, W * 0.25, H * 0.3, -front * 1.05);
      tail.rotation.z = 0.2;
      hp.add(tail);
      break;
    }
    default:
      hp.add(box(W * 1.03, H * 0.14, W * 1.03, m.mHair, 0, H * 0.96, 0));
  }
  if (o.beard === 'full' && o.headgear !== 'balaclava' && o.headgear !== 'shemagh') {
    hp.add(box(W * 0.9, H * 0.26, W * 0.24, m.mHair, 0, H * 0.04, front * 0.9));
  }
  if (o.glasses && o.headgear !== 'balaclava') {
    hp.add(box(W * 0.78, H * 0.13, W * 0.06, m.mDark, 0, H * 0.6, front * 1.04));
  }
  if (o.headset) {
    hp.add(box(W * 0.12, H * 0.34, W * 0.34, m.mDark, W * 0.56, H * 0.5, 0));
    hp.add(box(W * 0.12, H * 0.34, W * 0.34, m.mDark, -W * 0.56, H * 0.5, 0));
  }
}

registerBlockyBuilder(buildBlockyBody);
