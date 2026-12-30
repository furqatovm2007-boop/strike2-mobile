import { AudioEngine } from '../audio/AudioEngine';
import { ARMOR_PRICE, BUY_TIME, type Economy } from '../game/Economy';
import { WEAPONS, WEAPON_LIST, weaponCategory, type WeaponId } from '../weapons/WeaponDefs';
import { ICONS } from '../controls/Icons';
import { weaponIcon } from './Hud';

type Tab = 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'gear';
const TABS: { id: Tab; label: string }[] = [
  { id: 'pistol', label: 'PISTOLS' },
  { id: 'smg', label: 'SMG' },
  { id: 'rifle', label: 'RIFLES' },
  { id: 'shotgun', label: 'HEAVY' },
  { id: 'sniper', label: 'SNIPERS' },
  { id: 'gear', label: 'GEAR' },
];
const GEAR: (WeaponId | 'armor')[] = ['armor', 'frag', 'flash', 'smoke', 'zeus'];
const ARMOR_SVG = '<svg viewBox="0 0 64 24" fill="currentColor"><path d="M32 2l10 4v7c0 5-4 8.5-10 10-6-1.5-10-5-10-10V6z" opacity="0.9"/></svg>';

/**
 * Buy panel. At every spawn a BUY button appears at the bottom of the screen for the 15 s buy
 * time; tapping it (or B) opens and closes the panel. The panel never opens by itself.
 */
export class BuyMenu {
  readonly root: HTMLDivElement;
  readonly button: HTMLButtonElement;
  private tab: Tab = 'rifle';
  private open = false;
  private lastSec = -1;

  onBought: ((id: WeaponId | 'armor') => void) | null = null;
  /** Desktop: release the mouse so the panel can be clicked. */
  onOpen: (() => void) | null = null;

  constructor(parent: HTMLElement, private eco: Economy, private favorites: () => WeaponId[]) {
    this.root = document.createElement('div');
    this.root.className = 'buy-menu hidden';
    parent.appendChild(this.root);
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'buy-open-btn hidden';
    parent.appendChild(this.button);
    this.button.addEventListener('pointerdown', e => { e.stopPropagation(); this.toggle(); });

    this.root.addEventListener('pointerdown', e => e.stopPropagation());
    this.root.addEventListener('click', e => {
      const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!el) return;
      const act = el.dataset.act!;
      if (act === 'tab') { this.tab = el.dataset.tab as Tab; AudioEngine.playUiClick(); this.render(); }
      else if (act === 'close') { AudioEngine.playUiClick(); this.hide(); }
      else if (act === 'buy') this.purchase(el.dataset.id as WeaponId | 'armor');
      else if (act === 'quick') {
        for (const id of [...this.favorites(), 'armor' as const]) if (this.eco.canBuy(id)) this.purchase(id, true);
        this.render();
      }
    });
    window.addEventListener('keydown', e => {
      if (e.code === 'KeyB' && this.eco.buyTime > 0 && !this.button.classList.contains('hidden')) this.toggle();
    });
  }

  get isOpen() { return this.open; }

  private purchase(id: WeaponId | 'armor', quiet = false) {
    if (this.eco.buy(id)) {
      AudioEngine.playUiClick();
      this.onBought?.(id);
    }
    if (!quiet) this.render();
  }

  show() {
    if (this.eco.buyTime <= 0) return;
    this.open = true;
    this.root.classList.remove('hidden');
    this.onOpen?.();
    this.render();
  }

  hide() {
    this.open = false;
    this.root.classList.add('hidden');
  }

  toggle() { if (this.open) this.hide(); else this.show(); }

  /** Called at spawn: buy time starts and the panel pops up. */
  /** Maps with guns on the floor and duels have no shop. */
  closed = false;

  startBuyTime() {
    if (this.closed) { this.stop(); return; }
    this.eco.openBuyTime();
    // Start on the tab of the favourite primary so one tap buys it
    const fav = this.favorites()[0];
    if (fav) { const c = weaponCategory(fav); this.tab = (c === 'melee' || c === 'grenade') ? 'rifle' : c === 'lmg' ? 'shotgun' : c as Tab; }
    this.hide();
  }

  /** Ends buy time immediately (match over, leaving to menu). */
  stop() {
    this.eco.buyTime = 0;
    this.hide();
    this.button.classList.add('hidden');
  }

  update(dt: number, visible: boolean) {
    if (this.eco.buyTime > 0) {
      this.eco.buyTime = Math.max(0, this.eco.buyTime - dt);
      if (this.eco.buyTime === 0) this.hide();
    }
    const showBtn = visible && this.eco.buyTime > 0;
    this.button.classList.toggle('hidden', !showBtn);
    const sec = Math.ceil(this.eco.buyTime);
    if (sec !== this.lastSec) {
      this.lastSec = sec;
      this.button.innerHTML = `${ICONS.buy}<span class="bob-l">BUY</span><span class="bob-t">${sec}s</span>`;
      if (this.open) {
        const t = this.root.querySelector('.bm-time b');
        const bar = this.root.querySelector('.bm-bar i') as HTMLElement | null;
        if (t) t.textContent = `${sec}s`;
        if (bar) bar.style.width = `${(this.eco.buyTime / BUY_TIME) * 100}%`;
      }
    }
    if (!visible && this.open) this.hide();
    this.button.classList.toggle('active', this.open);
  }

  private item(id: WeaponId | 'armor') {
    const owned = this.eco.owns(id);
    const can = this.eco.canBuy(id);
    const price = id === 'armor' ? ARMOR_PRICE : WEAPONS[id].price;
    const name = id === 'armor' ? 'KEVLAR + HELMET' : WEAPONS[id].name.toUpperCase();
    const icon = id === 'armor' ? ARMOR_SVG : weaponIcon(id);
    const fav = id !== 'armor' && this.favorites().includes(id);
    return `<button type="button" class="bm-item ${owned ? 'owned' : can ? '' : 'poor'}" data-act="buy" data-id="${id}">
      <span class="bm-ico">${icon}</span>
      <span class="bm-name">${fav ? '★ ' : ''}${name}</span>
      <span class="bm-price">${owned ? 'OWNED' : `$${price}`}</span>
    </button>`;
  }

  render() {
    const list: (WeaponId | 'armor')[] = this.tab === 'gear'
      ? GEAR
      : WEAPON_LIST.filter(w => w !== 'zeus' && (weaponCategory(w) === this.tab || (this.tab === 'shotgun' && weaponCategory(w) === 'lmg'))).sort((a, b) => WEAPONS[a].price - WEAPONS[b].price);
    const sec = Math.ceil(this.eco.buyTime);
    this.root.innerHTML = `
      <div class="bm-card">
        <div class="bm-head">
          <div class="bm-title">${ICONS.buy}<span>BUY MENU</span></div>
          <div class="bm-money">$${this.eco.money}</div>
          <div class="bm-time">BUY TIME <b>${sec}s</b><span class="bm-bar"><i style="width:${(this.eco.buyTime / BUY_TIME) * 100}%"></i></span></div>
          <button type="button" class="bm-close" data-act="close">✕</button>
        </div>
        <div class="bm-body">
          <nav class="bm-tabs">${TABS.map(t => `<button type="button" class="bm-tab ${t.id === this.tab ? 'active' : ''}" data-act="tab" data-tab="${t.id}">${t.label}</button>`).join('')}
            <button type="button" class="bm-tab bm-quick" data-act="quick">★ LOADOUT</button>
          </nav>
          <div class="bm-grid">${list.map(id => this.item(id)).join('')}</div>
        </div>
      </div>`;
  }
}
