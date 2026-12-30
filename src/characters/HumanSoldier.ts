import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AssetLoader } from '../engine/AssetLoader';
import { Settings } from '../engine/Settings';
import { agentFor } from './BlockySoldier';
import { makeMuzzleFlashGroup, registerHumanBuilder, buildThirdPersonRifle, type HitZone, type SoldierBody, type SoldierJoints } from './ProceduralSoldier';

/**
 * Realistic soldiers: an anatomical human body (CC0 MakeHuman data, baked by `tools/realism/build_soldier.py`)
 * already posed with both hands on the rifle, dressed from separate clothing and gear pieces.
 * Every piece of one agent is merged by material, so a full soldier costs only a handful of draw calls.
 */

const JOINTS = ['pelvis', 'torso', 'headPivot', 'leftShoulder', 'leftElbow', 'rightShoulder', 'rightElbow', 'leftHip', 'leftKnee', 'rightHip', 'rightKnee'] as const;
type J = (typeof JOINTS)[number];
interface Rig { joints: Record<J, [number, number, number]>; gun: [number, number, number] }

type Mat = 'skin' | 'cloth' | 'gear' | 'hard' | 'shiny' | 'hair';
/** Which material each piece uses. */
const PIECE_MAT: Record<string, Mat> = {
  head: 'skin', head_eyes: 'skin', eyes: 'skin', outfit: 'cloth', hair_short02: 'hair',
  vest: 'gear', pouches: 'gear', backpack: 'gear', belt: 'gear', holster: 'gear',
  glasses: 'shiny', mask_lens: 'shiny', visor: 'shiny',
};

type Look = { skin: string; cloth: string; parts: Record<string, number> };
const CT = 0x2f7fe0, TR = 0xc8322a;
const base = (gear: number, pouch: number, boots: number, gloves: number, band: number) => ({
  eyes: 0xffffff, outfit: 0xffffff, boots, gloves, vest: gear, pouches: pouch, belt: gear, holster: 0x1c1d1f, armband: band, patch: band,
});

const LOOKS: Record<'ct' | 't', Look[]> = {
  ct: [
    { skin: 'skin0', cloth: 'navy', parts: { ...base(0x2b3444, 0x354052, 0x1b1c1e, 0x1d2126, CT), head: 0xeedccb, helmet: 0x2c3646, helmet_kit: 0x17191c, headset: 0x202327, radio: 0x15171a, kneepads: 0x191b1f, glasses: 0x0d1014 } },
    { skin: 'skin1', cloth: 'black', parts: { ...base(0x1d1f23, 0x25282d, 0x141517, 0x16181b, CT), head_eyes: 0xe2cdb9, balaclava: 0x17181b, helmet: 0x1b1e23, helmet_kit: 0x101114, visor: 0x2a3642, shoulderpads: 0x1f2227, kneepads: 0x141518, radio: 0x101114 } },
    { skin: 'skin0_hair', cloth: 'woodland', parts: { ...base(0x454c36, 0x51583f, 0x2b261e, 0x2c3024, CT), head: 0xf0dfcf, cap: 0x535b40, boonie_brim: 0x535b40, headset: 0x23271e, radio: 0x15171a } },
    { skin: 'skin3_hair', cloth: 'navy', parts: { ...base(0x3a4659, 0x465267, 0x1b1c1e, 0x31506a, CT), head: 0xeedccb, cap: 0xd9dee3, cap_brim: 0xd9dee3, patch: 0xe9edf0, patch_cross: 0xc62828, backpack: 0x39465a, radio: 0x15171a, glasses: 0x11161c } },
    { skin: 'skin1', cloth: 'grey', parts: { ...base(0x3c4046, 0x4a4f56, 0x1d1e20, 0x24272b, CT), head: 0xeedccb, helmet: 0x4a5058, helmet_kit: 0x1b1d20, nvg: 0x141619, gasmask: 0x1d1f22, mask_lens: 0x27323a, kneepads: 0x222428, radio: 0x15171a } },
    { skin: 'skin2_hair', cloth: 'black', parts: { ...base(0x1c242d, 0x232d38, 0x121314, 0x14181c, CT), head: 0xeedccb, beanie: 0x18222d, headset: 0x14171a, radio: 0x101114, scarf: 0x1e2a36 } },
  ],
  t: [
    { skin: 'skin0', cloth: 'brown', parts: { ...base(0x5b4a35, 0x695740, 0x2a2018, 0x2a221a, TR), head_eyes: 0xe2cdb9, balaclava: 0x26211d, radio: 0x15171a } },
    { skin: 'skin1_hair', cloth: 'desert', parts: { ...base(0x6f5c40, 0x7d694a, 0x5a4327, 0x4a3a28, TR), head: 0xe9cdb2, wrap: 0xb7a27c, scarf: 0xb7a27c, glasses: 0x14100c } },
    { skin: 'skin0_hair', cloth: 'black', parts: { ...base(0x2a2320, 0x352c27, 0x181513, 0x1a1614, TR), head: 0xeedccb, hair_short02: 0x8a2018, glasses: 0x100c0a } },
    { skin: 'skin3_hair', cloth: 'woodland', parts: { ...base(0x4c4a30, 0x5b5839, 0x3a2c1c, 0x2e2a1c, TR), head: 0xeedccb, bandana: 0xa3231f, scarf: 0x4b4a33 } },
    { skin: 'skin1', cloth: 'brown', parts: { ...base(0x3a3024, 0x463a2b, 0x1d1813, 0x211b15, TR), head_eyes: 0xe2cdb9, balaclava: 0x1d1916, gasmask: 0x211d19, mask_lens: 0x3a2a18, helmet: 0x3f3629, helmet_kit: 0x1b1714, shoulderpads: 0x41372a, kneepads: 0x1d1813, radio: 0x15171a } },
    { skin: 'skin2_hair', cloth: 'tan', parts: { ...base(0x4d3f2c, 0x5d4d37, 0x2a2018, 0x241e17, TR), head: 0xeedccb, cap: 0x2b2722, cap_brim_back: 0x2b2722, headset: 0x1c1b19, backpack: 0x5a4a34, glasses: 0x100e0c } },
  ],
};

// ---------- Shared resources ----------
const texLoader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
function tex(name: string, srgb: boolean, repeat = false) {
  let t = texCache.get(name);
  if (!t) {
    t = texLoader.load(`./models/soldier/${name}.webp`, done, undefined, done);
    pending++;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    texCache.set(name, t);
  }
  return t;
}

let pending = 0;
let onIdle: (() => void)[] = [];
function done() { if (--pending <= 0) { onIdle.forEach(f => f()); onIdle = []; } }

/** Loads every agent's textures up front, so soldiers and agent pictures never appear unpainted. */
export function preloadSoldierTextures(): Promise<void> {
  for (const look of [...LOOKS.ct, ...LOOKS.t]) for (const k of ['skin', 'cloth', 'gear', 'hair'] as const) material(k, look);
  return new Promise(res => (pending > 0 ? onIdle.push(res) : res()));
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function material(kind: Mat, look: Look): THREE.MeshStandardMaterial {
  const key = kind === 'skin' ? look.skin : kind === 'cloth' ? `cloth_${look.cloth}` : kind;
  let m = matCache.get(key);
  if (m) return m;
  const detail = Settings.data.quality !== 'low';
  switch (kind) {
    case 'skin': m = new THREE.MeshStandardMaterial({ map: tex(key, true), roughness: 0.58 }); break;
    case 'cloth': m = new THREE.MeshStandardMaterial({ map: tex(key, true), normalMap: detail ? tex('cloth_normal', false) : null, roughness: 0.94, envMapIntensity: 0.8 }); break;
    case 'gear': m = new THREE.MeshStandardMaterial({ map: tex('gear', false, true), normalMap: detail ? tex('gear_normal', false, true) : null, roughness: 0.86, envMapIntensity: 0.85 }); break;
    case 'hard': m = new THREE.MeshStandardMaterial({ roughness: 0.74, metalness: 0.02 }); break;
    case 'shiny': m = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.55, envMapIntensity: 1.3 }); break;
    default: m = new THREE.MeshStandardMaterial({ map: tex('hair_short02', true), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 });
  }
  m.vertexColors = true;
  m.name = kind;
  matCache.set(key, m);
  return m;
}

/** Copies one piece into plain float attributes, painted with its colour, so pieces can merge. */
function piece(src: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = src.attributes.position.count;
  g.setAttribute('position', src.attributes.position);
  const nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), sn = src.attributes.normal, su = src.attributes.uv;
  for (let i = 0; i < n; i++) { nor[i * 3] = sn.getX(i); nor[i * 3 + 1] = sn.getY(i); nor[i * 3 + 2] = sn.getZ(i); uv[i * 2] = su.getX(i); uv[i * 2 + 1] = su.getY(i); }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', src.attributes.skinIndex);
  g.setAttribute('skinWeight', src.attributes.skinWeight);
  const c = new THREE.Color(color), col = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r * 255; col[i * 3 + 1] = c.g * 255; col[i * 3 + 2] = c.b * 255; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  g.setIndex(src.index);
  return g;
}

const bodyCache = new Map<string, { kind: Mat; geo: THREE.BufferGeometry }[]>();
function agentGeometry(id: string, look: Look, lod: boolean): { kind: Mat; geo: THREE.BufferGeometry }[] {
  if (lod) id += '__lod';
  const hit = bodyCache.get(id);
  if (hit) return hit;
  const scene = AssetLoader.getCached('soldier_human')!.scene;
  const groups = new Map<Mat, THREE.BufferGeometry[]>();
  for (const [name, color] of Object.entries(look.parts)) {
    const src = scene.getObjectByName(lod ? `${name}__lod` : name) as THREE.Mesh | undefined;
    if (!src?.isMesh) { console.warn('[HumanSoldier] missing piece', name); continue; }
    const kind = PIECE_MAT[name] ?? 'hard';
    if (!groups.has(kind)) groups.set(kind, []);
    groups.get(kind)!.push(piece(src.geometry, color));
  }
  const sphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
  const out = [...groups].map(([kind, list]) => {
    const geo = mergeGeometries(list)!;
    geo.boundingSphere = sphere;
    return { kind, geo };
  });
  bodyCache.set(id, out);
  return out;
}

/** The player's own AK-47 / M4A1-S models, simplified for other soldiers' hands. */
function buildRifle(team: 'ct' | 't') {
  const gltf = AssetLoader.getCached(team === 'ct' ? 'm4a1s_tp' : 'ak47_tp');
  if (!gltf) return buildThirdPersonRifle(team);
  const group = new THREE.Group();
  const gun = gltf.scene.clone();
  gun.rotation.y = Math.PI;                         // weapon files point down -Z, soldiers face +Z
  group.add(gun);
  gun.updateMatrixWorld(true);
  const muzzle = new THREE.Object3D();
  gun.getObjectByName('Muzzle')?.getWorldPosition(muzzle.position);
  const flash = makeMuzzleFlashGroup();
  muzzle.add(flash);
  group.add(muzzle);
  return { group, muzzle, flash };
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });

function buildHumanBody(team: 'ct' | 't', variant: number, root: THREE.Group, tagHit: (m: THREE.Mesh, z: HitZone) => THREE.Mesh): SoldierBody {
  const gltf = AssetLoader.getCached('soldier_human')!;
  const rig = gltf.scene.userData as unknown as Rig;
  const agent = agentFor(team, variant);
  const index = variant >= 1000 ? (variant - 1000) % 6 : Math.abs(variant) % 6;
  const look = LOOKS[team][index];

  // Joint groups at the baked rest pose (all rotations zero = rifle held ready)
  const rest = rig.joints, g = {} as Record<J, THREE.Group>;
  for (const j of JOINTS) g[j] = new THREE.Group();
  const link = (c: J, p: J) => { g[c].position.set(rest[c][0] - rest[p][0], rest[c][1] - rest[p][1], rest[c][2] - rest[p][2]); g[p].add(g[c]); };
  g.pelvis.position.set(...rest.pelvis);
  root.add(g.pelvis);
  link('torso', 'pelvis'); link('headPivot', 'torso');
  link('leftShoulder', 'torso'); link('leftElbow', 'leftShoulder'); link('rightShoulder', 'torso'); link('rightElbow', 'rightShoulder');
  link('leftHip', 'pelvis'); link('leftKnee', 'leftHip'); link('rightHip', 'pelvis'); link('rightKnee', 'rightHip');

  const skeleton = new THREE.Skeleton(
    JOINTS.map(j => g[j] as unknown as THREE.Bone),
    JOINTS.map(j => new THREE.Matrix4().makeTranslation(-rest[j][0], -rest[j][1], -rest[j][2])),
  );
  const I = new THREE.Matrix4();
  const body = new THREE.LOD();
  root.add(body);
  for (const far of [false, true]) {
    const level = new THREE.Group();
    body.addLevel(level, far ? 13 : 0, 0.08);
    for (const { kind, geo } of agentGeometry(`${team}_${agent.id}`, look, far)) {
    const m = new THREE.SkinnedMesh(geo, material(kind, look));
    m.bind(skeleton, I);
    m.boundingSphere = geo.boundingSphere;
    m.castShadow = kind !== 'shiny' && kind !== 'hair' && kind !== 'skin';
    m.receiveShadow = true;
    level.add(m);
    }
  }

  // Invisible hit boxes that follow the joints
  const hit = (j: J, zone: HitZone, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = tagHit(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat), zone);
    m.castShadow = m.receiveShadow = false;
    m.position.set(x, y, z);
    g[j].add(m);
    return m;
  };
  hit('headPivot', 'head', 0.20, 0.27, 0.25, 0, 0.115, 0.055);
  hit('torso', 'body', 0.38, 0.50, 0.29, 0, 0.27, 0.01);
  hit('pelvis', 'body', 0.35, 0.22, 0.25, 0, -0.03, 0.01);
  const limb = (a: J, b: [number, number, number], r: number) => {
    const A = new THREE.Vector3(...rest[a]), D = new THREE.Vector3(...b).sub(A);
    const m = hit(a, 'limb', r, D.length() + r * 0.5, r, D.x / 2, D.y / 2, D.z / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize());
  };
  const [gx, gy, gz] = rig.gun;
  limb('leftShoulder', rest.leftElbow, 0.12); limb('leftElbow', [gx, gy, gz + 0.13], 0.1);
  limb('rightShoulder', rest.rightElbow, 0.12); limb('rightElbow', [gx, gy - 0.05, gz - 0.07], 0.1);
  for (const s of ['left', 'right'] as const) {
    const k = rest[`${s}Knee`];
    limb(`${s}Hip`, k, 0.17);
    limb(`${s}Knee`, [k[0] * 1.12, 0.05, k[2] + 0.02], 0.15);
  }

  const weaponPivot = new THREE.Group();
  const weaponRest: [number, number, number] = [gx - rest.torso[0], gy - rest.torso[1], gz - rest.torso[2]];
  const rifleObj = buildRifle(team);
  weaponPivot.add(rifleObj.group);
  g.torso.add(weaponPivot);

  const lS = g.leftShoulder.position.clone(), rS = g.rightShoulder.position.clone();
  // The hands are baked onto the rifle: shoulders, arms and gun kick back together
  const applyWeaponStance = (recoil: number, breath: number) => {
    const dy = breath * 0.004, dz = -recoil * 0.035;
    weaponPivot.position.set(weaponRest[0], weaponRest[1] + dy, weaponRest[2] + dz);
    weaponPivot.rotation.set(0, 0, 0);
    g.leftShoulder.position.set(lS.x, lS.y + dy, lS.z + dz);
    g.rightShoulder.position.set(rS.x, rS.y + dy, rS.z + dz);
    for (const j of ['leftShoulder', 'leftElbow', 'rightShoulder', 'rightElbow'] as const) g[j].rotation.set(0, 0, 0);
  };
  applyWeaponStance(0, 0);

  const joints: SoldierJoints = { ...g, weaponPivot };
  return {
    joints, rifleObj, weaponRest, applyWeaponStance, pelvisY: rest.pelvis[1],
    leftLeg: { hip: g.leftHip, knee: g.leftKnee }, rightLeg: { hip: g.rightHip, knee: g.rightKnee },
  };
}

registerHumanBuilder(buildHumanBody);
