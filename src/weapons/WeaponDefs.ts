export type WeaponId = 'ak47' | 'm4a4' | 'm4a1s' | 'awp' | 'deagle' | 'usps' | 'knife' | 'frag' | 'flash';
export type WeaponSlot = 1 | 2 | 3 | 4;

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  slot: WeaponSlot;
  price: number;
  damage: number;
  heavyDamage?: number;
  headshotMult: number;
  armorPen: number;
  rpm: number;
  auto: boolean;
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  moveSpeed: number;
  baseSpread: number;
  moveSpread: number;
  noscopeSpread?: number;
  scopeZoom?: number; // 1 = none, 2.4 = 2x sniper scope
  silenced?: boolean;
  melee?: boolean;
  grenade?: 'frag' | 'flash';
  killReward: number;
  /** Spray recoil table: [yawDeg, pitchDeg] per shot in burst. */
  recoilPattern: [number, number][];
  /** Viewmodel resting offset [x, y, z] in view-camera space (raised & clear of HUD). */
  viewOffset: [number, number, number];
  /** Viewmodel resting Euler angle [rx, ry, rz] pointing naturally toward crosshair. */
  viewRot: [number, number, number];
  /** Optional aim-down-sights pose [x, y, z] in view-camera space (sight line on the screen centre). */
  adsOffset?: [number, number, number];
  /** Optional ADS Euler [rx, ry, rz]. Defaults to [0, 0, 0] when adsOffset is set. */
  adsRot?: [number, number, number];
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  ak47: {
    id: 'ak47', name: 'AK-47', shortName: 'AK-47', slot: 1, price: 2700,
    damage: 36, headshotMult: 4.0, armorPen: 0.78,
    rpm: 600, auto: true, magSize: 30, reserveMax: 90, reloadTime: 2.35,
    moveSpeed: 0.88, baseSpread: 0.005, moveSpread: 0.048, killReward: 300,
    recoilPattern: [
      [0.0, 0.9], [0.1, 1.3], [-0.15, 1.6], [0.2, 1.8], [0.45, 1.6],
      [0.7, 1.2], [0.95, 0.9], [0.85, 0.6], [0.3, 0.4], [-0.55, 0.35],
      [-0.95, 0.25], [-1.1, 0.2], [-0.85, 0.15], [-0.25, 0.2], [0.6, 0.25],
    ],
    viewOffset: [0.155, -0.126, -0.39],
    viewRot: [0.02, 0.065, 0],
  },
  m4a4: {
    id: 'm4a4', name: 'M4A4', shortName: 'M4A4', slot: 1, price: 3100,
    damage: 33, headshotMult: 4.0, armorPen: 0.70,
    rpm: 666, auto: true, magSize: 30, reserveMax: 90, reloadTime: 3.07,
    moveSpeed: 0.90, baseSpread: 0.0045, moveSpread: 0.044, killReward: 300,
    recoilPattern: [
      [0.0, 0.75], [0.05, 1.1], [-0.12, 1.35], [0.18, 1.45], [0.4, 1.25],
      [0.62, 0.95], [0.5, 0.6], [-0.25, 0.45], [-0.7, 0.3], [-0.65, 0.25],
      [0.15, 0.25], [0.6, 0.25], [0.35, 0.2], [-0.3, 0.2],
    ],
    // m4a4_fp.glb origin = right-hand grip line; hip pose matches the other rifles
    viewOffset: [0.150, -0.112, -0.36],
    viewRot: [0.02, 0.065, 0],
    // ADS: rear iron sight (socket ADS_Sight at y=0.097, z=0.02) on the camera axis, ~0.22 m from the eye
    adsOffset: [0, -0.097, -0.24],
    adsRot: [0, 0, 0],
  },
  m4a1s: {
    id: 'm4a1s', name: 'M4A1-S', shortName: 'M4A1-S', slot: 1, price: 2900,
    damage: 38, headshotMult: 3.3, armorPen: 0.70,
    rpm: 600, auto: true, magSize: 20, reserveMax: 80, reloadTime: 2.2,
    moveSpeed: 0.92, baseSpread: 0.004, moveSpread: 0.04, silenced: true, killReward: 300,
    recoilPattern: [
      [0.0, 0.65], [0.05, 0.95], [-0.1, 1.15], [0.15, 1.2], [0.35, 1.0],
      [0.5, 0.75], [0.4, 0.45], [-0.2, 0.35], [-0.55, 0.25], [-0.5, 0.2],
      [0.1, 0.2], [0.45, 0.2],
    ],
    viewOffset: [0.155, -0.124, -0.39],
    viewRot: [0.02, 0.065, 0],
  },
  awp: {
    id: 'awp', name: 'AWP', shortName: 'AWP', slot: 1, price: 4750,
    damage: 115, headshotMult: 4.0, armorPen: 0.98,
    rpm: 41, auto: false, magSize: 5, reserveMax: 30, reloadTime: 3.1,
    moveSpeed: 0.80, baseSpread: 0.0008, noscopeSpread: 0.068, moveSpread: 0.085,
    scopeZoom: 2.4, killReward: 100,
    recoilPattern: [[0, 4.2]],
    viewOffset: [0.162, -0.130, -0.41],
    viewRot: [0.02, 0.06, 0],
  },
  deagle: {
    id: 'deagle', name: 'Desert Eagle', shortName: 'DEAGLE', slot: 2, price: 700,
    damage: 56, headshotMult: 4.0, armorPen: 0.93,
    rpm: 267, auto: false, magSize: 7, reserveMax: 35, reloadTime: 2.0,
    moveSpeed: 0.95, baseSpread: 0.005, moveSpread: 0.055, killReward: 300,
    recoilPattern: [[0, 2.5], [0.25, 2.7], [-0.3, 2.8], [0.4, 2.6]],
    viewOffset: [0.152, -0.128, -0.34],
    viewRot: [0.02, 0.065, 0],
  },
  usps: {
    id: 'usps', name: 'USP-S', shortName: 'USP-S', slot: 2, price: 200,
    damage: 35, headshotMult: 4.0, armorPen: 0.52,
    rpm: 352, auto: false, magSize: 12, reserveMax: 36, reloadTime: 1.85,
    moveSpeed: 0.98, baseSpread: 0.004, moveSpread: 0.028, silenced: true, killReward: 300,
    recoilPattern: [[0, 0.95], [0.1, 1.1], [-0.1, 1.2], [0.15, 1.1]],
    viewOffset: [0.152, -0.128, -0.34],
    viewRot: [0.02, 0.065, 0],
  },
  knife: {
    id: 'knife', name: 'M9 Bayonet', shortName: 'M9 KNIFE', slot: 3, price: 0,
    damage: 45, heavyDamage: 95, headshotMult: 2.0, armorPen: 0.88,
    rpm: 165, auto: false, magSize: 0, reserveMax: 0, reloadTime: 0,
    moveSpeed: 1.15, baseSpread: 0, moveSpread: 0, melee: true, killReward: 1500,
    recoilPattern: [[0, 0]],
    viewOffset: [0.175, -0.132, -0.33],
    viewRot: [0.12, 0.22, -0.06],
  },
  frag: {
    id: 'frag', name: 'HE Grenade', shortName: 'HE FRAG', slot: 4, price: 300,
    damage: 98, headshotMult: 1, armorPen: 0.65,
    rpm: 60, auto: false, magSize: 1, reserveMax: 0, reloadTime: 0,
    moveSpeed: 1.05, baseSpread: 0, moveSpread: 0, grenade: 'frag', killReward: 300,
    recoilPattern: [[0, 0]],
    viewOffset: [0.17, -0.138, -0.33],
    viewRot: [0.04, 0.08, 0],
  },
  flash: {
    id: 'flash', name: 'Flashbang', shortName: 'FLASH', slot: 4, price: 200,
    damage: 0, headshotMult: 1, armorPen: 0,
    rpm: 60, auto: false, magSize: 1, reserveMax: 0, reloadTime: 0,
    moveSpeed: 1.05, baseSpread: 0, moveSpread: 0, grenade: 'flash', killReward: 0,
    recoilPattern: [[0, 0]],
    viewOffset: [0.17, -0.138, -0.33],
    viewRot: [0.04, 0.08, 0],
  },
};

export const WEAPON_LIST: WeaponId[] = ['ak47', 'm4a4', 'm4a1s', 'awp', 'deagle', 'usps', 'knife', 'frag', 'flash'];
