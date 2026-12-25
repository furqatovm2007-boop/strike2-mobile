/**
 * Unified input state written by TouchControls / DesktopControls
 * and consumed by PlayerController & ViewmodelController each frame.
 */
export class InputState {
  /** Movement axes in [-1,1]: x = strafe right, y = forward. */
  moveX = 0;
  moveY = 0;
  sprint = false;
  walk = false;
  /** Accumulated look delta in radians since last consume. */
  lookDX = 0;
  lookDY = 0;
  fire = false;
  /** Secondary action: RMB / ADS button (Scope on guns, Heavy Stab on knife). */
  altFirePressed = false;
  aim = false;
  jumpPressed = false;
  crouch = false;
  reloadPressed = false;
  inspectPressed = false;
  usePressed = false;
  useHeld = false;
  slotRequest: number | null = null;
  nextWeapon = false;

  addLook(dx: number, dy: number) {
    this.lookDX += dx;
    this.lookDY += dy;
  }

  consumeLook() {
    const d = { x: this.lookDX, y: this.lookDY };
    this.lookDX = 0;
    this.lookDY = 0;
    return d;
  }

  /** Clears one-shot "pressed" flags at the end of a frame. */
  endFrame() {
    this.altFirePressed = false;
    this.jumpPressed = false;
    this.reloadPressed = false;
    this.inspectPressed = false;
    this.usePressed = false;
    this.slotRequest = null;
    this.nextWeapon = false;
  }
}
