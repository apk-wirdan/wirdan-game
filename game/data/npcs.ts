import type { Look } from '../../engine/character';
import { ROOMS } from '../../world/tunnelMap';
import { SEA_ROOMS, SEA_Y, type SeaRoomId } from '../../world/seaMap';
import { spotIn, yawIn, type OfficeId } from '../../world/officeMap';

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
  /** berada di trowongan bawah tanah, bukan di kota */
  under?: boolean;
  /** tinggi lantai tempat berdiri; dipakai di dalam gedung dan di bawah jalan layang */
  y?: number;
  look: Look;
  /** kalimat saat paket salah alamat: "Lihat, aku ..." */
  self: Line;
  chatter: Line[];
}

const SK = ['#f1c9a0', '#e3b088', '#d39a6e', '#bf8458', '#a36b45'];
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

/** posisi di dalam gedung; `ry` 0 = menghadap pintu */
const inside = (id: OfficeId, level: number, lx: number, lz: number, ry = 0) => { const [x, z, y] = spotIn(id, level, lx, lz); return { x, z, y, ry: yawIn(id, ry) }; };

/** posisi di Sea World, digeser dari tengah ruangan */
const sea = (id: SeaRoomId, dx: number, dz: number) => ({ x: SEA_ROOMS[id].x + dx, z: SEA_ROOMS[id].z + dz, y: SEA_Y });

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
    id: 'bayu', name: 'Bayu', role: 'Skateboarder', x: -31, z: -30.4, ry: N,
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
    id: 'nisa', name: 'Nisa', role: 'Café customer', x: 53.4, z: -8.4, ry: E,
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
  // ---- di dalam gedung (lantai & posisi dari world/officeMap.ts) ----
  {
    id: 'bagus', name: 'Mas Bagus', role: 'Café owner', ...inside('kopi', 0, 3.6, 0.6, W),
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', top: '#2a9d8f', topStyle: 'shirt', apron: '#3b2418', bottom: '#2b2d42', shoes: '#111', beard: '#2b2024' },
    self: ["I own this café. I have a beard and a dark brown apron.", 'Aku pemilik kafe ini. Aku berjanggut dan memakai celemek cokelat tua.'],
    chatter: [["The best seats are on the roof!", 'Tempat duduk terbaik ada di atap!'], ["Fresh coffee, fresh ideas.", 'Kopi segar, ide segar.']],
  },
  {
    id: 'vina', name: 'Mbak Vina', role: 'Receptionist', ...inside('tech', 0, -3.6, -0.2),
    look: { skin: SK[0], hair: '#2b2024', hairStyle: 'bun', top: '#e9b824', topStyle: 'suit', trim: '#ffffff', bottom: '#2b2d42', shoes: '#111', skirt: true },
    self: ["I'm the receptionist. I work on the first floor.", 'Aku resepsionis. Aku bekerja di lantai satu.'],
    chatter: [["The lift is on the other side of the lobby.", 'Lift ada di sisi lain lobi.'], ["Welcome to the Tech Hub!", 'Selamat datang di Tech Hub!']],
  },
  {
    id: 'reza', name: 'Pak Reza', role: 'Team leader', ...inside('tech', 3, 0.4, 2.4),
    look: { skin: SK[1], hair: '#1f1a1c', hairStyle: 'short', glasses: '#d62828', top: '#7b2cbf', topStyle: 'hoodie', bottom: '#3d405b', shoes: '#f6f3ea' },
    self: ["I'm the team leader in a purple hoodie.", 'Aku ketua tim berhoodie ungu.'],
    chatter: [["I started here as an intern!", 'Dulu aku mulai di sini sebagai anak magang!'], ["The view from our roof is amazing.", 'Pemandangan dari atap kami luar biasa.']],
  },
  {
    id: 'hana', name: 'Bu Hana', role: 'Bank manager', ...inside('bank', 0, -3.9, 0),
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#a2d2ff', top: '#264653', topStyle: 'suit', bottom: '#2b2d42', shoes: '#111', skirt: true },
    self: ["I'm the bank manager. I'm behind the counter.", 'Aku manajer bank. Aku di belakang meja teller.'],
    chatter: [["Save a little money every day.", 'Tabunglah sedikit uang setiap hari.']],
  },
  {
    id: 'gatot', name: 'Pak Gatot', role: 'Vault guard', ...inside('bank', 2, 1.6, 2.6),
    look: { skin: SK[4], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'police', color: '#1d3557' }, top: '#457b9d', topStyle: 'shirt', bottom: '#1d3557', shoes: '#111', width: 1.2, beard: '#1f1a1c' },
    self: ["I guard the vault. I'm wearing a blue uniform.", 'Aku menjaga brankas. Aku memakai seragam biru.'],
    chatter: [["Nobody passes without a key!", 'Tidak ada yang lewat tanpa kunci!']],
  },
  {
    id: 'dara', name: 'Kak Dara', role: 'Designer', ...inside('cowork', 1, 2, 2),
    look: { skin: SK[0], hair: '#9d4edd', hairStyle: 'ponytail', glasses: '#2b2a33', top: '#ff8fab', topStyle: 'tshirt', bottom: '#40688a', shoes: '#ffd166' },
    self: ["I'm the designer with purple hair.", 'Aku desainer berambut ungu.'],
    chatter: [["Every wall is a canvas!", 'Setiap dinding adalah kanvas!']],
  },
  {
    id: 'rangga', name: 'Pak Rangga', role: 'Hotel manager', ...inside('hotel', 0, -3, -0.1),
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', top: '#9d0208', topStyle: 'suit', trim: '#ffd166', bottom: '#2b2d42', shoes: '#111', tie: '#ffd166' },
    self: ["I'm the hotel manager in a red suit.", 'Aku manajer hotel berjas merah.'],
    chatter: [["Enjoy your stay at the Grand Hotel!", 'Selamat menikmati menginap di Grand Hotel!']],
  },
  {
    id: 'nadine', name: 'Nadine', role: 'Singer', ...inside('hotel', 4, -0.8, 1.6),
    look: { skin: SK[1], hair: '#3d2b1f', hairStyle: 'ponytail', hat: { type: 'sunhat', color: '#f6e2a8' }, top: '#e63946', topStyle: 'shirt', bottom: '#e63946', shoes: '#f6f3ea', skirt: true },
    self: ["I'm the singer in a red dress and a sun hat.", 'Aku penyanyi bergaun merah dan bertopi lebar.'],
    chatter: [["La la la... singing makes me happy!", 'La la la... bernyanyi membuatku bahagia!']],
  },
  // ================= KAMPUNG WARGA =================
  {
    id: 'pakrt', name: 'Pak RT Slamet', role: 'Neighborhood head', x: 104.4, z: -9, y: 0, ry: W,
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
  // ================= STASIUN KERETA GANTUNG =================
  {
    id: 'yusuf', name: 'Pak Yusuf', role: 'Station master', x: -85.4, z: -14.6, ry: E,
    look: { skin: SK[3], hair: '#d9d4c7', hairStyle: 'short', hat: { type: 'captain', color: '#1d3557' }, top: '#1d3557', topStyle: 'jacket', trim: '#e9c46a', bottom: '#1d3557', shoes: '#2b2a33', beard: '#d9d4c7' },
    self: ["I'm the station master. I check the cable cars, not parcels.", 'Aku kepala stasiun. Aku mengurus kereta gantung, bukan paket.'],
    chatter: [["The cable car goes to Taman Ria and back all day!", 'Kereta gantung bolak-balik ke Taman Ria sepanjang hari!'], ["Please stand behind the yellow line.", 'Harap berdiri di belakang garis kuning.']],
  },
  {
    id: 'surya', name: 'Pak Surya', role: 'Passenger', x: -71.6, z: -23, ry: W,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', top: '#8b5e34', topStyle: 'coat', bottom: '#2b2f3a', shoes: '#3b2f2f', glasses: '#2b2a33', bag: { type: 'laptop', color: '#2b2a33' } },
    self: ["I'm waiting for my cable car. That's not mine!", 'Aku menunggu kereta gantung. Itu bukan milikku!'],
    chatter: [["I hope my cable car is on time.", 'Semoga kereta gantungku tepat waktu.'], ["I work near Taman Ria.", 'Aku bekerja di dekat Taman Ria.']],
  },
  {
    id: 'intan', name: 'Mbak Intan', role: 'Traveler', x: -71.6, z: -13, ry: W,
    look: { skin: SK[1], hair: '#6d3b2a', hairStyle: 'long', hat: { type: 'sunhat', color: '#f4a261' }, top: '#a8dadc', topStyle: 'tshirt', bottom: '#457b9d', shoes: '#f1faee', skirt: true, bag: { type: 'backpack', color: '#e76f51' } },
    self: ["I'm a tourist. That parcel isn't mine.", 'Aku turis. Paket itu bukan milikku.'],
    chatter: [["You can see the whole city from the cable car.", 'Dari kereta gantung kamu bisa melihat seluruh kota.'], ["Sit down and hold on. It goes very high!", 'Duduk dan berpeganganlah. Tinggi sekali!']],
  },
  {
    id: 'gita', name: 'Mbak Gita', role: 'Cable car operator', x: 149.2, z: -60.4, ry: W,
    look: { skin: SK[2], hair: '#2b2024', hairStyle: 'ponytail', hat: { type: 'cap', color: '#9b5de5' }, top: '#9b5de5', topStyle: 'jacket', trim: '#ffd166', bottom: '#2b2f3a', shoes: '#f1faee', headphones: '#ffd166' },
    self: ["I run the mini station. My uniform is purple!", 'Aku mengurus stasiun mini. Seragamku ungu!'],
    chatter: [["Next stop: the City Center!", 'Perhentian berikutnya: Pusat Kota!'], ["Please wait until the cabin stops.", 'Tunggu sampai kabinnya berhenti, ya.']],
  },
  // ================= KEBUN BINATANG =================
  {
    id: 'nia', name: 'Mbak Nia', role: 'Zoo ticket seller', x: -104.6, z: 7.6, y: 0, ry: N,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#74c69d', top: '#2d6a4f', topStyle: 'shirt', bottom: '#5e503f', shoes: '#3b2f2f', skirt: true },
    self: ["I sell the zoo tickets. That isn't for me.", 'Aku menjual tiket kebun binatang. Itu bukan untukku.'],
    chatter: [["Please don't feed the animals.", 'Tolong jangan memberi makan hewan.'], ["The penguins are the smallest animals here.", 'Pinguin adalah hewan terkecil di sini.']],
  },
  {
    id: 'dedi', name: 'Mas Dedi', role: 'Zookeeper', x: -135, z: -22.4, ry: E,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'bucket', color: '#a3b18a' }, top: '#a3b18a', topStyle: 'shirt', bottom: '#5e503f', shoes: '#3b2f2f' },
    self: ["I'm the zookeeper. I only carry food for the animals!", 'Aku penjaga kebun binatang. Aku cuma membawa makanan hewan!'],
    chatter: [["Elephants eat all day long.", 'Gajah makan sepanjang hari.'], ["The giraffe is taller than my house!", 'Jerapah lebih tinggi daripada rumahku!']],
  },
  {
    id: 'ratih', name: 'Dr. Ratih', role: 'Zoo vet', x: -116.5, z: -21.9, ry: W,
    look: { skin: SK[0], hair: '#6d3b2a', hairStyle: 'ponytail', glasses: '#2d6a4f', top: '#ffffff', topStyle: 'coat', trim: '#74c69d', bottom: '#2d6a4f', shoes: '#f6f3ea' },
    self: ["I'm the animal doctor. I'm waiting for something else.", 'Aku dokter hewan. Aku menunggu barang lain.'],
    chatter: [["A healthy animal is a happy animal.", 'Hewan yang sehat adalah hewan yang bahagia.'], ["The baby elephant is growing fast.", 'Bayi gajah itu tumbuh cepat.']],
  },
  {
    id: 'bimo', name: 'Bimo', role: 'Photographer', x: -108, z: -22.4, ry: N,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'shaggy', hat: { type: 'beret', color: '#c1121f' }, top: '#3d405b', topStyle: 'jacket', trim: '#e9c46a', bottom: '#5c677d', shoes: '#e63946', bag: { type: 'messenger', color: '#8a5a3c' } },
    self: ["I'm a photographer with a red beret. That's not mine.", 'Aku fotografer dengan baret merah. Itu bukan milikku.'],
    chatter: [["Shh! The lion is sleeping. Perfect photo!", 'Ssst! Singanya tidur. Foto yang sempurna!'], ["Orangutans are smarter than you think.", 'Orangutan lebih pintar daripada dugaanmu.']],
  },
  {
    id: 'gilang', name: 'Gilang', role: 'Young visitor', x: -140.5, z: 3.7, y: 0, ry: S,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'spiky', top: '#ffd166', topStyle: 'tshirt', bottom: '#457b9d', shoes: '#e63946', scale: 0.8, bag: { type: 'backpack', color: '#2a9d8f' } },
    self: ["I'm just watching the penguins!", 'Aku cuma menonton pinguin!'],
    chatter: [["Penguins walk like my little brother!", 'Pinguin berjalan seperti adikku!'], ["Which animal do you like best?", 'Hewan mana yang paling kamu suka?']],
  },
  {
    id: 'komang', name: 'Bli Komang', role: 'Reptile guide', x: -114.5, z: 3.7, y: 0, ry: S,
    look: { skin: SK[4], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'headband', color: '#f4a261' }, top: '#f4a261', topStyle: 'shirt', bottom: '#6b4f3a', shoes: '#3b2f2f', beard: '#1f1a1c' },
    self: ["I look after the Komodo dragons. That's not for me.", 'Aku merawat komodo. Itu bukan untukku.'],
    chatter: [["Komodo dragons are the biggest lizards in the world.", 'Komodo adalah kadal terbesar di dunia.'], ["They look slow, but they can run fast!", 'Mereka kelihatan lambat, tapi bisa lari cepat!']],
  },
  // ================= TAMAN BUNGA =================
  {
    id: 'melati', name: 'Bu Melati', role: 'Gardener', x: -107.2, z: 47.5, ry: W,
    look: { skin: SK[2], hair: '#2b2024', hairStyle: 'bun', hat: { type: 'straw', color: '#e9c46a' }, top: '#ff8fab', topStyle: 'shirt', apron: '#52b788', bottom: '#5e503f', shoes: '#2d6a4f' },
    self: ["I'm the gardener. I give flowers, I don't get them!", 'Aku tukang kebun. Aku memberi bunga, bukan menerimanya!'],
    chatter: [["Water the flowers in the morning.", 'Siram bunga di pagi hari.'], ["Roses are red, and these ones smell wonderful.", 'Mawar itu merah, dan yang ini harum sekali.']],
  },
  {
    id: 'jaka', name: 'Pak Jaka', role: 'Boatman', x: -111.4, z: 40, y: 0, ry: E,
    look: { skin: SK[4], hair: '#8d8d8d', hairStyle: 'short', hat: { type: 'captain', color: '#ffffff' }, top: '#ffffff', topStyle: 'tshirt', trim: '#1d4e89', bottom: '#1d4e89', shoes: '#f6f3ea', beard: '#8d8d8d' },
    self: ["I'm the boatman. I'm only waiting for passengers.", 'Aku tukang perahu. Aku cuma menunggu penumpang.'],
    chatter: [["The swan boats go around the island.", 'Perahu angsa berkeliling pulau.'], ["Sit down slowly, please. The boat moves!", 'Duduk pelan-pelan, ya. Perahunya bergoyang!']],
  },
  {
    id: 'oma', name: 'Oma Ros', role: 'Grandmother', x: -131, z: 56.4, ry: N, pose: 'sit',
    look: { skin: SK[1], hair: '#e5e5e5', hairStyle: 'bun', glasses: '#9d4edd', scarf: '#c8b6ff', top: '#9d8cd6', topStyle: 'coat', bottom: '#5c5470', shoes: '#3b2f2f', skirt: true },
    self: ["I'm just an old lady looking at the lake, dear.", 'Oma cuma nenek yang memandangi danau, Nak.'],
    chatter: [["I met my husband by this lake.", 'Oma bertemu suami Oma di danau ini.'], ["Flowers make every day better.", 'Bunga membuat setiap hari lebih baik.']],
  },
  {
    id: 'kirana', name: 'Kirana', role: 'Artist', x: -122, z: 59, ry: N,
    look: { skin: SK[1], hair: '#3d2b1f', hairStyle: 'long', hat: { type: 'beret', color: '#f15bb5' }, top: '#577590', topStyle: 'shirt', apron: '#fdf6e3', bottom: '#3d405b', shoes: '#f4a261', held: 'brush' },
    self: ["I'm painting the lake. That's not for me!", 'Aku sedang melukis danau. Itu bukan untukku!'],
    chatter: [["The light on the water is beautiful today.", 'Cahaya di atas air indah sekali hari ini.'], ["Pink and purple are my favorite colors.", 'Merah muda dan ungu warna favoritku.']],
  },
  {
    id: 'tegar', name: 'Tegar', role: 'Student', x: -106.2, z: 21.7, ry: W,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'shaggy', top: '#e76f51', topStyle: 'hoodie', bottom: '#264653', shoes: '#ffd166', scale: 0.92, headphones: '#2b2a33' },
    self: ["I help in the greenhouse. It isn't for me.", 'Aku membantu di rumah kaca. Itu bukan untukku.'],
    chatter: [["This little plant is mine!", 'Tanaman kecil ini milikku!'], ["I used to play games all day.", 'Dulu aku main game seharian.']],
  },
  {
    id: 'made', name: 'Pak Made', role: 'Windmill keeper', x: -144, z: 23.6, ry: S,
    look: { skin: SK[4], hair: '#cfcfcf', hairStyle: 'bald', beard: '#e5e5e5', top: '#c8553d', topStyle: 'shirt', bottom: '#5e503f', shoes: '#3b2f2f', hat: { type: 'songkok', color: '#1f1f27' } },
    self: ["I look after the windmill. I didn't order that.", 'Aku merawat kincir angin. Aku tidak memesan itu.'],
    chatter: [["No wind, no water. The windmill does the work!", 'Tak ada angin, tak ada air. Kincir yang bekerja!'], ["Bees are a gardener's best friends.", 'Lebah adalah sahabat tukang kebun.']],
  },
  // ================= TROWONGAN BAWAH TANAH =================
  {
    id: 'wiryo', name: 'Pak Wiryo', role: 'Tunnel keeper', x: -74.4, z: -26.6, ry: W,
    look: { skin: SK[3], hair: '#cfcfcf', hairStyle: 'short', beard: '#d9d4c7', hat: { type: 'beanie', color: '#5b4a6b' }, top: '#4a4038', topStyle: 'coat', trim: '#c9a24b', bottom: '#2f2b28', shoes: '#1f1b1a', held: 'cane' },
    self: ['I look after the tunnel gate. I never get parcels.', 'Aku menjaga gerbang trowongan. Aku tidak pernah dapat paket.'],
    chatter: [['Stay near the candle stands. Ghosts hate the light!', 'Tetaplah dekat tempat lilin. Hantu benci cahaya!'], ['If you see a pocong, stop and look at it. It will go away!', 'Kalau melihat pocong, berhenti dan tatap dia. Dia akan pergi!'], ['Is the hairy giant chasing you? Run! He is slower than you.', 'Dikejar raksasa berbulu? Lari! Dia lebih lambat darimu.']],
  },
  {
    id: 'laras', name: 'Bu Laras', role: 'Museum curator', x: 98.6, z: -78.2, ry: W,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', glasses: '#a4303f', top: '#6d2e46', topStyle: 'suit', bottom: '#2b2430', shoes: '#1d1a22', skirt: true, scarf: '#d5b9b2' },
    self: ["I'm the museum curator. I collect old things, not parcels.", 'Aku kurator museum. Aku mengumpulkan benda kuno, bukan paket.'],
    chatter: [['The tunnel is more than one hundred years old.', 'Trowongan itu berumur lebih dari seratus tahun.'], ['Every old building has a secret.', 'Setiap bangunan tua punya rahasia.']],
  },
  {
    id: 'galih', name: 'Galih', role: 'Lost student', x: ROOMS.library.x - 2.4, z: ROOMS.library.z + 2.6, ry: S, under: true,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'spiky', top: '#f2c230', topStyle: 'raincoat', trim: '#ffffff', bottom: '#33415c', shoes: '#8d3b2f', scale: 0.92, bag: { type: 'backpack', color: '#3a7d6b' } },
    self: ["That isn't mine. I only want to go home!", 'Itu bukan punyaku. Aku cuma mau pulang!'],
    chatter: [['Did you hear that noise?', 'Kamu dengar suara itu?'], ['I am safe here. Ghosts never come into the library.', 'Aku aman di sini. Hantu tidak pernah masuk perpustakaan.']],
  },
  {
    id: 'bagas', name: 'Dr. Bagas', role: 'Archaeologist', x: ROOMS.chapel.x + 2.6, z: ROOMS.chapel.z + 2.6, ry: N - 0.6, under: true,
    look: { skin: SK[2], hair: '#3d2b1f', hairStyle: 'short', beard: '#3d2b1f', hat: { type: 'bucket', color: '#a68a64' }, top: '#b08968', topStyle: 'shirt', bottom: '#6b5b45', shoes: '#4a3728', glasses: '#2b2a33', bag: { type: 'messenger', color: '#6f4e37' }, held: 'brush' },
    self: ["I'm an archaeologist. I only take things that are very old!", 'Aku arkeolog. Aku hanya mengambil benda yang sangat tua!'],
    chatter: [['These stones are older than the city.', 'Batu-batu ini lebih tua dari kota.'], ['I was digging when my lamp went out.', 'Aku sedang menggali ketika lampuku padam.']],
  },
  {
    id: 'clara', name: 'Noni Clara', role: 'Friendly ghost', x: ROOMS.music.x - 1.6, z: ROOMS.music.z + 0.6, ry: S, under: true,
    look: { skin: '#cfd8dc', hair: '#e3dfcf', hairStyle: 'long', hat: { type: 'sunhat', color: '#dfe6e9' }, top: '#eef2f3', topStyle: 'coat', trim: '#a9c5cf', bottom: '#dfe6e9', shoes: '#b2bec3', skirt: true },
    self: ['Nobody has sent me a parcel for one hundred years...', 'Sudah seratus tahun tidak ada yang mengirimiku paket...'],
    chatter: [['Please do not be afraid of me.', 'Tolong jangan takut padaku.'], ['I still love music, even now.', 'Aku masih suka musik, bahkan sekarang.']],
  },
  {
    id: 'jaga', name: 'Ki Jaga', role: 'Night watchman (friendly ghost)', x: ROOMS.watchroom.x + 0.4, z: ROOMS.watchroom.z + 0.6, ry: W, under: true,
    look: { skin: '#c4d0cc', hair: '#e6e2d6', hairStyle: 'short', beard: '#e6e2d6', hat: { type: 'bucket', color: '#4a5a6e' }, top: '#5b6b84', topStyle: 'coat', trim: '#c9a23b', bottom: '#46505f', shoes: '#3b3f48' },
    self: ['A parcel for me? No, nobody knows I am here.', 'Paket untukku? Tidak, tidak ada yang tahu aku di sini.'],
    chatter: [['I still walk around at night. It is my job.', 'Aku masih berkeliling di malam hari. Itu tugasku.'], ['Keep your candle bright, young courier.', 'Jaga lilinmu tetap terang, kurir muda.']],
  },
  // ================= SEA WORLD =================
  {
    id: 'bahar', name: 'Pak Bahar', role: 'Sea World gatekeeper', x: -91, z: 48.6, ry: N,
    look: { skin: SK[3], hair: '#d9d9d9', hairStyle: 'short', hat: { type: 'captain', color: '#ffffff' }, top: '#0f6f94', topStyle: 'coat', trim: '#ffd166', bottom: '#1d3557', shoes: '#2b2a33', beard: '#e5e5e5' },
    self: ['I open the gate of Sea World. I work above the ground!', 'Aku membuka gerbang Sea World. Aku bekerja di atas tanah!'],
    chatter: [['Hold the handrail on the stairs, please.', 'Pegang pegangan tangga, ya.'], ['The exit is far away, near the kampung!', 'Pintu keluarnya jauh di sana, dekat kampung!']],
  },
  {
    id: 'marina', name: 'Kak Marina', role: 'Sea World guide', ...sea('lobby', 3, -5.6), ry: S,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'long', hat: { type: 'cap', color: '#ffffff' }, top: '#2ec4b6', topStyle: 'tshirt', bottom: '#1d3557', shoes: '#f6f3ea' },
    self: ['I am the guide with a turquoise shirt. I work in the lobby.', 'Aku pemandu berbaju biru toska. Aku bekerja di lobi.'],
    chatter: [['Do not knock on the glass, please.', 'Tolong jangan mengetuk kacanya.'], ['Turn left for the river fish, or go straight to the reef.', 'Belok kiri untuk ikan sungai, atau lurus ke terumbu karang.']],
  },
  {
    id: 'arya', name: 'Kak Arya', role: 'New reef keeper', ...sea('reef', 5, 1), ry: W,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'spiky', top: '#f28482', topStyle: 'tshirt', apron: '#ffffff', bottom: '#33415c', shoes: '#e63946' },
    self: ['I take care of the coral reef. I am new here.', 'Aku merawat terumbu karang. Aku baru di sini.'],
    chatter: [['Coral is an animal, not a plant!', 'Karang itu hewan, bukan tumbuhan!'], ['This room has the most colors.', 'Ruangan ini paling berwarna.']],
  },
  {
    id: 'nala', name: 'Kak Nala', role: 'Diver', ...sea('ocean', 9, 4), ry: N,
    look: { skin: SK[2], hair: '#3d2b1f', hairStyle: 'bun', hat: { type: 'headband', color: '#d62828' }, top: '#1f2430', topStyle: 'jacket', trim: '#48cae4', bottom: '#1f2430', shoes: '#48cae4', bag: { type: 'backpack', color: '#ffb703' } },
    self: ['I am the diver with a red headband.', 'Aku penyelam dengan ikat kepala merah.'],
    chatter: [['The dolphins know my voice.', 'Lumba-lumba mengenali suaraku.'], ['Yesterday I swam next to the whale!', 'Kemarin aku berenang di samping paus!']],
  },
  {
    id: 'koral', name: 'Koral', role: 'Happy kid', ...sea('dome', 5, 5), ry: N,
    look: { skin: SK[1], hair: '#1f1a1c', hairStyle: 'pigtails', top: '#ff9f1c', topStyle: 'tshirt', pattern: { type: 'stripes', color: '#ffffff' }, bottom: '#3a86ff', shoes: '#ffd60a', scale: 0.78 },
    self: ['I am only seven! Nobody sends me parcels.', 'Umurku baru tujuh! Tidak ada yang mengirimiku paket.'],
    chatter: [['The shark smiled at me!', 'Hiunya tersenyum padaku!'], ['I want to live under the sea!', 'Aku mau tinggal di bawah laut!']],
  },
  {
    id: 'pandu', name: 'Mas Pandu', role: 'Photographer', ...sea('jelly', 6.6, 0.4), ry: W,
    look: { skin: SK[3], hair: '#3d2b1f', hairStyle: 'short', hat: { type: 'beret', color: '#2b2d42' }, glasses: '#2b2a33', top: '#8d99ae', topStyle: 'jacket', bottom: '#3d405b', shoes: '#2b2a33', bag: { type: 'messenger', color: '#6f4e37' } },
    self: ['I am a photographer. I only carry a camera.', 'Aku fotografer. Aku hanya membawa kamera.'],
    chatter: [['Please turn off your flash.', 'Tolong matikan lampu kilatmu.'], ['Purple light is my favorite.', 'Cahaya ungu favoritku.']],
  },
  {
    id: 'salma', name: 'Salma', role: 'Shy girl', ...sea('seahorse', -6, -1), ry: S,
    look: { skin: SK[0], hair: '#5c3d2e', hairStyle: 'long', top: '#8e5cc4', topStyle: 'hoodie', bottom: '#40688a', shoes: '#f1ece0', scale: 0.84 },
    self: ['Um... I am the girl with the purple hoodie.', 'Em... aku gadis berhoodie ungu.'],
    chatter: [['Seahorses hold tails. That is so sweet.', 'Kuda laut saling bergandengan ekor. Manis sekali.'], ['It is quiet here. I like it.', 'Di sini tenang. Aku suka.']],
  },
  {
    id: 'badu', name: 'Pak Badu', role: 'Security guard', ...sea('deep', -5, 4), ry: E,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'police', color: '#22325c' }, top: '#5b7db1', topStyle: 'shirt', bottom: '#22325c', shoes: '#111111', tie: '#111111' },
    self: ['I am the security guard. I never sleep at work!', 'Aku satpam. Aku tidak pernah tidur saat bekerja!'],
    chatter: [['It is dark here, but it is not scary.', 'Di sini gelap, tapi tidak menakutkan.'], ['I check every door at nine o\'clock.', 'Aku memeriksa setiap pintu jam sembilan.']],
  },
  {
    id: 'tirta', name: 'Mas Tirta', role: 'Touch pool keeper', ...sea('touch', 6.4, 2), ry: W,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', hat: { type: 'bucket', color: '#2d6a4f' }, top: '#f6f3ea', topStyle: 'tshirt', apron: '#2f7fb8', bottom: '#5c677d', shoes: '#ffb703' },
    self: ['I am the keeper with a green bucket hat.', 'Aku penjaga bertopi ember hijau.'],
    chatter: [['Wash your hands first, please.', 'Cuci tangan dulu, ya.'], ['Use two fingers, not your whole hand.', 'Pakai dua jari, jangan seluruh tangan.']],
  },
  {
    id: 'farel', name: 'Farel', role: 'Young swimmer', ...sea('rivers', -3, 3), ry: N,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'spiky', top: '#d62828', topStyle: 'tshirt', bottom: '#1d3557', shoes: '#f1ece0', scale: 0.88 },
    self: ['I am a swimmer with a red shirt. That is not for me.', 'Aku perenang berbaju merah. Itu bukan untukku.'],
    chatter: [['I can swim across our river twice!', 'Aku bisa menyeberangi sungai kami dua kali!'], ['The arapaima is longer than me!', 'Arapaima lebih panjang daripadaku!']],
  },
  {
    id: 'samudra', name: 'Dr. Samudra', role: 'Marine biologist', ...sea('lab', -1, 5), ry: S,
    look: { skin: SK[1], hair: '#6c6c6c', hairStyle: 'short', glasses: '#1d4e89', top: '#ffffff', topStyle: 'coat', trim: '#48cae4', bottom: '#40688a', shoes: '#2b2a33' },
    self: ['I am a marine biologist with a white coat.', 'Aku ahli biologi laut berjas putih.'],
    chatter: [['More than half of our air comes from the ocean.', 'Lebih dari separuh udara kita berasal dari laut.'], ['We call a baby shark a pup.', 'Bayi hiu disebut "pup".']],
  },
  {
    id: 'gina', name: 'Mbak Gina', role: 'Gift shop owner', ...sea('shop', 2, -5.2), ry: S,
    look: { skin: SK[0], hair: '#2b2024', hairStyle: 'bun', hijab: '#9ad1d4', top: '#f6f3ea', topStyle: 'shirt', apron: '#f4c430', bottom: '#6d597a', shoes: '#3b2f2f', skirt: true },
    self: ['I wear a yellow apron. I sell souvenirs.', 'Aku memakai celemek kuning. Aku menjual suvenir.'],
    chatter: [['Every toy shark is ten thousand rupiah.', 'Setiap boneka hiu sepuluh ribu rupiah.'], ['The exit stairs are behind me, on the right.', 'Tangga keluar ada di dekat sini, di sebelah timur.']],
  },
  // ----- Pegunungan Salju -----
  {
    id: 'salwa', name: 'Ranger Salwa', role: 'Mountain ranger', x: -166, z: -6, ry: S,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#d8c9a3', top: '#2d6a4f', topStyle: 'coat', trim: '#ffd166', bottom: '#3d405b', shoes: '#3b2f2f' },
    self: ['I am a ranger with a green coat.', 'Aku penjaga hutan bermantel hijau.'],
    chatter: [['Wild animals are afraid of fire. If you are in danger, run to a campfire!', 'Binatang buas takut api. Kalau dalam bahaya, lari ke api unggun!'], ['Throw a snowball if a wolf comes too close.', 'Lempar bola salju kalau serigala terlalu dekat.']],
  },
  {
    id: 'erik', name: 'Kak Erik', role: 'Ski instructor', x: -182, z: -5.6, ry: S,
    look: { skin: SK[0], hair: '#b5803a', hairStyle: 'spiky', top: '#f4722b', topStyle: 'jacket', trim: '#ffffff', bottom: '#1d3557', shoes: '#2b2a33', scarf: '#1d3557' },
    self: ['I teach skiing. I wear a dark blue scarf.', 'Aku mengajar ski. Aku memakai syal biru tua.'],
    chatter: [['Bend your knees and look ahead!', 'Tekuk lututmu dan lihat ke depan!'], ['The slope is more than four hundred meters long.', 'Lintasannya lebih dari empat ratus meter.']],
  },
  {
    id: 'frida', name: 'Bu Frida', role: 'Inn owner', x: -204, z: -6.4, ry: S,
    look: { skin: SK[0], hair: '#a05a2c', hairStyle: 'bun', top: '#c1121f', topStyle: 'shirt', apron: '#f6f3ea', bottom: '#5c4a3d', shoes: '#3b2f2f', skirt: true },
    self: ['I own the inn. I wear a red sweater and a white apron.', 'Aku pemilik penginapan. Aku memakai sweter merah dan celemek putih.'],
    chatter: [['Every room has a fireplace.', 'Setiap kamar punya perapian.'], ['My apple cake is famous in this village.', 'Kue apelku terkenal di desa ini.']],
  },
  {
    id: 'cici', name: 'Bu Cici', role: 'Cocoa seller', x: -182, z: 8.2, ry: N,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', top: '#8a5a44', topStyle: 'shirt', apron: '#ffafcc', bottom: '#4a3f55', shoes: '#3b2f2f', skirt: true },
    self: ['I sell cocoa. I wear a pink apron.', 'Aku menjual cokelat panas. Aku memakai celemek merah muda.'],
    chatter: [['Hot cocoa with marshmallows! Who wants some?', 'Cokelat panas dengan marshmallow! Siapa mau?'], ['Be careful, the mug is hot.', 'Hati-hati, cangkirnya panas.']],
  },
  {
    id: 'hanif', name: 'Dr. Hanif', role: 'Village doctor', x: -204.5, z: 8.4, ry: N,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', glasses: '#1d1a22', top: '#ffffff', topStyle: 'coat', trim: '#4ea8de', bottom: '#40688a', shoes: '#2b2a33' },
    self: ['I am a doctor with a white coat and glasses.', 'Aku dokter berjas putih dan berkacamata.'],
    chatter: [['Wear a hat. You lose heat through your head.', 'Pakai topi. Panas tubuh hilang lewat kepala.'], ['If an animal hurts you, the rangers will bring you here.', 'Kalau kamu terluka oleh binatang, penjaga hutan akan membawamu ke sini.']],
  },
  {
    id: 'reno', name: 'Reno', role: 'New boy', x: -190, z: 9.5, ry: N,
    look: { skin: SK[1], hair: '#3b2a20', hairStyle: 'spiky', top: '#7b2cbf', topStyle: 'hoodie', bottom: '#3d405b', shoes: '#f1ece0', scarf: '#2a9d8f', scale: 0.82 },
    self: ['I am a boy with a purple hoodie. I am new here.', 'Aku anak laki-laki berhoodie ungu. Aku baru di sini.'],
    chatter: [['My hands are cold, but making snowmen is fun!', 'Tanganku dingin, tapi membuat boneka salju itu seru!'], ['Did you hear that howl?', 'Kamu dengar lolongan itu?']],
  },
  {
    id: 'burhan', name: 'Pak Burhan', role: 'Woodcutter', x: -296.5, z: -40.6, ry: S,
    look: { skin: SK[3], hair: '#6c6c6c', hairStyle: 'short', beard: '#8d8d8d', top: '#9b2226', topStyle: 'shirt', pattern: { type: 'stripes', color: '#2b2d42' }, bottom: '#3d405b', shoes: '#3b2f2f', width: 1.12 },
    self: ['I am an old woodcutter with a grey beard.', 'Aku tukang kayu tua berjenggot abu-abu.'],
    chatter: [['I have lived in this forest for forty years.', 'Aku sudah empat puluh tahun tinggal di hutan ini.'], ['Stay near the fire at night.', 'Tetaplah dekat api saat malam.']],
  },
  {
    id: 'seno', name: 'Pak Seno', role: 'Boatman', x: -218.4, z: 69.4, ry: W,
    look: { skin: SK[3], hair: '#1f1a1c', hairStyle: 'short', beard: '#2b2024', top: '#1d4e89', topStyle: 'shirt', bottom: '#5c4a3d', shoes: '#2b2a33', scarf: '#ffd60a' },
    self: ['I row the boats. I wear a blue sweater and a yellow scarf.', 'Aku mendayung perahu. Aku memakai sweter biru dan syal kuning.'],
    chatter: [['The lake is very deep in the middle.', 'Danaunya sangat dalam di tengah.'], ['Sit still, please. The boat is small.', 'Duduk yang tenang, ya. Perahunya kecil.']],
  },
  {
    id: 'zara', name: 'Kak Zara', role: 'Lantern keeper', x: -286.6, z: 75.4, ry: E,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'long', top: '#6a4c93', topStyle: 'coat', trim: '#ffd166', bottom: '#3d2c4a', shoes: '#3b2f2f', scarf: '#ff8fab' },
    self: ['I keep the lantern. I wear a purple coat and a pink scarf.', 'Aku menjaga lentera. Aku memakai mantel ungu dan syal merah muda.'],
    chatter: [['I light the lantern every evening.', 'Aku menyalakan lentera setiap sore.'], ['It is so quiet here. I love it.', 'Di sini tenang sekali. Aku suka.']],
  },
  {
    id: 'eko', name: 'Mas Eko', role: 'Gondola operator', x: -254.5, z: 119, ry: S,
    look: { skin: SK[2], hair: '#1f1a1c', hairStyle: 'short', top: '#5a189a', topStyle: 'jacket', trim: '#ffd166', bottom: '#2b2d42', shoes: '#2b2a33', hat: { type: 'cap', color: '#5a189a' } },
    self: ['I work at the gondola. I wear a purple cap.', 'Aku bekerja di gondola. Aku memakai topi ungu.'],
    chatter: [['The next gondola comes in less than a minute.', 'Gondola berikutnya datang kurang dari semenit lagi.'], ['It takes forty-four seconds to reach the summit.', 'Butuh empat puluh empat detik untuk sampai ke puncak.']],
  },
  {
    id: 'galang', name: 'Mas Galang', role: 'Mountain photographer', x: -380, z: -107, ry: S,
    look: { skin: SK[2], hair: '#2b2024', hairStyle: 'short', top: '#fb8500', topStyle: 'jacket', trim: '#023047', bottom: '#4a4e69', shoes: '#3b2f2f', hat: { type: 'beanie', color: '#2a9d8f' }, bag: { type: 'backpack', color: '#6b705c' } },
    self: ['I am a photographer. I wear an orange jacket and a green hat.', 'Aku fotografer. Aku memakai jaket oranye dan topi hijau.'],
    chatter: [['The view is best in the morning.', 'Pemandangannya paling bagus di pagi hari.'], ['You can see the whole city from up here!', 'Kamu bisa melihat seluruh kota dari sini!']],
  },
  {
    id: 'wilda', name: 'Dr. Wilda', role: 'Wildlife researcher', x: -364.5, z: 110, ry: W,
    look: { skin: SK[1], hair: '#2b2024', hairStyle: 'bun', hijab: '#577590', top: '#277da1', topStyle: 'coat', trim: '#f6f3ea', bottom: '#4a4e69', shoes: '#3b2f2f', held: 'binoculars' },
    self: ['I study animals. I wear a blue coat and carry binoculars.', 'Aku meneliti hewan. Aku memakai mantel biru dan membawa teropong.'],
    chatter: [['White tigers are very rare.', 'Harimau putih sangat langka.'], ['Bears are slow to get angry, but fast when they run.', 'Beruang tidak cepat marah, tapi cepat saat berlari.']],
  },
  {
    id: 'lila', name: 'Lila', role: 'Little camper', x: -365.5, z: 103.4, ry: W,
    look: { skin: SK[0], hair: '#3b2a20', hairStyle: 'ponytail', top: '#ffd60a', topStyle: 'jacket', trim: '#e76f51', bottom: '#e76f51', shoes: '#3b2f2f', scale: 0.74 },
    self: ['I am a little girl with a yellow jacket and a ponytail.', 'Aku anak perempuan berjaket kuning dengan rambut dikuncir.'],
    chatter: [['We sleep in a tent! It is an adventure.', 'Kami tidur di tenda! Ini petualangan.'], ['I am not afraid of the tigers. Well... a little.', 'Aku tidak takut harimau. Yah... sedikit.']],
  },
];

export const NPC_BY_ID: Record<string, NpcDef> = Object.fromEntries(NPCS.map((n) => [n.id, n]));
