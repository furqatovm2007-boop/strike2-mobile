import { AudioEngine } from '../audio/AudioEngine';
import { CROSSHAIR_PRESETS, Settings, getCrosshairColor } from '../engine/Settings';

type SettingsTab = 'crosshair' | 'controls' | 'video' | 'audio';

/**
 * Full CS2-Style 4-Tab Settings Menu (accessible from Main Lobby & Pause Menu):
 * 1. Crosshair (Live Preview Box with scene swatches, recoil test, RGBA, dot, outline)
 * 2. Controls & Mobile HUD (Sens X/Y/ADS, Aim Assist, Auto-Fire, 2F/3F Claw, Customize Touch Layout)
 * 3. Video & Viewmodel (Quality, Shadows, Res Scale, FOV 65-105, Weapon Hand, Preset, FPS+ms)
 * 4. Audio (Master, Gunshots, Footsteps, Radio/Announcer + Test cues, UI sounds)
 */
export class SettingsMenu {
  readonly root: HTMLDivElement;
  private activeTab: SettingsTab = 'crosshair';
  private onCloseCb: (() => void) | null = null;
  private previewRecoilTimer = 0;
  private recoilRaf = 0;
  private previewScene: 'dark' | 'dust' | 'sky' = 'dust';

  onCustomizeTouch: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'settings-modal hidden';
    this.root.innerHTML = `
      <div class="sm-shell">
        <header class="sm-header">
          <div class="sm-title-wrap">
            <span class="sm-title">SETTINGS</span>
            <span class="sm-saved">AUTO-SAVED</span>
          </div>
          <nav class="sm-tabs">
            <button type="button" class="sm-tab active" data-tab="crosshair">CROSSHAIR</button>
            <button type="button" class="sm-tab" data-tab="controls">CONTROLS</button>
            <button type="button" class="sm-tab" data-tab="video">VIDEO</button>
            <button type="button" class="sm-tab" data-tab="audio">AUDIO</button>
          </nav>
          <button type="button" class="sm-close-x" aria-label="Close Settings">✕</button>
        </header>

        <div class="sm-body">
          <!-- TAB 1: CROSSHAIR -->
          <section class="sm-pane active" data-pane="crosshair">
            <div class="sm-ch-layout">
              <div class="sm-ch-preview-col">
                <div class="sm-ch-box scene-dust">
                  <div class="sm-ch-target"></div>
                  <div class="sm-ch-reticle">
                    <div class="ch-line ch-t"></div>
                    <div class="ch-line ch-b"></div>
                    <div class="ch-line ch-l"></div>
                    <div class="ch-line ch-r"></div>
                    <div class="ch-dot"></div>
                  </div>
                </div>
                <div class="sm-ch-preview-bar">
                  <div class="sm-scene-swatches">
                    <button type="button" class="sm-sw-scene" data-scene="dark">DARK</button>
                    <button type="button" class="sm-sw-scene active" data-scene="dust">DUST</button>
                    <button type="button" class="sm-sw-scene" data-scene="sky">SKY</button>
                  </div>
                  <button type="button" class="sm-mini-btn" id="btn-test-recoil">TEST RECOIL</button>
                </div>
              </div>

              <div class="sm-grid sm-ch-controls">
                <div class="sm-row sm-span-2">
                  <span class="sm-lbl">STYLE</span>
                  <div class="sm-seg">
                    <button type="button" data-ch-style="static">Classic Static</button>
                    <button type="button" data-ch-style="dynamic">Classic Dynamic</button>
                  </div>
                </div>

                <div class="sm-row sm-span-2">
                  <span class="sm-lbl">COLOR PRESET</span>
                  <div class="sm-color-row">
                    ${CROSSHAIR_PRESETS.map(p => `
                      <button type="button" class="sm-color-dot" data-rgb="${p.r},${p.g},${p.b}" title="${p.name}" style="background:${p.hex}"></button>
                    `).join('')}
                  </div>
                </div>

                <div class="sm-row"><span class="sm-lbl">RED</span><div class="sm-slider-wrap"><input type="range" id="ch-r" min="0" max="255" step="1"><span class="sm-val" id="ch-r-v"></span></div></div>
                <div class="sm-row"><span class="sm-lbl">GREEN</span><div class="sm-slider-wrap"><input type="range" id="ch-g" min="0" max="255" step="1"><span class="sm-val" id="ch-g-v"></span></div></div>
                <div class="sm-row"><span class="sm-lbl">BLUE</span><div class="sm-slider-wrap"><input type="range" id="ch-b" min="0" max="255" step="1"><span class="sm-val" id="ch-b-v"></span></div></div>
                <div class="sm-row"><span class="sm-lbl">ALPHA</span><div class="sm-slider-wrap"><input type="range" id="ch-alpha" min="20" max="100" step="5"><span class="sm-val" id="ch-alpha-v"></span></div></div>

                <div class="sm-row"><span class="sm-lbl">LENGTH</span><div class="sm-slider-wrap"><input type="range" id="ch-len" min="3" max="18" step="1"><span class="sm-val" id="ch-len-v"></span></div></div>
                <div class="sm-row"><span class="sm-lbl">THICKNESS</span><div class="sm-slider-wrap"><input type="range" id="ch-thick" min="1" max="5" step="1"><span class="sm-val" id="ch-thick-v"></span></div></div>
                <div class="sm-row"><span class="sm-lbl">GAP</span><div class="sm-slider-wrap"><input type="range" id="ch-gap" min="-2" max="12" step="1"><span class="sm-val" id="ch-gap-v"></span></div></div>
                <div class="sm-row sm-toggles-inline">
                  <button type="button" class="sm-toggle" id="ch-dot">Center Dot</button>
                  <button type="button" class="sm-toggle" id="ch-outline">Outline</button>
                </div>
              </div>
            </div>
          </section>

          <!-- TAB 2: CONTROLS & MOBILE HUD -->
          <section class="sm-pane" data-pane="controls">
            <div class="sm-grid">
              <div class="sm-row"><span class="sm-lbl">LOOK SENS X</span><div class="sm-slider-wrap"><input type="range" id="ctrl-sx" min="0.2" max="3.0" step="0.05"><span class="sm-val" id="ctrl-sx-v"></span></div></div>
              <div class="sm-row"><span class="sm-lbl">LOOK SENS Y</span><div class="sm-slider-wrap"><input type="range" id="ctrl-sy" min="0.2" max="3.0" step="0.05"><span class="sm-val" id="ctrl-sy-v"></span></div></div>
              <div class="sm-row"><span class="sm-lbl">SCOPE / ADS SENS</span><div class="sm-slider-wrap"><input type="range" id="ctrl-ads" min="0.2" max="1.5" step="0.05"><span class="sm-val" id="ctrl-ads-v"></span></div></div>
              <div class="sm-row">
                <span class="sm-lbl">AUTO-FIRE</span>
                <button type="button" class="sm-toggle" id="ctrl-autofire">OFF</button>
              </div>

              <div class="sm-row sm-span-2">
                <span class="sm-lbl">AIM ASSIST</span>
                <div class="sm-seg">
                  <button type="button" data-aa="off">Off</button>
                  <button type="button" data-aa="low">Low</button>
                  <button type="button" data-aa="medium">Medium</button>
                </div>
              </div>

              <div class="sm-row sm-span-2">
                <span class="sm-lbl">CONTROL PRESET</span>
                <div class="sm-seg">
                  <button type="button" data-preset="standard">2-Finger Standard</button>
                  <button type="button" data-preset="claw3">3-Finger Claw (Top-Left Fire)</button>
                </div>
              </div>

              <div class="sm-row"><span class="sm-lbl">ALL BUTTONS SIZE</span><div class="sm-slider-wrap"><input type="range" id="ctrl-scale" min="70" max="140" step="5"><span class="sm-val" id="ctrl-scale-v"></span></div></div>
              <div class="sm-row"><span class="sm-lbl">BUTTON OPACITY</span><div class="sm-slider-wrap"><input type="range" id="ctrl-op" min="30" max="100" step="5"><span class="sm-val" id="ctrl-op-v"></span></div></div>

              <div class="sm-row sm-span-2">
                <button type="button" class="sm-accent-btn" id="btn-customize-touch">✋ CUSTOMIZE BUTTONS (MOVE · SIZE OF EACH ONE)</button>
              </div>
            </div>
          </section>

          <!-- TAB 3: VIDEO & VIEWMODEL -->
          <section class="sm-pane" data-pane="video">
            <div class="sm-grid">
              <div class="sm-row sm-span-2">
                <span class="sm-lbl">GRAPHICS PRESET</span>
                <div class="sm-seg">
                  <button type="button" data-qual="low">Low</button>
                  <button type="button" data-qual="medium">Medium</button>
                  <button type="button" data-qual="high">High</button>
                </div>
              </div>

              <div class="sm-row">
                <span class="sm-lbl">SHADOWS</span>
                <button type="button" class="sm-toggle" id="vid-shadows">ON</button>
              </div>
              <div class="sm-row">
                <span class="sm-lbl">FPS &amp; FRAME TIME</span>
                <button type="button" class="sm-toggle" id="vid-fps">ON</button>
              </div>

              <div class="sm-row"><span class="sm-lbl">RESOLUTION SCALE</span><div class="sm-slider-wrap"><input type="range" id="vid-res" min="50" max="100" step="5"><span class="sm-val" id="vid-res-v"></span></div></div>
              <div class="sm-row"><span class="sm-lbl">FIELD OF VIEW (FOV)</span><div class="sm-slider-wrap"><input type="range" id="vid-fov" min="65" max="105" step="1"><span class="sm-val" id="vid-fov-v"></span></div></div>

              <div class="sm-row">
                <span class="sm-lbl">WEAPON HAND</span>
                <div class="sm-seg">
                  <button type="button" data-hand="right">Right</button>
                  <button type="button" data-hand="left">Left</button>
                </div>
              </div>

              <div class="sm-row">
                <span class="sm-lbl">VIEWMODEL PRESET</span>
                <div class="sm-seg">
                  <button type="button" data-vm="classic">Classic</button>
                  <button type="button" data-vm="desktop">Desktop</button>
                  <button type="button" data-vm="compact">Compact</button>
                </div>
              </div>
            </div>
          </section>

          <!-- TAB 4: AUDIO -->
          <section class="sm-pane" data-pane="audio">
            <div class="sm-grid">
              <div class="sm-row sm-span-2">
                <span class="sm-lbl">MASTER VOLUME</span>
                <div class="sm-slider-wrap"><input type="range" id="aud-master" min="0" max="100" step="5"><span class="sm-val" id="aud-master-v"></span></div>
              </div>

              <div class="sm-row sm-span-2 sm-audio-test">
                <span class="sm-lbl">GUNSHOTS SFX</span>
                <div class="sm-slider-wrap"><input type="range" id="aud-gun" min="0" max="100" step="5"><span class="sm-val" id="aud-gun-v"></span></div>
                <button type="button" class="sm-mini-btn" id="btn-test-gun">TEST</button>
              </div>

              <div class="sm-row sm-span-2 sm-audio-test">
                <span class="sm-lbl">FOOTSTEPS</span>
                <div class="sm-slider-wrap"><input type="range" id="aud-step" min="0" max="100" step="5"><span class="sm-val" id="aud-step-v"></span></div>
                <button type="button" class="sm-mini-btn" id="btn-test-step">TEST</button>
              </div>

              <div class="sm-row sm-span-2 sm-audio-test">
                <span class="sm-lbl">RADIO / ANNOUNCER</span>
                <div class="sm-slider-wrap"><input type="range" id="aud-radio" min="0" max="100" step="5"><span class="sm-val" id="aud-radio-v"></span></div>
                <div class="sm-btn-pair">
                  <button type="button" class="sm-mini-btn" id="btn-test-bomb">BOMB PLANTED</button>
                  <button type="button" class="sm-mini-btn" id="btn-test-ctwin">CT WIN</button>
                </div>
              </div>

              <div class="sm-row sm-span-2">
                <span class="sm-lbl">UI SOUNDS</span>
                <button type="button" class="sm-toggle" id="aud-ui">ON</button>
              </div>
            </div>
          </section>
        </div>

        <footer class="sm-footer">
          <button type="button" class="sm-btn-ghost" id="btn-reset-all">RESET DEFAULTS</button>
          <button type="button" class="sm-btn-done" id="btn-settings-done">DONE</button>
        </footer>
      </div>
    `;
    parent.appendChild(this.root);

    this.bindTabs();
    this.bindCrosshairControls();
    this.bindControlsTab();
    this.bindVideoTab();
    this.bindAudioTab();

    this.root.querySelector('.sm-close-x')!.addEventListener('click', () => this.close());
    this.root.querySelector('#btn-settings-done')!.addEventListener('click', () => this.close());
    this.root.querySelector('#btn-reset-all')!.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      Settings.resetDefaults();
      this.syncAll();
    });

    Settings.onChange(() => {
      if (!this.root.classList.contains('hidden')) this.syncPreview();
    });

    this.syncAll();
  }

  open(onClose?: () => void) {
    this.onCloseCb = onClose ?? null;
    this.syncAll();
    this.root.classList.remove('hidden');
  }

  show() {
    this.syncAll();
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
    if (this.recoilRaf) {
      cancelAnimationFrame(this.recoilRaf);
      this.recoilRaf = 0;
    }
  }

  close() {
    AudioEngine.playUiClick();
    this.hide();
    const cb = this.onCloseCb;
    this.onCloseCb = null;
    cb?.();
  }

  private bindTabs() {
    this.root.querySelectorAll('.sm-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.unlock();
        AudioEngine.playUiClick();
        this.activeTab = (btn as HTMLElement).dataset.tab as SettingsTab;
        this.root.querySelectorAll('.sm-tab').forEach(t => t.classList.toggle('active', t === btn));
        this.root.querySelectorAll('.sm-pane').forEach(p => {
          p.classList.toggle('active', (p as HTMLElement).dataset.pane === this.activeTab);
        });
      });
    });
  }

  private bindCrosshairControls() {
    this.root.querySelectorAll('[data-scene]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.previewScene = (btn as HTMLElement).dataset.scene as 'dark' | 'dust' | 'sky';
        const box = this.root.querySelector('.sm-ch-box')!;
        box.className = `sm-ch-box scene-${this.previewScene}`;
        this.root.querySelectorAll('[data-scene]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });

    this.root.querySelector('#btn-test-recoil')!.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playShot('ak47', 0.35);
      this.previewRecoilTimer = 0.55;
      if (!this.recoilRaf) {
        let last = performance.now();
        const tick = (now: number) => {
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          this.previewRecoilTimer = Math.max(0, this.previewRecoilTimer - dt);
          this.syncPreview();
          if (this.previewRecoilTimer > 0 && !this.root.classList.contains('hidden')) {
            this.recoilRaf = requestAnimationFrame(tick);
          } else {
            this.recoilRaf = 0;
          }
        };
        this.recoilRaf = requestAnimationFrame(tick);
      }
    });

    this.root.querySelectorAll('[data-ch-style]').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.playUiClick();
        Settings.updateCrosshair({ style: (btn as HTMLElement).dataset.chStyle as 'static' | 'dynamic' });
        this.syncAll();
      });
    });

    this.root.querySelectorAll('[data-rgb]').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.playUiClick();
        const [r, g, b] = (btn as HTMLElement).dataset.rgb!.split(',').map(Number);
        Settings.updateCrosshair({ r, g, b });
        this.syncAll();
      });
    });

    const bindChSlider = (sel: string, key: 'r' | 'g' | 'b' | 'length' | 'thickness' | 'gap' | 'alpha', div = 1) => {
      const el = this.root.querySelector(sel) as HTMLInputElement;
      el.addEventListener('input', () => {
        Settings.updateCrosshair({ [key]: Number(el.value) / div });
        this.syncCrosshairLabels();
      });
    };
    bindChSlider('#ch-r', 'r');
    bindChSlider('#ch-g', 'g');
    bindChSlider('#ch-b', 'b');
    bindChSlider('#ch-alpha', 'alpha', 100);
    bindChSlider('#ch-len', 'length');
    bindChSlider('#ch-thick', 'thickness');
    bindChSlider('#ch-gap', 'gap');

    this.root.querySelector('#ch-dot')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      Settings.updateCrosshair({ dot: !Settings.data.crosshair.dot });
      this.syncAll();
    });
    this.root.querySelector('#ch-outline')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      Settings.updateCrosshair({ outline: !Settings.data.crosshair.outline });
      this.syncAll();
    });
  }

  private bindControlsTab() {
    const bindNum = (sel: string, fn: (v: number) => void) => {
      const el = this.root.querySelector(sel) as HTMLInputElement;
      el.addEventListener('input', () => {
        fn(Number(el.value));
        this.syncAllLabels();
      });
    };
    bindNum('#ctrl-sx', v => Settings.update({ sensX: v }));
    bindNum('#ctrl-sy', v => Settings.update({ sensY: v }));
    bindNum('#ctrl-ads', v => Settings.update({ adsSens: v }));
    bindNum('#ctrl-scale', v => Settings.update({ touchButtonScale: v / 100 }));
    bindNum('#ctrl-op', v => Settings.update({ touchButtonOpacity: v / 100 }));

    this.root.querySelector('#ctrl-autofire')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      Settings.update({ autoFire: !Settings.data.autoFire });
      this.syncAll();
    });
    this.root.querySelectorAll('[data-aa]').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.playUiClick();
        Settings.update({ aimAssist: (btn as HTMLElement).dataset.aa as 'off' | 'low' | 'medium' });
        this.syncAll();
      });
    });
    this.root.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.playUiClick();
        Settings.update({ controlPreset: (btn as HTMLElement).dataset.preset as 'standard' | 'claw3' });
        this.syncAll();
      });
    });
    this.root.querySelector('#btn-customize-touch')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      this.hide();
      this.onCustomizeTouch?.();
    });
  }

  private bindVideoTab() {
    this.root.querySelectorAll('[data-qual]').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.playUiClick();
        Settings.update({ quality: (btn as HTMLElement).dataset.qual as 'low' | 'medium' | 'high' });
        this.syncAll();
      });
    });
    this.root.querySelector('#vid-shadows')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      Settings.update({ shadows: !Settings.data.shadows });
      this.syncAll();
    });
    this.root.querySelector('#vid-fps')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      Settings.update({ showFps: !Settings.data.showFps });
      this.syncAll();
    });
    (this.root.querySelector('#vid-res') as HTMLInputElement).addEventListener('input', e => {
      Settings.update({ resScale: Number((e.target as HTMLInputElement).value) / 100 });
      this.syncAllLabels();
    });
    (this.root.querySelector('#vid-fov') as HTMLInputElement).addEventListener('input', e => {
      Settings.update({ fov: Number((e.target as HTMLInputElement).value) });
      this.syncAllLabels();
    });
    this.root.querySelectorAll('[data-hand]').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.playUiClick();
        Settings.update({ weaponHand: (btn as HTMLElement).dataset.hand as 'right' | 'left' });
        this.syncAll();
      });
    });
    this.root.querySelectorAll('[data-vm]').forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.playUiClick();
        Settings.update({ viewmodelPreset: (btn as HTMLElement).dataset.vm as 'classic' | 'desktop' | 'compact' });
        this.syncAll();
      });
    });
  }

  private bindAudioTab() {
    const bindAud = (sel: string, key: 'masterVolume' | 'gunshotVolume' | 'footstepsVolume' | 'radioVolume') => {
      const el = this.root.querySelector(sel) as HTMLInputElement;
      el.addEventListener('input', () => {
        Settings.update({ [key]: Number(el.value) / 100 });
        this.syncAllLabels();
      });
    };
    bindAud('#aud-master', 'masterVolume');
    bindAud('#aud-gun', 'gunshotVolume');
    bindAud('#aud-step', 'footstepsVolume');
    bindAud('#aud-radio', 'radioVolume');

    this.root.querySelector('#aud-ui')!.addEventListener('click', () => {
      Settings.update({ uiSounds: !Settings.data.uiSounds });
      AudioEngine.playUiClick();
      this.syncAll();
    });

    this.root.querySelector('#btn-test-gun')!.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playShot('ak47', 0.85);
    });
    this.root.querySelector('#btn-test-step')!.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playFootstep(true);
      setTimeout(() => AudioEngine.playFootstep(false), 240);
    });
    this.root.querySelector('#btn-test-bomb')!.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playRadio('bomb_planted');
    });
    this.root.querySelector('#btn-test-ctwin')!.addEventListener('click', () => {
      AudioEngine.unlock();
      AudioEngine.playRadio('ct_win');
    });
  }

  private syncPreview() {
    const ch = Settings.data.crosshair;
    const ret = this.root.querySelector('.sm-ch-reticle') as HTMLElement;
    const dynBoost = ch.style === 'dynamic' ? Math.sin(this.previewRecoilTimer * 18) * 6 + this.previewRecoilTimer * 16 : 0;
    const gap = Math.max(0, Math.round(ch.gap + Math.max(0, dynBoost)));

    ret.style.setProperty('--ch-color', getCrosshairColor(ch));
    ret.style.setProperty('--ch-size', `${ch.length}px`);
    ret.style.setProperty('--ch-gap', `${gap}px`);
    ret.style.setProperty('--ch-thick', `${ch.thickness}px`);
    ret.classList.toggle('no-outline', !ch.outline);

    const dot = ret.querySelector('.ch-dot') as HTMLElement;
    const ds = Math.max(2, ch.thickness + 1);
    dot.style.width = `${ds}px`;
    dot.style.height = `${ds}px`;
    dot.style.left = `${-ds / 2}px`;
    dot.style.top = `${-ds / 2}px`;
    dot.style.display = ch.dot ? 'block' : 'none';
  }

  private syncCrosshairLabels() {
    const ch = Settings.data.crosshair;
    this.root.querySelector('#ch-r-v')!.textContent = String(ch.r);
    this.root.querySelector('#ch-g-v')!.textContent = String(ch.g);
    this.root.querySelector('#ch-b-v')!.textContent = String(ch.b);
    this.root.querySelector('#ch-alpha-v')!.textContent = `${Math.round(ch.alpha * 100)}%`;
    this.root.querySelector('#ch-len-v')!.textContent = `${ch.length}px`;
    this.root.querySelector('#ch-thick-v')!.textContent = `${ch.thickness}px`;
    this.root.querySelector('#ch-gap-v')!.textContent = `${ch.gap}px`;
    this.syncPreview();
  }

  private syncAllLabels() {
    const s = Settings.data;
    this.root.querySelector('#ctrl-sx-v')!.textContent = s.sensX.toFixed(2);
    this.root.querySelector('#ctrl-sy-v')!.textContent = s.sensY.toFixed(2);
    this.root.querySelector('#ctrl-ads-v')!.textContent = s.adsSens.toFixed(2);
    this.root.querySelector('#ctrl-scale-v')!.textContent = `${Math.round(s.touchButtonScale * 100)}%`;
    this.root.querySelector('#ctrl-op-v')!.textContent = `${Math.round(s.touchButtonOpacity * 100)}%`;
    this.root.querySelector('#vid-res-v')!.textContent = `${Math.round(s.resScale * 100)}%`;
    this.root.querySelector('#vid-fov-v')!.textContent = `${Math.round(s.fov)}°`;
    this.root.querySelector('#aud-master-v')!.textContent = `${Math.round(s.masterVolume * 100)}%`;
    this.root.querySelector('#aud-gun-v')!.textContent = `${Math.round(s.gunshotVolume * 100)}%`;
    this.root.querySelector('#aud-step-v')!.textContent = `${Math.round(s.footstepsVolume * 100)}%`;
    this.root.querySelector('#aud-radio-v')!.textContent = `${Math.round(s.radioVolume * 100)}%`;
  }

  private syncAll() {
    const s = Settings.data;
    const ch = s.crosshair;

    // Crosshair
    (this.root.querySelector('#ch-r') as HTMLInputElement).value = String(ch.r);
    (this.root.querySelector('#ch-g') as HTMLInputElement).value = String(ch.g);
    (this.root.querySelector('#ch-b') as HTMLInputElement).value = String(ch.b);
    (this.root.querySelector('#ch-alpha') as HTMLInputElement).value = String(Math.round(ch.alpha * 100));
    (this.root.querySelector('#ch-len') as HTMLInputElement).value = String(ch.length);
    (this.root.querySelector('#ch-thick') as HTMLInputElement).value = String(ch.thickness);
    (this.root.querySelector('#ch-gap') as HTMLInputElement).value = String(ch.gap);
    this.root.querySelectorAll('[data-ch-style]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.chStyle === ch.style));
    this.root.querySelectorAll('[data-rgb]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.rgb === `${ch.r},${ch.g},${ch.b}`));
    const dotBtn = this.root.querySelector('#ch-dot')!;
    dotBtn.classList.toggle('on', ch.dot);
    dotBtn.textContent = ch.dot ? 'Dot: ON' : 'Dot: OFF';
    const outBtn = this.root.querySelector('#ch-outline')!;
    outBtn.classList.toggle('on', ch.outline);
    outBtn.textContent = ch.outline ? 'Outline: ON' : 'Outline: OFF';
    this.syncCrosshairLabels();

    // Controls
    (this.root.querySelector('#ctrl-sx') as HTMLInputElement).value = String(s.sensX);
    (this.root.querySelector('#ctrl-sy') as HTMLInputElement).value = String(s.sensY);
    (this.root.querySelector('#ctrl-ads') as HTMLInputElement).value = String(s.adsSens);
    (this.root.querySelector('#ctrl-scale') as HTMLInputElement).value = String(Math.round(s.touchButtonScale * 100));
    (this.root.querySelector('#ctrl-op') as HTMLInputElement).value = String(Math.round(s.touchButtonOpacity * 100));
    const afBtn = this.root.querySelector('#ctrl-autofire')!;
    afBtn.classList.toggle('on', s.autoFire);
    afBtn.textContent = s.autoFire ? 'ON' : 'OFF';
    this.root.querySelectorAll('[data-aa]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.aa === s.aimAssist));
    this.root.querySelectorAll('[data-preset]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.preset === s.controlPreset));

    // Video
    this.root.querySelectorAll('[data-qual]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.qual === s.quality));
    const shBtn = this.root.querySelector('#vid-shadows')!;
    shBtn.classList.toggle('on', s.shadows);
    shBtn.textContent = s.shadows ? 'ON' : 'OFF';
    const fpsBtn = this.root.querySelector('#vid-fps')!;
    fpsBtn.classList.toggle('on', s.showFps);
    fpsBtn.textContent = s.showFps ? 'ON' : 'OFF';
    (this.root.querySelector('#vid-res') as HTMLInputElement).value = String(Math.round(s.resScale * 100));
    (this.root.querySelector('#vid-fov') as HTMLInputElement).value = String(Math.round(s.fov));
    this.root.querySelectorAll('[data-hand]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.hand === s.weaponHand));
    this.root.querySelectorAll('[data-vm]').forEach(b => b.classList.toggle('active', (b as HTMLElement).dataset.vm === s.viewmodelPreset));

    // Audio
    (this.root.querySelector('#aud-master') as HTMLInputElement).value = String(Math.round(s.masterVolume * 100));
    (this.root.querySelector('#aud-gun') as HTMLInputElement).value = String(Math.round(s.gunshotVolume * 100));
    (this.root.querySelector('#aud-step') as HTMLInputElement).value = String(Math.round(s.footstepsVolume * 100));
    (this.root.querySelector('#aud-radio') as HTMLInputElement).value = String(Math.round(s.radioVolume * 100));
    const uiBtn = this.root.querySelector('#aud-ui')!;
    uiBtn.classList.toggle('on', s.uiSounds);
    uiBtn.textContent = s.uiSounds ? 'ON' : 'OFF';

    this.syncAllLabels();
  }
}
