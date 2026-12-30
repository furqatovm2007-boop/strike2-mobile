import { applySkin } from './Skins';
import * as THREE from 'three';
import { WEAPONS, weaponCategory, type WeaponDef, type WeaponId } from './WeaponDefs';
import { AssetLoader, WEAPON_FP_MODEL_KEY } from '../engine/AssetLoader';
import { buildWeaponRig, showClaws, type WeaponRig } from './WeaponModels';
import { AudioEngine } from '../audio/AudioEngine';
import { Settings } from '../engine/Settings';

/** Animation hook events (for authored clips, sound cues, brass, camera shake, etc.). */
export type ViewmodelAnimEvent = 'draw' | 'shoot' | 'reloadStart' | 'reloadMagOut' | 'reloadMagIn' | 'reloadEnd' | 'inspect';
export interface ViewmodelAnimInfo {
  /** Shot index within the current spray (0-based) — for recoil curves. */
  burstIndex?: number;
  /** Normalised reload progress 0..1 at the moment of the event. */
  progress?: number;
  /** True while aiming down sights. */
  ads?: boolean;
}

export interface WeaponRuntime {
  id: WeaponId;
  ammo: number;
  reserve: number;
}

/**
 * First-person viewmodel & weapon state machine:
 * - Raised CS2 viewmodel framing so HUD never covers the weapon or hands
 * - CS2 Knife animations: 360° equip/draw spin, LMB fast combo slash,
 *   RMB / STAB heavy forward thrust, and F / INSP spin & blade-reflection tilt
 * - 40ms dynamic muzzle flash illumination in both viewScene and worldScene
 */
export class ViewmodelController {
  readonly holder = new THREE.Group();
  readonly worldMuzzleLight = new THREE.PointLight(0xffad42, 0, 7.5, 1.8);
  readonly viewMuzzleLight = new THREE.PointLight(0xffb44d, 0, 2.4, 1.4);

  private rigs = new Map<WeaponId, WeaponRig>();
  private currentRig: WeaponRig | null = null;
  inventory = new Map<WeaponId, WeaponRuntime>();
  activeId: WeaponId = 'ak47';

  /** Remembers the active choice per CS2 slot (1=Primary, 2=Secondary, 3=Knife, 4=Grenade). */
  slotChoices: Record<1 | 2 | 3 | 4, WeaponId> = {
    1: 'ak47',
    2: 'deagle',
    3: 'knife',
    4: 'frag',
  };

  private fireCd = 0;
  private reloadTimer = 0;
  private reloadDur = 0;
  private inspectTimer = 0;
  private inspectDur = 2.3;
  private drawTimer = 0;
  /** True while the held weapon's real model is still downloading: the gun stays lowered and hidden. */
  private waitingModel = false;
  private drawDur = 0.28;
  private flashTimer = 0;
  private kickZ = 0;
  private kickPitch = 0;
  private kickRoll = 0;

  // Melee animation state
  private meleeSlash = 0;
  private meleeComboSide = 1;
  private meleeHeavy = 0;

  private burstIndex = 0;
  private burstResetTimer = 0;
  private swayX = 0;
  private swayY = 0;
  private wasFiring = false;
  scoped = false;
  /** Smoothed 0..1 aim-down-sights blend (0 = hip, 1 = sights). */
  private adsT = 0;
  private reloadMagOutFired = false;
  private reloadMagInFired = false;

  /** Subscribe to viewmodel animation hooks. */
  onAnimEvent: ((ev: ViewmodelAnimEvent, id: WeaponId, info: ViewmodelAnimInfo) => void) | null = null;

  private tmpMuzzlePos = new THREE.Vector3();

  onFireShot: ((id: WeaponId, yawKick: number, pitchKick: number, spread: number) => void) | null = null;
  onMeleeHit: ((id: WeaponId, heavy: boolean) => void) | null = null;
  onThrowGrenade: ((type: 'frag' | 'flash' | 'smoke') => void) | null = null;

  constructor(private viewScene: THREE.Scene, private worldScene: THREE.Scene) {
    this.viewScene.add(this.holder, this.viewMuzzleLight);
    this.worldScene.add(this.worldMuzzleLight);

    this.setLoadout(['ak47', 'deagle', 'knife', 'frag', 'flash', 'smoke']);
    this.equip('ak47', true);
  }

  giveWeapon(id: WeaponId) {
    const def = WEAPONS[id];
    this.inventory.set(id, { id, ammo: def.magSize, reserve: def.reserveMax });
    this.requestModel(id);
  }

  /** Replaces the whole inventory (e.g. from the loadout picker). Keeps slot order as given. */
  setLoadout(ids: WeaponId[]) {
    this.inventory.clear();
    for (const id of ids) this.giveWeapon(id);
    for (const id of [...ids].reverse()) this.slotChoices[WEAPONS[id].slot] = id; // first listed per slot wins
  }

  /**
   * Lazy model streaming: starts loading `<id>_fp.glb` in the background. When it arrives and the weapon
   * already has a (procedural) rig, that rig is rebuilt from the GLB; if it is held, it swaps in place.
   */
  requestModel(id: WeaponId) {
    const key = WEAPON_FP_MODEL_KEY[id];
    if (!key || AssetLoader.isSettled(key)) return; // drawn-in-code weapons have no model file
    AssetLoader.ensure(key).then(gltf => {
      if (!this.rigs.has(id)) return;
      this.rigs.delete(id);
      if (this.activeId === id && this.currentRig) {
        // Re-equip so the real model comes in with a normal draw instead of morphing in the hands
        this.equip(id, true);
      }
    });
  }

  rebuildRigs() {
    if (this.currentRig) this.holder.remove(this.currentRig.root);
    this.rigs.clear();
    this.currentRig = null;
    this.equip(this.activeId, true);
  }

  /** Hip -> sights offset for the active weapon: authored `adsOffset`, else derived from the rig's ADS_Sight socket. */
  private resolveAds(def: WeaponDef): { pos: [number, number, number]; rot: [number, number, number] } | null {
    if (def.adsOffset) return { pos: def.adsOffset, rot: def.adsRot ?? [0, 0, 0] };
    const rig = this.currentRig;
    const sight = rig?.adsSight;
    if (!rig || !sight) return null;
    let cached = this.adsCache.get(rig);
    if (!cached) {
      const p = sight.position;
      const eyeDist = weaponCategory(def.id) === 'pistol' ? 0.26 : 0.22;
      const eyeY = sightLineHeight(rig.root, p.x, p.y, p.z, p.z + eyeDist, def.adsClearWidth ?? 0.012);
      cached = { pos: [-p.x, -eyeY, -eyeDist - p.z], rot: def.adsRot ?? [0, 0, 0] };
      this.adsCache.set(rig, cached);
    }
    return cached;
  }
  private adsCache = new WeakMap<WeaponRig, { pos: [number, number, number]; rot: [number, number, number] }>();

  /**
   * Muzzle socket mapped into the world: the viewmodel lives in its own camera space (view camera at the origin),
   * so the socket is projected through `viewCam` and unprojected at the same screen point `depth` metres ahead of `worldCam`.
   */
  muzzleWorldPosition(worldCam: THREE.PerspectiveCamera, viewCam?: THREE.PerspectiveCamera, depth = 0.6): THREE.Vector3 | null {
    if (!this.currentRig || !viewCam || !this.holder.visible) return null;
    this.holder.updateMatrixWorld(true);
    const p = this.currentRig.muzzle.getWorldPosition(new THREE.Vector3());
    if (p.z > -0.05) return null;
    p.project(viewCam);
    const out = new THREE.Vector3(p.x, p.y, 0.5).unproject(worldCam).sub(worldCam.position).normalize();
    return out.multiplyScalar(depth / Math.max(0.2, out.dot(new THREE.Vector3(0, 0, -1).applyQuaternion(worldCam.quaternion)))).add(worldCam.position);
  }

  /** Slot choices limited to weapons actually carried (for the HUD). */
  get ownedSlotChoices(): Partial<Record<1 | 2 | 3 | 4, WeaponId>> {
    const out: Partial<Record<1 | 2 | 3 | 4, WeaponId>> = {};
    for (const s of [1, 2, 3, 4] as const) {
      const c = this.slotChoices[s];
      if (this.inventory.has(c)) out[s] = c;
      else { const any = [...this.inventory.keys()].find(id => WEAPONS[id].slot === s); if (any) out[s] = any; }
    }
    return out;
  }

  get def() { return WEAPONS[this.activeId]; }
  get runtime() { return this.inventory.get(this.activeId)!; }
  get isReloading() { return this.reloadTimer > 0; }
  get spreadBloom() { return Math.min(0.055, this.burstIndex * 0.0055); }

  /** Bitten player: the knife turns into bare green claws. */
  setZombie(on: boolean) {
    this.zombie = on;
    showClaws(this.rigs.get('knife'), on);
  }
  private zombie = false;

  equip(id: WeaponId, silent = false) {
    if (!this.inventory.has(id)) return;
    if (this.currentRig) this.holder.remove(this.currentRig.root);
    let rig = this.rigs.get(id);
    if (!rig) {
      rig = buildWeaponRig(id);
      this.rigs.set(id, rig);
    }
    if (id === 'knife') showClaws(rig, this.zombie);
    const key = WEAPON_FP_MODEL_KEY[id];
    this.waitingModel = !!key && !AssetLoader.isSettled(key);
    if (this.waitingModel) this.requestModel(id);
    rig.root.visible = !this.waitingModel;
    applySkin(rig.root, Settings.data.skins[id], !WEAPONS[id].akimbo);
    this.activeId = id;
    this.slotChoices[WEAPONS[id].slot] = id;
    this.currentRig = rig;
    this.holder.add(rig.root);

    this.reloadTimer = 0;
    this.inspectTimer = 0;
    this.meleeSlash = 0;
    this.meleeHeavy = 0;
    this.scoped = false;
    this.burstIndex = 0;

    const isKnife = WEAPONS[id].melee === true;
    this.drawDur = isKnife ? 0.50 : 0.28;
    this.drawTimer = this.drawDur;
    if (rig.knifePivot) rig.knifePivot.rotation.set(0, 0, 0);

    if (!rig.anim?.play('Draw', { loopOnce: true, fade: 0.05 })) {
      rig.anim?.play('Idle');
    }
    this.adsT = 0;
    this.onAnimEvent?.('draw', id, {});
    if (!silent) AudioEngine.playEquip(isKnife);
  }

  /**
   * CS2 slot selection:
   * - If switching from another slot, equips the remembered weapon in `slot`.
   * - If already on `slot`, cycles through available weapons in that slot (e.g. AK -> M4 -> AWP).
   */
  equipSlot(slot: number) {
    const s = slot as 1 | 2 | 3 | 4;
    const candidates = Array.from(this.inventory.keys()).filter(id => WEAPONS[id].slot === s);
    if (!candidates.length) return;
    if (WEAPONS[this.activeId].slot !== s) {
      const pick = candidates.includes(this.slotChoices[s]) ? this.slotChoices[s] : candidates[0];
      this.equip(pick);
    } else {
      const curIdx = candidates.indexOf(this.activeId);
      this.equip(candidates[(curIdx + 1) % candidates.length]);
    }
  }

  /** Cycles across slots 1 -> 2 -> 3 -> 4 (for swipe-switch / Q / wheel). */
  cycleSlot(delta: 1 | -1 = 1) {
    const owned = this.ownedSlotChoices;
    let slot = WEAPONS[this.activeId].slot;
    for (let i = 0; i < 4; i++) {
      slot = ((((slot - 1 + delta) % 4) + 4) % 4 + 1) as 1 | 2 | 3 | 4;
      const target = owned[slot];
      if (target && target !== this.activeId) { this.equip(target); return; }
    }
  }

  startReload() {
    const def = this.def, rt = this.runtime;
    if (def.melee || def.grenade || this.reloadTimer > 0) return;
    if (rt.ammo >= def.magSize || rt.reserve <= 0) return;
    this.reloadTimer = def.reloadTime;
    this.reloadDur = def.reloadTime;
    this.scoped = false;
    this.inspectTimer = 0;
    this.currentRig?.anim?.play('Reload', { loopOnce: true, fade: 0.1 });
    this.reloadMagOutFired = false;
    this.reloadMagInFired = false;
    this.onAnimEvent?.('reloadStart', def.id, { progress: 0 });
    AudioEngine.playReload();
  }

  startInspect() {
    if (this.reloadTimer > 0 || this.scoped || this.meleeSlash > 0 || this.meleeHeavy > 0) return;
    this.inspectDur = this.def.melee ? 2.35 : 2.1;
    this.inspectTimer = this.inspectDur;
    if (this.def.melee) AudioEngine.playKnifeInspect();
    this.currentRig?.anim?.play('Inspect', { loopOnce: true, fade: 0.12 });
    this.onAnimEvent?.('inspect', this.def.id, {});
  }

  /** Secondary action (RMB on desktop / ADS-STAB button on mobile). */
  triggerSecondary() {
    if (this.reloadTimer > 0 || this.def.grenade) return;
    if (this.def.melee) {
      // Heavy Right-Click Knife Stab!
      if (this.fireCd > 0 || this.drawTimer > 0.1) return;
      this.inspectTimer = 0;
      this.fireCd = 0.72;
      this.meleeHeavy = 1.0;
      this.meleeSlash = 0;
      this.currentRig?.anim?.play('Shoot', { loopOnce: true, fade: 0.04 });
      AudioEngine.playKnifeHeavy();
      this.onMeleeHit?.(this.def.id, true);
      return;
    }
    if (this.def.akimbo) return; // no sights with a gun in each hand
    this.scoped = !this.scoped;
  }

  update(
    dt: number,
    worldCam: THREE.PerspectiveCamera,
    opts: {
      fireHeld: boolean;
      altFirePressed: boolean;
      speedFactor: number;
      bobPhase: number;
      grounded: boolean;
      crouching: boolean;
      slideT?: number;
      lookDX: number;
      lookDY: number;
    },
  ) {
    const def = this.def, rt = this.runtime;
    this.currentRig?.anim?.update(dt);

    if (opts.altFirePressed) this.triggerSecondary();

    this.fireCd = Math.max(0, this.fireCd - dt);
    this.drawTimer = this.waitingModel ? this.drawDur : Math.max(0, this.drawTimer - dt);
    this.inspectTimer = Math.max(0, this.inspectTimer - dt);
    this.meleeSlash = Math.max(0, this.meleeSlash - dt * 3.1);
    this.meleeHeavy = Math.max(0, this.meleeHeavy - dt * 1.65);

    if (this.burstResetTimer > 0) {
      this.burstResetTimer -= dt;
      if (this.burstResetTimer <= 0) this.burstIndex = 0;
    }

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      const rp = this.reloadDur > 0 ? 1 - Math.max(0, this.reloadTimer) / this.reloadDur : 1;
      if (!this.reloadMagOutFired && rp >= 0.15) { this.reloadMagOutFired = true; this.onAnimEvent?.('reloadMagOut', def.id, { progress: rp }); }
      if (!this.reloadMagInFired && rp >= 0.78) { this.reloadMagInFired = true; this.onAnimEvent?.('reloadMagIn', def.id, { progress: rp }); }
      if (this.reloadTimer <= 0) {
        const need = Math.min(def.magSize - rt.ammo, rt.reserve);
        rt.ammo += need;
        rt.reserve -= need;
        this.currentRig?.anim?.play('Idle');
        this.onAnimEvent?.('reloadEnd', def.id, { progress: 1 });
      }
    }

    // Primary Fire / Left-Click Fast Slash
    const canTrigger = opts.fireHeld && (def.auto || !this.wasFiring || def.melee);
    if (canTrigger && this.fireCd <= 0 && this.reloadTimer <= 0 && this.drawTimer <= 0.08) {
      this.inspectTimer = 0;
      if (def.melee) {
        this.fireCd = 60 / def.rpm;
        this.meleeSlash = 1.0;
        this.meleeHeavy = 0;
        this.meleeComboSide *= -1; // alternate forehand / backhand slash
        this.currentRig?.anim?.play('Shoot', { loopOnce: true, fade: 0.04 });
        AudioEngine.playShot('knife');
        this.onMeleeHit?.(def.id, false);
      } else if (def.grenade) {
        if (rt.ammo > 0) {
          rt.ammo--;
          this.fireCd = 0.7;
          this.onThrowGrenade?.(def.grenade);
          if (rt.ammo === 0) setTimeout(() => { rt.ammo = 1; }, 2200);
        }
      } else if (rt.ammo > 0) {
        rt.ammo--;
        this.fireCd = 60 / def.rpm;
        const pat = def.recoilPattern[Math.min(this.burstIndex, def.recoilPattern.length - 1)];
        this.burstIndex++;
        this.burstResetTimer = 0.34;

        const yawKick = THREE.MathUtils.degToRad(pat[0]) * (opts.crouching ? 0.72 : 1);
        const pitchKick = THREE.MathUtils.degToRad(pat[1]) * (opts.crouching ? 0.72 : 1);

        let spread = (def.scopeZoom && !this.scoped) ? (def.noscopeSpread ?? 0.025) : def.baseSpread;
        if (opts.crouching) spread *= 0.65;
        if (!opts.grounded) spread += 0.06;
        // Bloom grows from the second shot of a burst (burstIndex was already advanced for this one)
        spread += opts.speedFactor * def.moveSpread + Math.min(0.055, (this.burstIndex - 1) * 0.0055);

        // Viewmodel recoil kick (reduced while aiming down sights so the sight picture stays usable)
        const adsKick = 1 - this.adsT * 0.55;
        const [kz, kp] = kickFor(def);
        this.kickZ = kz * adsKick;
        this.kickPitch = kp * adsKick;
        this.kickRoll = (Math.random() - 0.5) * 0.07 * adsKick;
        const rg = this.currentRig;
        if (rg?.alt) {
          // Akimbo: alternate hands every shot
          rg.flashMesh.visible = false;
          [rg.muzzle, rg.alt.muzzle] = [rg.alt.muzzle, rg.muzzle];
          [rg.flashMesh, rg.alt.flashMesh] = [rg.alt.flashMesh, rg.flashMesh];
          [rg.ejectPort, rg.alt.ejectPort] = [rg.alt.ejectPort, rg.ejectPort];
        }
        this.onAnimEvent?.('shoot', def.id, { burstIndex: this.burstIndex - 1, ads: this.adsT > 0.5 });
        this.flashTimer = 0.040;

        this.currentRig?.anim?.play('Shoot', { loopOnce: true, fade: 0.02 });
        AudioEngine.playShot(def.id);
        this.onFireShot?.(def.id, yawKick, pitchKick, spread);

        // Bolt-action / pump weapons kick you out of the scope after each shot
        if ((def.id === 'awp' || def.id === 'ssg08') && this.scoped) this.scoped = false;
        if (def.id === 'zeus' && rt.ammo === 0) setTimeout(() => { if (rt.ammo === 0) rt.ammo = 1; }, 30000);
        if (rt.ammo === 0 && rt.reserve > 0) this.startReload();
      } else {
        this.fireCd = 0.25;
        AudioEngine.playDryFire();
        if (def.reloadTime > 0) this.startReload();
      }
    }
    this.wasFiring = opts.fireHeld;

    const inSniperScope = this.scoped && !!def.scopeZoom;
    this.holder.visible = !inSniperScope;

    // Sway & recoil decay
    const swayDecay = Math.exp(-dt * 12);
    this.swayX = THREE.MathUtils.clamp(this.swayX * swayDecay - opts.lookDX * 0.20, -0.045, 0.045);
    this.swayY = THREE.MathUtils.clamp(this.swayY * swayDecay + opts.lookDY * 0.20, -0.036, 0.036);
    this.kickZ *= Math.exp(-dt * 15);
    this.kickPitch *= Math.exp(-dt * 13);
    this.kickRoll *= Math.exp(-dt * 16);

    const [ox, oy, oz] = def.viewOffset;
    const [baseRx, baseRy, baseRz] = def.viewRot;
    const bobAmp = opts.grounded ? Math.min(1, opts.speedFactor) : 0.1;
    const bobX = Math.cos(opts.bobPhase) * 0.012 * bobAmp;
    const bobY = Math.abs(Math.sin(opts.bobPhase)) * 0.013 * bobAmp;

    // Aim-down-sights: smooth blend; weapons with an authored adsOffset line the iron sight up with the screen centre
    const adsTarget = this.scoped && !def.scopeZoom && this.reloadTimer <= 0 ? 1 : 0;
    this.adsT += (adsTarget - this.adsT) * Math.min(1, dt * 14);
    const adsBlend = this.adsT;
    const swayMul = 1 - adsBlend * 0.7;   // steadier while aiming
    let tx: number, ty: number, tz: number, rx: number, ry: number, rz: number;
    const ads = this.resolveAds(def);
    if (ads) {
      const [ax, ay, az] = ads.pos;
      const [arx, ary, arz] = ads.rot;
      tx = THREE.MathUtils.lerp(ox, ax, adsBlend) + (bobX + this.swayX) * swayMul;
      ty = THREE.MathUtils.lerp(oy, ay, adsBlend) + (-bobY + this.swayY) * swayMul;
      tz = THREE.MathUtils.lerp(oz, az, adsBlend) + this.kickZ;
      rx = THREE.MathUtils.lerp(baseRx, arx, adsBlend) + this.kickPitch;
      ry = THREE.MathUtils.lerp(baseRy, ary, adsBlend);
      rz = THREE.MathUtils.lerp(baseRz, arz, adsBlend) - this.swayX * 1.35 * swayMul + this.kickRoll;
    } else {
      tx = THREE.MathUtils.lerp(ox, 0, adsBlend * 0.72) + bobX + this.swayX;
      ty = THREE.MathUtils.lerp(oy, oy + 0.032, adsBlend) - bobY + this.swayY;
      tz = oz + this.kickZ;
      rx = baseRx + this.kickPitch;
      ry = baseRy * (1 - adsBlend * 0.8);
      rz = baseRz - this.swayX * 1.35 + this.kickRoll;
    }

    // Sliding: gun canted and pulled in, unless aiming
    const sl = (opts.slideT ?? 0) * (1 - adsBlend);
    rz += sl * 0.22; ty -= sl * 0.018; tx -= sl * 0.03; rx += sl * 0.05;

    // Reset knife spin pivot before applying active knife animations
    const kp = this.currentRig?.knifePivot;
    if (kp) kp.rotation.set(0, 0, 0);

    // 1. Equip / Draw Animation (with 360° finger-ring flip spin on Knife!)
    if (this.drawTimer > 0) {
      const p = 1 - this.drawTimer / this.drawDur; // 0 -> 1
      const inv = 1 - p;
      const easeOut = 1 - Math.pow(inv, 3);
      if (def.melee && kp) {
        ty -= (1 - easeOut) * 0.16;
        tx += (1 - easeOut) * 0.05;
        // Full 360° forward flip around finger ring settling smoothly at 0
        kp.rotation.x = -(1 - easeOut) * Math.PI * 2;
        kp.rotation.z = Math.sin(p * Math.PI) * 0.22;
      } else {
        ty -= inv * 0.22;
        rx -= inv * 0.55;
      }
    }

    const hasGlbAnim = !!this.currentRig?.anim?.isExternalGLB && !!this.currentRig?.anim?.mixer;

    // 2. Reload Animation (guns)
    if (!hasGlbAnim && this.reloadTimer > 0 && this.reloadDur > 0) {
      const p = 1 - this.reloadTimer / this.reloadDur;
      const arc = Math.sin(p * Math.PI);
      ty -= arc * 0.065;
      rz += arc * 0.48;
      rx += arc * 0.22;
      if (this.currentRig?.magMesh) {
        const magDrop = p > 0.15 && p < 0.78 ? Math.sin(((p - 0.15) / 0.63) * Math.PI) : 0;
        this.currentRig.magMesh.position.y = -magDrop * 0.14;
      }
    } else if (this.currentRig?.magMesh) {
      this.currentRig.magMesh.position.y = 0;
    }

    // 3. Inspect Animation (F / ⟳ button)
    if (!hasGlbAnim && this.inspectTimer > 0) {
      const p = 1 - this.inspectTimer / this.inspectDur; // 0 -> 1
      const env = Math.sin(p * Math.PI);
      if (def.melee && kp) {
        // Bring knife slightly toward center-frame, spin 360° on entry, tilt blade in sunlight, spin back
        tx -= env * 0.075;
        ty += env * 0.032;
        tz -= env * 0.025;
        if (p < 0.28) {
          const sp = p / 0.28;
          const ease = 1 - Math.pow(1 - sp, 3);
          kp.rotation.x = -ease * Math.PI * 2;
        } else if (p < 0.76) {
          const tp = (p - 0.28) / 0.48;
          kp.rotation.y = Math.sin(tp * Math.PI * 2) * 0.78;
          kp.rotation.z = Math.sin(tp * Math.PI) * 0.45;
          kp.rotation.x = -Math.sin(tp * Math.PI) * 0.28;
        } else {
          const ep = (p - 0.76) / 0.24;
          const ease = 1 - Math.pow(1 - ep, 2);
          kp.rotation.x = ease * Math.PI * 2;
        }
      } else {
        tx -= env * 0.075;
        ty += env * 0.038;
        ry += Math.sin(p * Math.PI * 2) * 0.62 * env;
        rz += env * 0.34;
      }
    }

    // 4. Knife Left-Click Fast Slash (alternating forehand / backhand arc)
    if (this.meleeSlash > 0) {
      const p = 1 - this.meleeSlash; // 0 -> 1
      const swing = Math.sin(p * Math.PI);
      const side = this.meleeComboSide;
      tx -= swing * 0.16 * side + swing * 0.06;
      ty += Math.sin(p * Math.PI * 2) * 0.025;
      tz -= swing * 0.11;
      ry += swing * 0.85 * side;
      rz += swing * 0.62 * side;
      rx -= swing * 0.32;
    }

    // 5. Knife Right-Click Heavy Stab (wind-up coil -> powerful forward thrust)
    if (this.meleeHeavy > 0) {
      const p = 1 - this.meleeHeavy; // 0 -> 1
      if (p < 0.20) {
        // Wind-up coil back
        const w = Math.sin((p / 0.20) * (Math.PI / 2));
        tz += w * 0.075;
        ty += w * 0.035;
        rx += w * 0.32;
      } else if (p < 0.48) {
        // Powerful forward lunge toward crosshair
        const t = (p - 0.20) / 0.28;
        const thrust = Math.sin(t * (Math.PI / 2));
        tx -= thrust * 0.10;
        ty += 0.035 - thrust * 0.02;
        tz += 0.075 - thrust * 0.295; // plunges -0.22 forward!
        rx += 0.32 - thrust * 0.72;   // levels blade tip straight forward
        rz += thrust * 0.28;
      } else {
        // Smooth recovery back to guard stance
        const r = 1 - (p - 0.48) / 0.52;
        const ease = r * r;
        tx -= ease * 0.10;
        ty += ease * 0.015;
        tz -= ease * 0.22;
        rx -= ease * 0.40;
        rz += ease * 0.28;
      }
    }

    if (this.currentRig?.slideMesh) {
      this.currentRig.slideMesh.position.z = -0.04 + this.kickZ * 0.75;
    }
    if (this.currentRig?.boltMesh && def.id === 'ak47') {
      this.currentRig.boltMesh.position.z = -0.02 + this.kickZ * 0.85;
    }

    const preset = Settings.data.viewmodelPreset;
    const presetOff = preset === 'desktop'
      ? [0.024, -0.022, 0.02]
      : preset === 'compact'
        ? [-0.026, -0.014, -0.028]
        : [0, 0, 0];

    const finalX = tx + presetOff[0];
    const finalY = ty + presetOff[1];
    const finalZ = tz + presetOff[2];

    if (Settings.data.weaponHand === 'left') {
      this.holder.scale.set(-1, 1, 1);
      this.holder.position.set(-finalX, finalY, finalZ);
      this.holder.rotation.set(rx, -ry, -rz);
    } else {
      this.holder.scale.set(1, 1, 1);
      this.holder.position.set(finalX, finalY, finalZ);
      this.holder.rotation.set(rx, ry, rz);
    }
    this.holder.updateMatrixWorld(true);

    // 40ms Dynamic Muzzle Flash
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      const active = this.flashTimer > 0;
      const unsuppressed = !def.silenced;
      const fade = Math.max(0, this.flashTimer / 0.040);

      if (this.currentRig) {
        this.currentRig.flashMesh.visible = active && unsuppressed && !inSniperScope;
        this.currentRig.flashMesh.rotation.z = Math.random() * Math.PI * 2;
        const s = 0.85 + Math.random() * 0.35;
        this.currentRig.flashMesh.scale.set(s, s, s);
        this.currentRig.muzzle.getWorldPosition(this.tmpMuzzlePos);
      }

      this.viewMuzzleLight.position.copy(this.tmpMuzzlePos).add(new THREE.Vector3(0, 0.05, 0.14));
      this.viewMuzzleLight.intensity = active ? (unsuppressed ? 6.5 : 1.4) * fade : 0;

      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(worldCam.quaternion);
      this.worldMuzzleLight.position.copy(worldCam.position).addScaledVector(fwd, 0.95);
      this.worldMuzzleLight.intensity = active && unsuppressed ? 7.5 * fade : 0;
    } else {
      if (this.currentRig) this.currentRig.flashMesh.visible = false;
      this.viewMuzzleLight.intensity = 0;
      this.worldMuzzleLight.intensity = 0;
    }
  }
}

/** Viewmodel kick (back, pitch) per weapon class. */
function kickFor(def: WeaponDef): [number, number] {
  if (def.id === 'awp') return [0.13, 0.26];
  if (def.id === 'deagle') return [0.09, 0.32];
  switch (weaponCategory(def.id)) {
    case 'shotgun': return [0.12, 0.3];
    case 'sniper': return [0.11, 0.22];
    case 'smg': return [0.038, 0.075];
    case 'lmg': return [0.06, 0.09];
    case 'pistol': return [0.05, 0.2];
    default: return [0.052, 0.105];
  }
}

/**
 * Height of a clear sight line: the socket height, raised above any gun geometry (stock, carry handle, receiver)
 * lying between the sight and the eye near the centre line, so the camera never ends up inside the weapon.
 */
function sightLineHeight(root: THREE.Object3D, sx: number, sy: number, zFrom: number, zTo: number, halfWidth: number): number {
  let maxY = sy;
  const v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4();
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    // Gloved hands count too (a straight-stock shotgun's grip hand sits near the sight line), but only right at the centre
    const hw = mesh.userData.procArm ? 0.02 : halfWidth;
    const pos = mesh.geometry.attributes.position;
    m.multiplyMatrices(inv, mesh.matrixWorld);
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (v.z > zFrom + 0.01 && v.z < zTo && Math.abs(v.x - sx) < hw && v.y > maxY) maxY = v.y;
    }
  });
  return maxY > sy ? maxY + 0.006 : sy;
}
