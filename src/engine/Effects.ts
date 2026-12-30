import * as THREE from 'three';
import { PhysicsWorld } from './Physics';
import { getBulletHoleTexture, getDustPuffTexture } from '../textures/ProceduralTextures';

interface Tracer {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface Shell {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  groundY: number;
  bounced: boolean;
}

interface Spark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface DustPuff {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

interface Decal {
  mesh: THREE.Mesh;
  life: number;
}

interface Shockwave {
  ring: THREE.Mesh;
  fireball: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface SmokeCloud {
  center: THREE.Vector3;
  sprites: { sprite: THREE.Sprite; offset: THREE.Vector3; size: number; phase: number }[];
  age: number;
  /** Current blocking radius (grows in over ~1.2 s, shrinks while fading). */
  radius: number;
}

export type GrenadeType = 'frag' | 'flash' | 'smoke';

export interface ThrownGrenade {
  type: GrenadeType;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  /** Thrown by another online player: visuals only, damage is applied by the thrower. */
  remote?: boolean;
}

/**
 * High-Detail Tactical Combat VFX System:
 * - Dynamic muzzle flash & explosion PointLights (warm bloom-ready illumination)
 * - Surface-matched impact sparks, chips, dust plumes & improved blood mist
 * - HE grenade fireball + expanding shockwave ring + scorch decal + billowing smoke
 * - Layered volumetric-looking smoke grenades
 * - Ground-aware spinning brass shell casings with bounce physics
 */
export class EffectsManager {
  private tracers: Tracer[] = [];
  private shells: Shell[] = [];
  private sparks: Spark[] = [];
  private puffs: DustPuff[] = [];
  private decals: Decal[] = [];
  private shockwaves: Shockwave[] = [];
  grenades: ThrownGrenade[] = [];
  private smokes: SmokeCloud[] = [];

  /** Shared transient lights (zero per-shot allocation). */
  private muzzleLight: THREE.PointLight;
  private muzzleLightLife = 0;
  private blastLight: THREE.PointLight;
  private blastLightLife = 0;

  /** Seconds a smoke cloud lasts (incl. 2.5 s fade-out). */
  static readonly SMOKE_LIFE = 15;
  static readonly SMOKE_RADIUS = 3.1;

  private tracerGeo = new THREE.CylinderGeometry(0.010, 0.014, 1, 6);
  private shellGeo = new THREE.CylinderGeometry(0.007, 0.0085, 0.036, 8);
  private sparkGeo = new THREE.BoxGeometry(0.016, 0.016, 0.095);
  private decalGeo = new THREE.PlaneGeometry(0.13, 0.13);
  private shockRingGeo = new THREE.RingGeometry(0.55, 0.92, 28);
  private fireballGeo = new THREE.SphereGeometry(0.85, 16, 12);

  private shellMat = new THREE.MeshStandardMaterial({
    color: 0xe6b85c,
    metalness: 0.94,
    roughness: 0.18,
    envMapIntensity: 1.7,
  });

  private decalBaseMat: THREE.MeshBasicMaterial;
  private puffTex: THREE.CanvasTexture;

  onShellBounce: (() => void) | null = null;
  onGrenadeBounce: ((pos: THREE.Vector3) => void) | null = null;
  onFragExplode: ((pos: THREE.Vector3, remote: boolean) => void) | null = null;
  onFlashExplode: ((pos: THREE.Vector3, remote: boolean) => void) | null = null;
  onSmokePop: ((pos: THREE.Vector3) => void) | null = null;

  constructor(private scene: THREE.Scene, private physics: PhysicsWorld) {
    this.tracerGeo.rotateX(Math.PI / 2);
    this.shockRingGeo.rotateX(-Math.PI / 2);
    this.puffTex = getDustPuffTexture();
    this.decalBaseMat = new THREE.MeshBasicMaterial({
      map: getBulletHoleTexture(),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });

    this.muzzleLight = new THREE.PointLight(0xffb85c, 0, 9, 2);
    this.scene.add(this.muzzleLight);

    this.blastLight = new THREE.PointLight(0xff9238, 0, 22, 1.8);
    this.scene.add(this.blastLight);
  }

  /** Removes all active combat VFX when switching maps or restarting a match. */
  clear() {
    for (const c of this.smokes) for (const p of c.sprites) { this.scene.remove(p.sprite); p.sprite.material.dispose(); }
    this.smokes.length = 0;

    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      (t.mesh.material as THREE.Material).dispose();
    }
    this.tracers.length = 0;

    for (const s of this.shells) this.scene.remove(s.mesh);
    this.shells.length = 0;

    for (const p of this.sparks) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.sparks.length = 0;

    for (const pf of this.puffs) {
      this.scene.remove(pf.sprite);
      pf.sprite.material.dispose();
    }
    this.puffs.length = 0;

    for (const d of this.decals) {
      this.scene.remove(d.mesh);
      (d.mesh.material as THREE.Material).dispose();
    }
    this.decals.length = 0;

    for (const sw of this.shockwaves) {
      this.scene.remove(sw.ring);
      this.scene.remove(sw.fireball);
      (sw.ring.material as THREE.Material).dispose();
      (sw.fireball.material as THREE.Material).dispose();
    }
    this.shockwaves.length = 0;

    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.grenades.length = 0;

    this.muzzleLight.intensity = 0;
    this.muzzleLightLife = 0;
    this.blastLight.intensity = 0;
    this.blastLightLife = 0;
  }

  /** Pulses the shared muzzle flash light and spawns a subtle barrel smoke puff. */
  spawnMuzzleFlash(pos: THREE.Vector3, dir?: THREE.Vector3) {
    this.muzzleLight.position.copy(pos);
    this.muzzleLight.intensity = 4.2;
    this.muzzleLightLife = 0.055;

    const smat = new THREE.SpriteMaterial({
      map: this.puffTex,
      color: 0xdad5cc,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(smat);
    sprite.position.copy(pos);
    const startScale = 0.12;
    sprite.scale.setScalar(startScale);
    const vel = dir
      ? dir.clone().multiplyScalar(0.8).add(new THREE.Vector3(0, 0.35, 0))
      : new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.45, (Math.random() - 0.5) * 0.4);
    this.scene.add(sprite);
    this.puffs.push({ sprite, vel, life: 0.28, maxLife: 0.28, startScale, endScale: 0.42, baseOpacity: 0.28 });
  }

  spawnTracer(from: THREE.Vector3, to: THREE.Vector3, color = 0xffe8a3) {
    const dist = from.distanceTo(to);
    if (dist < 0.25) return;

    this.spawnMuzzleFlash(from);

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    const len = Math.min(dist, 10);
    mesh.scale.set(1, 1, len);
    mesh.position.copy(from).lerp(to, Math.min(0.46, len / (2 * dist)));
    mesh.lookAt(to);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.068, maxLife: 0.068 });
  }

  spawnShell(origin: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3) {
    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.copy(origin);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.scene.add(mesh);
    const vel = new THREE.Vector3()
      .addScaledVector(right, 2.0 + Math.random() * 1.1)
      .addScaledVector(up, 1.25 + Math.random() * 0.7)
      .addScaledVector(forward, -0.35 + Math.random() * 0.45);
    const rotVel = new THREE.Vector3(
      (Math.random() - 0.5) * 30,
      (Math.random() - 0.5) * 30,
      (Math.random() - 0.5) * 30,
    );
    const groundY = this.physics.getGroundY(origin.x, origin.z, origin.y + 0.3) + 0.018;
    this.shells.push({ mesh, vel, rotVel, life: 2.8, groundY, bounced: false });
    if (this.shells.length > 40) {
      const old = this.shells.shift()!;
      this.scene.remove(old.mesh);
    }
  }

  /** Dust kicked up at the feet while sliding. */
  spawnDust(at: THREE.Vector3) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffTex, color: 0xcfc2ac, transparent: true, opacity: 0.4, depthWrite: false }));
    sprite.position.set(at.x + (Math.random() - 0.5) * 0.5, at.y + 0.12, at.z + (Math.random() - 0.5) * 0.5);
    sprite.scale.setScalar(0.3);
    this.scene.add(sprite);
    this.puffs.push({ sprite, vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.5, (Math.random() - 0.5) * 0.8), life: 0.55, maxLife: 0.55, startScale: 0.3, endScale: 1.3, baseOpacity: 0.4 });
  }

  spawnImpact(point: THREE.Vector3, normal: THREE.Vector3, surface: string, skipDecal = false) {
    const isMetal = surface === 'metal';
    const isWood = surface === 'wood';
    const isSand = surface === 'sand';
    const isBlood = surface === 'blood';

    // 1. Bullet hole decal flush against world surface
    if (!skipDecal && !isBlood) {
      const mat = this.decalBaseMat.clone();
      if (isMetal) mat.color.setHex(0xd8e2ec);
      else if (isWood) mat.color.setHex(0xc89b68);
      else if (isSand) mat.color.setHex(0xc8b28c);
      else mat.color.setHex(0xe4d5be);

      const decal = new THREE.Mesh(this.decalGeo, mat);
      decal.position.copy(point).addScaledVector(normal, 0.008);
      decal.lookAt(point.clone().add(normal));
      decal.rotateZ(Math.random() * Math.PI * 2);
      const s = 0.85 + Math.random() * 0.35;
      decal.scale.set(s, s, 1);
      this.scene.add(decal);
      this.decals.push({ mesh: decal, life: 20 });
      if (this.decals.length > 72) {
        const old = this.decals.shift()!;
        this.scene.remove(old.mesh);
        (old.mesh.material as THREE.Material).dispose();
      }
    }

    // 2. Surface-matched directional sparks / splinters / blood droplets
    const sparkColor = isBlood ? 0x991616 : isMetal ? 0xffd466 : isWood ? 0xb9854c : isSand ? 0xd9be91 : 0xffe6b3;
    const sparkCount = isMetal ? 11 : isBlood ? 7 : 5;
    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 && isMetal ? 0xffffff : sparkColor,
        transparent: true,
        opacity: 1,
        blending: (isWood || isBlood || isSand) ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      if (isBlood) mesh.scale.set(1.2, 1.2, 0.65);
      mesh.position.copy(point).addScaledVector(normal, 0.025);
      const vel = normal.clone().multiplyScalar(isMetal ? 3.2 + Math.random() * 4.2 : 2.1 + Math.random() * 3.0);
      vel.x += (Math.random() - 0.5) * 4.2;
      vel.y += 0.5 + Math.random() * 2.8;
      vel.z += (Math.random() - 0.5) * 4.2;
      mesh.lookAt(mesh.position.clone().add(vel));
      this.scene.add(mesh);
      const life = isMetal ? 0.20 + Math.random() * 0.20 : 0.16 + Math.random() * 0.16;
      this.sparks.push({ mesh, vel, life, maxLife: life });
    }

    // 3. Surface-tinted dust / blood mist plume
    const puffColor = isBlood
      ? 0x8f1818
      : isMetal
        ? 0xb8c2cc
        : isWood
          ? 0xc49c6c
          : isSand
            ? 0xd6ba8c
            : 0xdecbb0;
    const puffCount = isMetal ? 2 : isBlood ? 4 : 3;
    for (let i = 0; i < puffCount; i++) {
      const baseOpacity = isBlood ? 0.68 : isSand ? 0.56 : 0.48;
      const smat = new THREE.SpriteMaterial({
        map: this.puffTex,
        color: puffColor,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(smat);
      sprite.position.copy(point).addScaledVector(normal, 0.06 + i * 0.04);
      const startScale = isBlood ? 0.18 + Math.random() * 0.1 : 0.14 + Math.random() * 0.08;
      sprite.scale.setScalar(startScale);
      const vel = normal.clone().multiplyScalar(0.55 + Math.random() * 0.85);
      vel.x += (Math.random() - 0.5) * 0.75;
      vel.y += 0.32 + Math.random() * 0.6;
      vel.z += (Math.random() - 0.5) * 0.75;
      this.scene.add(sprite);
      const maxLife = 0.38 + Math.random() * 0.26;
      this.puffs.push({ sprite, vel, life: maxLife, maxLife, startScale, endScale: startScale * 3.5, baseOpacity });
    }
  }

  /** HE fireball + expanding shockwave ring + blast light + scorch decal + ember burst. */
  spawnExplosion(pos: THREE.Vector3, color = 0xff7b24) {
    const isFlash = color === 0xffffff;

    // 1. Dynamic blast light flash
    this.blastLight.color.setHex(isFlash ? 0xf2f7ff : 0xff8c2b);
    this.blastLight.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0));
    this.blastLight.intensity = isFlash ? 16 : 12;
    this.blastLightLife = isFlash ? 0.22 : 0.36;

    // 2. Fireball sphere + shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: isFlash ? 0xffffff : 0xffc87a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.shockRingGeo, ringMat);
    ring.position.set(pos.x, pos.y + 0.12, pos.z);
    ring.scale.setScalar(0.25);
    this.scene.add(ring);

    const fireMat = new THREE.MeshBasicMaterial({
      color: isFlash ? 0xffffff : 0xff9a36,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fireball = new THREE.Mesh(this.fireballGeo, fireMat);
    fireball.position.set(pos.x, pos.y + 0.45, pos.z);
    fireball.scale.setScalar(0.35);
    this.scene.add(fireball);

    this.shockwaves.push({ ring, fireball, life: 0.42, maxLife: 0.42 });

    // 3. Scorch mark on ground for HE grenades
    if (!isFlash) {
      const smat = this.decalBaseMat.clone();
      smat.color.setHex(0x1f1c19);
      smat.opacity = 0.88;
      const scorch = new THREE.Mesh(this.decalGeo, smat);
      const gy = this.physics.getGroundY(pos.x, pos.z, pos.y + 0.5);
      scorch.position.set(pos.x, gy + 0.014, pos.z);
      scorch.rotation.x = -Math.PI / 2;
      scorch.scale.set(16, 16, 1);
      this.scene.add(scorch);
      this.decals.push({ mesh: scorch, life: 28 });
    }

    // 4. Shrapnel / ember sparks
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfff3b8 : color,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.scale.set(2.2, 2.2, 3.4);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 15,
        2.8 + Math.random() * 11,
        (Math.random() - 0.5) * 15,
      );
      mesh.lookAt(pos.clone().add(vel));
      this.scene.add(mesh);
      this.sparks.push({ mesh, vel, life: 0.4 + Math.random() * 0.3, maxLife: 0.7 });
    }

    // 5. Billowing smoke plume
    for (let i = 0; i < 10; i++) {
      const smat = new THREE.SpriteMaterial({
        map: this.puffTex,
        color: isFlash ? 0xffffff : i % 2 === 0 ? 0x4f473e : 0x6b5f52,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(smat);
      sprite.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.25, (Math.random() - 0.5) * 0.6));
      const vel = new THREE.Vector3((Math.random() - 0.5) * 3.8, 1.4 + Math.random() * 2.8, (Math.random() - 0.5) * 3.8);
      this.scene.add(sprite);
      this.puffs.push({ sprite, vel, life: 1.05, maxLife: 1.05, startScale: 0.65, endScale: 3.4, baseOpacity: 0.68 });
    }
  }

  /** Dense volumetric-looking smoke cloud with layered soft billowing sprites. */
  spawnSmoke(pos: THREE.Vector3) {
    const center = pos.clone();
    center.y = Math.max(center.y, 0.2);
    const sprites: SmokeCloud['sprites'] = [];
    for (let i = 0; i < 32; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 2.45;
      const offset = new THREE.Vector3(Math.cos(a) * r, 0.45 + Math.random() * 2.35, Math.sin(a) * r);
      const tone = 0.68 + Math.random() * 0.2;
      const mat = new THREE.SpriteMaterial({
        map: this.puffTex,
        color: new THREE.Color(tone, tone * 1.01, tone * 1.04),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(center);
      sprite.material.rotation = Math.random() * Math.PI * 2;
      this.scene.add(sprite);
      sprites.push({ sprite, offset, size: 2.7 + Math.random() * 1.9, phase: Math.random() * Math.PI * 2 });
    }
    this.smokes.push({ center, sprites, age: 0, radius: 0 });
    this.onSmokePop?.(center);
  }

  /** True if the segment a->b passes through an active smoke cloud. */
  smokeBlocks(a: THREE.Vector3, b: THREE.Vector3): boolean {
    for (const c of this.smokes) {
      if (c.radius < 0.5) continue;
      const cx = c.center.x, cy = c.center.y + 1.3, cz = c.center.z;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const len2 = dx * dx + dy * dy + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy + (cz - a.z) * dz) / len2));
      const px = a.x + dx * t - cx, py = a.y + dy * t - cy, pz = a.z + dz * t - cz;
      if (px * px + py * py * 0.6 + pz * pz < c.radius * c.radius) return true;
    }
    return false;
  }

  private updateSmokes(dt: number) {
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const c = this.smokes[i];
      c.age += dt;
      const L = EffectsManager.SMOKE_LIFE;
      const grow = Math.min(1, c.age / 1.15);
      const fade = c.age > L - 2.5 ? Math.max(0, (L - c.age) / 2.5) : 1;
      c.radius = EffectsManager.SMOKE_RADIUS * grow * (0.6 + 0.4 * fade);
      for (const p of c.sprites) {
        const e = 1 - Math.pow(1 - grow, 3);
        const driftX = Math.sin(c.age * 0.45 + p.phase) * 0.14;
        const driftZ = Math.cos(c.age * 0.40 + p.phase) * 0.14;
        p.sprite.position.set(
          c.center.x + p.offset.x * e + driftX,
          c.center.y + p.offset.y * e + c.age * 0.02,
          c.center.z + p.offset.z * e + driftZ,
        );
        const sc = p.size * (0.35 + 0.65 * e);
        p.sprite.scale.set(sc, sc, 1);
        p.sprite.material.opacity = 0.92 * grow * fade;
        p.sprite.material.rotation += dt * 0.045;
      }
      if (c.age >= L) {
        for (const p of c.sprites) { this.scene.remove(p.sprite); p.sprite.material.dispose(); }
        this.smokes.splice(i, 1);
      }
    }
  }

  spawnGrenade(type: GrenadeType, origin: THREE.Vector3, dir: THREE.Vector3, remote = false) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: type === 'frag' ? 0x3b4f33 : type === 'smoke' ? 0x6b7a55 : 0xc7ccd1, roughness: 0.45, metalness: 0.4 }),
    );
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.035, 0.04, 8),
      new THREE.MeshStandardMaterial({ color: type === 'frag' ? 0xcfa43c : 0x3b82f6, metalness: 0.7, roughness: 0.25 }),
    );
    cap.position.y = 0.085;
    g.add(body, cap);
    g.position.copy(origin);
    this.scene.add(g);

    const vel = dir.clone().multiplyScalar(14.5);
    vel.y += 3.6;
    this.grenades.push({ type, mesh: g, pos: origin.clone(), vel, fuse: type === 'flash' ? 1.45 : type === 'smoke' ? 1.7 : 1.9, remote });
  }

  update(dt: number) {
    // Transient lights decay
    if (this.muzzleLightLife > 0) {
      this.muzzleLightLife -= dt;
      this.muzzleLight.intensity = Math.max(0, (this.muzzleLightLife / 0.055) * 4.2);
    }
    if (this.blastLightLife > 0) {
      this.blastLightLife -= dt;
      this.blastLight.intensity = Math.max(0, (this.blastLightLife / 0.36) * 12);
    }

    this.updateSmokes(dt);

    // Expanding shockwaves & fireballs
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.ring);
        this.scene.remove(sw.fireball);
        (sw.ring.material as THREE.Material).dispose();
        (sw.fireball.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const prog = 1 - sw.life / sw.maxLife;
        const ease = 1 - Math.pow(1 - prog, 3);
        sw.ring.scale.setScalar(0.25 + ease * 6.5);
        (sw.ring.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.78;
        sw.fireball.scale.setScalar(0.35 + ease * 3.2);
        (sw.fireball.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - prog * 1.4) * 0.92);
      }
    }

    // Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    // Ground-aware Brass Shells
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vel.y -= 15 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      if (s.mesh.position.y < s.groundY) {
        s.mesh.position.y = s.groundY;
        if (!s.bounced && Math.abs(s.vel.y) > 0.8) {
          s.bounced = true;
          this.onShellBounce?.();
        }
        s.vel.y *= -0.36;
        s.vel.x *= 0.62;
        s.vel.z *= 0.62;
        s.rotVel.multiplyScalar(0.5);
      }
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.shells.splice(i, 1);
      }
    }

    // Directional Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.life -= dt;
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      } else {
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, p.life / p.maxLife);
      }
    }

    // Volumetric Dust / Smoke / Blood Puffs
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const pf = this.puffs[i];
      pf.life -= dt;
      pf.vel.multiplyScalar(Math.exp(-dt * 4));
      pf.sprite.position.addScaledVector(pf.vel, dt);
      if (pf.life <= 0) {
        this.scene.remove(pf.sprite);
        pf.sprite.material.dispose();
        this.puffs.splice(i, 1);
      } else {
        const prog = 1 - pf.life / pf.maxLife;
        pf.sprite.scale.setScalar(THREE.MathUtils.lerp(pf.startScale, pf.endScale, prog));
        pf.sprite.material.opacity = (1 - prog) * pf.baseOpacity;
      }
    }

    // Bullet-hole & Scorch Decals
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.decals.splice(i, 1);
      } else if (d.life < 2) {
        (d.mesh.material as THREE.MeshBasicMaterial).opacity = (d.life / 2) * 0.92;
      }
    }

    // Physical Grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 17 * dt;
      const step = g.vel.clone().multiplyScalar(dt);
      const dist = step.length();
      if (dist > 1e-4) {
        const hit = this.physics.raycast(g.pos, step.clone().divideScalar(dist), dist + 0.08);
        if (hit) {
          g.pos.copy(hit.point).addScaledVector(hit.normal, 0.08);
          const vn = g.vel.dot(hit.normal);
          g.vel.addScaledVector(hit.normal, -1.55 * vn);
          g.vel.multiplyScalar(0.68);
          if (Math.abs(vn) > 1.5) this.onGrenadeBounce?.(g.pos);
        } else {
          g.pos.add(step);
        }
      }
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 7;
      g.mesh.rotation.z += dt * 5;

      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        if (g.type === 'frag') {
          this.spawnExplosion(g.pos);
          this.onFragExplode?.(g.pos, !!g.remote);
        } else if (g.type === 'smoke') {
          this.spawnSmoke(g.pos);
        } else {
          this.spawnExplosion(g.pos, 0xffffff);
          this.onFlashExplode?.(g.pos, !!g.remote);
        }
        this.grenades.splice(i, 1);
      }
    }
  }
}
