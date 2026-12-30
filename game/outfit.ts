import { recolorSlot, type BuiltCharacter, type Look } from '../engine/character';
import { ITEM_BY_ID, type ItemSlot } from './data/items';

/** Desain Wira: rambut hitam acak, headphone putih, hoodie oranye, jogger hitam, high-top kuning, ransel hitam */
export const WIRA_LOOK: Look = {
  skin: '#eec39a', hair: '#1d1a22', hairStyle: 'shaggy', top: '#ee6a24', topStyle: 'hoodie', trim: '#f1ece0',
  bottom: '#29282d', shoes: '#ffc01e', shoeStyle: 'hightop', cuffs: true, headphones: '#ecebe6',
  face: { iris: '#33221b', calm: true },
};

export const HAT_VARIANTS = ['cap', 'beanie', 'bucket', 'straw', 'captain', 'chef', 'beret', 'headband', 'police', 'sunhat', 'songkok', 'crown', 'cat', 'halo'] as const;
export const BAG_VARIANTS = ['messenger', 'backpack', 'cape', 'wings'] as const;

/** Tampilkan / sembunyikan bagian tambahan (topi, tas, paket) lewat skala tulangnya. */
export function setPart(ch: BuiltCharacter, name: string, on: boolean): void {
  ch.bones[name]?.scale.setScalar(on ? 1 : 0.0001);
}

/** Pakaikan perlengkapan ke model Wira (dipakai di dunia game & pratinjau lemari). */
export function dressWira(ch: BuiltCharacter, equipped: Record<ItemSlot, string>): void {
  const jacket = ITEM_BY_ID[equipped.jacket], hat = ITEM_BY_ID[equipped.hat], bag = ITEM_BY_ID[equipped.bag], shoes = ITEM_BY_ID[equipped.shoes];
  recolorSlot(ch, 'top', jacket.color);
  recolorSlot(ch, 'trim', jacket.trim ?? '#ffffff');
  recolorSlot(ch, 'bottom', jacket.bottom ?? WIRA_LOOK.bottom);
  recolorSlot(ch, 'shoes', shoes.color);
  recolorSlot(ch, 'hat', hat.color);
  recolorSlot(ch, 'bag', bag.color);
  for (const v of HAT_VARIANTS) setPart(ch, 'hat_' + v, hat.variant === v);
  setPart(ch, 'phones', hat.variant === 'none' || hat.variant === 'cat');
  // rambut mengembang ditekan supaya tidak menembus topi
  ch.bones.puff?.scale.setScalar(['none', 'cat', 'halo', 'crown', 'headband'].includes(hat.variant ?? 'none') ? 1 : 0.83);
  for (const v of BAG_VARIANTS) setPart(ch, 'bag_' + v, bag.variant === v);
}
