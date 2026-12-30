import { AudioEngine } from '../audio/AudioEngine';
import { Settings } from '../engine/Settings';
import { MAP_METAS } from '../maps/MapManager';
import { WEAPON_LIST } from '../weapons/WeaponDefs';

const ico = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const I = {
  play: ico('<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>'),
  online: ico('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.3c3 .1 5.5 2.2 5.5 5.7"/>'),
  loadout: ico('<path d="M2 10h14l2-2h4v4h-3l-1 2H9l-1 4H4l1-4H2z"/><path d="M11 14v2"/>'),
  settings: ico('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  skins: ico('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor"/><circle cx="15.5" cy="7.5" r="1.2" fill="currentColor"/>'),
  swap: ico('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'),
  medal: ico('<circle cx="12" cy="15" r="5"/><path d="M8.5 10.5L6 3h4l2 4 2-4h4l-2.5 7.5"/><path d="M12 12.5l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z" fill="currentColor" stroke="none"/>'),
};

/**
 * Title flow: an intro splash with logo, loading bar and TAP TO START, then the home hub with a
 * 3D soldier on show and big icon tiles (Play, Friends/Online, Loadout, Settings).
 */
export class HomeMenu {
  readonly splash: HTMLDivElement;
  readonly root: HTMLDivElement;
  private bar: HTMLElement;
  private barText: HTMLElement;
  private tap: HTMLElement;
  private ready = false;
  private started = false;

  onStart: (() => void) | null = null;
  onPlay: (() => void) | null = null;
  onOnline: (() => void) | null = null;
  onSkins: (() => void) | null = null;
  onLoadout: (() => void) | null = null;
  onSettings: (() => void) | null = null;
  onSwapTeam: (() => void) | null = null;
  /** Previous / next agent (character) on the current side. */
  onAgent: ((dir: 1 | -1) => void) | null = null;

  constructor(parent: HTMLElement) {
    this.splash = document.createElement('div');
    this.splash.className = 'intro';
    this.splash.innerHTML = `
      <div class="intro-sweep"></div>
      <div class="intro-center">
        <div class="intro-emblem">${I.medal}</div>
        <div class="intro-logo">STRIKE<b>2</b></div>
        <div class="intro-sub">TACTICAL SQUAD SHOOTER</div>
        <div class="intro-load"><i></i></div>
        <div class="intro-load-t">LOADING 0%</div>
        <div class="intro-tap hidden">TAP TO START</div>
      </div>
      <div class="intro-foot">5v5 · 8v8 · ${MAP_METAS.length} MAPS · ${WEAPON_LIST.length} WEAPONS · PLAY WITH FRIENDS</div>`;
    parent.appendChild(this.splash);
    this.bar = this.splash.querySelector('.intro-load i')!;
    this.barText = this.splash.querySelector('.intro-load-t')!;
    this.tap = this.splash.querySelector('.intro-tap')!;
    this.splash.addEventListener('pointerdown', () => {
      if (!this.ready || this.started) return;
      this.started = true;
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      this.splash.classList.add('leaving');
      setTimeout(() => this.splash.remove(), 600);
      this.onStart?.();
    });

    this.root = document.createElement('div');
    this.root.className = 'home hidden';
    parent.appendChild(this.root);
    this.render();
    this.root.addEventListener('click', e => {
      const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!el) return;
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      const a = el.dataset.act;
      if (a === 'play') this.onPlay?.();
      else if (a === 'online') this.onOnline?.();
      else if (a === 'loadout') this.onLoadout?.();
      else if (a === 'skins') this.onSkins?.();
      else if (a === 'settings') this.onSettings?.();
      else if (a === 'swap') this.onSwapTeam?.();
      else if (a === 'agent-prev') this.onAgent?.(-1);
      else if (a === 'agent-next') this.onAgent?.(1);
    });
  }

  get splashActive() { return !this.started; }

  /** Invite links skip the intro. */
  skip() {
    if (this.started) return;
    this.started = true;
    this.splash.remove();
  }

  setProgress(p: number) {
    const pct = Math.round(Math.min(1, p) * 100);
    this.bar.style.width = `${pct}%`;
    this.barText.textContent = `LOADING ${pct}%`;
  }

  setReady() {
    this.ready = true;
    this.setProgress(1);
    this.barText.classList.add('hidden');
    this.splash.querySelector('.intro-load')!.classList.add('hidden');
    this.tap.classList.remove('hidden');
  }

  render(name = 'Player', teamLabel = 'COUNTER-TERRORIST', agent?: { name: string; role: string; index: number; count: number; team: 'ct' | 't' }) {
    const l = Settings.data.loadout;
    this.root.innerHTML = `
      <header class="home-top">
        <div class="home-profile">
          <div class="home-avatar">${I.medal}</div>
          <div class="home-pname"><b>${name.replace(/[<>&"]/g, '')}</b><small>${teamLabel}</small></div>
        </div>
        <div class="home-logo">STRIKE<b>2</b></div>
        <button type="button" class="home-icon-btn" data-act="settings" aria-label="Settings">${I.settings}</button>
      </header>
      <nav class="home-tiles">
        <button type="button" class="home-tile home-play" data-act="play">${I.play}<span><b>PLAY</b><small>Bots · ${MAP_METAS.length} maps · 5 modes</small></span></button>
        <button type="button" class="home-tile home-online" data-act="online">${I.online}<span><b>FRIENDS / ONLINE</b><small>Party up to 5 v 5</small></span></button>
        <button type="button" class="home-tile" data-act="loadout">${I.loadout}<span><b>LOADOUT</b><small>${l ? `${l.primary.toUpperCase()} + ${l.secondary.toUpperCase()}` : 'Pick your guns'}</small></span></button>
        <button type="button" class="home-tile" data-act="skins">${I.skins}<span><b>SKINS</b><small>Paint your guns</small></span></button>
      </nav>
      ${agent ? `<div class="home-agent ${agent.team}">
        <button type="button" class="ha-arrow" data-act="agent-prev" aria-label="Previous agent">‹</button>
        <div class="ha-info"><small>AGENT ${agent.index + 1}/${agent.count}</small><b>${agent.name}</b><em>${agent.role}</em></div>
        <button type="button" class="ha-arrow" data-act="agent-next" aria-label="Next agent">›</button>
      </div>` : ''}
      <button type="button" class="home-swap" data-act="swap">${I.swap}<span>SWITCH SIDE</span></button>`;
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }
  get visible() { return !this.root.classList.contains('hidden'); }
}
