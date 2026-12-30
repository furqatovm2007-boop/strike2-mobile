import * as THREE from 'three';
import type { MapManager, BotTarget } from '../maps/MapManager';
import type { EffectsManager } from '../engine/Effects';
import type { BombsiteDef } from '../maps/MapBuilder';
import { AudioEngine } from '../audio/AudioEngine';
import { NavGraph } from './Nav';

export type Side = 'ct' | 't';
type Phase = 'freeze' | 'live' | 'planted' | 'post' | 'over';

export const FREEZE_TIME = 4;
export const ROUND_TIME = 115;
export const DUEL_ROUND_TIME = 45;
export const BOMB_TIME = 40;
export const PLANT_TIME = 3.2;
export const DEFUSE_TIME = 5;
export const POST_TIME = 5;
export const ROUNDS_TO_WIN = 8;
export const WIN_MONEY = 3250;
export const LOSS_MONEY = 1400;
export const PLANT_MONEY = 800;
const EXPLODED = 'The bomb exploded';
const DEFUSED = 'The bomb has been defused';

type V3 = [number, number, number];
/** Round state the party leader broadcasts in online bomb matches. */
export interface MatchState {
  n: number; ph: Phase; l: number; ml: number; sc: { ct: number; t: number };
  b: Match['bomb']; c: string | null; bp: V3; w?: Side; r?: string; pl?: boolean;
}
export type BombAction = { a: 'plant'; p: V3 } | { a: 'defuse' } | { a: 'planting' | 'defusing'; on: boolean };

/** Online hooks: the party leader runs the rules, everyone else follows its state. */
export interface MatchNet {
  isHost: boolean;
  myId: string;
  sendState(s: MatchState): void;
  sendAction(a: BombAction): void;
  idOf(t: BotTarget): string | undefined;
  targetOf(id: string): BotTarget | undefined;
}

export interface MatchDeps {
  mapMgr: MapManager;
  effects: EffectsManager;
  uiRoot: HTMLElement;
  /** Player feet position. */
  playerPos(): THREE.Vector3;
  playerAlive(): boolean;
  /** Zombie mode: the player has been bitten and hunts humans now. */
  playerZombie: () => boolean;
  playerHp(): number;
  /** Horizontal speed in m/s (planting/defusing needs you to stand still). */
  playerSpeed(): number;
  damagePlayer(dmg: number): void;
  /** New round: back to spawn with full health (gear is lost only if you died). */
  respawnPlayer(keepGear: boolean): void;
  addMoney(amount: number, why: string): void;
  toast(msg: string): void;
  onMatchEnd(winner: Side | null, score: { ct: number; t: number }): void;
  /** Set while an online match runs. */
  net(): MatchNet | null;
}

/**
 * Offline match rules. Team deathmatch: team kill score until the clock runs out.
 * Bomb defusal: rounds without respawn, a bomb the Terrorists plant at A or B and the
 * Counter-Terrorists defuse, round money, first to 8 rounds or most rounds when time is up.
 */
export class Match {
  mode: 'tdm' | 'defusal' | 'zombie' | 'duel' | null = null;
  /** Zombie mode: seconds until the first humans turn. */
  infectT = 0;
  side: Side = 'ct';
  score = { ct: 0, t: 0 };
  phase: Phase = 'over';
  phaseLeft = 0;
  matchLeft = 0;
  round = 0;

  bomb: 'carried' | 'dropped' | 'planted' | 'gone' = 'gone';
  carrier: BotTarget | 'player' | null = null;
  bombPos = new THREE.Vector3();
  plantProgress = 0;
  defuseProgress = 0;
  private plantedBy: Side | null = null;
  private botSite: BombsiteDef | null = null;
  private defuser: BotTarget | null = null;
  private guardsSent = false;
  private nav: NavGraph | null = null;
  private beepT = 0;
  private repathT = 0;
  private holding = false;
  private lastPlayerAlive = true;
  private stateT = 0;
  private sentAct: 'planting' | 'defusing' | null = null;
  private waitingAck = false;
  /** Someone else's plant/defuse in progress (online): kind, team and when it started. */
  private remoteAct: { k: 'plant' | 'defuse'; side: Side; start: number } | null = null;

  private bombMesh: THREE.Group;
  private bombLed: THREE.MeshBasicMaterial;
  private ui: HTMLDivElement;
  private actionBtn: HTMLButtonElement;
  private progWrap: HTMLDivElement;
  private progBar: HTMLDivElement;
  private progLbl: HTMLDivElement;
  private banner: HTMLDivElement;
  private bombTag: HTMLDivElement;

  constructor(private d: MatchDeps) {
    // Bomb model: small charge with a blinking red light
    this.bombMesh = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.22), new THREE.MeshStandardMaterial({ color: 0x3a3f2c, roughness: 0.6 }));
    body.position.y = 0.06;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), new THREE.MeshStandardMaterial({ color: 0x15181c, metalness: 0.5 }));
    panel.position.set(-0.04, 0.13, 0);
    const wires = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0xb5452a }));
    wires.rotation.z = Math.PI / 2;
    wires.position.set(0, 0.06, 0.12);
    this.bombLed = new THREE.MeshBasicMaterial({ color: 0xff2020 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), this.bombLed);
    led.position.set(0.1, 0.14, 0);
    this.bombMesh.add(body, panel, wires, led);
    this.bombMesh.visible = false;

    this.ui = document.createElement('div');
    this.ui.className = 'match-ui hidden';
    this.ui.innerHTML = `
      <div class="bomb-tag hidden">💣 BOMB</div>
      <div class="round-banner hidden"></div>
      <div class="bomb-prog hidden"><div class="bomb-prog-lbl"></div><div class="bomb-prog-track"><div class="bomb-prog-bar"></div></div></div>
      <button class="bomb-btn hidden" type="button"></button>`;
    d.uiRoot.appendChild(this.ui);
    this.actionBtn = this.ui.querySelector('.bomb-btn')!;
    this.progWrap = this.ui.querySelector('.bomb-prog')!;
    this.progBar = this.ui.querySelector('.bomb-prog-bar')!;
    this.progLbl = this.ui.querySelector('.bomb-prog-lbl')!;
    this.banner = this.ui.querySelector('.round-banner')!;
    this.bombTag = this.ui.querySelector('.bomb-tag')!;

    const down = (e: Event) => { e.preventDefault(); e.stopPropagation(); this.holding = true; };
    const up = (e: Event) => { e.preventDefault(); this.holding = false; };
    this.actionBtn.addEventListener('pointerdown', down);
    this.actionBtn.addEventListener('pointerup', up);
    this.actionBtn.addEventListener('pointercancel', up);
    this.actionBtn.addEventListener('pointerleave', up);
    window.addEventListener('keydown', e => { if (e.code === 'KeyE' && this.mode === 'defusal') this.holding = true; });
    window.addEventListener('keyup', e => { if (e.code === 'KeyE') this.holding = false; });
  }

  get active() { return this.mode !== null && this.phase !== 'over'; }
  get noRespawn() { return this.mode === 'defusal' || this.mode === 'zombie' || this.mode === 'duel'; }
  /** True while the player may not move (round freeze time). */
  get frozen() { return (this.mode === 'defusal' || this.mode === 'duel') && this.phase === 'freeze'; }

  /** Clock shown in the HUD: freeze, round, or bomb countdown. */
  get clock() {
    if (this.mode === 'tdm' || this.mode === 'zombie') return this.matchLeft;
    return this.phase === 'post' ? 0 : this.phaseLeft;
  }

  /** Offline, or the online party leader: this game decides the rules. */
  get authority() { const n = this.d.net(); return !n || n.isHost; }

  start(mode: 'tdm' | 'defusal' | 'zombie' | 'duel', side: Side, minutes: number) {
    this.mode = mode;
    this.side = side;
    this.score = { ct: 0, t: 0 };
    this.matchLeft = minutes * 60;
    this.round = 0;
    this.ui.classList.remove('hidden');
    const mm = this.d.mapMgr;
    mm.noRespawn = mode === 'defusal' || mode === 'duel';
    this.infectT = 0;
    this.bombMesh.removeFromParent();
    this.remoteAct = null;
    this.waitingAck = false;
    if ((mode === 'defusal' || mode === 'duel') && mm.currentMap) {
      this.nav = new NavGraph(mm['physics'], mm.currentMap.botRoutes, mm.currentMap.navPaths, mm.currentMap.meta.bounds);
      if (this.authority) this.newRound(true);
      else {
        // Followers wait for the leader's first round state
        this.phase = 'freeze';
        this.phaseLeft = FREEZE_TIME;
        this.setBomb('gone', null);
        mm.currentMap.group.add(this.bombMesh);
      }
    } else {
      this.phase = 'live';
      this.setBomb('gone', null);
      this.banner.classList.add('hidden');
      if (mode === 'zombie' && mm.currentMap) {
        this.nav = new NavGraph(mm['physics'], mm.currentMap.botRoutes, mm.currentMap.navPaths, mm.currentMap.meta.bounds);
        this.infectT = 12;
        this.score = { ct: mm.targets.length + 1, t: 0 };
        this.d.toast('☣ INFECTION IN 12 SECONDS · FIND A SPOT');
      }
    }
  }

  stop() {
    this.mode = null;
    this.phase = 'over';
    this.d.mapMgr.noRespawn = false;
    this.d.mapMgr.frozen = false;
    this.bombMesh.removeFromParent();
    this.ui.classList.add('hidden');
    this.holding = false;
  }

  /** Any kill in the match (bots, remote or the player). */
  onKill(victimSide: Side, killerSide: Side | null) {
    if (this.mode === 'tdm' && this.phase === 'live' && killerSide && killerSide !== victimSide) this.score[killerSide]++;
  }

  /** Big maps get longer rounds and a longer fuse, since the walks are longer. */
  private get slow() { return this.d.mapMgr.currentMap?.meta.teamSize ? 1.4 : 1; }

  private teamAlive(side: Side) {
    let n = 0;
    for (const t of this.d.mapMgr.targets) if (t.soldier.team === side && t.downTimer <= 0) n++;
    if (this.side === side && this.d.playerAlive()) n++;
    return n;
  }

  private newRound(first = false) {
    const mm = this.d.mapMgr;
    this.round++;
    if (!first) mm.resetBots();
    this.reviveRemotes();
    this.d.respawnPlayer(first ? false : this.lastPlayerAlive);
    this.lastPlayerAlive = true;
    this.phase = 'freeze';
    this.phaseLeft = FREEZE_TIME;
    mm.frozen = true;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.plantedBy = null;
    this.defuser = null;
    this.guardsSent = false;
    this.holding = false;
    const map = mm.currentMap!;
    if (this.mode === 'duel') { this.setBomb('gone', null); this.repathT = 3; this.roundBanner(); return; }
    map.group.add(this.bombMesh);
    // Bomb goes to a random Terrorist player (the local player offline), otherwise to a T bot
    const humans: (BotTarget | 'player')[] = mm.targets.filter(t => t.remoteId && t.soldier.team === 't');
    if (this.side === 't') humans.push('player');
    if (humans.length) {
      const c = this.d.net() ? humans[Math.floor(Math.random() * humans.length)] : 'player';
      this.setBomb('carried', c);
      if (c === 'player') this.d.toast('💣 YOU HAVE THE BOMB · PLANT IT AT A OR B');
    } else {
      const ts = mm.targets.filter(t => !t.remoteId && t.soldier.team === 't');
      this.setBomb('carried', ts[Math.floor(Math.random() * ts.length)] ?? null);
    }
    this.botSite = map.sites[Math.floor(Math.random() * map.sites.length)] ?? null;
    this.roundBanner();
    this.broadcast();
  }

  private roundBanner() {
    if (this.mode === 'duel') { this.showBanner(`ROUND ${this.round}`, `First to ${ROUNDS_TO_WIN} · Deagle only`, 2.2); return; }
    this.showBanner(`ROUND ${this.round}`, this.matchLeft <= 0 ? 'LAST ROUND' : `First to ${ROUNDS_TO_WIN} · ${this.side === 'ct' ? 'Defend the bombsites' : 'Plant the bomb'}`, 2.2);
  }

  /** Online bodies of dead players stand up again for the new round. */
  private reviveRemotes() {
    for (const t of this.d.mapMgr.targets) {
      if (!t.remoteId || t.downTimer <= 0) continue;
      t.downTimer = 0;
      t.hp = t.maxHp;
      t.soldier.respawn();
    }
  }

  // ---------- online ----------
  private carrierId(): string | null {
    const n = this.d.net();
    if (!n || this.bomb !== 'carried' || !this.carrier) return null;
    return this.carrier === 'player' ? n.myId : n.idOf(this.carrier) ?? null;
  }

  private broadcast(extra: Partial<MatchState> = {}) {
    const n = this.d.net();
    if (!n || !n.isHost) return;
    this.stateT = 1;
    const r = (x: number) => +x.toFixed(2);
    n.sendState({
      n: this.round, ph: this.phase, l: r(this.phaseLeft), ml: r(this.matchLeft), sc: { ...this.score },
      b: this.bomb, c: this.carrierId(), bp: [r(this.bombPos.x), r(this.bombPos.y), r(this.bombPos.z)], ...extra,
    });
  }

  /** Followers: apply the leader's round state. */
  applyState(s: MatchState) {
    const n = this.d.net();
    if (!n || n.isHost || this.mode !== 'defusal') return;
    const prevPhase = this.phase;
    this.score = { ...s.sc };
    this.matchLeft = s.ml;
    this.phaseLeft = s.l;
    if (s.n !== this.round && s.ph === 'freeze') {
      const first = this.round === 0;
      this.round = s.n;
      this.reviveRemotes();
      this.d.respawnPlayer(first ? false : this.lastPlayerAlive);
      this.lastPlayerAlive = true;
      this.plantProgress = 0;
      this.defuseProgress = 0;
      this.remoteAct = null;
      this.waitingAck = false;
      this.roundBanner();
    }
    if (s.ph !== prevPhase) {
      if (s.ph === 'live' && prevPhase === 'freeze') AudioEngine.playRadio('round_start');
      if (s.ph === 'planted') {
        this.bombPos.set(...s.bp);
        this.plantedAlert();
      }
      if (s.ph === 'post' && s.w) {
        if (s.r === EXPLODED) { this.bombPos.set(...s.bp); this.explosionFx(); }
        if (s.r === DEFUSED) AudioEngine.playRadio('bomb_defused');
        this.roundEndLocal(s.w, s.r ?? '', !!s.pl);
      }
    }
    this.phase = s.ph;
    this.d.mapMgr.frozen = s.ph === 'freeze';
    const carrier = s.c ? (s.c === n.myId ? 'player' : n.targetOf(s.c) ?? null) : null;
    const moved = this.bombPos.distanceToSquared(new THREE.Vector3(...s.bp)) > 0.01;
    if (s.b !== this.bomb || carrier !== this.carrier || (moved && s.b !== 'carried')) {
      this.bombPos.set(...s.bp);
      if (carrier === 'player' && this.carrier !== 'player') this.d.toast('💣 YOU HAVE THE BOMB · PLANT IT AT A OR B');
      this.setBomb(s.b, carrier);
      this.waitingAck = false;
    }
    if (s.ph !== 'live' && s.ph !== 'planted') this.remoteAct = null;
  }

  /** Leader receives a player's bomb action (followers only see others' progress). */
  onNetAction(from: string, act: BombAction) {
    const n = this.d.net();
    if (!n || this.mode !== 'defusal') return;
    const t = n.targetOf(from);
    if (act.a === 'planting' || act.a === 'defusing') {
      this.remoteAct = act.on && t ? { k: act.a === 'planting' ? 'plant' : 'defuse', side: t.soldier.team, start: performance.now() } : null;
      return;
    }
    if (!n.isHost || !t) return;
    if (act.a === 'plant' && this.phase === 'live' && this.bomb === 'carried' && this.carrier === t) {
      const p = new THREE.Vector3(...act.p);
      if (this.siteAt(p)) this.plant(p, t);
    } else if (act.a === 'defuse' && this.phase === 'planted' && t.soldier.team === 'ct' && t.downTimer <= 0
      && t.group.position.distanceTo(this.bombPos) < 3) {
      this.defused();
    }
    this.remoteAct = null;
  }

  private sendAct(k: 'planting' | 'defusing' | null) {
    const n = this.d.net();
    if (!n || k === this.sentAct) return;
    if (this.sentAct) n.sendAction({ a: this.sentAct, on: false });
    if (k) n.sendAction({ a: k, on: true });
    this.sentAct = k;
  }

  private setBomb(state: Match['bomb'], carrier: BotTarget | 'player' | null) {
    this.bomb = state;
    this.carrier = carrier;
    this.bombMesh.removeFromParent();
    const map = this.d.mapMgr.currentMap;
    if (state === 'carried' && carrier && carrier !== 'player') {
      carrier.group.add(this.bombMesh);
      this.bombMesh.position.set(0, 1.05, -0.24);
      this.bombMesh.rotation.set(Math.PI / 2, 0, 0);
      this.bombMesh.visible = true;
    } else if ((state === 'dropped' || state === 'planted') && map) {
      map.group.add(this.bombMesh);
      this.bombMesh.position.copy(this.bombPos);
      this.bombMesh.rotation.set(0, Math.random() * 6, 0);
      this.bombMesh.visible = true;
    } else {
      this.bombMesh.visible = false;
    }
    this.bombTag.classList.toggle('hidden', !(state === 'carried' && carrier === 'player'));
  }

  private siteAt(p: THREE.Vector3): BombsiteDef | null {
    for (const s of this.d.mapMgr.currentMap?.sites ?? []) {
      if (Math.hypot(p.x - s.x, p.z - s.z) <= s.radius + 0.6 && Math.abs(p.y - s.y) < 2.2) return s;
    }
    return null;
  }

  private groundPoint(p: THREE.Vector3) {
    const y = this.d.mapMgr['physics'].getGroundY(p.x, p.z, p.y + 0.6);
    return new THREE.Vector3(p.x, y, p.z);
  }

  private showBanner(title: string, sub: string, secs: number, cls = '') {
    this.banner.className = `round-banner ${cls}`;
    this.banner.innerHTML = `<div class="rb-t">${title}</div><div class="rb-s">${sub}</div>`;
    clearTimeout((this.banner as unknown as { _t?: number })._t);
    (this.banner as unknown as { _t?: number })._t = window.setTimeout(() => this.banner.classList.add('hidden'), secs * 1000);
  }

  private endRound(winner: Side, reason: string) {
    if (this.phase === 'post' || this.phase === 'over') return;
    this.phase = 'post';
    this.phaseLeft = POST_TIME;
    this.d.mapMgr.frozen = false;
    this.holding = false;
    this.score[winner]++;
    this.roundEndLocal(winner, reason, this.plantedBy === 't');
    this.broadcast({ w: winner, r: reason, pl: this.plantedBy === 't' });
  }

  private roundEndLocal(winner: Side, reason: string, planted: boolean) {
    this.lastPlayerAlive = this.d.playerAlive();
    this.holding = false;
    this.sendAct(null);
    const mine = winner === this.side;
    this.showBanner(winner === 'ct' ? 'COUNTER-TERRORISTS WIN' : 'TERRORISTS WIN', reason, POST_TIME, winner === 'ct' ? 'ct' : 't');
    AudioEngine.playRadio(winner === 'ct' ? 'ct_win' : 't_win');
    if (this.mode === 'duel') return;
    this.d.addMoney(mine ? WIN_MONEY : LOSS_MONEY, mine ? 'ROUND WON' : 'ROUND LOST');
    if (planted && this.side === 't' && !mine) this.d.addMoney(PLANT_MONEY, 'BOMB PLANTED');
  }

  /** Fireball, sound and blast damage to the local player (each game hurts its own player). */
  private explosionFx() {
    const p = this.bombPos.clone().add(new THREE.Vector3(0, 0.4, 0));
    for (let i = 0; i < 5; i++) {
      this.d.effects.spawnExplosion(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3)));
    }
    AudioEngine.playExplosion();
    if (this.d.playerAlive()) {
      const dist = this.d.playerPos().distanceTo(this.bombPos);
      if (dist < 18) this.d.damagePlayer(Math.round(220 * (1 - dist / 18)));
    }
    this.setBomb('gone', null);
  }

  private explode() {
    this.explosionFx();
    for (const t of this.d.mapMgr.targets) {
      if (t.remoteId) continue;
      if (t.downTimer > 0) continue;
      const dist = t.group.position.distanceTo(this.bombPos);
      if (dist < 14) this.d.mapMgr.damageTarget(t, Math.round(500 * (1 - dist / 14)), t.group.position.clone().sub(this.bombPos).normalize());
    }
    this.endRound('t', EXPLODED);
  }

  update(dt: number) {
    if (!this.mode || this.phase === 'over') return;
    this.matchLeft = Math.max(0, this.matchLeft - dt);

    if (this.mode === 'tdm') {
      if (this.matchLeft <= 0) this.finish();
      return;
    }
    if (this.mode === 'zombie') { this.updateZombie(dt); return; }

    const mm = this.d.mapMgr;
    const lead = this.authority;
    this.phaseLeft -= dt;
    const pos = this.d.playerPos();
    const alive = this.d.playerAlive();
    if (lead && this.d.net()) {
      this.stateT -= dt;
      if (this.stateT <= 0) this.broadcast();
    }

    if (this.phase === 'freeze') {
      if (lead && this.phaseLeft <= 0) {
        this.phase = 'live';
        this.phaseLeft = this.mode === 'duel' ? DUEL_ROUND_TIME : ROUND_TIME * this.slow;
        mm.frozen = false;
        AudioEngine.playRadio('round_start');
        this.broadcast();
      }
    } else if (this.phase === 'post') {
      if (lead && this.phaseLeft <= 0) {
        if (this.score.ct >= ROUNDS_TO_WIN || this.score.t >= ROUNDS_TO_WIN || this.matchLeft <= 0) this.finish();
        else this.newRound();
      }
      this.updateUi(pos, alive);
      return;
    }

    if (this.mode === 'duel') { this.updateDuel(dt); return; }

    // The carrier died: drop the bomb where they fell
    if (lead && this.bomb === 'carried') {
      const c = this.carrier;
      const dead = c === 'player' ? !alive : (!c || c.downTimer > 0);
      if (dead) {
        const at = c === 'player' ? pos : c ? c.group.position : null;
        if (at) { this.bombPos.copy(this.groundPoint(at)); this.setBomb('dropped', null); }
        else this.setBomb('gone', null);
        this.plantProgress = 0;
        if (this.side === 't') this.d.toast('💣 BOMB DROPPED');
        this.broadcast();
      }
    }

    if (this.phase === 'live') {
      if (lead) {
        this.updateCarrierBots(dt);
        // A Terrorist picks the dropped bomb up by walking over it (the player or an online teammate)
        if (this.bomb === 'dropped') {
          if (this.side === 't' && alive && pos.distanceTo(this.bombPos) < 1.4) {
            this.setBomb('carried', 'player');
            this.d.toast('💣 YOU PICKED UP THE BOMB');
            this.broadcast();
          } else {
            const r = mm.targets.find(t => t.remoteId && t.soldier.team === 't' && t.downTimer <= 0 && t.group.position.distanceTo(this.bombPos) < 1.4);
            if (r) { this.setBomb('carried', r); this.broadcast(); }
          }
        }
      }
      // Player planting
      const site = this.siteAt(pos);
      if (this.bomb === 'carried' && this.carrier === 'player' && alive && site && this.holding && this.d.playerSpeed() < 1.2 && !this.waitingAck) {
        this.plantProgress += dt;
        this.sendAct('planting');
        if (this.plantProgress >= PLANT_TIME) {
          const at = this.groundPoint(pos);
          if (lead) this.plant(at, 'player');
          else {
            this.d.net()!.sendAction({ a: 'plant', p: [at.x, at.y, at.z] });
            this.waitingAck = true;
            this.plantProgress = 0;
            this.holding = false;
          }
          this.sendAct(null);
        }
      } else if (this.carrier === 'player') { this.plantProgress = 0; this.sendAct(null); }

      if (lead) {
        if (this.teamAlive('t') === 0) this.endRound('ct', 'All Terrorists eliminated');
        else if (this.teamAlive('ct') === 0) this.endRound('t', 'All Counter-Terrorists eliminated');
        else if (this.phaseLeft <= 0) this.endRound('ct', 'Time ran out · bomb not planted');
      }
    } else if (this.phase === 'planted') {
      // Beeps speed up as the timer runs down
      this.beepT -= dt;
      const urgent = this.phaseLeft < 10;
      if (this.beepT <= 0) {
        this.beepT = this.phaseLeft < 5 ? 0.18 : urgent ? 0.4 : 0.95;
        AudioEngine.playBombBeep(urgent);
        this.bombLed.color.setHex(0xffffff);
        setTimeout(() => this.bombLed.color.setHex(0xff2020), 80);
      }
      if (lead) this.updateDefuseBots(dt);
      // Player defusing
      if (this.side === 'ct' && alive && this.holding && pos.distanceTo(this.bombPos) < 1.8 && this.d.playerSpeed() < 1.2 && !this.waitingAck) {
        this.defuseProgress += dt;
        this.sendAct('defusing');
        if (this.defuseProgress >= DEFUSE_TIME) {
          if (lead) this.defused();
          else {
            this.d.net()!.sendAction({ a: 'defuse' });
            this.waitingAck = true;
          }
          this.sendAct(null);
        }
      } else if (!this.defuser) { this.defuseProgress = 0; this.sendAct(null); }

      if (lead && this.phase === 'planted') {
        if (this.teamAlive('ct') === 0) this.endRound('t', 'All Counter-Terrorists eliminated');
        else if (this.phaseLeft <= 0) this.explode();
      }
    }
    this.updateUi(pos, alive);
  }

  private plant(at: THREE.Vector3, by: BotTarget | 'player') {
    this.bombPos.copy(at);
    this.setBomb('planted', null);
    this.phase = 'planted';
    this.phaseLeft = Math.round(BOMB_TIME * this.slow);
    this.plantedBy = 't';
    this.beepT = 0;
    this.plantProgress = 0;
    this.plantedAlert();
    if (by !== 'player' && !by.remoteId) this.d.mapMgr.setPath(by, null);
    this.broadcast();
  }

  private plantedAlert() {
    AudioEngine.playRadio('bomb_planted');
    const site = this.siteAt(this.bombPos)?.id ?? '';
    this.showBanner('BOMB PLANTED', `Site ${site} · ${Math.round(BOMB_TIME * this.slow)} seconds`, 2.5, 't');
    this.beepT = 0;
    this.remoteAct = null;
  }

  private defused() {
    this.setBomb('gone', null);
    AudioEngine.playRadio('bomb_defused');
    this.endRound('ct', DEFUSED);
  }

  private updateCarrierBots(dt: number) {
    const mm = this.d.mapMgr;
    this.repathT -= dt;
    if (this.bomb === 'carried' && this.carrier && this.carrier !== 'player' && !this.carrier.remoteId) {
      const c = this.carrier;
      // Once inside the bombsite (and a little way in), stop and plant right there
      const site = this.siteAt(c.group.position);
      const inSite = !!site && Math.hypot(c.group.position.x - site.x, c.group.position.z - site.z) < site.radius - 0.8;
      if (inSite || (site && c.atGoal)) {
        if (c.path) mm.setPath(c, [c.group.position.clone()]);
        c.atGoal = true;
        this.plantProgress += dt;
        c.soldier.velocity.set(0, 0, 0);
        if (this.plantProgress >= PLANT_TIME) this.plant(this.groundPoint(c.group.position), c);
      } else {
        if (c.atGoal) mm.setPath(c, null); // ended short of the site: find a new way
        if (!c.path && this.botSite && this.nav) {
          const goal = new THREE.Vector3(this.botSite.x + (Math.random() - 0.5) * 2, this.botSite.y, this.botSite.z + (Math.random() - 0.5) * 2);
          mm.setPath(c, this.nav.path(c.group.position, goal));
        }
      }
    } else if (this.bomb === 'dropped' && this.repathT <= 0 && this.nav) {
      this.repathT = 1;
      // Nearest living T bot fetches the bomb (unless the player is a T close by)
      const pos = this.d.playerPos();
      if (this.side === 't' && this.d.playerAlive() && pos.distanceTo(this.bombPos) < 12) return;
      let best: BotTarget | null = null, bd = 1e9;
      for (const t of mm.targets) {
        if (t.remoteId || t.soldier.team !== 't' || t.downTimer > 0) continue;
        const dd = t.group.position.distanceTo(this.bombPos);
        if (dd < bd) { bd = dd; best = t; }
      }
      if (best) {
        if (bd < 1.3) { mm.setPath(best, null); this.setBomb('carried', best); }
        else if (!best.path || best.atGoal) mm.setPath(best, this.nav.path(best.group.position, this.bombPos));
      }
    }
  }

  private updateDefuseBots(dt: number) {
    const mm = this.d.mapMgr;
    if (!this.nav) return;
    if (!this.guardsSent) {
      this.guardsSent = true;
      for (const t of mm.targets) {
        if (t.remoteId || t.downTimer > 0) continue;
        if (t.soldier.team === 'ct') mm.setPath(t, this.nav.path(t.group.position, this.bombPos));
        else {
          const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 4;
          const g = this.groundPoint(new THREE.Vector3(this.bombPos.x + Math.cos(a) * r, this.bombPos.y + 1, this.bombPos.z + Math.sin(a) * r));
          mm.setPath(t, this.nav.path(t.group.position, this.nav.clear(this.bombPos, g) ? g : this.bombPos));
        }
      }
    }
    if (this.defuser && this.defuser.downTimer > 0) { this.defuser = null; this.defuseProgress = 0; }
    if (!this.defuser) {
      for (const t of mm.targets) {
        if (t.remoteId || t.soldier.team !== 'ct' || t.downTimer > 0) continue;
        if (t.group.position.distanceTo(this.bombPos) < 1.2) { this.defuser = t; break; }
      }
    }
    if (this.defuser) {
      this.defuser.soldier.velocity.set(0, 0, 0);
      this.defuseProgress += dt;
      if (this.defuseProgress >= DEFUSE_TIME) this.defused();
    }
  }

  private updateUi(pos: THREE.Vector3, alive: boolean) {
    let label = '', prog = 0, btn = '';
    if (this.phase === 'live' && this.carrier === 'player' && alive && this.siteAt(pos)) {
      btn = '💣 PLANT';
      if (this.plantProgress > 0) { label = 'PLANTING THE BOMB…'; prog = this.plantProgress / PLANT_TIME; }
    }
    if (this.phase === 'planted' && this.side === 'ct' && alive && pos.distanceTo(this.bombPos) < 1.8) btn = '✂ DEFUSE';
    if (this.phase === 'planted' && this.defuseProgress > 0) {
      label = !this.defuser ? 'DEFUSING…' : this.side === 'ct' ? 'TEAMMATE DEFUSING…' : 'ENEMY DEFUSING!';
      prog = this.defuseProgress / DEFUSE_TIME;
    }
    if (this.remoteAct && !label) {
      const ra = this.remoteAct;
      const total = ra.k === 'plant' ? PLANT_TIME : DEFUSE_TIME;
      prog = (performance.now() - ra.start) / 1000 / total;
      if (prog > 1.15) this.remoteAct = null;
      else label = ra.k === 'plant' ? (ra.side === this.side ? 'TEAMMATE PLANTING…' : 'ENEMY PLANTING!') : (ra.side === this.side ? 'TEAMMATE DEFUSING…' : 'ENEMY DEFUSING!');
    }
    if (this.phase === 'live' && this.side === 'ct' && this.plantProgress > 0 && this.carrier !== 'player') {
      // CTs hear the plant start
      label = 'ENEMY PLANTING!';
      prog = this.plantProgress / PLANT_TIME;
    }
    this.actionBtn.classList.toggle('hidden', !btn);
    if (btn && this.actionBtn.textContent !== btn) this.actionBtn.textContent = btn;
    this.progWrap.classList.toggle('hidden', !label);
    if (label) {
      this.progLbl.textContent = label;
      this.progBar.style.width = `${Math.min(100, prog * 100)}%`;
    }
  }

  /** Duel: last side standing takes the round; when time is up the healthier side does. */
  private updateDuel(dt: number) {
    const mm = this.d.mapMgr, ct = this.teamAlive('ct'), t = this.teamAlive('t');
    if (!t) { this.endRound('ct', 'Duel won'); return; }
    if (!ct) { this.endRound('t', 'Duel won'); return; }
    if (this.phaseLeft <= 0) {
      const hp = (s: Side) => mm.targets.reduce((n, b) => n + (b.soldier.team === s && b.downTimer <= 0 ? b.hp : 0), 0)
        + (this.side === s && this.d.playerAlive() ? this.d.playerHp() : 0);
      const a = hp('ct'), b = hp('t');
      if (a === b) { this.phaseLeft = 10; this.d.toast('OVERTIME · 10 SECONDS'); }
      else this.endRound(a > b ? 'ct' : 't', 'Time up · more health left');
      return;
    }
    // Nobody hides for long: bots go looking for the nearest opponent, and stop to shoot when they see one
    this.repathT -= dt;
    if (this.repathT > 0 || !this.nav) return;
    this.repathT = 0.6;
    for (const bot of mm.targets) {
      if (bot.downTimer > 0) continue;
      if ((bot.seeTimer ?? 0) > 0) { mm.setPath(bot, null); continue; }
      if (bot.path && !bot.atGoal && Math.random() < 0.7) continue;
      let goal: THREE.Vector3 | null = this.side !== bot.soldier.team && this.d.playerAlive() ? this.d.playerPos() : null;
      let bd = goal ? bot.group.position.distanceTo(goal) : 1e9;
      for (const o of mm.targets) {
        if (o.downTimer > 0 || o.soldier.team === bot.soldier.team) continue;
        const d = bot.group.position.distanceTo(o.group.position);
        if (d < bd) { bd = d; goal = o.group.position; }
      }
      if (goal) mm.setPath(bot, this.nav.path(bot.group.position, goal));
    }
  }

  private updateZombie(dt: number) {
    const mm = this.d.mapMgr;
    const bots = mm.targets.filter(t => !t.remoteId);
    if (this.infectT > 0) {
      const before = this.infectT;
      this.infectT -= dt;
      if (before > 3 && this.infectT <= 3) this.d.toast('☣ 3…');
      if (this.infectT <= 0) {
        // Two random humans turn (three on a big map)
        const humans = bots.filter(t => !t.zombie && t.downTimer <= 0).sort(() => Math.random() - 0.5);
        for (const h of humans.slice(0, Math.min(mm.currentMap?.meta.teamSize ? 3 : 2, Math.max(1, humans.length - 1)))) mm.infect(h);
        this.d.toast('☣ THE INFECTION HAS STARTED · RUN!');
        AudioEngine.playRadio('round_start');
      }
    }
    // A bitten player gets up as a zombie and hunts too; the match goes on until nobody is left to bite
    const turned = this.d.playerZombie(), alive = this.d.playerAlive() && !turned;
    const humans = bots.filter(t => !t.zombie && t.downTimer <= 0).length + (alive ? 1 : 0);
    this.score = { ct: humans, t: bots.filter(t => t.zombie).length + (turned ? 1 : 0) };
    if (humans === 0 && this.infectT <= 0) { this.end('t'); return; }
    if (this.matchLeft <= 0) { this.end('ct'); return; }
    // Zombies hunt the closest human; plan a path round the walls every so often
    this.repathT -= dt;
    if (this.repathT > 0 || !this.nav || this.infectT > 0) return;
    this.repathT = 0.8;
    const pp = this.d.playerPos();
    for (const z of bots) {
      if (!z.zombie || z.downTimer > 0) continue;
      let goal: THREE.Vector3 | null = alive ? pp : null, bd = goal ? z.group.position.distanceTo(goal) : 1e9;
      for (const h of bots) {
        if (h.zombie || h.downTimer > 0) continue;
        const d = z.group.position.distanceTo(h.group.position);
        if (d < bd) { bd = d; goal = h.group.position; }
      }
      if (goal) mm.setPath(z, this.nav.path(z.group.position, goal));
    }
  }

  /** Ends the match with a fixed winner (zombie mode decides by survival, not score). */
  private end(winner: Side) {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.d.onMatchEnd(winner, { ...this.score });
  }

  private finish() {
    if (this.phase === 'over' || !this.authority) return;
    this.phase = 'over';
    this.d.mapMgr.frozen = false;
    this.holding = false;
    this.actionBtn.classList.add('hidden');
    this.progWrap.classList.add('hidden');
    this.bombTag.classList.add('hidden');
    this.banner.classList.add('hidden');
    const { ct, t } = this.score;
    this.d.onMatchEnd(ct === t ? null : ct > t ? 'ct' : 't', { ...this.score });
  }

  /** Living teammate bots for the spectator camera. */
  spectateTargets() {
    return this.d.mapMgr.targets.filter(t => t.soldier.team === this.side && t.downTimer <= 0 && t.group.visible);
  }
}
