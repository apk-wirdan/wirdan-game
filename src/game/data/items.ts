export type ItemSlot = 'jacket' | 'hat' | 'bag' | 'shoes';

export interface Item {
  id: string;
  slot: ItemSlot;
  name: string;
  color: string;
  /** varian model: untuk topi & tas */
  variant?: string;
  /** harga koin (0 = hanya hadiah misi) */
  price: number;
  trim?: string;
}

export const ITEMS: Item[] = [
  { id: 'jacket_hoodie', slot: 'jacket', name: 'Orange Hoodie', color: '#d9562b', trim: '#f1ece0', price: 0 },
  { id: 'jacket_mustard', slot: 'jacket', name: 'Mustard Hoodie', color: '#e9a23b', trim: '#fdf0d5', price: 30 },
  { id: 'jacket_blue', slot: 'jacket', name: 'Sky Blue Jacket', color: '#4ea8de', trim: '#ffffff', price: 60 },
  { id: 'jacket_green', slot: 'jacket', name: 'Forest Jacket', color: '#2d6a4f', trim: '#d8f3dc', price: 60 },
  { id: 'jacket_navy', slot: 'jacket', name: 'Navy Bomber', color: '#22325c', trim: '#e9c46a', price: 80 },
  { id: 'jacket_batik', slot: 'jacket', name: 'Batik Brown', color: '#8b5e34', trim: '#f2cc8f', price: 100 },
  { id: 'jacket_pink', slot: 'jacket', name: 'Sakura Jacket', color: '#f497b6', trim: '#ffffff', price: 80 },
  { id: 'jacket_teal', slot: 'jacket', name: 'Kampung Teal', color: '#2a9d8f', trim: '#fdf6e3', price: 90 },
  { id: 'jacket_cloud', slot: 'jacket', name: 'Cloud Nine Jacket', color: '#bde0fe', trim: '#ffffff', price: 90 },
  { id: 'jacket_rainbow', slot: 'jacket', name: 'Funfair Star', color: '#9b5de5', trim: '#ffd60a', price: 0 },
  { id: 'jacket_sport', slot: 'jacket', name: 'PE Tracksuit', color: '#1d4e89', trim: '#ffffff', price: 0 },
  { id: 'jacket_gold', slot: 'jacket', name: 'Golden Courier', color: '#f4c430', trim: '#7a4f01', price: 0 },
  { id: 'hat_none', slot: 'hat', name: 'No Hat', color: '#000', variant: 'none', price: 0 },
  { id: 'hat_cap_yellow', slot: 'hat', name: 'Yellow Cap', color: '#ffd60a', variant: 'cap', price: 40 },
  { id: 'hat_cap_red', slot: 'hat', name: 'Red Cap', color: '#d62828', variant: 'cap', price: 40 },
  { id: 'hat_cap_pink', slot: 'hat', name: 'Pink Cap', color: '#f15bb5', variant: 'cap', price: 40 },
  { id: 'hat_beanie_navy', slot: 'hat', name: 'Night Guard Beanie', color: '#3d405b', variant: 'beanie', price: 50 },
  { id: 'hat_bucket', slot: 'hat', name: 'Bucket Hat', color: '#a3b18a', variant: 'bucket', price: 50 },
  { id: 'hat_beanie', slot: 'hat', name: 'Cozy Beanie', color: '#e76f51', variant: 'beanie', price: 50 },
  { id: 'hat_straw', slot: 'hat', name: 'Caping (Straw Hat)', color: '#e9c46a', variant: 'straw', price: 70 },
  { id: 'hat_captain', slot: 'hat', name: 'Captain Hat', color: '#ffffff', variant: 'captain', price: 0 },
  { id: 'hat_conductor', slot: 'hat', name: 'Conductor Hat', color: '#1d3557', variant: 'captain', price: 0 },
  { id: 'bag_black', slot: 'bag', name: 'Black Backpack', color: '#2f3136', variant: 'backpack', price: 0 },
  { id: 'bag_brown', slot: 'bag', name: 'Messenger Bag', color: '#8a5a3c', variant: 'messenger', price: 30 },
  { id: 'bag_green', slot: 'bag', name: 'Green Messenger', color: '#40916c', variant: 'messenger', price: 50 },
  { id: 'bag_orange', slot: 'bag', name: 'Orange Messenger', color: '#f4a261', variant: 'messenger', price: 50 },
  { id: 'bag_backpack', slot: 'bag', name: 'Red Backpack', color: '#c1121f', variant: 'backpack', price: 70 },
  { id: 'bag_backpack_blue', slot: 'bag', name: 'Blue Backpack', color: '#1d4e89', variant: 'backpack', price: 70 },
  { id: 'shoes_hightop', slot: 'shoes', name: 'Yellow High-tops', color: '#e9b824', price: 0 },
  { id: 'shoes_white', slot: 'shoes', name: 'White High-tops', color: '#f1ece0', price: 30 },
  { id: 'shoes_blue', slot: 'shoes', name: 'Blue Sneakers', color: '#3a86ff', price: 40 },
  { id: 'shoes_red', slot: 'shoes', name: 'Red Sneakers', color: '#e63946', price: 40 },
  { id: 'shoes_green', slot: 'shoes', name: 'Green Sneakers', color: '#52b788', price: 40 },
  { id: 'shoes_purple', slot: 'shoes', name: 'Purple Sneakers', color: '#9b5de5', price: 50 },
  { id: 'shoes_boots', slot: 'shoes', name: 'Harbor Boots', color: '#3b2f2f', price: 60 },
];

export const ITEM_BY_ID: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export const DEFAULT_EQUIP: Record<ItemSlot, string> = {
  jacket: 'jacket_hoodie', hat: 'hat_none', bag: 'bag_black', shoes: 'shoes_hightop',
};
