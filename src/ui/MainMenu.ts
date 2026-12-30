import { AudioEngine } from '../audio/AudioEngine';
import { drawMapPreview, type GameModeId, type MapId } from '../maps/MapBuilder';
import { GAME_MODES, MAP_METAS } from '../maps/MapManager';
import { Settings } from '../engine/Settings';

/**
 * CS2 Mobile Play Menu Overlay:
 * - Floats over the live orbiting 3D map backdrop
 * - Left column: Mode selector (Bomb Defusal 5v5, Team Deathmatch, Gun Game, Practice vs Bots)
 * - Right column: Map selector with crisp top-down mini-map layout preview canvases
 * - Clicking a map immediately swaps the live 3D background scene
 * - Compact landscape layout tailored for 844×390 phones with zero clipping/scrolling
 */
const NEW_MAPS: MapId[] = ['port', 'terminal', 'village', 'aqua', 'duel_deck'];

export class MainMenu {
  readonly root: HTMLDivElement;
  private selectedMode: GameModeId = 'defusal';
  private selectedMap: MapId = 'port';
  private summaryEl: HTMLDivElement;

  onPreviewMap: ((mapId: MapId) => void) | null = null;
  /** Supplies a rendered picture of a map for its card. */
  thumbs: ((mapId: MapId) => Promise<string>) | null = null;
  onStartMatch: ((modeId: GameModeId, mapId: MapId) => void) | null = null;
  onOpenSettings: (() => void) | null = null;
  onOpenLoadout: (() => void) | null = null;
  onOpenOnline: (() => void) | null = null;
  onBack: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'main-menu';

    const modeHtml = GAME_MODES.map(m => `
      <button class="mm-mode-card ${m.id === this.selectedMode ? 'active' : ''}" data-mode="${m.id}">
        <div class="mm-mode-top">
          <span class="mm-mode-name">${m.name}</span>
          <span class="mm-badge">${m.badge}</span>
        </div>
        <div class="mm-mode-desc">${m.desc}</div>
      </button>
    `).join('');

    const mapHtml = MAP_METAS.map(mp => `
      <button class="mm-map-card ${mp.id === this.selectedMap ? 'active' : ''}" data-map="${mp.id}" style="--acc:${mp.accent ?? '#f6b94c'}">
        <div class="mm-preview-wrap">
          <img class="mm-thumb" alt="" data-thumb="${mp.id}">
          <canvas class="mm-preview-canvas" width="200" height="148" data-preview="${mp.id}"></canvas>
          <span class="mm-map-theme">${mp.theme}</span>
          ${NEW_MAPS.includes(mp.id) ? '<span class="mm-map-new">NEW</span>' : ''}
        </div>
        <div class="mm-map-info">
          <div class="mm-map-name">${mp.name}</div>
          <div class="mm-map-sub">${mp.subtitle}</div>
        </div>
      </button>
    `).join('');

    this.root.innerHTML = `
      <div class="mm-shell">
        <header class="mm-header">
          <button type="button" class="mm-back-btn" id="btn-lobby-back" aria-label="Back">‹</button>
          <div class="mm-brand">
            <span class="mm-logo">STRIKE <b>2</b></span>
            <span class="mm-tag">TACTICAL MOBILE FPS</span>
          </div>
          <div class="mm-header-right">
            <span class="mm-header-hint">SELECT MODE &amp; MAP</span>
            <button type="button" class="mm-settings-btn mm-online-btn" id="btn-lobby-online">👥 FRIENDS / ONLINE</button>
            <button type="button" class="mm-settings-btn" id="btn-lobby-loadout">🔫 LOADOUT</button>
            <button type="button" class="mm-settings-btn" id="btn-lobby-settings">⚙ SETTINGS</button>
          </div>
        </header>

        <div class="mm-body">
          <section class="mm-col mm-col-modes">
            <div class="mm-sec-title">GAME MODE</div>
            <div class="mm-mode-list">${modeHtml}</div>
            <div class="mm-sec-title">BOT DIFFICULTY</div>
            <div class="mm-diff">
              ${(['easy', 'normal', 'hard'] as const).map(d => `<button type="button" class="mm-diff-btn ${d}" data-diff="${d}">${d.toUpperCase()}</button>`).join('')}
            </div>
            <div class="mm-time-wrap">
              <div class="mm-sec-title">MATCH TIME</div>
              <div class="mm-diff mm-time">
                ${[5, 10, 15, 20].map(m => `<button type="button" class="mm-time-btn" data-min="${m}">${m} MIN</button>`).join('')}
              </div>
            </div>
            <div class="mm-duel-wrap">
              <div class="mm-sec-title">DUEL SIZE</div>
              <div class="mm-diff mm-time">
                ${[1, 2].map(n => `<button type="button" class="mm-time-btn" data-duel="${n}">${n} v ${n}</button>`).join('')}
              </div>
            </div>
          </section>

          <section class="mm-col mm-col-maps">
            <div class="mm-sec-title">TACTICAL MAP</div>
            <div class="mm-map-grid">${mapHtml}</div>
          </section>
        </div>

        <footer class="mm-footer">
          <div class="mm-summary"></div>
          <button class="mm-deploy-btn" type="button">DEPLOY</button>
        </footer>
      </div>
    `;

    parent.appendChild(this.root);
    this.summaryEl = this.root.querySelector('.mm-summary')!;

    this.root.querySelector('#btn-lobby-loadout')?.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      this.onOpenLoadout?.();
    });

    this.root.querySelector('#btn-lobby-back')?.addEventListener('click', () => {
      AudioEngine.playUiClick();
      this.onBack?.();
    });

    this.root.querySelector('#btn-lobby-online')?.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      this.onOpenOnline?.();
    });

    this.root.querySelector('#btn-lobby-settings')?.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      this.onOpenSettings?.();
    });

    // Draw top-down tactical mini-map previews for every map card
    for (const mp of MAP_METAS) {
      const c = this.root.querySelector(`canvas[data-preview="${mp.id}"]`) as HTMLCanvasElement | null;
      if (c) drawMapPreview(c, mp);

    }

    // Bind mode cards
    this.root.querySelectorAll('.mm-mode-card').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.unlock();
        AudioEngine.playUiClick();
        this.selectedMode = (btn as HTMLElement).dataset.mode as GameModeId;
        if (this.selectedMode === 'duel' && this.selectedMap !== 'duel_deck') {
          this.selectedMap = 'duel_deck';
          this.onPreviewMap?.('duel_deck');
        }
        this.syncSelection();
        // Small phones: the mode's own options sit below the fold
        if (this.selectedMode === 'duel') this.root.querySelector('.mm-duel-wrap')!.scrollIntoView({ block: 'nearest' });
      });
    });

    // Bind map cards (live-switches the 3D background preview immediately)
    this.root.querySelectorAll('.mm-map-card').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.unlock();
        AudioEngine.playUiClick();
        const nextMap = (btn as HTMLElement).dataset.map as MapId;
        if (nextMap !== this.selectedMap) {
          this.selectedMap = nextMap;
          this.syncSelection();
          this.onPreviewMap?.(nextMap);
        }
      });
    });

    // Bot difficulty (saved)
    const syncDiff = () => this.root.querySelectorAll('.mm-diff-btn').forEach(b =>
      b.classList.toggle('active', (b as HTMLElement).dataset.diff === (Settings.data.difficulty ?? 'normal')));
    this.root.querySelectorAll('.mm-diff-btn').forEach(btn => btn.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      Settings.update({ difficulty: (btn as HTMLElement).dataset.diff as 'easy' | 'normal' | 'hard' });
      syncDiff();
      this.syncSelection();
    }));
    syncDiff();

    // Match length for Defusal / Team Deathmatch (saved)
    const syncTime = () => this.root.querySelectorAll('.mm-time-btn[data-min]').forEach(b =>
      b.classList.toggle('active', Number((b as HTMLElement).dataset.min) === (Settings.data.matchMinutes ?? 5)));
    this.root.querySelectorAll('.mm-time-btn[data-min]').forEach(btn => btn.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      Settings.update({ matchMinutes: Number((btn as HTMLElement).dataset.min) });
      syncTime();
      this.syncSelection();
    }));
    syncTime();

    const syncDuel = () => this.root.querySelectorAll('[data-duel]').forEach(b =>
      b.classList.toggle('active', Number((b as HTMLElement).dataset.duel) === (Settings.data.duelSize ?? 1)));
    this.root.querySelectorAll('[data-duel]').forEach(btn => btn.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      Settings.update({ duelSize: Number((btn as HTMLElement).dataset.duel) as 1 | 2 });
      syncDuel();
      this.syncSelection();
    }));
    syncDuel();

    // Deploy button
    this.root.querySelector('.mm-deploy-btn')!.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      this.onStartMatch?.(this.selectedMode, this.selectedMap);
    });

    this.syncSelection();
  }

  private syncSelection() {
    this.root.querySelectorAll('.mm-mode-card').forEach(btn => {
      btn.classList.toggle('active', (btn as HTMLElement).dataset.mode === this.selectedMode);
    });
    this.root.querySelectorAll('.mm-map-card').forEach(btn => {
      btn.classList.toggle('active', (btn as HTMLElement).dataset.map === this.selectedMap);
    });
    const mode = GAME_MODES.find(m => m.id === this.selectedMode)!;
    const map = MAP_METAS.find(m => m.id === this.selectedMap)!;
    const timed = this.selectedMode === 'defusal' || this.selectedMode === 'tdm';
    this.root.querySelector<HTMLElement>('.mm-time-wrap')!.style.display = timed ? '' : 'none';
    const duel = this.selectedMode === 'duel', n = Settings.data.duelSize ?? 1;
    this.root.querySelector<HTMLElement>('.mm-duel-wrap')!.style.display = duel ? '' : 'none';
    const extra = duel ? ` <span class="mm-sum-dot">·</span> <strong>${n} v ${n}</strong>` : timed ? ` <span class="mm-sum-dot">·</span> <strong>${Settings.data.matchMinutes ?? 5} MIN</strong>` : '';
    this.summaryEl.innerHTML = `<span class="mm-sum-lbl">READY:</span> <strong>${mode.name}</strong> <span class="mm-sum-dot">·</span> <strong>${map.name}</strong> <span class="mm-sum-dot">·</span> <strong>BOTS: ${(Settings.data.difficulty ?? 'normal').toUpperCase()}</strong>${extra}`;
  }

  show() {
    this.root.classList.remove('hidden');
    this.loadThumbs();
  }

  private thumbsLoaded = false;
  private loadThumbs() {
    if (this.thumbsLoaded || !this.thumbs) return;
    this.thumbsLoaded = true;
    for (const mp of MAP_METAS) {
      const img = this.root.querySelector(`img[data-thumb="${mp.id}"]`) as HTMLImageElement | null;
      this.thumbs(mp.id).then(url => {
        if (!img) return;
        img.onload = () => img.parentElement?.classList.add('has-thumb');
        img.src = url;
      }).catch(() => { this.thumbsLoaded = false; });
    }
  }

  hide() {
    this.root.classList.add('hidden');
  }
}
