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
  /** warna celana (hanya jaket; bawaan hitam) */
  bottom?: string;
  /** gratis untuk semua pemain sejak awal */
  starter?: boolean;
}

export const ITEMS: Item[] = [
  { id: 'jacket_hoodie', slot: 'jacket', name: 'Orange Hoodie', color: '#ee6a24', trim: '#f1ece0', price: 0 },
  { id: 'jacket_mustard', slot: 'jacket', name: 'Mustard Hoodie', color: '#e9a23b', trim: '#fdf0d5', price: 100 },
  { id: 'jacket_blue', slot: 'jacket', name: 'Sky Blue Jacket', color: '#4ea8de', trim: '#ffffff', price: 180 },
  { id: 'jacket_green', slot: 'jacket', name: 'Forest Jacket', color: '#2d6a4f', trim: '#d8f3dc', price: 180 },
  { id: 'jacket_navy', slot: 'jacket', name: 'Navy Bomber', color: '#22325c', trim: '#e9c46a', price: 240 },
  { id: 'jacket_batik', slot: 'jacket', name: 'Batik Brown', color: '#8b5e34', trim: '#f2cc8f', price: 300 },
  { id: 'jacket_pink', slot: 'jacket', name: 'Sakura Jacket', color: '#f497b6', trim: '#ffffff', price: 240 },
  { id: 'jacket_teal', slot: 'jacket', name: 'Kampung Teal', color: '#2a9d8f', trim: '#fdf6e3', price: 270 },
  { id: 'jacket_cloud', slot: 'jacket', name: 'Cloud Nine Jacket', color: '#bde0fe', trim: '#ffffff', price: 270 },
  { id: 'jacket_rainbow', slot: 'jacket', name: 'Funfair Star', color: '#9b5de5', trim: '#ffd60a', price: 0 },
  { id: 'jacket_sport', slot: 'jacket', name: 'PE Tracksuit', color: '#1d4e89', trim: '#ffffff', price: 0 },
  { id: 'jacket_gold', slot: 'jacket', name: 'Golden Courier', color: '#f4c430', trim: '#7a4f01', price: 0 },
  // hadiah misi Kebun Binatang, Taman Bunga & Kereta Gantung
  { id: 'jacket_safari', slot: 'jacket', name: 'Safari Shirt', color: '#c2a878', trim: '#5e503f', bottom: '#6b5b45', price: 0 },
  { id: 'jacket_garden', slot: 'jacket', name: 'Garden Overall', color: '#52b788', trim: '#ff8fab', bottom: '#40688a', price: 0 },
  { id: 'jacket_sky', slot: 'jacket', name: 'Sky Pilot Jacket', color: '#7b5ea7', trim: '#ffd166', bottom: '#2b2f3a', price: 0 },
  // hadiah misi Trowongan Bawah Tanah
  { id: 'jacket_lantern', slot: 'jacket', name: 'Lantern Keeper Coat', color: '#3b2f4a', trim: '#ffb347', bottom: '#1f1b24', price: 0 },
  { id: 'jacket_detective', slot: 'jacket', name: 'Detective Coat', color: '#a8845a', trim: '#5a3e26', bottom: '#3b3430', price: 0 },
  // hadiah misi di dalam gedung kantor
  { id: 'jacket_office', slot: 'jacket', name: 'Office Blazer', color: '#2f3e5c', trim: '#ffffff', bottom: '#4a5168', price: 0 },
  { id: 'jacket_hotel', slot: 'jacket', name: 'Grand Hotel Uniform', color: '#9d0208', trim: '#ffd166', bottom: '#1f1b24', price: 0 },
  // hadiah misi Sea World
  { id: 'jacket_diver', slot: 'jacket', name: 'Diver Suit', color: '#1f2b3a', trim: '#48cae4', bottom: '#1f2b3a', price: 0 },
  { id: 'jacket_snow', slot: 'jacket', name: 'Ski Jacket', color: '#f4722b', trim: '#ffffff', bottom: '#1d3557', price: 0 },
  { id: 'jacket_seaworld', slot: 'jacket', name: 'Pearl Coat', color: '#e8f4f8', trim: '#0f8fb8', bottom: '#0f6f94', price: 0 },
  // pilihan awal gratis
  { id: 'jacket_ocean', slot: 'jacket', name: 'Ocean Hoodie', color: '#2b7fb8', trim: '#ffffff', bottom: '#2b3a55', price: 0, starter: true },
  { id: 'jacket_berry', slot: 'jacket', name: 'Berry Hoodie', color: '#b5446e', trim: '#ffe5ec', bottom: '#3a2e4a', price: 0, starter: true },
  { id: 'jacket_mint', slot: 'jacket', name: 'Mint Hoodie', color: '#74c69d', trim: '#ffffff', bottom: '#5c4a3a', price: 0, starter: true },
  // gaya terkunci: dibuka dengan koin
  { id: 'jacket_koko', slot: 'jacket', name: 'Baju Koko', color: '#f4f1e8', trim: '#2d6a4f', bottom: '#2d6a4f', price: 550 },
  { id: 'jacket_beach', slot: 'jacket', name: 'Beach Shirt', color: '#2ec4b6', trim: '#ffbf69', bottom: '#e0c48f', price: 550 },
  { id: 'jacket_chef', slot: 'jacket', name: 'Chef Coat', color: '#fafafa', trim: '#c1121f', bottom: '#5c6370', price: 600 },
  { id: 'jacket_painter', slot: 'jacket', name: 'Painter Smock', color: '#577590', trim: '#f9c74f', bottom: '#b08968', price: 600 },
  { id: 'jacket_guard', slot: 'jacket', name: 'City Guard Uniform', color: '#5b7db1', trim: '#ffd60a', bottom: '#1b263b', price: 600 },
  { id: 'jacket_cat', slot: 'jacket', name: 'Kitty Hoodie', color: '#ffc8dd', trim: '#ffffff', bottom: '#8d99ae', price: 600 },
  { id: 'jacket_ninja', slot: 'jacket', name: 'Ninja Suit', color: '#2b2d42', trim: '#ef233c', bottom: '#1a1b26', price: 650 },
  { id: 'jacket_hero', slot: 'jacket', name: 'Hero Suit', color: '#1f5fd0', trim: '#ffd60a', bottom: '#1f5fd0', price: 650 },
  { id: 'jacket_angel', slot: 'jacket', name: 'Cloud Robe', color: '#ffffff', trim: '#ffd60a', bottom: '#e8eef7', price: 600 },
  { id: 'jacket_royal', slot: 'jacket', name: 'Royal Coat', color: '#6a2fa0', trim: '#ffd60a', bottom: '#f1ece0', price: 650 },
  { id: 'hat_snow', slot: 'hat', name: 'Snowflake Beanie', color: '#4ea8de', variant: 'beanie', price: 0 },
  { id: 'hat_yeti', slot: 'hat', name: 'Mountain Crown', color: '#cfeaf5', variant: 'crown', price: 0 },
  { id: 'hat_none', slot: 'hat', name: 'No Hat', color: '#000', variant: 'none', price: 0 },
  { id: 'hat_cap_yellow', slot: 'hat', name: 'Yellow Cap', color: '#ffd60a', variant: 'cap', price: 120 },
  { id: 'hat_cap_red', slot: 'hat', name: 'Red Cap', color: '#d62828', variant: 'cap', price: 120 },
  { id: 'hat_cap_pink', slot: 'hat', name: 'Pink Cap', color: '#f15bb5', variant: 'cap', price: 120 },
  { id: 'hat_beanie_navy', slot: 'hat', name: 'Night Guard Beanie', color: '#3d405b', variant: 'beanie', price: 150 },
  { id: 'hat_bucket', slot: 'hat', name: 'Bucket Hat', color: '#a3b18a', variant: 'bucket', price: 150 },
  { id: 'hat_beanie', slot: 'hat', name: 'Cozy Beanie', color: '#e76f51', variant: 'beanie', price: 150 },
  { id: 'hat_straw', slot: 'hat', name: 'Caping (Straw Hat)', color: '#e9c46a', variant: 'straw', price: 210 },
  { id: 'hat_captain', slot: 'hat', name: 'Captain Hat', color: '#ffffff', variant: 'captain', price: 0 },
  { id: 'hat_conductor', slot: 'hat', name: 'Conductor Hat', color: '#1d3557', variant: 'captain', price: 0 },
  { id: 'hat_ranger', slot: 'hat', name: 'Zookeeper Hat', color: '#7d8f5b', variant: 'bucket', price: 0 },
  { id: 'hat_flower', slot: 'hat', name: 'Daisy Sun Hat', color: '#ff8fab', variant: 'sunhat', price: 0 },
  { id: 'hat_sailor', slot: 'hat', name: 'Boatman Cap', color: '#1d4e89', variant: 'cap', price: 0 },
  { id: 'hat_explorer', slot: 'hat', name: 'Explorer Hat', color: '#8a6d4b', variant: 'bucket', price: 0 },
  { id: 'hat_detective', slot: 'hat', name: 'Detective Hat', color: '#6f5a41', variant: 'bucket', price: 0 },
  { id: 'hat_barista', slot: 'hat', name: 'Barista Beanie', color: '#6b4226', variant: 'beanie', price: 0 },
  { id: 'hat_seaworld', slot: 'hat', name: 'Sea World Cap', color: '#0f8fb8', variant: 'cap', price: 0 },
  { id: 'hat_diver', slot: 'hat', name: 'Diver Headband', color: '#48cae4', variant: 'headband', price: 0 },
  { id: 'hat_songkok', slot: 'hat', name: 'Songkok (Peci)', color: '#1f1f27', variant: 'songkok', price: 200 },
  { id: 'hat_sunhat', slot: 'hat', name: 'Sun Hat', color: '#f6e2a8', variant: 'sunhat', price: 200 },
  { id: 'hat_chef', slot: 'hat', name: 'Chef Hat', color: '#ffffff', variant: 'chef', price: 250 },
  { id: 'hat_beret', slot: 'hat', name: 'Red Beret', color: '#c1121f', variant: 'beret', price: 250 },
  { id: 'hat_headband', slot: 'hat', name: 'Ninja Headband', color: '#ef233c', variant: 'headband', price: 300 },
  { id: 'hat_guard', slot: 'hat', name: 'City Guard Cap', color: '#1b263b', variant: 'police', price: 300 },
  { id: 'hat_cat', slot: 'hat', name: 'Cat Ears', color: '#1d1a22', variant: 'cat', price: 300 },
  { id: 'hat_halo', slot: 'hat', name: 'Halo', color: '#ffd60a', variant: 'halo', price: 250 },
  { id: 'hat_crown', slot: 'hat', name: 'Golden Crown', color: '#ffc300', variant: 'crown', price: 400 },
  { id: 'bag_black', slot: 'bag', name: 'Black Backpack', color: '#353134', variant: 'backpack', price: 0 },
  { id: 'bag_brown', slot: 'bag', name: 'Messenger Bag', color: '#8a5a3c', variant: 'messenger', price: 100 },
  { id: 'bag_green', slot: 'bag', name: 'Green Messenger', color: '#40916c', variant: 'messenger', price: 150 },
  { id: 'bag_orange', slot: 'bag', name: 'Orange Messenger', color: '#f4a261', variant: 'messenger', price: 150 },
  { id: 'bag_backpack', slot: 'bag', name: 'Red Backpack', color: '#c1121f', variant: 'backpack', price: 210 },
  { id: 'bag_backpack_blue', slot: 'bag', name: 'Blue Backpack', color: '#1d4e89', variant: 'backpack', price: 210 },
  { id: 'bag_safari', slot: 'bag', name: 'Safari Backpack', color: '#a68a64', variant: 'backpack', price: 0 },
  { id: 'bag_vault', slot: 'bag', name: 'Golden Bank Bag', color: '#d4a017', variant: 'messenger', price: 0 },
  { id: 'bag_detective', slot: 'bag', name: 'Detective Case', color: '#5a3a24', variant: 'messenger', price: 0 },
  { id: 'bag_snow', slot: 'bag', name: 'White Tiger Messenger', color: '#f7f4f0', variant: 'messenger', price: 0 },
  { id: 'bag_seaworld', slot: 'bag', name: 'Whale Messenger', color: '#3a86c8', variant: 'messenger', price: 0 },
  { id: 'bag_diver', slot: 'bag', name: 'Oxygen Backpack', color: '#ffb703', variant: 'backpack', price: 0 },
  { id: 'bag_cape_night', slot: 'bag', name: 'Ghost Hunter Cape', color: '#2b2140', variant: 'cape', price: 0 },
  { id: 'bag_cape_red', slot: 'bag', name: 'Hero Cape', color: '#d62828', variant: 'cape', price: 350 },
  { id: 'bag_cape_royal', slot: 'bag', name: 'Royal Cape', color: '#a4133c', variant: 'cape', price: 350 },
  { id: 'bag_wings', slot: 'bag', name: 'Angel Wings', color: '#ffffff', variant: 'wings', price: 400 },
  { id: 'shoes_hightop', slot: 'shoes', name: 'Yellow High-tops', color: '#ffc01e', price: 0 },
  { id: 'shoes_sky', slot: 'shoes', name: 'Sky High-tops', color: '#90e0ef', price: 0, starter: true },
  { id: 'shoes_night', slot: 'shoes', name: 'Night High-tops', color: '#3d3d4a', price: 0, starter: true },
  { id: 'shoes_white', slot: 'shoes', name: 'White High-tops', color: '#f1ece0', price: 100 },
  { id: 'shoes_blue', slot: 'shoes', name: 'Blue Sneakers', color: '#3a86ff', price: 120 },
  { id: 'shoes_red', slot: 'shoes', name: 'Red Sneakers', color: '#e63946', price: 120 },
  { id: 'shoes_green', slot: 'shoes', name: 'Green Sneakers', color: '#52b788', price: 120 },
  { id: 'shoes_purple', slot: 'shoes', name: 'Purple Sneakers', color: '#9b5de5', price: 150 },
  { id: 'shoes_safari', slot: 'shoes', name: 'Safari Boots', color: '#8a6d4b', price: 0 },
  { id: 'shoes_garden', slot: 'shoes', name: 'Rain Boots', color: '#ffb703', price: 0 },
  { id: 'shoes_tunnel', slot: 'shoes', name: 'Tunnel Boots', color: '#4a4e69', price: 0 },
  { id: 'shoes_detective', slot: 'shoes', name: 'Detective Boots', color: '#5a3e26', price: 0 },
  { id: 'shoes_snow', slot: 'shoes', name: 'Snow Boots', color: '#8ecae6', price: 0 },
  { id: 'shoes_seaworld', slot: 'shoes', name: 'Coral Sneakers', color: '#ff7f6b', price: 0 },
  { id: 'shoes_studio', slot: 'shoes', name: 'Studio Sneakers', color: '#ff8fab', price: 0 },
  { id: 'shoes_boots', slot: 'shoes', name: 'Harbor Boots', color: '#3b2f2f', price: 180 },
];

export const ITEM_BY_ID: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export const DEFAULT_EQUIP: Record<ItemSlot, string> = {
  jacket: 'jacket_hoodie', hat: 'hat_none', bag: 'bag_black', shoes: 'shoes_hightop',
};

/** item yang dimiliki semua pemain sejak awal */
export const FREE_ITEMS: string[] = [...Object.values(DEFAULT_EQUIP), ...ITEMS.filter((i) => i.starter).map((i) => i.id)];
