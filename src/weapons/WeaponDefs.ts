export type WeaponId =
  | 'ak47' | 'm4a4' | 'm4a1s' | 'galil' | 'famas' | 'sg553' | 'aug'
  | 'awp' | 'ssg08' | 'g3sg1'
  | 'mp9' | 'mac10' | 'ump45' | 'mp5sd' | 'bizon'
  | 'nova' | 'xm1014' | 'mag7' | 'sawedoff'
  | 'm249' | 'negev' | 'mp7' | 'p90' | 'scar20' | 'r8'
  | 'deagle' | 'usps' | 'dualies' | 'glock' | 'p2000' | 'p250' | 'fiveseven' | 'cz75' | 'tec9'
  | 'knife' | 'zeus' | 'frag' | 'flash' | 'smoke';
export type WeaponCategory = 'rifle' | 'sniper' | 'smg' | 'shotgun' | 'lmg' | 'pistol' | 'melee' | 'grenade';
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
  grenade?: 'frag' | 'flash' | 'smoke';
  /** Buy-menu / loadout category (defaults from slot when omitted). */
  category?: WeaponCategory;
  /** Shotguns: pellets per shot (each pellet deals `damage`, spread by `baseSpread`). */
  pellets?: number;
  /** Max effective range in metres (Zeus taser). Hits beyond it do nothing. */
  range?: number;
  /** Damage falloff start in metres (shotguns/SMGs); damage scales down to 35 % at 3x this distance. */
  falloff?: number;
  /** Half-width (m) of the strip behind the sight that must be clear when aiming (wider = look over carry handles). */
  adsClearWidth?: number;
  /** Moves the procedural grip hand (m), e.g. lower on straight-stock shotguns so it stays below the sight line. */
  gripOffset?: [number, number, number];
  /** Scope overlay style when `scopeZoom` is set: AWP crosshair (default) or rifle red-dot optic. */
  scopeStyle?: 'sniper' | 'reddot';
  /** Two pistols, one in each hand, firing alternately (no aim-down-sights). */
  akimbo?: boolean;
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


// Shared viewmodel poses: every *_fp.glb is pivoted so its grip lands on the same hand anchor per class
const POSE_RIFLE = { viewOffset: [0.150, -0.112, -0.36] as [number, number, number], viewRot: [0.02, 0.065, 0] as [number, number, number] };
const POSE_SMG = { viewOffset: [0.148, -0.112, -0.34] as [number, number, number], viewRot: [0.02, 0.07, 0] as [number, number, number] };
const POSE_PISTOL = { viewOffset: [0.152, -0.128, -0.34] as [number, number, number], viewRot: [0.02, 0.065, 0] as [number, number, number] };
const R_RIFLE: [number, number][] = [[0, 0.8], [0.08, 1.15], [-0.12, 1.4], [0.2, 1.5], [0.42, 1.3], [0.6, 1.0], [0.45, 0.65], [-0.3, 0.45], [-0.7, 0.3], [-0.6, 0.25], [0.2, 0.25], [0.55, 0.2]];
const R_SMG: [number, number][] = [[0, 0.5], [0.05, 0.7], [-0.1, 0.85], [0.15, 0.9], [0.3, 0.75], [0.2, 0.55], [-0.2, 0.45], [-0.35, 0.35], [0.1, 0.3], [0.3, 0.3]];
const R_PISTOL: [number, number][] = [[0, 1.1], [0.12, 1.3], [-0.12, 1.4], [0.18, 1.3]];

type GunSpec = Omit<WeaponDef, 'headshotMult' | 'killReward' | 'viewOffset' | 'viewRot' | 'recoilPattern'> &
  Partial<Pick<WeaponDef, 'headshotMult' | 'killReward' | 'viewOffset' | 'viewRot' | 'recoilPattern'>>;
function gun(spec: GunSpec): WeaponDef {
  const cat = spec.category ?? 'rifle';
  const pose = cat === 'pistol' ? POSE_PISTOL : cat === 'smg' ? POSE_SMG : POSE_RIFLE;
  return {
    headshotMult: 4.0,
    killReward: cat === 'smg' ? 600 : cat === 'shotgun' ? 900 : cat === 'sniper' ? 100 : 300,
    recoilPattern: cat === 'pistol' ? R_PISTOL : cat === 'smg' ? R_SMG : cat === 'shotgun' ? [[0, 3.2]] : cat === 'sniper' ? [[0, 3.6]] : R_RIFLE,
    ...pose,
    ...spec,
  };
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
    viewOffset: [0.150, -0.112, -0.36],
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
    viewOffset: [0.150, -0.112, -0.36],
    viewRot: [0.02, 0.065, 0],
  },
  awp: {
    id: 'awp', name: 'AWP', shortName: 'AWP', slot: 1, price: 4750,
    damage: 115, headshotMult: 4.0, armorPen: 0.98,
    rpm: 41, auto: false, magSize: 5, reserveMax: 30, reloadTime: 3.1,
    moveSpeed: 0.80, baseSpread: 0.0008, noscopeSpread: 0.012, moveSpread: 0.04,
    scopeZoom: 2.4, killReward: 100,
    recoilPattern: [[0, 4.2]],
    viewOffset: [0.150, -0.112, -0.36],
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
  // ---- Rifles ----
  galil: gun({ id: 'galil', name: 'Galil AR', shortName: 'GALIL', slot: 1, category: 'rifle', price: 1800,
    damage: 30, armorPen: 0.77, rpm: 666, auto: true, magSize: 35, reserveMax: 90, reloadTime: 3.0,
    moveSpeed: 0.88, baseSpread: 0.0055, moveSpread: 0.05 }),
  famas: gun({ id: 'famas', name: 'FAMAS', shortName: 'FAMAS', slot: 1, category: 'rifle', price: 2050,
    damage: 30, armorPen: 0.70, rpm: 666, auto: true, magSize: 25, reserveMax: 90, reloadTime: 3.3,
    moveSpeed: 0.88, baseSpread: 0.005, moveSpread: 0.048, adsClearWidth: 0.04 }),
  sg553: gun({ id: 'sg553', name: 'SG 553', shortName: 'SG 553', slot: 1, category: 'rifle', price: 3000,
    damage: 30, armorPen: 1.0, rpm: 545, auto: true, magSize: 30, reserveMax: 90, reloadTime: 2.8,
    moveSpeed: 0.84, baseSpread: 0.0045, moveSpread: 0.05,
    scopeZoom: 1.8, scopeStyle: 'reddot', noscopeSpread: 0.0055 }),
  aug: gun({ id: 'aug', name: 'AUG', shortName: 'AUG', slot: 1, category: 'rifle', price: 3300,
    damage: 28, armorPen: 0.90, rpm: 600, auto: true, magSize: 30, reserveMax: 90, reloadTime: 3.8,
    moveSpeed: 0.87, baseSpread: 0.0042, moveSpread: 0.046,
    scopeZoom: 1.8, scopeStyle: 'reddot', noscopeSpread: 0.0052 }),
  // ---- Snipers (scope overlay like the AWP) ----
  ssg08: gun({ id: 'ssg08', name: 'SSG 08', shortName: 'SSG 08', slot: 1, category: 'sniper', price: 1700,
    damage: 88, armorPen: 0.85, rpm: 48, auto: false, magSize: 10, reserveMax: 90, reloadTime: 3.7,
    moveSpeed: 0.92, baseSpread: 0.0009, noscopeSpread: 0.012, moveSpread: 0.025, scopeZoom: 2.4 }),
  g3sg1: gun({ id: 'g3sg1', name: 'G3SG1', shortName: 'G3SG1', slot: 1, category: 'sniper', price: 5000,
    damage: 80, armorPen: 0.83, rpm: 240, auto: true, magSize: 20, reserveMax: 90, reloadTime: 4.7,
    moveSpeed: 0.8, baseSpread: 0.0012, noscopeSpread: 0.016, moveSpread: 0.04, scopeZoom: 2.2, recoilPattern: [[0, 1.6], [0.2, 1.8], [-0.2, 1.9]] }),
  // ---- SMGs ----
  mp9: gun({ id: 'mp9', name: 'MP9', shortName: 'MP9', slot: 1, category: 'smg', price: 1250,
    damage: 26, armorPen: 0.60, rpm: 857, auto: true, magSize: 30, reserveMax: 120, reloadTime: 2.1,
    moveSpeed: 0.96, baseSpread: 0.006, moveSpread: 0.03, falloff: 18 }),
  mac10: gun({ id: 'mac10', name: 'MAC-10', shortName: 'MAC-10', slot: 1, category: 'smg', price: 1050,
    damage: 29, armorPen: 0.57, rpm: 800, auto: true, magSize: 30, reserveMax: 100, reloadTime: 2.6,
    moveSpeed: 0.96, baseSpread: 0.0075, moveSpread: 0.03, falloff: 15 }),
  ump45: gun({ id: 'ump45', name: 'UMP-45', shortName: 'UMP-45', slot: 1, category: 'smg', price: 1200,
    damage: 35, armorPen: 0.65, rpm: 666, auto: true, magSize: 25, reserveMax: 100, reloadTime: 3.5,
    moveSpeed: 0.92, baseSpread: 0.0065, moveSpread: 0.032, falloff: 16,
    scopeZoom: 1.45, scopeStyle: 'reddot', noscopeSpread: 0.0075 }),
  mp5sd: gun({ id: 'mp5sd', name: 'MP5-SD', shortName: 'MP5-SD', slot: 1, category: 'smg', price: 1500,
    damage: 27, armorPen: 0.63, rpm: 750, auto: true, magSize: 30, reserveMax: 120, reloadTime: 2.6,
    moveSpeed: 0.94, baseSpread: 0.0055, moveSpread: 0.028, silenced: true, falloff: 18 }),
  bizon: gun({ id: 'bizon', name: 'PP-Bizon', shortName: 'BIZON', slot: 1, category: 'smg', price: 1400,
    damage: 27, armorPen: 0.58, rpm: 750, auto: true, magSize: 64, reserveMax: 120, reloadTime: 2.4,
    moveSpeed: 0.96, baseSpread: 0.0075, moveSpread: 0.032, falloff: 14 }),
  // ---- Shotguns (pellets) ----
  nova: gun({ id: 'nova', name: 'Nova', shortName: 'NOVA', slot: 1, category: 'shotgun', price: 1050,
    damage: 24, pellets: 9, armorPen: 0.5, rpm: 68, auto: false, magSize: 8, reserveMax: 32, reloadTime: 3.6,
    moveSpeed: 0.92, baseSpread: 0.042, moveSpread: 0.02, falloff: 8, headshotMult: 2,
    viewOffset: [0.15, -0.072, -0.4], gripOffset: [0, -0.04, 0.01] }),
  xm1014: gun({ id: 'xm1014', name: 'XM1014', shortName: 'XM1014', slot: 1, category: 'shotgun', price: 2000,
    damage: 18, pellets: 6, armorPen: 0.8, rpm: 171, auto: true, magSize: 7, reserveMax: 32, reloadTime: 3.4,
    moveSpeed: 0.86, baseSpread: 0.045, moveSpread: 0.02, falloff: 8, headshotMult: 2 }),
  mag7: gun({ id: 'mag7', name: 'MAG-7', shortName: 'MAG-7', slot: 1, category: 'shotgun', price: 1300,
    damage: 28, pellets: 8, armorPen: 0.75, rpm: 71, auto: false, magSize: 5, reserveMax: 32, reloadTime: 2.5,
    moveSpeed: 0.90, baseSpread: 0.036, moveSpread: 0.02, falloff: 9, headshotMult: 2 }),
  sawedoff: gun({ id: 'sawedoff', name: 'Sawed-Off', shortName: 'SAWED-OFF', slot: 1, category: 'shotgun', price: 1100,
    damage: 30, pellets: 8, armorPen: 0.75, rpm: 71, auto: false, magSize: 7, reserveMax: 32, reloadTime: 3.6,
    moveSpeed: 0.92, baseSpread: 0.055, moveSpread: 0.02, falloff: 6, headshotMult: 2,
    viewOffset: [0.15, -0.08, -0.38], gripOffset: [0, -0.06, 0.015] }),
  // ---- Machine guns (HEAVY tab) ----
  m249: gun({ id: 'm249', name: 'M249', shortName: 'M249', slot: 1, category: 'lmg', price: 5200,
    damage: 32, armorPen: 0.8, rpm: 750, auto: true, magSize: 100, reserveMax: 200, reloadTime: 5.7,
    moveSpeed: 0.78, baseSpread: 0.0075, moveSpread: 0.07, killReward: 300,
    recoilPattern: [[0, 0.7], [0.1, 0.9], [-0.15, 1.0], [0.25, 0.9], [0.1, 0.7], [-0.25, 0.6], [0.2, 0.55], [-0.1, 0.5]] }),
  negev: gun({ id: 'negev', name: 'Negev', shortName: 'NEGEV', slot: 1, category: 'lmg', price: 1700,
    damage: 35, armorPen: 0.71, rpm: 800, auto: true, magSize: 150, reserveMax: 300, reloadTime: 5.7,
    moveSpeed: 0.75, baseSpread: 0.011, moveSpread: 0.08, killReward: 300,
    recoilPattern: [[0, 1.0], [0.2, 1.1], [-0.25, 0.9], [0.3, 0.6], [-0.15, 0.35], [0.1, 0.25], [-0.1, 0.2], [0.05, 0.2]] }),
  // ---- New SMGs / sniper ----
  mp7: gun({ id: 'mp7', name: 'MP7', shortName: 'MP7', slot: 1, category: 'smg', price: 1500,
    damage: 29, armorPen: 0.63, rpm: 750, auto: true, magSize: 30, reserveMax: 120, reloadTime: 3.1,
    moveSpeed: 0.95, baseSpread: 0.0055, moveSpread: 0.028, falloff: 18,
    scopeZoom: 1.35, scopeStyle: 'reddot', noscopeSpread: 0.0062 }),
  p90: gun({ id: 'p90', name: 'P90', shortName: 'P90', slot: 1, category: 'smg', price: 2350,
    damage: 26, armorPen: 0.69, rpm: 857, auto: true, magSize: 50, reserveMax: 100, reloadTime: 3.3,
    moveSpeed: 0.92, baseSpread: 0.0065, moveSpread: 0.03, falloff: 18, killReward: 300,
    scopeZoom: 1.35, scopeStyle: 'reddot', noscopeSpread: 0.0072 }),
  scar20: gun({ id: 'scar20', name: 'SCAR-20', shortName: 'SCAR-20', slot: 1, category: 'sniper', price: 5000,
    damage: 80, armorPen: 0.83, rpm: 240, auto: true, magSize: 20, reserveMax: 90, reloadTime: 3.1,
    moveSpeed: 0.8, baseSpread: 0.0012, noscopeSpread: 0.016, moveSpread: 0.04, scopeZoom: 2.2, recoilPattern: [[0, 1.5], [0.2, 1.7], [-0.2, 1.8]] }),
  // ---- Pistols ----
  r8: gun({ id: 'r8', name: 'R8 Revolver', shortName: 'R8', slot: 2, category: 'pistol', price: 600,
    damage: 86, armorPen: 0.93, rpm: 120, auto: false, magSize: 8, reserveMax: 8, reloadTime: 2.3,
    moveSpeed: 0.92, baseSpread: 0.0035, moveSpread: 0.04, recoilPattern: [[0, 2.4], [0.2, 2.6]] }),
  dualies: gun({ id: 'dualies', name: 'Twin Glocks', shortName: 'DUAL', slot: 2, category: 'pistol', price: 500,
    damage: 30, armorPen: 0.5, rpm: 500, auto: false, magSize: 30, reserveMax: 120, reloadTime: 3.4,
    moveSpeed: 1.0, baseSpread: 0.0065, moveSpread: 0.035, akimbo: true }),
  glock: gun({ id: 'glock', name: 'Glock-18', shortName: 'GLOCK', slot: 2, category: 'pistol', price: 200,
    damage: 30, armorPen: 0.47, rpm: 400, auto: false, magSize: 20, reserveMax: 120, reloadTime: 2.2,
    moveSpeed: 1.0, baseSpread: 0.0055, moveSpread: 0.03 }),
  p2000: gun({ id: 'p2000', name: 'P2000', shortName: 'P2000', slot: 2, category: 'pistol', price: 200,
    damage: 35, armorPen: 0.5, rpm: 352, auto: false, magSize: 13, reserveMax: 52, reloadTime: 2.2,
    moveSpeed: 1.0, baseSpread: 0.0045, moveSpread: 0.028 }),
  p250: gun({ id: 'p250', name: 'P250', shortName: 'P250', slot: 2, category: 'pistol', price: 300,
    damage: 38, armorPen: 0.64, rpm: 400, auto: false, magSize: 13, reserveMax: 26, reloadTime: 2.2,
    moveSpeed: 1.0, baseSpread: 0.005, moveSpread: 0.03 }),
  fiveseven: gun({ id: 'fiveseven', name: 'Five-SeveN', shortName: 'FIVE-SEVEN', slot: 2, category: 'pistol', price: 500,
    damage: 32, armorPen: 0.91, rpm: 400, auto: false, magSize: 20, reserveMax: 100, reloadTime: 2.2,
    moveSpeed: 1.0, baseSpread: 0.005, moveSpread: 0.03 }),
  cz75: gun({ id: 'cz75', name: 'CZ75-Auto', shortName: 'CZ75', slot: 2, category: 'pistol', price: 500,
    damage: 31, armorPen: 0.78, rpm: 600, auto: true, magSize: 12, reserveMax: 12, reloadTime: 2.7,
    moveSpeed: 0.97, baseSpread: 0.006, moveSpread: 0.032 }),
  tec9: gun({ id: 'tec9', name: 'Tec-9', shortName: 'TEC-9', slot: 2, category: 'pistol', price: 500,
    damage: 33, armorPen: 0.9, rpm: 500, auto: false, magSize: 18, reserveMax: 90, reloadTime: 2.5,
    moveSpeed: 1.0, baseSpread: 0.0065, moveSpread: 0.034 }),
  // ---- Equipment ----
  zeus: gun({ id: 'zeus', name: 'Zeus x27', shortName: 'ZEUS', slot: 3, category: 'pistol', price: 200,
    damage: 500, armorPen: 1, rpm: 60, auto: false, magSize: 1, reserveMax: 0, reloadTime: 0,
    moveSpeed: 1.0, baseSpread: 0.002, moveSpread: 0.01, range: 4.6, headshotMult: 1, killReward: 0, recoilPattern: [[0, 0.6]] }),
  smoke: {
    id: 'smoke', name: 'Smoke Grenade', shortName: 'SMOKE', slot: 4, price: 300, category: 'grenade',
    damage: 0, headshotMult: 1, armorPen: 0,
    rpm: 60, auto: false, magSize: 1, reserveMax: 0, reloadTime: 0,
    moveSpeed: 1.05, baseSpread: 0, moveSpread: 0, grenade: 'smoke', killReward: 0,
    recoilPattern: [[0, 0]],
    viewOffset: [0.17, -0.138, -0.33],
    viewRot: [0.04, 0.08, 0],
  },
};

/** Weapons kept out of the shop, loadout and gun game: they have no uploaded model (drawn in code only). */
export const HIDDEN_WEAPONS = new Set<WeaponId>(['m249', 'negev', 'mp7', 'p90', 'scar20', 'r8']);
export const WEAPON_LIST = (Object.keys(WEAPONS) as WeaponId[]).filter(id => !HIDDEN_WEAPONS.has(id));

/** Category of a weapon (explicit, or derived from its slot). */
export function weaponCategory(id: WeaponId): WeaponCategory {
  const d = WEAPONS[id];
  if (d.category) return d.category;
  if (d.melee) return 'melee';
  if (d.grenade) return 'grenade';
  if (d.scopeZoom) return 'sniper';
  return d.slot === 2 ? 'pistol' : 'rifle';
}
