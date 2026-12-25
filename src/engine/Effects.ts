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
}

interface Decal {
  mesh: THREE.Mesh;
  life: number;
}

interface SmokeCloud {
  center: THREE.Vector3;
  sprites: { sprite: THREE.Sprite; offset: THREE.Vector3; size: number }[];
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
 * Standoff 2 / CS:Source-style Combat VFX System:
 * - Polygon-offset textured bullet-hole decals on walls, crates & containers
 * - Directional bright spark streaks + surface-tinted volumetric dust puffs
 * - Shiny HDRI-reflective brass shell casings ejecting & clinking on bounce
 * - Glowing additive bullet tracers & physical grenades
 */
export class EffectsManager {
  private tracers: Tracer[] = [];
  private shells: Shell[] = [];
  private sparks: Spark[] = [];
  private puffs: DustPuff[] = [];
  private decals: Decal[] = [];
  grenades: ThrownGrenade[] = [];
  private smokes: SmokeCloud[] = [];
  /** Seconds a smoke cloud lasts (incl. 2.5 s fade-out). */
  static readonly SMOKE_LIFE = 15;
  static readonly SMOKE_RADIUS = 3.1;

  private tracerGeo = new THREE.CylinderGeometry(0.010, 0.014, 1, 6);
  private shellGeo = new THREE.CylinderGeometry(0.007, 0.0085, 0.036, 8);
  private sparkGeo = new THREE.BoxGeometry(0.016, 0.016, 0.095);
  private decalGeo = new THREE.PlaneGeometry(0.13, 0.13);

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

    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.grenades.length = 0;
  }

  spawnTracer(from: THREE.Vector3, to: THREE.Vector3, color = 0xffe8a3) {
    const dist = from.distanceTo(to);
    if (dist < 0.25) return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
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
      (Math.random() - 0.5) * 28,
      (Math.random() - 0.5) * 28,
      (Math.random() - 0.5) * 28,
    );
    this.shells.push({ mesh, vel, rotVel, life: 2.2, bounced: false });
    if (this.shells.length > 28) {
      const old = this.shells.shift()!;
      this.scene.remove(old.mesh);
    }
  }

  spawnImpact(point: THREE.Vector3, normal: THREE.Vector3, surface: string, skipDecal = false) {
    // 1. Bullet hole decal flush against world surface
    if (!skipDecal) {
      const mat = this.decalBaseMat.clone();
      if (surface === 'metal') mat.color.setHex(0xd8e2ec);
      else if (surface === 'wood') mat.color.setHex(0xc89b68);
      else mat.color.setHex(0xe4d5be);

      const decal = new THREE.Mesh(this.decalGeo, mat);
      decal.position.copy(point).addScaledVector(normal, 0.008);
      decal.lookAt(point.clone().add(normal));
      decal.rotateZ(Math.random() * Math.PI * 2);
      const s = 0.85 + Math.random() * 0.35;
      decal.scale.set(s, s, 1);
      this.scene.add(decal);
      this.decals.push({ mesh: decal, life: 18 });
      if (this.decals.length > 64) {
        const old = this.decals.shift()!;
        this.scene.remove(old.mesh);
        (old.mesh.material as THREE.Material).dispose();
      }
    }

    // 2. Directional hot spark streaks / wood splinters
    const isMetal = surface === 'metal';
    const isWood = surface === 'wood';
    const sparkColor = isMetal ? 0xffd466 : isWood ? 0xc79256 : 0xffe6b3;
    const sparkCount = isMetal ? 9 : 5;
    for (let i = 0; i < sparkCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 && isMetal ? 0xffffff : sparkColor,
        transparent: true,
        opacity: 1,
        blending: isWood ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(point).addScaledVector(normal, 0.025);
      const vel = normal.clone().multiplyScalar(2.6 + Math.random() * 3.8);
      vel.x += (Math.random() - 0.5) * 4.5;
      vel.y += 0.6 + Math.random() * 3.0;
      vel.z += (Math.random() - 0.5) * 4.5;
      mesh.lookAt(mesh.position.clone().add(vel));
      this.scene.add(mesh);
      const life = 0.16 + Math.random() * 0.18;
      this.sparks.push({ mesh, vel, life, maxLife: life });
    }

    // 3. Volumetric dust / smoke puff burst
    const puffColor = surface === 'blood'
      ? 0xaa1e1e
      : isMetal
        ? 0xb8c2cc
        : isWood
          ? 0xc49c6c
          : 0xdecbb0;
    const puffCount = isMetal ? 2 : 3;
    for (let i = 0; i < puffCount; i++) {
      const smat = new THREE.SpriteMaterial({
        map: this.puffTex,
        color: puffColor,
        transparent: true,
        opacity: surface === 'blood' ? 0.65 : 0.48,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(smat);
      sprite.position.copy(point).addScaledVector(normal, 0.06 + i * 0.04);
      const startScale = 0.14 + Math.random() * 0.08;
      sprite.scale.setScalar(startScale);
      const vel = normal.clone().multiplyScalar(0.55 + Math.random() * 0.8);
      vel.x += (Math.random() - 0.5) * 0.7;
      vel.y += 0.35 + Math.random() * 0.6;
      vel.z += (Math.random() - 0.5) * 0.7;
      this.scene.add(sprite);
      const maxLife = 0.36 + Math.random() * 0.24;
      this.puffs.push({ sprite, vel, life: maxLife, maxLife, startScale, endScale: startScale * 3.4 });
    }
  }

  spawnExplosion(pos: THREE.Vector3, color = 0xff7b24) {
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfff3b8 : color,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.scale.set(2.2, 2.2, 3.2);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        2.5 + Math.random() * 10,
        (Math.random() - 0.5) * 14,
      );
      mesh.lookAt(pos.clone().add(vel));
      this.scene.add(mesh);
      this.sparks.push({ mesh, vel, life: 0.38 + Math.random() * 0.28, maxLife: 0.66 });
    }
    for (let i = 0; i < 7; i++) {
      const smat = new THREE.SpriteMaterial({
        map: this.puffTex,
        color: color === 0xffffff ? 0xffffff : 0x5c5349,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(smat);
      sprite.position.copy(pos);
      const vel = new THREE.Vector3((Math.random() - 0.5) * 3.5, 1.2 + Math.random() * 2.5, (Math.random() - 0.5) * 3.5);
      this.scene.add(sprite);
      this.puffs.push({ sprite, vel, life: 0.85, maxLife: 0.85, startScale: 0.6, endScale: 2.8 });
    }
  }

  /** Volumetric smoke: a cluster of large soft sprites around the landing point. */
  spawnSmoke(pos: THREE.Vector3) {
    const center = pos.clone();
    center.y = Math.max(center.y, 0.2);
    const sprites: SmokeCloud['sprites'] = [];
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 2.4;
      const offset = new THREE.Vector3(Math.cos(a) * r, 0.5 + Math.random() * 2.2, Math.sin(a) * r);
      const tone = 0.72 + Math.random() * 0.16;
      const mat = new THREE.SpriteMaterial({ map: this.puffTex, color: new THREE.Color(tone, tone, tone * 1.02), transparent: true, opacity: 0, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(center);
      sprite.material.rotation = Math.random() * Math.PI * 2;
      this.scene.add(sprite);
      sprites.push({ sprite, offset, size: 2.6 + Math.random() * 1.8 });
    }
    this.smokes.push({ center, sprites, age: 0, radius: 0 });
    this.onSmokePop?.(center);
  }

  /** True if the segment a->b passes through an active smoke cloud (used to block aim assist / auto-fire). */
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
      const grow = Math.min(1, c.age / 1.2);
      const fade = c.age > L - 2.5 ? Math.max(0, (L - c.age) / 2.5) : 1;
      c.radius = EffectsManager.SMOKE_RADIUS * grow * (0.6 + 0.4 * fade);
      for (const p of c.sprites) {
        const e = 1 - Math.pow(1 - grow, 3);
        p.sprite.position.set(c.center.x + p.offset.x * e, c.center.y + p.offset.y * e + c.age * 0.02, c.center.z + p.offset.z * e);
        const sc = p.size * (0.35 + 0.65 * e);
        p.sprite.scale.set(sc, sc, 1);
        p.sprite.material.opacity = 0.9 * grow * fade;
        p.sprite.material.rotation += dt * 0.05;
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
    this.updateSmokes(dt);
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

    // Brass Shells
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vel.y -= 15 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      if (s.mesh.position.y < 0.018) {
        s.mesh.position.y = 0.018;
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

    // Volumetric Dust Puffs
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
        pf.sprite.material.opacity = (1 - prog) * 0.48;
      }
    }

    // Bullet-hole Decals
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
