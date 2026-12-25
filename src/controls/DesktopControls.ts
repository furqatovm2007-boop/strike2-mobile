import { InputState } from '../engine/InputState';
import { AudioEngine } from '../audio/AudioEngine';

/**
 * Desktop Keyboard + Mouse (Pointer Lock) controls for PC testing & play.
 */
export class DesktopControls {
  private keys = new Set<string>();
  locked = false;
  enabled = true;

  constructor(canvas: HTMLCanvasElement, private input: InputState) {
    window.addEventListener('keydown', e => {
      if (!this.enabled) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.input.jumpPressed = true;
      if (e.code === 'KeyR') this.input.reloadPressed = true;
      if (e.code === 'KeyF') this.input.inspectPressed = true;
      if (e.code === 'KeyE') { this.input.usePressed = true; this.input.useHeld = true; }
      if (e.code === 'Digit1') this.input.slotRequest = 1;
      if (e.code === 'Digit2') this.input.slotRequest = 2;
      if (e.code === 'Digit3') this.input.slotRequest = 3;
      if (e.code === 'Digit4') this.input.slotRequest = 4;
      if (e.code === 'KeyQ') this.input.nextWeapon = true;
      if (e.code === 'KeyC') this.input.crouch = !this.input.crouch;
    });

    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE') this.input.useHeld = false;
    });

    canvas.addEventListener('mousedown', e => {
      if (!this.enabled) return;
      AudioEngine.unlock();
      if (!this.locked && canvas.requestPointerLock) {
        canvas.requestPointerLock();
      }
      if (e.button === 0) this.input.fire = true;
      if (e.button === 2) this.input.altFirePressed = true;
    });

    window.addEventListener('mouseup', e => {
      if (e.button === 0) this.input.fire = false;
    });

    canvas.addEventListener('wheel', e => {
      if (!this.enabled) return;
      if (Math.abs(e.deltaY) > 4) this.input.nextWeapon = true;
    }, { passive: true });

    canvas.addEventListener('contextmenu', e => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
    });

    window.addEventListener('mousemove', e => {
      if (!this.locked || !this.enabled) return;
      this.input.addLook(e.movementX * 0.0022, e.movementY * 0.0022);
    });
  }

  /** Syncs continuous keyboard axes into InputState each frame. */
  poll() {
    if (!this.enabled) return;
    let x = 0, y = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;

    if (x !== 0 || y !== 0 || this.locked) {
      this.input.moveX = x;
      this.input.moveY = y;
      this.input.walk = this.keys.has('ShiftLeft');
      if (this.keys.has('ControlLeft')) this.input.crouch = true;
    }
  }
}
