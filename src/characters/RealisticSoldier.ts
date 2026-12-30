import * as THREE from 'three';
import { AGENTS } from './BlockySoldier';
import {
  box, buildThirdPersonRifle, registerRealisticBuilder,
  type HitZone, type SoldierBody, type SoldierJoints,
} from './ProceduralSoldier';

/**
 * Realistic Human-Proportioned Tactical Soldiers (1.82 m)
 * - Replaces the blocky Roblox-style bodies while preserving the exact `TacticalSoldier`
 *   rig, hit zones (head / body / limb), walk/run/aim/recoil/death animations, and third-person rifle.
 * - Supports all 12 distinct agents (6 CT with blue accents, 6 T with sand/orange accents).
 * - External rigged GLBs (`public/models/soldier_ct.glb`, `soldier_t.glb`) automatically
 *   take precedence in `ProceduralSoldier.ts` whenever dropped into the project.
 */

interface RealisticOutfit {
  skin: number;
  hair: number;
  shirt: number;
  pants: number;
  vest: number;
  pouch: number;
  boots: number;
  gloves: number;
  accent: number;
  headgear: 'helmet' | 'cap' | 'capBack' | 'beanie' | 'balaclava' | 'shemagh' | 'boonie' | 'bandana' | 'mohawk' | 'headband';
  headgearColor: number;
  beard: 'none' | 'full' | 'goatee' | 'stubble';
  glasses?: boolean;
  headset?: boolean;
  backpack?: boolean;
  kneepads?: boolean;
  shoulderPads?: boolean;
  gasmask?: boolean;
  nvg?: boolean;
  ghillie?: boolean;
  medic?: boolean;
  faceShield?: boolean;
  bareArms?: boolean;
  heavy?: boolean;
}

const SKIN_TONES = [0xe8c49e, 0xd9ab80, 0xc89368, 0xa87148, 0x7d4f2c, 0xdcb48e];
const HAIR_TONES = [0x1c1712, 0x36281c, 0x4e3522, 0x262628, 0x6b5030];

function pickOutfit(team: 'ct' | 't', variant: number): RealisticOutfit {
  const idx = variant >= 1000 ? (variant - 1000) % AGENTS[team].length : Math.abs(variant) % AGENTS[team].length;
  const agentId = AGENTS[team][idx].id;
  const skin = SKIN_TONES[idx % SKIN_TONES.length];
  const hair = HAIR_TONES[idx % HAIR_TONES.length];

  if (team === 'ct') {
    const base: RealisticOutfit = {
      skin, hair,
      shirt: 0x243850,
      pants: 0x1d2838,
      vest: 0x16202e,
      pouch: 0x2c425c,
      boots: 0x14171c,
      gloves: 0x191d24,
      accent: 0x2f8cff, // CT blue accent
      headgear: 'helmet',
      headgearColor: 0x1b2838,
      beard: idx % 2 === 0 ? 'stubble' : 'none',
      headset: true,
      kneepads: true,
    };
    switch (agentId) {
      case 'swat': // IRON WALL
        return { ...base, shirt: 0x18212f, pants: 0x151b24, vest: 0x0f141c, headgearColor: 0x0f141c, faceShield: true, shoulderPads: true, heavy: true, beard: 'none' };
      case 'recon': // GHOST
        return { ...base, shirt: 0x3b4730, pants: 0x323b29, vest: 0x2b3324, pouch: 0x455238, headgear: 'boonie', headgearColor: 0x465438, ghillie: true };
      case 'medic': // LIFELINE
        return { ...base, shirt: 0x2b4a6e, headgear: 'cap', headgearColor: 0xe6edf5, medic: true, backpack: true, glasses: true };
      case 'urban': // GRAYSTONE
        return { ...base, shirt: 0x56606b, pants: 0x39404a, vest: 0x282d35, pouch: 0x454d58, headgearColor: 0x262b33, nvg: true, gasmask: true, beard: 'none' };
      case 'diver': // STORMTIDE
        return { ...base, shirt: 0x152230, pants: 0x101a26, vest: 0x0d141d, headgear: 'beanie', headgearColor: 0x121922, beard: 'stubble' };
      default: // TROOPER
        return base;
    }
  }

  // T side (sand / olive / orange tactical accents)
  const base: RealisticOutfit = {
    skin, hair,
    shirt: 0x9b8259,
    pants: 0x544836,
    vest: 0x3f3628,
    pouch: 0x69563e,
    boots: 0x241d16,
    gloves: 0x29221b,
    accent: 0xf58220, // T sand/orange accent
    headgear: 'balaclava',
    headgearColor: 0x252220,
    beard: 'none',
    kneepads: true,
  };
  switch (agentId) {
    case 'nomad': // SANDSTORM
      return { ...base, headgear: 'shemagh', headgearColor: 0xd4c7ad, shirt: 0xa48a5f, pants: 0x736146, vest: 0x524432, glasses: true };
    case 'biker': // RAZOR
      return { ...base, headgear: 'mohawk', hair: 0xd1362a, shirt: 0x2b2624, pants: 0x22252b, vest: 0x1a1816, glasses: true, beard: 'goatee', kneepads: false };
    case 'guerrilla': // VIPER
      return { ...base, headgear: 'bandana', headgearColor: 0xc2352b, shirt: 0x4b5c34, pants: 0x3a4529, vest: 0x333c24, pouch: 0x54623a, beard: 'full', bareArms: true };
    case 'juggernaut': // BULLDOZER
      return { ...base, headgear: 'headband', headgearColor: 0x1c1a18, gasmask: true, shoulderPads: true, heavy: true, vest: 0x2c2720, shirt: 0x3f3528 };
    case 'merc': // JACKAL
      return { ...base, headgear: 'capBack', headgearColor: 0x282726, shirt: 0x2f2a24, pants: 0x524638, beard: 'full', glasses: true, headset: true, backpack: true };
    default: // RAIDER
      return base;
  }
}

function makeFabricMat(color: number, roughness = 0.9, metalness = 0.03) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.48 });
}

function limbCyl(rt: number, rb: number, h: number, mat: THREE.Material, seg = 10) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
}

function buildRealisticBody(
  team: 'ct' | 't',
  variant: number,
  root: THREE.Group,
  tagHit: (m: THREE.Mesh, z: HitZone) => THREE.Mesh,
): SoldierBody {
  const o = pickOutfit(team, variant);
  const bulk = o.heavy ? 1.12 : 1.0;

  const matShirt = makeFabricMat(o.shirt, 0.89);
  const matPants = makeFabricMat(o.pants, 0.91);
  const matVest = makeFabricMat(o.vest, 0.78, 0.08);
  const matPouch = makeFabricMat(o.pouch, 0.84, 0.06);
  const matBoot = new THREE.MeshStandardMaterial({ color: o.boots, roughness: 0.54, metalness: 0.12 });
  const matGlove = new THREE.MeshStandardMaterial({ color: o.gloves, roughness: 0.62, metalness: 0.1 });
  const matSkin = new THREE.MeshStandardMaterial({ color: o.skin, roughness: 0.68, metalness: 0.02 });
  const matHair = makeFabricMat(o.hair, 0.92, 0.02);
  const matAccent = new THREE.MeshStandardMaterial({ color: o.accent, roughness: 0.58, metalness: 0.12 });
  const matHelmet = new THREE.MeshStandardMaterial({ color: o.headgearColor, roughness: 0.42, metalness: 0.16, envMapIntensity: 0.85 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.3, metalness: 0.86, envMapIntensity: 1.35 });
  const matLens = new THREE.MeshStandardMaterial({ color: 0x182838, roughness: 0.08, metalness: 0.92, envMapIntensity: 2.0 });
  const matArm = o.bareArms ? matSkin : matShirt;

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.90;
  root.add(pelvis);

  // Pelvis & tactical duty belt
  const hipMesh = tagHit(new THREE.Mesh(new THREE.CylinderGeometry(0.145 * bulk, 0.135 * bulk, 0.18, 12), matPants), 'body');
  hipMesh.scale.set(1.12, 1, 0.78);
  hipMesh.position.y = 0.02;
  pelvis.add(hipMesh);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.32 * bulk, 0.055, 0.22 * bulk), matVest);
  belt.position.y = 0.09;
  pelvis.add(belt);
  const buckle = box(0.06, 0.045, 0.02, matMetal, 0, 0.09, 0.115 * bulk);
  pelvis.add(buckle);

  // Torso & contoured plate carrier
  const torso = new THREE.Group();
  torso.position.y = 0.11;
  pelvis.add(torso);

  const chest = tagHit(new THREE.Mesh(new THREE.CylinderGeometry(0.18 * bulk, 0.142 * bulk, 0.48, 12), matShirt), 'body');
  chest.scale.set(1.08, 1, 0.72);
  chest.position.y = 0.24;
  torso.add(chest);

  const vestFront = tagHit(box(0.31 * bulk, 0.38, 0.23 * bulk, matVest, 0, 0.26, 0.01), 'body');
  torso.add(vestFront);

  // Shoulder straps & MOLLE mag pouches
  torso.add(box(0.06, 0.10, 0.24 * bulk, matVest, -0.10 * bulk, 0.45, 0));
  torso.add(box(0.06, 0.10, 0.24 * bulk, matVest, 0.10 * bulk, 0.45, 0));
  for (let i = -1; i <= 1; i++) {
    torso.add(box(0.072, 0.13, 0.045, matPouch, i * 0.088, 0.18, 0.13 * bulk));
  }

  // Team patch on chest + optional medic cross
  torso.add(box(0.07, 0.045, 0.015, matAccent, 0.07 * bulk, 0.36, 0.125 * bulk));
  if (o.medic) {
    const whiteMat = makeFabricMat(0xf0f4f8, 0.75);
    const redMat = makeFabricMat(0xd63636, 0.7);
    torso.add(box(0.09, 0.09, 0.018, whiteMat, -0.075, 0.34, 0.125 * bulk));
    torso.add(box(0.055, 0.018, 0.022, redMat, -0.075, 0.34, 0.13 * bulk));
    torso.add(box(0.018, 0.055, 0.022, redMat, -0.075, 0.34, 0.13 * bulk));
  }

  if (o.backpack) {
    const pack = box(0.26, 0.36, 0.14, matPouch, 0, 0.27, -0.16 * bulk);
    torso.add(pack);
    torso.add(box(0.20, 0.14, 0.06, matVest, 0, 0.20, -0.24 * bulk));
  }

  // Optional ghillie shoulder mantle (Ghost)
  if (o.ghillie) {
    const gMat = makeFabricMat(0x4c5838, 0.96);
    const cape = box(0.46, 0.14, 0.28, gMat, 0, 0.44, -0.03);
    torso.add(cape);
  }

  // Neck & Head
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.50;
  torso.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.066, 0.10, 10), matSkin);
  neck.position.y = 0.04;
  headPivot.add(neck);

  // Sculpted human head (slightly elongated sphere + jaw taper)
  const headMat = o.headgear === 'balaclava' ? matHelmet : matSkin;
  const skull = tagHit(new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14), headMat), 'head');
  skull.scale.set(0.92, 1.08, 1.02);
  skull.position.set(0, 0.165, 0);
  headPivot.add(skull);

  // Skin strip / eye cutout when wearing balaclava
  if (o.headgear === 'balaclava') {
    const eyeSlit = box(0.125, 0.036, 0.04, matSkin, 0, 0.172, 0.095);
    headPivot.add(eyeSlit);
  } else {
    // Nose bridge + subtle brows
    const nose = box(0.022, 0.036, 0.026, matSkin, 0, 0.158, 0.11);
    headPivot.add(nose);
  }

  // Eyes (dark realistic sclera/iris silhouette)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 0.25 });
  headPivot.add(box(0.022, 0.012, 0.012, eyeMat, -0.034, 0.174, 0.106));
  headPivot.add(box(0.022, 0.012, 0.012, eyeMat, 0.034, 0.174, 0.106));

  // Beards / stubble
  if (o.beard === 'full') {
    const beard = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.072, 0.095, 10), matHair);
    beard.scale.set(0.95, 1, 0.92);
    beard.position.set(0, 0.105, 0.028);
    headPivot.add(beard);
  } else if (o.beard === 'goatee') {
    headPivot.add(box(0.055, 0.055, 0.04, matHair, 0, 0.105, 0.095));
  } else if (o.beard === 'stubble') {
    const stubbleMat = makeFabricMat(o.hair, 0.96);
    stubbleMat.transparent = true;
    stubbleMat.opacity = 0.45;
    headPivot.add(box(0.11, 0.055, 0.05, stubbleMat, 0, 0.112, 0.072));
  }

  // Tactical Headgear
  if (o.headgear === 'helmet') {
    const dome = tagHit(new THREE.Mesh(
      new THREE.SphereGeometry(0.128, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      matHelmet,
    ), 'head');
    dome.scale.set(0.98, 1.04, 1.08);
    dome.position.set(0, 0.175, -0.005);
    headPivot.add(dome);
    // Side accessory rails
    headPivot.add(box(0.018, 0.032, 0.11, matMetal, -0.122, 0.185, 0.0));
    headPivot.add(box(0.018, 0.032, 0.11, matMetal, 0.122, 0.185, 0.0));
    // Front NVG mount bracket
    headPivot.add(box(0.046, 0.046, 0.024, matMetal, 0, 0.22, 0.125));
    // Team stripe on helmet back
    headPivot.add(box(0.08, 0.025, 0.016, matAccent, 0, 0.195, -0.132));
  } else if (o.headgear === 'cap' || o.headgear === 'capBack') {
    const cap = tagHit(new THREE.Mesh(
      new THREE.SphereGeometry(0.119, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      matHelmet,
    ), 'head');
    cap.position.set(0, 0.182, 0);
    headPivot.add(cap);
    const brimZ = o.headgear === 'cap' ? 0.135 : -0.135;
    headPivot.add(box(0.17, 0.016, 0.11, matHelmet, 0, 0.20, brimZ));
  } else if (o.headgear === 'beanie') {
    const beanie = tagHit(new THREE.Mesh(
      new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      matHelmet,
    ), 'head');
    beanie.scale.set(0.96, 1.08, 1.04);
    beanie.position.set(0, 0.18, -0.005);
    headPivot.add(beanie);
  } else if (o.headgear === 'boonie') {
    const crown = tagHit(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.09, 12), matHelmet), 'head');
    crown.position.y = 0.24;
    headPivot.add(crown);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.205, 0.018, 16), matHelmet);
    brim.position.y = 0.205;
    headPivot.add(brim);
  } else if (o.headgear === 'shemagh') {
    const wrap = tagHit(new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 8, 16), matHelmet), 'head');
    wrap.rotation.x = Math.PI / 2 + 0.12;
    wrap.position.set(0, 0.23, 0);
    headPivot.add(wrap);
    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.125, 0.09, 12), matHelmet);
    scarf.position.set(0, 0.09, 0.005);
    headPivot.add(scarf);
  } else if (o.headgear === 'bandana') {
    headPivot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.116, 0.048, 14), matHelmet)).position.set(0, 0.22, 0);
  } else if (o.headgear === 'mohawk') {
    headPivot.add(box(0.036, 0.085, 0.20, matHair, 0, 0.285, -0.01));
  } else if (o.headgear === 'headband') {
    const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.114, 0.035, 14), matHelmet);
    hb.position.set(0, 0.22, 0);
    headPivot.add(hb);
  }

  // Optional eyewear, face shield, NVGs, gasmask, headset
  if (o.glasses) {
    headPivot.add(box(0.145, 0.038, 0.022, matLens, 0, 0.174, 0.108));
  }
  if (o.faceShield) {
    const shieldMat = new THREE.MeshStandardMaterial({ color: 0x203548, transparent: true, opacity: 0.65, roughness: 0.08, metalness: 0.85 });
    headPivot.add(box(0.20, 0.11, 0.024, shieldMat, 0, 0.165, 0.132));
  }
  if (o.nvg) {
    headPivot.add(box(0.08, 0.036, 0.07, matMetal, 0, 0.22, 0.165));
    const nvgGlow = new THREE.MeshStandardMaterial({ color: 0x22ff88, emissive: 0x16cc66, emissiveIntensity: 1.4, roughness: 0.15 });
    const lTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.055, 8), nvgGlow);
    lTube.rotation.x = Math.PI / 2;
    lTube.position.set(-0.024, 0.22, 0.195);
    const rTube = lTube.clone();
    rTube.position.x = 0.024;
    headPivot.add(lTube, rTube);
  }
  if (o.gasmask) {
    headPivot.add(box(0.11, 0.078, 0.068, matMetal, 0, 0.118, 0.102));
    const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.048, 10), matMetal);
    filter.rotation.x = Math.PI / 2;
    filter.position.set(0.035, 0.108, 0.138);
    headPivot.add(filter);
  }
  if (o.headset) {
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.028, 10), matMetal);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(0.114, 0.172, 0.0);
    const cupR = cupL.clone();
    cupR.position.x = -0.114;
    headPivot.add(cupL, cupR);
  }

  // Arms (articulated shoulder -> upper arm -> elbow -> forearm -> gloved hand)
  const buildArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.225 * bulk, 0.42, 0);
    torso.add(shoulder);

    // Distinct team armband on upper arm for instant friend/foe readability
    const upper = tagHit(limbCyl(0.058 * bulk, 0.050 * bulk, 0.27, matArm, 10), 'limb');
    upper.position.y = -0.135;
    shoulder.add(upper);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.061 * bulk, 0.059 * bulk, 0.055, 10), matAccent);
    band.position.y = -0.11;
    shoulder.add(band);

    if (o.shoulderPads) {
      shoulder.add(box(0.095, 0.12, 0.135, matVest, side * 0.025, -0.02, 0));
    }

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const forearm = tagHit(limbCyl(0.048, 0.040, 0.24, matArm, 10), 'limb');
    forearm.position.y = -0.12;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.078, 0.068), matGlove);
    hand.position.y = -0.255;
    elbow.add(hand);

    return { shoulder, elbow };
  };
  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // Legs (articulated hip -> thigh -> knee/pad -> shin -> combat boot)
  const buildLeg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105 * bulk, -0.04, 0);
    pelvis.add(hip);

    const thigh = tagHit(limbCyl(0.082 * bulk, 0.066 * bulk, 0.42, matPants, 10), 'limb');
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    if (o.kneepads) {
      knee.add(box(0.09, 0.10, 0.045, matVest, 0, -0.02, 0.062));
    }

    const shin = tagHit(limbCyl(0.064, 0.050, 0.36, matPants, 10), 'limb');
    shin.position.y = -0.18;
    knee.add(shin);

    const boot = tagHit(box(0.098, 0.105, 0.21, matBoot, 0, -0.39, 0.042), 'limb');
    knee.add(boot);

    return { hip, knee };
  };
  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // Third-person weapon
  const weaponPivot = new THREE.Group();
  torso.add(weaponPivot);
  const rifleObj = buildThirdPersonRifle(team);
  weaponPivot.add(rifleObj.group);

  const weaponRest: [number, number, number] = [-0.075, 0.27, 0.26];
  const applyWeaponStance = (recoil: number, sway: number) => {
    weaponPivot.position.set(
      weaponRest[0],
      weaponRest[1] + sway * 0.008 + recoil * 0.012,
      weaponRest[2] - recoil * 0.065,
    );
    weaponPivot.rotation.set(-recoil * 0.095, 0, 0);

    rightArm.shoulder.rotation.set(-0.98 - recoil * 0.10, 0.16, -0.08);
    rightArm.elbow.rotation.set(-0.88 + recoil * 0.12, 0, 0);

    leftArm.shoulder.rotation.set(-1.12 - recoil * 0.06, -0.46, 0.14);
    leftArm.elbow.rotation.set(-0.62 + recoil * 0.08, 0, 0);
  };
  applyWeaponStance(0, 0);

  const joints: SoldierJoints = {
    pelvis,
    torso,
    headPivot,
    weaponPivot,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
  };

  return {
    joints,
    leftLeg,
    rightLeg,
    rifleObj,
    pelvisY: 0.90,
    weaponRest,
    applyWeaponStance,
  };
}

registerRealisticBuilder(buildRealisticBody);
