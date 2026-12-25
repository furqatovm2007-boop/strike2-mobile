import { AudioEngine } from '../audio/AudioEngine';

/**
 * Clean translucent CS2 In-Game Pause Menu.
 */
export class PauseMenu {
  readonly root: HTMLDivElement;
  private metaEl: HTMLDivElement;

  onResume: (() => void) | null = null;
  onSettings: (() => void) | null = null;
  onLoadout: (() => void) | null = null;
  onCustomizeHud: (() => void) | null = null;
  onMainLobby: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'pause-menu hidden';
    this.root.innerHTML = `
      <div class="pm-card">
        <div class="pm-title">PAUSED</div>
        <div class="pm-meta">DUSTLINE · BOMB DEFUSAL</div>
        <div class="pm-actions">
          <button type="button" class="pm-btn pm-btn-primary" data-act="resume">RESUME</button>
          <button type="button" class="pm-btn" data-act="loadout">🔫 LOADOUT</button>
          <button type="button" class="pm-btn" data-act="settings">⚙ SETTINGS</button>
          <button type="button" class="pm-btn" data-act="customize">CUSTOMIZE TOUCH HUD</button>
          <button type="button" class="pm-btn pm-btn-danger" data-act="lobby">MAIN LOBBY</button>
        </div>
      </div>
    `;
    parent.appendChild(this.root);
    this.metaEl = this.root.querySelector('.pm-meta')!;

    const bind = (act: string, fn: () => void) => {
      this.root.querySelector(`[data-act="${act}"]`)?.addEventListener('click', () => {
        AudioEngine.unlock();
        AudioEngine.playUiClick();
        fn();
      });
    };
    bind('resume', () => this.onResume?.());
    bind('loadout', () => this.onLoadout?.());
    bind('settings', () => this.onSettings?.());
    bind('customize', () => this.onCustomizeHud?.());
    bind('lobby', () => this.onMainLobby?.());
  }

  setMatchInfo(mapName: string, modeLabel: string) {
    this.metaEl.textContent = `${mapName} · ${modeLabel}`;
  }

  show() {
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
  }
}
