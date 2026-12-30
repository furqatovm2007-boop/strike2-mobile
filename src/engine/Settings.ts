import type { WeaponId } from '../weapons/WeaponDefs';
import { cleanSkin, type WeaponSkin } from '../weapons/Skins';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export const QUALITY_SUMMARY: Record<GraphicsQuality, string> = {
  low: 'Mobile performance · No shadows or post-FX · 1x DPR',
  medium: 'Balanced · Soft 1024px shadows · Bloom & color grade',
  high: 'PC Ultra · Soft 2048px shadows · SSAO, bloom & color grade',
};

/** Persistent user settings stored in localStorage. */
export interface CrosshairSettings {
  style: 'static' | 'dynamic';
  r: number;
  g: number;
  b: number;
  length: number;
  thickness: number;
  gap: number;
  alpha: number;
  dot: boolean;
  outline: boolean;
}

export interface TouchButtonPos {
  x: number; // percentage 0..100
  y: number; // percentage 0..100
}

export interface GameSettings {
  // Controls & Mobile HUD
  sensX: number;
  sensY: number;
  adsSens: number;
  aimAssist: 'off' | 'low' | 'medium';
  autoFire: boolean;
  controlPreset: 'standard' | 'claw3';
  leftHanded: boolean;
  touchButtonScale: number;
  touchButtonOpacity: number;
  touchPositions: Record<string, TouchButtonPos>;
  /** Size of single buttons (multiplies the overall size), by button id. */
  touchSizes: Record<string, number>;

  // Video & Viewmodel
  quality: GraphicsQuality;
  shadows: boolean;
  resScale: number;
  fov: number;
  weaponHand: 'right' | 'left';
  /** Chosen primary + pistol (knife, Zeus and grenades are always carried). */
  loadout: { primary: WeaponId; secondary: WeaponId };
  difficulty: 'easy' | 'normal' | 'hard';
  /** Offline match length in minutes (bomb defusal and team deathmatch). */
  matchMinutes: number;
  /** Players per side in Deagle Duel. */
  duelSize: 1 | 2;
  /** Chosen agent (character) index per side. */
  agents: { ct: number; t: number };
  /** Painted weapon finishes, per gun. */
  skins: Partial<Record<WeaponId, WeaponSkin>>;
  viewmodelPreset: 'classic' | 'desktop' | 'compact';
  showFps: boolean;

  // Crosshair
  crosshair: CrosshairSettings;

  // Audio
  masterVolume: number;
  gunshotVolume: number;
  footstepsVolume: number;
  radioVolume: number;
  uiSounds: boolean;
}

export const CROSSHAIR_PRESETS: { name: string; r: number; g: number; b: number; hex: string }[] = [
  { name: 'Green', r: 74, g: 222, b: 128, hex: '#4ade80' },
  { name: 'Cyan', r: 34, g: 211, b: 238, hex: '#22d3ee' },
  { name: 'Yellow', r: 250, g: 204, b: 21, hex: '#facc15' },
  { name: 'Red', r: 248, g: 113, b: 113, hex: '#f87171' },
  { name: 'White', r: 248, g: 250, b: 252, hex: '#f8fafc' },
];

export function getCrosshairColor(ch: CrosshairSettings): string {
  return `rgba(${ch.r}, ${ch.g}, ${ch.b}, ${ch.alpha})`;
}

const KEY = 'strike2.settings.v1';

function detectDefaultQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'medium';
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 600;
  if (isTouch && smallScreen) return 'low';
  return 'medium';
}

export const DEFAULT_SETTINGS: GameSettings = {
  sensX: 1.0,
  sensY: 1.0,
  adsSens: 0.6,
  aimAssist: 'low',
  autoFire: false,
  controlPreset: 'standard',
  leftHanded: false,
  touchButtonScale: 1.0,
  touchButtonOpacity: 0.88,
  touchPositions: {},
  touchSizes: {},

  quality: detectDefaultQuality(),
  shadows: true,
  resScale: 1.0,
  fov: 80,
  weaponHand: 'right',
  loadout: { primary: 'ak47', secondary: 'deagle' },
  difficulty: 'normal',
  matchMinutes: 5,
  duelSize: 1,
  agents: { ct: 0, t: 0 },
  skins: {},
  viewmodelPreset: 'classic',
  showFps: true,

  crosshair: {
    style: 'dynamic',
    r: 74,
    g: 222,
    b: 128,
    length: 8,
    thickness: 2,
    gap: 4,
    alpha: 0.95,
    dot: false,
    outline: true,
  },

  masterVolume: 0.8,
  gunshotVolume: 0.9,
  footstepsVolume: 0.85,
  radioVolume: 0.85,
  uiSounds: true,
};

type Listener = (s: GameSettings) => void;

function cloneDefaults(): GameSettings {
  return {
    ...DEFAULT_SETTINGS,
    crosshair: { ...DEFAULT_SETTINGS.crosshair },
    touchPositions: {},
    touchSizes: {},
    skins: {},
  };
}

class SettingsStore {
  data: GameSettings;
  private listeners: Listener[] = [];

  constructor() {
    let saved: Record<string, unknown> = {};
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) saved = JSON.parse(raw) as Record<string, unknown>;
    } catch { /* ignore corrupt */ }

    const base = cloneDefaults();
    const savedCh = (saved.crosshair ?? {}) as Record<string, unknown>;
    const styleVal = savedCh.style === 'static' || savedCh.style === 'dynamic'
      ? savedCh.style
      : base.crosshair.style;

    const qualityVal: GraphicsQuality =
      saved.quality === 'low' || saved.quality === 'medium' || saved.quality === 'high'
        ? saved.quality
        : base.quality;

    // Migrate old gunshot sfxVolume if present
    const legacySfx = typeof saved.sfxVolume === 'number' ? saved.sfxVolume : undefined;

    this.data = {
      ...base,
      ...(saved as Partial<GameSettings>),
      quality: qualityVal,
      gunshotVolume: typeof saved.gunshotVolume === 'number'
        ? saved.gunshotVolume
        : (legacySfx ?? base.gunshotVolume),
      touchPositions: saved.touchPositions && typeof saved.touchPositions === 'object'
        ? { ...(saved.touchPositions as Record<string, TouchButtonPos>) }
        : {},
      touchSizes: Object.fromEntries(Object.entries((saved.touchSizes && typeof saved.touchSizes === 'object' ? saved.touchSizes : {}) as Record<string, unknown>)
        .filter(([, v]) => typeof v === 'number' && v >= 0.5 && v <= 2)) as Record<string, number>,
      skins: Object.fromEntries(Object.entries((saved.skins && typeof saved.skins === 'object' ? saved.skins : {}) as Record<string, unknown>)
        .map(([k, v]) => [k, cleanSkin(v)]).filter(([, v]) => v)) as GameSettings['skins'],
      crosshair: {
        ...base.crosshair,
        style: styleVal,
        r: typeof savedCh.r === 'number' ? savedCh.r : base.crosshair.r,
        g: typeof savedCh.g === 'number' ? savedCh.g : base.crosshair.g,
        b: typeof savedCh.b === 'number' ? savedCh.b : base.crosshair.b,
        length: typeof savedCh.length === 'number'
          ? savedCh.length
          : (typeof savedCh.size === 'number' ? savedCh.size : base.crosshair.length),
        thickness: typeof savedCh.thickness === 'number' ? savedCh.thickness : base.crosshair.thickness,
        gap: typeof savedCh.gap === 'number' ? savedCh.gap : base.crosshair.gap,
        alpha: typeof savedCh.alpha === 'number' ? savedCh.alpha : base.crosshair.alpha,
        dot: typeof savedCh.dot === 'boolean' ? savedCh.dot : base.crosshair.dot,
        outline: typeof savedCh.outline === 'boolean' ? savedCh.outline : base.crosshair.outline,
      },
    };
  }

  private persistAndNotify() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private mode */ }
    this.listeners.forEach(l => l(this.data));
  }

  update(patch: Partial<GameSettings>) {
    this.data = { ...this.data, ...patch };
    this.persistAndNotify();
  }

  updateCrosshair(patch: Partial<CrosshairSettings>) {
    this.data = { ...this.data, crosshair: { ...this.data.crosshair, ...patch } };
    this.persistAndNotify();
  }

  setTouchPosition(id: string, pos: TouchButtonPos) {
    this.data = {
      ...this.data,
      touchPositions: { ...this.data.touchPositions, [id]: { x: pos.x, y: pos.y } },
    };
    this.persistAndNotify();
  }

  clearTouchPositions() {
    this.data = { ...this.data, touchPositions: {} };
    this.persistAndNotify();
  }

  resetDefaults() {
    this.data = cloneDefaults();
    this.persistAndNotify();
  }

  onChange(l: Listener) { this.listeners.push(l); }
}

export const Settings = new SettingsStore();
