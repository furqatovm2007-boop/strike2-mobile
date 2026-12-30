import { cleanSkin, type WeaponSkin } from '../weapons/Skins';
import type { MatchState, BombAction } from '../game/Match';
import Peer, { type DataConnection, type PeerOptions } from 'peerjs';
import type { MapId } from '../maps/MapBuilder';

/**
 * Serverless online play over WebRTC (PeerJS).
 *
 * - Every player has a permanent 6-letter friend code; it is also their PeerJS id, so
 *   friends can see whether you're online, invite you, and join your party with it.
 * - A party is hosted by the leader's browser (star topology): guests send to the host,
 *   the host relays to everybody else. Up to 10 players (5 v 5).
 * - The public PeerJS broker only introduces the browsers; game data flows directly
 *   between players. `?peer=host:port` points to a self-hosted broker instead.
 */

export type Team = 'ct' | 't';
export interface Member { id: string; name: string; team: Team; /** Chosen agent per side */ ag?: { ct: number; t: number }; /** Paint on their main gun */ sk?: WeaponSkin }
export interface Friend { code: string; name: string }
export interface PartyState {
  host: string; members: Member[]; map: MapId; killLimit: number; inMatch: boolean; seed: number;
  /** Team deathmatch (respawn, kill target) or bomb defusal (rounds, no respawn). */
  mode?: 'tdm' | 'defusal';
  /** Bomb defusal match length in minutes. */
  minutes?: number;
}

export type NetMsg =
  | { t: 'lobby'; party: PartyState }
  | { t: 'team'; team: Team }
  | { t: 'name'; name: string }
  | { t: 'start'; party: PartyState }
  | { t: 'st'; p: [number, number, number]; y: number; pi: number; w: string; a: boolean; c: boolean }
  | { t: 'shot'; f: [number, number, number]; e: [number, number, number]; w: string }
  | { t: 'nade'; k: 'frag' | 'flash' | 'smoke'; o: [number, number, number]; d: [number, number, number] }
  | { t: 'hit'; to: string; dmg: number; hs: boolean; dir: [number, number, number] }
  | { t: 'die'; by: string; hs: boolean; w: string }
  | { t: 'spawn'; p: [number, number, number] }
  | { t: 'end'; winner: Team; score: { ct: number; t: number } }
  | { t: 'chat'; text: string }
  | { t: 'mstate'; s: MatchState }
  | { t: 'bomb'; act: BombAction }
  | { t: 'leave' };

/** Message as delivered to the game: who sent it. */
export type Incoming = NetMsg & { from: string };

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PREFIX = 'strike2m-';
const STORE = 'strike2.online';
export const MAX_PARTY = 10;

function randomCode(n = 6) {
  let s = '';
  const buf = new Uint32Array(n);
  crypto.getRandomValues(buf);
  for (const v of buf) s += ALPHABET[v % ALPHABET.length];
  return s;
}

export function normalizeCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

interface Saved { code: string; name: string; friends: Friend[] }

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null') as Saved | null;
    if (s && s.code) return { code: s.code, name: s.name || 'Player', friends: s.friends ?? [] };
  } catch { /* storage unavailable */ }
  return { code: randomCode(), name: `Player-${Math.floor(100 + Math.random() * 900)}`, friends: [] };
}

function peerOptions(): PeerOptions {
  const custom = new URLSearchParams(location.search).get('peer');
  const base: PeerOptions = {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    },
  };
  if (!custom) return base;
  const [host, port] = custom.split(':');
  return { ...base, host, port: Number(port) || 9000, path: '/', secure: location.protocol === 'https:' && !/^(localhost|127\.)/.test(host) };
}

export class Online {
  private saved = load();
  private peer: Peer | null = null;
  private opening: Promise<void> | null = null;
  /** Host side: one connection per guest. */
  private guests = new Map<string, DataConnection>();
  /** Guest side: the connection to the party host. */
  private hostConn: DataConnection | null = null;

  party: PartyState | null = null;
  status: 'offline' | 'connecting' | 'online' | 'error' = 'offline';
  lastError = '';
  /** Friends seen online during the latest presence check. */
  readonly onlineFriends = new Set<string>();

  onChange: (() => void) | null = null;
  onMessage: ((m: Incoming) => void) | null = null;
  onInvite: ((from: Friend, partyCode: string) => void) | null = null;
  onKicked: ((reason: string) => void) | null = null;

  get code() { return this.saved.code; }
  get name() { return this.saved.name; }
  get friends() { return this.saved.friends; }
  get isHost() { return !!this.party && this.party.host === this.code; }
  get inParty() { return !!this.party; }
  get me(): Member | undefined { return this.party?.members.find(m => m.id === this.code); }
  inviteLink(code = this.party?.host ?? this.code) {
    const url = new URL(location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('join', code);
    const peer = new URLSearchParams(location.search).get('peer');
    if (peer) url.searchParams.set('peer', peer);
    return url.toString();
  }

  /** My agents (characters), sent when joining so others see them. */
  agents: { ct: number; t: number } = { ct: 0, t: 0 };
  /** My primary gun's skin, shown on my soldier's rifle for the others. */
  skin: WeaponSkin | undefined;

  setName(name: string) {
    this.saved.name = name.trim().slice(0, 16) || this.saved.name;
    this.persist();
    if (this.party) {
      const me = this.me;
      if (me) me.name = this.saved.name;
      if (this.isHost) this.broadcastLobby();
      else this.hostConn?.send({ t: 'name', name: this.saved.name } satisfies NetMsg);
    }
  }

  addFriend(code: string, name = '') {
    code = normalizeCode(code);
    if (code.length !== 6 || code === this.code) return false;
    const f = this.saved.friends.find(x => x.code === code);
    if (f) { if (name) f.name = name; }
    else this.saved.friends.unshift({ code, name: name || code });
    this.saved.friends = this.saved.friends.slice(0, 50);
    this.persist();
    this.onChange?.();
    return true;
  }

  removeFriend(code: string) {
    this.saved.friends = this.saved.friends.filter(f => f.code !== code);
    this.persist();
    this.onChange?.();
  }

  private persist() {
    try { localStorage.setItem(STORE, JSON.stringify(this.saved)); } catch { /* ignore */ }
  }

  /** Registers with the broker under our friend code. Safe to call repeatedly. */
  connect(): Promise<void> {
    if (this.peer && !this.peer.disconnected && !this.peer.destroyed) return Promise.resolve();
    if (this.opening) return this.opening;
    this.status = 'connecting';
    this.onChange?.();
    this.opening = new Promise<void>((resolve, reject) => {
      const tryOpen = (id: string, attempt: number) => {
        const peer = new Peer(PREFIX + id, peerOptions());
        let opened = false;
        peer.on('open', () => {
          opened = true;
          this.peer = peer;
          this.status = 'online';
          this.lastError = '';
          this.opening = null;
          this.onChange?.();
          resolve();
        });
        peer.on('connection', conn => this.handleIncoming(conn));
        peer.on('disconnected', () => {
          if (peer.destroyed) return;
          this.status = 'connecting';
          this.onChange?.();
          setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500);
        });
        peer.on('error', err => {
          const type = (err as { type?: string }).type ?? '';
          if (!opened && type === 'unavailable-id' && attempt < 3) {
            // Same code already open in another tab: use a temporary one for this tab
            peer.destroy();
            this.saved = { ...this.saved, code: this.saved.code.slice(0, 4) + randomCode(2) };
            tryOpen(this.saved.code, attempt + 1);
            return;
          }
          if (type === 'peer-unavailable') return; // handled by the dialer's timeout
          if (!opened) {
            this.status = 'error';
            this.lastError = type === 'network' || type === 'server-error' || type === 'socket-error'
              ? 'Cannot reach the matchmaking server. Check the internet connection.'
              : type === 'browser-incompatible' ? 'This browser does not support WebRTC.' : `Connection error (${type || 'unknown'})`;
            this.opening = null;
            this.onChange?.();
            reject(new Error(this.lastError));
          }
        });
      };
      tryOpen(this.saved.code, 0);
    });
    return this.opening;
  }

  /** Opens a data connection to another player's code; resolves null after `timeoutMs`. */
  private dial(code: string, metadata: Record<string, unknown>, timeoutMs = 6000): Promise<DataConnection | null> {
    return new Promise(resolve => {
      if (!this.peer) return resolve(null);
      const conn = this.peer.connect(PREFIX + code, { metadata, serialization: 'json', reliable: true });
      let done = false;
      const finish = (c: DataConnection | null) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (!c) conn.close();
        resolve(c);
      };
      const timer = setTimeout(() => finish(null), timeoutMs);
      conn.on('open', () => finish(conn));
      conn.on('error', () => finish(null));
    });
  }

  private handleIncoming(conn: DataConnection) {
    const meta = (conn.metadata ?? {}) as { kind?: string; name?: string; party?: string; ag?: unknown; sk?: unknown };
    const from = conn.peer.startsWith(PREFIX) ? conn.peer.slice(PREFIX.length) : conn.peer;
    if (meta.kind === 'ping') {
      conn.on('open', () => {
        conn.send({ t: 'pong', party: this.party?.host ?? null, name: this.name });
        setTimeout(() => conn.close(), 400);
      });
      return;
    }
    if (meta.kind === 'invite') {
      conn.on('data', () => { /* no-op */ });
      conn.on('open', () => {
        this.onInvite?.({ code: from, name: String(meta.name ?? from).slice(0, 16) }, normalizeCode(String(meta.party ?? from)));
        setTimeout(() => conn.close(), 400);
      });
      return;
    }
    if (meta.kind !== 'join') { conn.close(); return; }

    // Someone joins our party (we become host if we weren't in one)
    conn.on('open', () => {
      if (this.party && !this.isHost) {
        conn.send({ t: 'redirect', host: this.party.host });
        setTimeout(() => conn.close(), 400);
        return;
      }
      if (!this.party) this.createParty();
      const party = this.party!;
      if (party.members.length >= MAX_PARTY && !party.members.some(m => m.id === from)) {
        conn.send({ t: 'full' });
        setTimeout(() => conn.close(), 400);
        return;
      }
      this.guests.get(from)?.close();
      this.guests.set(from, conn);
      if (!party.members.some(m => m.id === from)) {
        const ct = party.members.filter(m => m.team === 'ct').length;
        const t = party.members.length - ct;
        party.members.push({ id: from, name: String(meta.name ?? from).slice(0, 16), team: ct <= t ? 'ct' : 't', ag: cleanAgents(meta.ag), sk: cleanSkin(meta.sk) });
      }
      this.addFriend(from, String(meta.name ?? ''));
      this.broadcastLobby();
      if (party.inMatch) conn.send({ t: 'start', party } satisfies NetMsg);
    });
    conn.on('data', data => this.hostReceive(from, data as NetMsg));
    conn.on('close', () => {
      if (this.guests.get(from) !== conn) return;
      this.guests.delete(from);
      if (this.party) {
        this.party.members = this.party.members.filter(m => m.id !== from);
        this.broadcastLobby();
        this.onMessage?.({ t: 'leave', from });
      }
    });
  }

  createParty(map: MapId = this.party?.map ?? 'dustline') {
    this.leaveParty(true);
    this.party = { host: this.code, members: [{ id: this.code, name: this.name, team: 'ct', ag: this.agents, sk: this.skin }], map, killLimit: 30, inMatch: false, seed: 0, mode: this.party?.mode ?? 'tdm', minutes: this.party?.minutes ?? 10 };
    this.onChange?.();
  }

  async joinParty(code: string): Promise<string | null> {
    code = normalizeCode(code);
    if (code.length !== 6) return 'Enter a 6-character code.';
    if (code === this.code) { this.createParty(); return null; }
    try { await this.connect(); } catch (e) { return (e as Error).message; }
    this.leaveParty(true);
    const conn = await this.dial(code, { kind: 'join', name: this.name, ag: this.agents, sk: this.skin }, 8000);
    if (!conn) return 'Player not found or offline. Ask them to open the game and check the code.';
    return new Promise(resolve => {
      let answered = false;
      const timer = setTimeout(() => { if (!answered) { conn.close(); resolve('No answer from the party host.'); } }, 6000);
      conn.on('data', raw => {
        const msg = raw as NetMsg | { t: 'full' } | { t: 'redirect'; host: string };
        if (msg.t === 'full') { answered = true; clearTimeout(timer); conn.close(); resolve('Party is full (10 players).'); return; }
        if (msg.t === 'redirect') { answered = true; clearTimeout(timer); conn.close(); this.joinParty(msg.host).then(resolve); return; }
        if (!answered && msg.t === 'lobby') {
          answered = true;
          clearTimeout(timer);
          this.hostConn = conn;
          this.addFriend(code, msg.party.members.find(m => m.id === code)?.name ?? '');
          resolve(null);
        }
        this.guestReceive(msg as NetMsg);
      });
      conn.on('close', () => {
        if (this.hostConn !== conn) return;
        this.hostConn = null;
        const wasParty = !!this.party;
        this.party = null;
        this.onChange?.();
        if (wasParty) this.onKicked?.('Lost connection to the party host.');
      });
    });
  }

  leaveParty(silent = false) {
    if (this.hostConn) {
      const c = this.hostConn;
      this.hostConn = null;
      try { c.send({ t: 'leave' } satisfies NetMsg); } catch { /* closed */ }
      setTimeout(() => c.close(), 150);
    }
    if (this.isHost) {
      for (const c of this.guests.values()) {
        try { c.send({ t: 'leave' } satisfies NetMsg); } catch { /* closed */ }
        setTimeout(() => c.close(), 150);
      }
    }
    this.guests.clear();
    this.party = null;
    if (!silent) this.onChange?.();
  }

  async invite(code: string): Promise<boolean> {
    try { await this.connect(); } catch { return false; }
    if (!this.party) this.createParty();
    const conn = await this.dial(code, { kind: 'invite', name: this.name, party: this.party!.host }, 6000);
    if (!conn) return false;
    setTimeout(() => conn.close(), 1200);
    return true;
  }

  /** Pings every friend; marks the ones that answer as online. */
  async refreshPresence() {
    try { await this.connect(); } catch { return; }
    await Promise.all(this.saved.friends.map(async f => {
      const conn = await this.dial(f.code, { kind: 'ping' }, 5000);
      if (conn) { this.onlineFriends.add(f.code); setTimeout(() => conn.close(), 600); }
      else this.onlineFriends.delete(f.code);
    }));
    this.onChange?.();
  }

  // ---------- lobby control ----------
  setTeam(team: Team) {
    if (!this.party) return;
    if (this.isHost) {
      const me = this.me;
      if (me) me.team = team;
      this.broadcastLobby();
    } else this.hostConn?.send({ t: 'team', team } satisfies NetMsg);
  }

  setMap(map: MapId) {
    if (!this.isHost || !this.party) return;
    this.party.map = map;
    this.broadcastLobby();
  }

  setMode(mode: 'tdm' | 'defusal') {
    if (!this.isHost || !this.party) return;
    this.party.mode = mode;
    this.broadcastLobby();
  }

  setMinutes(n: number) {
    if (!this.isHost || !this.party) return;
    this.party.minutes = n;
    this.broadcastLobby();
  }

  setKillLimit(n: number) {
    if (!this.isHost || !this.party) return;
    this.party.killLimit = n;
    this.broadcastLobby();
  }

  startMatch() {
    if (!this.isHost || !this.party) return;
    this.party.inMatch = true;
    this.party.seed = Math.floor(Math.random() * 1e9);
    const msg: NetMsg = { t: 'start', party: this.party };
    for (const c of this.guests.values()) c.send(msg);
    this.onChange?.();
    this.onMessage?.({ ...msg, from: this.code });
  }

  /** Host marks the match over (after it sent `end`). */
  finishMatch() {
    if (!this.party) return;
    this.party.inMatch = false;
    if (this.isHost) this.broadcastLobby();
  }

  /** Sends a game message to everyone else in the party. */
  send(msg: NetMsg) {
    if (!this.party) return;
    if (this.isHost) {
      for (const c of this.guests.values()) if (c.open) c.send({ ...msg, from: this.code });
    } else if (this.hostConn?.open) {
      this.hostConn.send(msg);
    }
  }

  private broadcastLobby() {
    if (!this.party) return;
    const msg: NetMsg = { t: 'lobby', party: this.party };
    for (const c of this.guests.values()) if (c.open) c.send(msg);
    this.onChange?.();
  }

  private hostReceive(from: string, msg: NetMsg) {
    if (!this.party) return;
    if (msg.t === 'team') {
      const m = this.party.members.find(x => x.id === from);
      if (m && (msg.team === 'ct' || msg.team === 't')) m.team = msg.team;
      this.broadcastLobby();
      return;
    }
    if (msg.t === 'name') {
      const m = this.party.members.find(x => x.id === from);
      if (m) m.name = String(msg.name).slice(0, 16);
      this.broadcastLobby();
      return;
    }
    if (msg.t === 'leave') {
      this.guests.get(from)?.close();
      return;
    }
    if (msg.t === 'lobby' || msg.t === 'start') return; // only the host sends these
    // Relay to everybody else, then handle locally
    for (const [id, c] of this.guests) if (id !== from && c.open) c.send({ ...msg, from });
    this.onMessage?.({ ...msg, from });
  }

  private guestReceive(raw: NetMsg & { from?: string }) {
    if (raw.t === 'lobby') {
      this.party = raw.party;
      this.onChange?.();
      return;
    }
    if (raw.t === 'leave' && !raw.from) {
      // Host closed the party
      this.hostConn?.close();
      return;
    }
    if (raw.t === 'start') {
      this.party = raw.party;
      this.onChange?.();
    }
    const from = raw.from ?? this.party?.host ?? '';
    this.onMessage?.({ ...raw, from } as Incoming);
  }
}

export const online = new Online();

/** Accepts only small whole numbers for the agent indices a guest sends. */
function cleanAgents(v: unknown): { ct: number; t: number } | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 50 ? x : 0);
  return { ct: n(o.ct), t: n(o.t) };
}
