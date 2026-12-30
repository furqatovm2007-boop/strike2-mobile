import * as THREE from 'three';
import { PhysicsWorld } from './Physics';
import { InputState } from './InputState';
import { Settings } from './Settings';

/** CS-style ground movement constants (meters / second). */
const RUN_SPEED = 5.4;
const SPRINT_MULT = 1.22;
const WALK_MULT = 0.52;
const CROUCH_MULT = 0.36;
const ACCEL_GROUND = 55;
const FRICTION = 9;
const AIR_ACCEL = 9;
const GRAVITY = 20;
const JUMP_VEL = 6.6;
const STAND_H = 1.8, CROUCH_H = 1.25;
const EYE_STAND = 1.64, EYE_CROUCH = 1.12;
const RADIUS = 0.32;
/** Slide: crouch while running. Speed boost, then friction until it runs out. */
const SLIDE_MIN_SPEED = 4.1, SLIDE_BOOST = 3.1, SLIDE_MAX = 9, SLIDE_TIME = 0.95, SLIDE_COOLDOWN = 0.9, EYE_SLIDE = 0.86;

/**
 * First-person player: physics body, look angles, crouch/jump/sprint,
 * view punch (recoil kick on camera) and footstep events.
 */
export class PlayerController {
  pos = new THREE.Vector3(0, 0, 0);
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  grounded = true;
  crouchT = 0;
  height = STAND_H;
  /** Weapon-driven speed multiplier (knife fastest, AWP slowest). */
  weaponSpeed = 1;
  aiming = false;
  /** Camera view punch from recoil (radians), decays over time. */
  punchPitch = 0;
  punchYaw = 0;
  punchRoll = 0;
  /** Normalized horizontal speed 0..~1.2, used for spread / bob. */
  speedFactor = 0;
  isSprinting = false;
  bobPhase = 0;
  private stepAcc = 0;
  onFootstep: ((surface: string, loud: boolean) => void) | null = null;
  sliding = false;
  /** 0..1 blend used by the camera and the gun pose. */
  slideT = 0;
  private slideLeft = 0;
  private slideWait = 0;
  private crouchWas = false;
  private crouchBuffer = 0;
  onSlide: ((start: boolean) => void) | null = null;
  onLand: ((impact: number) => void) | null = null;

  constructor(private physics: PhysicsWorld, private input: InputState) {}

  spawn(x: number, y: number, z: number, yaw: number) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = 0;
    this.sliding = false; this.slideT = 0; this.slideWait = 0; this.crouchBuffer = 0;
  }

  get eyeHeight() { return THREE.MathUtils.lerp(THREE.MathUtils.lerp(EYE_STAND, EYE_CROUCH, this.crouchT), EYE_SLIDE, this.slideT); }

  update(dt: number) {
    const inp = this.input;
    const s = Settings.data;

    // Look
    const look = inp.consumeLook();
    const adsMul = this.aiming ? s.adsSens : 1;
    this.yaw -= look.x * s.sensX * adsMul;
    this.pitch -= look.y * s.sensY * adsMul;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);

    // Crouch (with head-clearance check when standing up)
    const wantCrouch = inp.crouch;
    // A crouch tap just before landing still starts the slide on touchdown
    this.crouchBuffer = wantCrouch && !this.crouchWas ? 0.35 : wantCrouch ? Math.max(0, this.crouchBuffer - dt) : 0;
    this.crouchWas = wantCrouch;
    this.slideWait = Math.max(0, this.slideWait - dt);
    const runSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (!this.sliding && this.crouchBuffer > 0 && this.grounded && this.slideWait <= 0 && !inp.walk && inp.moveY > 0.3
      && runSpeed > SLIDE_MIN_SPEED * Math.min(1, this.weaponSpeed)) {
      const k = Math.min(SLIDE_MAX, runSpeed + SLIDE_BOOST) / runSpeed;
      this.vel.x *= k; this.vel.z *= k;
      this.sliding = true; this.slideLeft = SLIDE_TIME; this.crouchBuffer = 0;
      this.onSlide?.(true);
    }
    if (this.sliding) {
      this.slideLeft -= dt;
      if (this.slideLeft <= 0 || !wantCrouch || (this.slideLeft < SLIDE_TIME - 0.1 && runSpeed < 2.4)) this.endSlide();
    }
    this.slideT += ((this.sliding ? 1 : 0) - this.slideT) * (1 - Math.exp(-dt * 13));
    if (!wantCrouch && this.crouchT > 0) {
      const probe = this.pos.clone(); probe.y += 0.01;
      const blocked = this.physics.colliders.some(c =>
        probe.x + RADIUS > c.min.x && probe.x - RADIUS < c.max.x &&
        probe.z + RADIUS > c.min.z && probe.z - RADIUS < c.max.z &&
        probe.y + STAND_H > c.min.y && probe.y + this.height < c.max.y + 0.01 && c.min.y > probe.y + 0.2);
      if (!blocked) this.crouchT = Math.max(0, this.crouchT - dt * 7);
    } else if (wantCrouch) {
      this.crouchT = Math.min(1, this.crouchT + dt * 7);
    }
    this.height = THREE.MathUtils.lerp(STAND_H, CROUCH_H, this.crouchT);

    // Wish direction
    let mx = inp.moveX, my = inp.moveY;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    this.isSprinting = inp.sprint && my > 0.6 && this.crouchT < 0.1 && !this.aiming;
    let maxSpeed = RUN_SPEED * this.weaponSpeed;
    if (this.isSprinting) maxSpeed *= SPRINT_MULT;
    if (inp.walk) maxSpeed *= WALK_MULT;
    if (this.crouchT > 0.5) maxSpeed *= CROUCH_MULT / WALK_MULT > 1 ? CROUCH_MULT : CROUCH_MULT;
    if (this.aiming) maxSpeed *= 0.6;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // Forward is -Z in camera space
    const wishX = mx * cos - my * sin;
    const wishZ = -mx * sin - my * cos;
    const wishLen = Math.hypot(wishX, wishZ);
    const targetSpeed = maxSpeed * Math.min(1, wishLen);

    if (this.grounded && this.sliding) {
      // Low friction, a little steering, and a jump that keeps the momentum
      const k = Math.exp(-dt * 1.25);
      this.vel.x *= k; this.vel.z *= k;
      this.accelerate(wishX, wishZ, wishLen, 1.4, 6, dt);
      if (inp.jumpPressed) {
        this.vel.y = JUMP_VEL; this.grounded = false;
        this.endSlide();
      }
    } else if (this.grounded) {
      // Friction
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (sp > 0) {
        const drop = Math.max(sp, 1.5) * FRICTION * dt;
        const k = Math.max(0, sp - drop) / sp;
        this.vel.x *= k; this.vel.z *= k;
      }
      this.accelerate(wishX, wishZ, wishLen, targetSpeed, ACCEL_GROUND, dt);
      if (inp.jumpPressed && this.crouchT < 0.6) {
        this.vel.y = JUMP_VEL;
        this.grounded = false;
      }
    } else {
      this.accelerate(wishX, wishZ, wishLen, Math.min(targetSpeed, 1.2), AIR_ACCEL * 4, dt);
    }

    this.vel.y -= GRAVITY * dt;
    const prevVy = this.vel.y;
    // Split long frames (lag spikes) into short moves so a thin wall can never be skipped over
    const total = this.vel.clone().multiplyScalar(dt);
    const steps = Math.max(1, Math.ceil(Math.hypot(total.x, total.z, total.y) / 0.15));
    total.divideScalar(steps);
    let res = { grounded: false, hitCeiling: false };
    let grounded = false, ceil = false;
    for (let i = 0; i < steps; i++) {
      res = this.physics.moveBody(this.pos, total, RADIUS, this.height);
      grounded ||= res.grounded; ceil ||= res.hitCeiling;
      if (res.hitCeiling && total.y > 0) total.y = 0;
    }
    res.grounded = grounded; res.hitCeiling = ceil;
    const wasGrounded = this.grounded;
    this.grounded = res.grounded;
    if (res.grounded && this.vel.y < 0) this.vel.y = 0;
    if (res.hitCeiling && this.vel.y > 0) this.vel.y = 0;
    if (!wasGrounded && this.grounded && prevVy < -4) this.onLand?.(Math.min(1, -prevVy / 14));

    // Bob & footsteps
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.speedFactor = hSpeed / RUN_SPEED;
    if (this.grounded && !this.sliding && hSpeed > 0.5) {
      this.bobPhase += hSpeed * dt * 1.9;
      this.stepAcc += hSpeed * dt;
      const stride = this.isSprinting ? 2.3 : 1.9;
      if (this.stepAcc > stride) {
        this.stepAcc = 0;
        const quiet = inp.walk || this.crouchT > 0.5;
        if (!quiet) this.onFootstep?.('stone', this.isSprinting);
      }
    }

    // Punch recovery
    const rec = Math.exp(-dt * 8);
    this.punchPitch *= rec;
    this.punchYaw *= rec;
    this.punchRoll *= Math.exp(-dt * 14);
  }

  private endSlide() {
    this.sliding = false;
    this.slideWait = SLIDE_COOLDOWN;
    this.onSlide?.(false);
  }

  private accelerate(wx: number, wz: number, wl: number, wishSpeed: number, accel: number, dt: number) {
    if (wl < 1e-4) return;
    const dx = wx / wl, dz = wz / wl;
    const cur = this.vel.x * dx + this.vel.z * dz;
    const add = wishSpeed - cur;
    if (add <= 0) return;
    const a = Math.min(add, accel * wishSpeed * dt);
    this.vel.x += dx * a; this.vel.z += dz * a;
  }

  /** Writes position & orientation into the world camera. */
  applyCamera(cam: THREE.PerspectiveCamera, shake = 0) {
    cam.position.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z);
    if (this.grounded) cam.position.y += (1 - this.slideT) * Math.sin(this.bobPhase * 2) * 0.025 * Math.min(1, this.speedFactor);
    cam.rotation.y = this.yaw + this.punchYaw + (Math.random() - 0.5) * shake;
    cam.rotation.x = this.pitch + this.punchPitch + (Math.random() - 0.5) * shake;
    cam.rotation.z = this.punchRoll + this.slideT * 0.055;
  }

  /** World-space aim direction including view punch. */
  aimDirection(out = new THREE.Vector3()) {
    const p = this.pitch + this.punchPitch * 0.5, y = this.yaw + this.punchYaw * 0.5;
    return out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)).normalize();
  }
}
