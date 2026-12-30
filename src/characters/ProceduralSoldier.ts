import * as THREE from 'three';
import { AssetLoader, type AnimatedInstance, type CharacterClipName } from '../engine/AssetLoader';

export type HitZone = 'head' | 'body' | 'limb';

export interface SoldierJoints {
  pelvis: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  weaponPivot: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
}

export interface TacticalSoldier {
  root: THREE.Group;
  anim: AnimatedInstance<CharacterClipName>;
  hitMeshes: THREE.Mesh[];
  team: 'ct' | 't';
  joints: SoldierJoints;
  muzzle: THREE.Object3D;
  velocity: THREE.Vector3;
  aimYawOffset: number;
  aimPitch: number;
  alive: boolean;
  triggerShoot: () => void;
  triggerDeath: (hitDir?: THREE.Vector3, headshot?: boolean) => void;
  respawn: () => void;
  update: (dt: number, time?: number) => void;
}

export function makeMuzzleFlashGroup(): THREE.Group {
  const grp = new THREE.Group();
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff9426,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff6c8,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.068), outerMat);
    fin.rotation.z = (i * Math.PI) / 3;
    grp.add(fin);
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 7), coreMat);
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 0.11;
  grp.add(cone);
  grp.visible = false;
  return grp;
}

export function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export function cyl(rt: number, rb: number, h: number, mat: THREE.Material, seg = 10) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
}

/**
 * Builds a detailed Terrorist head facing +Z:
 * knit balaclava / ski-mask with recessed eye cutout revealing warm skin tone,
 * 3D nose bridge, detailed sclera/iris/pupil/catchlight eyes, angled dark eyebrows,
 * and optional desert shemagh headwrap.
 */
function buildTerroristHead(
  tagHit: (m: THREE.Mesh, z: HitZone) => THREE.Mesh,
  variant: number,
  matBalaclava: THREE.Material,
  matSkin: THREE.Material,
  matWrap: THREE.Material,
): THREE.Group {
  const head = new THREE.Group();

  // Inner warm-skin skull visible through the balaclava eye slit
  const innerFace = tagHit(new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14), matSkin), 'head');
  innerFace.scale.set(0.94, 1.08, 1.02);
  innerFace.position.set(0, 0.088, 0.004);
  head.add(innerFace);

  // Subtle darker brow shadow recess inside eye opening
  const matSkinShade = new THREE.MeshStandardMaterial({ color: 0xc28960, roughness: 0.78 });
  const matSclera = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.25 });
  const matIris = new THREE.MeshStandardMaterial({ color: 0x422918, roughness: 0.2 });
  const matPupil = new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.1 });
  const matHighlight = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const matBrow = new THREE.MeshStandardMaterial({ color: 0x211711, roughness: 0.9 });
  const matLash = new THREE.MeshStandardMaterial({ color: 0x1a120d, roughness: 0.85 });

  // Balaclava / ski-mask crown dome (top above eye slit)
  const maskTop = tagHit(new THREE.Mesh(
    new THREE.SphereGeometry(0.121, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    matBalaclava,
  ), 'head');
  maskTop.scale.set(0.96, 1.06, 1.04);
  maskTop.position.set(0, 0.092, 0.0);
  head.add(maskTop);

  // Back & side balaclava hood panels wrapping behind cheeks
  const maskBack = tagHit(new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.104, 0.19, 14, 1, false, Math.PI * 0.34, Math.PI * 1.32), matBalaclava), 'head');
  maskBack.rotation.y = Math.PI;
  maskBack.position.set(0, 0.058, -0.006);
  head.add(maskBack);

  // Lower face ski-mask covering nose tip, mouth & chin (starts below eye slit y ~ 0.056)
  const maskLower = tagHit(new THREE.Mesh(new THREE.CylinderGeometry(0.109, 0.096, 0.118, 14), matBalaclava), 'head');
  maskLower.scale.set(0.97, 1.0, 1.05);
  maskLower.position.set(0, 0.014, 0.008);
  head.add(maskLower);

  // Contoured mask ridge over nose & mouth fabric seam
  const maskNose = box(0.030, 0.044, 0.032, matBalaclava, 0, 0.050, 0.114);
  maskNose.rotation.x = 0.25;
  head.add(maskNose);

  // Balaclava forehead brow band right above eye opening
  const browRim = box(0.156, 0.022, 0.034, matBalaclava, 0, 0.122, 0.096);
  browRim.rotation.x = -0.14;
  head.add(browRim);

  // Side cheek trim framing the wide eye opening
  const cheekL = box(0.042, 0.068, 0.052, matBalaclava, 0.088, 0.086, 0.072);
  const cheekR = box(0.042, 0.068, 0.052, matBalaclava, -0.088, 0.086, 0.072);
  cheekL.rotation.y = -0.35;
  cheekR.rotation.y = 0.35;
  head.add(cheekL, cheekR);

  // 3D protruding skin nose bridge inside the eye slit
  const noseBridge = box(0.022, 0.038, 0.026, matSkinShade, 0, 0.082, 0.108);
  noseBridge.rotation.x = -0.18;
  head.add(noseBridge);

  // Left & Right visible eyes (sclera + iris + pupil + specular catchlight + upper eyelid)
  const buildEye = (xSign: 1 | -1) => {
    const ex = xSign * 0.038;
    const ey = 0.088;
    const ez = 0.104;
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), matSclera);
    sclera.scale.set(1.12, 0.78, 0.55);
    sclera.position.set(ex, ey, ez);

    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0082, 10), matIris);
    iris.position.set(ex, ey, ez + 0.0098);

    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.0044, 8), matPupil);
    pupil.position.set(ex, ey, ez + 0.0103);

    const catchlight = new THREE.Mesh(new THREE.CircleGeometry(0.0020, 6), matHighlight);
    catchlight.position.set(ex - 0.0028, ey + 0.0026, ez + 0.0108);

    const eyelid = box(0.036, 0.0055, 0.014, matLash, ex, ey + 0.0095, ez + 0.005);
    eyelid.rotation.z = xSign * 0.08;

    // Intense angled eyebrow
    const brow = box(0.044, 0.0085, 0.014, matBrow, ex, ey + 0.022, ez + 0.006);
    brow.rotation.z = xSign * 0.18;

    head.add(sclera, iris, pupil, catchlight, eyelid, brow);
  };
  buildEye(-1);
  buildEye(1);

  // Variant 0: Desert shemagh / headscarf wrap around the crown & trailing side knot
  if (variant % 2 === 0) {
    const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.028, 8, 18), matWrap);
    crownBand.rotation.x = Math.PI / 2 + 0.16;
    crownBand.position.set(0, 0.145, -0.006);
    head.add(crownBand);

    const headCloth = new THREE.Mesh(
      new THREE.SphereGeometry(0.126, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
      matWrap,
    );
    headCloth.scale.set(1.0, 0.92, 1.06);
    headCloth.position.set(0, 0.118, -0.012);
    head.add(headCloth);

    const knot = box(0.056, 0.085, 0.042, matWrap, 0.105, 0.09, -0.068);
    knot.rotation.set(0.25, -0.4, -0.3);
    head.add(knot);
  }

  return head;
}

/**
 * Builds a detailed Counter-Terrorist head facing +Z:
 * FAST ballistic helmet with NVG mount & rails, chin strap, visible skin strip + nose bridge,
 * dark tinted reflective ballistic goggles, vented respirator lower mask, and ear comms boom mic.
 */
function buildCTHead(
  tagHit: (m: THREE.Mesh, z: HitZone) => THREE.Mesh,
  matSkin: THREE.Material,
): THREE.Group {
  const head = new THREE.Group();

  const matHelmet = new THREE.MeshStandardMaterial({ color: 0x1e2d3e, roughness: 0.46, metalness: 0.30 });
  const matGearDark = new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.60, metalness: 0.25 });
  const matMask = new THREE.MeshStandardMaterial({ color: 0x1a232e, roughness: 0.62, metalness: 0.22 });
  const matGoggleFrame = new THREE.MeshStandardMaterial({ color: 0x12161c, roughness: 0.48, metalness: 0.35 });
  const matGoggleLens = new THREE.MeshStandardMaterial({
    color: 0x1c5482,
    emissive: 0x071b2e,
    roughness: 0.07,
    metalness: 0.94,
    envMapIntensity: 1.15,
  });
  const matComms = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.55, metalness: 0.42 });
  const matMicFoam = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.95 });

  // Visible warm-skin head base (showing temples, ears & bridge strip around mask/goggles)
  const skull = tagHit(new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 14), matSkin), 'head');
  skull.scale.set(0.95, 1.07, 1.03);
  skull.position.set(0, 0.088, 0.004);
  head.add(skull);

  // Subtle nose bridge peeking between goggles and lower mask
  const nose = box(0.024, 0.032, 0.024, matSkin, 0, 0.068, 0.110);
  nose.rotation.x = -0.18;
  head.add(nose);

  // Lower ballistic half-mask / respirator with sculpted front contour & vents
  const maskMain = tagHit(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.092, 0.095, 12), matMask), 'head');
  maskMain.scale.set(0.98, 1.0, 1.08);
  maskMain.position.set(0, 0.018, 0.018);
  head.add(maskMain);
  const maskNoseCap = box(0.062, 0.048, 0.042, matMask, 0, 0.036, 0.110);
  maskNoseCap.rotation.x = 0.22;
  head.add(maskNoseCap);
  for (const vy of [0.020, 0.034]) {
    head.add(box(0.046, 0.006, 0.010, matGearDark, 0, vy, 0.130));
  }

  // Dark tinted reflective tactical goggles / visor (angled dual lenses)
  const frame = box(0.192, 0.058, 0.046, matGoggleFrame, 0, 0.098, 0.094);
  head.add(frame);
  for (const xSign of [-1, 1] as const) {
    const lens = box(0.074, 0.042, 0.014, matGoggleLens, xSign * 0.044, 0.098, 0.116);
    lens.rotation.y = xSign * -0.14;
    head.add(lens);
  }
  const bridge = box(0.020, 0.018, 0.020, matGoggleFrame, 0, 0.094, 0.118);
  head.add(bridge);

  // Goggle elastic strap around sides of helmet
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.012, 6, 18), matGearDark);
  strap.rotation.x = Math.PI / 2;
  strap.position.set(0, 0.104, -0.002);
  head.add(strap);

  // Sculpted FAST Ballistic Helmet dome + brim + rear nape guard
  const helmetDome = tagHit(new THREE.Mesh(
    new THREE.SphereGeometry(0.134, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    matHelmet,
  ), 'head');
  helmetDome.scale.set(0.98, 0.96, 1.08);
  helmetDome.position.set(0, 0.116, -0.004);
  head.add(helmetDome);

  const brim = box(0.175, 0.018, 0.058, matHelmet, 0, 0.128, 0.102);
  brim.rotation.x = 0.08;
  head.add(brim);

  // NVG Mount Shroud on helmet forehead
  head.add(box(0.056, 0.048, 0.022, matGearDark, 0, 0.156, 0.128));
  head.add(box(0.032, 0.028, 0.014, matComms, 0, 0.156, 0.138));

  // Side accessory rails
  for (const xSign of [-1, 1] as const) {
    const rail = box(0.016, 0.022, 0.10, matGearDark, xSign * 0.128, 0.132, 0.006);
    rail.rotation.x = 0.08;
    head.add(rail);
  }

  // Helmet chin straps running along cheeks under jaw
  for (const xSign of [-1, 1] as const) {
    const chinStrap = box(0.010, 0.132, 0.016, matGearDark, xSign * 0.098, 0.052, 0.022);
    chinStrap.rotation.z = xSign * -0.22;
    chinStrap.rotation.x = 0.24;
    head.add(chinStrap);
  }

  // Over-ear comms headset cups + left-ear curved boom microphone (+X side)
  for (const xSign of [-1, 1] as const) {
    const cup = cyl(0.036, 0.034, 0.034, matComms, 10);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(xSign * 0.118, 0.072, -0.004);
    head.add(cup);
    const pad = cyl(0.032, 0.032, 0.014, matGearDark, 10);
    pad.rotation.z = Math.PI / 2;
    pad.position.set(xSign * 0.104, 0.072, -0.004);
    head.add(pad);
  }
  // Comms boom arm from left earcup (+X) forward toward mouth mask
  const boom1 = box(0.010, 0.010, 0.12, matGearDark, 0.110, 0.044, 0.068);
  boom1.rotation.y = -0.32;
  boom1.rotation.x = 0.16;
  const boom2 = box(0.082, 0.009, 0.009, matGearDark, 0.068, 0.030, 0.128);
  boom2.rotation.y = 0.18;
  const micCapsule = cyl(0.010, 0.010, 0.026, matMicFoam, 8);
  micCapsule.rotation.z = Math.PI / 2;
  micCapsule.position.set(0.026, 0.029, 0.136);
  head.add(boom1, boom2, micCapsule);

  return head;
}

/** Multi-part 3rd-person rifle facing +Z (T = AK-47, CT = suppressed M4A1-S). */
export function buildThirdPersonRifle(team: 'ct' | 't'): { group: THREE.Group; muzzle: THREE.Object3D; flash: THREE.Group } {
  const g = new THREE.Group();
  const isCT = team === 'ct';

  const matSteel = new THREE.MeshStandardMaterial({ color: 0x20252d, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.5 });
  const matTrim = new THREE.MeshStandardMaterial({ color: 0x3f4954, metalness: 0.8, roughness: 0.34, envMapIntensity: 1.4 });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x824a23, roughness: 0.58, metalness: 0.06 });
  const matPoly = new THREE.MeshStandardMaterial({ color: 0x171b21, roughness: 0.62, metalness: 0.18 });
  const matOptic = new THREE.MeshStandardMaterial({ color: 0x1d66aa, emissive: 0x051a2e, metalness: 0.9, roughness: 0.08 });

  if (isCT) {
    // M4A1-S carbine with SOPMOD stock, optic & suppressor
    g.add(
      box(0.044, 0.064, 0.25, matSteel, 0, 0.02, 0.0),         // receiver
      box(0.036, 0.068, 0.16, matPoly, 0, 0.012, -0.20),       // crane stock
      box(0.044, 0.048, 0.18, matPoly, 0, 0.022, 0.20),        // rail handguard
      box(0.034, 0.030, 0.068, matPoly, 0, 0.066, -0.01),      // holo sight
      box(0.024, 0.018, 0.008, matOptic, 0, 0.066, 0.026),
      box(0.026, 0.084, 0.036, matPoly, 0, -0.044, -0.075),    // pistol grip
    );
    const mag = box(0.028, 0.125, 0.046, matTrim, 0, -0.062, 0.055);
    mag.rotation.x = -0.10;
    const barrel = cyl(0.016, 0.016, 0.24, matSteel, 10);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.024, 0.39); // suppressor
    g.add(mag, barrel);
  } else {
    // AK-47 with walnut stock, handguard & curved banana mag
    g.add(
      box(0.046, 0.064, 0.26, matSteel, 0, 0.02, 0.0),
      box(0.040, 0.056, 0.18, matWood, 0, 0.008, -0.20),       // walnut stock
      box(0.046, 0.044, 0.18, matWood, 0, 0.018, 0.20),        // walnut handguard
      box(0.026, 0.084, 0.038, matWood, 0, -0.046, -0.078),    // grip
      box(0.012, 0.032, 0.016, matSteel, 0, 0.048, 0.43),      // front sight
    );
    const barrel = cyl(0.010, 0.011, 0.26, matSteel, 10);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.024, 0.39);
    const gas = cyl(0.008, 0.008, 0.19, matTrim, 8);
    gas.rotation.x = Math.PI / 2;
    gas.position.set(0, 0.045, 0.24);
    const mag1 = box(0.028, 0.09, 0.048, matWood, 0, -0.050, 0.055);
    mag1.rotation.x = -0.18;
    const mag2 = box(0.026, 0.08, 0.044, matWood, 0, -0.115, 0.082);
    mag2.rotation.x = -0.44;
    g.add(barrel, gas, mag1, mag2);
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.024, 0.54);
  const flash = makeMuzzleFlashGroup();
  muzzle.add(flash);
  g.add(muzzle);

  return { group: g, muzzle, flash };
}

/**
 * Builds an articulated, hierarchical-joint tactical soldier (CT Navy Kevlar or T Desert Merc)
 * facing +Z with detailed face/headgear, two-handed 3D rifle, separate Head (4x), Body (1x),
 * and Limb (0.75x) hitboxes, and live velocity-driven procedural animations.
 */
/** What a soldier body provides to the shared animation code. */
export interface SoldierBody {
  joints: SoldierJoints;
  leftLeg: { hip: THREE.Group; knee: THREE.Group };
  rightLeg: { hip: THREE.Group; knee: THREE.Group };
  rifleObj: { group: THREE.Group; muzzle: THREE.Object3D; flash: THREE.Group };
  /** Standing pelvis height (m). */
  pelvisY: number;
  /** Rest position of the weapon pivot in torso space. */
  weaponRest: [number, number, number];
  applyWeaponStance: (recoil: number, breath: number) => void;
}

/** Classic articulated tactical soldier (boxes with elbows and knees). */
function buildClassicBody(
  team: 'ct' | 't',
  variant: number,
  root: THREE.Group,
  tagHit: (m: THREE.Mesh, z: HitZone) => THREE.Mesh,
): SoldierBody {
  const isCT = team === 'ct';
  const matUniform = new THREE.MeshStandardMaterial({
    color: isCT ? 0x263f5b : (variant % 2 === 0 ? 0x9b825b : 0x6f6853),
    roughness: 0.82,
    metalness: 0.04,
  });
  const matPants = new THREE.MeshStandardMaterial({
    color: isCT ? 0x1e2e42 : 0x4b4234,
    roughness: 0.86,
    metalness: 0.03,
  });
  const matVest = new THREE.MeshStandardMaterial({
    color: isCT ? 0x172230 : 0x363028,
    roughness: 0.66,
    metalness: 0.18,
  });
  const matPouch = new THREE.MeshStandardMaterial({
    color: isCT ? 0x2d445f : 0x5d4f3c,
    roughness: 0.78,
  });
  const matBoot = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.58, metalness: 0.16 });
  const matGlove = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.70, metalness: 0.12 });
  const matSkin = new THREE.MeshStandardMaterial({ color: isCT ? 0xd9a67e : 0xd49e74, roughness: 0.72 });
  const matBalaclava = new THREE.MeshStandardMaterial({ color: variant % 2 === 0 ? 0x2a2725 : 0x473d32, roughness: 0.90 });
  const matWrap = new THREE.MeshStandardMaterial({ color: 0xb9522e, roughness: 0.88 });

  // 1. pelvis (root -> pelvis)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.88, 0);
  root.add(pelvis);

  const hipBlock = tagHit(box(0.35, 0.16, 0.21, matPants, 0, 0, 0), 'body');
  const belt = box(0.37, 0.055, 0.23, matBoot, 0, 0.04, 0);
  const holster = box(0.06, 0.14, 0.09, matVest, -0.19, -0.05, 0.0);
  pelvis.add(hipBlock, belt, holster);

  // 2. torso (pelvis -> torso)
  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  const torsoCore = tagHit(box(0.38, 0.45, 0.22, matUniform, 0, 0.24, 0), 'body');
  const vestFront = tagHit(box(0.36, 0.36, 0.08, matVest, 0, 0.24, 0.115), 'body');
  const vestBack = tagHit(box(0.36, 0.36, 0.07, matVest, 0, 0.24, -0.11), 'body');
  const strapL = box(0.07, 0.04, 0.26, matVest, 0.12, 0.45, 0);
  const strapR = box(0.07, 0.04, 0.26, matVest, -0.12, 0.45, 0);
  const neck = tagHit(cyl(0.058, 0.064, 0.11, matSkin, 10), 'body');
  neck.position.set(0, 0.47, 0.01);
  torso.add(torsoCore, vestFront, vestBack, strapL, strapR, neck);

  // Front magazine pouches + chest radio pouch
  for (const px of [-0.105, 0, 0.105]) {
    const pouch = box(0.082, 0.12, 0.052, matPouch, px, 0.16, 0.158);
    pouch.castShadow = true;
    torso.add(pouch);
  }
  torso.add(box(0.062, 0.10, 0.048, matPouch, 0.11, 0.34, 0.158));

  // 3. headPivot (torso -> headPivot) with detailed CT/T face & headgear
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.49, 0.01);
  const headGroup = isCT
    ? buildCTHead(tagHit, matSkin)
    : buildTerroristHead(tagHit, variant, matBalaclava, matSkin, matWrap);
  headPivot.add(headGroup);
  torso.add(headPivot);

  // 4. weaponPivot (torso -> weaponPivot) held cleanly at right shoulder pocket
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(-0.07, 0.26, 0.26);
  const rifleObj = buildThirdPersonRifle(team);
  weaponPivot.add(rifleObj.group);
  torso.add(weaponPivot);

  // 5. Right Arm (trigger hand, -X side): rightShoulder -> rightElbow
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-0.225, 0.40, 0.02);
  const rPad = box(0.145, 0.12, 0.145, matVest, -0.01, 0, 0);
  const rUpper = tagHit(box(0.115, 0.27, 0.115, matUniform, 0, -0.13, 0), 'limb');
  rightShoulder.add(rPad, rUpper);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.26, 0);
  const rFore = tagHit(box(0.100, 0.24, 0.100, matUniform, 0, -0.11, 0), 'limb');
  const rGlove = tagHit(box(0.088, 0.088, 0.095, matGlove, 0, -0.23, 0.01), 'limb');
  rightElbow.add(rFore, rGlove);
  rightShoulder.add(rightElbow);
  torso.add(rightShoulder);

  // 6. Left Arm (support hand cradling rifle forend, +X side): leftShoulder -> leftElbow
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(0.225, 0.40, 0.02);
  const lPad = box(0.145, 0.12, 0.145, matVest, 0.01, 0, 0);
  const lUpper = tagHit(box(0.115, 0.27, 0.115, matUniform, 0, -0.13, 0), 'limb');
  leftShoulder.add(lPad, lUpper);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.27, 0);
  const lFore = tagHit(box(0.100, 0.26, 0.100, matUniform, 0, -0.12, 0), 'limb');
  const lGlove = tagHit(box(0.088, 0.088, 0.096, matGlove, 0, -0.25, 0.01), 'limb');
  leftElbow.add(lFore, lGlove);
  leftShoulder.add(leftElbow);
  torso.add(leftShoulder);

  // 7. Legs (pelvis -> hip -> knee) facing +Z (negative rx swings forward, positive rx bends knee back!)
  const buildLeg = (xOff: number) => {
    const hip = new THREE.Group();
    hip.position.set(xOff, -0.04, 0);
    const thigh = tagHit(box(0.145, 0.40, 0.155, matPants, 0, -0.20, 0), 'limb');
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.40, 0);
    const kneePad = box(0.148, 0.095, 0.055, matBoot, 0, -0.01, 0.082);
    const shin = tagHit(box(0.126, 0.35, 0.136, matPants, 0, -0.18, 0), 'limb');
    const boot = tagHit(box(0.138, 0.115, 0.225, matBoot, 0, -0.39, 0.042), 'limb');
    knee.add(kneePad, shin, boot);
    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };

  const rightLeg = buildLeg(-0.105);
  const leftLeg = buildLeg(0.105);

  const joints: SoldierJoints = {
    pelvis, torso, headPivot, weaponPivot,
    leftShoulder, leftElbow, rightShoulder, rightElbow,
    leftHip: leftLeg.hip, leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip, rightKnee: rightLeg.knee,
  };

  // Combat ready resting arm angles keeping BOTH hands gripping the rifle aimed forward (+Z)
  const applyWeaponStance = (recoil: number, breath: number) => {
    weaponPivot.position.set(-0.07, 0.26 + breath * 0.008, 0.26 - recoil * 0.068);
    weaponPivot.rotation.set(-recoil * 0.15, 0.08, 0);

    // Right hand triggers pistol grip
    rightShoulder.rotation.set(-0.68 - recoil * 0.12, 0.18, -0.08);
    rightElbow.rotation.set(-0.88 - recoil * 0.08, 0.16, 0);

    // Left hand cradles forward rifle handguard across chest
    leftShoulder.rotation.set(-0.98 - recoil * 0.10, -0.52, 0.12);
    leftElbow.rotation.set(-0.56 - recoil * 0.06, -0.26, 0);
  };
  applyWeaponStance(0, 0);

  return { joints, leftLeg, rightLeg, rifleObj, pelvisY: 0.88, weaponRest: [-0.07, 0.26, 0.26], applyWeaponStance };
}

type BodyBuilder = (team: 'ct' | 't', variant: number, root: THREE.Group, tagHit: (m: THREE.Mesh, z: HitZone) => THREE.Mesh) => SoldierBody;
/** Registered by BlockySoldier.ts: used only when the realistic model is missing. */
let blockyBuilder: BodyBuilder | null = null;
export function registerBlockyBuilder(fn: BodyBuilder) { blockyBuilder = fn; }

/** Registered by HumanSoldier.ts: realistic human soldiers (default). */
let humanBuilder: BodyBuilder | null = null;
export function registerHumanBuilder(fn: BodyBuilder) { humanBuilder = fn; }

export function createTacticalSoldier(team: 'ct' | 't', variant = 0): TacticalSoldier {
  const root = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];

  const tagHit = (mesh: THREE.Mesh, zone: HitZone) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.hitZone = zone;
    hitMeshes.push(mesh);
    return mesh;
  };

  // 1. Optional external .glb override: team-specific GLB first, then single shared CC0 soldier.glb
  const teamGltf = AssetLoader.getCached(team === 'ct' ? 'soldier_ct' : 'soldier_t');
  const sharedGltf = teamGltf ?? AssetLoader.getCached('soldier');
  if (sharedGltf) {
    const isShared = !teamGltf;
    const anim = AssetLoader.createAnimatedFromGLTF<CharacterClipName>(sharedGltf, {
      castShadow: true,
      receiveShadow: true,
      envIntensity: 0.85,
    });
    root.add(anim.root);

    // Subtle non-glowing team/variant tinting when all 12 agents share one CC0 soldier.glb
    if (isShared) {
      const ctPalette = [0x3b6ea5, 0x2e5884, 0x455a70, 0x356496, 0x4f6275, 0x2f6b8a];
      const tPalette = [0xc29356, 0xb5844a, 0x9c7648, 0xb8763e, 0x8f7455, 0xc7995f];
      const accentHex = team === 'ct'
        ? ctPalette[variant % ctPalette.length]
        : tPalette[variant % tPalette.length];
      const accentColor = new THREE.Color(accentHex);

      anim.root.traverse(obj => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const cloned = mats.map(m => {
          if (!(m instanceof THREE.MeshStandardMaterial)) return m;
          const nm = m.clone();
          nm.emissive.setHex(0x000000);
          nm.emissiveIntensity = 0;
          nm.envMapIntensity = 0.75;
          const lowName = (nm.name || obj.name || '').toLowerCase();
          if (lowName.includes('shirt') || lowName.includes('vest') || lowName.includes('armor') || lowName.includes('uniform') || lowName.includes('suit') || lowName.includes('torso') || lowName.includes('jacket')) {
            nm.color.lerp(accentColor, 0.52);
          }
          return nm;
        });
        obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
      });
    }

    // Hit zones (head / body / limb) matching existing gameplay proportions
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const headBox = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.28), hitMat), 'head');
    headBox.position.set(0, 1.62, 0);
    const bodyBox = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.30), hitMat), 'body');
    bodyBox.position.set(0, 1.16, 0);
    const limbBox = tagHit(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.85, 0.30), hitMat), 'limb');
    limbBox.position.set(0, 0.43, 0);
    root.add(headBox, bodyBox, limbBox);

    // Map common rig bone names (Mixamo / Quaternius / Rigify) to SoldierJoints
    const findBone = (...names: string[]): THREE.Group => {
      const node = AssetLoader.findNode(anim.root, ...names);
      if (node instanceof THREE.Group) return node;
      return new THREE.Group();
    };
    const pelvis = findBone('hips', 'pelvis', 'root', 'mixamorighips');
    const torso = findBone('spine1', 'spine2', 'spine', 'chest', 'torso', 'mixamorigspine2');
    const headPivot = findBone('head', 'mixamorighead');
    const leftShoulder = findBone('upperarm_l', 'leftarm', 'arm_l', 'mixamorigleftarm');
    const leftElbow = findBone('lowerarm_l', 'leftforearm', 'forearm_l', 'mixamorigleftforearm');
    const rightShoulder = findBone('upperarm_r', 'rightarm', 'arm_r', 'mixamorigrightarm');
    const rightElbow = findBone('lowerarm_r', 'rightforearm', 'forearm_r', 'mixamorigrightforearm');
    const leftHip = findBone('thigh_l', 'leftupleg', 'upleg_l', 'mixamorigleftupleg');
    const leftKnee = findBone('calf_l', 'leftleg', 'leg_l', 'mixamorigleftleg');
    const rightHip = findBone('thigh_r', 'rightupleg', 'upleg_r', 'mixamorigrightupleg');
    const rightKnee = findBone('calf_r', 'rightleg', 'leg_r', 'mixamorigrightleg');
    const rightHand = AssetLoader.findNode(anim.root, 'hand_r', 'righthand', 'mixamorigrighthand');

    const weaponPivot = new THREE.Group();
    let muzzle: THREE.Object3D = AssetLoader.findNode(anim.root, 'muzzle', 'barrel_tip') ?? new THREE.Object3D();
    let glbFlash: THREE.Group | null = null;
    if (isShared) {
      const rifleObj = buildThirdPersonRifle(team);
      weaponPivot.add(rifleObj.group);
      muzzle = rifleObj.muzzle;
      glbFlash = rifleObj.flash;
      if (rightHand) {
        weaponPivot.position.set(0, 0.04, 0.04);
        rightHand.add(weaponPivot);
      } else {
        weaponPivot.position.set(-0.08, 1.24, 0.32);
        root.add(weaponPivot);
      }
    } else if (!muzzle.parent) {
      muzzle.position.set(0, 1.25, 0.65);
      root.add(muzzle);
    }

    const joints: SoldierJoints = {
      pelvis, torso, headPivot, weaponPivot,
      leftShoulder, leftElbow, rightShoulder, rightElbow,
      leftHip, leftKnee, rightHip, rightKnee,
    };

    let glbFlashTimer = 0;
    const glbSoldier: TacticalSoldier = {
      root, anim, hitMeshes, team, joints, muzzle,
      velocity: new THREE.Vector3(),
      aimYawOffset: 0,
      aimPitch: 0,
      alive: true,
      triggerShoot: () => {
        if (!glbSoldier.alive) return;
        glbFlashTimer = 0.048;
        anim.play('Shoot', { loopOnce: true, fade: 0.05 });
      },
      triggerDeath: () => {
        glbSoldier.alive = false;
        glbFlashTimer = 0;
        if (glbFlash) glbFlash.visible = false;
        anim.play('Death', { loopOnce: true, fade: 0.08 });
      },
      respawn: () => {
        glbSoldier.alive = true;
        glbFlashTimer = 0;
        if (glbFlash) glbFlash.visible = false;
        anim.play('Idle', { fade: 0.12 });
      },
      update: (dt: number) => {
        anim.update(dt);
        if (glbFlash) {
          if (glbFlashTimer > 0) {
            glbFlashTimer -= dt;
            glbFlash.visible = glbSoldier.alive && glbFlashTimer > 0;
            if (glbFlash.visible) glbFlash.rotation.z = Math.random() * Math.PI * 2;
          } else {
            glbFlash.visible = false;
          }
        }
      },
    };
    anim.play('Idle');
    return glbSoldier;
  }

  // 2. Realistic human; blocky soldier or plain boxes if its model could not load
  const B = (humanBuilder && AssetLoader.getCached('soldier_human'))
    ? humanBuilder(team, variant, root, tagHit)
    : (blockyBuilder && AssetLoader.getCached('soldier_noob'))
    ? blockyBuilder(team, variant, root, tagHit)
    : buildClassicBody(team, variant, root, tagHit);
  const { joints, leftLeg, rightLeg, rifleObj, applyWeaponStance } = B;
  const { pelvis, torso, headPivot, weaponPivot, leftShoulder, leftElbow, rightShoulder, rightElbow } = joints;
  const [wrx, wry, wrz] = B.weaponRest;

  // ---- Live Every-Frame Velocity-Driven Procedural Animation State ----
  const velocity = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  let hasPrevPos = false;
  let smoothedSpeed = 0;
  let walkPhase = Math.random() * Math.PI * 2;
  let localClock = Math.random() * 10;
  const seed = Math.random() * 100;

  let alive = true;
  let deathT = 0;
  let fallDir = -1; // -1 backward collapse, +1 forward collapse
  let fallSide = Math.random() < 0.5 ? -1 : 1;
  let shootRecoil = 0;
  let flashTimer = 0;
  let clip: CharacterClipName = 'Idle';

  const triggerShoot = () => {
    if (!alive) return;
    shootRecoil = 1.0;
    flashTimer = 0.048;
  };

  const triggerDeath = (hitDir?: THREE.Vector3, headshot?: boolean) => {
    if (!alive) return;
    alive = false;
    soldier.alive = false;
    clip = 'Death';
    anim.activeClip = 'Death';
    deathT = 0;
    flashTimer = 0;
    rifleObj.flash.visible = false;
    // Collapse backwards on headshots / frontal shots
    if (hitDir) {
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
      fallDir = fwd.dot(hitDir) < 0 ? -1 : 1;
    } else {
      fallDir = headshot ? -1 : (Math.random() < 0.65 ? -1 : 1);
    }
    fallSide = Math.random() < 0.5 ? -1 : 1;
  };

  const respawn = () => {
    alive = true;
    soldier.alive = true;
    clip = 'Idle';
    anim.activeClip = 'Idle';
    deathT = 0;
    shootRecoil = 0;
    flashTimer = 0;
    smoothedSpeed = 0;
    hasPrevPos = false;
    rifleObj.flash.visible = false;
    pelvis.position.set(0, B.pelvisY, 0);
    pelvis.rotation.set(0, 0, 0);
    torso.rotation.set(0, 0, 0);
    headPivot.rotation.set(0, 0, 0);
    applyWeaponStance(0, 0);
  };

  const update = (dt: number, externalTime?: number) => {
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    localClock = externalTime ?? (localClock + safeDt);

    // Measure actual speed from displacement + explicit velocity
    if (!hasPrevPos) {
      prevPos.copy(root.position);
      hasPrevPos = true;
    }
    const dispSpeed = root.position.distanceTo(prevPos) / safeDt;
    prevPos.copy(root.position);
    const targetSpeed = Math.max(dispSpeed, velocity.length());
    smoothedSpeed = THREE.MathUtils.lerp(smoothedSpeed, targetSpeed, Math.min(1, safeDt * 12));

    // Decay gunfire recoil & barrel muzzle flash
    shootRecoil *= Math.exp(-safeDt * 14);
    if (shootRecoil < 0.005) shootRecoil = 0;

    if (flashTimer > 0) {
      flashTimer -= safeDt;
      const show = alive && flashTimer > 0;
      rifleObj.flash.visible = show;
      if (show) {
        rifleObj.flash.rotation.z = Math.random() * Math.PI * 2;
        const s = 0.85 + Math.random() * 0.4;
        rifleObj.flash.scale.set(s, s, s);
      }
    } else {
      rifleObj.flash.visible = false;
    }

    // 1. Death / Ragdoll Collapse Animation onto the ground
    if (!alive) {
      deathT = Math.min(1, deathT + safeDt * 2.1);
      const ease = 1 - Math.pow(1 - deathT, 3); // fast drop, soft settle
      const bounce = deathT > 0.72 ? Math.sin(((deathT - 0.72) / 0.28) * Math.PI) * 0.05 : 0;

      pelvis.position.y = THREE.MathUtils.lerp(B.pelvisY, 0.16, ease) + bounce;
      pelvis.position.z = fallDir * ease * 0.16;
      pelvis.rotation.x = fallDir * ease * 1.44;
      pelvis.rotation.z = fallSide * ease * 0.34;

      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, -fallDir * 0.14, safeDt * 10);
      headPivot.rotation.set(fallDir * 0.38 * ease, fallSide * 0.45 * ease, fallSide * 0.28 * ease);

      // Buckled legs & relaxed arms splayed outward on ground
      leftLeg.hip.rotation.set(-0.22 * ease, 0.28 * ease, 0.18 * ease);
      leftLeg.knee.rotation.set(0.85 * ease, 0, 0);
      rightLeg.hip.rotation.set(-0.10 * ease, -0.22 * ease, -0.14 * ease);
      rightLeg.knee.rotation.set(0.55 * ease, 0, 0);

      rightShoulder.rotation.set(THREE.MathUtils.lerp(rightShoulder.rotation.x, 0.25, safeDt * 8), 0, -0.58 * ease);
      rightElbow.rotation.set(THREE.MathUtils.lerp(rightElbow.rotation.x, -0.35, safeDt * 8), 0, 0);
      leftShoulder.rotation.set(THREE.MathUtils.lerp(leftShoulder.rotation.x, 0.15, safeDt * 8), 0, 0.65 * ease);
      leftElbow.rotation.set(THREE.MathUtils.lerp(leftElbow.rotation.x, -0.28, safeDt * 8), 0, 0);

      // Drop rifle flat across torso/side along the ground instead of pointing straight up
      weaponPivot.position.set(
        THREE.MathUtils.lerp(wrx, -0.32 * fallSide, ease),
        THREE.MathUtils.lerp(wry, 0.12, ease),
        THREE.MathUtils.lerp(wrz, 0.04, ease),
      );
      weaponPivot.rotation.set(
        fallDir * -1.35 * ease,
        fallSide * 1.15 * ease,
        fallSide * 0.45 * ease,
      );
      return;
    }

    // 2. Live Movement vs Idle Blending driven by actual speed
    const moveAmt = THREE.MathUtils.clamp(smoothedSpeed / 2.6, 0, 1);
    const runAmt = THREE.MathUtils.clamp((smoothedSpeed - 2.6) / 2.2, 0, 1);
    const breath = Math.sin(localClock * 2.3 + seed);

    if (moveAmt > 0.06) {
      walkPhase += safeDt * (2.8 + smoothedSpeed * 2.45);
      clip = runAmt > 0.4 ? 'Run' : 'Walk';
    } else {
      clip = 'Idle';
    }
    anim.activeClip = clip;

    // Legs: natural stride on hips (-rx forward) + backward bend on knees (+rx ALWAYS >= 0!)
    const strideAmp = (0.48 + runAmt * 0.26) * moveAmt;
    const lSwing = Math.sin(walkPhase) * strideAmp;
    const rSwing = -lSwing;

    const lKneeFlex = 0.18 + Math.max(0, Math.sin(walkPhase + 0.72)) * (0.68 + runAmt * 0.34) * moveAmt;
    const rKneeFlex = 0.18 + Math.max(0, Math.sin(walkPhase + Math.PI + 0.72)) * (0.68 + runAmt * 0.34) * moveAmt;

    const targetPelvisY = B.pelvisY - 0.02 - runAmt * 0.03 + Math.abs(Math.cos(walkPhase)) * 0.048 * moveAmt + breath * 0.008 * (1 - moveAmt);
    pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, targetPelvisY, Math.min(1, safeDt * 14));
    pelvis.position.z = THREE.MathUtils.lerp(pelvis.position.z, 0, Math.min(1, safeDt * 10));
    pelvis.rotation.set(0, 0, 0);

    leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, -0.09 + lSwing, Math.min(1, safeDt * 14));
    leftLeg.hip.rotation.y = 0.07;
    leftLeg.hip.rotation.z = 0;
    leftLeg.knee.rotation.x = THREE.MathUtils.lerp(leftLeg.knee.rotation.x, lKneeFlex, Math.min(1, safeDt * 16));

    rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, -0.09 + rSwing, Math.min(1, safeDt * 14));
    rightLeg.hip.rotation.y = -0.07;
    rightLeg.hip.rotation.z = 0;
    rightLeg.knee.rotation.x = THREE.MathUtils.lerp(rightLeg.knee.rotation.x, rKneeFlex, Math.min(1, safeDt * 16));

    // Upper body: forward combat lean + shoulder sway + breathing + aim toward target
    const aimYaw = THREE.MathUtils.clamp(soldier.aimYawOffset, -0.95, 0.95);
    const aimP = THREE.MathUtils.clamp(soldier.aimPitch, -0.55, 0.55);

    const torsoLeanX = 0.08 + runAmt * 0.16 + breath * 0.018 * (1 - moveAmt) - aimP * 0.55 - shootRecoil * 0.05;
    const torsoSwayY = aimYaw * 0.62 + Math.sin(walkPhase) * 0.085 * moveAmt;
    const torsoTiltZ = Math.cos(walkPhase) * 0.036 * moveAmt;

    torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, torsoLeanX, Math.min(1, safeDt * 12));
    torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, torsoSwayY, Math.min(1, safeDt * 12));
    torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, torsoTiltZ, Math.min(1, safeDt * 12));

    // Head: look-around scan when idle + track target when aiming
    const idleScan = Math.sin(localClock * 0.95 + seed) * 0.24 * (1 - moveAmt);
    headPivot.rotation.y = THREE.MathUtils.lerp(headPivot.rotation.y, aimYaw * 0.38 + idleScan, Math.min(1, safeDt * 10));
    headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, -0.04 - aimP * 0.45, Math.min(1, safeDt * 10));
    headPivot.rotation.z = THREE.MathUtils.lerp(headPivot.rotation.z, 0, Math.min(1, safeDt * 10));

    // Combat rifle + two-handed grip recoil
    applyWeaponStance(shootRecoil, breath * (1 - moveAmt * 0.5));
  };

  const anim: AnimatedInstance<CharacterClipName> = {
    root: pelvis,
    mixer: null,
    isExternalGLB: false,
    activeClip: 'Idle',
    play(next) {
      if (next === 'Shoot') {
        triggerShoot();
        return true;
      }
      if (next === 'Death') {
        triggerDeath();
        return true;
      }
      if (clip === 'Death') {
        respawn();
      }
      clip = next;
      anim.activeClip = next;
      return true;
    },
    update(dt) {
      update(dt);
    },
  };

  const soldier: TacticalSoldier = {
    root,
    anim,
    hitMeshes,
    team,
    joints,
    muzzle: rifleObj.muzzle,
    velocity,
    aimYawOffset: 0,
    aimPitch: 0,
    alive: true,
    triggerShoot,
    triggerDeath,
    respawn,
    update,
  };

  return soldier;
}
