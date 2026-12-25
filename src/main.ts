import * as THREE from 'three';
import './styles/main.css';
import { Engine } from './engine/Engine';
import { PhysicsWorld } from './engine/Physics';
import { InputState } from './engine/InputState';
import { PlayerController } from './engine/PlayerController';
import { EffectsManager } from './engine/Effects';
import { AssetLoader } from './engine/AssetLoader';
import { Settings } from './engine/Settings';
import { ViewmodelController } from './weapons/Viewmodel';
import { WEAPONS, type WeaponId } from './weapons/WeaponDefs';
import { TouchControls } from './controls/TouchControls';
import { DesktopControls } from './controls/DesktopControls';
import { AudioEngine } from './audio/AudioEngine';
import { GAME_MODES, MapManager } from './maps/MapManager';
import type { GameModeId, MapId } from './maps/MapBuilder';
import { Hud, type RadarBlip } from './ui/Hud';
import { MainMenu } from './ui/MainMenu';
import { PauseMenu } from './ui/PauseMenu';
import { SettingsMenu } from './ui/SettingsMenu';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const engine = new Engine(canvas);
const physics = new PhysicsWorld();
const input = new InputState();
const player = new PlayerController(physics, input);
const effects = new EffectsManager(engine.scene, physics);
const viewmodel = new ViewmodelController(engine.viewScene, engine.scene);
const mapMgr = new MapManager(engine, physics);
const touch = new TouchControls(uiRoot, input);
const desktop = new DesktopControls(canvas, input);
const hud = new Hud(uiRoot);
const menu = new MainMenu(uiRoot);
const pauseMenu = new PauseMenu(uiRoot);
const settingsMenu = new SettingsMenu(uiRoot);

const ALL_WEAPONS: WeaponId[] = ['ak47', 'm4a4', 'm4a1s', 'awp', 'deagle', 'usps', 'knife', 'frag', 'flash'];
const GG_ORDER: WeaponId[] = ['ak47', 'm4a4', 'm4a1s', 'awp', 'deagle', 'usps', 'knife'];

let inMenu = true;
let paused = false;
let activeMode: GameModeId = 'defusal';
let ggTier = 0;
let touchToggleState: boolean | null = null;
let orbitAngle = 0.55;
let screenShake = 0;

function syncWeaponUi() {
  const def = viewmodel.def;
  touch.setWeaponContext({ isMelee: !!def.melee, isGrenade: !!def.grenade });
  hud.renderSlots(viewmodel.activeId, viewmodel.slotChoices);
}

function clearHeldInputs() {
  input.fire = false;
  input.crouch = false;
  input.moveX = 0;
  input.moveY = 0;
}

function enterMenuMode() {
  inMenu = true;
  paused = false;
  if (document.pointerLockElement) document.exitPointerLock();
  clearHeldInputs();
  desktop.enabled = false;
  hud.setVisible(false);
  pauseMenu.hide();
  touch.setVisible(false);
  engine.viewScene.visible = false;
  menu.show();
}

function openPause() {
  if (inMenu || paused) return;
  paused = true;
  if (document.pointerLockElement) document.exitPointerLock();
  clearHeldInputs();
  desktop.enabled = false;
  touch.setVisible(false);
  const modeMeta = GAME_MODES.find(m => m.id === activeMode);
  pauseMenu.setMatchInfo(mapMgr.currentMap?.meta.name ?? 'MAP', modeMeta?.name.toUpperCase() ?? activeMode.toUpperCase());
  pauseMenu.show();
}

function resumeMatch() {
  if (!paused) return;
  paused = false;
  pauseMenu.hide();
  settingsMenu.hide();
  touch.setVisible(touchToggleState);
  desktop.enabled = true;
}

function startMatch(modeId: GameModeId, mapId: MapId) {
  activeMode = modeId;
  ggTier = 0;
  const spawn = mapMgr.loadMap(mapId, modeId);
  effects.clear();
  player.spawn(spawn.x, spawn.y, spawn.z, spawn.yaw);
  hud.resetScore();

  for (const wid of ALL_WEAPONS) viewmodel.giveWeapon(wid);
  viewmodel.equip(modeId === 'gungame' ? GG_ORDER[0] : 'ak47', true);
  syncWeaponUi();

  inMenu = false;
  paused = false;
  menu.hide();
  pauseMenu.hide();
  settingsMenu.hide();
  hud.setVisible(true);
  touch.setVisible(touchToggleState);
  desktop.enabled = true;
  engine.viewScene.visible = true;
  hud.showToast(`${mapMgr.currentMap?.meta.name ?? mapId.toUpperCase()} · ${modeId.toUpperCase()}`);
  AudioEngine.playRadio('round_start');
}

function registerKill() {
  hud.addScoreKill();
  if (activeMode === 'gungame') {
    ggTier = (ggTier + 1) % GG_ORDER.length;
    const nextWpn = GG_ORDER[ggTier];
    viewmodel.giveWeapon(nextWpn);
    viewmodel.equip(nextWpn);
    syncWeaponUi();
    hud.showToast(`TIER ${ggTier + 1}/${GG_ORDER.length} · ${WEAPONS[nextWpn].name}`);
  }
}

// Initial live 3D map backdrop behind the Play Menu
const initSpawn = mapMgr.loadMap('dustline', 'defusal');
player.spawn(initSpawn.x, initSpawn.y, initSpawn.z, initSpawn.yaw);
syncWeaponUi();
enterMenuMode();

// Probe `/public/models/*.glb` in background; swap in real GLB rigs automatically if present
AssetLoader.useRenderer(engine.renderer);
AssetLoader.preloadAll().then(() => {
  viewmodel.rebuildRigs();
  mapMgr.respawnAllBots();
  syncWeaponUi();
});

// Lobby menu callbacks
menu.onPreviewMap = mapId => {
  effects.clear();
  const spawn = mapMgr.loadMap(mapId, activeMode);
  player.spawn(spawn.x, spawn.y, spawn.z, spawn.yaw);
  orbitAngle = 0.55;
};
menu.onStartMatch = (modeId, mapId) => startMatch(modeId, mapId);
menu.onOpenSettings = () => {
  menu.hide();
  settingsMenu.open(() => menu.show());
};

// Pause menu callbacks
pauseMenu.onResume = () => resumeMatch();
pauseMenu.onSettings = () => {
  pauseMenu.hide();
  settingsMenu.open(() => pauseMenu.show());
};
pauseMenu.onCustomizeHud = () => {
  pauseMenu.hide();
  touch.enterLayoutEditor(() => pauseMenu.show());
};
pauseMenu.onMainLobby = () => enterMenuMode();

// Settings menu Customize Touch Layout button
settingsMenu.onCustomizeTouch = () => {
  touch.enterLayoutEditor(() => settingsMenu.show());
};

// HUD callbacks
hud.onPause = () => {
  AudioEngine.playUiClick();
  openPause();
};
hud.onSelectSlot = slot => {
  viewmodel.equipSlot(slot);
  syncWeaponUi();
};
hud.onCycleDelta = dir => {
  viewmodel.cycleSlot(dir);
  syncWeaponUi();
};
hud.onToggleTouch = () => {
  touchToggleState = touchToggleState === null ? true : !touchToggleState;
  touch.setVisible(touchToggleState);
  AudioEngine.playUiClick();
};

// Desktop shortcuts: P to Pause/Resume, M for Main Lobby
window.addEventListener('keydown', e => {
  if (e.code === 'KeyP' && !inMenu && settingsMenu.root.classList.contains('hidden')) {
    AudioEngine.playUiClick();
    if (paused) resumeMatch();
    else openPause();
  }
  if (e.code === 'KeyM' && !inMenu && settingsMenu.root.classList.contains('hidden')) {
    AudioEngine.playUiClick();
    enterMenuMode();
  }
});

// Bot gunfire tracers + distance-attenuated SFX
mapMgr.onBotFire = (from, to, team) => {
  effects.spawnTracer(from, to, team === 't' ? 0xffd080 : 0x9dd4ff);
  const dist = player.pos.distanceTo(from);
  const distScale = THREE.MathUtils.clamp(1 - dist / 46, 0.1, 0.5);
  AudioEngine.playShot(team === 't' ? 'ak47' : 'm4a1s', distScale);
};

// Audio & grenade callbacks
player.onFootstep = (_surf, loud) => AudioEngine.playFootstep(loud);
player.onLand = impact => AudioEngine.playLand(impact);
effects.onShellBounce = () => AudioEngine.playShellClink();
effects.onGrenadeBounce = () => AudioEngine.playGrenadeBounce();
effects.onFragExplode = pos => {
  AudioEngine.playExplosion();
  engine.punchFov(2.8);
  for (const t of mapMgr.targets) {
    if (t.downTimer <= 0 && t.group.position.distanceTo(pos) < 5.5) {
      const blastDir = t.group.position.clone().sub(pos).normalize();
      if (mapMgr.damageTarget(t, 120, blastDir, false)) registerKill();
      hud.triggerHit(false);
    }
  }
};
effects.onFlashExplode = pos => {
  AudioEngine.playFlashbang();
  const eye = engine.camera.position;
  const dist = eye.distanceTo(pos);
  if (dist < 16) {
    const toFlash = pos.clone().sub(eye).normalize();
    const facing = player.aimDirection().dot(toFlash);
    hud.triggerFlash(facing > 0.25 ? 0.95 : 0.35);
  }
};

// Ballistics: hitscan with spread, recoil kick + FOV punch, left/right-hand muzzle/shells, decals
viewmodel.onFireShot = (id, yawKick, pitchKick, spread) => {
  const def = WEAPONS[id];
  const handSign = Settings.data.weaponHand === 'left' ? -1 : 1;

  player.punchPitch += pitchKick;
  player.punchYaw += yawKick;
  player.punchRoll += (Math.random() - 0.5) * (id === 'awp' ? 0.032 : id === 'deagle' ? 0.022 : 0.011);
  engine.punchFov(id === 'awp' ? 4.2 : id === 'deagle' ? 2.4 : 1.35);
  screenShake = Math.min(0.025, screenShake + (id === 'awp' ? 0.018 : 0.0045));

  const origin = engine.camera.position.clone();
  const dir = player.aimDirection();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(engine.camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(engine.camera.quaternion);

  dir.addScaledVector(right, (Math.random() - 0.5) * 2 * spread);
  dir.addScaledVector(up, (Math.random() - 0.5) * 2 * spread);
  dir.normalize();

  const worldHit = physics.raycast(origin, dir, 140);
  const maxDist = worldHit ? worldHit.distance : 140;
  const targetHit = mapMgr.raycastTargets(origin, dir, maxDist);

  const endPoint = targetHit
    ? targetHit.point
    : (worldHit ? worldHit.point : origin.clone().addScaledVector(dir, 90));

  const muzzleWorld = origin.clone()
    .addScaledVector(dir, 0.58)
    .addScaledVector(right, 0.16 * handSign)
    .addScaledVector(up, -0.10);
  effects.spawnTracer(muzzleWorld, endPoint);

  const ejectPos = origin.clone()
    .addScaledVector(dir, 0.36)
    .addScaledVector(right, 0.22 * handSign)
    .addScaledVector(up, -0.11);
  effects.spawnShell(ejectPos, right.clone().multiplyScalar(handSign), up, dir);

  if (targetHit) {
    const hs = targetHit.zone === 'head';
    const mult = hs ? def.headshotMult : targetHit.zone === 'limb' ? 0.75 : 1.0;
    const dmg = Math.round(def.damage * mult);
    if (mapMgr.damageTarget(targetHit.target, dmg, dir, hs)) registerKill();
    AudioEngine.playHit(hs);
    hud.triggerHit(hs);
    effects.spawnImpact(targetHit.point, dir.clone().negate(), hs ? 'metal' : 'blood', true);
  } else if (worldHit) {
    effects.spawnImpact(worldHit.point, worldHit.normal, worldHit.collider.surface, false);
  }
};

viewmodel.onMeleeHit = (id, heavy) => {
  const def = WEAPONS[id];
  engine.punchFov(heavy ? 2.2 : 0.9);
  player.punchPitch += heavy ? -0.025 : -0.01;

  const origin = engine.camera.position.clone();
  const dir = player.aimDirection();
  const reach = heavy ? 2.45 : 2.25;
  const hit = mapMgr.raycastTargets(origin, dir, reach);
  if (hit) {
    const hs = hit.zone === 'head';
    const base = heavy ? (def.heavyDamage ?? 95) : def.damage;
    const killed = mapMgr.damageTarget(hit.target, base * (hs ? 2 : 1), dir, hs);
    if (killed) registerKill();
    AudioEngine.playHit(hs);
    hud.triggerHit(hs);
    if (heavy && !hs) hud.showToast('HEAVY STAB');
    effects.spawnImpact(hit.point, dir.clone().negate(), 'blood', true);
  } else {
    const wall = physics.raycast(origin, dir, 2.05);
    if (wall) effects.spawnImpact(wall.point, wall.normal, wall.collider.surface, false);
  }
};

viewmodel.onThrowGrenade = type => {
  const origin = engine.camera.position.clone().addScaledVector(player.aimDirection(), 0.45);
  effects.spawnGrenade(type, origin, player.aimDirection());
};

const radarBlips: RadarBlip[] = [];
const tmpToEnemy = new THREE.Vector3();
const tmpAimDir = new THREE.Vector3();

function isEnemy(team: 'ct' | 't') {
  return activeMode === 'gungame' ? true : team === 't';
}

// Main loop
engine.onUpdate((dt, time) => {
  if (inMenu) {
    const map = mapMgr.currentMap;
    if (map) {
      orbitAngle += dt * 0.14;
      engine.camera.position.set(
        map.orbitCenter.x + Math.sin(orbitAngle) * map.orbitRadius,
        map.orbitHeight,
        map.orbitCenter.z + Math.cos(orbitAngle) * map.orbitRadius,
      );
      engine.camera.lookAt(map.orbitCenter);
    }
    engine.zoom = 1;
    engine.updateFov();
    effects.update(dt);
    mapMgr.update(dt, time, undefined, true);
    input.endFrame();
    return;
  }

  if (paused) {
    input.endFrame();
    return;
  }

  desktop.poll();

  if (input.reloadPressed) viewmodel.startReload();
  if (input.inspectPressed) viewmodel.startInspect();
  if (input.slotRequest !== null) {
    viewmodel.equipSlot(input.slotRequest);
    syncWeaponUi();
  }
  if (input.nextWeapon) {
    viewmodel.cycleSlot(1);
    syncWeaponUi();
  }

  const def = viewmodel.def;
  player.weaponSpeed = def.moveSpeed;
  player.aiming = viewmodel.scoped;

  const targetZoom = viewmodel.scoped ? (def.scopeZoom ?? 1.25) : 1;
  engine.zoom = THREE.MathUtils.lerp(engine.zoom, targetZoom, Math.min(1, dt * 14));
  engine.updateFov();

  const rawLookDX = input.lookDX;
  const rawLookDY = input.lookDY;

  player.update(dt);
  screenShake = Math.max(0, screenShake - dt * 0.14);
  player.applyCamera(engine.camera, screenShake);

  // Subtle Mobile Aim Assist (gentle cone nudge toward visible enemies)
  const aaMode = Settings.data.aimAssist;
  if (aaMode !== 'off' && !def.grenade) {
    const maxAngle = THREE.MathUtils.degToRad(aaMode === 'medium' ? 9.5 : 5.5);
    const strength = aaMode === 'medium' ? 5.2 : 2.6;
    const eye = engine.camera.position;
    player.aimDirection(tmpAimDir);
    let bestAngle = maxAngle;
    let bestYawDelta = 0;
    let bestPitchDelta = 0;

    for (const t of mapMgr.targets) {
      if (t.downTimer > 0 || !isEnemy(t.soldier.team)) continue;
      tmpToEnemy.set(t.group.position.x, t.group.position.y + 1.32, t.group.position.z).sub(eye);
      const dist = tmpToEnemy.length();
      if (dist < 1.2 || dist > 55) continue;
      tmpToEnemy.divideScalar(dist);
      const dot = THREE.MathUtils.clamp(tmpAimDir.dot(tmpToEnemy), -1, 1);
      const ang = Math.acos(dot);
      if (ang < bestAngle) {
        // Confirm line-of-sight before pulling aim
        const wall = physics.raycast(eye, tmpToEnemy, dist - 0.35);
        if (!wall) {
          bestAngle = ang;
          const targetYaw = Math.atan2(-tmpToEnemy.x, -tmpToEnemy.z);
          let dyaw = (targetYaw - player.yaw) % (Math.PI * 2);
          if (dyaw > Math.PI) dyaw -= Math.PI * 2;
          if (dyaw < -Math.PI) dyaw += Math.PI * 2;
          const targetPitch = Math.asin(THREE.MathUtils.clamp(tmpToEnemy.y, -1, 1));
          bestYawDelta = dyaw;
          bestPitchDelta = targetPitch - player.pitch;
        }
      }
    }
    if (bestAngle < maxAngle) {
      const k = Math.min(0.18, strength * dt);
      player.yaw += bestYawDelta * k;
      player.pitch = THREE.MathUtils.clamp(player.pitch + bestPitchDelta * k, -1.45, 1.45);
      player.applyCamera(engine.camera, screenShake);
    }
  }

  // Mobile Auto-Fire (automatically triggers when crosshair is squarely on an enemy)
  let autoFireTrigger = false;
  if (Settings.data.autoFire && !def.melee && !def.grenade) {
    const eye = engine.camera.position;
    player.aimDirection(tmpAimDir);
    const wallHit = physics.raycast(eye, tmpAimDir, 90);
    const maxDist = wallHit ? wallHit.distance : 90;
    const hit = mapMgr.raycastTargets(eye, tmpAimDir, maxDist);
    if (hit && isEnemy(hit.target.soldier.team)) {
      autoFireTrigger = true;
    }
  }

  viewmodel.update(dt, engine.camera, {
    fireHeld: input.fire || autoFireTrigger,
    altFirePressed: input.altFirePressed,
    speedFactor: player.speedFactor,
    bobPhase: player.bobPhase,
    grounded: player.grounded,
    crouching: player.crouchT > 0.5,
    lookDX: rawLookDX,
    lookDY: rawLookDY,
  });

  effects.update(dt);
  mapMgr.update(dt, time, player.pos, false);

  // Build radar blips & alive counts
  radarBlips.length = 0;
  let tAlive = 0;
  let ctAlive = 1;
  for (const t of mapMgr.targets) {
    const alive = t.downTimer <= 0;
    if (alive) {
      if (t.soldier.team === 't') tAlive++;
      else ctAlive++;
    }
    radarBlips.push({
      x: t.group.position.x,
      z: t.group.position.z,
      team: t.soldier.team,
      alive,
      spotted: isEnemy(t.soldier.team),
    });
  }

  const rt = viewmodel.runtime;
  const meta = mapMgr.currentMap?.meta;
  hud.update(dt, {
    fps: engine.fps,
    frameTimeMs: engine.frameTimeMs,
    hp: 100,
    armor: 100,
    weaponId: viewmodel.activeId,
    slotChoices: viewmodel.slotChoices,
    ammo: rt.ammo,
    reserve: rt.reserve,
    reloading: viewmodel.isReloading,
    scoped: viewmodel.scoped,
    spread: def.baseSpread + player.speedFactor * def.moveSpread + viewmodel.spreadBloom,
    playerX: player.pos.x,
    playerZ: player.pos.z,
    playerYaw: player.yaw,
    colliders: physics.colliders,
    blips: radarBlips,
    tAliveCount: tAlive,
    ctAliveCount: ctAlive,
    zoneName: mapMgr.getZoneName(player.pos.x, player.pos.z),
    radarScale: meta?.radarScale,
    sites: meta?.previewSites,
  });

  input.endFrame();
});

engine.start();
