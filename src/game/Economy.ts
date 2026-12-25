import { WEAPONS, weaponCategory, type WeaponId } from '../weapons/WeaponDefs';

export const START_MONEY = 4000;
export const MAX_MONEY = 16000;
export const KILL_REWARD = 300;
export const BUY_TIME = 15;
export const ARMOR_PRICE = 1000;
const NADES: WeaponId[] = ['frag', 'flash', 'smoke', 'zeus'];

/**
 * CS-style money and inventory for one match. Everyone spawns with a knife and the pistol
 * from their loadout; everything else is bought during the 15 s buy time after a spawn.
 */
export class Economy {
  money = START_MONEY;
  primary: WeaponId | null = null;
  secondary: WeaponId = 'glock';
  nades = new Set<WeaponId>();
  armor = 0;
  /** Seconds of buy time left (0 = closed). */
  buyTime = 0;

  reset(pistol: WeaponId) {
    this.money = START_MONEY;
    this.primary = null;
    this.secondary = pistol;
    this.nades.clear();
    this.armor = 0;
  }

  /** After a death: weapons are lost, money is kept. */
  loseGear(pistol: WeaponId) {
    this.primary = null;
    this.secondary = pistol;
    this.nades.clear();
    this.armor = 0;
  }

  openBuyTime() { this.buyTime = BUY_TIME; }

  addMoney(n: number) { this.money = Math.min(MAX_MONEY, this.money + n); }

  owns(id: WeaponId | 'armor') {
    if (id === 'armor') return this.armor > 0;
    return this.primary === id || this.secondary === id || this.nades.has(id);
  }

  canBuy(id: WeaponId | 'armor') {
    if (this.buyTime <= 0 || this.owns(id)) return false;
    return this.money >= (id === 'armor' ? ARMOR_PRICE : WEAPONS[id].price);
  }

  /** Returns true when bought. */
  buy(id: WeaponId | 'armor') {
    if (!this.canBuy(id)) return false;
    if (id === 'armor') {
      this.money -= ARMOR_PRICE;
      this.armor = 100;
      return true;
    }
    this.money -= WEAPONS[id].price;
    const cat = weaponCategory(id);
    if (NADES.includes(id)) this.nades.add(id);
    else if (cat === 'pistol') this.secondary = id;
    else this.primary = id;
    return true;
  }

  /** Inventory list in viewmodel order. */
  inventory(): WeaponId[] {
    const list: WeaponId[] = [];
    if (this.primary) list.push(this.primary);
    list.push(this.secondary, 'knife');
    for (const n of NADES) if (this.nades.has(n)) list.push(n);
    return list;
  }
}
