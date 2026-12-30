import { applySkin, cleanSkin, type WeaponSkin } from '../weapons/Skins';
import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import type { EffectsManager as Effects } from '../engine/Effects';
import type { MapManager, BotTarget } from '../maps/MapManager';
import type { Hud } from '../ui/Hud';
import { WEAPONS, type WeaponId } from '../weapons/WeaponDefs';
import type { Incoming, Online, PartyState, Team } from './Online';
import type { MatchState, BombAction } from '../game/Match';

type V3 = [number, number, number];
const v3 = (v: THREE.Vector3): V3 => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export interface OnlineDeps {
  net: Online;
  mapMgr: MapManager;
  effects: Effects;
  hud: Hud;
  /** Loads the map without bots and spawns the local player. */
  startMap: (map: PartyState['map']) => void;
  /** `first` = start of the match (fresh money); otherwise a respawn after dying. */
  spawnPlayer: (x: number, y: number, z: number, yaw: number, first: boolean) => void;
  /** Armor soaks part of a hit; returns the health damage. */
  absorb: (dmg: number, headshot: boolean) => number;
  /** Local player state for sending. */
  getPlayer: () => { pos: THREE.Vector3; yaw: number; pitch: number; weapon: WeaponId; crouch: boolean };
  setViewmodelVisible: (v: boolean) => void;
  exitToMenu: (message?: string) => void;
  onLocalKill: () => void;
  /** Bomb defusal: start the round rules (the party leader runs them). */
  startBomb: (team: Team, minutes: number) => void;
  /** The match result board is up (close the buy menu etc.). */
  onMatchOver: () => void;
  onMatchState: (s: MatchState) => void;
  onBombAction: (from: string, act: BombAction) => void;
}

const MATCH_SECONDS = 600;
const RESPAWN_SECONDS = 3;

/** Runs an online team-deathmatch between party members on top of the normal game loop. */
export class OnlineGame {
  active = false;
  mode: 'tdm' | 'defusal' = 'tdm';
  myTeam: Team = 'ct';
  hp = 100;
  dead = false;
  private respawnAt = 0;
  private endsAt = 0;
  private sendTimer = 0;
  private syncTimer = 0;
  private timeLeft = MATCH_SECONDS;
  private ended = false;
  private score = { ct: 0, t: 0 };
  private stats = new Map<string, { k: number; d: number }>();
  private names = new Map<string, string>();
  private teams = new Map<string, Team>();
  private killLimit = 30;
  private ui: HTMLDivElement;
  private feed: HTMLDivElement;
  private deathEl: HTMLDivElement;
  private vignette: HTMLDivElement;
  private board: HTMLDivElement;
  private dmgAlpha = 0;

  constructor(private d: OnlineDeps, parent: HTMLElement) {
    this.ui = document.createElement('div');
    this.ui.className = 'og-ui hidden';
    this.ui.innerHTML = `
      <div class="og-vignette"></div>
      <div class="og-feed"></div>
      <div class="og-death hidden"></div>
      <div class="og-board hidden"></div>
      <button type="button" class="og-board-btn">👥</button>`;
    parent.appendChild(this.ui);
    this.feed = this.ui.querySelector('.og-feed')!;
    this.deathEl = this.ui.querySelector('.og-death')!;
    this.vignette = this.ui.querySelector('.og-vignette')!;
    this.board = this.ui.querySelector('.og-board')!;
    const btn = this.ui.querySelector('.og-board-btn') as HTMLButtonElement;
    const show = (on: boolean) => { if (!this.ended) this.renderBoard(on); };
    btn.addEventListener('pointerdown', e => { e.stopPropagation(); show(true); });
    btn.addEventListener('pointerup', () => show(false));
    btn.addEventListener('pointerleave', () => show(false));
    window.addEventListener('keydown', e => { if (e.code === 'Tab' && this.active) { e.preventDefault(); show(true); } });
    window.addEventListener('keyup', e => { if (e.code === 'Tab' && this.active) show(false); });

    d.mapMgr.onRemoteDamage = (t, dmg, hs, dir) => this.hitRemote(t, dmg, hs, dir);
  }

  isEnemyTeam(team: Team) { return team !== this.myTeam; }

  begin(party: PartyState) {
    const { net, mapMgr, hud } = this.d;
    const me = party.members.find(m => m.id === net.code);
    if (!me) return;
    this.active = true;
    this.ended = false;
    this.myTeam = me.team;
    this.mode = party.mode ?? 'tdm';
    this.killLimit = party.killLimit;
    this.score = { ct: 0, t: 0 };
    this.stats.clear();
    this.names.clear();
    this.teams.clear();
    this.timeLeft = MATCH_SECONDS;
    this.endsAt = performance.now() + MATCH_SECONDS * 1000;
    this.feed.innerHTML = '';
    this.d.startMap(party.map);
    mapMgr.clearBots();
    mapMgr.playerTeam = this.myTeam;
    for (const m of party.members) this.addMember(m.id, m.name, m.team, m.ag, m.sk);
    this.respawn(true);
    hud.setExternalScore(this.score, this.timeLeft);
    this.ui.classList.remove('hidden');
    this.board.classList.add('hidden');
    const side = this.myTeam === 'ct' ? 'COUNTER-TERRORISTS' : 'TERRORISTS';
    if (this.mode === 'defusal') {
      this.d.startBomb(this.myTeam, party.minutes ?? 10);
      hud.showToast(`ONLINE BOMB DEFUSAL · ${side}`);
    } else hud.showToast(`ONLINE TDM · ${side} · FIRST TO ${this.killLimit}`);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.dead = false;
    this.ui.classList.add('hidden');
    this.deathEl.classList.add('hidden');
    this.d.hud.setExternalScore(null, 115);
    this.d.setViewmodelVisible(true);
    for (const id of [...this.teams.keys()]) this.d.mapMgr.removeRemote(id);
  }

  private addMember(id: string, name: string, team: Team, ag?: { ct: number; t: number }, sk?: WeaponSkin) {
    this.names.set(id, name);
    this.teams.set(id, team);
    if (!this.stats.has(id)) this.stats.set(id, { k: 0, d: 0 });
    if (id === this.d.net.code) return;
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const tg = this.d.mapMgr.addRemote(id, team, ag ? 1000 + (team === 'ct' ? ag.ct : ag.t) : h % 97, name, team === this.myTeam);
    const gun = tg?.soldier.muzzle.parent;
    if (gun && sk) applySkin(gun, cleanSkin(sk), false);
  }

  private remote(id: string): BotTarget | undefined {
    return this.d.mapMgr.targets.find(t => t.remoteId === id);
  }

  /** Keeps remote bodies in step with the party roster (late joiners, leavers, team swaps). */
  private syncRoster() {
    const party = this.d.net.party;
    if (!party) return;
    const ids = new Set(party.members.map(m => m.id));
    for (const m of party.members) {
      if (this.teams.get(m.id) !== m.team || !this.names.has(m.id)) {
        if (m.id === this.d.net.code) continue;
        if (this.names.has(m.id)) this.pushFeed(`<b>${esc(m.name)}</b> joined`, 'sys');
        this.addMember(m.id, m.name, m.team, m.ag, m.sk);
      }
    }
    for (const id of [...this.teams.keys()]) {
      if (!ids.has(id)) {
        this.pushFeed(`<b>${esc(this.names.get(id) ?? id)}</b> left`, 'sys');
        this.teams.delete(id);
        this.d.mapMgr.removeRemote(id);
      }
    }
  }

  private pickSpawn() {
    const map = this.d.mapMgr.currentMap!;
    const list = this.myTeam === 'ct' ? map.ctSpawns : map.tSpawns;
    // Prefer the spawn farthest from living enemies
    let best = list[Math.floor(Math.random() * list.length)];
    let bestScore = -1;
    for (const s of list) {
      let nearest = 1e9;
      for (const t of this.d.mapMgr.targets) {
        if (t.downTimer > 0 || !t.group.visible || !this.isEnemyTeam(t.soldier.team)) continue;
        nearest = Math.min(nearest, Math.hypot(t.group.position.x - s.x, t.group.position.z - s.z));
      }
      const sc = nearest + Math.random() * 3;
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
    return best;
  }

  private respawn(first = false) {
    const s = this.pickSpawn();
    this.d.spawnPlayer(s.x, s.y, s.z, s.yaw, first);
    this.hp = 100;
    this.dead = false;
    this.deathEl.classList.add('hidden');
    this.d.setViewmodelVisible(true);
    this.d.net.send({ t: 'spawn', p: [s.x, s.y, s.z] });
  }

  /** Bomb rounds: back at a spawn for the new round (position already set by the caller). */
  markAlive(p: THREE.Vector3) {
    this.hp = 100;
    this.dead = false;
    this.deathEl.classList.add('hidden');
    this.d.setViewmodelVisible(true);
    this.d.net.send({ t: 'spawn', p: v3(p) });
  }

  /** Damage with no enemy shooter (the bomb blast). */
  selfDamage(dmg: number) {
    if (this.dead || this.ended) return;
    this.hp -= this.d.absorb(dmg, false);
    this.dmgAlpha = 0.85;
    if (this.hp <= 0) this.die(this.d.net.code, false);
  }

  /** Bomb defusal over (decided by the party leader's round rules). */
  finishRounds(winner: Team | null, score: { ct: number; t: number }) {
    this.score = { ...score };
    this.finish(winner ?? (score.ct >= score.t ? 'ct' : 't'));
  }

  // ---------- outgoing ----------
  private hitRemote(t: BotTarget, dmg: number, hs: boolean, dir: THREE.Vector3) {
    if (!this.active || this.dead || !t.remoteId) return;
    if (!this.isEnemyTeam(t.soldier.team)) return; // no friendly fire
    this.d.net.send({ t: 'hit', to: t.remoteId, dmg: Math.round(dmg), hs, dir: v3(dir) });
  }

  localShot(from: THREE.Vector3, to: THREE.Vector3, w: WeaponId) {
    if (this.active && !this.dead) this.d.net.send({ t: 'shot', f: v3(from), e: v3(to), w });
  }

  localNade(k: 'frag' | 'flash' | 'smoke', o: THREE.Vector3, dir: THREE.Vector3) {
    if (this.active && !this.dead) this.d.net.send({ t: 'nade', k, o: v3(o), d: v3(dir) });
  }

  // ---------- incoming ----------
  handle(m: Incoming) {
    const { net, mapMgr, effects } = this.d;
    if (m.t === 'start') { this.begin(m.party); return; }
    if (!this.active) return;
    switch (m.t) {
      case 'st': {
        const t = this.remote(m.from);
        if (!t || !m.a) break;
        t.netPos!.set(m.p[0], m.p[1], m.p[2]);
        t.netYaw = m.y + Math.PI;
        t.netPitch = m.pi;
        if (!t.group.visible) { t.group.visible = true; t.group.position.copy(t.netPos!); }
        break;
      }
      case 'shot': {
        const from = new THREE.Vector3(...m.f), to = new THREE.Vector3(...m.e);
        effects.spawnTracer(from, to, this.teams.get(m.from) === 't' ? 0xffd080 : 0x9dd4ff);
        this.remote(m.from)?.soldier.triggerShoot();
        const dist = this.d.getPlayer().pos.distanceTo(from);
        const w = (m.w in WEAPONS ? m.w : 'ak47') as WeaponId;
        AudioEngine.playShot(w, THREE.MathUtils.clamp(1 - dist / 50, 0.08, 0.6));
        break;
      }
      case 'nade':
        effects.spawnGrenade(m.k, new THREE.Vector3(...m.o), new THREE.Vector3(...m.d), true);
        break;
      case 'hit':
        if (m.to === net.code) this.takeHit(m.from, m.dmg, m.hs, new THREE.Vector3(...m.dir));
        break;
      case 'die': {
        const t = this.remote(m.from);
        if (t && t.downTimer <= 0) {
          t.downTimer = 999;
          t.soldier.triggerDeath(undefined, m.hs);
        }
        this.recordKill(m.by, m.from, m.w, m.hs);
        break;
      }
      case 'spawn': {
        const t = this.remote(m.from);
        if (!t) break;
        t.downTimer = 0;
        t.soldier.respawn();
        t.netPos!.set(...m.p);
        t.group.position.copy(t.netPos!);
        t.group.visible = true;
        break;
      }
      case 'end':
        this.showEnd(m.winner, m.score);
        break;
      case 'mstate':
        this.d.onMatchState(m.s);
        break;
      case 'bomb':
        this.d.onBombAction(m.from, m.act);
        break;
      case 'leave':
        mapMgr.removeRemote(m.from);
        break;
    }
  }

  private takeHit(from: string, dmg: number, hs: boolean, dir: THREE.Vector3) {
    if (this.dead || this.ended) return;
    if (this.teams.get(from) === this.myTeam) return;
    this.hp -= this.d.absorb(dmg, hs);
    this.dmgAlpha = Math.min(0.85, this.dmgAlpha + 0.25 + dmg / 200);
    AudioEngine.playHit(hs);
    // Hit-direction arc: the shot came along `dir`, so the shooter is the other way
    const pl = this.d.getPlayer();
    const bx = -dir.x, bz = -dir.z;
    const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), rx = Math.cos(pl.yaw), rz = -Math.sin(pl.yaw);
    this.d.hud.showDamageFrom(Math.atan2(bx * rx + bz * rz, bx * fx + bz * fz));
    if (this.hp <= 0) this.die(from, hs);
  }

  private die(from: string, hs: boolean) {
    this.hp = 0;
    this.dead = true;
    const rounds = this.mode === 'defusal';
    this.respawnAt = rounds ? Infinity : performance.now() + RESPAWN_SECONDS * 1000;
    const w = 'ak47';
    this.d.net.send({ t: 'die', by: from, hs, w });
    this.recordKill(from, this.d.net.code, w, hs);
    this.d.setViewmodelVisible(false);
    const self = from === this.d.net.code;
    this.deathEl.innerHTML = `<div class="og-death-t">${self ? 'KILLED BY THE BOMB' : `KILLED BY <b class="${this.teams.get(from) ?? ''}">${esc(this.names.get(from) ?? from)}</b>${hs ? ' · HEADSHOT' : ''}`}</div>`
      + `<div class="og-death-s">${rounds ? 'Spectating teammates until the next round · tap to switch' : 'Respawning…'}</div>`;
    this.deathEl.classList.remove('hidden');
  }

  private recordKill(killer: string, victim: string, _w: string, hs: boolean) {
    const kTeam = this.teams.get(killer);
    const rounds = this.mode === 'defusal';
    if (kTeam && !rounds && killer !== victim) this.score[kTeam]++;
    const ks = this.stats.get(killer); if (ks) ks.k++;
    const vs = this.stats.get(victim); if (vs) vs.d++;
    if (killer === this.d.net.code) this.d.onLocalKill();
    const kn = esc(this.names.get(killer) ?? killer), vn = esc(this.names.get(victim) ?? victim);
    this.pushFeed(`<b class="${kTeam ?? ''}">${kn}</b> <span class="og-gun">${hs ? '🎯' : '✖'}</span> <b class="${this.teams.get(victim) ?? ''}">${vn}</b>`,
      killer === this.d.net.code || victim === this.d.net.code ? 'me' : '');
    if (rounds) return;
    this.d.hud.setExternalScore(this.score, this.timeLeft);
    // The party leader decides when the match is over
    if (this.d.net.isHost && !this.ended && (this.score.ct >= this.killLimit || this.score.t >= this.killLimit)) {
      this.finish(this.score.ct >= this.killLimit ? 'ct' : 't');
    }
  }

  private finish(winner: Team) {
    const msg = { t: 'end' as const, winner, score: { ...this.score } };
    this.d.net.send(msg);
    this.showEnd(winner, msg.score);
  }

  private pushFeed(html: string, cls: string) {
    const row = document.createElement('div');
    row.className = `og-row ${cls}`;
    row.innerHTML = html;
    this.feed.prepend(row);
    while (this.feed.children.length > 5) this.feed.lastChild!.remove();
    setTimeout(() => row.remove(), 6000);
  }

  private renderBoard(show: boolean, title = '') {
    if (!show) { this.board.classList.add('hidden'); return; }
    const rows = (team: Team) => [...this.teams.entries()].filter(([, t]) => t === team)
      .map(([id]) => ({ id, name: this.names.get(id) ?? id, ...(this.stats.get(id) ?? { k: 0, d: 0 }) }))
      .sort((a, b) => b.k - a.k)
      .map(r => `<tr class="${r.id === this.d.net.code ? 'me' : ''}"><td>${esc(r.name)}</td><td>${r.k}</td><td>${r.d}</td></tr>`).join('');
    this.board.innerHTML = `
      ${title ? `<div class="og-board-title">${title}</div>` : ''}
      <div class="og-board-cols">
        <table class="ct"><thead><tr><th>CT · ${this.score.ct}</th><th>K</th><th>D</th></tr></thead><tbody>${rows('ct')}</tbody></table>
        <table class="t"><thead><tr><th>T · ${this.score.t}</th><th>K</th><th>D</th></tr></thead><tbody>${rows('t')}</tbody></table>
      </div>`;
    this.board.classList.remove('hidden');
  }

  private showEnd(winner: Team, score: { ct: number; t: number }) {
    if (this.ended) return;
    this.ended = true;
    this.score = { ...score };
    this.d.onMatchOver();
    const won = winner === this.myTeam;
    this.renderBoard(true, `${winner === 'ct' ? 'COUNTER-TERRORISTS' : 'TERRORISTS'} WIN · <span class="${won ? 'win' : 'lose'}">${won ? 'VICTORY' : 'DEFEAT'}</span>`);
    AudioEngine.playRadio('round_start');
    setTimeout(() => {
      this.d.net.finishMatch();
      this.stop();
      this.d.exitToMenu();
    }, 7000);
  }

  update(dt: number) {
    if (!this.active) return;
    const { net } = this.d;
    // Wall-clock timers: every player's clock agrees even when frame rates differ
    this.timeLeft = Math.max(0, (this.endsAt - performance.now()) / 1000);
    const rounds = this.mode === 'defusal';
    if (!rounds && this.timeLeft <= 0 && net.isHost && !this.ended) {
      this.finish(this.score.ct >= this.score.t ? 'ct' : 't');
    }

    if (!rounds) this.d.hud.setExternalScore(this.score, this.timeLeft);
    this.syncTimer -= dt;
    if (this.syncTimer <= 0) { this.syncTimer = 1; this.syncRoster(); }

    if (this.dead && !this.ended && Number.isFinite(this.respawnAt)) {
      const left = (this.respawnAt - performance.now()) / 1000;
      const sub = this.deathEl.querySelector('.og-death-s');
      if (sub) sub.textContent = `Respawning in ${Math.max(0, Math.ceil(left))}…`;
      if (left <= 0) this.respawn();
    }

    this.sendTimer -= dt;
    if (this.sendTimer <= 0) {
      this.sendTimer = 1 / 15;
      const p = this.d.getPlayer();
      net.send({ t: 'st', p: v3(p.pos), y: +p.yaw.toFixed(3), pi: +p.pitch.toFixed(3), w: p.weapon, a: !this.dead, c: p.crouch });
    }

    this.dmgAlpha = Math.max(0, this.dmgAlpha - dt * 1.2);
    this.vignette.style.opacity = String(this.dmgAlpha);
  }
}
