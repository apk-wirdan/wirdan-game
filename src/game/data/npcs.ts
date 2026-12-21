import type { Look } from '../../engine/character';

export type Line = [en: string, id: string];

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  /** arah hadap (radian, 0 = menghadap +Z / selatan) */
  ry: number;
  pose?: 'idle' | 'sit' | 'taichi' | 'talk';
  bench?: string;
  look: Look;
  /** kalimat saat paket salah alamat: "Lihat, aku ..." */
  self: Line;
  chatter: Line[];
}

const SK = ['#f1c9a0', '#e3b088', '#d39a6e', '#bf8458', '#a36b45'];
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

export const NPCS: NpcDef[] = [
  // ================= PUSAT KOTA =================
  {
    id: 'sari', name: 'Bu Sari', role: 'Postmaster', x: -13, z: -9.4, ry: S,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#f4a261', glasses: '#2b2a33', top: '#2f4f7a', topStyle: 'jacket', trim: '#f4a261', bottom: '#2b2f3a', shoes: '#3b2f2f', skirt: true },
    self: ["I'm the postmaster. I send parcels, I don't receive them!", 'Aku kepala kantor pos. Aku mengirim paket, bukan menerimanya!'],
    chatter: [["Every parcel has a story, Wira.", 'Setiap paket punya cerita, Wira.'], ["Read every label carefully, okay?", 'Baca setiap label dengan teliti, ya?']],
  },
  {
    id: 'budi', name: 'Pak Budi', role: 'Baker', x: 13.5, z: -9.6, ry: S,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'chef', color: '#fff' }, top: '#f6f3ea', topStyle: 'shirt', apron: '#ffffff', bottom: '#4a4e69', shoes: '#2b2a33', width: 1.15, beard: '#2b2024' },
    self: ["I'm wearing a white chef's hat — I'm the baker!", 'Aku memakai topi koki putih — aku tukang roti!'],
    chatter: [["Fresh bread, every morning at six!", 'Roti segar, setiap pagi jam enam!'], ["The smell of bread makes people happy.", 'Aroma roti membuat orang bahagia.']],
  },
  {
    id: 'maya', name: 'Dr. Maya', role: 'Pharmacist', x: 16, z: 9.6, ry: N,
    look: { skin: SK[0], hair: '#1f1a1c', hairStyle: 'bun', top: '#ffffff', topStyle: 'coat', trim: '#bde0fe', bottom: '#5c677d', shoes: '#f6f3ea', glasses: '#9d4edd' },
    self: ["I'm wearing a white coat. I work at the pharmacy.", 'Aku memakai jas putih. Aku bekerja di apotek.'],
    chatter: [["Drink water and get enough sleep!", 'Minum air dan tidur yang cukup!'], ["Take one tablet after meals.", 'Minum satu tablet setelah makan.']],
  },
  {
    id: 'harun', name: 'Grandpa Harun', role: 'Retired teacher', x: 0, z: 0, ry: 0, pose: 'sit', bench: 'harun',
    look: { skin: SK[3], hair: '#d9d9d9', hairStyle: 'short', hat: { type: 'cap', color: '#8d99ae' }, top: '#a3b18a', topStyle: 'shirt', bottom: '#5e503f', shoes: '#3b2f2f', glasses: '#5e503f', beard: '#e5e5e5' },
    self: ["I'm the old man with the gray cap, sitting by the fountain.", 'Aku kakek bertopi abu-abu yang duduk dekat air mancur.'],
    chatter: [["When I was young, I taught English here!", 'Waktu muda, aku mengajar bahasa Inggris di sini!'], ["Practice makes perfect, young man.", 'Latihan membuat sempurna, anak muda.']],
  },
  {
    id: 'andi', name: 'Andi', role: 'Student', x: 5.45, z: -3.15, ry: W + 0.6,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'cap', color: '#d62828' }, top: '#ffffff', topStyle: 'tshirt', bottom: '#264653', shoes: '#e63946', scale: 0.88, bag: { type: 'backpack', color: '#457b9d' } },
    self: ["I'm a student with a red cap. I'm not old!", 'Aku pelajar bertopi merah. Aku belum tua!'],
    chatter: [["I have an English test tomorrow!", 'Besok aku ada ujian bahasa Inggris!'], ["Do you like football?", 'Kamu suka sepak bola?']],
  },
  {
    id: 'darto', name: 'Pak Darto', role: 'Commuter', x: 28.5, z: 8.1, ry: N, pose: 'sit',
    look: { skin: SK[2], hair: '#cfcfcf', hairStyle: 'short', hat: { type: 'cap', color: '#8d99ae' }, top: '#6c757d', topStyle: 'jacket', bottom: '#343a40', shoes: '#212529' },
    self: ["I'm waiting for the bus. I'm not near the fountain.", 'Aku sedang menunggu bus. Aku tidak di dekat air mancur.'],
    chatter: [["The bus is late again!", 'Busnya terlambat lagi!'], ["I take the number 7 bus every day.", 'Aku naik bus nomor 7 setiap hari.']],
  },
  {
    id: 'joko', name: 'Officer Joko', role: 'Police officer', x: 3.2, z: 5.6, ry: S + 0.5,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'police', color: '#1d3557' }, top: '#1d3557', topStyle: 'shirt', bottom: '#1d3557', shoes: '#111', tie: '#111' },
    self: ["I'm a police officer, not the person on your label.", 'Aku polisi, bukan orang di labelmu.'],
    chatter: [["Look left and right before you cross!", 'Lihat kiri dan kanan sebelum menyeberang!'], ["Keep the city safe and clean.", 'Jaga kota tetap aman dan bersih.']],
  },
  {
    id: 'lina', name: 'Lina', role: 'Schoolgirl', x: -36, z: 6.5, ry: S + 0.3,
    look: { skin: SK[1], hair: '#3d2b1f', hairStyle: 'pigtails', top: '#ffd60a', topStyle: 'raincoat', trim: '#fff', bottom: '#4361ee', shoes: '#ef476f', scale: 0.8 },
    self: ["I'm Lina! I'm wearing a yellow raincoat.", 'Aku Lina! Aku memakai jas hujan kuning.'],
    chatter: [["My cat is orange and very cute.", 'Kucingku oranye dan sangat lucu.'], ["I love rainy days!", 'Aku suka hari hujan!']],
  },
  {
    id: 'tari', name: 'Bu Tari', role: 'Fruit seller', x: -20, z: 16.2, ry: N,
    look: { skin: SK[3], hair: '#2b2024', hairStyle: 'bun', hijab: '#90be6d', top: '#e9c46a', topStyle: 'shirt', apron: '#2d6a4f', bottom: '#6d597a', shoes: '#3b2f2f', skirt: true },
    self: ["I'm wearing a green apron. I sell fruit at the market.", 'Aku memakai celemek hijau. Aku menjual buah di pasar.'],
    chatter: [["Mangoes are sweet this week!", 'Mangga minggu ini manis!'], ["Three bananas for five thousand!", 'Tiga pisang lima ribu!']],
  },
  {
    id: 'yani', name: 'Bu Yani', role: 'Vegetable seller', x: -26, z: 23.2, ry: N,
    look: { skin: SK[2], hair: '#2b2024', hairStyle: 'bun', top: '#f28482', topStyle: 'shirt', apron: '#3a86ff', bottom: '#5e548e', shoes: '#3b2f2f', skirt: true },
    self: ["My apron is blue, not green!", 'Celemekku biru, bukan hijau!'],
    chatter: [["Carrots, tomatoes, and fresh spinach!", 'Wortel, tomat, dan bayam segar!']],
  },
  {
    id: 'ratna', name: 'Mbak Ratna', role: 'Florist', x: -42, z: 7.6, ry: S,
    look: { skin: SK[0], hair: '#5c3d2e', hairStyle: 'long', top: '#f2a7c1', topStyle: 'tshirt', apron: '#a83e6a', bottom: '#f7ede2', shoes: '#a83e6a', skirt: true },
    self: ["I'm the florist with a pink shirt.", 'Aku penjual bunga berbaju merah muda.'],
    chatter: [["Sunflowers mean happiness!", 'Bunga matahari berarti kebahagiaan!'], ["Roses are my best seller.", 'Mawar paling laris di tokoku.']],
  },
  {
    id: 'hadi', name: 'Pak Hadi', role: 'Librarian', x: -35.5, z: -10.6, ry: S,
    look: { skin: SK[1], hair: '#6c6c6c', hairStyle: 'short', glasses: '#2b2a33', top: '#7f5539', topStyle: 'suit', trim: '#ddb892', bottom: '#3d405b', shoes: '#2b2a33', tie: '#9c6644' },
    self: ["I'm the librarian. I'm not waiting for a parcel.", 'Aku pustakawan. Aku tidak menunggu paket.'],
    chatter: [["Shh... this is a library!", 'Ssst... ini perpustakaan!'], ["Reading every day builds your vocabulary.", 'Membaca tiap hari menambah kosakatamu.']],
  },
  // ================= PELABUHAN =================
  {
    id: 'ayu', name: 'Mbak Ayu', role: 'Ticket officer', x: -23, z: 47.4, ry: N,
    look: { skin: SK[1], hair: '#1f1a1c', hairStyle: 'ponytail', hat: { type: 'cap', color: '#1d4e89' }, top: '#5aa9d6', topStyle: 'shirt', bottom: '#1d3557', shoes: '#111', scarf: '#e63946' },
    self: ["I sell ferry tickets. This parcel isn't mine.", 'Aku menjual tiket feri. Paket ini bukan milikku.'],
    chatter: [["One ticket to the island is fifty thousand.", 'Satu tiket ke pulau lima puluh ribu.'], ["Please keep your ticket with you.", 'Tolong simpan tiketmu.']],
  },
  {
    id: 'kevin', name: 'Kevin', role: 'Tourist', x: -30, z: 46.5, ry: N + 0.4,
    look: { skin: '#f6d5c0', hair: '#d4a373', hairStyle: 'short', hat: { type: 'sunhat', color: '#f1e3c8' }, top: '#2a9d8f', topStyle: 'tshirt', bottom: '#e9c46a', shoes: '#6b705c', bag: { type: 'backpack', color: '#e76f51' } },
    self: ["I'm the tourist with a big backpack and a sun hat.", 'Aku turis dengan ransel besar dan topi pantai.'],
    chatter: [["Your city is so beautiful!", 'Kotamu indah sekali!'], ["Where can I buy some souvenirs?", 'Di mana aku bisa beli oleh-oleh?']],
  },
  {
    id: 'tom', name: 'Tom', role: 'Backpacker', x: 15.5, z: 46.4, ry: N,
    look: { skin: '#f3c9a8', hair: '#8d5524', hairStyle: 'short', hat: { type: 'cap', color: '#ffb703' }, top: '#8338ec', topStyle: 'tshirt', bottom: '#3a5a40', shoes: '#6b705c', bag: { type: 'backpack', color: '#3a86ff' } },
    self: ["I have a backpack, but I'm wearing a cap, not a sun hat.", 'Aku punya ransel, tapi aku memakai topi biasa, bukan topi pantai.'],
    chatter: [["I'm traveling around Asia for three months!", 'Aku keliling Asia selama tiga bulan!']],
  },
  {
    id: 'wati', name: 'Bu Wati', role: 'Fish seller', x: 19, z: 49.2, ry: N,
    look: { skin: SK[3], hair: '#2b2024', hairStyle: 'bun', hijab: '#48cae4', top: '#ffffff', topStyle: 'shirt', apron: '#0077b6', bottom: '#3d405b', shoes: '#111', width: 1.1 },
    self: ["I sell fish here. That label isn't for me.", 'Aku menjual ikan di sini. Label itu bukan untukku.'],
    chatter: [["The tuna is very fresh today!", 'Tuna hari ini sangat segar!'], ["Fishermen come back at sunrise.", 'Nelayan pulang saat matahari terbit.']],
  },
  {
    id: 'ujang', name: 'Kang Ujang', role: 'Net maker', x: 28.5, z: 49.4, ry: N,
    look: { skin: SK[4], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'straw', color: '#e9c46a' }, top: '#bc6c25', topStyle: 'tshirt', bottom: '#283618', shoes: '#3b2f2f' },
    self: ["Yes, I wear a straw hat, but I'm not on Pier B.", 'Ya, aku memakai caping, tapi aku tidak di Dermaga B.'],
    chatter: [["I fix fishing nets all day.", 'Aku memperbaiki jaring ikan seharian.']],
  },
  {
    id: 'rudi', name: 'Captain Rudi', role: 'Ferry captain', x: -30, z: 74, ry: W,
    look: { skin: SK[3], hair: '#e5e5e5', hairStyle: 'short', hat: { type: 'captain', color: '#fff' }, top: '#1d3557', topStyle: 'jacket', trim: '#e9c46a', bottom: '#f1faee', shoes: '#111', beard: '#e5e5e5', width: 1.12 },
    self: ["I'm the captain with a white hat on Pier A.", 'Aku kapten bertopi putih di Dermaga A.'],
    chatter: [["Ahoy! The sea is calm today.", 'Ahoy! Laut tenang hari ini.'], ["A good sailor always checks the weather.", 'Pelaut yang baik selalu mengecek cuaca.']],
  },
  {
    id: 'dimas', name: 'Pak Dimas', role: 'Fisherman', x: 10.6, z: 80, ry: E,
    look: { skin: SK[4], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'straw', color: '#dda15e' }, top: '#2a9d8f', topStyle: 'shirt', bottom: '#264653', shoes: '#3b2f2f' },
    self: ["I'm the fisherman with a straw hat on Pier B.", 'Aku nelayan bercaping di Dermaga B.'],
    chatter: [["My green boat is called 'Lucky Star'.", "Perahu hijauku bernama 'Bintang Untung'."], ["Patience is the secret of fishing.", 'Sabar adalah rahasia memancing.']],
  },
  {
    id: 'sinta', name: 'Sinta', role: 'Lighthouse keeper', x: 73, z: 88.6, ry: N + 0.4,
    look: { skin: SK[1], hair: '#3d2b1f', hairStyle: 'ponytail', top: '#ffd60a', topStyle: 'raincoat', trim: '#fff', bottom: '#264653', shoes: '#111' },
    self: ["I'm the lighthouse keeper in a yellow raincoat.", 'Aku penjaga mercusuar berjas hujan kuning.'],
    chatter: [["The light helps ships find the harbor at night.", 'Lampunya membantu kapal menemukan pelabuhan di malam hari.']],
  },
  // ================= TAMAN BUKIT =================
  {
    id: 'arif', name: 'Arif', role: 'Art student', x: -26, z: -54.8, ry: S,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'cap', color: '#1e6fd9' }, top: '#f4f1de', topStyle: 'hoodie', bottom: '#3d405b', shoes: '#f6f3ea' },
    self: ["I'm wearing a blue cap, near the green bridge.", 'Aku memakai topi biru, di dekat jembatan hijau.'],
    chatter: [["I come to the park to draw trees.", 'Aku datang ke taman untuk menggambar pohon.']],
  },
  {
    id: 'bayu', name: 'Bayu', role: 'Skateboarder', x: -31, z: -38.5, ry: N,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'spiky', hat: { type: 'cap', color: '#d62828' }, top: '#2b2d42', topStyle: 'tshirt', bottom: '#8d99ae', shoes: '#e63946' },
    self: ["Look, my cap is red, not blue.", 'Lihat, topiku merah, bukan biru.'],
    chatter: [["Skateboarding is my favorite sport!", 'Skateboard adalah olahraga favoritku!']],
  },
  {
    id: 'ali', name: 'Ali', role: 'Jogger', x: -60, z: -54.8, ry: S,
    look: { skin: SK[4], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'cap', color: '#1e6fd9' }, top: '#e63946', topStyle: 'tshirt', bottom: '#1d3557', shoes: '#f6f3ea' },
    self: ["I have a blue cap, but this is the RED bridge.", 'Aku bertopi biru, tapi ini jembatan MERAH.'],
    chatter: [["I run five kilometers every morning.", 'Aku lari lima kilometer setiap pagi.']],
  },
  {
    id: 'nadia', name: 'Nadia', role: 'Painter', x: -9, z: -62.6, ry: S + 0.8,
    look: { skin: SK[0], hair: '#7f4f24', hairStyle: 'long', hat: { type: 'beret', color: '#d62828' }, top: '#f6f3ea', topStyle: 'shirt', apron: '#577590', bottom: '#3d405b', shoes: '#6b705c', held: 'brush' },
    self: ["I'm the painter with a red beret.", 'Aku pelukis bertopi baret merah.'],
    chatter: [["The light here is perfect for painting.", 'Cahaya di sini sempurna untuk melukis.']],
  },
  {
    id: 'yoga', name: 'Yoga', role: 'Runner', x: 0, z: 0, ry: 0, pose: 'sit', bench: 'yoga',
    look: { skin: SK[2], hair: '#2b2024', hairStyle: 'ponytail', hat: { type: 'headband', color: '#ffffff' }, top: '#06d6a0', topStyle: 'tshirt', bottom: '#073b4c', shoes: '#ffd166' },
    self: ["I'm the runner with a white headband.", 'Aku pelari berikat kepala putih.'],
    chatter: [["Ouch, my knee still hurts a little.", 'Aduh, lututku masih agak sakit.']],
  },
  {
    id: 'siti', name: 'Grandma Siti', role: 'Tai chi teacher', x: -51, z: -73, ry: E + 0.6, pose: 'taichi',
    look: { skin: SK[2], hair: '#d9d9d9', hairStyle: 'bun', hijab: '#9d4edd', top: '#f6f3ea', topStyle: 'shirt', bottom: '#5a189a', shoes: '#f6f3ea', skirt: true, scale: 0.94 },
    self: ["I'm doing tai chi on top of the hill.", 'Aku sedang tai chi di puncak bukit.'],
    chatter: [["Breathe in... and breathe out.", 'Tarik napas... dan buang napas.'], ["Slow and steady, young one.", 'Pelan tapi pasti, anak muda.']],
  },
  {
    id: 'endah', name: 'Bu Endah', role: 'Bird lover', x: -11, z: -83.5, ry: N + 0.5,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#9d4edd', top: '#e9c46a', topStyle: 'shirt', bottom: '#3d405b', shoes: '#111', skirt: true },
    self: ["I have a purple hijab, but I'm by the pond, not on the hill.", 'Aku berhijab ungu, tapi aku di tepi kolam, bukan di bukit.'],
    chatter: [["The ducks come here every afternoon.", 'Bebek datang ke sini setiap sore.']],
  },
  {
    id: 'hasan', name: 'Pak Hasan', role: 'Birdwatcher', x: -82, z: -56.5, ry: S + 0.4,
    look: { skin: SK[3], hair: '#6c6c6c', hairStyle: 'short', hat: { type: 'bucket', color: '#606c38' }, top: '#a3b18a', topStyle: 'jacket', trim: '#283618', bottom: '#5e503f', shoes: '#3b2f2f', held: 'binoculars' },
    self: ["I'm the birdwatcher under the banyan tree.", 'Aku pengamat burung di bawah pohon beringin.'],
    chatter: [["Look! A kingfisher!", 'Lihat! Burung raja udang!']],
  },
  // ================= KAFE & KANTOR =================
  {
    id: 'rina', name: 'Rina', role: 'Barista', x: 57, z: -6.2, ry: W,
    look: { skin: SK[1], hair: '#3d2b1f', hairStyle: 'short', hat: { type: 'beanie', color: '#7f5539' }, top: '#f6f3ea', topStyle: 'shirt', apron: '#7f5539', bottom: '#2b2d42', shoes: '#111' },
    self: ["I'm the barista in a brown beanie.", 'Aku barista bertopi kupluk cokelat.'],
    chatter: [["Iced coffee with palm sugar? Our best seller!", 'Es kopi gula aren? Paling laris!'], ["Would you like a croissant too?", 'Mau croissant juga?']],
  },
  {
    id: 'fajar', name: 'Fajar', role: 'Programmer', x: 73.6, z: -8.6, ry: W,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'spiky', headphones: '#ef476f', top: '#2d6a4f', topStyle: 'hoodie', bottom: '#3d405b', shoes: '#f6f3ea', glasses: '#2b2a33' },
    self: ["I'm Fajar — headphones and a green hoodie.", 'Aku Fajar — headphone dan hoodie hijau.'],
    chatter: [["I write code all day... and drink coffee.", 'Aku menulis kode seharian... dan minum kopi.']],
  },
  {
    id: 'lim', name: 'Mr. Lim', role: 'Manager', x: 73.6, z: -15.2, ry: W,
    look: { skin: '#f2d0b0', hair: '#1f1a1c', hairStyle: 'short', glasses: '#2b2a33', top: '#6c757d', topStyle: 'suit', bottom: '#495057', shoes: '#111', tie: '#d62828' },
    self: ["I'm the manager with glasses and a gray suit.", 'Aku manajer berkacamata dan berjas abu-abu.'],
    chatter: [["Time is money, as they say!", 'Waktu adalah uang, kata orang!']],
  },
  {
    id: 'wawan', name: 'Pak Wawan', role: 'Accountant', x: 55.2, z: -12.6, ry: E,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', glasses: '#2b2a33', top: '#a2d2ff', topStyle: 'shirt', bottom: '#3d405b', shoes: '#111' },
    self: ["I wear glasses, but I'm wearing a blue shirt, not a suit.", 'Aku berkacamata, tapi aku memakai kemeja biru, bukan jas.'],
    chatter: [["Numbers never lie.", 'Angka tidak pernah bohong.']],
  },
  {
    id: 'hendra', name: 'Pak Hendra', role: 'Bank clerk', x: 60.5, z: 21, ry: W,
    look: { skin: SK[1], hair: '#1f1a1c', hairStyle: 'short', top: '#6c757d', topStyle: 'suit', bottom: '#495057', shoes: '#111', tie: '#264653' },
    self: ["I have a gray suit, but no glasses!", 'Aku memakai jas abu-abu, tapi tidak berkacamata!'],
    chatter: [["The bank opens at eight o'clock.", 'Bank buka jam delapan.']],
  },
  {
    id: 'tono', name: 'Pak Tono', role: 'Security guard', x: 60.5, z: 14.5, ry: W,
    look: { skin: SK[4], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'police', color: '#212529' }, top: '#343a40', topStyle: 'shirt', bottom: '#212529', shoes: '#111', width: 1.15 },
    self: ["I'm the security guard with a black cap.", 'Aku satpam bertopi hitam.'],
    chatter: [["Good afternoon! Stay safe.", 'Selamat siang! Hati-hati.']],
  },
  {
    id: 'mega', name: 'Mbak Mega', role: 'City planner', x: 50, z: -63.2, ry: S,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#f497b6', top: '#264653', topStyle: 'suit', bottom: '#2b2d42', shoes: '#111', bag: { type: 'laptop', color: '#3d405b' } },
    self: ["I'm wearing a pink hijab and carrying a laptop bag.", 'Aku memakai hijab merah muda dan membawa tas laptop.'],
    chatter: [["We're planning a new bike lane!", 'Kami merencanakan jalur sepeda baru!']],
  },
  {
    id: 'nisa', name: 'Nisa', role: 'Café customer', x: 55.6, z: -3.2, ry: E,
    look: { skin: SK[0], hair: '#2b2024', hairStyle: 'bun', hijab: '#f497b6', top: '#ffffff', topStyle: 'shirt', bottom: '#6d597a', shoes: '#111', skirt: true },
    self: ["My hijab is pink, but I don't have a laptop bag.", 'Hijabku merah muda, tapi aku tidak membawa tas laptop.'],
    chatter: [["This café has the best wifi in town.", 'Kafe ini punya wifi terbaik di kota.']],
  },
  {
    id: 'dodi', name: 'Dodi', role: 'Intern', x: 45.5, z: -57.5, ry: E,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'spiky', top: '#ffb703', topStyle: 'shirt', bottom: '#264653', shoes: '#111', bag: { type: 'laptop', color: '#3d405b' } },
    self: ["I carry a laptop bag, but I don't wear a hijab.", 'Aku membawa tas laptop, tapi aku tidak berhijab.'],
    chatter: [["It's my first week as an intern!", 'Ini minggu pertamaku magang!']],
  },
  {
    id: 'putri', name: 'Kak Putri', role: 'HR manager', x: 84, z: -53.8, ry: S,
    look: { skin: SK[1], hair: '#3d2b1f', hairStyle: 'ponytail', glasses: '#9d4edd', top: '#7b2cbf', topStyle: 'suit', bottom: '#2b2d42', shoes: '#111', skirt: true },
    self: ["I work at the co-working space. That's not my parcel.", 'Aku bekerja di co-working. Itu bukan paketku.'],
    chatter: [["A smile is the best first impression.", 'Senyum adalah kesan pertama terbaik.']],
  },
  // ================= KAMPUNG WARGA =================
  {
    id: 'pakrt', name: 'Pak RT Slamet', role: 'Neighborhood head', x: 107.5, z: 1.0, ry: W,
    look: { skin: SK[3], hair: '#d9d4c7', hairStyle: 'short', hat: { type: 'cap', color: '#1f1a1c' }, top: '#6b8f71', topStyle: 'shirt', bottom: '#3a3340', shoes: '#2b2a33', glasses: '#2b2a33', beard: '#d9d4c7' },
    self: ["I'm the head of this neighborhood. Welcome to our kampung!", 'Aku ketua RT di sini. Selamat datang di kampung kami!'],
    chatter: [["Our alleys are narrow, but our hearts are wide.", 'Gang kami sempit, tapi hati kami luas.'], ["Say 'excuse me' when you pass someone in the alley.", "Ucapkan 'excuse me' saat berpapasan di gang."]],
  },
  {
    id: 'imah', name: 'Bu Imah', role: 'Warung owner', x: 113, z: -3.9, ry: S,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'bun', hijab: '#2a9d8f', top: '#f4a261', topStyle: 'shirt', apron: '#fdf6e3', bottom: '#5c4d7d', shoes: '#6b3f1f', skirt: true },
    self: ["I sell snacks and tea at the warung, I'm not expecting a parcel.", 'Aku jualan jajanan dan teh di warung, aku tidak menunggu paket.'],
    chatter: [["Would you like some sweet iced tea?", 'Mau es teh manis?'], ["How much is it? Only five thousand rupiah!", 'Berapa harganya? Cuma lima ribu rupiah!']],
  },
  {
    id: 'rizky', name: 'Rizky', role: 'Kid', x: 120.2, z: 21.5, ry: E, pose: 'talk',
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'spiky', top: '#e63946', topStyle: 'tshirt', bottom: '#1d3557', shoes: '#f1faee', width: 0.85 },
    self: ["I'm just a kid playing football!", 'Aku cuma anak yang sedang main bola!'],
    chatter: [["Do you want to play with us?", 'Mau main bareng kami?'], ["My favorite color is red!", 'Warna favoritku merah!']],
  },
  {
    id: 'putu', name: 'Putu', role: 'Kid', x: 122, z: 21.5, ry: W, pose: 'talk',
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'pigtails', top: '#ffb703', topStyle: 'tshirt', bottom: '#2a9d8f', shoes: '#f1faee', width: 0.85, skirt: true },
    self: ["I'm Putu. I'm eight years old!", 'Aku Putu. Umurku delapan tahun!'],
    chatter: [["Rizky always wins. It's not fair!", 'Rizky selalu menang. Tidak adil!']],
  },
  {
    id: 'darmo', name: 'Mbah Darmo', role: 'Night guard', x: 121, z: 6.8, ry: S,
    look: { skin: SK[4], hair: '#e9e5dc', hairStyle: 'short', top: '#3d405b', topStyle: 'jacket', trim: '#e9c46a', bottom: '#2b2a33', shoes: '#3b2f2f', beard: '#e9e5dc' },
    self: ["I guard the pos ronda at night. No parcels for me, thank you.", 'Aku menjaga pos ronda tiap malam. Tidak ada paket untukku, terima kasih.'],
    chatter: [["In the old days, this kampung was all rice fields.", 'Dulu, kampung ini semuanya sawah.'], ["Be careful on the stairs to the upper terrace!", 'Hati-hati di tangga menuju teras atas!']],
  },
  {
    // berdiri di teras atas, tepat di puncak tangga samping
    id: 'lastri', name: 'Bu Lastri', role: 'New neighbor', x: 133.3, z: 57.6, ry: W + 0.5,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#c1121f', top: '#f1faee', topStyle: 'shirt', bottom: '#3d405b', shoes: '#6b3f1f', skirt: true },
    self: ["I just moved in upstairs. I'm not waiting for that parcel.", 'Aku baru pindah ke atas sini. Aku tidak menunggu paket itu.'],
    chatter: [["The view from the upper terrace is lovely!", 'Pemandangan dari teras atas indah sekali!'], ["My neighbors are so friendly.", 'Tetanggaku ramah sekali.']],
  },
  // ================= TAMAN RIA =================
  {
    id: 'dewi', name: 'Mbak Dewi', role: 'Ticket seller', x: 110.4, z: -68.8, ry: S - 0.3,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'ponytail', hat: { type: 'cap', color: '#2a9d8f' }, top: '#2a9d8f', topStyle: 'tshirt', bottom: '#264653', shoes: '#f1faee', skirt: true },
    self: ["I sell tickets for the rides, not parcels!", 'Aku menjual tiket wahana, bukan paket!'],
    chatter: [["One ticket for all the rides!", 'Satu tiket untuk semua wahana!'], ["The Ferris wheel is the most popular ride.", 'Bianglala adalah wahana paling populer.']],
  },
  {
    id: 'bambang', name: 'Pak Bambang', role: 'Ride operator', x: 142.2, z: -80.6, ry: S - 0.4,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'cap', color: '#e63946' }, top: '#e63946', topStyle: 'jacket', trim: '#f6f3ea', bottom: '#2b2f3a', shoes: '#2b2a33', width: 1.1, beard: '#1f1a1c' },
    self: ["I operate the Ferris wheel. That parcel isn't mine.", 'Aku operator bianglala. Paket itu bukan milikku.'],
    chatter: [["Safety first! Keep your hands inside the cabin.", 'Utamakan keselamatan! Tangan tetap di dalam kabin.'], ["From the top, you can see the whole city.", 'Dari puncak, kamu bisa melihat seluruh kota.']],
  },
  {
    id: 'sekar', name: 'Sekar', role: 'Student', x: 133.4, z: -79.2, ry: E,
    look: { skin: SK[2], hair: '#2b2024', hairStyle: 'pigtails', top: '#ffd60a', topStyle: 'tshirt', bottom: '#ffd60a', shoes: '#f15bb5', width: 0.9, skirt: true },
    self: ["I'm Sekar. I'm waiting for my dad.", 'Aku Sekar. Aku sedang menunggu ayahku.'],
    chatter: [["I passed my exam! I'm so happy!", 'Aku lulus ujian! Aku senang sekali!'], ["Have you ridden the Ferris wheel?", 'Kamu sudah naik bianglala?']],
  },
  {
    id: 'lala', name: 'Kak Lala', role: 'Sweets seller', x: 109, z: -93.6, ry: S,
    look: { skin: SK[1], hair: '#6d3b2a', hairStyle: 'long', top: '#f497b6', topStyle: 'shirt', apron: '#ffffff', bottom: '#5c4d7d', shoes: '#f6f3ea', skirt: true },
    self: ["I sell ice cream and cotton candy. Is that for me? No, sorry!", 'Aku jualan es krim dan gulali. Itu untukku? Bukan, maaf!'],
    chatter: [["Strawberry or chocolate?", 'Stroberi atau cokelat?'], ["Cotton candy is pink and fluffy, like a cloud!", 'Gulali itu merah muda dan lembut, seperti awan!']],
  },
  {
    id: 'dika', name: 'Dika', role: 'Kid', x: 119.6, z: -46.6, ry: W - 0.4,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'shaggy', top: '#00bbf9', topStyle: 'tshirt', bottom: '#264653', shoes: '#e63946', width: 0.85, scale: 0.85 },
    self: ["I'm Dika. I'm only nine — no parcels for me!", 'Aku Dika. Umurku baru sembilan — tidak ada paket untukku!'],
    chatter: [["The Swing Ride looks so high...", 'Ayunan Terbang kelihatannya tinggi sekali...'], ["I like the slide. It's not scary.", 'Aku suka perosotan. Tidak menakutkan.']],
  },
  {
    id: 'popo', name: 'Om Popo', role: 'Clown', x: 142.4, z: -71, ry: E,
    look: { skin: SK[0], hair: '#f15bb5', hairStyle: 'shaggy', hat: { type: 'beret', color: '#ffd60a' }, top: '#9b5de5', topStyle: 'jacket', trim: '#ffd60a', bottom: '#00bbf9', shoes: '#e63946', scarf: '#f15bb5', width: 1.1 },
    self: ["Ha ha! I'm a clown, not a postman!", 'Ha ha! Aku badut, bukan tukang pos!'],
    chatter: [["Why did the balloon go to school? To get a little higher!", 'Kenapa balon pergi ke sekolah? Supaya lebih tinggi!'], ["Smile! It's free!", 'Tersenyumlah! Gratis!']],
  },
  // ================= SEKOLAH =================
  {
    id: 'anton', name: 'Pak Anton', role: 'English teacher', x: -124.2, z: -85.8, ry: S - 0.3,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', glasses: '#2b2a33', top: '#f1faee', topStyle: 'shirt', tie: '#1d4e89', bottom: '#3a3340', shoes: '#2b2a33', beard: '#1f1a1c' },
    self: ["I'm the English teacher. That parcel isn't for me.", 'Aku guru bahasa Inggris. Paket itu bukan untukku.'],
    chatter: [["Don't be afraid of mistakes. We learn from them!", 'Jangan takut salah. Kita belajar dari kesalahan!'], ["Read a little English every day.", 'Bacalah sedikit bahasa Inggris setiap hari.']],
  },
  {
    id: 'wulan', name: 'Bu Wulan', role: 'PE teacher', x: -129.6, z: -60, ry: W,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'ponytail', hat: { type: 'cap', color: '#ffffff' }, top: '#1d4e89', topStyle: 'jacket', trim: '#ffffff', bottom: '#1d4e89', shoes: '#f1faee' },
    self: ["I'm the PE teacher. I'm waiting for something else!", 'Aku guru olahraga. Aku menunggu barang lain!'],
    chatter: [["Warm up before you run!", 'Pemanasan dulu sebelum berlari!'], ["Teamwork wins games.", 'Kerja sama tim memenangkan pertandingan.']],
  },
  {
    id: 'raka', name: 'Raka', role: 'Student', x: -140.5, z: -62, ry: N,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'spiky', top: '#f1faee', topStyle: 'tshirt', bottom: '#c1121f', shoes: '#2b2a33', width: 0.9 },
    self: ["I'm a student. I'm just practicing football!", 'Aku murid. Aku cuma latihan sepak bola!'],
    chatter: [["One day I'll play for the national team!", 'Suatu hari aku akan main untuk tim nasional!'], ["My favorite subject is PE.", 'Pelajaran favoritku olahraga.']],
  },
  {
    id: 'citra', name: 'Citra', role: 'Student', x: -103.2, z: -86.6, ry: N + 0.4,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#ffffff', top: '#f1faee', topStyle: 'shirt', bottom: '#5c677d', shoes: '#2b2a33', skirt: true, bag: { type: 'backpack', color: '#9b5de5' } },
    self: ["I'm a student here. No parcels for me, sorry!", 'Aku murid di sini. Tidak ada paket untukku, maaf!'],
    chatter: [["I'm studying for the English test tomorrow.", 'Aku belajar untuk ujian bahasa Inggris besok.'], ["The fried rice at the canteen is the best!", 'Nasi goreng di kantin paling enak!']],
  },
  // ================= STASIUN KERETA =================
  {
    id: 'yusuf', name: 'Pak Yusuf', role: 'Station master', x: -114.6, z: 2.4, ry: E,
    look: { skin: SK[3], hair: '#d9d4c7', hairStyle: 'short', hat: { type: 'captain', color: '#1d3557' }, top: '#1d3557', topStyle: 'jacket', trim: '#e9c46a', bottom: '#1d3557', shoes: '#2b2a33', beard: '#d9d4c7' },
    self: ["I'm the station master. I check the trains, not parcels.", 'Aku kepala stasiun. Aku mengurus kereta, bukan paket.'],
    chatter: [["Trains in this city are always on time... almost!", 'Kereta di kota ini selalu tepat waktu... hampir!'], ["Please stand behind the yellow line.", 'Harap berdiri di belakang garis kuning.']],
  },
  {
    id: 'surya', name: 'Pak Surya', role: 'Passenger', x: -139.5, z: 9, ry: E,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', top: '#8b5e34', topStyle: 'coat', bottom: '#2b2f3a', shoes: '#3b2f2f', glasses: '#2b2a33', bag: { type: 'laptop', color: '#2b2a33' } },
    self: ["I'm waiting for my train. That's not mine!", 'Aku menunggu kereta. Itu bukan milikku!'],
    chatter: [["I hope my train is on time.", 'Semoga keretaku tepat waktu.'], ["I work in Harbor City.", 'Aku bekerja di Harbor City.']],
  },
  {
    id: 'intan', name: 'Mbak Intan', role: 'Traveler', x: -130.4, z: -5, ry: W,
    look: { skin: SK[1], hair: '#6d3b2a', hairStyle: 'long', hat: { type: 'sunhat', color: '#f4a261' }, top: '#a8dadc', topStyle: 'tshirt', bottom: '#457b9d', shoes: '#f1faee', skirt: true, bag: { type: 'backpack', color: '#e76f51' } },
    self: ["I'm going to Hill Town. That parcel isn't mine.", 'Aku mau ke Hill Town. Paket itu bukan milikku.'],
    chatter: [["The train to Hill Town leaves at half past four.", 'Kereta ke Hill Town berangkat jam setengah lima.'], ["I love traveling by train!", 'Aku suka bepergian naik kereta!']],
  },
];

export const NPC_BY_ID: Record<string, NpcDef> = Object.fromEntries(NPCS.map((n) => [n.id, n]));
