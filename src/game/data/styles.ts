import { DEFAULT_EQUIP, ITEM_BY_ID, type ItemSlot } from './items';
import { MISSIONS } from './missions';

/** Gaya lengkap: satu paket jaket + topi + tas + sepatu. */
export interface Style { id: string; name: string; nameId: string; equip: Record<ItemSlot, string> }

const style = (id: string, name: string, nameId: string, equip: Partial<Style['equip']>): Style => ({ id, name, nameId, equip: { ...DEFAULT_EQUIP, ...equip } });

export const STYLES: Style[] = [
  // gratis
  style('classic', 'Classic Wira', 'Wira klasik', {}),
  style('ocean', 'Ocean Rider', 'Penjelajah laut', { jacket: 'jacket_ocean', shoes: 'shoes_sky' }),
  style('berry', 'Berry Pop', 'Merah beri', { jacket: 'jacket_berry', shoes: 'shoes_night' }),
  style('mint', 'Fresh Mint', 'Hijau segar', { jacket: 'jacket_mint' }),
  // terkunci: harga = jumlah harga item yang belum dimiliki, dan baru bisa dibeli setelah semua misi tamat
  style('chef', 'Little Chef', 'Koki cilik', { jacket: 'jacket_chef', hat: 'hat_chef', shoes: 'shoes_night' }),
  style('painter', 'City Painter', 'Pelukis kota', { jacket: 'jacket_painter', hat: 'hat_beret', shoes: 'shoes_night' }),
  style('ninja', 'Night Ninja', 'Ninja malam', { jacket: 'jacket_ninja', hat: 'hat_headband', shoes: 'shoes_night' }),
  style('guard', 'City Guard', 'Penjaga kota', { jacket: 'jacket_guard', hat: 'hat_guard', shoes: 'shoes_night' }),
  style('cat', 'Kitty Cat', 'Si kucing', { jacket: 'jacket_cat', hat: 'hat_cat', shoes: 'shoes_sky' }),
  style('koko', 'Neat Santri', 'Santri rapi', { jacket: 'jacket_koko', hat: 'hat_songkok', bag: 'bag_brown', shoes: 'shoes_night' }),
  style('beach', 'Beach Day', 'Hari di pantai', { jacket: 'jacket_beach', hat: 'hat_sunhat', shoes: 'shoes_white' }),
  style('hero', 'Super Courier', 'Kurir super', { jacket: 'jacket_hero', bag: 'bag_cape_red' }),
  style('angel', 'Sky Angel', 'Malaikat langit', { jacket: 'jacket_angel', hat: 'hat_halo', bag: 'bag_wings', shoes: 'shoes_sky' }),
  style('royal', 'Royal Courier', 'Kurir kerajaan', { jacket: 'jacket_royal', hat: 'hat_crown', bag: 'bag_cape_royal' }),
];

const missing = (owned: string[], s: Style) => Object.values(s.equip).filter((id) => !owned.includes(id));

/** koin yang masih dibutuhkan untuk membuka gaya; 0 = sudah dimiliki */
export const styleCost = (owned: string[], s: Style): number => missing(owned, s).reduce((n, id) => n + ITEM_BY_ID[id].price, 0);

/** jumlah misi yang belum tamat; gaya berbayar baru bisa dibeli setelah ini 0 */
export const missionsLeft = (missions: Record<string, { done: boolean }>): number => MISSIONS.filter((m) => !missions[m.id]?.done).length;

export const wornStyle = (equipped: Record<ItemSlot, string>): Style | undefined =>
  STYLES.find((s) => (Object.keys(s.equip) as ItemSlot[]).every((k) => s.equip[k] === equipped[k]));

/** Beli item yang belum dimiliki lalu pakai gaya itu. Mengembalikan false bila koin kurang atau misi belum tamat semua. */
export function wearStyle(state: { coins: number; owned: string[]; equipped: Record<ItemSlot, string>; missions: Record<string, { done: boolean }> }, s: Style): boolean {
  const cost = styleCost(state.owned, s);
  if (state.coins < cost || (cost && missionsLeft(state.missions))) return false;
  state.coins -= cost;
  state.owned.push(...missing(state.owned, s));
  state.equipped = { ...s.equip };
  return true;
}
