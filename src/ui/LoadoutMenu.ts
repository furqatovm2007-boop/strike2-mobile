import { AudioEngine } from '../audio/AudioEngine';
import { WEAPONS, WEAPON_LIST, weaponCategory, type WeaponCategory, type WeaponId } from '../weapons/WeaponDefs';
import { weaponIcon } from './Hud';

export interface Loadout {
  primary: WeaponId;
  secondary: WeaponId;
}

const PRIMARY_TABS: { cat: WeaponCategory; label: string }[] = [
  { cat: 'rifle', label: 'RIFLES' },
  { cat: 'smg', label: 'SMGs' },
  { cat: 'shotgun', label: 'SHOTGUNS' },
  { cat: 'lmg', label: 'MACHINE GUNS' },
  { cat: 'sniper', label: 'SNIPERS' },
];

/** Bar values 0..1 for the stat strips. */
function stats(id: WeaponId) {
  const d = WEAPONS[id];
  const dmg = d.damage * (d.pellets ?? 1);
  return [
    { k: 'DMG', v: Math.min(1, dmg / 160) },
    { k: 'RATE', v: Math.min(1, d.rpm / 900) },
    { k: 'ACC', v: Math.max(0.05, 1 - (d.pellets ? 0.85 : d.baseSpread / 0.009)) },
    { k: 'MOB', v: Math.min(1, Math.max(0, (d.moveSpeed - 0.75) / 0.27)) },
  ];
}

/**
 * Loadout picker: one primary (rifle / SMG / shotgun / sniper) + one pistol.
 * Knife, Zeus and the three grenades are always carried.
 */
export class LoadoutMenu {
  readonly root: HTMLDivElement;
  private tab: WeaponCategory | 'pistol' = 'rifle';
  private value: Loadout;
  private onDone: ((l: Loadout) => void) | null = null;

  constructor(parent: HTMLElement, initial: Loadout) {
    this.value = { ...initial };
    this.root = document.createElement('div');
    this.root.className = 'loadout-menu hidden';
    parent.appendChild(this.root);
    this.root.addEventListener('click', e => {
      const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!el) return;
      AudioEngine.unlock();
      AudioEngine.playUiClick();
      const act = el.dataset.act!;
      if (act === 'tab') this.tab = el.dataset.cat as WeaponCategory;
      else if (act === 'pick') {
        const id = el.dataset.id as WeaponId;
        if (weaponCategory(id) === 'pistol') this.value.secondary = id;
        else this.value.primary = id;
      } else if (act === 'slot') this.tab = el.dataset.slot === 'secondary' ? 'pistol' : weaponCategory(this.value.primary);
      else if (act === 'done') { this.hide(); this.onDone?.({ ...this.value }); return; }
      this.render();
    });
  }

  open(current: Loadout, onDone: (l: Loadout) => void) {
    this.value = { ...current };
    this.tab = weaponCategory(current.primary);
    this.onDone = onDone;
    this.render();
    this.root.classList.remove('hidden');
  }

  hide() { this.root.classList.add('hidden'); }

  private render() {
    const tabs = [...PRIMARY_TABS, { cat: 'pistol' as WeaponCategory, label: 'PISTOLS' }];
    const list = WEAPON_LIST.filter(id => weaponCategory(id) === this.tab && id !== 'zeus');
    const chosen = this.tab === 'pistol' ? this.value.secondary : this.value.primary;
    const slotCard = (slot: 'primary' | 'secondary') => {
      const id = this.value[slot];
      const on = (slot === 'secondary') === (this.tab === 'pistol');
      return `<button type="button" class="lo-slot ${on ? 'active' : ''}" data-act="slot" data-slot="${slot}">
        <span class="lo-slot-k">${slot === 'primary' ? 'PRIMARY' : 'PISTOL'}</span>
        <span class="lo-slot-ico">${weaponIcon(id)}</span>
        <span class="lo-slot-n">${WEAPONS[id].name}</span>
      </button>`;
    };
    this.root.innerHTML = `
      <div class="lo-card">
        <div class="lo-head">
          <div class="lo-title">LOADOUT</div>
          <div class="lo-slots">${slotCard('primary')}${slotCard('secondary')}</div>
          <button type="button" class="lo-done" data-act="done">✓ DONE</button>
        </div>
        <div class="lo-tabs">${tabs.map(t => `<button type="button" class="lo-tab ${t.cat === this.tab ? 'active' : ''}" data-act="tab" data-cat="${t.cat}">${t.label}</button>`).join('')}</div>
        <div class="lo-grid">${list.map(id => {
          const d = WEAPONS[id];
          return `<button type="button" class="lo-item ${id === chosen ? 'active' : ''}" data-act="pick" data-id="${id}">
            <span class="lo-ico">${weaponIcon(id)}</span>
            <span class="lo-name">${d.name}</span>
            <span class="lo-price">$${d.price}</span>
            <span class="lo-stats">${stats(id).map(s => `<span class="lo-stat"><i>${s.k}</i><b style="width:${Math.round(s.v * 100)}%"></b></span>`).join('')}</span>
          </button>`;
        }).join('')}</div>
        <div class="lo-foot">Always carried: Knife · Zeus x27 · HE · Flashbang · Smoke</div>
      </div>`;
  }
}
