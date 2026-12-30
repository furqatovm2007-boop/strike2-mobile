import { InputState } from '../engine/InputState';
import { AudioEngine } from '../audio/AudioEngine';

/**
 * Keyboard + mouse controls for PC.
 *
 * WASD / arrows move, Shift walks, Ctrl (hold) or C (toggle) crouches, Space jumps,
 * mouse looks (pointer lock), LMB fires, RMB scopes, wheel / Q switch weapons,
 * 1-5 pick a slot (4, 5 and G are grenades), R reloads, F inspects, E plants/defuses.
 * Esc frees the mouse, which opens the pause menu (see `onUserUnlock`).
 */
export class DesktopControls {
  private keys = new Set<string>();
  locked = false;
  enabled = true;
  /** A real mouse has been used: hide the touch buttons. */
  mouseMode = false;
  private crouchToggle = false;
  private releasing = false;
  /** Pointer lock lost because the player pressed Esc (not because the game opened a menu). */
  onUserUnlock?: () => void;
  onMouseDetected?: () => void;
  /** Extra check from the game: may a click capture the mouse right now? */
  canCapture: () => boolean = () => true;
  private hint: HTMLDivElement;

  constructor(private canvas: HTMLCanvasElement, private input: InputState) {
    this.hint = document.createElement('div');
    this.hint.className = 'mouse-hint hidden';
    this.hint.innerHTML = '<b>CLICK</b> TO PLAY · <kbd>WASD</kbd> MOVE · <kbd>MOUSE</kbd> AIM · <kbd>B</kbd> BUY · <kbd>ESC</kbd> MENU';
    document.body.appendChild(this.hint);

    window.addEventListener('keydown', e => {
      if (!this.enabled || this.typing(e)) return;
      if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.input.jumpPressed = true;
      if (e.code === 'KeyR') this.input.reloadPressed = true;
      if (e.code === 'KeyF') this.input.inspectPressed = true;
      if (e.code === 'KeyE') { this.input.usePressed = true; this.input.useHeld = true; }
      if (e.code === 'Digit1') this.input.slotRequest = 1;
      if (e.code === 'Digit2') this.input.slotRequest = 2;
      if (e.code === 'Digit3') this.input.slotRequest = 3;
      if (e.code === 'Digit4' || e.code === 'Digit5' || e.code === 'KeyG') this.input.slotRequest = 4;
      if (e.code === 'KeyQ') this.input.nextWeapon = true;
      if (e.code === 'KeyC') this.crouchToggle = !this.crouchToggle;
    });

    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE') this.input.useHeld = false;
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.input.fire = false; this.input.useHeld = false; });

    // Listen on the whole window: HUD layers sit on top of the canvas and would swallow canvas clicks
    window.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return;
      this.detectMouse();
      if (!this.enabled) return;
      if (!this.locked) {
        const t = e.target as HTMLElement;
        if (t.closest('button, input, select, textarea, a, label, [role="button"], .buy-menu, .og-board')) return;
        if (!this.canCapture()) return;
        AudioEngine.unlock();
        this.lock();
        return; // the first click only captures the mouse
      }
      if (e.button === 0) this.input.fire = true;
      if (e.button === 2) this.input.altFirePressed = true;
    });

    window.addEventListener('pointerup', e => {
      if (e.pointerType === 'mouse' && e.button === 0) this.input.fire = false;
    });

    window.addEventListener('mousemove', e => {
      if (!this.locked || !this.enabled) return;
      this.input.addLook(e.movementX * 0.0022, e.movementY * 0.0022);
    });

    window.addEventListener('wheel', e => {
      if (!this.enabled || !this.locked) return;
      if (Math.abs(e.deltaY) > 4) this.input.nextWeapon = true;
    }, { passive: true });

    window.addEventListener('contextmenu', e => { if (this.locked || e.target === canvas) e.preventDefault(); });

    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.input.fire = false;
      if (was && !this.locked && !this.releasing && this.enabled) this.onUserUnlock?.();
      this.releasing = false;
      this.syncHint();
    });
  }

  private typing(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }

  private detectMouse() {
    if (this.mouseMode) return;
    this.mouseMode = true;
    this.onMouseDetected?.();
    this.syncHint();
  }

  lock() {
    const p = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
    p?.catch?.(() => {});
  }

  /** Frees the mouse for a game menu (does not count as the player pressing Esc). */
  release() {
    if (document.pointerLockElement) { this.releasing = true; document.exitPointerLock(); }
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) { this.keys.clear(); this.crouchToggle = false; }
    this.syncHint();
  }

  /** Show the "click to play" strip only for mouse players who are in a match but not captured. */
  syncHint() {
    this.hint.classList.toggle('hidden', !(this.mouseMode && this.enabled && !this.locked && this.canCapture()));
  }

  /** Syncs continuous keyboard axes into InputState each frame. */
  poll() {
    if (!this.enabled) return;
    let x = 0, y = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;

    if (x !== 0 || y !== 0 || this.locked || this.keys.size || this.crouchToggle) {
      this.input.moveX = x;
      this.input.moveY = y;
      this.input.walk = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      this.input.crouch = this.crouchToggle || this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    }
  }
}
