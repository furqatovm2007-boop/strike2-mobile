import { ICONS } from './Icons';
import { InputState } from '../engine/InputState';
import { AudioEngine } from '../audio/AudioEngine';
import { Settings } from '../engine/Settings';

/**
 * Ergonomic CS2 Mobile Multi-Touch Controller:
 * - Supports "2-Finger Standard" and "3-Finger Claw" presets
 * - Live button size & opacity scaling via CSS variables
 * - Built-in "Customize Touch Layout" drag-to-reposition editor saved in localStorage
 */
export class TouchControls {
  readonly root: HTMLDivElement;
  private joyBase: HTMLDivElement;
  private joyStick: HTMLDivElement;
  private sprintRing: HTMLDivElement;
  private scopeBtn: HTMLButtonElement;
  private reloadBtn: HTMLButtonElement;
  private editorBar: HTMLDivElement;
  private sizeSlider: HTMLInputElement;
  private opacitySlider: HTMLInputElement;
  private sizeValEl: HTMLSpanElement;
  /** Layout editor: button whose own size the slider changes (null = all buttons). */
  private selected: string | null = null;
  private opValEl: HTMLSpanElement;

  private joyId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;

  private lookId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;

  private fireId: number | null = null;
  private fireLastX = 0;
  private fireLastY = 0;

  private isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  private forceVisible: boolean | null = null;
  private editing = false;
  private onEditorDone: (() => void) | null = null;

  constructor(parent: HTMLElement, private input: InputState) {
    this.root = document.createElement('div');
    this.root.className = 'touch-layer';
    this.root.innerHTML = `
      <div class="touch-pad-left">
        <div class="joy-base" data-drag-id="joy">
          <div class="joy-sprint-ring">${ICONS.sprint}</div>
          <div class="joy-stick"></div>
        </div>
      </div>
      <div class="touch-pad-right"></div>

      <button class="tbtn tbtn-fire" data-act="fire" data-drag-id="fire" aria-label="Fire">${ICONS.fire}</button>
      <button class="tbtn tbtn-fire-left" data-act="fireLeft" data-drag-id="fireLeft" aria-label="Left Fire">${ICONS.fire}</button>
      <button class="tbtn tbtn-scope" data-act="scope" data-drag-id="scope" aria-label="Aim or Heavy Stab">${ICONS.scope}</button>
      <button class="tbtn tbtn-reload" data-act="reload" data-drag-id="reload" aria-label="Reload">${ICONS.reload}</button>
      <button class="tbtn tbtn-crouch" data-act="crouch" data-drag-id="crouch" aria-label="Crouch">${ICONS.crouch}</button>
      <button class="tbtn tbtn-jump" data-act="jump" data-drag-id="jump" aria-label="Jump">${ICONS.jump}</button>
      <button class="tbtn tbtn-inspect" data-act="inspect" data-drag-id="inspect" aria-label="Inspect Weapon">${ICONS.inspect}</button>

      <div class="touch-editor-bar">
        <div class="te-title">DRAG TO MOVE · TAP A BUTTON TO RESIZE ONLY IT</div>
        <button type="button" class="te-btn te-all">ALL</button>
        <label class="te-ctrl"><span class="te-size-lbl">SIZE · ALL</span>
          <input type="range" class="te-size" min="60" max="180" step="5" value="100" />
          <span class="te-size-val">100%</span>
        </label>
        <label class="te-ctrl">OPACITY
          <input type="range" class="te-opacity" min="30" max="100" step="5" value="88" />
          <span class="te-op-val">88%</span>
        </label>
        <button type="button" class="te-btn te-reset">RESET</button>
        <button type="button" class="te-btn te-save">SAVE &amp; BACK</button>
      </div>
    `;
    parent.appendChild(this.root);

    this.joyBase = this.root.querySelector('.joy-base')!;
    this.joyStick = this.root.querySelector('.joy-stick')!;
    this.sprintRing = this.root.querySelector('.joy-sprint-ring')!;
    this.scopeBtn = this.root.querySelector('[data-act="scope"]')!;
    this.reloadBtn = this.root.querySelector('[data-act="reload"]')!;
    this.editorBar = this.root.querySelector('.touch-editor-bar')!;
    this.sizeSlider = this.root.querySelector('.te-size')!;
    this.opacitySlider = this.root.querySelector('.te-opacity')!;
    this.sizeValEl = this.root.querySelector('.te-size-val')!;
    this.opValEl = this.root.querySelector('.te-op-val')!;

    this.bindJoystick();
    this.bindLookPad();
    this.bindButtons();
    this.bindLayoutEditor();
    this.syncLayout();

    Settings.onChange(() => this.syncLayout());
    window.addEventListener('resize', () => this.syncVisibility());
    this.syncVisibility();
  }

  /** Updates context-sensitive button labels (e.g. ADS -> STAB when knife is out). */
  setWeaponContext(opts: { isMelee: boolean; isGrenade: boolean }) {
    this.scopeBtn.innerHTML = opts.isMelee ? ICONS.stab : ICONS.scope;
    this.scopeBtn.style.display = opts.isGrenade ? 'none' : 'flex';
    this.reloadBtn.style.display = (opts.isMelee || opts.isGrenade) ? 'none' : 'flex';
  }

  setVisible(force: boolean | null) {
    this.forceVisible = force;
    this.syncVisibility();
  }

  /** Enters interactive drag-to-reposition mode for all mobile buttons. */
  enterLayoutEditor(onDone: () => void) {
    this.editing = true;
    this.onEditorDone = onDone;
    this.input.fire = false;
    this.input.moveX = 0;
    this.input.moveY = 0;
    this.root.classList.add('layout-editing', 'visible');
    this.scopeBtn.style.display = 'flex';
    this.reloadBtn.style.display = 'flex';
    this.syncLayout();
  }

  exitLayoutEditor() {
    if (!this.editing) return;
    this.editing = false;
    this.selected = null;
    this.root.classList.remove('layout-editing');
    this.syncVisibility();
    const done = this.onEditorDone;
    this.onEditorDone = null;
    done?.();
  }

  private syncLayout() {
    const s = Settings.data;
    this.root.classList.toggle('left-handed', s.leftHanded);
    this.root.classList.toggle('preset-claw3', s.controlPreset === 'claw3');
    this.root.style.setProperty('--tbtn-scale', String(s.touchButtonScale));
    this.root.style.setProperty('--tbtn-opacity', String(s.touchButtonOpacity));

    const size = this.selected ? (s.touchSizes[this.selected] ?? 1) : s.touchButtonScale;
    this.sizeSlider.value = String(Math.round(size * 100));
    this.opacitySlider.value = String(Math.round(s.touchButtonOpacity * 100));
    this.sizeValEl.textContent = `${Math.round(size * 100)}%`;
    this.editorBar.querySelector('.te-size-lbl')!.textContent = `SIZE · ${this.selected ? this.selected.replace(/([A-Z])/g, ' $1').toUpperCase() : 'ALL'}`;
    this.editorBar.querySelector('.te-all')!.classList.toggle('on', !this.selected);
    this.opValEl.textContent = `${Math.round(s.touchButtonOpacity * 100)}%`;

    // Apply or clear saved custom button positions
    this.root.querySelectorAll<HTMLElement>('[data-drag-id]').forEach(el => {
      const id = el.dataset.dragId!;
      el.style.setProperty('--tbtn-own', String(s.touchSizes[id] ?? 1));
      el.classList.toggle('te-selected', this.editing && id === this.selected);
      const saved = s.touchPositions[id];
      if (saved) {
        el.style.left = `${saved.x}%`;
        el.style.top = `${saved.y}%`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.transform = `translate(-50%, -50%) scale(var(--tbtn-scale, 1))`;
      } else {
        el.style.left = '';
        el.style.top = '';
        el.style.right = '';
        el.style.bottom = '';
        el.style.transform = '';
      }
    });
  }

  syncVisibility() {
    if (this.editing) {
      this.root.classList.add('visible');
      return;
    }
    const show = this.forceVisible !== null
      ? this.forceVisible
      : (this.isTouchDevice || window.innerWidth <= 900);
    this.root.classList.toggle('visible', show);
  }

  private bindLayoutEditor() {
    // Size & Opacity live sliders
    this.sizeSlider.addEventListener('input', () => {
      const v = Number(this.sizeSlider.value) / 100;
      if (this.selected) Settings.update({ touchSizes: { ...Settings.data.touchSizes, [this.selected]: v } });
      else Settings.update({ touchButtonScale: v });
    });
    this.editorBar.querySelector('.te-all')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      this.selected = null;
      this.syncLayout();
    });
    this.opacitySlider.addEventListener('input', () => {
      Settings.update({ touchButtonOpacity: Number(this.opacitySlider.value) / 100 });
    });
    this.editorBar.querySelector('.te-reset')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      this.selected = null;
      Settings.update({ touchButtonScale: 1.0, touchButtonOpacity: 0.88, touchPositions: {}, touchSizes: {} });
    });
    this.editorBar.querySelector('.te-save')!.addEventListener('click', () => {
      AudioEngine.playUiClick();
      this.exitLayoutEditor();
    });

    // Pointer drag (works for both mouse & touch) on every draggable button/joystick
    this.root.querySelectorAll<HTMLElement>('[data-drag-id]').forEach(el => {
      const id = el.dataset.dragId!;
      let dragging = false;
      let pointerId: number | null = null;

      el.addEventListener('pointerdown', e => {
        if (!this.editing) return;
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        pointerId = e.pointerId;
        if (this.selected !== id) { this.selected = id; this.syncLayout(); }
        el.classList.add('dragging');
        el.setPointerCapture?.(e.pointerId);
      });

      el.addEventListener('pointermove', e => {
        if (!this.editing || !dragging || e.pointerId !== pointerId) return;
        e.preventDefault();
        const rect = this.root.getBoundingClientRect();
        const px = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
        const py = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
        el.style.left = `${px}%`;
        el.style.top = `${py}%`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.transform = `translate(-50%, -50%) scale(var(--tbtn-scale, 1))`;
      });

      const finish = (e: PointerEvent) => {
        if (!dragging || e.pointerId !== pointerId) return;
        dragging = false;
        pointerId = null;
        el.classList.remove('dragging');
        const rect = this.root.getBoundingClientRect();
        const px = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
        const py = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
        Settings.setTouchPosition(id, {
          x: Math.round(px * 10) / 10,
          y: Math.round(py * 10) / 10,
        });
      };

      el.addEventListener('pointerup', finish);
      el.addEventListener('pointercancel', finish);
    });
  }

  private bindJoystick() {
    const pad = this.root.querySelector('.touch-pad-left') as HTMLElement;
    const maxR = 44;

    pad.addEventListener('touchstart', e => {
      if (this.editing) return;
      e.preventDefault();
      AudioEngine.unlock();
      this.isTouchDevice = true;
      this.syncVisibility();
      for (const t of Array.from(e.changedTouches)) {
        if (this.joyId === null) {
          this.joyId = t.identifier;
          this.joyOriginX = t.clientX;
          this.joyOriginY = t.clientY;
          if (!Settings.data.touchPositions.joy) {
            const rect = pad.getBoundingClientRect();
            const bx = Math.max(58, Math.min(rect.width - 58, t.clientX - rect.left));
            const by = Math.max(58, Math.min(rect.height - 76, t.clientY - rect.top));
            this.joyBase.style.left = `${bx - 52}px`;
            this.joyBase.style.top = `${by - 52}px`;
            this.joyBase.style.bottom = 'auto';
          }
          this.joyStick.style.transform = 'translate(-50%, -50%)';
        }
      }
    }, { passive: false });

    pad.addEventListener('touchmove', e => {
      if (this.editing) return;
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.joyId) continue;
        let dx = t.clientX - this.joyOriginX;
        let dy = t.clientY - this.joyOriginY;
        const dist = Math.hypot(dx, dy);
        const sprinting = dy < -maxR * 0.92 && Math.abs(dx) < maxR * 0.55;
        if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
        this.input.moveX = dx / maxR;
        this.input.moveY = -dy / maxR;
        this.input.sprint = sprinting;
        this.sprintRing.classList.toggle('active', sprinting);
        this.joyStick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      }
    }, { passive: false });

    const release = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joyId) {
          this.joyId = null;
          this.input.moveX = 0;
          this.input.moveY = 0;
          this.input.sprint = false;
          this.sprintRing.classList.remove('active');
          this.joyStick.style.transform = 'translate(-50%, -50%)';
        }
      }
    };
    pad.addEventListener('touchend', release);
    pad.addEventListener('touchcancel', release);
  }

  private bindLookPad() {
    const pad = this.root.querySelector('.touch-pad-right') as HTMLElement;
    const LOOK_SCALE = 0.0052;

    pad.addEventListener('touchstart', e => {
      if (this.editing) return;
      e.preventDefault();
      AudioEngine.unlock();
      this.isTouchDevice = true;
      this.syncVisibility();
      for (const t of Array.from(e.changedTouches)) {
        if (this.lookId === null) {
          this.lookId = t.identifier;
          this.lookLastX = t.clientX;
          this.lookLastY = t.clientY;
        }
      }
    }, { passive: false });

    pad.addEventListener('touchmove', e => {
      if (this.editing) return;
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.lookId) continue;
        const dx = t.clientX - this.lookLastX;
        const dy = t.clientY - this.lookLastY;
        this.lookLastX = t.clientX;
        this.lookLastY = t.clientY;
        this.input.addLook(dx * LOOK_SCALE, dy * LOOK_SCALE);
      }
    }, { passive: false });

    const release = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookId) this.lookId = null;
      }
    };
    pad.addEventListener('touchend', release);
    pad.addEventListener('touchcancel', release);
  }

  private bindButtons() {
    const btnFire = this.root.querySelector('[data-act="fire"]') as HTMLElement;
    btnFire.addEventListener('touchstart', e => {
      if (this.editing) return;
      e.preventDefault(); e.stopPropagation();
      AudioEngine.unlock();
      const t = e.changedTouches[0];
      this.fireId = t.identifier;
      this.fireLastX = t.clientX;
      this.fireLastY = t.clientY;
      this.input.fire = true;
      btnFire.classList.add('pressed');
    }, { passive: false });

    btnFire.addEventListener('touchmove', e => {
      if (this.editing) return;
      e.preventDefault(); e.stopPropagation();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.fireId) continue;
        const dx = t.clientX - this.fireLastX;
        const dy = t.clientY - this.fireLastY;
        this.fireLastX = t.clientX;
        this.fireLastY = t.clientY;
        this.input.addLook(dx * 0.0046, dy * 0.0046);
      }
    }, { passive: false });

    const stopFire = (e: Event) => {
      if (this.editing) return;
      e.preventDefault();
      this.fireId = null;
      this.input.fire = false;
      btnFire.classList.remove('pressed');
    };
    btnFire.addEventListener('touchend', stopFire);
    btnFire.addEventListener('touchcancel', stopFire);
    btnFire.addEventListener('mousedown', e => {
      if (this.editing) return;
      e.stopPropagation();
      AudioEngine.unlock();
      this.input.fire = true;
      btnFire.classList.add('pressed');
    });
    window.addEventListener('mouseup', () => {
      if (this.fireId === null) {
        this.input.fire = false;
        btnFire.classList.remove('pressed');
      }
    });

    const btnFireL = this.root.querySelector('[data-act="fireLeft"]') as HTMLElement;
    btnFireL.addEventListener('touchstart', e => {
      if (this.editing) return;
      e.preventDefault(); e.stopPropagation();
      AudioEngine.unlock();
      this.input.fire = true;
      btnFireL.classList.add('pressed');
    }, { passive: false });
    btnFireL.addEventListener('touchend', e => {
      if (this.editing) return;
      e.preventDefault();
      this.input.fire = false;
      btnFireL.classList.remove('pressed');
    });
    btnFireL.addEventListener('touchcancel', () => {
      this.input.fire = false;
      btnFireL.classList.remove('pressed');
    });

    const tap = (sel: string, fn: () => void) => {
      const el = this.root.querySelector(sel) as HTMLElement;
      el.addEventListener('touchstart', e => {
        if (this.editing) return;
        e.preventDefault(); e.stopPropagation();
        AudioEngine.unlock();
        fn();
      }, { passive: false });
      el.addEventListener('click', e => {
        if (this.editing) return;
        e.stopPropagation();
        AudioEngine.unlock();
        fn();
      });
    };

    tap('[data-act="scope"]', () => { this.input.altFirePressed = true; });
    tap('[data-act="reload"]', () => { this.input.reloadPressed = true; });
    tap('[data-act="jump"]', () => { this.input.jumpPressed = true; });
    tap('[data-act="inspect"]', () => { this.input.inspectPressed = true; });
    tap('[data-act="crouch"]', () => this.setCrouch(!this.input.crouch));
  }

  setCrouch(on: boolean) {
    this.input.crouch = on;
    this.root.querySelector('[data-act="crouch"]')?.classList.toggle('pressed', on);
  }
}
