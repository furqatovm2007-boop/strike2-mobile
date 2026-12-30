import { AgentPicker, AGENT_SLEEVE } from './ui/AgentPicker';
import { setSleeveColor } from './weapons/WeaponModels';
import { SkinEditor } from './ui/SkinEditor';
import * as THREE from 'three';
import './styles/main.css';
import { Engine } from './engine/Engine';
import { PhysicsWorld } from './engine/Physics';
import { InputState } from './engine/InputState';
import { PlayerController } from './engine/PlayerController';
import { EffectsManager } from './engine/Effects';
import { AssetLoader, WEAPON_FP_MODEL_KEY, type ModelKey } from './engine/AssetLoader';
import { Settings } from './engine/Settings';
import { ViewmodelController } from './weapons/Viewmodel';
import { WEAPONS, WEAPON_LIST, weaponCategory, type WeaponId } from './weapons/WeaponDefs';
import { TouchControls } from './controls/TouchControls';
import { DesktopControls } from './controls/DesktopControls';
import { AudioEngine } from './audio/AudioEngine';
import { Pickups } from './game/Pickups';
import { GAME_MODES, MapManager, type BotTarget } from './maps/MapManager';
import type { GameModeId, MapId } from './maps/MapBuilder';
import { Hud, type RadarBlip } from './ui/Hud';
import { mapThumb } from './ui/MapThumbs';
import { MainMenu } from './ui/MainMenu';
import { PauseMenu } from './ui/PauseMenu';
import { SettingsMenu } from './ui/SettingsMenu';
import { LoadoutMenu, type Loadout } from './ui/LoadoutMenu';
import { AGENTS } from './characters/BlockySoldier';
import { preloadSoldierTextures } from './characters/HumanSoldier';
import { createTacticalSoldier } from './characters/ProceduralSoldier';
import { online } from './net/Online';
import { OnlineGame } from './net/OnlineGame';
import { OnlineMenu } from './ui/OnlineMenu';
import { Economy, KILL_REWARD } from './game/Economy';
import { BuyMenu } from './ui/BuyMenu';
import { HomeMenu } from './ui/HomeMenu';
import { Match } from './game/Match';
import type { TacticalSoldier } from './characters/ProceduralSoldier';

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
menu.hide();
const pauseMenu = new PauseMenu(uiRoot);
const settingsMenu = new SettingsMenu(uiRoot);
const onlineMenu = new OnlineMenu(uiRoot, online);
const home = new HomeMenu(uiRoot);
const eco = new Economy();

/** Always-carried kit next to the chosen primary + pistol. */
const KIT: WeaponId[] = ['knife', 'zeus', 'frag', 'flash', 'smoke'];
const GG_ORDER: WeaponId[] = [
  'mac10', 'mp9', 'bizon', 'ump45', 'mp5sd', 'nova', 'mag7', 'xm1014', 'galil', 'famas',
  'ak47', 'm4a4', 'm4a1s', 'sg553', 'aug', 'ssg08', 'awp', 'g3sg1',
  'deagle', 'fiveseven', 'tec9', 'p250', 'cz75', 'glock', 'knife',
];

function currentLoadout(): Loadout {
  const l = Settings.data.loadout ?? { primary: 'ak47', secondary: 'deagle' };
  const okP = WEAPON_LIST.includes(l.primary) && WEAPONS[l.primary].slot === 1;
  const okS = WEAPON_LIST.includes(l.secondary) && weaponCategory(l.secondary) === 'pistol';
  return { primary: okP ? l.primary : 'ak47', secondary: okS ? l.secondary : 'deagle' };
}

function applyLoadout(equipPrimary = true) {
  const l = currentLoadout();
  viewmodel.setLoadout([l.primary, l.secondary, ...KIT]);
  if (equipPrimary) viewmodel.equip(l.primary, true);
}
const loadoutMenu = new LoadoutMenu(uiRoot, currentLoadout());
const skinEditor = new SkinEditor(uiRoot);
const agentPicker = new AgentPicker(uiRoot, () => engine.renderer, () => engine.envMap);
const buyMenu = new BuyMenu(uiRoot, eco, () => [currentLoadout().primary, currentLoadout().secondary, 'frag', 'flash', 'smoke']);

/** Gives the player what the economy says they own and holds the best gun. */
function applyEconomy(equip: WeaponId | null = null) {
  viewmodel.setLoadout(eco.inventory());
  viewmodel.equip(equip ?? eco.primary ?? eco.secondary, true);
  syncWeaponUi();
}
buyMenu.onBought = id => {
  if (id === 'armor') return;
  const cat = weaponCategory(id);
  applyEconomy(cat === 'grenade' || id === 'zeus' ? viewmodel.activeId : id);
};
buyMenu.onOpen = () => desktop.release();

/** Offline player health (online matches keep their own in OnlineGame). */
const life = { hp: 100, dead: false, respawnAt: 0, zombie: false, bites: 0 };
const ZOMBIE_HP = 200;
const lifeUi = document.createElement('div');
lifeUi.className = 'og-ui life-ui';
lifeUi.innerHTML = '<div class="og-vignette"></div><div class="og-death hidden"></div>';
uiRoot.appendChild(lifeUi);
const lifeVignette = lifeUi.querySelector('.og-vignette') as HTMLDivElement;
const lifeDeath = lifeUi.querySelector('.og-death') as HTMLDivElement;
let dmgFlash = 0;

/** Armor takes half of each body hit until it runs out; a helmet stops the headshot bonus. */
function absorbDamage(dmg: number, headshot: boolean) {
  if (eco.armor <= 0) return dmg;
  const base = headshot ? dmg / 2.5 * 1.6 : dmg;
  const toArmor = Math.min(eco.armor, base * 0.5);
  eco.armor = Math.max(0, Math.round(eco.armor - toArmor));
  return base - toArmor;
}

/** Offline rules: rounds + bomb in Defusal, timed team score in Team Deathmatch. */
const match = new Match({
  mapMgr,
  effects,
  uiRoot,
  playerPos: () => player.pos,
  playerAlive: () => (onlineGame.active ? !onlineGame.dead : !life.dead) && !inMenu,
  playerZombie: () => life.zombie,
  playerSpeed: () => Math.hypot(player.vel.x, player.vel.z),
  playerHp: () => life.hp,
  damagePlayer: dmg => {
    if (onlineGame.active) { onlineGame.selfDamage(dmg); return; }
    if (life.dead) return;
    life.hp -= absorbDamage(dmg, false);
    dmgFlash = 0.85;
    if (life.hp <= 0) offlineDie(false, 't');
  },
  respawnPlayer: keepGear => {
    const pts = spawnPoints();
    const sp = pts[(match.round + Math.floor(Math.random() * pts.length)) % pts.length];
    player.spawn(sp.x, sp.y, sp.z, sp.yaw); mapMgr.makeRoom(player.pos);
    if (onlineGame.active) onlineGame.markAlive(player.pos);
    life.hp = 100;
    life.dead = false;
    lifeDeath.classList.add('hidden');
    engine.viewScene.visible = true;
    spectateIdx = 0;
    if (!keepGear) eco.loseGear(startPistol());
    pickups.reset();
    applyEconomy();
    buyMenu.startBuyTime();
  },
  addMoney: (amount, why) => {
    eco.addMoney(amount);
    hud.showToast(`+$${amount} · ${why}`);
  },
  toast: m => hud.showToast(m),
  onMatchEnd: (winner, score) => {
    if (onlineGame.active) onlineGame.finishRounds(winner, score);
    else showMatchEnd(winner, score);
  },
  net: () => onlineGame.active && onlineGame.mode === 'defusal' ? {
    isHost: online.isHost,
    myId: online.code,
    sendState: st => online.send({ t: 'mstate', s: st }),
    sendAction: act => online.send({ t: 'bomb', act }),
    idOf: t => t.remoteId,
    targetOf: id => mapMgr.targets.find(t => t.remoteId === id),
  } : null,
});
let spectateIdx = 0;
let spectateNext = false;
window.addEventListener('pointerdown', () => { if ((life.dead || onlineGame.dead) && match.noRespawn) spectateNext = true; });

const matchEnd = document.createElement('div');
matchEnd.className = 'match-end hidden';
uiRoot.appendChild(matchEnd);
let matchOver = false;
let lastStart: { mode: GameModeId; map: MapId } = { mode: 'defusal', map: 'port' };
function showMatchEnd(winner: 'ct' | 't' | null, score: { ct: number; t: number }) {
  matchOver = true;
  desktop.release();
  clearHeldInputs();
  touch.setVisible(false);
  buyMenu.stop();
  const won = winner === mapMgr.playerTeam;
  const title = winner === null ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT';
  const zm = activeMode === 'zombie';
  const unit = zm ? 'ALIVE' : activeMode === 'defusal' || activeMode === 'duel' ? 'ROUNDS' : 'KILLS';
  matchEnd.innerHTML = `
    <div class="me-card ${winner === null ? '' : won ? 'win' : 'loss'}">
      <div class="me-title">${title}</div>
      <div class="me-sub">${zm ? (life.zombie ? `${won ? 'NO HUMANS LEFT' : 'THE HUMANS HELD OUT'} · YOU INFECTED ${life.bites}` : won ? 'YOU SURVIVED THE OUTBREAK' : 'THE ZOMBIES TOOK OVER') : winner === 'ct' ? 'COUNTER-TERRORISTS WIN' : winner === 't' ? 'TERRORISTS WIN' : 'TIME IS UP'}</div>
      <div class="me-score"><span class="ct">${score.ct}</span><em>${unit}</em><span class="t">${score.t}</span></div>
      <div class="me-teams"><span>${zm ? 'HUMANS' : 'CT'}</span><span>${zm ? 'ZOMBIES' : 'T'}</span></div>
      <div class="me-btns">
        <button type="button" class="me-again">PLAY AGAIN</button>
        <button type="button" class="me-menu">MAIN MENU</button>
      </div>
    </div>`;
  matchEnd.classList.remove('hidden');
  matchEnd.querySelector('.me-again')!.addEventListener('click', () => { matchEnd.classList.add('hidden'); startMatch(lastStart.mode, lastStart.map); });
  matchEnd.querySelector('.me-menu')!.addEventListener('click', () => { matchEnd.classList.add('hidden'); enterMenuMode(); });
}

const pickups = new Pickups();
const pickBtn = document.createElement('button');
pickBtn.type = 'button';
pickBtn.className = 'pick-btn hidden';
uiRoot.appendChild(pickBtn);
let pickTap = false;
pickBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pickTap = true; });

/** The pistol everyone starts with. */
const startPistol = (): WeaponId => activeMode === 'duel' ? 'deagle' : currentLoadout().secondary;

/** First gun: walk over it. Swapping the one you hold: the button, or E on a keyboard. */
function updatePickups(dt: number) {
  if (!pickups.active || life.zombie) return;
  pickups.update(dt, player.pos);
  const it = pickups.near && pickups.near.id !== eco.primary ? pickups.near : null;
  if (it && (!eco.primary || pickTap || input.usePressed)) {
    const id = pickups.take()!;
    eco.primary = id;
    applyEconomy(id);
    AudioEngine.playEquip();
    hud.showToast(`PICKED UP · ${WEAPONS[id].name}`);
    pickBtn.classList.add('hidden');
  } else {
    pickBtn.classList.toggle('hidden', !it);
    const label = it ? `TAKE ${WEAPONS[it.id].shortName}${desktop.mouseMode ? ' [E]' : ''}` : '';
    if (it && pickBtn.textContent !== label) pickBtn.textContent = label;
  }
  pickTap = false;
}

function spawnPoints() {
  const m = mapMgr.currentMap!;
  return activeMode === 'gungame' ? m.dmSpawns : mapMgr.playerTeam === 't' ? m.tSpawns : m.ctSpawns;
}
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
  hud.renderSlots(viewmodel.activeId, viewmodel.ownedSlotChoices);
}

function clearHeldInputs() {
  input.fire = false;
  input.crouch = false;
  input.moveX = 0;
  input.moveY = 0;
}

function enterMenuMode() {
  agentPicker.cancel();
  inMenu = true;
  paused = false;
  match.stop();
  matchOver = false;
  matchEnd.classList.add('hidden');
  pickBtn.classList.add('hidden');
  desktop.release();
  clearHeldInputs();
  desktop.setEnabled(false);
  buyMenu.stop();
  life.dead = false;
  lifeDeath.classList.add('hidden');
  dmgFlash = 0;
  hud.setVisible(false);
  pauseMenu.hide();
  touch.setVisible(false);
  engine.viewScene.visible = false;
  menu.hide();
  renderHome();
  if (!home.splashActive) home.show();
  if (onlineGame.active) {
    // Leaving an online match also leaves the party (others see you go)
    onlineGame.stop();
    online.leaveParty();
  }
}

// ---------- Home hub: soldier showcase ----------
let showcaseTeam: 'ct' | 't' = 'ct';
let showcase: TacticalSoldier | null = null;
/** Soldier variant for my chosen agent on a side (>= 1000 means a fixed agent). */
function myAgentVariant(team: 'ct' | 't') {
  const a = Settings.data.agents ?? { ct: 0, t: 0 };
  return 1000 + ((team === 'ct' ? a.ct : a.t) % AGENTS[team].length);
}
online.agents = { ...(Settings.data.agents ?? { ct: 0, t: 0 }) };
online.skin = Settings.data.skins[currentLoadout().primary];
function renderHome() {
  const list = AGENTS[showcaseTeam];
  const idx = (Settings.data.agents?.[showcaseTeam] ?? 0) % list.length;
  home.render(online.name, showcaseTeam === 'ct' ? 'COUNTER-TERRORIST' : 'TERRORIST',
    { name: list[idx].name, role: list[idx].role, index: idx, count: list.length, team: showcaseTeam });
}
// A small studio stage far outside every map: platform, glowing ring, backdrop and lights
const STAGE = new THREE.Vector3(600, 0, 600);
const stage = new THREE.Group();
{
  stage.position.copy(STAGE);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.75, 0.18, 48), new THREE.MeshStandardMaterial({ color: 0x1b222c, metalness: 0.7, roughness: 0.35 }));
  disc.position.y = 0.09;
  disc.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.025, 8, 64), new THREE.MeshBasicMaterial({ color: 0xf6b94c }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.185;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x0c1016, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  const back = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 12, 48, 1, true, Math.PI * 0.55, Math.PI * 0.9),
    new THREE.MeshBasicMaterial({ color: 0x121821, side: THREE.BackSide }));
  back.position.y = 6;
  const key = new THREE.SpotLight(0xfff1d6, 190, 16, 0.6, 0.5, 1.2);
  key.position.set(2.5, 5.5, 3.5);
  key.target.position.set(0, 1, 0);
  const rim = new THREE.PointLight(0xf6b94c, 40, 8, 1.4);
  rim.position.set(-1.8, 2.4, -1.6);
  const fill = new THREE.PointLight(0x9cc3ff, 45, 10, 1.3);
  fill.position.set(-2.5, 1.8, 3.5);
  stage.add(disc, ring, floor, back, key, key.target, rim, fill);
  stage.visible = false;
  engine.scene.add(stage);
}
function placeShowcase() {
  if (showcase) stage.remove(showcase.root);
  showcase = createTacticalSoldier(showcaseTeam, myAgentVariant(showcaseTeam));
  showcase.root.position.set(0, 0.18, 0);
  showcase.root.rotation.y = 0.35;
  stage.add(showcase.root);
}
function showcaseCamera(time: number) {
  if (!showcase) placeShowcase();
  if (!showcase) return;
  showcase.root.rotation.y = 0.35 + Math.sin(time * 0.35) * 0.35;
  const fwd = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3(1, 0, 0);
  const r = { position: STAGE.clone() };
  // Soldier sits right of centre so the tiles on the left don't cover him
  // Full body in frame; aim the camera left of him so he stands on the right side of the screen
  const look = r.position.clone().add(new THREE.Vector3(0, 1.0, 0)).addScaledVector(right, -1.25 * (engine.camera.aspect > 1.6 ? 1 : 0.75));
  engine.camera.position.copy(r.position).addScaledVector(fwd, 5.6).addScaledVector(right, -0.6);
  engine.camera.position.y += 1.45 + Math.sin(time * 0.4) * 0.03;
  engine.camera.lookAt(look);
}
home.onStart = () => home.show();
home.onPlay = () => { home.hide(); menu.show(); };
home.onOnline = () => { home.hide(); onlineMenu.open(() => home.show()); };
home.onSettings = () => { home.hide(); settingsMenu.open(() => home.show()); };
home.onSwapTeam = () => {
  showcaseTeam = showcaseTeam === 'ct' ? 't' : 'ct';
  placeShowcase();
  renderHome();
};
home.onAgent = dir => {
  const n = AGENTS[showcaseTeam].length;
  const a = { ...(Settings.data.agents ?? { ct: 0, t: 0 }) };
  a[showcaseTeam] = (((a[showcaseTeam] ?? 0) + dir) % n + n) % n;
  Settings.update({ agents: a });
  online.agents = a;
  placeShowcase();
  renderHome();
};
home.onSkins = () => {
  home.hide();
  skinEditor.open(() => {
    viewmodel.rebuildRigs();
    online.skin = Settings.data.skins[currentLoadout().primary];
    home.show();
  }, currentLoadout().primary);
};
home.onLoadout = () => {
  home.hide();
  loadoutMenu.open(currentLoadout(), l => {
    Settings.update({ loadout: l });
    online.skin = Settings.data.skins[l.primary];
    applyLoadout();
    syncWeaponUi();
    renderHome();
    home.show();
  });
};
menu.onBack = () => { menu.hide(); home.show(); };

function openOnlineMenu() {
  menu.hide();
  onlineMenu.open(() => menu.show());
}

function openPause() {
  if (inMenu || paused) return;
  paused = true;
  desktop.release();
  clearHeldInputs();
  desktop.setEnabled(false);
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
  desktop.setEnabled(true);
}

function startMatch(modeId: GameModeId, mapId: MapId, bots = true) {
  activeMode = modeId;
  ggTier = 0;
  matchOver = false;
  matchEnd.classList.add('hidden');
  lastStart = { mode: modeId, map: mapId };
  // Offline you play the side picked on the home screen (practice and gun game are always CT)
  mapMgr.playerTeam = bots && (modeId === 'defusal' || modeId === 'tdm' || modeId === 'duel') ? showcaseTeam : 'ct';
  match.stop();
  mapMgr.duelSize = Settings.data.duelSize ?? 1;
  const spawn = mapMgr.loadMap(mapId, modeId, bots);
  // Guns on the floor replace the shop; a duel is Deagle and knife only
  pickups.load(modeId === 'gungame' || modeId === 'duel' ? null : mapMgr.currentMap, physics);
  buyMenu.closed = pickups.active || modeId === 'duel';
  pickBtn.classList.add('hidden');
  effects.clear();
  player.spawn(spawn.x, spawn.y, spawn.z, spawn.yaw); mapMgr.makeRoom(player.pos);
  hud.resetScore();

  setZombie(false);
  mapMgr.difficulty = Settings.data.difficulty ?? 'normal';
  life.hp = 100;
  life.dead = false;
  lifeDeath.classList.add('hidden');
  if (modeId === 'gungame') {
    buyMenu.stop();
    viewmodel.setLoadout([GG_ORDER[0], 'knife']);
    viewmodel.equip(GG_ORDER[0], true);
  } else {
    eco.reset(startPistol());
    applyEconomy();
  }
  syncWeaponUi();

  inMenu = false;
  paused = false;
  home.hide();
  menu.hide();
  pauseMenu.hide();
  settingsMenu.hide();
  onlineMenu.hide();
  hud.setVisible(true);
  touch.setVisible(touchToggleState);
  desktop.setEnabled(true);
  engine.viewScene.visible = true;
  hud.showToast(`${mapMgr.currentMap?.meta.name ?? mapId.toUpperCase()} · ${modeId.toUpperCase()}`);
  AudioEngine.playRadio('round_start');
  const team = mapMgr.playerTeam;
  setSleeveColor(AGENT_SLEEVE[team][(Settings.data.agents?.[team] ?? 0) % AGENT_SLEEVE[team].length]);
  if (bots && (modeId === 'defusal' || modeId === 'tdm' || modeId === 'zombie' || modeId === 'duel')) {
    // CS-style agent pick before the action starts; the match waits behind it
    paused = true;
    desktop.release();
    clearHeldInputs();
    agentPicker.open(team, Settings.data.agents?.[team] ?? 0, 10, i => {
      const a = { ...(Settings.data.agents ?? { ct: 0, t: 0 }), [team]: i };
      Settings.update({ agents: a });
      online.agents = a;
      setSleeveColor(AGENT_SLEEVE[team][i]);
      if (team === showcaseTeam) placeShowcase();
      paused = false;
      buyMenu.startBuyTime();
    });
  } else if (modeId !== 'gungame' && bots) buyMenu.startBuyTime();
  if (bots && (modeId === 'defusal' || modeId === 'tdm')) match.start(modeId, mapMgr.playerTeam, Settings.data.matchMinutes ?? 5);
  else if (bots && modeId === 'duel') match.start('duel', mapMgr.playerTeam, 999);
  else if (bots && modeId === 'zombie') match.start('zombie', 'ct', Math.min(5, Settings.data.matchMinutes ?? 5));
}

/** Zombie mode: the bitten player changes sides (claws, more health, faster, green sight). */
function setZombie(on: boolean) {
  if (!on) life.bites = 0;
  life.zombie = on;
  viewmodel.setZombie(on);
  lifeUi.classList.toggle('zombie', on);
  if (!on) return;
  mapMgr.playerTeam = 't';
  mapMgr.hideNameTags();
  eco.armor = 0;
  buyMenu.closed = true;
  buyMenu.stop();
  pickBtn.classList.add('hidden');
}

function riseAsZombie() {
  player.pitch = 0;
  life.hp = ZOMBIE_HP;
  life.dead = false;
  lifeDeath.classList.add('hidden');
  engine.viewScene.visible = true;
  viewmodel.setLoadout(['knife']);
  viewmodel.equip('knife', true);
  syncWeaponUi();
}

function infectBot(t: BotTarget) {
  mapMgr.infect(t);
  life.bites++;
  AudioEngine.playHit(true);
  hud.triggerHit(false);
  hud.pushKill(online.name, 't', t.name ?? 'Bot', 'ct', 'knife', false, true);
  hud.announce('☣ INFECTED', `${t.name ?? 'A human'} turned · ${life.bites}`, true);
}

function offlineDie(headshot: boolean, killerTeam: 'ct' | 't' = 't') {
  life.dead = true;
  life.hp = 0;
  const zm = activeMode === 'zombie';
  life.respawnAt = match.noRespawn && !zm ? Infinity : performance.now() + 3000;
  engine.viewScene.visible = false;
  buyMenu.stop();
  match.onKill(mapMgr.playerTeam, killerTeam);
  const sub = zm ? 'You rise as a zombie…' : match.noRespawn ? 'Spectating teammates until the next round · tap to switch' : 'Respawning…';
  lifeDeath.innerHTML = `<div class="og-death-t">${zm ? (life.zombie ? '☣ YOU WERE SHOT' : '☣ YOU WERE INFECTED') : `YOU WERE KILLED${headshot ? ' · HEADSHOT' : ''}`}</div><div class="og-death-s">${sub}</div>`;
  lifeDeath.classList.remove('hidden');
  AudioEngine.playHit(true);
}

function offlineRespawn() {
  if (activeMode === 'zombie' && !life.zombie) {
    // The first time, you get up right where you were bitten
    setZombie(true);
    riseAsZombie();
    hud.announce('☣ YOU ARE A ZOMBIE', 'Hit humans with your claws to infect them', true);
    return;
  }
  const pts = spawnPoints();
  const s = pts[Math.floor(Math.random() * pts.length)];
  player.spawn(s.x, s.y, s.z, s.yaw); mapMgr.makeRoom(player.pos);
  if (life.zombie) { riseAsZombie(); return; }
  life.hp = 100;
  life.dead = false;
  lifeDeath.classList.add('hidden');
  engine.viewScene.visible = true;
  if (activeMode === 'gungame') {
    const w = GG_ORDER[ggTier];
    viewmodel.setLoadout(w === 'knife' ? ['knife'] : [w, 'knife']);
    viewmodel.equip(w, true);
    syncWeaponUi();
  } else {
    eco.loseGear(startPistol());
    applyEconomy();
    buyMenu.startBuyTime();
  }
}

/** Clockwise screen angle from straight ahead toward a world point (for the hit-direction arc). */
function screenAngleTo(p: THREE.Vector3) {
  const dx = p.x - player.pos.x, dz = p.z - player.pos.z;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  return Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
}
const botGun = (team: 'ct' | 't'): WeaponId => activeMode === 'duel' ? 'deagle' : team === 't' ? 'ak47' : 'm4a1s';

mapMgr.onPlayerHit = (dmg, from, hs, team, shooter) => {
  if (inMenu || onlineGame.active || life.dead || matchOver) return;
  life.hp -= absorbDamage(dmg, hs);
  dmgFlash = Math.min(0.85, dmgFlash + 0.25 + dmg / 200);
  AudioEngine.playHit(hs);
  hud.showDamageFrom(screenAngleTo(from));
  if (life.hp <= 0) {
    hud.pushKill(shooter?.name ?? 'Enemy', team, online.name, mapMgr.playerTeam, shooter?.zombie ? 'knife' : botGun(team), hs, true);
    offlineDie(hs, team);
  }
};
mapMgr.onInfect = (victim, by) => {
  hud.pushKill(by.name ?? 'Zombie', 't', victim.name ?? 'Bot', 'ct', 'knife', false, false);
  hud.announce('☣ INFECTED', `${victim.name ?? 'A teammate'} turned`, true);
};
mapMgr.onKill = (victim, killerTeam, killer, hs) => {
  match.onKill(victim.soldier.team, killerTeam);
  if (killer && killerTeam) hud.pushKill(killer.name ?? 'Bot', killerTeam, victim.name ?? 'Bot', victim.soldier.team, botGun(killerTeam), !!hs, false);
};

const onlineGame = new OnlineGame({
  net: online,
  mapMgr,
  effects,
  hud,
  startMap: map => startMatch('tdm', map, false),
  spawnPlayer: (x, y, z, yaw, first) => {
    player.spawn(x, y, z, yaw);
    if (first) eco.reset(currentLoadout().secondary);
    else eco.loseGear(currentLoadout().secondary);
    applyEconomy();
    buyMenu.startBuyTime();
  },
  absorb: (dmg, hs) => absorbDamage(dmg, hs),
  getPlayer: () => ({ pos: player.pos, yaw: player.yaw, pitch: player.pitch, weapon: viewmodel.activeId, crouch: player.crouchT > 0.5 }),
  setViewmodelVisible: v => { engine.viewScene.visible = v; },
  exitToMenu: () => {
    enterMenuMode();
    home.hide();
    onlineMenu.open(() => home.show());
  },
  onLocalKill: () => registerKill(false),
  startBomb: (team, minutes) => match.start('defusal', team, minutes),
  onMatchOver: () => { buyMenu.stop(); match.stop(); },
  onMatchState: st => match.applyState(st),
  onBombAction: (from, act) => match.onNetAction(from, act),
}, uiRoot);

online.onMessage = m => onlineGame.handle(m);
online.onKicked = reason => {
  if (onlineGame.active) {
    onlineGame.stop();
    enterMenuMode();
    home.hide();
    onlineMenu.open(() => home.show());
  }
  hud.showToast(reason);
  if (onlineMenu.isOpen) onlineMenu.render();
};
onlineMenu.onAcceptInvite = code => {
  if (onlineGame.active) { onlineGame.stop(); online.leaveParty(); }
  if (!inMenu) enterMenuMode();
  menu.hide();
  home.skip();
  home.hide();
  onlineMenu.acceptFromGame(code, () => home.show());
};
// Register under our friend code right away so friends can see us and send invites
online.connect().catch(() => { /* shown in the Friends screen */ });

function registerKill(headshot = false, victim?: (typeof mapMgr.targets)[number], weapon?: WeaponId) {
  hud.addScoreKill();
  hud.killConfirmed(headshot);
  if (victim && !onlineGame.active) {
    hud.pushKill(online.name, mapMgr.playerTeam, victim.name ?? 'Bot', victim.soldier.team, weapon ?? viewmodel.activeId, headshot, true);
  }
  match.onKill(mapMgr.playerTeam === 'ct' ? 't' : 'ct', mapMgr.playerTeam);
  if ((activeMode !== 'gungame' && activeMode !== 'duel') || onlineGame.active) {
    eco.addMoney(KILL_REWARD);
    hud.showToast(`+$${KILL_REWARD}`);
  }
  if (activeMode === 'gungame') {
    ggTier = (ggTier + 1) % GG_ORDER.length;
    const nextWpn = GG_ORDER[ggTier];
    viewmodel.setLoadout(nextWpn === 'knife' ? ['knife'] : [nextWpn, 'knife']);
    viewmodel.equip(nextWpn);
    syncWeaponUi();
    hud.showToast(`TIER ${ggTier + 1}/${GG_ORDER.length} · ${WEAPONS[nextWpn].name}`);
  }
}

// Initial live 3D map backdrop behind the Play Menu
const initSpawn = mapMgr.loadMap('port', 'defusal');
player.spawn(initSpawn.x, initSpawn.y, initSpawn.z, initSpawn.yaw);
syncWeaponUi();
enterMenuMode();

// Probe `/public/models/*.glb` in background; swap in real GLB rigs automatically if present
AssetLoader.useRenderer(engine.renderer);
// Only the characters + the chosen loadout load up front; every other weapon streams in when first given
applyLoadout();
const startupKeys = (['soldier_ct', 'soldier_t', 'soldier_human', 'ak47_tp', 'm4a1s_tp'] as ModelKey[]).concat(
  [currentLoadout().primary, currentLoadout().secondary, ...KIT].map(w => WEAPON_FP_MODEL_KEY[w]),
);
Promise.all([
  AssetLoader.preloadAll((done, total) => home.setProgress(total ? done / total : 1), startupKeys),
  preloadSoldierTextures(),
]).then(() => {
  viewmodel.rebuildRigs();
  mapMgr.respawnAllBots();
  placeShowcase();
  syncWeaponUi();
  home.setReady();
  // Then fetch every other weapon model quietly, so bought guns appear as the real model straight away
  const rest = WEAPON_LIST.map(w => WEAPON_FP_MODEL_KEY[w]).filter((k): k is ModelKey => !!k && !startupKeys.includes(k));
  void AssetLoader.preloadAll(undefined, rest);
});

// Lobby menu callbacks
menu.thumbs = id => mapThumb(engine.renderer, engine.envMap, id);
menu.onPreviewMap = mapId => {
  effects.clear();
  const spawn = mapMgr.loadMap(mapId, activeMode);
  player.spawn(spawn.x, spawn.y, spawn.z, spawn.yaw); mapMgr.makeRoom(player.pos);
  orbitAngle = 0.55;
};
menu.onStartMatch = (modeId, mapId) => startMatch(modeId, mapId);
menu.onOpenOnline = () => openOnlineMenu();
{
  const joinCode = new URLSearchParams(location.search).get('join');
  if (joinCode) {
    home.skip();
    home.hide();
    onlineMenu.autoJoin(joinCode, () => home.show());
    const rest = new URLSearchParams(location.search);
    rest.delete('join');
    history.replaceState(null, '', location.pathname + (rest.toString() ? `?${rest}` : ''));
  }
}
menu.onOpenLoadout = () => {
  menu.hide();
  loadoutMenu.open(currentLoadout(), l => {
    Settings.update({ loadout: l });
    online.skin = Settings.data.skins[l.primary];
    applyLoadout();
    syncWeaponUi();
    menu.show();
  });
};
pauseMenu.onLoadout = () => {
  pauseMenu.hide();
  loadoutMenu.open(currentLoadout(), l => {
    Settings.update({ loadout: l });
    if (activeMode !== 'gungame' && !buyMenu.closed) {
      applyLoadout();
      syncWeaponUi();
      hud.showToast(`LOADOUT · ${WEAPONS[l.primary].shortName} + ${WEAPONS[l.secondary].shortName}`);
    }
    pauseMenu.show();
  });
};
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

// Keyboard + mouse: Esc (mouse freed by the player) opens the pause menu; a real mouse hides the touch buttons
desktop.onUserUnlock = () => { if (!inMenu && !paused && !matchOver && !buyMenu.isOpen) openPause(); };
desktop.canCapture = () => !inMenu && !paused && !matchOver && !buyMenu.isOpen && matchEnd.classList.contains('hidden');
desktop.onMouseDetected = () => {
  if (touchToggleState === null) { touchToggleState = false; if (!inMenu) touch.setVisible(false); }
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
  AudioEngine.playShot(botGun(team), distScale);
};

// Audio & grenade callbacks
player.onFootstep = (_surf, loud) => AudioEngine.playFootstep(loud);
player.onLand = impact => AudioEngine.playLand(impact);
player.onSlide = start => {
  if (start) { AudioEngine.playSlide(); engine.punchFov(2.2); return; }
  // Phone crouch is a toggle: stand back up by itself after a slide
  if (!desktop.mouseMode) touch.setCrouch(false);
};
effects.onShellBounce = () => AudioEngine.playShellClink();
effects.onGrenadeBounce = () => AudioEngine.playGrenadeBounce();
effects.onFragExplode = (pos, remote) => {
  AudioEngine.playExplosion();
  engine.punchFov(2.8);
  if (remote) return; // the thrower's game applies the damage
  for (const t of mapMgr.targets) {
    if (t.downTimer <= 0 && t.group.position.distanceTo(pos) < 5.5) {
      const blastDir = t.group.position.clone().sub(pos).normalize();
      if (mapMgr.damageTarget(t, 120, blastDir, false)) registerKill(false, t, 'frag');
      hud.triggerHit(false);
    }
  }
};
effects.onFlashExplode = (pos, _remote) => {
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
  const cat = weaponCategory(id);
  const handSign = Settings.data.weaponHand === 'left' ? -1 : 1;
  const heavy = id === 'awp' || cat === 'shotgun' || cat === 'sniper';

  // The bullet leaves along the current aim; this shot's recoil only moves the view for the next one
  const shotAim = player.aimDirection();
  player.punchPitch += pitchKick;
  player.punchYaw += yawKick;
  player.punchRoll += (Math.random() - 0.5) * (heavy ? 0.03 : id === 'deagle' ? 0.022 : 0.011);
  engine.punchFov(id === 'awp' ? 4.2 : heavy ? 3.0 : id === 'deagle' ? 2.4 : 1.35);
  screenShake = Math.min(0.025, screenShake + (heavy ? 0.016 : 0.0045));

  const origin = engine.camera.position.clone();
  const aim = shotAim;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(engine.camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(engine.camera.quaternion);

  // Tracer from the rig's muzzle socket when visible (falls back to a camera-relative estimate)
  const muzzleWorld = new THREE.Vector3();
  const rigMuzzle = viewmodel.muzzleWorldPosition(engine.camera, engine.viewCamera);
  if (rigMuzzle) muzzleWorld.copy(rigMuzzle);
  else muzzleWorld.copy(origin).addScaledVector(aim, 0.58).addScaledVector(right, 0.16 * handSign).addScaledVector(up, -0.10);

  if (id !== 'zeus') {
    const ejectPos = origin.clone()
      .addScaledVector(aim, 0.36)
      .addScaledVector(right, 0.22 * handSign)
      .addScaledVector(up, -0.11);
    effects.spawnShell(ejectPos, right.clone().multiplyScalar(handSign), up, aim);
  }

  // Shotguns fire several pellets; damage on the same target adds up into one hit
  const pellets = def.pellets ?? 1;
  const maxRange = def.range ?? 140;
  const perTarget = new Map<(typeof mapMgr.targets)[number], { dmg: number; hs: boolean; point: THREE.Vector3; dir: THREE.Vector3 }>();
  for (let p = 0; p < pellets; p++) {
    const dir = aim.clone();
    // Pellets: uniform disc pattern; single bullets: square jitter as before
    if (pellets > 1) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread;
      dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
    } else {
      dir.addScaledVector(right, (Math.random() - 0.5) * 2 * spread);
      dir.addScaledVector(up, (Math.random() - 0.5) * 2 * spread);
    }
    dir.normalize();

    const worldHit = physics.raycast(origin, dir, maxRange);
    const maxDist = worldHit ? worldHit.distance : maxRange;
    const targetHit = mapMgr.raycastTargets(origin, dir, maxDist);
    const endPoint = targetHit
      ? targetHit.point
      : (worldHit ? worldHit.point : origin.clone().addScaledVector(dir, Math.min(maxRange, 90)));
    if (p === 0) onlineGame.localShot(muzzleWorld, endPoint, id);
    if (id === 'zeus') effects.spawnTracer(muzzleWorld, endPoint, 0x8fd8ff);
    else if (p < 3) effects.spawnTracer(muzzleWorld, endPoint);

    if (targetHit) {
      const hs = targetHit.zone === 'head';
      // Arms held across the chest count as torso; only legs take reduced damage
      const legHit = targetHit.zone === 'limb' && targetHit.point.y - targetHit.target.group.position.y < 0.78;
      const mult = hs ? def.headshotMult : legHit ? 0.75 : 1.0;
      let dmg = def.damage * mult;
      if (def.falloff) {
        const d = targetHit.point.distanceTo(origin);
        dmg *= THREE.MathUtils.clamp(1 - (d - def.falloff) / (def.falloff * 2) * 0.65, 0.35, 1);
      }
      const prev = perTarget.get(targetHit.target);
      if (prev) { prev.dmg += dmg; prev.hs ||= hs; }
      else perTarget.set(targetHit.target, { dmg, hs, point: targetHit.point, dir });
      if (p < 4) effects.spawnImpact(targetHit.point, dir.clone().negate(), hs ? 'metal' : 'blood', true);
    } else if (worldHit && p < 6) {
      effects.spawnImpact(worldHit.point, worldHit.normal, worldHit.collider.surface, false);
    }
  }

  for (const [target, h] of perTarget) {
    if (mapMgr.damageTarget(target, Math.round(h.dmg), h.dir, h.hs)) registerKill(h.hs, target, id);
    AudioEngine.playHit(h.hs);
    hud.triggerHit(h.hs);
  }
};

viewmodel.onMeleeHit = (id, heavy) => {
  const def = WEAPONS[id];
  engine.punchFov(heavy ? 2.2 : 0.9);
  player.punchPitch += heavy ? -0.025 : -0.01;

  const origin = engine.camera.position.clone();
  const dir = player.aimDirection();
  const reach = heavy ? 2.45 : 2.25;
  if (life.zombie) {
    // Claws are wide: the nearest human in front of you is infected
    let best: BotTarget | null = null, bd = 2.3;
    for (const t of mapMgr.targets) {
      if (t.zombie || t.downTimer > 0) continue;
      const to = new THREE.Vector3(t.group.position.x - player.pos.x, 0, t.group.position.z - player.pos.z), d = to.length();
      if (d >= bd || Math.abs(t.group.position.y - player.pos.y) > 1.6 || (d > 0.7 && Math.abs(screenAngleTo(t.group.position)) > 0.7)) continue;
      const wall = physics.raycast(origin, new THREE.Vector3(t.group.position.x, t.group.position.y + 1.2, t.group.position.z).sub(origin).normalize(), d);
      if (wall && wall.distance < d - 0.4) continue;
      bd = d; best = t;
    }
    if (best) infectBot(best);
    return;
  }
  const hit = mapMgr.raycastTargets(origin, dir, reach);
  if (hit) {
    const hs = hit.zone === 'head';
    const base = heavy ? (def.heavyDamage ?? 95) : def.damage;
    const killed = mapMgr.damageTarget(hit.target, base * (hs ? 2 : 1), dir, hs);
    if (killed) registerKill(hs, hit.target, id);
    AudioEngine.playHit(hs);
    hud.triggerHit(hs);
    if (heavy && !hs) hud.showToast('HEAVY STAB');
    effects.spawnImpact(hit.point, dir.clone().negate(), 'blood', true);
  } else {
    const wall = physics.raycast(origin, dir, 2.05);
    if (wall) effects.spawnImpact(wall.point, wall.normal, wall.collider.surface, false);
  }
};

effects.onSmokePop = pos => {
  const dist = player.pos.distanceTo(pos);
  AudioEngine.playSmokePop(THREE.MathUtils.clamp(1 - dist / 40, 0.15, 1));
};
mapMgr.sightBlocker = (from, to) => effects.smokeBlocks(from, to);

viewmodel.onThrowGrenade = type => {
  const origin = engine.camera.position.clone().addScaledVector(player.aimDirection(), 0.45);
  effects.spawnGrenade(type, origin, player.aimDirection());
  onlineGame.localNade(type, origin, player.aimDirection());
};

let slideDust = 0;
const radarBlips: RadarBlip[] = [];
const tmpToEnemy = new THREE.Vector3();
const tmpAimDir = new THREE.Vector3();

function isEnemy(team: 'ct' | 't') {
  if (onlineGame.active) return onlineGame.isEnemyTeam(team);
  return activeMode === 'gungame' ? true : team !== mapMgr.playerTeam;
}

// Main loop
engine.onUpdate((dt, time) => {
  if (inMenu) {
    const map = mapMgr.currentMap;
    if (showcase) {
      showcase.velocity.set(0, 0, 0);
      showcase.update(dt, time);
    }
    const onStage = home.visible || home.splashActive;
    if (onStage !== stage.visible) {
      stage.visible = onStage;
      engine.menuMode = onStage;
      engine.scene.fog = onStage ? null : (map ? new THREE.FogExp2(map.meta.fogColor, map.meta.fogDensity) : null);
    }
    if (map && stage.visible) {
      showcaseCamera(time);
    } else if (map) {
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

  const playerDead = onlineGame.active ? onlineGame.dead : life.dead;
  dmgFlash = Math.max(0, dmgFlash - dt * 1.2);
  lifeVignette.style.opacity = String(dmgFlash);
  if (matchOver || paused || playerDead) pickBtn.classList.add('hidden');
  if (matchOver) { input.endFrame(); return; }
  buyMenu.update(dt, !paused && !playerDead);
  if ((!paused || onlineGame.active) && match.active) {
    match.update(dt);
    hud.setExternalScore(match.score, match.clock);
    hud.setMatchClock(match.mode === 'defusal' ? match.matchLeft : null, match.phase === 'planted');
  }
  if (paused || playerDead) {
    // Matches keep running behind the pause menu / death screen
    if (onlineGame.active || playerDead) {
      if (onlineGame.active) onlineGame.update(dt);
      effects.update(dt);
      mapMgr.update(dt, time, playerDead ? undefined : player.pos, false);
      if (life.dead && !paused) {
        const left = (life.respawnAt - performance.now()) / 1000;
        const sub = lifeDeath.querySelector('.og-death-s'), rise = activeMode === 'zombie' ? 'You rise as a zombie in' : 'Respawning in';
        if (Number.isFinite(left)) {
          if (sub) sub.textContent = `${rise} ${Math.max(0, Math.ceil(left))}…`;
          if (left <= 0) offlineRespawn();
        }
      }
      // The round result banner takes over the screen; hide the death card under it
      lifeDeath.style.opacity = match.phase === 'post' ? '0' : '1';
      const mates = playerDead && match.noRespawn && match.mode !== 'zombie' ? match.spectateTargets() : [];
      if (mates.length && !paused) {
        // Spectator camera behind a living teammate
        if (input.jumpPressed || spectateNext) spectateIdx++;
        spectateNext = false;
        const m = mates[spectateIdx % mates.length].group;
        const fwd = tmpToEnemy.set(Math.sin(m.rotation.y), 0, Math.cos(m.rotation.y));
        const want = tmpAimDir.copy(m.position).addScaledVector(fwd, -2.8);
        want.y += 2.1;
        engine.camera.position.lerp(want, Math.min(1, dt * 6));
        engine.camera.lookAt(m.position.x + fwd.x * 6, m.position.y + 1.4, m.position.z + fwd.z * 6);
        hud.setClockText();
      } else if (playerDead && !paused) {
        player.pitch = THREE.MathUtils.lerp(player.pitch, -0.9, Math.min(1, dt * 2));
        player.applyCamera(engine.camera, 0);
        hud.setClockText();
      }
    }
    input.endFrame();
    return;
  }

  desktop.poll();
  desktop.syncHint();
  updatePickups(dt);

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
  player.weaponSpeed = life.zombie ? 1.12 : def.moveSpeed;
  player.aiming = viewmodel.scoped;

  const targetZoom = viewmodel.scoped ? (def.scopeZoom ?? 1.25) : 1;
  engine.zoom = THREE.MathUtils.lerp(engine.zoom, targetZoom, Math.min(1, dt * 14));
  engine.updateFov();

  const rawLookDX = input.lookDX;
  const rawLookDY = input.lookDY;

  const frozenAt = match.frozen ? player.pos.clone() : null;
  player.update(dt);
  if (frozenAt) { player.pos.x = frozenAt.x; player.pos.z = frozenAt.z; player.vel.x = 0; player.vel.z = 0; }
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
        if (!wall && !effects.smokeBlocks(eye, t.group.position)) {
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
    if (hit && isEnemy(hit.target.soldier.team) && !effects.smokeBlocks(eye, hit.point)
      && (!def.range || hit.point.distanceTo(eye) <= def.range)) {
      autoFireTrigger = true;
    }
  }

  viewmodel.update(dt, engine.camera, {
    fireHeld: input.fire || autoFireTrigger,
    altFirePressed: input.altFirePressed,
    speedFactor: player.speedFactor,
    bobPhase: player.bobPhase,
    grounded: player.grounded,
    crouching: player.crouchT > 0.5 && !player.sliding,
    slideT: player.slideT,
    lookDX: rawLookDX,
    lookDY: rawLookDY,
  });

  if (player.sliding && player.grounded && (slideDust -= dt) <= 0) {
    slideDust = 0.06;
    effects.spawnDust(player.pos);
  }
  effects.update(dt);
  mapMgr.update(dt, time, player.pos, false);
  onlineGame.update(dt);

  // Build radar blips & alive counts
  radarBlips.length = 0;
  let tAlive = 0;
  const mySide = onlineGame.active ? onlineGame.myTeam : mapMgr.playerTeam;
  const meAlive = onlineGame.active ? !onlineGame.dead : !life.dead;
  let ctAlive = mySide === 'ct' && meAlive ? 1 : 0;
  if (mySide === 't' && meAlive) tAlive = 1;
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
      spotted: onlineGame.active ? !isEnemy(t.soldier.team) && t.group.visible : isEnemy(t.soldier.team),
    });
  }

  const rt = viewmodel.runtime;
  const meta = mapMgr.currentMap?.meta;
  hud.update(dt, {
    fps: engine.fps,
    frameTimeMs: engine.frameTimeMs,
    hp: Math.max(0, Math.round(onlineGame.active ? onlineGame.hp : life.hp)),
    armor: eco.armor,
    weaponId: viewmodel.activeId,
    slotChoices: viewmodel.ownedSlotChoices,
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
    teamSize: activeMode === 'defusal' || activeMode === 'tdm' ? (onlineGame.active ? 5 : meta?.teamSize) : 5,
    sites: activeMode === 'duel' ? [] : meta?.previewSites,
  });

  input.endFrame();
});

engine.start();

// `?debug` exposes internals for automated browser checks (no effect on normal play)
if (new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __s2: unknown }).__s2 = { viewmodel, engine, player, mapMgr, effects, input, AssetLoader, startMatch, syncWeaponUi, WEAPONS, createTacticalSoldier, online, onlineGame, life, eco, pickups, buyMenu, menu, home, hud, THREE, match, agentPicker, touch };
}

// ---------- Installable app (PWA): offline start + "Add to Home screen" ----------
// Only on the real website (https): not inside the Android app, where the files are already on the phone, nor on local test servers.
if (location.protocol === 'https:' && location.hostname !== 'localhost' && 'serviceWorker' in navigator
  && !(window as { Capacitor?: unknown }).Capacitor) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* the game works without it */ });
  });
}
