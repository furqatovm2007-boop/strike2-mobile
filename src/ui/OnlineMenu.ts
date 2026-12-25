import { AudioEngine } from '../audio/AudioEngine';
import type { MapId } from '../maps/MapBuilder';
import { MAP_METAS } from '../maps/MapManager';
import { MAX_PARTY, normalizeCode, type Online, type Friend } from '../net/Online';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * Friends & party screen (CS2-style): your friend code, friends list with online status and
 * Invite buttons, party roster split into CT / T, invite link sharing, map + kill limit for
 * the leader, and START.
 */
export class OnlineMenu {
  readonly root: HTMLDivElement;
  private msgEl!: HTMLDivElement;
  private onClose: (() => void) | null = null;
  private presenceTimer = 0;
  private inviteBox: HTMLDivElement;

  constructor(parent: HTMLElement, private net: Online) {
    this.root = document.createElement('div');
    this.root.className = 'online-menu hidden';
    parent.appendChild(this.root);

    this.inviteBox = document.createElement('div');
    this.inviteBox.className = 'om-invite hidden';
    parent.appendChild(this.inviteBox);

    this.root.addEventListener('click', e => this.handleClick(e));
    this.root.addEventListener('change', e => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      if (el.id === 'om-name') this.net.setName(el.value);
      if (el.id === 'om-map') this.net.setMap(el.value as MapId);
      if (el.id === 'om-limit') this.net.setKillLimit(Number(el.value));
      if (el.id === 'om-mode') this.net.setMode(el.value as 'tdm' | 'defusal');
      if (el.id === 'om-min') this.net.setMinutes(Number(el.value));
    });
    this.root.addEventListener('keydown', e => {
      const el = e.target as HTMLInputElement;
      if (e.key !== 'Enter') return;
      if (el.id === 'om-join-code') this.join(el.value);
      if (el.id === 'om-add-code') this.addFriendFromInput();
      if (el.id === 'om-name') el.blur();
    });
    net.onChange = () => { if (!this.root.classList.contains('hidden')) this.render(); };
    net.onInvite = (from, party) => this.showInvite(from, party);
  }

  get isOpen() { return !this.root.classList.contains('hidden'); }

  open(onClose: () => void) {
    this.onClose = onClose;
    this.root.classList.remove('hidden');
    this.render();
    this.net.connect().then(() => this.net.refreshPresence()).catch(() => this.render());
    clearInterval(this.presenceTimer);
    this.presenceTimer = window.setInterval(() => { if (this.isOpen) this.net.refreshPresence(); }, 20000);
  }

  hide() {
    this.root.classList.add('hidden');
    clearInterval(this.presenceTimer);
  }

  /** `?join=CODE` links open the menu and join straight away. */
  async autoJoin(code: string, onClose: () => void) {
    this.open(onClose);
    await this.join(code);
  }

  private say(text: string, ok = false) {
    if (!this.msgEl) return;
    this.msgEl.textContent = text;
    this.msgEl.classList.toggle('ok', ok);
  }

  private async join(raw: string) {
    const code = normalizeCode(raw);
    this.say('Connecting…', true);
    const err = await this.net.joinParty(code);
    this.render();
    if (err) this.say(err);
    else this.say('Joined the party!', true);
  }

  private addFriendFromInput() {
    const inp = this.root.querySelector('#om-add-code') as HTMLInputElement | null;
    if (!inp) return;
    if (this.net.addFriend(inp.value)) { inp.value = ''; this.net.refreshPresence(); }
    else this.say('Friend code must be 6 characters (and not your own).');
  }

  private async share() {
    const link = this.net.inviteLink();
    const text = `Play STRIKE 2 with me! Party code: ${this.net.party?.host ?? this.net.code}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'STRIKE 2', text, url: link }); return; }
    } catch { /* cancelled */ }
    this.copy(link);
  }

  private copy(text: string) {
    const done = () => this.say('Link copied — send it to your friends.', true);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => this.say(text, true));
    else this.say(text, true);
  }

  private handleClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!el) return;
    AudioEngine.unlock();
    AudioEngine.playUiClick();
    const act = el.dataset.act!;
    const code = el.dataset.code ?? '';
    switch (act) {
      case 'close': this.hide(); this.onClose?.(); break;
      case 'create': this.net.connect().catch(() => {}); this.net.createParty(); break;
      case 'leave': this.net.leaveParty(); break;
      case 'join': this.join((this.root.querySelector('#om-join-code') as HTMLInputElement).value); break;
      case 'add': this.addFriendFromInput(); break;
      case 'remove': this.net.removeFriend(code); break;
      case 'invite':
        el.textContent = '…';
        this.net.invite(code).then(ok => {
          this.say(ok ? 'Invite sent.' : 'Friend is offline. Send them the invite link instead.', ok);
          this.render();
        });
        break;
      case 'team': this.net.setTeam(el.dataset.team as 'ct' | 't'); break;
      case 'share': this.share(); break;
      case 'copy': this.copy(this.net.inviteLink()); break;
      case 'tg': window.open(`https://t.me/share/url?url=${encodeURIComponent(this.net.inviteLink())}&text=${encodeURIComponent('Play STRIKE 2 with me!')}`, '_blank'); break;
      case 'copycode': this.copy(this.net.code); break;
      case 'start':
        if ((this.net.party?.members.length ?? 0) < 2) { this.say('Invite at least one friend first.'); break; }
        this.net.startMatch();
        break;
      case 'retry': this.net.connect().then(() => this.net.refreshPresence()).catch(() => this.render()); break;
    }
  }

  private showInvite(from: Friend, partyCode: string) {
    this.inviteBox.innerHTML = `
      <div class="om-inv-t">👥 <b>${esc(from.name)}</b> invited you to a party</div>
      <div class="om-inv-row">
        <button type="button" class="om-btn om-primary" data-inv="yes">JOIN</button>
        <button type="button" class="om-btn" data-inv="no">✕</button>
      </div>`;
    this.inviteBox.classList.remove('hidden');
    AudioEngine.playUiClick();
    const close = () => this.inviteBox.classList.add('hidden');
    const timer = setTimeout(close, 20000);
    this.inviteBox.querySelector('[data-inv="no"]')!.addEventListener('click', () => { clearTimeout(timer); close(); });
    this.inviteBox.querySelector('[data-inv="yes"]')!.addEventListener('click', () => {
      clearTimeout(timer);
      close();
      this.onAcceptInvite?.(partyCode);
    });
  }

  /** Set by the game: leave the current match (if any) and join the party. */
  onAcceptInvite: ((partyCode: string) => void) | null = null;

  acceptFromGame(partyCode: string, onClose: () => void) {
    this.autoJoin(partyCode, onClose);
  }

  render() {
    const n = this.net;
    const p = n.party;
    const st = n.status === 'online' ? '<i class="om-dot on"></i>ONLINE'
      : n.status === 'connecting' ? '<i class="om-dot wait"></i>CONNECTING…'
      : n.status === 'error' ? `<i class="om-dot"></i>OFFLINE <button type="button" class="om-link" data-act="retry">retry</button>` : '<i class="om-dot"></i>OFFLINE';

    const friends = n.friends.length ? n.friends.map(f => {
      const on = n.onlineFriends.has(f.code);
      const inMine = p?.members.some(m => m.id === f.code);
      return `<div class="om-friend">
        <i class="om-dot ${on ? 'on' : ''}"></i>
        <div class="om-fn"><b>${esc(f.name)}</b><small>${f.code}${on ? ' · online' : ''}</small></div>
        ${inMine ? '<span class="om-tag">IN PARTY</span>' : `<button type="button" class="om-btn om-sm" data-act="invite" data-code="${f.code}">INVITE</button>`}
        <button type="button" class="om-x" data-act="remove" data-code="${f.code}" title="Remove">✕</button>
      </div>`;
    }).join('') : '<div class="om-empty">No friends yet. Add a friend code, or share your invite link — everyone you play with is added here.</div>';

    const memberRow = (m: { id: string; name: string; team: string }) => `
      <div class="om-member ${m.team}">
        <span class="om-mname">${esc(m.name)}${m.id === p?.host ? ' 👑' : ''}${m.id === n.code ? ' (you)' : ''}</span>
      </div>`;
    const ct = p?.members.filter(m => m.team === 'ct') ?? [];
    const tt = p?.members.filter(m => m.team === 't') ?? [];
    const myTeam = n.me?.team;

    const partyHtml = p ? `
      <div class="om-teams">
        <div class="om-team ct">
          <div class="om-team-h">COUNTER-TERRORISTS <small>${ct.length}/5</small></div>
          ${ct.map(memberRow).join('')}
          ${myTeam !== 'ct' ? '<button type="button" class="om-btn om-sm om-join-team" data-act="team" data-team="ct">JOIN CT</button>' : ''}
        </div>
        <div class="om-team t">
          <div class="om-team-h">TERRORISTS <small>${tt.length}/5</small></div>
          ${tt.map(memberRow).join('')}
          ${myTeam !== 't' ? '<button type="button" class="om-btn om-sm om-join-team" data-act="team" data-team="t">JOIN T</button>' : ''}
        </div>
      </div>
      <div class="om-settings">
        <label>MAP <select id="om-map" ${n.isHost ? '' : 'disabled'}>
          ${MAP_METAS.map(m => `<option value="${m.id}" ${m.id === p.map ? 'selected' : ''}>${m.name}</option>`).join('')}
        </select></label>
        <label>MODE <select id="om-mode" ${n.isHost ? '' : 'disabled'}>
          <option value="tdm" ${p.mode !== 'defusal' ? 'selected' : ''}>TEAM DEATHMATCH</option>
          <option value="defusal" ${p.mode === 'defusal' ? 'selected' : ''}>BOMB DEFUSAL</option>
        </select></label>
        ${p.mode === 'defusal' ? `<label>MATCH TIME <select id="om-min" ${n.isHost ? '' : 'disabled'}>
          ${[5, 10, 15, 20].map(k => `<option value="${k}" ${k === (p.minutes ?? 10) ? 'selected' : ''}>${k} MIN</option>`).join('')}
        </select></label>` : `<label>KILLS TO WIN <select id="om-limit" ${n.isHost ? '' : 'disabled'}>
          ${[15, 30, 50].map(k => `<option value="${k}" ${k === p.killLimit ? 'selected' : ''}>${k}</option>`).join('')}
        </select></label>`}
      </div>
      <div class="om-share">
        <span class="om-code-big">PARTY CODE <b>${p.host}</b></span>
        <button type="button" class="om-btn om-sm" data-act="share">📤 SHARE LINK</button>
        <button type="button" class="om-btn om-sm" data-act="tg">✈ TELEGRAM</button>
        <button type="button" class="om-btn om-sm" data-act="copy">📋 COPY</button>
      </div>
      <div class="om-actions">
        <button type="button" class="om-btn" data-act="leave">LEAVE PARTY</button>
        ${n.isHost
          ? `<button type="button" class="om-btn om-primary om-start" data-act="start">${p.inMatch ? 'MATCH RUNNING' : `START MATCH (${p.members.length}/${MAX_PARTY})`}</button>`
          : `<div class="om-wait">${p.inMatch ? 'Match in progress — joining…' : 'Waiting for the party leader to start…'}</div>`}
      </div>` : `
      <div class="om-noparty">
        <button type="button" class="om-btn om-primary om-big" data-act="create">➕ CREATE PARTY</button>
        <div class="om-or">or join a friend</div>
        <div class="om-joinrow">
          <input id="om-join-code" maxlength="6" placeholder="PARTY CODE" autocomplete="off" autocapitalize="characters">
          <button type="button" class="om-btn" data-act="join">JOIN</button>
        </div>
      </div>`;

    this.root.innerHTML = `
      <div class="om-card">
        <div class="om-head">
          <div class="om-title">👥 PLAY WITH FRIENDS</div>
          <div class="om-status">${st}</div>
          <button type="button" class="om-btn om-sm" data-act="close">✕ BACK</button>
        </div>
        <div class="om-body">
          <section class="om-col om-left">
            <div class="om-me">
              <label>NAME <input id="om-name" maxlength="16" value="${esc(n.name)}" autocomplete="off"></label>
              <div class="om-mycode">YOUR FRIEND CODE <b>${n.code}</b> <button type="button" class="om-link" data-act="copycode">copy</button></div>
            </div>
            <div class="om-sec">FRIENDS</div>
            <div class="om-friends">${friends}</div>
            <div class="om-joinrow">
              <input id="om-add-code" maxlength="6" placeholder="FRIEND CODE" autocomplete="off" autocapitalize="characters">
              <button type="button" class="om-btn om-sm" data-act="add">+ ADD</button>
            </div>
          </section>
          <section class="om-col om-right">
            <div class="om-sec">PARTY ${p ? `· ${p.members.length}/${MAX_PARTY}` : ''}</div>
            ${partyHtml}
          </section>
        </div>
        <div class="om-msg"></div>
      </div>`;
    this.msgEl = this.root.querySelector('.om-msg')!;
    if (n.status === 'error') this.say(n.lastError);
  }
}
