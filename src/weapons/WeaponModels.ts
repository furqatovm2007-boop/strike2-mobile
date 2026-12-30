import * as THREE from 'three';
import { WEAPONS, weaponCategory, type WeaponId } from './WeaponDefs';
import {
  AssetLoader,
  WEAPON_FP_MODEL_KEY,
  type AnimatedInstance,
  type ViewmodelClipName,
} from '../engine/AssetLoader';
import { getPBRTextures } from '../textures/ProceduralTextures';
import { getGloveLeatherMaps, getRipstopMaps, getSkinMaps } from './HandTextures';

export interface WeaponRig {
  root: THREE.Group;
  muzzle: THREE.Object3D;
  ejectPort: THREE.Object3D;
  magMesh?: THREE.Object3D;
  slideMesh?: THREE.Object3D;
  boltMesh?: THREE.Object3D;
  /** Dedicated spin/tilt pivot on the knife so draw & inspect spin around the grip/ring. */
  knifePivot?: THREE.Object3D;
  flashMesh: THREE.Group;
  anim?: AnimatedInstance<ViewmodelClipName>;
  /** GLB sockets (when the model provides them): rear sight for ADS, hand anchors. */
  adsSight?: THREE.Object3D;
  gripR?: THREE.Object3D;
  handL?: THREE.Object3D;
  /** Akimbo: the left-hand gun's muzzle/flash/eject; swapped with the main ones every shot. */
  alt?: { muzzle: THREE.Object3D; flashMesh: THREE.Group; ejectPort: THREE.Object3D };
}

const UP = new THREE.Vector3(0, 1, 0);

// Shared PBR materials tuned for PMREM desert HDRI reflections
let matsInitialized = false;
let matSteelDark!: THREE.MeshStandardMaterial;
let matSteelBrushed!: THREE.MeshStandardMaterial;
let matChrome!: THREE.MeshStandardMaterial;
let matWalnut!: THREE.MeshStandardMaterial;
let matOlivePolymer!: THREE.MeshStandardMaterial;
let matPolymer!: THREE.MeshStandardMaterial;
let matGoldAccent!: THREE.MeshStandardMaterial;
let matLensGlass!: THREE.MeshStandardMaterial;
let matGloveLeather!: THREE.MeshStandardMaterial;
let matGloveFabric!: THREE.MeshStandardMaterial;
let matSleeve!: THREE.MeshStandardMaterial;
let matSleeveCuff!: THREE.MeshStandardMaterial;
let matSkin!: THREE.MeshStandardMaterial;
let matWatchLume!: THREE.MeshStandardMaterial;

/** First-person sleeves take the colour of the chosen agent's shirt. */
export function setSleeveColor(hex: number) {
  ensureMaterials();
  matSleeve.color.setHex(hex);
}

function ensureMaterials() {
  if (matsInitialized) return;
  matsInitialized = true;
  const metalPbr = getPBRTextures('metal', 128);
  const woodPbr = getPBRTextures('crate', 128);

  matSteelDark = new THREE.MeshStandardMaterial({
    color: 0x20252c,
    metalness: 0.85,
    roughness: 0.30,
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    envMapIntensity: 1.45,
  });
  matSteelBrushed = new THREE.MeshStandardMaterial({
    color: 0x505a66,
    metalness: 0.88,
    roughness: 0.24,
    normalMap: metalPbr.normalMap,
    normalScale: new THREE.Vector2(0.16, 0.16),
    envMapIntensity: 1.6,
  });
  matChrome = new THREE.MeshStandardMaterial({
    color: 0xdce5ef,
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 1.95,
  });
  matWalnut = new THREE.MeshStandardMaterial({
    color: 0x844c24,
    metalness: 0.06,
    roughness: 0.54,
    normalMap: woodPbr.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
    envMapIntensity: 0.75,
  });
  matOlivePolymer = new THREE.MeshStandardMaterial({
    color: 0x3f5337,
    metalness: 0.14,
    roughness: 0.50,
    envMapIntensity: 0.85,
  });
  matPolymer = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    metalness: 0.18,
    roughness: 0.56,
    envMapIntensity: 0.85,
  });
  matGoldAccent = new THREE.MeshStandardMaterial({
    color: 0xe6ac3c,
    metalness: 0.90,
    roughness: 0.20,
    envMapIntensity: 1.7,
  });
  matLensGlass = new THREE.MeshStandardMaterial({
    color: 0x1e6fb8,
    emissive: 0x072038,
    metalness: 0.92,
    roughness: 0.06,
    envMapIntensity: 2.2,
  });
  const leatherPbr = getGloveLeatherMaps();
  const ripstopPbr = getRipstopMaps();
  const skinPbr = getSkinMaps();

  matGloveLeather = new THREE.MeshStandardMaterial({
    color: 0x1c2026,
    normalMap: leatherPbr.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: leatherPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.14,
    envMapIntensity: 0.85,
  });
  matGloveFabric = new THREE.MeshStandardMaterial({
    color: 0x2b323c,
    normalMap: ripstopPbr.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: ripstopPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    envMapIntensity: 0.58,
  });
  matSleeve = new THREE.MeshStandardMaterial({
    color: 0x24364a,
    normalMap: ripstopPbr.normalMap,
    normalScale: new THREE.Vector2(0.60, 0.60),
    roughnessMap: ripstopPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.48,
  });
  matSleeveCuff = new THREE.MeshStandardMaterial({
    color: 0x192533,
    normalMap: ripstopPbr.normalMap,
    normalScale: new THREE.Vector2(0.50, 0.50),
    roughnessMap: ripstopPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
    envMapIntensity: 0.52,
  });
  matSkin = new THREE.MeshStandardMaterial({
    color: 0xd4a17a,
    normalMap: skinPbr.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: skinPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    envMapIntensity: 0.45,
  });
  matWatchLume = new THREE.MeshStandardMaterial({
    color: 0x0c1a16,
    emissive: 0x1f8f6a,
    emissiveIntensity: 0.75,
    roughness: 0.15,
    metalness: 0.8,
  });
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function cyl(rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, rotX = Math.PI / 2) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 12), mat);
  m.rotation.x = rotX;
  m.position.set(x, y, z);
  return m;
}

/** Connects two exact 3D joints with a tapered cylinder (zero floating seams). */
function limbSegment(from: THREE.Vector3, to: THREE.Vector3, rFrom: number, rTo: number, mat: THREE.Material) {
  const dir = to.clone().sub(from);
  const len = Math.max(0.001, dir.length());
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTo, rFrom, len, 22), mat);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  return mesh;
}

interface Hold { at: THREE.Vector3; fingers: THREE.Vector3; palm: THREE.Vector3 }
/** Middle of the palm skin in hand space (wrist at the origin, fingers -Z, palm down). */
const PALM = { right: [0.002, -0.021, -0.062], left: [-0.002, -0.021, -0.066] } as const;

/** First gun surface met by a ray through the model (weapon space), or null. */
function surfaceAt(gun: THREE.Object3D, from: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 | null {
  gun.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(from.clone().applyMatrix4(gun.matrixWorld), dir.clone().transformDirection(gun.matrixWorld), 0, 0.6);
  const hit = ray.intersectObject(gun, true)[0];
  return hit ? gun.worldToLocal(hit.point.clone()) : null;
}

/**
 * Builds a detailed tactical gloved hand (palm, carbon knuckle armor,
 * 4 articulated curled fingers, 2-segment thumb, wrist strap, forearm sleeve,
 * and optional tactical watch on the left wrist).
 */
function buildDetailedHand(opts: {
  side: 'left' | 'right';
  wristPos: [number, number, number];
  shoulderPos: [number, number, number];
  handRot?: [number, number, number];
  fingerCurl?: number;
  triggerExtended?: boolean;
  /** Holds the gun's own surface: this palm point (hand space) is put at `at`, with the hand turned to `fingers` / `palm`. */
  hold?: Hold;
}) {
  const isLeft = opts.side === 'left';
  const sign = isLeft ? -1 : 1;
  const g = new THREE.Group();

  const wrist = new THREE.Vector3(...opts.wristPos);
  const heldRot = new THREE.Quaternion();
  if (opts.hold) {
    const z = opts.hold.fingers.clone().normalize().negate();
    const y = opts.hold.palm.clone().negate(); y.addScaledVector(z, -y.dot(z)).normalize();
    heldRot.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
    wrist.copy(opts.hold.at).sub(new THREE.Vector3(...PALM[opts.side]).applyQuaternion(heldRot));
  }
  const shoulder = new THREE.Vector3(...opts.shoulderPos);
  const armDir = shoulder.clone().sub(wrist).normalize();
  const cuffEnd = wrist.clone().addScaledVector(armDir, 0.048);

  // Neoprene wrist + rolled combat sleeve cuff + tapered forearm extending to shoulder
  g.add(
    limbSegment(wrist, cuffEnd, 0.028, 0.033, opts.hold ? matGloveLeather : matSkin),
    limbSegment(cuffEnd.clone().addScaledVector(armDir, -0.01), cuffEnd.clone().addScaledVector(armDir, 0.035), 0.037, 0.040, matSleeveCuff),
    limbSegment(cuffEnd, shoulder, 0.038, 0.052, matSleeve),
  );

  // Left wrist tactical watch
  if (isLeft && !opts.hold) {
    const watchPos = wrist.clone().addScaledVector(armDir, 0.022);
    const strap = limbSegment(
      wrist.clone().addScaledVector(armDir, 0.010),
      wrist.clone().addScaledVector(armDir, 0.034),
      0.031, 0.032, matPolymer,
    );
    const watchFace = box(0.028, 0.010, 0.026, matSteelBrushed, watchPos.x + 0.008, watchPos.y + 0.026, watchPos.z);
    const watchDial = box(0.020, 0.004, 0.018, matWatchLume, watchPos.x + 0.008, watchPos.y + 0.030, watchPos.z);
    g.add(strap, watchFace, watchDial);
  }

  // Articulated Gloved Hand local group anchored at wrist
  const hand = new THREE.Group();
  hand.position.copy(wrist);
  if (opts.hold) hand.quaternion.copy(heldRot);
  else if (opts.handRot) hand.rotation.set(...opts.handRot);

  // Real hand shape (same body data as the soldiers); the simple box hand below only stands in if it is missing
  const real = realHand(opts.side);
  if (real) {
    hand.add(real);
    g.add(limbSegment(wrist.clone().addScaledVector(armDir, -0.008), cuffEnd, 0.030, 0.035, matGloveLeather));
    // Rounded joint, so the glove and sleeve meet without a gap at any wrist angle
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.0305, 16, 12), matGloveLeather);
    joint.position.copy(wrist);
    g.add(joint, hand);
    return { group: g, hand };
  }

  // Velcro tactical wrist cuff + sculpted palm + hard-knuckle carbon armor plate
  hand.add(
    box(0.058, 0.044, 0.032, matPolymer, 0, 0, -0.005),
    box(0.062, 0.038, 0.068, matGloveFabric, 0, 0.002, -0.048),
    box(0.058, 0.018, 0.062, matGloveLeather, 0, -0.016, -0.048), // padded leather palm
    box(0.060, 0.010, 0.024, matSteelBrushed, 0, 0.022, -0.068),  // metallic knuckle guard
  );
  // 4 individual raised knuckle pods
  for (let i = 0; i < 4; i++) {
    const kx = (i - 1.5) * 0.0135 * sign;
    hand.add(box(0.011, 0.008, 0.014, matSteelDark, kx, 0.025, -0.070));
  }

  // 4 Articulated Fingers (proximal + distal phalanx curled around grip)
  const curl = opts.fingerCurl ?? 1.15;
  const fingerLengths = [0.034, 0.037, 0.034, 0.028];
  for (let i = 0; i < 4; i++) {
    const fx = (i - 1.5) * 0.014 * -sign; // i=0 is index finger (inner side)
    const fLen = fingerLengths[i];
    const isTrigger = i === 0 && opts.triggerExtended;

    const fPivot = new THREE.Group();
    fPivot.position.set(fx, 0.006, -0.080);
    fPivot.rotation.x = isTrigger ? 0.28 : curl * 0.72;
    fPivot.rotation.y = isTrigger ? sign * 0.12 : 0;

    const prox = box(0.0125, 0.0125, fLen, matGloveFabric, 0, 0, -fLen * 0.5);
    const tipPivot = new THREE.Group();
    tipPivot.position.set(0, 0, -fLen);
    tipPivot.rotation.x = isTrigger ? 0.55 : curl * 0.95;
    const dist = box(0.0115, 0.0115, fLen * 0.78, matGloveLeather, 0, 0, -fLen * 0.39);

    tipPivot.add(dist);
    fPivot.add(prox, tipPivot);
    hand.add(fPivot);
  }

  // Articulated 2-segment Thumb
  const thumb = new THREE.Group();
  thumb.position.set(-sign * 0.030, 0.004, -0.038);
  thumb.rotation.set(0.18, sign * 0.48, -sign * 0.25);
  const tProx = box(0.014, 0.014, 0.032, matGloveFabric, 0, 0, -0.016);
  const tDist = box(0.013, 0.013, 0.026, matGloveLeather, sign * 0.004, 0.002, -0.042);
  tDist.rotation.y = -sign * 0.32;
  thumb.add(tProx, tDist);
  hand.add(thumb);

  g.add(hand);
  return { group: g, hand };
}

const handGeo = new Map<string, THREE.BufferGeometry>();
/** Gloved hand from the soldier model: darker leather palm and fingertips, ripstop back. */
function realHand(side: 'left' | 'right'): THREE.Mesh | null {
  let geo = handGeo.get(side);
  if (!geo) {
    const src = AssetLoader.getCached('soldier_human')?.scene.getObjectByName(side === 'left' ? 'fp_hand_l' : 'fp_hand_r') as THREE.Mesh | undefined;
    if (!src) return null;
    geo = src.geometry.clone();
    geo.deleteAttribute('skinIndex'); geo.deleteAttribute('skinWeight');
    const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3);
    // Cut the forearm stub off at the wrist: the sleeve covers that part and has its own direction
    const idx = geo.index!, keep: number[] = [];
    for (let i = 0; i < idx.count; i += 3) {
      const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      if (t.every(k => p.getZ(k) < 0.012)) keep.push(...t);
    }
    geo.setIndex(keep);
    for (let i = 0; i < p.count; i++) {
      const palm = THREE.MathUtils.smoothstep(-n.getY(i), 0.1, 0.45), cuff = THREE.MathUtils.smoothstep(p.getZ(i), -0.022, -0.014);
      const v = THREE.MathUtils.lerp(1, 0.55, Math.max(palm, cuff));
      col[i * 3] = v; col[i * 3 + 1] = v; col[i * 3 + 2] = v;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    handGeo.set(side, geo);
  }
  matGloveReal ??= Object.assign(matGloveFabric.clone(), { vertexColors: true, color: new THREE.Color(0x3a4048) });
  return new THREE.Mesh(geo, matGloveReal);
}
let matGloveReal: THREE.MeshStandardMaterial | null = null;

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Right hand wrapped round the pistol grip, its palm on the right-hand side of the real model. */
function gripHold(grip: [number, number, number], gun?: THREE.Object3D): Hold {
  const [x, y, z] = grip;
  let side = x + 0.015;
  if (gun) for (const dz of [0, 0.012, -0.012]) {
    const h = surfaceAt(gun, vec(x + 0.25, y, z + dz), vec(-1, 0, 0));
    if (h && Math.abs(h.x - x) < 0.045) { side = h.x; break; }
  }
  return { at: vec(side, y, z + 0.006), fingers: vec(-0.12, -0.2, -1), palm: vec(-1, 0.05, 0.1) };
}

/** Two-handed rifle grip: right hand on pistol grip, left hand cradling the forend from below. */
function buildRifleArms(leftForend: [number, number, number], rightGrip: [number, number, number], gun?: THREE.Object3D) {
  const g = new THREE.Group();
  const r = buildDetailedHand({
    side: 'right',
    wristPos: [rightGrip[0] + 0.018, rightGrip[1] - 0.012, rightGrip[2] + 0.068],
    shoulderPos: [0.22, -0.26, 0.44],
    handRot: [0.25, 0.08, -0.45],
    fingerCurl: 1.25,
    triggerExtended: true,
    hold: gripHold(rightGrip, gun),
  });
  const [lx, ly, lz] = leftForend;
  const under = gun && surfaceAt(gun, vec(lx + 0.01, ly - 0.3, lz), vec(0, 1, 0));
  const l = buildDetailedHand({
    side: 'left',
    wristPos: [lx - 0.028, ly - 0.024, lz + 0.068],
    shoulderPos: [-0.36, -0.26, 0.36],
    handRot: [0.16, -0.36, 0.95],
    fingerCurl: 1.15,
    hold: { at: vec(lx + 0.004, under && Math.abs(under.y - ly) < 0.08 ? under.y : ly - 0.01, lz), fingers: vec(0.62, 0.1, -0.78), palm: vec(0.35, 1, 0) },
  });
  g.add(r.group, l.group);
  return g;
}

/** Two-handed pistol grip: right hand on the grip, left hand wrapped over its fingers. */
function buildPistolArms(gripPos: [number, number, number], gun?: THREE.Object3D) {
  const g = new THREE.Group();
  // Pistol grips are held from behind: both palms close round the back strap
  const hold = gripHold(gripPos, gun);
  const half = hold.at.x - gripPos[0];
  hold.at.set(gripPos[0] + half * 0.9, gripPos[1] - 0.016, gripPos[2] + 0.02);
  hold.fingers.set(-0.42, -0.2, -1); hold.palm.set(-1, 0.05, -0.42);
  const r = buildDetailedHand({
    side: 'right',
    wristPos: [gripPos[0] + 0.020, gripPos[1] - 0.006, gripPos[2] + 0.068],
    shoulderPos: [0.24, -0.25, 0.42],
    handRot: [0.22, 0.12, -0.52],
    fingerCurl: 1.28,
    triggerExtended: true,
    hold,
  });
  const l = buildDetailedHand({
    side: 'left',
    wristPos: [gripPos[0] - 0.026, gripPos[1] - 0.012, gripPos[2] + 0.064],
    shoulderPos: [-0.32, -0.26, 0.38],
    handRot: [0.20, -0.22, 0.58],
    fingerCurl: 1.22,
    hold: { at: vec(gripPos[0] - half - 0.012, gripPos[1] - 0.024, gripPos[2] + 0.006), fingers: vec(0.4, -0.35, -1), palm: vec(1, 0.1, -0.3) },
  });
  g.add(r.group, l.group);
  return g;
}

/**
 * CS2 M9 Tactical Bayonet (with Curved Bowie Clip Point, Mirror-Chrome Edge Bevel,
 * Fuller Groove, 8 Sawback Spine Serrations, M9 Crossguard, Ribbed G10 Grip & Finger Ring).
 */
function buildCS2TacticalKnifeMesh(): THREE.Group {
  const knife = new THREE.Group();

  // 1. Extruded curved & clipped Bowie blade (sx = 0..0.215 along blade, sy = height)
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.0155);
  shape.lineTo(0.125, -0.0165);
  // Sweeping curved razor belly up to needle clip point
  shape.quadraticCurveTo(0.182, -0.0145, 0.218, 0.0075);
  // Concave Bowie clip-point swedge back to top sawback spine
  shape.quadraticCurveTo(0.182, 0.0125, 0.148, 0.0175);
  shape.lineTo(0, 0.0175);
  shape.closePath();

  const extrudeOpts: THREE.ExtrudeGeometryOptions = {
    depth: 0.0040,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.0030,
    bevelSegments: 3,
    curveSegments: 14,
  };
  const bladeGeo = new THREE.ExtrudeGeometry(shape, extrudeOpts);
  bladeGeo.translate(0, 0, -0.0020); // center thickness around 0
  // Material group 0 = flat brushed-titanium sides; group 1 = mirror-chrome beveled cutting edge!
  const bladeMesh = new THREE.Mesh(bladeGeo, [matSteelBrushed, matChrome]);
  bladeMesh.rotation.y = Math.PI / 2; // +sx maps to -Z (forward), +sy stays +Y (spine)
  knife.add(bladeMesh);

  // 2. Deep Recessed Fuller ("Blood Groove") + M9 Wire-Cutter Slot on both blade flats
  knife.add(
    box(0.0086, 0.0065, 0.105, matSteelDark, 0, 0.0055, -0.068),
    box(0.0092, 0.0048, 0.020, matPolymer, 0, 0.0025, -0.148),
    box(0.0095, 0.0075, 0.026, matGoldAccent, 0, 0.0025, -0.148), // brass/gold cutter lug accent
  );

  // 3. 8 Precision Sawback Spine Serrations
  for (let i = 0; i < 8; i++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.0036, 0.0075, 4), matChrome);
    tooth.position.set(0, 0.021, -0.024 - i * 0.0135);
    tooth.rotation.x = -0.25;
    tooth.rotation.y = Math.PI / 4;
    knife.add(tooth);
  }

  // 4. Heavy Forged M9 Crossguard + Upper Barrel Ring
  knife.add(box(0.018, 0.066, 0.012, matSteelDark, 0, 0.004, 0.004));
  const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0030, 10, 20), matSteelDark);
  muzzleRing.position.set(0, 0.032, 0.004);
  knife.add(muzzleRing);

  // 5. Textured Ribbed Cylindrical G10 Tactical Grip
  const gripCore = cyl(0.0148, 0.0138, 0.108, matOlivePolymer, 0, 0, 0.064);
  gripCore.scale.set(0.84, 1.0, 1.08); // ergonomic oval cross-section
  knife.add(gripCore);
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.0016, 8, 18), matPolymer);
    rib.position.set(0, 0, 0.024 + i * 0.016);
    rib.scale.set(0.86, 1.08, 1);
    knife.add(rib);
  }

  // 6. Pommel Cap + CS2 Tactical Finger Ring (for 360° draw & inspect spins!)
  knife.add(cyl(0.0155, 0.0150, 0.014, matSteelDark, 0, 0, 0.122));
  const fingerRing = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.0038, 12, 24), matGoldAccent);
  fingerRing.position.set(0, -0.002, 0.142);
  fingerRing.rotation.y = Math.PI / 2;
  knife.add(fingerRing);

  return knife;
}

/** Layered additive star-cross + forward blast cone muzzle flash. */
function makeMuzzleFlash(): THREE.Group {
  const grp = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff5c0,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff8c24,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.055), outerMat);
    fin.rotation.z = (i * Math.PI) / 3;
    grp.add(fin);
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.18, 8), coreMat);
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = -0.07;
  grp.add(cone);

  grp.visible = false;
  return grp;
}

type ProcBase = 'ak47' | 'm4a4' | 'm4a1s' | 'awp' | 'deagle' | 'usps' | 'knife' | 'frag' | 'flash';
const DEFAULT_SOCKETS: Record<ProcBase, { muzzle: [number, number, number]; eject: [number, number, number] }> = {
  ak47:   { muzzle: [0, 0.018, -0.55], eject: [0.035, 0.035, -0.02] },
  m4a4:   { muzzle: [0, 0.018, -0.53], eject: [0.039, 0.015, -0.01] },
  m4a1s:  { muzzle: [0, 0.018, -0.57], eject: [0.032, 0.030, -0.01] },
  awp:    { muzzle: [0, 0.024, -0.72], eject: [0.038, 0.035, 0.02] },
  deagle: { muzzle: [0, 0.034, -0.18], eject: [0.025, 0.042, -0.02] },
  usps:   { muzzle: [0, 0.028, -0.31], eject: [0.022, 0.035, -0.02] },
  knife:  { muzzle: [0, 0.040, -0.22], eject: [0, 0, 0] },
  frag:   { muzzle: [0, 0, -0.12],     eject: [0, 0, 0] },
  flash:  { muzzle: [0, 0, -0.12],     eject: [0, 0, 0] },
};

/** Which drawn-in-code rig stands in for a weapon whose `.glb` is missing. */
function proceduralBase(id: WeaponId): ProcBase {
  if (id in DEFAULT_SOCKETS) return id as ProcBase;
  switch (weaponCategory(id)) {
    case 'sniper': return 'awp';
    case 'pistol': return id === 'p250' || id === 'cz75' || id === 'tec9' ? 'deagle' : 'usps';
    case 'grenade': return id === 'smoke' ? 'flash' : 'frag';
    case 'melee': return 'knife';
    case 'rifle': return id === 'galil' ? 'ak47' : 'm4a4';
    default: return 'm4a4';
  }
}

/** Grenade hold: right hand wrapped round the body, left hand ready to pull the pin. */
function buildGrenadeArms() {
  const g = new THREE.Group();
  const rHand = buildDetailedHand({
    side: 'right',
    wristPos: [0.022, -0.038, 0.055],
    shoulderPos: [0.24, -0.25, 0.42],
    handRot: [0.25, 0.15, -0.45],
    fingerCurl: 1.15,
  });
  const lHand = buildDetailedHand({
    side: 'left',
    wristPos: [-0.095, -0.045, 0.025],
    shoulderPos: [-0.34, -0.26, 0.36],
    handRot: [0.28, -0.42, 0.35],
    fingerCurl: 0.95,
  });
  g.add(rHand.group, lHand.group);
  return g;
}

/**
 * Builds the first-person weapon rig:
 * 1) Automatically uses `/public/models/<id>_fp.glb` (+ AnimationMixer & sockets) if present.
 * 2) Otherwise builds a high-detail PBR procedural multi-part weapon + sculpted gloved hands rig.
 */
export function buildWeaponRig(id: WeaponId): WeaponRig {
  ensureMaterials();
  if (WEAPONS[id].akimbo) {
    // Two copies of the base pistol; the left one is mirrored and moved across the screen
    const r = buildWeaponRig('glock'), l = buildWeaponRig('glock');
    const root = new THREE.Group();
    root.add(r.root);
    const [ox] = WEAPONS[id].viewOffset, [, ry] = WEAPONS[id].viewRot;
    l.root.scale.x = -1;
    l.root.position.x = -ox * 2;
    l.root.rotation.y = -ry * 2;
    root.add(l.root);
    return { root, muzzle: r.muzzle, ejectPort: r.ejectPort, flashMesh: r.flashMesh, anim: r.anim,
      alt: { muzzle: l.muzzle, flashMesh: l.flashMesh, ejectPort: l.ejectPort } };
  }

  const gltf = AssetLoader.getCached(WEAPON_FP_MODEL_KEY[id]);
  if (gltf) {
    const root = new THREE.Group();
    const anim = AssetLoader.createAnimatedFromGLTF<ViewmodelClipName>(gltf, {
      castShadow: false,
      receiveShadow: false,
      envIntensity: 1.55,
    });
    root.add(anim.root);

    const defSock = DEFAULT_SOCKETS[proceduralBase(id)];
    const muzzle = AssetLoader.findNode(anim.root, 'muzzle', 'barrel_tip') ?? new THREE.Object3D();
    if (!muzzle.parent) {
      muzzle.position.set(...defSock.muzzle);
      root.add(muzzle);
    }
    const ejectPort = AssetLoader.findNode(anim.root, 'eject', 'shell_eject') ?? new THREE.Object3D();
    if (!ejectPort.parent) {
      ejectPort.position.set(...defSock.eject);
      root.add(ejectPort);
    }

    const flashMesh = makeMuzzleFlash();
    muzzle.add(flashMesh);

    // Bare-gun GLBs (no hands/arms inside): attach the procedural gloved arms to the model's hand sockets
    const gripR = AssetLoader.findNode(anim.root, 'grip_r') ?? undefined;
    const handL = AssetLoader.findNode(anim.root, 'hand_l') ?? undefined;
    const adsSight = AssetLoader.findNode(anim.root, 'ads_sight') ?? undefined;
    const hasHands = !!AssetLoader.findNode(anim.root, 'glove', 'finger', 'forearm', 'arm_l', 'arm_r', 'hands');
    if (!hasHands) {
      const v = (o: THREE.Object3D | undefined, d: [number, number, number]): [number, number, number] =>
        o ? [o.position.x, o.position.y, o.position.z] : d;
      const cat = weaponCategory(id);
      const go = WEAPONS[id].gripOffset ?? [0, 0, 0];
      const g0 = v(gripR, cat === 'pistol' ? [0, -0.05, 0.05] : [0.005, -0.058, 0.08]);
      const gripPos: [number, number, number] = [g0[0] + go[0], g0[1] + go[1], g0[2] + go[2]];
      const arms = cat === 'pistol' ? buildPistolArms(gripPos, root)
        : cat === 'grenade' ? buildGrenadeArms()
        : cat !== 'melee' ? buildRifleArms(v(handL, [-0.01, -0.014, -0.22]), gripPos, root)
        : null;
      if (arms) {
        arms.traverse(o => { o.userData.procArm = true; });
        root.add(arms);
      }
    }
    anim.play('Idle');
    return { root, muzzle, ejectPort, flashMesh, anim, gripR, handL, adsSight };
  }

  const extra = buildExtraGun(id);
  if (extra) return extra;

  const pid = proceduralBase(id);
  const root = new THREE.Group();
  const muzzle = new THREE.Object3D();
  const ejectPort = new THREE.Object3D();
  const flashMesh = makeMuzzleFlash();
  let magMesh: THREE.Object3D | undefined;
  let slideMesh: THREE.Object3D | undefined;
  let boltMesh: THREE.Object3D | undefined;
  let knifePivot: THREE.Object3D | undefined;

  if (pid === 'ak47') {
    const bolt = box(0.016, 0.018, 0.075, matChrome, 0.024, 0.032, -0.02);
    boltMesh = bolt;
    root.add(
      box(0.048, 0.066, 0.28, matSteelDark, 0, 0.01, 0),
      box(0.044, 0.024, 0.245, matSteelBrushed, 0, 0.048, 0.01),
      bolt,
      box(0.022, 0.008, 0.018, matChrome, 0.038, 0.032, -0.04),
      box(0.042, 0.058, 0.205, matWalnut, 0, -0.006, 0.23),
      box(0.044, 0.060, 0.014, matSteelDark, 0, -0.006, 0.335),
      box(0.049, 0.046, 0.195, matWalnut, 0, 0.005, -0.22),
      box(0.044, 0.022, 0.165, matWalnut, 0, 0.040, -0.21),
      cyl(0.011, 0.012, 0.36, matSteelDark, 0, 0.018, -0.37),
      cyl(0.014, 0.014, 0.038, matSteelBrushed, 0, 0.018, -0.54),
      cyl(0.009, 0.009, 0.22, matSteelBrushed, 0, 0.044, -0.24),
      box(0.010, 0.038, 0.018, matSteelDark, 0, 0.044, -0.49),
      box(0.018, 0.014, 0.035, matSteelBrushed, 0, 0.063, -0.10),
      box(0.006, 0.024, 0.048, matSteelDark, 0, -0.036, 0.032), // trigger guard
      box(0.028, 0.088, 0.042, matWalnut, 0, -0.065, 0.085),
    );
    const mag = new THREE.Group();
    const m1 = box(0.032, 0.105, 0.056, matWalnut, 0, -0.072, -0.055);
    m1.rotation.x = 0.18;
    const m2 = box(0.030, 0.095, 0.053, matWalnut, 0, -0.148, -0.084);
    m2.rotation.x = 0.42;
    mag.add(m1, m2);
    root.add(mag);
    magMesh = mag;

    muzzle.position.set(...DEFAULT_SOCKETS.ak47.muzzle);
    ejectPort.position.set(...DEFAULT_SOCKETS.ak47.eject);
    root.add(buildRifleArms([-0.01, -0.015, -0.22], [0.005, -0.058, 0.085]));
  } else if (pid === 'm4a1s' || pid === 'm4a4') {     // m4a4 falls back to the M4 procedural rig when its GLB is missing
    root.add(
      box(0.046, 0.066, 0.27, matSteelDark, 0, 0.01, 0),
      box(0.036, 0.012, 0.37, matSteelBrushed, 0, 0.048, -0.09),
      box(0.036, 0.036, 0.078, matPolymer, 0, 0.070, 0.02),
      box(0.026, 0.022, 0.010, matLensGlass, 0, 0.070, -0.018),
      box(0.047, 0.048, 0.195, matPolymer, 0, 0.012, -0.22),
      cyl(0.020, 0.020, 0.23, matSteelDark, 0, 0.018, -0.44),
      cyl(0.021, 0.021, 0.025, matSteelBrushed, 0, 0.018, -0.34),
      box(0.038, 0.074, 0.185, matPolymer, 0, 0.0, 0.22),
      cyl(0.015, 0.015, 0.12, matSteelBrushed, 0, 0.022, 0.16),
      box(0.006, 0.022, 0.046, matSteelDark, 0, -0.034, 0.028),
      box(0.028, 0.086, 0.042, matPolymer, 0, -0.065, 0.08),
    );
    for (let i = 0; i < 8; i++) {
      root.add(box(0.038, 0.005, 0.012, matSteelDark, 0, 0.055, -0.08 - i * 0.025));
    }
    const mag = box(0.030, 0.138, 0.052, matSteelBrushed, 0, -0.086, -0.055);
    mag.rotation.x = 0.1;
    root.add(mag);
    magMesh = mag;

    muzzle.position.set(...DEFAULT_SOCKETS[pid].muzzle);
    ejectPort.position.set(...DEFAULT_SOCKETS[pid].eject);
    root.add(buildRifleArms([-0.01, -0.014, -0.22], [0.005, -0.058, 0.080]));
  } else if (pid === 'awp') {
    const bolt = cyl(0.008, 0.008, 0.05, matChrome, 0.044, 0.022, 0.055, 0);
    boltMesh = bolt;
    root.add(
      box(0.052, 0.072, 0.34, matOlivePolymer, 0, 0.005, 0.02),
      box(0.048, 0.082, 0.225, matOlivePolymer, 0, -0.005, 0.26),
      box(0.050, 0.084, 0.018, matPolymer, 0, -0.005, 0.375),
      box(0.046, 0.048, 0.225, matOlivePolymer, 0, 0.008, -0.23),
      cyl(0.014, 0.017, 0.45, matSteelBrushed, 0, 0.024, -0.45),
      box(0.034, 0.030, 0.058, matSteelDark, 0, 0.024, -0.69),
      cyl(0.006, 0.006, 0.16, matSteelDark, -0.022, -0.018, -0.36),
      cyl(0.006, 0.006, 0.16, matSteelDark, 0.022, -0.018, -0.36),
      box(0.024, 0.034, 0.022, matSteelDark, 0, 0.055, -0.08),
      box(0.024, 0.034, 0.022, matSteelDark, 0, 0.055, 0.05),
      cyl(0.022, 0.022, 0.24, matSteelDark, 0, 0.082, -0.02),
      cyl(0.012, 0.012, 0.022, matSteelBrushed, 0, 0.106, -0.01, 0),
      cyl(0.031, 0.022, 0.072, matSteelDark, 0, 0.082, -0.16),
      cyl(0.028, 0.028, 0.006, matLensGlass, 0, 0.082, -0.195),
      cyl(0.026, 0.022, 0.052, matSteelDark, 0, 0.082, 0.11),
      cyl(0.023, 0.023, 0.006, matLensGlass, 0, 0.082, 0.136),
      bolt,
    );
    const mag = box(0.034, 0.082, 0.066, matSteelDark, 0, -0.056, -0.04);
    root.add(mag);
    magMesh = mag;

    muzzle.position.set(...DEFAULT_SOCKETS.awp.muzzle);
    ejectPort.position.set(...DEFAULT_SOCKETS.awp.eject);
    root.add(buildRifleArms([-0.01, -0.016, -0.24], [0.005, -0.050, 0.105]));
  } else if (pid === 'deagle') {
    const slide = new THREE.Group();
    slide.position.set(0, 0.034, -0.04);
    slide.add(
      box(0.039, 0.044, 0.225, matChrome, 0, 0, 0),
      box(0.026, 0.010, 0.13, matSteelDark, 0, 0.023, -0.03),
      box(0.010, 0.011, 0.014, matGoldAccent, 0, 0.028, -0.095),
      box(0.024, 0.011, 0.014, matSteelDark, 0, 0.027, 0.095),
    );
    const frame = box(0.034, 0.028, 0.205, matSteelDark, 0, 0.002, -0.03);
    const tGuard = box(0.008, 0.024, 0.048, matSteelDark, 0, -0.022, -0.012);
    const grip = box(0.033, 0.108, 0.053, matPolymer, 0, -0.053, 0.045);
    grip.rotation.x = 0.22;
    root.add(slide, frame, tGuard, grip);
    slideMesh = slide;
    magMesh = grip;

    muzzle.position.set(...DEFAULT_SOCKETS.deagle.muzzle);
    ejectPort.position.set(...DEFAULT_SOCKETS.deagle.eject);
    root.add(buildPistolArms([0, -0.052, 0.045]));
  } else if (pid === 'usps') {
    const slide = new THREE.Group();
    slide.position.set(0, 0.030, -0.03);
    slide.add(
      box(0.033, 0.036, 0.19, matSteelBrushed, 0, 0, 0),
      box(0.008, 0.009, 0.012, matGoldAccent, 0, 0.022, -0.082),
      box(0.020, 0.009, 0.012, matSteelDark, 0, 0.022, 0.082),
    );
    const frame = box(0.030, 0.024, 0.18, matPolymer, 0, 0.002, -0.025);
    const tGuard = box(0.007, 0.022, 0.044, matPolymer, 0, -0.020, -0.010);
    const supp = cyl(0.0165, 0.0165, 0.175, matSteelDark, 0, 0.028, -0.21);
    const grip = box(0.028, 0.096, 0.046, matPolymer, 0, -0.048, 0.04);
    grip.rotation.x = 0.20;
    root.add(slide, frame, tGuard, supp, grip);
    slideMesh = slide;
    magMesh = grip;

    muzzle.position.set(...DEFAULT_SOCKETS.usps.muzzle);
    ejectPort.position.set(...DEFAULT_SOCKETS.usps.eject);
    root.add(buildPistolArms([0, -0.048, 0.042]));
  } else if (pid === 'knife') {
    // CS2 M9 Tactical Bayonet held naturally in the right gloved hand + off-hand guard
    const rHand = buildDetailedHand({
      side: 'right',
      wristPos: [0.022, -0.042, 0.095],
      shoulderPos: [0.24, -0.24, 0.42],
      handRot: [0.42, 0.10, -0.28],
      fingerCurl: 1.38,
    });
    const lHand = buildDetailedHand({
      side: 'left',
      wristPos: [-0.21, -0.095, 0.02],
      shoulderPos: [-0.38, -0.28, 0.36],
      handRot: [0.35, -0.45, 0.32],
      fingerCurl: 0.72, // poised open tactical parry hand
    });

    // Spin pivot placed right inside the curled right palm so fingers wrap the ribbed G10 grip
    const pivot = new THREE.Group();
    pivot.position.set(0.004, -0.022, 0.032);

    const knifePose = new THREE.Group();
    // Angled ~34° upward & slightly tilted so blade flat, fuller, serrations & edge gleam in 3/4 view
    knifePose.rotation.set(0.56, -0.14, 0.14);
    const knifeMesh = buildCS2TacticalKnifeMesh();
    // Seat ribbed handle (z = +0.01..+0.12) directly inside the curled fingers, gold ring below fist
    knifeMesh.position.set(-0.006, 0.004, -0.062);
    knifePose.add(knifeMesh);
    pivot.add(knifePose);

    root.add(rHand.group, lHand.group, pivot);
    knifePivot = pivot;
    muzzle.position.set(...DEFAULT_SOCKETS.knife.muzzle);
    ejectPort.position.set(0, 0, 0);
  } else {
    const isFrag = pid === 'frag';
    const body = cyl(0.038, 0.036, 0.102, isFrag ? matOlivePolymer : matChrome, 0, 0.01, -0.03, 0);
    const band = cyl(0.040, 0.040, 0.022, isFrag ? matGoldAccent : matLensGlass, 0, 0.02, -0.03, 0);
    const cap = cyl(0.018, 0.022, 0.028, matSteelDark, 0, 0.072, -0.03, 0);
    const spoon = box(0.012, 0.082, 0.014, matSteelBrushed, 0.038, 0.03, -0.03);
    const pin = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.003, 8, 16), matGoldAccent);
    pin.position.set(-0.025, 0.075, -0.03);
    root.add(body, band, cap, spoon, pin);

    const rHand = buildDetailedHand({
      side: 'right',
      wristPos: [0.022, -0.038, 0.055],
      shoulderPos: [0.24, -0.25, 0.42],
      handRot: [0.25, 0.15, -0.45],
      fingerCurl: 1.15,
    });
    const lHand = buildDetailedHand({
      side: 'left',
      wristPos: [-0.095, -0.045, 0.025],
      shoulderPos: [-0.34, -0.26, 0.36],
      handRot: [0.28, -0.42, 0.35],
      fingerCurl: 0.95, // ready to pull the pin!
    });
    root.add(rHand.group, lHand.group);
    muzzle.position.set(...DEFAULT_SOCKETS[pid].muzzle);
    ejectPort.position.set(0, 0, 0);
  }

  flashMesh.position.copy(muzzle.position);
  root.add(muzzle, ejectPort, flashMesh);

  return { root, muzzle, ejectPort, magMesh, slideMesh, boltMesh, knifePivot, flashMesh };
}


/**
 * Drawn-in-code guns that have no model file: machine guns, MP7, P90, SCAR-20 and the R8 revolver.
 * Each has its own silhouette (box feed, bullpup body, scope, revolver cylinder) built from the shared PBR materials.
 */
function buildExtraGun(id: WeaponId): WeaponRig | null {
  if (!['m249', 'negev', 'mp7', 'p90', 'scar20', 'r8'].includes(id)) return null;
  const root = new THREE.Group();
  const muzzle = new THREE.Object3D();
  const ejectPort = new THREE.Object3D();
  const flashMesh = makeMuzzleFlash();
  let magMesh: THREE.Object3D | undefined;
  let slideMesh: THREE.Object3D | undefined;
  let boltMesh: THREE.Object3D | undefined;
  // Aim point: the eye lines up just over this (rear sight / optic); rigs without it aim from the default pose
  const adsSight = new THREE.Object3D();
  const rails = (z0: number, n: number, y: number, w = 0.036) => {
    for (let i = 0; i < n; i++) root.add(box(w, 0.005, 0.011, matSteelDark, 0, y, z0 - i * 0.024));
  };

  if (id === 'm249') {
    root.add(
      box(0.058, 0.074, 0.30, matSteelDark, 0, 0.012, 0.0),          // receiver
      box(0.060, 0.020, 0.20, matSteelBrushed, 0, 0.058, -0.01),     // feed tray cover
      box(0.050, 0.050, 0.16, matPolymer, 0, 0.004, -0.22),          // handguard
      box(0.054, 0.016, 0.14, matSteelDark, 0, 0.040, -0.24),        // heat shield
      cyl(0.013, 0.013, 0.34, matSteelDark, 0, 0.018, -0.44),        // barrel
      cyl(0.019, 0.016, 0.05, matSteelBrushed, 0, 0.018, -0.62),     // flash hider
      box(0.010, 0.050, 0.012, matSteelDark, 0, 0.056, -0.58),       // front sight post
      box(0.010, 0.030, 0.016, matSteelBrushed, -0.036, 0.04, -0.30), // barrel carry handle (left side, clear of the sights)
      box(0.010, 0.010, 0.09, matSteelBrushed, -0.044, 0.056, -0.30),
      box(0.012, 0.018, 0.012, matSteelDark, 0, 0.078, 0.10),        // rear sight
      box(0.042, 0.064, 0.21, matPolymer, 0, -0.004, 0.24),          // stock
      box(0.046, 0.080, 0.016, matSteelDark, 0, -0.004, 0.35),       // butt plate
      box(0.006, 0.022, 0.046, matSteelDark, 0, -0.036, 0.03),       // trigger guard
      box(0.030, 0.088, 0.044, matPolymer, 0, -0.068, 0.085),        // pistol grip
    );
    const bipodL = box(0.006, 0.006, 0.16, matSteelBrushed, -0.016, -0.012, -0.47);
    const bipodR = box(0.006, 0.006, 0.16, matSteelBrushed, 0.016, -0.012, -0.47);
    root.add(bipodL, bipodR);
    rails(0.06, 6, 0.070);
    const ammoBox = new THREE.Group();
    ammoBox.add(
      box(0.064, 0.090, 0.104, matOlivePolymer, -0.012, -0.082, -0.05),
      box(0.066, 0.010, 0.106, matSteelDark, -0.012, -0.036, -0.05),
      box(0.020, 0.030, 0.050, matGoldAccent, -0.052, 0.012, -0.05),   // belt links into the feed
    );
    root.add(ammoBox);
    magMesh = ammoBox;
    muzzle.position.set(0, 0.018, -0.65);
    adsSight.position.set(0, 0.088, 0.10);
    ejectPort.position.set(0.034, 0.002, -0.02);
    root.add(buildRifleArms([-0.012, -0.022, -0.22], [0.005, -0.06, 0.085]));
  } else if (id === 'negev') {
    root.add(
      box(0.054, 0.070, 0.27, matSteelDark, 0, 0.012, 0.0),
      box(0.056, 0.022, 0.18, matSteelBrushed, 0, 0.056, 0.0),
      cyl(0.024, 0.024, 0.20, matSteelDark, 0, 0.016, -0.23),          // perforated barrel jacket
      cyl(0.012, 0.012, 0.22, matSteelBrushed, 0, 0.016, -0.42),
      cyl(0.018, 0.018, 0.05, matSteelDark, 0, 0.016, -0.55),
      box(0.010, 0.040, 0.020, matSteelDark, -0.034, 0.040, -0.10),    // side carry handle
      box(0.010, 0.010, 0.12, matSteelDark, -0.040, 0.060, -0.05),
      box(0.012, 0.018, 0.012, matSteelDark, 0, 0.076, 0.08),          // rear sight
      box(0.010, 0.040, 0.012, matSteelDark, 0, 0.060, -0.52),          // front sight post
      box(0.020, 0.090, 0.026, matPolymer, 0, -0.058, -0.20),          // vertical foregrip
      box(0.014, 0.014, 0.20, matSteelBrushed, 0, 0.020, 0.21),        // skeleton stock tube
      box(0.014, 0.014, 0.18, matSteelBrushed, 0, -0.030, 0.22),
      box(0.040, 0.090, 0.020, matPolymer, 0, -0.004, 0.32),
      box(0.006, 0.022, 0.046, matSteelDark, 0, -0.036, 0.03),
      box(0.030, 0.088, 0.044, matPolymer, 0, -0.068, 0.085),
    );
    for (let i = 0; i < 6; i++) root.add(box(0.050, 0.006, 0.006, matSteelBrushed, 0, 0.040, -0.15 - i * 0.03));
    const drum = new THREE.Group();
    drum.add(
      box(0.058, 0.080, 0.12, matSteelDark, -0.004, -0.076, -0.04),
      box(0.060, 0.012, 0.12, matOlivePolymer, -0.004, -0.112, -0.04),
    );
    root.add(drum);
    magMesh = drum;
    muzzle.position.set(0, 0.016, -0.58);
    adsSight.position.set(0, 0.086, 0.08);
    ejectPort.position.set(0.032, 0.004, -0.02);
    root.add(buildRifleArms([-0.01, -0.09, -0.20], [0.005, -0.06, 0.085]));
  } else if (id === 'mp7') {
    root.add(
      box(0.040, 0.058, 0.20, matPolymer, 0, 0.012, -0.02),
      box(0.034, 0.010, 0.16, matSteelDark, 0, 0.046, -0.03),
      cyl(0.011, 0.011, 0.10, matSteelDark, 0, 0.020, -0.17),
      cyl(0.016, 0.014, 0.034, matSteelBrushed, 0, 0.020, -0.23),
      box(0.020, 0.070, 0.026, matPolymer, 0, -0.040, -0.10),          // folding foregrip
      box(0.030, 0.030, 0.050, matSteelDark, 0, 0.068, 0.0),           // small red-dot
      box(0.022, 0.018, 0.006, matLensGlass, 0, 0.070, -0.026),
      box(0.010, 0.010, 0.16, matSteelBrushed, -0.014, 0.010, 0.15),   // telescopic stock rods
      box(0.010, 0.010, 0.16, matSteelBrushed, 0.014, 0.010, 0.15),
      box(0.040, 0.060, 0.018, matPolymer, 0, 0.006, 0.23),
      box(0.006, 0.020, 0.040, matPolymer, 0, -0.030, 0.035),
    );
    rails(0.03, 5, 0.052, 0.03);
    const grip = new THREE.Group();
    grip.add(
      box(0.030, 0.10, 0.042, matPolymer, 0, -0.064, 0.07),
      box(0.026, 0.050, 0.036, matSteelDark, 0, -0.130, 0.076),        // mag poking out of the grip
    );
    grip.rotation.x = 0.12;
    root.add(grip);
    magMesh = grip;
    muzzle.position.set(0, 0.020, -0.25);
    ejectPort.position.set(0.024, 0.02, -0.01);
    root.add(buildRifleArms([-0.006, -0.068, -0.10], [0.004, -0.056, 0.072]));
  } else if (id === 'p90') {
    const body = box(0.052, 0.086, 0.40, matPolymer, 0, -0.008, 0.02);
    root.add(
      body,
      box(0.046, 0.030, 0.10, matPolymer, 0, -0.050, -0.14),            // front hand stop
      cyl(0.011, 0.011, 0.07, matSteelDark, 0, 0.010, -0.22),
      cyl(0.015, 0.013, 0.03, matSteelBrushed, 0, 0.010, -0.26),
      box(0.034, 0.040, 0.09, matSteelDark, 0, 0.074, -0.02),           // integrated sight
      box(0.026, 0.024, 0.006, matLensGlass, 0, 0.078, -0.068),
      box(0.040, 0.010, 0.10, matPolymer, 0, -0.096, 0.16),             // thumbhole bottom
      box(0.006, 0.020, 0.040, matSteelDark, 0, -0.060, 0.03),
    );
    const mag = box(0.040, 0.022, 0.30, matLensGlass, 0, 0.046, 0.04); // translucent top magazine
    root.add(mag);
    magMesh = mag;
    muzzle.position.set(0, 0.010, -0.28);
    ejectPort.position.set(0, -0.06, 0.10);
    root.add(buildRifleArms([-0.004, -0.05, -0.15], [0.004, -0.064, 0.07]));
  } else if (id === 'scar20') {
    const bolt = box(0.014, 0.016, 0.06, matChrome, 0.028, 0.03, -0.01);
    boltMesh = bolt;
    root.add(
      box(0.050, 0.068, 0.28, matOlivePolymer, 0, 0.010, 0.0),
      box(0.040, 0.012, 0.38, matSteelDark, 0, 0.050, -0.08),
      box(0.050, 0.050, 0.20, matOlivePolymer, 0, 0.010, -0.23),
      cyl(0.014, 0.014, 0.34, matSteelDark, 0, 0.018, -0.48),
      cyl(0.020, 0.018, 0.05, matSteelBrushed, 0, 0.018, -0.66),
      box(0.044, 0.070, 0.22, matOlivePolymer, 0, -0.004, 0.25),
      box(0.040, 0.030, 0.08, matPolymer, 0, 0.040, 0.24),               // cheek rest
      box(0.006, 0.022, 0.046, matSteelDark, 0, -0.034, 0.03),
      box(0.028, 0.088, 0.044, matPolymer, 0, -0.066, 0.085),
      bolt,
      // scope
      cyl(0.020, 0.020, 0.20, matSteelDark, 0, 0.092, -0.02),
      cyl(0.026, 0.020, 0.05, matSteelDark, 0, 0.092, -0.14),
      cyl(0.024, 0.020, 0.04, matSteelDark, 0, 0.092, 0.10),
      cyl(0.022, 0.022, 0.004, matLensGlass, 0, 0.092, -0.166),
      box(0.020, 0.030, 0.020, matSteelBrushed, 0, 0.066, -0.06),
      box(0.020, 0.030, 0.020, matSteelBrushed, 0, 0.066, 0.04),
    );
    const mag = box(0.032, 0.096, 0.060, matSteelDark, 0, -0.07, -0.06);
    mag.rotation.x = 0.06;
    root.add(mag);
    magMesh = mag;
    muzzle.position.set(0, 0.018, -0.69);
    ejectPort.position.set(0.034, 0.03, -0.01);
    root.add(buildRifleArms([-0.01, -0.016, -0.23], [0.005, -0.058, 0.09]));
  } else {
    // R8 revolver
    const hammer = box(0.010, 0.022, 0.016, matSteelDark, 0, 0.050, 0.035);
    slideMesh = hammer;
    const cylinder = new THREE.Group();
    cylinder.position.set(0, 0.026, -0.012);
    cylinder.add(cyl(0.026, 0.026, 0.048, matSteelBrushed, 0, 0, 0));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      cylinder.add(cyl(0.004, 0.004, 0.05, matSteelDark, Math.cos(a) * 0.017, Math.sin(a) * 0.017, 0));
    }
    root.add(
      box(0.030, 0.050, 0.11, matSteelDark, 0, 0.022, -0.005),           // frame
      cyl(0.010, 0.010, 0.16, matSteelBrushed, 0, 0.034, -0.13),         // barrel
      box(0.020, 0.016, 0.16, matSteelDark, 0, 0.046, -0.13),            // barrel rib
      box(0.006, 0.014, 0.010, matSteelDark, 0, 0.060, -0.20),
      box(0.006, 0.020, 0.040, matSteelDark, 0, -0.014, 0.01),
      hammer, cylinder,
    );
    const grip = box(0.030, 0.096, 0.046, matWalnut, 0, -0.044, 0.05);
    grip.rotation.x = 0.32;
    root.add(grip);
    magMesh = cylinder;
    muzzle.position.set(0, 0.034, -0.215);
    adsSight.position.set(0, 0.062, 0.03);
    ejectPort.position.set(0, 0, 0);
    root.add(buildPistolArms([0, -0.05, 0.05]));
  }

  flashMesh.position.copy(muzzle.position);
  root.add(muzzle, ejectPort, flashMesh);
  const hasSight = id === 'm249' || id === 'negev' || id === 'r8';
  if (hasSight) root.add(adsSight);
  return { root, muzzle, ejectPort, magMesh, slideMesh, boltMesh, flashMesh, adsSight: hasSight ? adsSight : undefined };
}

/** Swaps the knife for two bare zombie hands with claws, and back. */
export function showClaws(rig: WeaponRig | undefined, on: boolean) {
  if (!rig) return;
  let claws = rig.root.getObjectByName('claws');
  if (on && !claws) {
    claws = new THREE.Group(); claws.name = 'claws';
    const skin = new THREE.MeshStandardMaterial({ color: 0x6f9a52, roughness: 0.75 }), rag = new THREE.MeshStandardMaterial({ color: 0x4a4334, roughness: 1 }), nail = new THREE.MeshStandardMaterial({ color: 0x2a2418, roughness: 0.4 });
    for (const side of ['right', 'left'] as const) {
      const k = side === 'right' ? 1 : -1;
      const h = buildDetailedHand({ side, wristPos: [k * 0.13 - 0.03, -0.075, k > 0 ? -0.02 : 0.03], shoulderPos: [k * 0.3, -0.32, 0.42], handRot: [0.55, k * 0.22, k * -0.2], fingerCurl: 0.5 }).group;
      h.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.material = m.material === matSleeve || m.material === matSleeveCuff ? rag : skin; });
      // A claw on the last joint of every finger
      const tips: THREE.Mesh[] = [];
      h.traverse(o => { const g = (o as THREE.Mesh).geometry as THREE.BoxGeometry | undefined, p = g?.parameters; if (p && Math.abs((p.width ?? 0) - 0.0115) < 1e-6) tips.push(o as THREE.Mesh); });
      for (const t of tips) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.0055, 0.03, 7), nail), d = (t.geometry as THREE.BoxGeometry).parameters.depth; c.rotation.x = -Math.PI / 2 - 0.25; c.position.set(0, -0.002, -d / 2 - 0.011); t.add(c); }
      claws.add(h);
    }
    rig.root.add(claws);
  }
  for (const o of rig.root.children) if (o !== rig.flashMesh && o !== rig.muzzle && o !== rig.ejectPort) o.visible = (o === claws) === on;
}
