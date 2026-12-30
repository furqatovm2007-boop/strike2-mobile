import { Settings, getCrosshairColor } from '../engine/Settings';
import { WEAPONS, weaponCategory, type WeaponId, type WeaponCategory } from '../weapons/WeaponDefs';
import type { Collider } from '../engine/Physics';

export interface RadarBlip {
  x: number;
  z: number;
  team: 'ct' | 't';
  alive: boolean;
  spotted: boolean;
}

/** Crisp inline SVG weapon silhouettes (CS2 HUD style). */
const WEAPON_SVGS: Partial<Record<WeaponId, string>> = {
  ak47: `<svg viewBox="0 0 64 22" fill="currentColor"><path d="M3 12l10-1v-3h18l4-2h14l9 1v2h-8l-3 2h-6l3 7h-4l-3-7H25l-3 5h-3l1-5H13l-8 3-2-2z"/></svg>`,
  m4a4: `<svg viewBox="0 0 64 22" fill="currentColor"><path d="M2 10h11V8h5V5h11v3h12v1h21v3H41v1h-6l2 7h-5l-2-7h-6l-2 5h-3l1-5h-6v2H2v-4z"/></svg>`,
  m4a1s: `<svg viewBox="0 0 64 22" fill="currentColor"><path d="M2 10h11V8h5V6h10v2h13v1h21v3H41v1h-7l1 6h-4l-1-6h-7l-2 5h-3l1-5h-6v2H2v-3z"/></svg>`,
  awp: `<svg viewBox="0 0 68 22" fill="currentColor"><path d="M2 11h13V9h8V6h15v2h4v1h24v2H42v2h-6l-1 5h-4v-5H19l-3 4H2v-5zm22-6h13v2H24V5z"/></svg>`,
  deagle: `<svg viewBox="0 0 44 22" fill="currentColor"><path d="M7 6h29v5H21l-3 9h-6l2-8-7-1V6z"/></svg>`,
  usps: `<svg viewBox="0 0 52 22" fill="currentColor"><path d="M6 7h23v1h18v3H29v1H18l-2 8h-5l2-8-7-1V7z"/></svg>`,
  knife: `<svg viewBox="0 0 52 22" fill="currentColor"><path d="M7 12a3 3 0 1 0 0 2h12v3h2v-3c11 0 21-2 26-7-6 0-17 1-26 1V5h-2v3H7a3 3 0 0 0 0 4z"/></svg>`,
  frag: `<svg viewBox="0 0 32 24" fill="currentColor"><path d="M12 3h7v3h3v4l-2-1v2a7 7 0 1 1-8 0V6h2V3z"/></svg>`,
  flash: `<svg viewBox="0 0 32 24" fill="currentColor"><path d="M11 2h9v3h3v3h-3v11a4 4 0 0 1-8 0V6h-1V2z"/></svg>`,
  smoke: `<svg viewBox="0 0 32 24" fill="currentColor"><path d="M11 3h10v2h-2v2h3v15H10V7h3V5h-2V3z"/></svg>`,
  zeus: `<svg viewBox="0 0 44 22" fill="currentColor"><path d="M6 5h28l4 3v4H21l-3 8h-6l2-8-8-1V5z"/></svg>`,
};

/** Category fallbacks so every weapon has a silhouette. */
const CATEGORY_SVGS: Record<WeaponCategory, string> = {
  rifle: WEAPON_SVGS.m4a4!,
  sniper: WEAPON_SVGS.awp!,
  lmg: `<svg viewBox="0 0 68 24" fill="currentColor"><path d="M2 9l12-1h6V6h28v2h18v3H48v2h-6v6h-9v-6h-4l-2 4h-4l1-4h-6l-4 3H2V9z"/></svg>`,
  smg: `<svg viewBox="0 0 48 22" fill="currentColor"><path d="M3 9h8V7h22v2h11v3H33v2h-4l1 7h-4l-1-7h-5l-2 4h-3l1-4h-5l-3 3H3V9z"/></svg>`,
  shotgun: `<svg viewBox="0 0 68 22" fill="currentColor"><path d="M2 12l12-2h4V8h44v3H38v2h-8l-6 1h-6l-2 2h-3l1-2-12 2z"/></svg>`,
  pistol: WEAPON_SVGS.usps!,
  melee: WEAPON_SVGS.knife!,
  grenade: WEAPON_SVGS.frag!,
};

/** Inline SVG silhouette for any weapon (own icon, else its category's). */
export function weaponIcon(id: WeaponId): string {
  return WEAPON_SVGS[id] ?? CATEGORY_SVGS[weaponCategory(id)];
}


/**
 * CS2 Mobile Clean Edge HUD:
 * - Zero bottom-center clutter; bottom-right 3D viewmodel window stays 100% open
 * - Top-Left: Live rotating Radar showing walls, teammates & spotted enemies
 * - Top-Center: Round Timer, CT vs T Score, and alive operator icons
 * - Bottom-Left: HP (cross icon) & Armor (shield icon)
 * - Bottom-Right: Compact Ammo / Reserve + SVG weapon silhouette
 * - Right Edge: Compact vertical 4-slot weapon bar (Primary, Secondary, Knife, Grenade) + swipe-switch
 */
export class Hud {
  readonly root: HTMLDivElement;
  private radarCanvas: HTMLCanvasElement;
  private radarCtx: CanvasRenderingContext2D;
  private chWrap: HTMLDivElement;
  private scopeEl: HTMLDivElement;
  private hitEl: HTMLDivElement;
  private flashEl: HTMLDivElement;
  private fpsEl: HTMLSpanElement;
  private zoneEl: HTMLSpanElement;
  private timerEl: HTMLDivElement;
  private ctScoreEl: HTMLSpanElement;
  private tScoreEl: HTMLSpanElement;
  private hpValEl: HTMLSpanElement;
  private armValEl: HTMLSpanElement;
  private ammoCurEl: HTMLSpanElement;
  private ammoResEl: HTMLSpanElement;
  private ammoIconEl: HTMLDivElement;
  private ammoNameEl: HTMLDivElement;
  private slotsEl: HTMLDivElement;
  private toastEl: HTMLDivElement;

  private hitTimer = 0;
  private flashAlpha = 0;
  private toastTimer = 0;
  private roundTime = 115;
  private ctKills = 0;
  private lastWeaponId: string | null = null;

  onSelectSlot: ((slot: 1 | 2 | 3 | 4) => void) | null = null;
  onCycleDelta: ((dir: 1 | -1) => void) | null = null;
  onToggleTouch: (() => void) | null = null;
  onPause: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud-layer';
    this.root.innerHTML = `
      <div class="flash-overlay"></div>
      <div class="scope-overlay">
        <div class="scope-circle">
          <div class="scope-h"></div>
          <div class="scope-v"></div>
          <div class="scope-dot"></div>
        </div>
      </div>

      <div class="crosshair-wrap">
        <div class="ch-line ch-t"></div>
        <div class="ch-line ch-b"></div>
        <div class="ch-line ch-l"></div>
        <div class="ch-line ch-r"></div>
        <div class="ch-dot"></div>
      </div>

      <div class="hitmarker">
        <span></span><span></span><span></span><span></span>
      </div>

      <!-- Top-Left: Live Tactical Radar -->
      <div class="hud-radar-wrap">
        <div class="radar-frame">
          <canvas class="radar-canvas" width="128" height="128"></canvas>
          <span class="radar-n">N</span>
        </div>
        <div class="radar-meta">
          <span class="radar-zone"></span>
          <span class="radar-fps">60 FPS · 16.7ms</span>
        </div>
      </div>

      <!-- Top-Center: CS2 Round Timer, Score & Alive Icons -->
      <div class="hud-top-match">
        <div class="alive-pips ct-pips" title="Counter-Terrorists Alive">
          <i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i>
        </div>
        <div class="match-center-box">
          <span class="score-ct">0</span>
          <div class="round-timer">1:55</div>
          <span class="score-t">0</span>
        </div>
        <div class="alive-pips t-pips" title="Terrorists Alive">
          <i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i>
        </div>
      </div>

      <!-- Top-Right: Compact Utility Chips -->
      <div class="hud-top-right">
        <button class="hud-chip" id="btn-pause" aria-label="Pause">❚❚</button>
        <button class="hud-chip" id="btn-touch-toggle">HUD</button>
      </div>

      <!-- Right Edge: Vertical Compact 4-Slot CS2 Weapon Bar -->
      <div class="hud-right-slots" title="Tap or swipe vertically to switch weapons"></div>

      <div class="hud-toast"></div>

      <!-- Bottom-Left: CS2 HP (Cross) + Armor (Shield) -->
      <div class="hud-bottom-left">
        <div class="vital-item vital-hp">
          <svg class="vital-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d="M8 3h4v5h5v4h-5v5H8v-5H3V8h5V3z"/>
          </svg>
          <span class="vital-num hp-num">100</span>
        </div>
        <div class="vital-sep"></div>
        <div class="vital-item vital-arm">
          <svg class="vital-ico" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d="M10 2l7 3v5c0 4.4-3 7.6-7 8.8C6 17.6 3 14.4 3 10V5l7-3z"/>
          </svg>
          <span class="vital-num arm-num">100</span>
        </div>
      </div>

      <!-- Bottom-Right: Compact CS2 Ammo + Weapon Silhouette (never overlaps gun) -->
      <div class="hud-bottom-right" title="Swipe to switch weapon">
        <div class="ammo-wpn-col">
          <div class="ammo-wpn-icon"></div>
          <div class="ammo-wpn-name">AK-47</div>
        </div>
        <div class="ammo-digits">
          <span class="ammo-cur">30</span>
          <span class="ammo-res">/ 90</span>
        </div>
      </div>
    `;
    parent.appendChild(this.root);

    this.radarCanvas = this.root.querySelector('.radar-canvas')!;
    this.radarCtx = this.radarCanvas.getContext('2d')!;
    this.chWrap = this.root.querySelector('.crosshair-wrap')!;
    this.scopeEl = this.root.querySelector('.scope-overlay')!;
    this.hitEl = this.root.querySelector('.hitmarker')!;
    this.flashEl = this.root.querySelector('.flash-overlay')!;
    this.fpsEl = this.root.querySelector('.radar-fps')!;
    this.zoneEl = this.root.querySelector('.radar-zone')!;
    this.timerEl = this.root.querySelector('.round-timer')!;
    this.ctScoreEl = this.root.querySelector('.score-ct')!;
    this.tScoreEl = this.root.querySelector('.score-t')!;
    this.hpValEl = this.root.querySelector('.hp-num')!;
    this.armValEl = this.root.querySelector('.arm-num')!;
    this.ammoCurEl = this.root.querySelector('.ammo-cur')!;
    this.ammoResEl = this.root.querySelector('.ammo-res')!;
    this.ammoIconEl = this.root.querySelector('.ammo-wpn-icon')!;
    this.ammoNameEl = this.root.querySelector('.ammo-wpn-name')!;
    this.slotsEl = this.root.querySelector('.hud-right-slots')!;
    this.toastEl = this.root.querySelector('.hud-toast')!;

    this.root.querySelector('#btn-pause')?.addEventListener('click', e => {
      e.stopPropagation();
      this.onPause?.();
    });
    this.root.querySelector('#btn-touch-toggle')?.addEventListener('click', e => {
      e.stopPropagation();
      this.onToggleTouch?.();
    });

    this.bindSwipeSwitch(this.slotsEl, 'y');
    this.bindSwipeSwitch(this.root.querySelector('.hud-bottom-right')!, 'x');
  }

  private bindSwipeSwitch(el: HTMLElement, axis: 'x' | 'y') {
    let startPos = 0;
    let swiped = false;
    el.addEventListener('touchstart', e => {
      if (!e.touches.length) return;
      startPos = axis === 'y' ? e.touches[0].clientY : e.touches[0].clientX;
      swiped = false;
    }, { passive: true });
    el.addEventListener('touchmove', e => {
      if (swiped || !e.touches.length) return;
      const cur = axis === 'y' ? e.touches[0].clientY : e.touches[0].clientX;
      const diff = cur - startPos;
      if (Math.abs(diff) > 26) {
        swiped = true;
        this.onCycleDelta?.(diff > 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  /** Renders the 4 compact CS2 vertical weapon slots along the right screen edge. */
  renderSlots(activeId: WeaponId, slotChoices: Partial<Record<1 | 2 | 3 | 4, WeaponId>>) {
    const activeSlot = WEAPONS[activeId].slot;
    const rows: { slot: 1 | 2 | 3 | 4; key: string }[] = [
      { slot: 1, key: '1' },
      { slot: 2, key: '2' },
      { slot: 3, key: '3' },
      { slot: 4, key: '4' },
    ];
    this.slotsEl.innerHTML = rows.filter(r => activeSlot === r.slot || slotChoices[r.slot]).map(r => {
      const wid = activeSlot === r.slot ? activeId : slotChoices[r.slot]!;
      const def = WEAPONS[wid];
      const isAct = activeSlot === r.slot;
      return `
        <button class="vslot ${isAct ? 'active' : ''}" data-slot="${r.slot}">
          <span class="vslot-num">${r.key}</span>
          <span class="vslot-svg">${weaponIcon(wid)}</span>
          <span class="vslot-lbl">${def.shortName ?? def.name}</span>
        </button>
      `;
    }).join('');

    this.slotsEl.querySelectorAll('.vslot').forEach(btn => {
      const s = Number((btn as HTMLElement).dataset.slot) as 1 | 2 | 3 | 4;
      const pick = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        this.onSelectSlot?.(s);
      };
      btn.addEventListener('click', pick);
      btn.addEventListener('touchend', pick, { passive: false });
    });
  }

  setVisible(visible: boolean) {
    this.root.classList.toggle('hidden', !visible);
  }

  private matchClockEl: HTMLDivElement | null = null;
  /** Small "MATCH 4:12" line under the round clock; the clock turns red while the bomb ticks. */
  setMatchClock(sec: number | null, bomb = false) {
    if (!this.matchClockEl) {
      this.matchClockEl = document.createElement('div');
      this.matchClockEl.className = 'match-clock';
      this.root.querySelector('.hud-top-match')?.appendChild(this.matchClockEl);
    }
    this.matchClockEl.style.display = sec === null ? 'none' : 'block';
    if (sec !== null) this.matchClockEl.textContent = `MATCH ${this.fmt(sec)}`;
    this.timerEl.classList.toggle('bomb', bomb);
  }

  private fmt(t: number) {
    const sec = Math.max(0, Math.ceil(t));
    const ss = sec % 60;
    return `${Math.floor(sec / 60)}:${ss < 10 ? '0' : ''}${ss}`;
  }

  /** Writes the clock while the full HUD update is not running (death / spectating). */
  setClockText() {
    this.timerEl.textContent = this.fmt(this.roundTime);
    if (this.externalScore) {
      this.ctScoreEl.textContent = String(this.externalScore.ct);
      this.tScoreEl.textContent = String(this.externalScore.t);
    }
  }

  // ---------- kill feed, hit direction, kill marker, multi-kill callouts ----------
  private fxLayer: HTMLDivElement | null = null;
  private feedEl!: HTMLDivElement;
  private annEl!: HTMLDivElement;
  private killMarkEl!: HTMLDivElement;
  private streak = 0;
  private streakAt = 0;

  private fx() {
    if (!this.fxLayer) {
      this.fxLayer = document.createElement('div');
      this.fxLayer.className = 'hud-fx';
      this.fxLayer.innerHTML = '<div class="kfeed"></div><div class="kann hidden"></div><div class="kmark"></div>';
      this.root.appendChild(this.fxLayer);
      this.feedEl = this.fxLayer.querySelector('.kfeed')!;
      this.annEl = this.fxLayer.querySelector('.kann')!;
      this.killMarkEl = this.fxLayer.querySelector('.kmark')!;
    }
    return this.fxLayer;
  }

  /** Adds a kill to the feed (top right). `me` highlights rows you took part in. */
  pushKill(killer: string, kTeam: 'ct' | 't' | null, victim: string, vTeam: 'ct' | 't', weapon: WeaponId | 'bomb', hs: boolean, me: boolean) {
    this.fx();
    const esc = (x: string) => x.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const row = document.createElement('div');
    row.className = `kf-row${me ? ' me' : ''}`;
    const icon = weapon === 'bomb' ? '<span class="kf-bomb">💣</span>' : `<span class="kf-gun">${weaponIcon(weapon)}</span>`;
    row.innerHTML = `${killer ? `<b class="${kTeam ?? ''}">${esc(killer)}</b>` : ''}${icon}${hs ? '<span class="kf-hs">◎</span>' : ''}<b class="${vTeam}">${esc(victim)}</b>`;
    this.feedEl.prepend(row);
    while (this.feedEl.children.length > 4) this.feedEl.lastChild!.remove();
    setTimeout(() => row.classList.add('out'), 5600);
    setTimeout(() => row.remove(), 6000);
  }

  /** Red arc on the screen edge pointing at whoever hit you; `angle` is clockwise from straight ahead. */
  showDamageFrom(angle: number) {
    const el = document.createElement('div');
    el.className = 'dmg-dir';
    el.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
    el.innerHTML = '<i></i>';
    this.fx().appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }

  /** Big red X on a kill plus DOUBLE / TRIPLE KILL callouts for quick streaks. */
  killConfirmed(headshot: boolean) {
    this.fx();
    this.killMarkEl.className = `kmark show${headshot ? ' hs' : ''}`;
    void this.killMarkEl.offsetWidth;
    this.killMarkEl.classList.add('anim');
    const now = performance.now();
    this.streak = now - this.streakAt < 4500 ? this.streak + 1 : 1;
    this.streakAt = now;
    const names = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'ULTRA KILL', 'RAMPAGE'];
    const txt = names[Math.min(this.streak, 5)];
    if (txt) this.announce(txt, headshot ? 'HEADSHOT' : '');
    else if (headshot) this.announce('HEADSHOT', '', true);
  }

  announce(text: string, sub = '', small = false) {
    this.fx();
    this.annEl.className = `kann${small ? ' small' : ''}`;
    this.annEl.innerHTML = `<div class="kann-t">${text}</div>${sub ? `<div class="kann-s">${sub}</div>` : ''}`;
    void this.annEl.offsetWidth;
    this.annEl.classList.add('anim');
    clearTimeout((this.annEl as unknown as { _t?: number })._t);
    (this.annEl as unknown as { _t?: number })._t = window.setTimeout(() => this.annEl.classList.add('hidden'), 1700);
  }

  resetScore() {
    this.ctKills = 0;
    this.roundTime = 115;
    this.externalScore = null;
    this.setMatchClock(null);
    this.ctScoreEl.textContent = '0';
    this.tScoreEl.textContent = '0';
  }

  /** Online matches: team kill totals and match clock come from the network game. */
  private externalScore: { ct: number; t: number } | null = null;
  setExternalScore(score: { ct: number; t: number } | null, timeLeft?: number) {
    this.externalScore = score;
    if (timeLeft !== undefined) this.roundTime = timeLeft;
    if (score) {
      this.ctScoreEl.textContent = String(score.ct);
      this.tScoreEl.textContent = String(score.t);
    }
  }

  addScoreKill() {
    this.ctKills++;
    this.ctScoreEl.textContent = String(this.ctKills);
  }

  triggerHit(headshot: boolean) {
    this.hitTimer = 0.2;
    this.hitEl.classList.add('show');
    this.hitEl.classList.toggle('hs', headshot);
    if (headshot) this.showToast('HEADSHOT 4x');
  }

  triggerFlash(intensity: number) {
    this.flashAlpha = Math.min(1, this.flashAlpha + intensity);
  }

  showToast(text: string) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this.toastTimer = 1.1;
  }

  private renderRadar(
    px: number,
    pz: number,
    yaw: number,
    colliders: Collider[],
    blips: RadarBlip[],
    scale: number,
    sites: { id: 'A' | 'B'; x: number; z: number }[],
  ) {
    const g = this.radarCtx;
    const W = this.radarCanvas.width;
    const H = this.radarCanvas.height;
    const cx = W / 2;
    const cy = H / 2;

    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath();
    g.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    g.clip();

    // Dark tactical grid background
    g.fillStyle = 'rgba(10, 15, 22, 0.9)';
    g.fillRect(0, 0, W, H);

    g.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cy, cx * 0.55, 0, Math.PI * 2);
    g.stroke();

    // Rotate world around player so player's aim always points UP (-Y on canvas)
    g.save();
    g.translate(cx, cy);
    g.rotate(yaw);

    // 1. Elevated floors, catwalks & stair ramps first
    for (const c of colliders) {
      if (c.radar !== 'floor') continue;
      const w = (c.max.x - c.min.x) * scale;
      const d = (c.max.z - c.min.z) * scale;
      const rx = (c.min.x - px) * scale;
      const rz = (c.min.z - pz) * scale;
      g.fillStyle = 'rgba(54, 72, 92, 0.62)';
      g.fillRect(rx, rz, Math.max(1.5, w), Math.max(1.5, d));
    }

    // 2. Walls & Cover (skip overhead 'ignore' lintels/roofs)
    for (const c of colliders) {
      if (c.radar === 'ignore' || c.radar === 'floor') continue;
      const w = (c.max.x - c.min.x) * scale;
      const d = (c.max.z - c.min.z) * scale;
      const rx = (c.min.x - px) * scale;
      const rz = (c.min.z - pz) * scale;
      g.fillStyle = c.radar === 'cover'
        ? (c.surface === 'wood'
          ? 'rgba(182, 136, 78, 0.85)'
          : c.surface === 'metal'
            ? 'rgba(92, 146, 198, 0.88)'
            : 'rgba(128, 138, 152, 0.85)')
        : 'rgba(72, 88, 108, 0.92)';
      g.fillRect(rx, rz, Math.max(1.5, w), Math.max(1.5, d));
    }

    // 3. Bombsite badges (A / B)
    for (const site of sites) {
      const sx = (site.x - px) * scale;
      const sz = (site.z - pz) * scale;
      g.save();
      g.translate(sx, sz);
      g.rotate(-yaw); // Keep letter upright
      g.fillStyle = site.id === 'A' ? 'rgba(230, 57, 70, 0.9)' : 'rgba(245, 158, 11, 0.9)';
      g.beginPath();
      g.arc(0, 0, 6.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.font = 'bold 8px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(site.id, 0, 0.5);
      g.restore();
    }

    // 4. Teammates (blue) & Spotted Enemies (red)
    for (const b of blips) {
      if (!b.alive) continue;
      const bx = (b.x - px) * scale;
      const bz = (b.z - pz) * scale;
      g.fillStyle = b.team === 'ct' ? '#5eb2ff' : (b.spotted ? '#ff4d4f' : '#f6b94c');
      g.beginPath();
      g.arc(bx, bz, 3.2, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.7)';
      g.lineWidth = 1;
      g.stroke();
    }
    g.restore();

    // Player forward FOV cone & white center dot
    g.fillStyle = 'rgba(255, 255, 255, 0.13)';
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, 34, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52);
    g.closePath();
    g.fill();

    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(cx, cy, 3.4, 0, Math.PI * 2);
    g.fill();

    g.restore();
  }

  private pips = 5;
  /** One alive mark per player on each side. */
  private setPips(n: number) {
    if (n === this.pips) return;
    this.pips = n;
    for (const el of this.root.querySelectorAll('.alive-pips')) el.innerHTML = '<i></i>'.repeat(n);
  }

  update(
    dt: number,
    opts: {
      fps: number;
      hp: number;
      armor: number;
      weaponId: WeaponId;
      slotChoices: Partial<Record<1 | 2 | 3 | 4, WeaponId>>;
      ammo: number;
      reserve: number;
      reloading: boolean;
      scoped: boolean;
      spread: number;
      playerX: number;
      playerZ: number;
      playerYaw: number;
      colliders: Collider[];
      blips: RadarBlip[];
      tAliveCount: number;
      ctAliveCount?: number;
      zoneName?: string;
      radarScale?: number;
      teamSize?: number;
      sites?: { id: 'A' | 'B'; x: number; z: number }[];
      frameTimeMs?: number;
    },
  ) {
    const def = WEAPONS[opts.weaponId];
    const ch = Settings.data.crosshair;

    // Round clock loop
    this.roundTime -= dt;
    if (this.roundTime <= 0) this.roundTime = this.externalScore ? 0 : 115;
    const sec = Math.max(0, Math.ceil(this.roundTime));
    const mm = Math.floor(sec / 60);
    const ss = sec % 60;
    this.timerEl.textContent = `${mm}:${ss < 10 ? '0' : ''}${ss}`;
    if (this.externalScore) {
      this.ctScoreEl.textContent = String(this.externalScore.ct);
      this.tScoreEl.textContent = String(this.externalScore.t);
    } else this.tScoreEl.textContent = '0';

    // Update alive icons based on standing soldiers
    this.setPips(opts.teamSize ?? 5);
    const tPips = this.root.querySelectorAll('.t-pips i');
    tPips.forEach((el, idx) => el.classList.toggle('on', idx < opts.tAliveCount));
    if (opts.ctAliveCount !== undefined) {
      const ctPips = this.root.querySelectorAll('.ct-pips i');
      ctPips.forEach((el, idx) => el.classList.toggle('on', idx < opts.ctAliveCount!));
    }

    // Zone callout + FPS & Frame Time
    if (opts.zoneName) this.zoneEl.textContent = opts.zoneName;
    this.fpsEl.style.display = Settings.data.showFps ? 'inline' : 'none';
    this.fpsEl.textContent = `${opts.fps} FPS · ${(opts.frameTimeMs ?? 16.7).toFixed(1)}ms`;

    // Vitals
    this.hpValEl.textContent = String(opts.hp);
    this.armValEl.textContent = String(opts.armor);

    // Refresh vertical weapon slots & weapon silhouette only when weapon changes
    const slotKey = opts.weaponId + Object.values(opts.slotChoices).join();
    if (this.lastWeaponId !== slotKey) {
      this.lastWeaponId = slotKey;
      this.ammoIconEl.innerHTML = weaponIcon(opts.weaponId);
      this.renderSlots(opts.weaponId, opts.slotChoices);
    }

    // Compact bottom-right ammo readout
    this.ammoNameEl.textContent = opts.reloading ? 'RELOAD' : (def.shortName ?? def.name);
    if (def.melee) {
      this.ammoCurEl.textContent = '—';
      this.ammoResEl.textContent = '';
    } else if (def.grenade) {
      this.ammoCurEl.textContent = String(opts.ammo);
      this.ammoResEl.textContent = '/ 1';
    } else {
      this.ammoCurEl.textContent = String(opts.ammo);
      this.ammoResEl.textContent = `/ ${opts.reserve}`;
    }

    // Radar
    this.renderRadar(
      opts.playerX,
      opts.playerZ,
      opts.playerYaw,
      opts.colliders,
      opts.blips,
      opts.radarScale ?? 1.65,
      opts.sites ?? [],
    );

    // Sniper Scope overlay
    const sniperScope = opts.scoped && !!def.scopeZoom;
    this.scopeEl.classList.toggle('active', sniperScope);
    this.scopeEl.classList.toggle('reddot', sniperScope && def.scopeStyle === 'reddot');
    // Aiming down sights uses the gun's own sight, so the HUD crosshair goes away (also while dead)
    this.chWrap.style.display = opts.scoped || opts.hp <= 0 ? 'none' : 'block';

    // CS2 Crosshair (Static vs Dynamic, RGBA + Alpha, Length, Thickness, Gap, Dot, Outline)
    const dynSpread = ch.style === 'dynamic' ? opts.spread * 380 : 0;
    const finalGap = Math.max(0, Math.round(ch.gap + dynSpread));
    this.chWrap.style.setProperty('--ch-color', getCrosshairColor(ch));
    this.chWrap.style.setProperty('--ch-size', `${ch.length}px`);
    this.chWrap.style.setProperty('--ch-gap', `${finalGap}px`);
    this.chWrap.style.setProperty('--ch-thick', `${ch.thickness}px`);
    this.chWrap.classList.toggle('no-outline', !ch.outline);
    const dot = this.chWrap.querySelector('.ch-dot') as HTMLElement;
    const dotSz = Math.max(2, ch.thickness + 1);
    dot.style.width = `${dotSz}px`;
    dot.style.height = `${dotSz}px`;
    dot.style.left = `${-dotSz / 2}px`;
    dot.style.top = `${-dotSz / 2}px`;
    dot.style.display = ch.dot ? 'block' : 'none';

    if (this.hitTimer > 0) {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0) this.hitEl.classList.remove('show');
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 0.48);
      this.flashEl.style.opacity = String(this.flashAlpha);
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }
  }
}
