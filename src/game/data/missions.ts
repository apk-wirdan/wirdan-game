import type { ZoneId } from '../../world/city';
import { ROOMS, type SecretId } from '../../world/tunnelMap';
import { SEA_MISSIONS } from './seaMissions';
import { SNOW_MISSIONS } from './snowMissions';
import { spotIn } from '../../world/officeMap';

/** [English, Indonesia, pembicara opsional ('wira' atau id NPC)] */
export type DLine = [string, string, string?];

export interface Option { t: string; ok?: boolean; r: DLine }

export interface Parcel { id: string; label: string; labelId: string }

export type Step =
  | { type: 'talk'; npc: string; lines: DLine[]; obj: string }
  | { type: 'pickup'; npc: string; lines: DLine[]; parcel: Parcel; obj: string }
  | { type: 'deliver'; parcel: string; target: string; thanks: DLine[]; obj?: string }
  | { type: 'choice'; npc: string; intro: DLine[]; q: DLine; options: Option[]; after?: DLine[]; gives?: Parcel; obj: string }
  | { type: 'quiz'; q: string; options: Option[] }
  | { type: 'listen'; from: string; note: string; noteId: string; spot: string; arrive: DLine; obj: string }
  | { type: 'collect'; items: /** [x, z, tinggi lantai?] — tinggi diisi di dalam gedung */ [number, number, number?][]; what: string; obj: string;
      /** nama tunggal untuk notifikasi, mis. 'a shirt' */ one?: string; color?: string; size?: [number, number, number]; lift?: number; /** barangnya di trowongan */ under?: boolean }
  /** naik wahana, perosotan, trampolin, perahu, atau kereta gantung sampai selesai; 'tunnel' = menyeberangi trowongan dari gerbang ke gerbang */
  /**
   * teka-teki di depan pintu ruangan rahasia `opens`:
   *  plates = injak lempeng bergambar berurutan (`answer` = urutannya), code = kunci angka (`answer` = angkanya),
   *  candles = nyalakan semua lilin (`answer` = keadaan awal, 1 = menyala)
   */
  | { type: 'puzzle'; kind: 'plates' | 'code' | 'candles'; opens: SecretId; clue: DLine[]; answer: number[]; solved: DLine; obj: string }
  /** datangi akuarium di Sea World lalu tekan tombol bicara: memotret, memberi makan, memeriksa, atau menyentuh (`tanks` = id di world/seaMap.ts) */
  | { type: 'tank'; act: 'photo' | 'feed' | 'check' | 'touch'; tanks: string[]; obj: string }
  | { type: 'ride'; ride: 'ferris' | 'carousel' | 'swing' | 'slide' | 'trampoline' | 'boat' | 'cablecar' | 'tunnel' | 'aquarium' | SnowRide; npc: string; obj: string; after?: DLine[] };

/** kegiatan di Pegunungan Salju; 'slalom' = ski melewati minimal 10 gawang, 'scare…' = mengusir binatang buas dengan bola salju */
export type SnowRide = 'ski' | 'slalom' | 'snowgondola' | 'snowboat' | 'scarewolf' | 'scarebear' | 'scaretiger';

export interface Mission {
  id: string;
  title: string;
  meaning: string;
  meaningId: string;
  example: string;
  zone: ZoneId;
  level: 'A1' | 'A2' | 'B1';
  requires: string[];
  steps: Step[];
  xp: number;
  coins: number;
  item?: string;
  words: string[];
}

const quiz = (idiom: string, right: string, w1: string, w2: string, why: string): Step => ({
  // urutan diacak saat ditampilkan
  type: 'quiz',
  q: `What does "${idiom}" mean?`,
  options: [
    { t: right, ok: true, r: ['Correct! ' + why, 'Benar! Kamu memahami idiomnya.'] },
    { t: w1, r: ['Not quite. Think about how the idiom was used in the story.', 'Belum tepat. Ingat bagaimana idiom ini dipakai dalam cerita.'] },
    { t: w2, r: ["Hmm, no. Idioms don't mean exactly what the words say!", 'Hmm, bukan. Idiom tidak berarti persis seperti kata-katanya!'] },
  ] as Option[],
});

export const MISSIONS: Mission[] = [
  // ======================= PUSAT KOTA (Daily Life) =======================
  {
    id: 'm1', title: 'Hit the road', meaning: 'to start a journey; to leave', meaningId: 'berangkat; memulai perjalanan',
    example: "It's late. Let's hit the road!", zone: 'downtown', level: 'A1', requires: [], xp: 40, coins: 25, words: ['parcel', 'deliver', 'baker', 'label'],
    steps: [
      { type: 'talk', npc: 'sari', obj: 'Talk to Bu Sari at the Post Office', lines: [
        ['Good morning, Wira! Welcome to your first day as a city courier!', 'Selamat pagi, Wira! Selamat datang di hari pertamamu sebagai kurir kota!'],
        ['Good morning, Bu Sari! I\'m ready to work.', 'Selamat pagi, Bu Sari! Aku siap bekerja.', 'wira'],
        ['Great! Every parcel has a label. Read it carefully — it tells you WHO and WHERE.', 'Bagus! Setiap paket punya label. Baca dengan teliti — label memberi tahu SIAPA dan DI MANA.'],
      ] },
      { type: 'pickup', npc: 'sari', obj: 'Take your first parcel from Bu Sari', lines: [
        ['Here is your first parcel. It\'s for the bakery across the plaza.', 'Ini paket pertamamu. Untuk toko roti di seberang plaza.'],
        ['Time to hit the road!', 'Saatnya berangkat!'],
      ], parcel: { id: 'p_flour', label: 'To: Pak Budi, the baker.\nHe is wearing a white chef\'s hat.\nBAKERY — across the fountain plaza.', labelId: 'Untuk: Pak Budi, tukang roti. Dia memakai topi koki putih. TOKO ROTI — di seberang plaza air mancur.' } },
      { type: 'deliver', parcel: 'p_flour', target: 'budi', thanks: [
        ['Ah, my flour! Thank you, young man. You are very fast!', 'Ah, tepungku! Terima kasih, anak muda. Kamu cepat sekali!'],
      ] },
    ],
  },
  {
    id: 'm2', title: 'A piece of cake', meaning: 'something very easy', meaningId: 'sesuatu yang sangat mudah',
    example: 'The test was a piece of cake!', zone: 'downtown', level: 'A1', requires: ['m1'], xp: 50, coins: 30, item: 'hat_cap_yellow', words: ['polite', 'bench', 'fountain', 'wearing'],
    steps: [
      { type: 'choice', npc: 'budi', obj: 'Talk to Pak Budi at the Bakery', intro: [
        ['Wira! I baked a special cake for my old friend.', 'Wira! Aku memanggang kue spesial untuk teman lamaku.'],
      ], q: ['Would you like to try a little piece first?', 'Mau mencoba sepotong kecil dulu?'], options: [
        { t: 'Yes, please. Thank you!', ok: true, r: ['Such a polite young man! Here you go.', 'Anak muda yang sopan! Silakan.'] },
        { t: 'Give me cake.', r: ['Hmm... that sounds a little rude. Try a polite answer with "please".', 'Hmm... itu terdengar agak kasar. Coba jawaban sopan dengan "please".'] },
        { t: 'Yes, I likes cake.', r: ['Almost! With "I", we say "I like", not "I likes".', 'Hampir! Dengan "I", kita bilang "I like", bukan "I likes".'] },
      ], after: [['Now, please take this cake to my friend.', 'Sekarang, tolong antar kue ini ke temanku.']],
      gives: { id: 'p_cake', label: 'For: Grandpa Harun.\nHe is wearing a gray cap.\nHe is sitting on a bench near the FOUNTAIN.', labelId: 'Untuk: Kakek Harun. Dia memakai topi abu-abu. Dia duduk di bangku dekat AIR MANCUR.' } },
      { type: 'deliver', parcel: 'p_cake', target: 'harun', thanks: [
        ['A cake from Budi? How kind! Finding me was a piece of cake, right?', 'Kue dari Budi? Baik sekali! Menemukanku sangat mudah, kan?'],
      ] },
      quiz('a piece of cake', 'Something very easy', 'A small dessert', 'A birthday party', '"A piece of cake" means something is very easy.'),
    ],
  },
  {
    id: 'm3', title: 'Under the weather', meaning: 'feeling a little sick', meaningId: 'sedang kurang enak badan',
    example: "I'm under the weather, so I'll stay home today.", zone: 'downtown', level: 'A1', requires: ['m1'], xp: 50, coins: 30, item: 'shoes_blue', words: ['medicine', 'pharmacy', 'cold', 'apron'],
    steps: [
      { type: 'talk', npc: 'tari', obj: 'Visit Bu Tari at the Market', lines: [
        ['Achoo! Oh, Wira... I feel a bit under the weather today.', 'Hatchi! Oh, Wira... aku agak kurang enak badan hari ini.'],
        ['Could you get me some medicine for a cold from the pharmacy?', 'Bisa belikan aku obat pilek dari apotek?'],
      ] },
      { type: 'choice', npc: 'maya', obj: 'Ask for medicine at the Pharmacy', intro: [['Hello! Welcome to the pharmacy.', 'Halo! Selamat datang di apotek.']],
        q: ['How can I help you?', 'Ada yang bisa saya bantu?'], options: [
          { t: 'Can I have some medicine for a cold, please?', ok: true, r: ['Of course. One tablet after meals, three times a day.', 'Tentu. Satu tablet setelah makan, tiga kali sehari.'] },
          { t: 'Can I has some medicine?', r: ['Careful! After "can", use the base verb: "Can I HAVE...".', 'Hati-hati! Setelah "can", pakai kata kerja dasar: "Can I HAVE...".'] },
          { t: 'Medicine. Now.', r: ['That sounds rude. Try a full, polite question.', 'Itu terdengar kasar. Coba kalimat tanya yang lengkap dan sopan.'] },
        ],
        gives: { id: 'p_medicine', label: 'For: Bu Tari.\nShe is wearing a GREEN apron.\nShe sells fruit at the MARKET.', labelId: 'Untuk: Bu Tari. Dia memakai celemek HIJAU. Dia menjual buah di PASAR.' } },
      { type: 'deliver', parcel: 'p_medicine', target: 'tari', thanks: [['Thank you, dear. I\'ll feel better soon!', 'Terima kasih, Nak. Aku akan segera membaik!']] },
      quiz('under the weather', 'Feeling a little sick', 'Standing in the rain', 'Watching the news', 'If you are under the weather, you feel a little ill.'),
    ],
  },
  {
    id: 'm4', title: 'Keep an eye on', meaning: 'to watch something carefully', meaningId: 'mengawasi dengan saksama',
    example: 'Can you keep an eye on my bag?', zone: 'downtown', level: 'A2', requires: ['m2'], xp: 60, coins: 35, item: 'bag_green', words: ['lost', 'behind', 'next to', 'trash bin'],
    steps: [
      { type: 'talk', npc: 'joko', obj: 'Talk to Officer Joko near the fountain', lines: [
        ['Wira! A little girl lost her cat. I must keep an eye on the traffic here.', 'Wira! Seorang anak kehilangan kucingnya. Aku harus mengawasi lalu lintas di sini.'],
        ['She sent a voice note. Please listen and help her!', 'Dia mengirim pesan suara. Tolong dengarkan dan bantu dia!'],
      ] },
      { type: 'listen', from: 'Lina', spot: 'cat', obj: 'Listen to Lina\'s voice note and find the cat',
        note: "Hi, it's Lina! My cat Mimi is orange. I last saw her behind the library, next to the big blue trash bin. The library is on Main Street, west of the post office.",
        noteId: 'Hai, ini Lina! Kucingku Mimi berwarna oranye. Terakhir kulihat dia di belakang perpustakaan, di sebelah tempat sampah biru besar. Perpustakaan ada di Main Street, sebelah barat kantor pos.',
        arrive: ['Found her! An orange cat next to the blue trash bin.', 'Ketemu! Kucing oranye di sebelah tempat sampah biru.'] },
      { type: 'talk', npc: 'lina', obj: 'Tell Lina you found Mimi', lines: [
        ['I found Mimi! She\'s behind the library.', 'Aku menemukan Mimi! Dia di belakang perpustakaan.', 'wira'],
        ['Really? Thank you so much! I\'ll keep an eye on her from now on!', 'Sungguh? Terima kasih banyak! Mulai sekarang aku akan mengawasinya!'],
      ] },
      quiz('keep an eye on', 'To watch carefully', 'To close one eye', 'To buy new glasses', 'To keep an eye on something means to watch it carefully.'),
    ],
  },
  // ======================= PELABUHAN (Travel & Directions) =======================
  {
    id: 'm5', title: 'Missed the boat', meaning: 'missed a chance or opportunity', meaningId: 'kehilangan kesempatan',
    example: 'The sale ended yesterday — I missed the boat.', zone: 'harbor', level: 'A2', requires: ['m1'], xp: 60, coins: 35, item: 'hat_bucket', words: ['ferry', 'timetable', 'leave', 'tourist'],
    steps: [
      { type: 'talk', npc: 'kevin', obj: 'Help the tourist at the Ferry Ticket office', lines: [
        ['Excuse me! I think I missed the boat... The ferry left without me!', 'Permisi! Sepertinya aku ketinggalan kapal... Ferinya berangkat tanpa aku!'],
        ['I don\'t speak Indonesian. Can you ask the ticket officer about the next ferry?', 'Aku tidak bisa bahasa Indonesia. Bisakah kamu tanyakan feri berikutnya ke petugas tiket?'],
      ] },
      { type: 'choice', npc: 'ayu', obj: 'Ask the ticket officer about the next ferry', intro: [['Good afternoon!', 'Selamat siang!']],
        q: ['How can I help you?', 'Ada yang bisa saya bantu?'], options: [
          { t: 'Excuse me, what time does the next ferry leave?', ok: true, r: ['The next ferry leaves at 4:30 from Pier A.', 'Feri berikutnya berangkat jam 4:30 dari Dermaga A.'] },
          { t: 'When the next ferry leave?', r: ['Almost! A question needs "does": "When DOES the next ferry leave?"', 'Hampir! Kalimat tanya butuh "does": "When DOES the next ferry leave?"'] },
          { t: 'Ferry. Time. Tell me.', r: ['Hmm, that\'s not very polite. Start with "Excuse me".', 'Hmm, itu kurang sopan. Mulailah dengan "Excuse me".'] },
        ], after: [['Here is a timetable for your friend.', 'Ini jadwal untuk temanmu.']],
        gives: { id: 'p_timetable', label: 'For: the tourist with a BIG BACKPACK\nand a SUN HAT.\nNear the FERRY TICKETS office.', labelId: 'Untuk: turis dengan RANSEL BESAR dan TOPI PANTAI. Dekat loket TIKET FERI.' } },
      { type: 'deliver', parcel: 'p_timetable', target: 'kevin', thanks: [['4:30 from Pier A? Great! This time I won\'t miss the boat!', 'Jam 4:30 dari Dermaga A? Bagus! Kali ini aku tidak akan ketinggalan!']] },
      quiz('missed the boat', 'Missed a chance', 'Got seasick', 'Lost a boat ticket', 'To miss the boat means to miss an opportunity.'),
    ],
  },
  {
    id: 'm6', title: 'Learn the ropes', meaning: 'to learn the basics of something new', meaningId: 'mempelajari dasar-dasar',
    example: 'My first week at work, I learned the ropes.', zone: 'harbor', level: 'A2', requires: ['m5'], xp: 60, coins: 35, item: 'jacket_blue', words: ['rope', 'pier', 'fisherman', 'straw hat'],
    steps: [
      { type: 'pickup', npc: 'rudi', obj: 'Meet Captain Rudi on Pier A', lines: [
        ['Ahoy, Wira! Want to learn the ropes of harbor life?', 'Ahoy, Wira! Mau belajar dasar-dasar kehidupan pelabuhan?'],
        ['Lesson one: deliver this rope. Read the label!', 'Pelajaran pertama: antar tali ini. Baca labelnya!'],
      ], parcel: { id: 'p_rope', label: 'For: the fisherman with a STRAW HAT.\nHe is on PIER B,\nnext to the small GREEN boat.', labelId: 'Untuk: nelayan bercaping. Dia di DERMAGA B, di sebelah perahu HIJAU kecil.' } },
      { type: 'deliver', parcel: 'p_rope', target: 'dimas', thanks: [['A new rope! Now my boat won\'t float away.', 'Tali baru! Sekarang perahuku tidak akan hanyut.']] },
      { type: 'choice', npc: 'dimas', obj: 'Answer Pak Dimas', intro: [['By the way, I need to thank the captain.', 'Ngomong-ngomong, aku perlu berterima kasih ke kapten.']],
        q: ['Where is he now?', 'Di mana dia sekarang?'], options: [
          { t: 'He is on Pier A, next to the big ferry.', ok: true, r: ['Pier A, next to the ferry. Thanks! You learn fast.', 'Dermaga A, di sebelah feri. Makasih! Kamu cepat belajar.'] },
          { t: 'He are on Pier A.', r: ['Remember: "he IS", not "he are".', 'Ingat: "he IS", bukan "he are".'] },
          { t: 'He is in the ferry ticket.', r: ['Hmm, a person can\'t be IN a ticket! Try again.', 'Hmm, orang tidak bisa berada DI DALAM tiket! Coba lagi.'] },
        ] },
      quiz('learn the ropes', 'Learn the basics', 'Climb a rope', 'Tie a knot', 'To learn the ropes means to learn how to do a new job.'),
    ],
  },
  {
    id: 'm7', title: 'Smooth sailing', meaning: 'easy progress without problems', meaningId: 'lancar tanpa hambatan',
    example: 'After the first week, it was smooth sailing.', zone: 'harbor', level: 'A2', requires: ['m5'], xp: 70, coins: 40, item: 'shoes_boots', words: ['east', 'past', 'lighthouse', 'warehouse'],
    steps: [
      { type: 'pickup', npc: 'wati', obj: 'Visit Bu Wati at the Fish Market', lines: [
        ['Wira! Sinta at the lighthouse ordered fresh fish.', 'Wira! Sinta di mercusuar memesan ikan segar.'],
        ['I\'ll send you a voice note with directions. Listen carefully!', 'Aku kirim pesan suara berisi petunjuk arah. Dengarkan baik-baik!'],
      ], parcel: { id: 'p_fish', label: 'For: Sinta, the lighthouse keeper.\nShe wears a YELLOW raincoat.\n(Directions: listen to the voice note!)', labelId: 'Untuk: Sinta, penjaga mercusuar. Dia memakai jas hujan KUNING. (Arah: dengarkan pesan suara!)' } },
      { type: 'listen', from: 'Bu Wati', spot: 'lighthouse', obj: 'Follow Bu Wati\'s voice note directions',
        note: 'Hello Wira, this is Bu Wati. Walk east along the harbor. Go past the warehouse and the orange containers. At the end, walk along the long stone pier to the red and white lighthouse.',
        noteId: 'Halo Wira, ini Bu Wati. Berjalanlah ke timur menyusuri pelabuhan. Lewati gudang dan kontainer oranye. Di ujung, berjalanlah di dermaga batu yang panjang menuju mercusuar merah-putih.',
        arrive: ['The red and white lighthouse! Now find Sinta.', 'Mercusuar merah-putih! Sekarang cari Sinta.'] },
      { type: 'deliver', parcel: 'p_fish', target: 'sinta', thanks: [['Fresh fish! You found the way easily — smooth sailing!', 'Ikan segar! Kamu menemukan jalan dengan mudah — lancar sekali!']] },
      quiz('smooth sailing', 'Easy progress, no problems', 'A fast boat trip', 'Swimming in the sea', '"Smooth sailing" means everything goes easily.'),
    ],
  },
  {
    id: 'm8', title: 'All hands on deck', meaning: 'everyone must help', meaningId: 'semua orang harus ikut membantu',
    example: 'The party starts soon — all hands on deck!', zone: 'harbor', level: 'B1', requires: ['m6', 'm7'], xp: 80, coins: 50, item: 'hat_captain', words: ['crate', 'load', 'hurry', "you're welcome"],
    steps: [
      { type: 'talk', npc: 'rudi', obj: 'Talk to Captain Rudi on Pier A', lines: [
        ['Wira, hurry! The ferry leaves soon and three crates are still missing.', 'Wira, cepat! Ferinya segera berangkat dan tiga peti masih hilang.'],
        ['It\'s all hands on deck! Find the three BLUE crates near the warehouse.', 'Semua harus membantu! Temukan tiga peti BIRU di dekat gudang.'],
      ] },
      { type: 'collect', items: [[48, 61], [67, 62.5], [43, 46.5]], what: 'blue crates', obj: 'Find 3 blue crates near the Warehouse' },
      { type: 'choice', npc: 'rudi', obj: 'Bring the crates back to Captain Rudi', intro: [['All three crates! Thank you, Wira. You worked so hard!', 'Ketiga peti! Terima kasih, Wira. Kamu bekerja keras sekali!']],
        q: ['(What do you say when someone thanks you?)', '(Apa yang kamu ucapkan saat seseorang berterima kasih?)'], options: [
          { t: "You're welcome, Captain!", ok: true, r: ['Ha! Spoken like a real sailor.', 'Ha! Seperti pelaut sejati.'] },
          { t: 'You welcome!', r: ['Close! It\'s "You\'re welcome" — you ARE welcome.', 'Hampir! Yang benar "You\'re welcome" — you ARE welcome.'] },
          { t: 'Yes, thank you.', r: ['Hmm, he thanked YOU. Answer with a reply to "thank you".', 'Hmm, dia yang berterima kasih padamu. Jawablah ucapan terima kasihnya.'] },
        ] },
      quiz('all hands on deck', 'Everyone must help', 'Clap your hands', 'Stand on the boat', '"All hands on deck" means everybody needs to help now.'),
    ],
  },
  // ======================= TAMAN BUKIT (Nature & Idioms) =======================
  {
    id: 'm9', title: 'Once in a blue moon', meaning: 'very rarely', meaningId: 'sangat jarang',
    example: 'I eat fast food once in a blue moon.', zone: 'park', level: 'A2', requires: ['m1'], xp: 60, coins: 35, item: 'jacket_green', words: ['painting', 'bridge', 'cap', 'rarely'],
    steps: [
      { type: 'pickup', npc: 'nadia', obj: 'Meet Nadia the painter in Hill Park', lines: [
        ['Hi Wira! My friend Arif visits the park only once in a blue moon.', 'Hai Wira! Temanku Arif hanya sangat jarang datang ke taman.'],
        ['But today he is here! Please give him this painting. Read the label!', 'Tapi hari ini dia di sini! Tolong berikan lukisan ini. Baca labelnya!'],
      ], parcel: { id: 'p_painting', label: 'Deliver to the man wearing a BLUE CAP\nnear the GREEN BRIDGE.', labelId: 'Antar ke pria bertopi BIRU di dekat JEMBATAN HIJAU.' } },
      { type: 'deliver', parcel: 'p_painting', target: 'arif', thanks: [['Nadia painted the pond for me? It\'s beautiful!', 'Nadia melukis kolam untukku? Indah sekali!']] },
      quiz('once in a blue moon', 'Very rarely', 'Every night', 'When the moon is blue', '"Once in a blue moon" means almost never.'),
    ],
  },
  {
    id: 'm10', title: 'Beat around the bush', meaning: 'to avoid saying something directly', meaningId: 'berbelit-belit; tidak langsung ke inti',
    example: "Don't beat around the bush. Tell me the truth!", zone: 'park', level: 'B1', requires: ['m9'], xp: 70, coins: 40, item: 'bag_backpack', words: ['gazebo', 'hill', 'notebook', 'directly'],
    steps: [
      { type: 'talk', npc: 'hasan', obj: 'Find the birdwatcher under the Banyan Tree', lines: [
        ['I won\'t beat around the bush, Wira: I lost my bird notebook!', 'Aku tidak akan berbelit-belit, Wira: buku catatan burungku hilang!'],
        ['This morning I sat in the gazebo on top of the hill. Maybe it\'s there.', 'Tadi pagi aku duduk di gazebo di puncak bukit. Mungkin ada di sana.'],
      ] },
      { type: 'collect', items: [[-55, -76]], what: 'notebook', obj: 'Find the notebook in the hilltop gazebo' },
      { type: 'choice', npc: 'hasan', obj: 'Return the notebook to Pak Hasan', intro: [['My notebook! You\'re a hero.', 'Buku catatanku! Kamu pahlawan.']],
        q: ['Tell me directly: do you like birdwatching?', 'Katakan langsung: kamu suka mengamati burung?'], options: [
          { t: "I've never tried it, but it sounds interesting.", ok: true, r: ['Wonderful! Come with me one morning.', 'Bagus! Ikutlah denganku suatu pagi.'] },
          { t: 'I never try it before.', r: ['For experience, use present perfect: "I have never tried it."', 'Untuk pengalaman, pakai present perfect: "I have never tried it."'] },
          { t: 'Birds is interesting.', r: ['"Birds" is plural, so we say "Birds ARE interesting."', '"Birds" jamak, jadi kita bilang "Birds ARE interesting."'] },
        ] },
      quiz('beat around the bush', 'Avoid saying something directly', 'Hit a plant', 'Look for birds', 'To beat around the bush means to avoid the main point.'),
    ],
  },
  {
    id: 'm11', title: 'Stop and smell the roses', meaning: 'to relax and enjoy life', meaningId: 'meluangkan waktu untuk menikmati hidup',
    example: 'You work too much. Stop and smell the roses!', zone: 'park', level: 'B1', requires: ['m9'], xp: 70, coins: 40, item: 'hat_straw', words: ['roses', 'relax', 'top of'],
    steps: [
      { type: 'talk', npc: 'siti', obj: 'Climb the hill and meet Grandma Siti', lines: [
        ['Young man, you are always running! Stop and smell the roses.', 'Anak muda, kamu selalu berlari! Berhentilah sejenak dan nikmati hidup.'],
        ['Could you bring me some roses from the flower shop in the city?', 'Bisakah kamu bawakan aku mawar dari toko bunga di kota?'],
      ] },
      { type: 'choice', npc: 'ratna', obj: 'Buy roses at the Flower Shop', intro: [['Hi! Welcome to the flower shop.', 'Hai! Selamat datang di toko bunga.']],
        q: ['What can I get for you?', 'Mau beli apa?'], options: [
          { t: "I'd like some roses, please.", ok: true, r: ['Lovely choice! Here you are.', 'Pilihan yang indah! Silakan.'] },
          { t: "I'd like some rose, please.", r: ['With "some", use the plural: "some roseS".', 'Dengan "some", pakai bentuk jamak: "some roseS".'] },
          { t: 'I like roses, please.', r: ['"I like" is about your taste. To buy, say "I\'d like" (I would like).', '"I like" = selera. Untuk membeli, katakan "I\'d like".'] },
        ], gives: { id: 'p_roses', label: 'For: Grandma Siti.\nShe wears a PURPLE hijab.\nShe is doing tai chi on TOP of the HILL.', labelId: 'Untuk: Nenek Siti. Dia berhijab UNGU. Dia sedang tai chi di PUNCAK BUKIT.' } },
      { type: 'deliver', parcel: 'p_roses', target: 'siti', thanks: [['Smell them, Wira... Ahh. Life is beautiful when you slow down.', 'Ciumlah, Wira... Ahh. Hidup indah saat kita melambat.']] },
      quiz('stop and smell the roses', 'Relax and enjoy life', 'Buy flowers', 'Stop walking in a garden', 'It means: slow down and enjoy the good things in life.'),
    ],
  },
  {
    id: 'm12', title: 'Every cloud has a silver lining', meaning: 'something good comes from every bad situation', meaningId: 'selalu ada hikmah di balik kesulitan',
    example: 'I missed the bus, but I met an old friend — every cloud has a silver lining.', zone: 'park', level: 'B1', requires: ['m11'], xp: 80, coins: 45, item: 'hat_beanie', words: ['borrow', 'library', 'knee', 'headband'],
    steps: [
      { type: 'talk', npc: 'yoga', obj: 'Talk to the runner sitting near the Pond', lines: [
        ['I hurt my knee while running. But every cloud has a silver lining — now I have time to read!', 'Lututku cedera saat berlari. Tapi selalu ada hikmahnya — sekarang aku punya waktu membaca!'],
        ['Can you borrow a book for me? I\'ll send you directions.', 'Bisakah kamu pinjamkan buku untukku? Akan kukirim petunjuk arah.'],
      ] },
      { type: 'listen', from: 'Yoga', spot: 'library', obj: 'Follow Yoga\'s voice note to the library',
        note: "Hi Wira, it's Yoga. Cross the green bridge, then walk straight to Main Street. The library is on your right, next to the post office. It's a blue building with white columns.",
        noteId: 'Hai Wira, ini Yoga. Seberangi jembatan hijau, lalu jalan lurus ke Main Street. Perpustakaan ada di sebelah kananmu, di sebelah kantor pos. Bangunannya biru dengan pilar putih.',
        arrive: ['A blue building with white columns — the library!', 'Bangunan biru dengan pilar putih — perpustakaan!'] },
      { type: 'choice', npc: 'hadi', obj: 'Borrow a book from the librarian', intro: [['Good afternoon. Welcome to the library.', 'Selamat siang. Selamat datang di perpustakaan.']],
        q: ['Can I help you?', 'Ada yang bisa saya bantu?'], options: [
          { t: 'Could I borrow this book for my friend, please?', ok: true, r: ['Certainly. Please return it in two weeks.', 'Tentu. Kembalikan dalam dua minggu.'] },
          { t: 'Can I borrowing this book?', r: ['After "can", use the base verb: "Can I BORROW...".', 'Setelah "can", pakai kata kerja dasar: "Can I BORROW...".'] },
          { t: 'Give me book for friend.', r: ['Please be polite in the library — and use "a book".', 'Mohon sopan di perpustakaan — dan gunakan "a book".'] },
        ], gives: { id: 'p_book', label: 'For: the runner with a WHITE HEADBAND.\nShe is resting on a bench\nnear the POND in Hill Park.', labelId: 'Untuk: pelari berikat kepala PUTIH. Dia beristirahat di bangku dekat KOLAM di Taman Bukit.' } },
      { type: 'deliver', parcel: 'p_book', target: 'yoga', thanks: [['A novel! My knee hurts, but now I can read all day. Silver lining!', 'Novel! Lututku sakit, tapi sekarang aku bisa membaca seharian. Ada hikmahnya!']] },
      quiz('every cloud has a silver lining', 'Something good comes from bad situations', 'It will rain soon', 'Clouds are beautiful', 'Even bad situations have something good in them.'),
    ],
  },
  // ======================= KAFE & KANTOR (Work & Social) =======================
  {
    id: 'm13', title: 'Spill the beans', meaning: 'to tell a secret', meaningId: 'membocorkan rahasia',
    example: 'Who spilled the beans about the party?', zone: 'office', level: 'A2', requires: ['m2'], xp: 70, coins: 40, item: 'jacket_navy', words: ['secret', 'manager', 'surprise', 'suit'],
    steps: [
      { type: 'pickup', npc: 'rina', obj: 'Visit Rina at Kopi Corner', lines: [
        ['Psst, Wira! Can you keep a secret? Today is Mr. Lim\'s birthday!', 'Psst, Wira! Bisa jaga rahasia? Hari ini ulang tahun Pak Lim!'],
        ['Please deliver this cake — but don\'t spill the beans! Don\'t tell him who sent it.', 'Tolong antar kue ini — tapi jangan bocorkan rahasianya! Jangan bilang siapa pengirimnya.'],
      ], parcel: { id: 'p_bday', label: 'For: Mr. Lim, the manager.\nHe wears GLASSES and a GRAY SUIT.\nHe is near the entrance of the TECH HUB.', labelId: 'Untuk: Pak Lim, sang manajer. Dia BERKACAMATA dan memakai JAS ABU-ABU. Dia dekat pintu masuk TECH HUB.' } },
      { type: 'deliver', parcel: 'p_bday', target: 'lim', thanks: [['A birthday cake? For me? What a surprise!', 'Kue ulang tahun? Untukku? Kejutan sekali!']] },
      { type: 'choice', npc: 'lim', obj: 'Answer Mr. Lim', intro: [['Wait... who sent this?', 'Tunggu... siapa yang mengirim ini?']],
        q: ['Come on, tell me!', 'Ayolah, beri tahu aku!'], options: [
          { t: "I'm sorry, I can't tell you. It's a secret!", ok: true, r: ['Ha ha! Good courier — you didn\'t spill the beans.', 'Ha ha! Kurir yang baik — kamu tidak membocorkan rahasia.'] },
          { t: 'Rina sent it. It\'s a surprise from the café!', r: ['Oh no — you spilled the beans! Try to keep the secret.', 'Wah — kamu membocorkan rahasia! Coba jaga rahasianya.'] },
          { t: "I can't telling you.", r: ['After "can\'t", use the base verb: "I can\'t TELL you".', 'Setelah "can\'t", pakai kata kerja dasar: "I can\'t TELL you".'] },
        ] },
      quiz('spill the beans', 'Tell a secret', 'Drop some coffee', 'Cook dinner', 'To spill the beans means to tell a secret by accident.'),
    ],
  },
  {
    id: 'm14', title: 'Break a leg', meaning: 'good luck!', meaningId: 'semoga sukses!',
    example: 'You have a concert tonight? Break a leg!', zone: 'office', level: 'B1', requires: ['m13'], xp: 80, coins: 45, item: 'shoes_red', words: ['interview', 'nervous', 'CV', 'headphones'],
    steps: [
      { type: 'talk', npc: 'fajar', obj: 'Talk to Fajar at the Tech Hub', lines: [
        ['Wira! I have a job interview in ten minutes and I\'m so nervous!', 'Wira! Aku ada wawancara kerja sepuluh menit lagi dan aku gugup sekali!'],
        ['Oh no... I left my CV at Kopi Corner! Can you ask the barista for it?', 'Gawat... CV-ku ketinggalan di Kopi Corner! Bisakah kamu minta ke baristanya?'],
      ] },
      { type: 'pickup', npc: 'rina', obj: 'Get Fajar\'s CV from Rina at Kopi Corner', lines: [
        ['Fajar\'s CV? Yes, he left it on the table. Here!', 'CV Fajar? Ya, dia meninggalkannya di meja. Ini!'],
      ], parcel: { id: 'p_cv', label: 'For: Fajar — the young man with\nHEADPHONES and a GREEN HOODIE.\nIn front of the TECH HUB.', labelId: 'Untuk: Fajar — pemuda dengan HEADPHONE dan HOODIE HIJAU. Di depan TECH HUB.' } },
      { type: 'deliver', parcel: 'p_cv', target: 'fajar', thanks: [['My CV! You saved me!', 'CV-ku! Kamu menyelamatkanku!']] },
      { type: 'choice', npc: 'fajar', obj: 'Encourage Fajar', intro: [['Okay... it\'s time. Wish me luck!', 'Oke... sudah waktunya. Doakan aku!']],
        q: ['(Choose the best way to say "good luck")', '(Pilih cara terbaik mengucapkan "semoga sukses")'], options: [
          { t: "Break a leg! You'll do great.", ok: true, r: ['Thanks! I feel much better now.', 'Makasih! Aku merasa jauh lebih baik.'] },
          { t: 'Breaks a leg! You will great.', r: ['The idiom is "Break a leg", and we say "You WILL DO great".', 'Idiomnya "Break a leg", dan kita bilang "You WILL DO great".'] },
          { t: "Don't worry, you will be fail.", r: ['Oops! That means he will fail. Say something positive!', 'Waduh! Itu berarti dia akan gagal. Katakan sesuatu yang positif!'] },
        ] },
      quiz('break a leg', 'Good luck!', 'Be careful when walking', 'Go to the hospital', 'People say "break a leg" to wish good luck before a performance or interview.'),
    ],
  },
  {
    id: 'm15', title: 'Call it a day', meaning: 'to stop working for the day', meaningId: 'menyudahi pekerjaan hari ini',
    example: "It's 6 p.m. Let's call it a day.", zone: 'office', level: 'B1', requires: ['m14'], xp: 80, coins: 45, item: 'jacket_batik', words: ['invitation', 'meeting', 'busy', 'decline'],
    steps: [
      { type: 'pickup', npc: 'putri', obj: 'Visit Kak Putri at the Co-working space', lines: [
        ['Hi Wira! Before we call it a day, could you deliver one more invitation?', 'Hai Wira! Sebelum kita menyudahi hari ini, bisakah kamu antar satu undangan lagi?'],
      ], parcel: { id: 'p_invite', label: 'For: the woman with a PINK HIJAB\nand a LAPTOP BAG.\nIn front of CITY HALL.', labelId: 'Untuk: perempuan berhijab MERAH MUDA dan membawa TAS LAPTOP. Di depan BALAI KOTA.' } },
      { type: 'deliver', parcel: 'p_invite', target: 'mega', thanks: [['An invitation to the city meeting. Thank you!', 'Undangan rapat kota. Terima kasih!']] },
      { type: 'choice', npc: 'mega', obj: 'Reply to Mbak Mega', intro: [['Oh, you can come too!', 'Oh, kamu juga boleh datang!']],
        q: ['Would you like to join our meeting tomorrow?', 'Maukah kamu ikut rapat kami besok?'], options: [
          { t: "I'd love to, but I'm busy tomorrow. Maybe next time?", ok: true, r: ['No problem! That\'s a very polite way to decline.', 'Tidak masalah! Itu cara menolak yang sangat sopan.'] },
          { t: "No. I don't want.", r: ['That sounds rude. Try a softer answer, like "I\'d love to, but..."', 'Itu terdengar kasar. Coba jawaban yang lebih halus, seperti "I\'d love to, but..."'] },
          { t: "I'm love to, but busy.", r: ['Say "I\'D love to" (I would love to), and "I\'m busy".', 'Katakan "I\'D love to" (I would love to), dan "I\'m busy".'] },
        ], after: [['Okay! I think it\'s time to call it a day. See you!', 'Oke! Sepertinya sudah waktunya pulang. Sampai jumpa!']] },
      quiz('call it a day', 'Stop working for the day', 'Phone a friend', 'Give the day a name', 'To call it a day means to stop working.'),
    ],
  },
  {
    id: 'm16', title: 'Go the extra mile', meaning: 'to do more than people expect', meaningId: 'berusaha lebih dari yang diharapkan',
    example: 'She always goes the extra mile for her students.', zone: 'downtown', level: 'B1', requires: ['m4', 'm8', 'm12', 'm15'], xp: 150, coins: 100, item: 'jacket_gold', words: ['newsletter', 'effort', 'amazing', 'extra'],
    steps: [
      { type: 'pickup', npc: 'sari', obj: 'Return to Bu Sari at the Post Office', lines: [
        ['Wira, the whole city is talking about you!', 'Wira, seluruh kota membicarakanmu!'],
        ['One last big job: deliver the city newsletter to three people, in order.', 'Satu tugas besar terakhir: antar buletin kota ke tiga orang, berurutan.'],
      ], parcel: { id: 'p_news1', label: 'Newsletter #1\nFor: the captain with a WHITE HAT on PIER A.', labelId: 'Buletin #1 — Untuk: kapten bertopi PUTIH di DERMAGA A.' } },
      { type: 'deliver', parcel: 'p_news1', target: 'rudi', thanks: [['A newsletter! Here — take #2 as well, it fell out of your bag.', 'Buletin! Ini — bawa juga #2, tadi jatuh dari tasmu.']] },
      { type: 'pickup', npc: 'rudi', obj: 'Take Newsletter #2 from Captain Rudi', lines: [['Read the label, sailor!', 'Baca labelnya, pelaut!']], parcel: { id: 'p_news2', label: 'Newsletter #2\nFor: the grandma doing TAI CHI\non TOP of the HILL.', labelId: 'Buletin #2 — Untuk: nenek yang sedang TAI CHI di PUNCAK BUKIT.' } },
      { type: 'deliver', parcel: 'p_news2', target: 'siti', thanks: [['How lovely. And this one is for the café — take it, dear.', 'Indah sekali. Dan yang ini untuk kafe — bawalah, Nak.']] },
      { type: 'pickup', npc: 'siti', obj: 'Take Newsletter #3 from Grandma Siti', lines: [['The last one!', 'Yang terakhir!']], parcel: { id: 'p_news3', label: 'Newsletter #3\nFor: the barista in a BROWN BEANIE\nat KOPI CORNER.', labelId: 'Buletin #3 — Untuk: barista bertopi kupluk COKELAT di KOPI CORNER.' } },
      { type: 'deliver', parcel: 'p_news3', target: 'rina', thanks: [['You crossed the whole city for this? Amazing!', 'Kamu menyeberangi seluruh kota untuk ini? Luar biasa!']] },
      { type: 'talk', npc: 'sari', obj: 'Report back to Bu Sari', lines: [
        ['All three newsletters, delivered!', 'Ketiga buletin, sudah diantar!', 'wira'],
        ['You really went the extra mile, Wira. Thank you for your effort. This golden jacket is yours!', 'Kamu benar-benar berusaha lebih, Wira. Terima kasih atas usahamu. Jaket emas ini milikmu!'],
      ] },
      quiz('go the extra mile', 'Do more than expected', 'Walk one more kilometer', 'Drive very far', 'To go the extra mile means to make a special effort.'),
    ],
  },
  // ======================= KAMPUNG WARGA (Neighbors & Home) =======================
  {
    id: 'm17', title: 'Home sweet home', meaning: 'home is the most comfortable place', meaningId: 'rumah adalah tempat paling nyaman (rumahku istanaku)',
    example: 'After a long trip, I sat on my old sofa. Home sweet home!', zone: 'kampung', level: 'A1', requires: ['m1'], xp: 50, coins: 30, item: 'shoes_green', words: ['neighbor', 'upstairs', 'terrace', 'move in'],
    steps: [
      { type: 'talk', npc: 'pakrt', obj: 'Visit Pak RT Slamet at the Kampung gate', lines: [
        ['Welcome to Kampung Warga, Wira! I\'m Pak RT, the head of this neighborhood.', 'Selamat datang di Kampung Warga, Wira! Aku Pak RT, ketua lingkungan ini.'],
        ['Nice to meet you, Pak RT!', 'Senang bertemu Anda, Pak RT!', 'wira'],
        ['We have a new neighbor. She moved in yesterday. Home sweet home, right?', 'Kita punya tetangga baru. Dia baru pindah kemarin. Rumahku istanaku, kan?'],
      ] },
      { type: 'pickup', npc: 'pakrt', obj: 'Take the welcome gift from Pak RT', lines: [
        ['This is a welcome gift from all the neighbors. Please take it to her.', 'Ini hadiah selamat datang dari semua tetangga. Tolong antar kepadanya.'],
      ], parcel: { id: 'p_welcome', label: 'For: Bu Lastri, our new neighbor.\nShe wears a RED hijab.\nShe lives UPSTAIRS — on the UPPER TERRACE.\n(Take the stairs!)', labelId: 'Untuk: Bu Lastri, tetangga baru kita. Dia berhijab MERAH. Dia tinggal DI ATAS — di TERAS ATAS. (Naiki tangganya!)' } },
      { type: 'deliver', parcel: 'p_welcome', target: 'lastri', thanks: [
        ['A gift from the neighbors? How sweet! I already feel at home.', 'Hadiah dari para tetangga? Manis sekali! Aku sudah merasa betah.'],
      ] },
      { type: 'choice', npc: 'lastri', obj: 'Chat with Bu Lastri', intro: [['I\'m new here, Wira. Do you live in this kampung too?', 'Aku orang baru di sini, Wira. Kamu juga tinggal di kampung ini?']],
        q: ['Where do you live?', 'Kamu tinggal di mana?'], options: [
          { t: 'I live near the post office, in the city center.', ok: true, r: ['Oh, that\'s not far! Come and visit anytime.', 'Oh, tidak jauh! Mampirlah kapan saja.'] },
          { t: 'I lives near the post office.', r: ['With "I", we say "I live", not "I lives".', 'Dengan "I", kita bilang "I live", bukan "I lives".'] },
          { t: 'I am live in the city.', r: ['We don\'t need "am" here. Just say "I live in the city."', 'Tidak perlu "am" di sini. Cukup "I live in the city."'] },
        ], after: [['There\'s no place like home. Home sweet home!', 'Tak ada tempat seperti rumah. Rumahku istanaku!']] },
      quiz('home sweet home', 'Home is a happy, comfortable place', 'A house made of candy', 'A sweet shop near your home', '"Home sweet home" means home is the best and most comfortable place.'),
    ],
  },
  {
    id: 'm18', title: 'Lend a hand', meaning: 'to help someone', meaningId: 'membantu; mengulurkan tangan',
    example: 'Can you lend me a hand with these boxes?', zone: 'kampung', level: 'A2', requires: ['m17'], xp: 60, coins: 35, item: 'bag_orange', words: ['laundry', 'clothesline', 'wind', 'lend'],
    steps: [
      { type: 'talk', npc: 'imah', obj: 'Visit Bu Imah at the Warung', lines: [
        ['Oh, Wira! The wind blew my laundry off the clothesline!', 'Oh, Wira! Angin menerbangkan cucianku dari jemuran!'],
        ['Three shirts flew into the alleys. Could you lend me a hand?', 'Tiga kemeja terbang ke gang-gang. Bisakah kamu membantuku?'],
        ['Of course! I\'m happy to lend a hand.', 'Tentu! Aku senang membantu.', 'wira'],
      ] },
      { type: 'collect', items: [[126, -24], [136, 0.8], [126, 46]], what: 'shirts', one: 'a shirt', color: '#f4a261', size: [0.8, 0.12, 0.7], obj: 'Find 3 shirts blown into the alleys' },
      { type: 'choice', npc: 'imah', obj: 'Bring the shirts back to Bu Imah', intro: [['All three shirts! Thank you so much.', 'Ketiga kemeja! Terima kasih banyak.']],
        q: ['Where did you find them?', 'Di mana kamu menemukannya?'], options: [
          { t: 'I found them in the alleys, near the clothesline.', ok: true, r: ['In the alleys? That naughty wind!', 'Di gang? Dasar angin nakal!'] },
          { t: 'I finded them in the alleys.', r: ['"Find" is irregular: find → FOUND.', '"Find" tidak beraturan: find → FOUND.'] },
          { t: 'They was in the alleys.', r: ['"They" is plural, so we say "they WERE".', '"They" jamak, jadi kita bilang "they WERE".'] },
        ], after: [['You really lent me a hand. Here, have some sweet iced tea!', 'Kamu benar-benar membantuku. Ini, minum es teh manis!']] },
      quiz('lend a hand', 'To help someone', 'To give someone your hand', 'To borrow some money', 'To lend a hand means to help.'),
    ],
  },
  {
    id: 'm19', title: 'Hit the sack', meaning: 'to go to bed', meaningId: 'pergi tidur',
    example: "I'm so tired. I'm going to hit the sack.", zone: 'kampung', level: 'A2', requires: ['m17'], xp: 60, coins: 35, item: 'hat_beanie_navy', words: ['key', 'sleepy', 'grandson', 'night guard'],
    steps: [
      { type: 'talk', npc: 'darmo', obj: 'Talk to Mbah Darmo at the Pos Ronda', lines: [
        ['Yawn... I guarded the kampung all night. Now I want to hit the sack.', 'Hoaam... aku menjaga kampung semalaman. Sekarang aku ingin tidur.'],
        ['But my house key is gone! My grandson Rizky borrowed it to get his football.', 'Tapi kunci rumahku hilang! Cucuku Rizky meminjamnya untuk mengambil bolanya.'],
        ['He is playing in the small field. Please ask him politely.', 'Dia sedang bermain di lapangan kecil. Tolong mintalah dengan sopan.'],
      ] },
      { type: 'choice', npc: 'rizky', obj: 'Ask Rizky for the key in the small field', intro: [['Hi, Wira! Do you want to play football?', 'Hai, Wira! Mau main bola?']],
        q: ['What do you need?', 'Kamu perlu apa?'], options: [
          { t: "Excuse me, Rizky. Do you have your grandpa's key?", ok: true, r: ['Oops, yes! I forgot to give it back. Here it is.', 'Ups, iya! Aku lupa mengembalikannya. Ini dia.'] },
          { t: "Do you has your grandpa's key?", r: ['After "do you", use the base verb: "Do you HAVE...".', 'Setelah "do you", pakai kata kerja dasar: "Do you HAVE...".'] },
          { t: 'Give me the key now!', r: ['Hey, that\'s not nice! Ask me politely.', 'Hei, itu tidak sopan! Minta dengan baik-baik.'] },
        ],
        gives: { id: 'p_key', label: 'For: Mbah Darmo, the night guard.\nHe has a WHITE BEARD and a DARK JACKET.\nHe is at the POS RONDA.', labelId: 'Untuk: Mbah Darmo, penjaga malam. Dia berjanggut PUTIH dan berjaket GELAP. Dia di POS RONDA.' } },
      { type: 'deliver', parcel: 'p_key', target: 'darmo', thanks: [
        ['My key! Thank you, Wira. Now I can finally hit the sack.', 'Kunciku! Terima kasih, Wira. Sekarang aku akhirnya bisa tidur.'],
        ['Good night... I mean, good morning! Ha ha.', 'Selamat malam... eh, selamat pagi! Ha ha.'],
      ] },
      quiz('hit the sack', 'To go to bed', 'To punch a bag', 'To carry a heavy bag', '"Hit the sack" means to go to bed and sleep.'),
    ],
  },
  {
    id: 'm20', title: 'Many hands make light work', meaning: 'a job is easy when many people help', meaningId: 'pekerjaan terasa ringan jika dikerjakan bersama (gotong royong)',
    example: "Let's all clean the classroom. Many hands make light work!", zone: 'kampung', level: 'B1', requires: ['m18', 'm19'], xp: 90, coins: 50, item: 'jacket_teal', words: ['clean-up', 'together', 'trash bag', 'community'],
    steps: [
      { type: 'talk', npc: 'pakrt', obj: 'Talk to Pak RT about the kerja bakti', lines: [
        ['Wira, today is our kerja bakti — the community clean-up day!', 'Wira, hari ini kerja bakti — hari bersih-bersih bersama!'],
        ['Many hands make light work. If we all help, we finish fast!', 'Banyak tangan meringankan pekerjaan. Kalau semua membantu, cepat selesai!'],
        ['Please pick up four trash bags around the kampung.', 'Tolong ambil empat kantong sampah di sekitar kampung.'],
      ] },
      { type: 'collect', items: [[110, 38], [146, 37.5], [126, -34], [136, -0.8]], what: 'trash bags', one: 'a trash bag', color: '#2d6a4f', size: [0.7, 0.8, 0.7], obj: 'Pick up 4 trash bags around the kampung' },
      { type: 'listen', from: 'Pak RT', spot: 'water_tower', obj: 'Follow Pak RT\'s voice note to the collection point',
        note: 'Great job, Wira! Now bring the bags to the collection point. Walk to the small field in the middle of the kampung. Look for the tall blue water tower. We are waiting under it.',
        noteId: 'Kerja bagus, Wira! Sekarang bawa kantongnya ke titik pengumpulan. Berjalanlah ke lapangan kecil di tengah kampung. Cari tandon air biru yang tinggi. Kami menunggu di bawahnya.',
        arrive: ['The tall blue water tower! This is the collection point.', 'Tandon air biru yang tinggi! Ini titik pengumpulannya.'] },
      { type: 'choice', npc: 'putu', obj: 'Talk to Putu at the collection point', intro: [['Wow, you brought four bags! I only found one.', 'Wah, kamu bawa empat kantong! Aku cuma menemukan satu.']],
        q: ['Is it hard to clean the whole kampung?', 'Susah tidak membersihkan seluruh kampung?'], options: [
          { t: 'Not if we work together. Many hands make light work!', ok: true, r: ['You\'re right! Everyone helped, so it was easy.', 'Kamu benar! Semua membantu, jadi terasa mudah.'] },
          { t: 'Yes, it is more hard than homework.', r: ['For short adjectives, say "harder", not "more hard".', 'Untuk kata sifat pendek, pakai "harder", bukan "more hard".'] },
          { t: 'If we works together, it is easy.', r: ['With "we", use "work", not "works".', 'Dengan "we", pakai "work", bukan "works".'] },
        ] },
      { type: 'talk', npc: 'pakrt', obj: 'Report back to Pak RT', lines: [
        ['All the trash is at the collection point, Pak RT!', 'Semua sampah sudah di titik pengumpulan, Pak RT!', 'wira'],
        ['The kampung is clean and bright! Thank you, Wira. You are a true neighbor.', 'Kampung jadi bersih dan cerah! Terima kasih, Wira. Kamu tetangga sejati.'],
      ] },
      quiz('many hands make light work', 'A job is easy when many people help', 'Wash your hands before work', 'Hands are lighter than feet', 'When many people help, the work becomes easy.'),
    ],
  },
  // ======================= TAMAN RIA (Fun & Games) =======================
  {
    id: 'm21', title: 'Have a blast', meaning: 'to have a lot of fun', meaningId: 'bersenang-senang sekali',
    example: 'We had a blast at the beach yesterday!', zone: 'funfair', level: 'A1', requires: ['m1'], xp: 50, coins: 30, item: 'hat_cap_pink', words: ['ticket', 'ride', 'carousel', 'how much'],
    steps: [
      { type: 'choice', npc: 'dewi', obj: 'Buy a ticket from Mbak Dewi at Taman Ria', intro: [['Welcome to Taman Ria! The rides are so much fun.', 'Selamat datang di Taman Ria! Wahananya seru sekali.']],
        q: ['Can I help you?', 'Ada yang bisa kubantu?'], options: [
          { t: 'How much is a ticket, please?', ok: true, r: ['It\'s ten thousand rupiah. Here is your ticket!', 'Sepuluh ribu rupiah. Ini tiketmu!'] },
          { t: 'How many is a ticket?', r: ['For prices, we say "How MUCH", not "How many".', 'Untuk harga, kita pakai "How MUCH", bukan "How many".'] },
          { t: 'Ticket. One.', r: ['Hmm, that\'s a bit short. Try a polite question with "please".', 'Hmm, itu terlalu singkat. Coba kalimat tanya yang sopan dengan "please".'] },
        ], after: [['Try the carousel first. Have a blast!', 'Coba komidi putar dulu. Bersenang-senanglah!']] },
      { type: 'ride', ride: 'carousel', npc: 'dewi', obj: 'Ride the Carousel until it stops', after: [['Wheee! That was so much fun!', 'Asyik! Seru sekali!', 'wira']] },
      { type: 'talk', npc: 'dewi', obj: 'Tell Mbak Dewi about the ride', lines: [
        ['The carousel was amazing. I had a blast!', 'Komidi putarnya luar biasa. Aku senang sekali!', 'wira'],
        ['I knew it! Come back soon — there are more rides to try.', 'Sudah kuduga! Datang lagi ya — masih banyak wahana yang bisa dicoba.'],
      ] },
      quiz('have a blast', 'Have a lot of fun', 'Hear a loud noise', 'Break something', '"Have a blast" means to have a really great time.'),
    ],
  },
  {
    id: 'm22', title: 'On cloud nine', meaning: 'extremely happy', meaningId: 'sangat bahagia; senang bukan main',
    example: 'She got the job and she was on cloud nine.', zone: 'funfair', level: 'A2', requires: ['m21'], xp: 70, coins: 40, item: 'jacket_cloud', words: ['cotton candy', 'ferris wheel', 'exam', 'proud'],
    steps: [
      { type: 'talk', npc: 'bambang', obj: 'Talk to Pak Bambang at the Ferris Wheel', lines: [
        ['Wira! My daughter Sekar passed her big exam. She is on cloud nine!', 'Wira! Putriku Sekar lulus ujian besarnya. Dia bahagia sekali!'],
        ['I want to surprise her with pink cotton candy. Can you buy some at the sweets stall?', 'Aku ingin memberinya kejutan gulali merah muda. Bisa belikan di kios jajanan?'],
      ] },
      { type: 'choice', npc: 'lala', obj: 'Buy cotton candy from Kak Lala', intro: [['Hi there! Ice cream or cotton candy?', 'Hai! Es krim atau gulali?']],
        q: ['What would you like?', 'Mau beli apa?'], options: [
          { t: 'Could I have a pink cotton candy, please?', ok: true, r: ['Sure! One pink cotton candy, coming right up.', 'Tentu! Satu gulali merah muda, segera datang.'] },
          { t: 'Could I having a pink cotton candy?', r: ['After "could I", use the base verb: "Could I HAVE...".', 'Setelah "could I", pakai kata kerja dasar: "Could I HAVE...".'] },
          { t: 'I want pink. Fast.', r: ['Oh dear, that sounds rude. Try "Could I have..., please?"', 'Aduh, itu terdengar kasar. Coba "Could I have..., please?"'] },
        ],
        gives: { id: 'p_candy', label: 'For: Sekar, the girl with PIGTAILS\nand a YELLOW dress.\nShe is waiting near the FERRIS WHEEL.', labelId: 'Untuk: Sekar, gadis berkuncir dua dengan baju KUNING. Dia menunggu dekat BIANGLALA.' } },
      { type: 'deliver', parcel: 'p_candy', target: 'sekar', thanks: [
        ['Cotton candy from Dad? I\'m on cloud nine!', 'Gulali dari Ayah? Aku senang bukan main!'],
        ['Let\'s ride the Ferris wheel and look at the whole city!', 'Ayo naik bianglala dan lihat seluruh kota!'],
      ] },
      { type: 'ride', ride: 'ferris', npc: 'sekar', obj: 'Ride the Ferris Wheel all the way around', after: [['Wow! I can see the harbor, the hill, and the kampung from up here!', 'Wah! Dari atas sini aku bisa melihat pelabuhan, bukit, dan kampung!', 'wira']] },
      { type: 'choice', npc: 'sekar', obj: 'Congratulate Sekar', intro: [['That was the best day ever!', 'Itu hari terbaik!']],
        q: ['(Sekar passed her exam. What do you say?)', '(Sekar lulus ujian. Apa yang kamu ucapkan?)'], options: [
          { t: 'Congratulations, Sekar! You must be so proud.', ok: true, r: ['Thank you! I studied really hard.', 'Terima kasih! Aku belajar sangat keras.'] },
          { t: 'Congratulation! You must proud.', r: ['Say "CongratulationS" and "You must BE proud".', 'Katakan "CongratulationS" dan "You must BE proud".'] },
          { t: "I'm sorry to hear that.", r: ['Hmm, we say that for bad news. She has good news!', 'Hmm, itu diucapkan untuk kabar buruk. Dia punya kabar baik!'] },
        ] },
      quiz('on cloud nine', 'Extremely happy', 'Flying in an airplane', 'Sleeping on a cloud', '"On cloud nine" means very, very happy.'),
    ],
  },
  {
    id: 'm23', title: 'Butterflies in my stomach', meaning: 'feeling nervous', meaningId: 'deg-degan; gugup',
    example: 'Before my speech, I had butterflies in my stomach.', zone: 'funfair', level: 'A2', requires: ['m21'], xp: 70, coins: 40, item: 'shoes_purple', words: ['scared', 'brave', 'swing', 'hold on'],
    steps: [
      { type: 'talk', npc: 'dika', obj: 'Talk to the boy near the Swing Ride', lines: [
        ['Hi... I want to ride the Swing Ride, but I have butterflies in my stomach.', 'Hai... aku mau naik Ayunan Terbang, tapi aku deg-degan.'],
        ['It goes so high and so fast! Can you try it first?', 'Tinggi dan cepat sekali! Bisakah kamu coba duluan?'],
      ] },
      { type: 'ride', ride: 'swing', npc: 'dika', obj: 'Ride the Swing Ride until it stops', after: [['That was awesome! A little scary at first, but really fun.', 'Itu keren! Sedikit menakutkan di awal, tapi seru sekali.', 'wira']] },
      { type: 'choice', npc: 'dika', obj: 'Encourage Dika', intro: [['You did it! But... I\'m still a bit scared.', 'Kamu berhasil! Tapi... aku masih sedikit takut.']],
        q: ['What should I do?', 'Aku harus bagaimana?'], options: [
          { t: "Don't worry! Hold on tight and enjoy the view. You can do it!", ok: true, r: ['Okay... I\'ll be brave. Here I go!', 'Oke... aku akan berani. Ayo!'] },
          { t: "Don't worries, you is brave!", r: ['Say "Don\'t worry" and "you ARE brave".', 'Katakan "Don\'t worry" dan "you ARE brave".'] },
          { t: 'Just stay home if you are scared.', r: ['Oh... that doesn\'t help me feel brave.', 'Oh... itu tidak membuatku jadi berani.'] },
        ], after: [['The butterflies are gone! Thank you, Wira!', 'Deg-degannya hilang! Terima kasih, Wira!']] },
      quiz('butterflies in my stomach', 'Feeling nervous', 'Feeling hungry', 'Eating insects', 'If you have butterflies in your stomach, you feel nervous.'),
    ],
  },
  {
    id: 'm24', title: 'Jump for joy', meaning: 'to be extremely happy and excited', meaningId: 'melompat kegirangan; sangat gembira',
    example: 'When she heard the good news, she jumped for joy.', zone: 'funfair', level: 'B1', requires: ['m22', 'm23'], xp: 100, coins: 60, item: 'jacket_rainbow', words: ['balloon', 'clown', 'show', 'suggestion'],
    steps: [
      { type: 'talk', npc: 'popo', obj: 'Meet Om Popo the clown near the Trampoline', lines: [
        ['Oh no, oh no! The wind took my show balloons, and my show starts soon!', 'Aduh, aduh! Angin membawa balon pertunjukanku, padahal pertunjukanku segera mulai!'],
        ['Please find my three balloons around Taman Ria!', 'Tolong temukan tiga balonku di sekitar Taman Ria!'],
      ] },
      { type: 'collect', items: [[120, -63.5], [127, -93.5], [149, -80]], what: 'balloons', one: 'a balloon', color: '#f15bb5', size: [0.6, 0.75, 0.6], lift: 1.2, obj: 'Find 3 balloons around Taman Ria' },
      { type: 'choice', npc: 'popo', obj: 'Bring the balloons back to Om Popo', intro: [['My balloons! Now, let\'s plan the show.', 'Balonku! Sekarang, ayo rencanakan pertunjukannya.']],
        q: ['What should we do first?', 'Apa yang sebaiknya kita lakukan dulu?'], options: [
          { t: "Why don't we start with the slide? Kids love it!", ok: true, r: ['Great idea! Show me how to slide.', 'Ide bagus! Tunjukkan cara meluncur.'] },
          { t: "Why we don't start with the slide?", r: ['For suggestions, the order is "Why DON\'T WE start...?"', 'Untuk saran, urutannya "Why DON\'T WE start...?"'] },
          { t: "Let's to start with the slide.", r: ['After "Let\'s", use the base verb: "Let\'s START".', 'Setelah "Let\'s", pakai kata kerja dasar: "Let\'s START".'] },
        ] },
      { type: 'ride', ride: 'slide', npc: 'popo', obj: 'Climb the stairs and go down the Slide', after: [['Whoosh! Down the slide!', 'Wuuush! Meluncur ke bawah!', 'wira']] },
      { type: 'ride', ride: 'trampoline', npc: 'popo', obj: 'Bounce on the Trampoline', after: [['Boing, boing! Look, the kids are jumping for joy!', 'Boing, boing! Lihat, anak-anak melompat kegirangan!', 'popo']] },
      { type: 'talk', npc: 'popo', obj: 'Talk to Om Popo', lines: [
        ['Bravo, Wira! The best show in Taman Ria!', 'Bravo, Wira! Pertunjukan terbaik di Taman Ria!'],
        ['Thank you! This rainbow jacket is for my best helper.', 'Terima kasih! Jaket pelangi ini untuk penolong terbaikku.'],
      ] },
      quiz('jump for joy', 'Be extremely happy and excited', 'Practice jumping', 'Play on a trampoline', 'To jump for joy means to be very happy.'),
    ],
  },
  // ======================= SEKOLAH (School & Sports) =======================
  {
    id: 'm25', title: 'Practice makes perfect', meaning: 'you get better by doing something again and again', meaningId: 'latihan membuat sempurna; makin sering berlatih makin mahir',
    example: "I'm not good at English yet, but practice makes perfect!", zone: 'school', level: 'A2', requires: ['m1'], xp: 70, coins: 40, item: 'jacket_sport', words: ['classroom', 'teacher', 'test', 'practice'],
    steps: [
      { type: 'choice', npc: 'anton', obj: "Knock on the teachers' room door at Sunrise School", intro: [['(Knock, knock!)', '(Tok, tok!)', 'wira']],
        q: ["(You are at the teachers' room door. What do you say?)", '(Kamu di depan pintu ruang guru. Apa yang kamu ucapkan?)'], options: [
          { t: 'Excuse me, may I come in?', ok: true, r: ['Yes, please come in, Wira! Good morning.', 'Ya, silakan masuk, Wira! Selamat pagi.'] },
          { t: 'Can I came in?', r: ['After "can", use the base verb: "come", not "came". "May I come in?" is even more polite.', 'Setelah "can", pakai kata kerja dasar: "come", bukan "came". "May I come in?" lebih sopan lagi.'] },
          { t: 'I come in now.', r: ['Hmm, that\'s not polite. Ask first: "May I come in?"', 'Hmm, itu kurang sopan. Minta izin dulu: "May I come in?"'] },
        ], after: [
          ['My students have an English test tomorrow. They are nervous, but practice makes perfect!', 'Murid-muridku ada ujian bahasa Inggris besok. Mereka gugup, tapi latihan membuat sempurna!'],
          ['Please take these practice tests to Bu Wulan. Read the label!', 'Tolong bawa soal latihan ini ke Bu Wulan. Baca labelnya!'],
        ],
        gives: { id: 'p_tests', label: 'For: Bu Wulan, the PE teacher.\nShe wears a BLUE TRACKSUIT and a WHITE CAP.\nShe is next to the FOOTBALL FIELD.', labelId: 'Untuk: Bu Wulan, guru olahraga. Dia memakai BAJU TRAINING BIRU dan TOPI PUTIH. Dia di samping LAPANGAN SEPAK BOLA.' } },
      { type: 'deliver', parcel: 'p_tests', target: 'wulan', thanks: [
        ['Practice tests for my class! Thank you, Wira.', 'Soal latihan untuk kelasku! Terima kasih, Wira.'],
        ['Oh no, look! The students left three footballs all over the school. Can you find them?', 'Aduh, lihat! Murid-murid meninggalkan tiga bola di seluruh sekolah. Bisa kamu temukan?'],
      ] },
      { type: 'collect', items: [[-145, -65], [-112, -60], [-133.5, -78]], what: 'footballs', one: 'a football', color: '#f6f3ea', size: [0.55, 0.55, 0.55], lift: 0.3, obj: 'Find 3 footballs around the school' },
      { type: 'choice', npc: 'raka', obj: 'Bring the balls to Raka on the football field', intro: [['My balls! Thanks, Wira. But I always miss the goal...', 'Bolaku! Makasih, Wira. Tapi aku selalu gagal mencetak gol...']],
        q: ['How can I become a better player?', 'Bagaimana caranya jadi pemain yang lebih baik?'], options: [
          { t: 'Keep practicing every day. Practice makes perfect!', ok: true, r: ["You're right! I'll practice after school every day.", 'Kamu benar! Aku akan latihan setiap hari sepulang sekolah.'] },
          { t: 'You should to practice more.', r: ['After "should", use the base verb without "to": "You should practice".', 'Setelah "should", pakai kata kerja dasar tanpa "to": "You should practice".'] },
          { t: 'You must practicing every day.', r: ['After "must", use the base verb: "You must practice".', 'Setelah "must", pakai kata kerja dasar: "You must practice".'] },
        ] },
      quiz('practice makes perfect', 'You get better by doing something many times', 'Teachers are always perfect', 'Practice is only for sport', '"Practice makes perfect" means you improve by doing something again and again.'),
    ],
  },
  // ======================= STASIUN KERETA GANTUNG (Time & Schedules) =======================
  {
    id: 'm26', title: 'Better late than never', meaning: 'it is better to do something late than not at all', meaningId: 'lebih baik terlambat daripada tidak sama sekali',
    example: 'He finished his homework at midnight — better late than never!', zone: 'station', level: 'B1', requires: ['m1'], xp: 90, coins: 50, item: 'hat_conductor', words: ['platform', 'wallet', 'announcement', 'quarter past'],
    steps: [
      { type: 'talk', npc: 'yusuf', obj: 'Talk to Pak Yusuf at the Cable Car Station', lines: [
        ['Wira! A passenger ran to catch the cable car and dropped his wallet.', 'Wira! Seorang penumpang berlari mengejar kereta gantung dan menjatuhkan dompetnya.'],
        ['He was late, but maybe he can still catch the cable car to Taman Ria.', 'Dia terlambat, tapi mungkin dia masih bisa naik kereta gantung ke Taman Ria.'],
      ] },
      { type: 'pickup', npc: 'yusuf', obj: 'Take the wallet from Pak Yusuf', lines: [
        ['Here is the wallet. Listen to the station announcement — it tells you the platform!', 'Ini dompetnya. Dengarkan pengumuman stasiun — di situ disebutkan peronnya!'],
      ], parcel: { id: 'p_wallet', label: 'For: the man in a BROWN COAT\nwith GLASSES and a LAPTOP BAG.\nHe is taking the cable car to TAMAN RIA.\n(Which platform? Listen to the announcement!)', labelId: 'Untuk: pria bermantel COKELAT, BERKACAMATA, dan membawa TAS LAPTOP. Dia naik kereta gantung ke TAMAN RIA. (Peron berapa? Dengarkan pengumumannya!)' } },
      { type: 'listen', from: 'Station announcement', spot: 'platform2', obj: 'Listen to the announcement and go to the right platform',
        note: 'Attention, please. The city tour group will meet on platform 1 at half past four. The cable car to Taman Ria is delayed. It will leave from platform 2 at a quarter past four. Thank you.',
        noteId: 'Mohon perhatian. Rombongan wisata kota berkumpul di peron 1 pukul setengah lima. Kereta gantung ke Taman Ria terlambat. Kereta itu akan berangkat dari peron 2 pukul empat lewat seperempat. Terima kasih.',
        arrive: ['Platform 2 — the cable car to Taman Ria! I see a man in a brown coat.', 'Peron 2 — kereta gantung ke Taman Ria! Aku melihat pria bermantel cokelat.'] },
      { type: 'deliver', parcel: 'p_wallet', target: 'surya', thanks: [
        ['My wallet! I thought I lost it forever. Thank you so much!', 'Dompetku! Kukira hilang selamanya. Terima kasih banyak!'],
      ] },
      { type: 'choice', npc: 'surya', obj: 'Answer Pak Surya', intro: [['Oh no, what time is it? Did I miss my cable car?', 'Aduh, jam berapa sekarang? Apa aku ketinggalan kereta gantung?']],
        q: ['What time does my cable car leave?', 'Jam berapa kereta gantungku berangkat?'], options: [
          { t: "Don't worry! It leaves at a quarter past four, from this platform.", ok: true, r: ['Phew! A quarter past four — I still have time.', 'Fiuh! Jam empat lewat seperempat — masih ada waktu.'] },
          { t: 'It leave at four fifteen.', r: ['With "it", add -s: "It leaveS".', 'Dengan "it", tambahkan -s: "It leaveS".'] },
          { t: 'It left at a quarter past four.', r: ['"Left" is the past — the cable car hasn\'t gone yet! Use "leaves".', '"Left" bentuk lampau — kereta gantungnya belum berangkat! Pakai "leaves".'] },
        ], after: [['I was late today, but I found my wallet AND my cable car. Better late than never!', 'Aku terlambat hari ini, tapi dompet DAN kereta gantungku ketemu. Lebih baik terlambat daripada tidak sama sekali!']] },
      quiz('better late than never', 'Doing something late is better than not doing it', 'Always arrive late', 'Never take the cable car', '"Better late than never" means it is better to do something late than not at all.'),
    ],
  },
  {
    id: 'm35', title: "The sky's the limit", meaning: 'there is no limit to what you can do', meaningId: 'tidak ada batas untuk apa yang bisa kamu capai',
    example: "Study hard and the sky's the limit!", zone: 'station', level: 'A2', requires: ['m26'], xp: 80, coins: 45, item: 'jacket_sky', words: ['cable car', 'cabin', 'view', 'ahead'],
    steps: [
      { type: 'talk', npc: 'yusuf', obj: 'Talk to Pak Yusuf at the Cable Car Station', lines: [
        ['Wira! Gita is our new operator at the mini station. It is her first week.', 'Wira! Gita operator baru kami di stasiun mini. Ini minggu pertamanya.'],
        ['I wrote her a letter. She works hard, so the sky\'s the limit for her!', 'Aku menulis surat untuknya. Dia rajin bekerja, jadi tidak ada batas untuknya!'],
      ] },
      { type: 'pickup', npc: 'yusuf', obj: "Take Pak Yusuf's letter", lines: [
        ['Take the cable car to Taman Ria. She is on the platform there.', 'Naiklah kereta gantung ke Taman Ria. Dia ada di peron sana.'],
      ], parcel: { id: 'p_letter_gita', label: 'For: the cable car operator.\nShe wears a PURPLE uniform and YELLOW headphones.\nMINI STATION — in Taman Ria.', labelId: 'Untuk: operator kereta gantung. Dia memakai seragam UNGU dan headphone KUNING. STASIUN MINI — di Taman Ria.' } },
      { type: 'ride', ride: 'cablecar', npc: 'gita', obj: 'Ride the cable car to the end of the line', after: [['What a view! The whole city looks so small from up here.', 'Pemandangannya luar biasa! Seluruh kota terlihat kecil dari atas sini.', 'wira']] },
      { type: 'deliver', parcel: 'p_letter_gita', target: 'gita', thanks: [
        ['A letter from Pak Yusuf? "The sky\'s the limit." Oh, that is so kind!', 'Surat dari Pak Yusuf? "Tidak ada batas untukmu." Oh, baik sekali!'],
      ] },
      { type: 'choice', npc: 'gita', obj: 'Encourage Mbak Gita', intro: [['One day I want to be a station master, too.', 'Suatu hari aku juga ingin jadi kepala stasiun.']],
        q: ['Do you think I can do it?', 'Menurutmu aku bisa?'], options: [
          { t: "Of course! If you work hard, the sky's the limit.", ok: true, r: ['Thank you! Now I feel ready for anything.', 'Terima kasih! Sekarang aku merasa siap untuk apa saja.'] },
          { t: 'Yes, you can to do it.', r: ['After "can", use the base verb without "to": "You can do it".', 'Setelah "can", pakai kata kerja dasar tanpa "to": "You can do it".'] },
          { t: 'If you will work hard, you succeed.', r: ['Use the present after "if": "If you WORK hard, you WILL succeed".', 'Setelah "if" pakai bentuk sekarang: "If you WORK hard, you WILL succeed".'] },
        ], after: [['Please ride back and tell Pak Yusuf I said thank you!', 'Tolong naik lagi dan sampaikan terima kasihku ke Pak Yusuf!']] },
      { type: 'ride', ride: 'cablecar', npc: 'gita', obj: 'Ride the cable car back to the City Center', after: [['Back in the City Center! Time to find Pak Yusuf.', 'Kembali di Pusat Kota! Waktunya menemui Pak Yusuf.', 'wira']] },
      { type: 'talk', npc: 'yusuf', obj: 'Tell Pak Yusuf what Gita said', lines: [
        ['Gita loved your letter. She said thank you!', 'Gita suka sekali surat Bapak. Dia bilang terima kasih!', 'wira'],
        ['Wonderful! And for you too, Wira — the sky\'s the limit.', 'Bagus sekali! Dan untukmu juga, Wira — tidak ada batasnya.'],
      ] },
      quiz("the sky's the limit", 'There is no limit to what you can do', 'The weather is bad for flying', 'You must not go too high', '"The sky\'s the limit" means anything is possible for you.'),
    ],
  },
  // ======================= KEBUN BINATANG (Animals & Comparisons) =======================
  {
    id: 'm27', title: 'Hold your horses', meaning: 'wait; be patient', meaningId: 'tunggu dulu; sabar',
    example: "Hold your horses! The food isn't ready yet.", zone: 'zoo', level: 'A2', requires: ['m1'], xp: 60, coins: 35, item: 'hat_ranger', words: ['zookeeper', 'giraffe', 'feed', 'patient'],
    steps: [
      { type: 'choice', npc: 'nia', obj: 'Talk to Mbak Nia at the zoo gate', intro: [['Welcome to the City Zoo! It is free for couriers today.', 'Selamat datang di Kebun Binatang Kota! Hari ini gratis untuk kurir.']],
        q: ['How can I help you?', 'Ada yang bisa kubantu?'], options: [
          { t: 'Excuse me, where can I find the zookeeper?', ok: true, r: ['He is between the elephants and the giraffes. Go straight, then turn right.', 'Dia di antara gajah dan jerapah. Jalan lurus, lalu belok kanan.'] },
          { t: 'Where is live the zookeeper?', r: ['Try "Where IS the zookeeper?" or "Where can I find the zookeeper?"', 'Coba "Where IS the zookeeper?" atau "Where can I find the zookeeper?"'] },
          { t: 'Zookeeper! Now!', r: ['Oh, please be polite. Start with "Excuse me".', 'Aduh, yang sopan ya. Mulailah dengan "Excuse me".'] },
        ] },
      { type: 'talk', npc: 'dedi', obj: 'Find Mas Dedi, the zookeeper, near the elephants', lines: [
        ['Can I feed the giraffes now? I want to do it right away!', 'Boleh aku memberi makan jerapah sekarang? Aku mau langsung!', 'wira'],
        ['Hold your horses, Wira! First we need their food.', 'Sabar dulu, Wira! Kita butuh makanannya dulu.'],
        ['I left three baskets of leaves around the zoo. Can you find them?', 'Aku meninggalkan tiga keranjang daun di sekitar kebun binatang. Bisa kamu cari?'],
      ] },
      { type: 'collect', items: [[-147, -22], [-124, -36], [-128, 8]], what: 'baskets of leaves', one: 'a basket of leaves', color: '#52b788', size: [0.8, 0.6, 0.8], obj: 'Find 3 green baskets of leaves in the zoo' },
      { type: 'choice', npc: 'dedi', obj: 'Bring the leaves back to Mas Dedi', intro: [['Great, now we can feed them. Look at that long neck!', 'Bagus, sekarang kita bisa memberi makan. Lihat leher panjang itu!']],
        q: ['Which animal is taller, the giraffe or the elephant?', 'Hewan mana yang lebih tinggi, jerapah atau gajah?'], options: [
          { t: 'The giraffe is taller than the elephant.', ok: true, r: ['Exactly! "Taller than" — perfect comparison.', 'Tepat! "Taller than" — perbandingan yang sempurna.'] },
          { t: 'The giraffe is more tall than the elephant.', r: ['For short words add -er: "tallER", not "more tall".', 'Untuk kata pendek tambahkan -er: "tallER", bukan "more tall".'] },
          { t: 'The giraffe is taller that the elephant.', r: ['Almost! We compare with "thaN", not "thaT".', 'Hampir! Kita membandingkan dengan "thaN", bukan "thaT".'] },
        ], after: [['You waited, and now they are eating from your hand. Good job!', 'Kamu mau menunggu, dan sekarang mereka makan dari tanganmu. Hebat!']] },
      quiz('hold your horses', 'Wait and be patient', 'Ride a horse carefully', 'Run as fast as you can', '"Hold your horses" tells someone to slow down and wait.'),
    ],
  },
  {
    id: 'm28', title: 'Monkey business', meaning: 'silly or naughty behavior', meaningId: 'kelakuan jahil; ulah iseng',
    example: 'Stop that monkey business and do your homework!', zone: 'zoo', level: 'A2', requires: ['m27'], xp: 70, coins: 40, item: 'bag_safari', words: ['camera', 'steal', 'naughty', 'behind'],
    steps: [
      { type: 'talk', npc: 'bimo', obj: 'Talk to Bimo near the lions', lines: [
        ['Oh no! An orangutan opened my bag and took my things!', 'Aduh! Seekor orangutan membuka tasku dan mengambil barang-barangku!'],
        ['He threw my camera, my hat box and my lunch box everywhere. What monkey business!', 'Dia melempar kamera, kotak topi, dan kotak makanku ke mana-mana. Benar-benar ulah jahil!'],
      ] },
      { type: 'collect', items: [[-127.5, -39.5], [-122.8, -12], [-130.8, -9]], what: 'lost things', one: "one of Bimo's things", color: '#f4a261', size: [0.6, 0.45, 0.45], obj: "Find Bimo's 3 lost things around the orangutans and lions" },
      { type: 'choice', npc: 'bimo', obj: 'Give the things back to Bimo', intro: [['My camera! Where was it?', 'Kameraku! Tadi di mana?']],
        q: ['What did the orangutan do?', 'Apa yang dilakukan orangutan itu?'], options: [
          { t: 'He took your things and ran away!', ok: true, r: ['Ha ha! He is so naughty, but very smart.', 'Ha ha! Dia nakal sekali, tapi sangat pintar.'] },
          { t: 'He taked your things.', r: ['"Take" is irregular: take – TOOK – taken.', '"Take" tidak beraturan: take – TOOK – taken.'] },
          { t: 'He was take your things.', r: ['For a finished action, just use the past: "He TOOK your things".', 'Untuk kejadian yang sudah selesai, cukup bentuk lampau: "He TOOK your things".'] },
        ], after: [['Please bring this funny photo to the boy who loves penguins!', 'Tolong bawa foto lucu ini ke anak yang suka pinguin!']],
        gives: { id: 'p_photo', label: 'For: the boy with SPIKY hair\nand a YELLOW T-shirt.\nHe is watching the PENGUINS.', labelId: 'Untuk: anak laki-laki berambut JABRIK dengan kaus KUNING. Dia sedang menonton PINGUIN.' } },
      { type: 'deliver', parcel: 'p_photo', target: 'gilang', thanks: [
        ['Ha ha ha! The orangutan is wearing a hat! What monkey business!', 'Ha ha ha! Orangutannya pakai topi! Jahil sekali!'],
      ] },
      quiz('monkey business', 'Silly or naughty behavior', 'A shop that sells monkeys', 'A very serious job', '"Monkey business" means naughty or silly behavior.'),
    ],
  },
  {
    id: 'm29', title: 'The elephant in the room', meaning: 'a big problem that everyone sees but nobody talks about', meaningId: 'masalah besar yang diketahui semua orang tetapi tidak dibicarakan',
    example: "Nobody studied for the test. That's the elephant in the room.", zone: 'zoo', level: 'B1', requires: ['m27'], xp: 90, coins: 50, item: 'shoes_safari', words: ['vet', 'medicine', 'heavy', 'problem'],
    steps: [
      { type: 'talk', npc: 'ratih', obj: 'Talk to Dr. Ratih, the zoo vet', lines: [
        ['Wira, there is a problem, but nobody wants to talk about it.', 'Wira, ada masalah, tapi tidak ada yang mau membicarakannya.'],
        ['The big elephant is getting too heavy. It really is the elephant in the room!', 'Gajah besar itu makin kelebihan berat. Itu benar-benar masalah besar yang didiamkan!'],
        ['Someone gives her cake every day. I left a voice message about it.', 'Seseorang memberinya kue setiap hari. Aku meninggalkan pesan suara tentang itu.'],
      ] },
      { type: 'listen', from: 'Dr. Ratih', spot: 'elephants', obj: 'Listen to the voice message and go to the right place',
        note: 'Hello, Wira. Please go to the animal with the longest nose and the biggest ears. Stand in front of its fence, across from the giraffes. The zookeeper is there. Ask him about the cake.',
        noteId: 'Halo, Wira. Tolong pergi ke hewan dengan hidung terpanjang dan telinga terbesar. Berdirilah di depan pagarnya, di seberang jerapah. Penjaga hewan ada di sana. Tanyakan soal kue itu.',
        arrive: ['The longest nose and the biggest ears... the elephants! And there is Mas Dedi.', 'Hidung terpanjang dan telinga terbesar... gajah! Dan itu Mas Dedi.'] },
      { type: 'choice', npc: 'dedi', obj: 'Talk to Mas Dedi about the elephant', intro: [['H-hi, Wira. The elephant? She is... fine. Totally fine!', 'H-hai, Wira. Gajahnya? Dia... baik. Baik-baik saja!']],
        q: ['(How do you talk about the problem politely?)', '(Bagaimana membicarakan masalahnya dengan sopan?)'], options: [
          { t: "Let's talk about the elephant in the room. Do you give her cake?", ok: true, r: ["Oh... yes. It's me. She looks so happy when she eats cake!", 'Oh... ya. Itu aku. Dia kelihatan bahagia sekali kalau makan kue!'] },
          { t: 'You are giving her cake every days, right?', r: ['Close! "Every day" has no -s. And ask more gently.', 'Hampir! "Every day" tanpa -s. Dan tanyakan dengan lebih halus.'] },
          { t: 'You are a bad zookeeper!', r: ['That hurts! Talk about the problem, not about the person.', 'Itu menyakitkan! Bicarakan masalahnya, bukan orangnya.'] },
        ], after: [['You are right. From today: only leaves and fruit. Please give Dr. Ratih this food plan.', 'Kamu benar. Mulai hari ini hanya daun dan buah. Tolong berikan rencana makan ini ke Dr. Ratih.']],
        gives: { id: 'p_plan', label: 'For: the VET.\nShe wears a WHITE COAT and GREEN glasses.\nShe is between the LIONS and the ORANGUTANS.', labelId: 'Untuk: DOKTER HEWAN. Dia memakai JAS PUTIH dan kacamata HIJAU. Dia di antara SINGA dan ORANGUTAN.' } },
      { type: 'deliver', parcel: 'p_plan', target: 'ratih', thanks: [
        ['A new food plan! Thank you for talking about the elephant in the room.', 'Rencana makan baru! Terima kasih sudah berani membicarakan masalah ini.'],
      ] },
      quiz('the elephant in the room', 'A big problem nobody wants to talk about', 'A very large pet', 'A room that is too small', '"The elephant in the room" is an obvious problem that people avoid talking about.'),
    ],
  },
  {
    id: 'm30', title: "The lion's share", meaning: 'the biggest part of something', meaningId: 'bagian terbesar dari sesuatu',
    example: "My brother ate the lion's share of the pizza.", zone: 'zoo', level: 'B1', requires: ['m27'], xp: 90, coins: 50, item: 'jacket_safari', words: ['share', 'meat', 'hungry', 'smallest'],
    steps: [
      { type: 'talk', npc: 'komang', obj: 'Talk to Bli Komang near the Komodo dragons', lines: [
        ['Lunch time at the zoo! I must share the meat today.', 'Waktunya makan siang di kebun binatang! Hari ini aku harus membagi daging.'],
        ['Ten kilos for the lions, three for the Komodo dragon... and one fish for each penguin.', 'Sepuluh kilo untuk singa, tiga untuk komodo... dan satu ikan untuk tiap pinguin.'],
      ] },
      { type: 'choice', npc: 'komang', obj: 'Help Bli Komang share the food', intro: [["So who gets the lion's share?", 'Jadi siapa yang dapat bagian terbesar?']],
        q: ['Which animals get the most meat?', 'Hewan mana yang mendapat daging paling banyak?'], options: [
          { t: 'The lions get the most meat.', ok: true, r: ["Right! They really get the lion's share.", 'Benar! Mereka benar-benar dapat bagian terbesar.'] },
          { t: 'The lions get the more meat.', r: ['Comparing three or more? Use "the MOST".', 'Membandingkan tiga atau lebih? Pakai "the MOST".'] },
          { t: 'The penguins get the most meat.', r: ['One little fish each? Listen to the numbers again!', 'Satu ikan kecil per ekor? Perhatikan lagi angkanya!'] },
        ], after: [['Three meat boxes fell off my cart. Can you pick them up?', 'Tiga kotak daging jatuh dari gerobakku. Bisa kamu ambilkan?']] },
      { type: 'collect', items: [[-121.4, -34], [-104, -22], [-133, -4.8]], what: 'meat boxes', one: 'a meat box', color: '#c1121f', size: [0.7, 0.5, 0.7], obj: 'Find 3 red meat boxes in the zoo' },
      { type: 'pickup', npc: 'komang', obj: 'Bring the boxes to Bli Komang', lines: [
        ['Perfect, thank you! One more thing: a lunch box for a person this time.', 'Sempurna, terima kasih! Satu lagi: kali ini kotak makan untuk orang.'],
      ], parcel: { id: 'p_lunch', label: 'For: the photographer with a RED BERET.\nHe is hungry! He waits near the LIONS.', labelId: 'Untuk: fotografer dengan BARET MERAH. Dia lapar! Dia menunggu dekat SINGA.' } },
      { type: 'deliver', parcel: 'p_lunch', target: 'bimo', thanks: [
        ["Lunch! Sit down, Wira. We'll share it — but I'm so hungry, I want the lion's share!", 'Makan siang! Duduk, Wira. Kita bagi — tapi aku lapar sekali, aku mau bagian terbesarnya!'],
      ] },
      quiz("the lion's share", 'The biggest part of something', 'Food for a lion', 'An equal part for everyone', '"The lion\'s share" is the largest part.'),
    ],
  },
  // ======================= TAMAN BUNGA & DANAU (Flowers & Weather) =======================
  {
    id: 'm31', title: 'Fresh as a daisy', meaning: 'full of energy; clean and fresh', meaningId: 'segar bugar; penuh energi',
    example: 'After a good sleep, I felt fresh as a daisy.', zone: 'garden', level: 'A1', requires: ['m1'], xp: 50, coins: 30, item: 'hat_flower', words: ['garden', 'daisy', 'bouquet', 'lake'],
    steps: [
      { type: 'talk', npc: 'melati', obj: 'Talk to Bu Melati at the Flower Garden', lines: [
        ['Good morning! You look fresh as a daisy today, Wira.', 'Selamat pagi! Kamu kelihatan segar bugar hari ini, Wira.'],
        ['Good morning, Bu Melati! Your garden is beautiful.', 'Selamat pagi, Bu Melati! Kebun Ibu indah sekali.', 'wira'],
      ] },
      { type: 'choice', npc: 'melati', obj: 'Choose flowers with Bu Melati', intro: [['I want to make a bouquet for my friend. She loves white flowers.', 'Aku mau membuat buket untuk temanku. Dia suka bunga putih.']],
        q: ['Which flowers should I use?', 'Bunga mana yang sebaiknya kupakai?'], options: [
          { t: 'These white daisies are beautiful.', ok: true, r: ['Good choice! Daisies it is.', 'Pilihan bagus! Bunga daisy kalau begitu.'] },
          { t: 'This white daisies are beautiful.', r: ['For more than one, say "THESE daisies".', 'Kalau lebih dari satu, pakai "THESE daisies".'] },
          { t: 'These red roses are beautiful.', r: ['They are, but she loves WHITE flowers.', 'Memang, tapi dia suka bunga PUTIH.'] },
        ], gives: { id: 'p_bouquet', label: 'For: my old friend.\nShe has WHITE hair and a PURPLE coat.\nShe is sitting on a bench by the LAKE.', labelId: 'Untuk: teman lamaku. Rambutnya PUTIH dan mantelnya UNGU. Dia duduk di bangku tepi DANAU.' } },
      { type: 'deliver', parcel: 'p_bouquet', target: 'oma', thanks: [
        ['Daisies! Oh, thank you, dear. Now I feel fresh as a daisy, too!', 'Bunga daisy! Oh, terima kasih, Nak. Sekarang Oma juga merasa segar bugar!'],
      ] },
      quiz('fresh as a daisy', 'Full of energy and fresh', 'Very sleepy', 'Wearing a flower', '"Fresh as a daisy" means healthy, clean, and full of energy.'),
    ],
  },
  {
    id: 'm32', title: 'Rock the boat', meaning: 'to cause trouble in a calm situation', meaningId: 'membuat masalah saat keadaan sedang tenang',
    example: "Everyone is happy, so please don't rock the boat.", zone: 'garden', level: 'B1', requires: ['m31'], xp: 90, coins: 50, item: 'hat_sailor', words: ['swan', 'island', 'calm', 'on board'],
    steps: [
      { type: 'talk', npc: 'jaka', obj: 'Talk to Pak Jaka at the boat dock', lines: [
        ['Welcome to the lake! The water is calm today.', 'Selamat datang di danau! Airnya tenang hari ini.'],
        ['On my boats there is one rule: don\'t rock the boat!', 'Di perahuku ada satu aturan: jangan mengguncang perahu!'],
        ['People also say it when everything is fine and somebody wants to make trouble.', 'Orang juga mengatakannya ketika semua baik-baik saja lalu ada yang mau membuat masalah.'],
      ] },
      { type: 'ride', ride: 'boat', npc: 'jaka', obj: 'Ride a swan boat around the island', after: [['That was so calm and beautiful. I sat still and didn\'t rock the boat!', 'Tenang dan indah sekali. Aku duduk diam dan tidak mengguncang perahu!', 'wira']] },
      { type: 'choice', npc: 'jaka', obj: 'Tell Pak Jaka about the boat ride', intro: [['You are back! Did you enjoy the lake?', 'Kamu kembali! Kamu menikmati danaunya?']],
        q: ['What did you see from the boat?', 'Apa yang kamu lihat dari perahu?'], options: [
          { t: 'I saw a small island with a pink roof.', ok: true, r: ['Yes, the little pavilion! I built it myself.', 'Ya, gazebo kecil itu! Aku membangunnya sendiri.'] },
          { t: 'I seen a small island.', r: ['"Seen" needs "have". For the past, say "I SAW".', '"Seen" butuh "have". Untuk masa lampau pakai "I SAW".'] },
          { t: 'I see a small island before.', r: ['It is finished, so use the past: "I SAW".', 'Itu sudah selesai, jadi pakai bentuk lampau: "I SAW".'] },
        ], after: [['The artist and I disagree about the boat colors. She wants pink boats. I want white ones.', 'Aku dan si pelukis tidak sepakat soal warna perahu. Dia mau merah muda. Aku mau putih.']] },
      { type: 'choice', npc: 'kirana', obj: 'Talk to Kirana, the artist, south of the lake', intro: [['Pak Jaka wants only white boats. I am so angry! I will shout at him!', 'Pak Jaka cuma mau perahu putih. Aku kesal sekali! Akan kumarahi dia!']],
        q: ['What should I do?', 'Aku harus bagaimana?'], options: [
          { t: "Don't rock the boat. Why don't you use both colors?", ok: true, r: ['Both colors? That is a great idea! Everyone will be happy.', 'Dua warna? Ide bagus! Semua orang akan senang.'] },
          { t: "Don't to shout at him.", r: ['After "don\'t", use the base verb: "Don\'t shout".', 'Setelah "don\'t", pakai kata kerja dasar: "Don\'t shout".'] },
          { t: 'Yes! Shout at him now!', r: ['Hmm, that would really rock the boat. Try a calm suggestion.', 'Hmm, itu justru memperkeruh keadaan. Coba saran yang tenang.'] },
        ] },
      { type: 'talk', npc: 'jaka', obj: 'Tell Pak Jaka the good news', lines: [
        ['Kirana agrees: white boats AND pink boats!', 'Kirana setuju: perahu putih DAN merah muda!', 'wira'],
        ['Wonderful. A calm lake and a calm crew. Thank you, Wira!', 'Bagus sekali. Danau tenang, kru pun tenang. Terima kasih, Wira!'],
      ] },
      quiz('rock the boat', 'Cause trouble when things are calm', 'Listen to music on a boat', 'Fall into the water', '"Rock the boat" means to upset a calm situation.'),
    ],
  },
  {
    id: 'm33', title: 'Nip it in the bud', meaning: 'to stop a small problem before it becomes big', meaningId: 'menghentikan masalah kecil sebelum menjadi besar',
    example: 'He started coming late, so the teacher nipped it in the bud.', zone: 'garden', level: 'B1', requires: ['m31'], xp: 90, coins: 50, item: 'jacket_garden', words: ['weed', 'bud', 'windmill', 'grow'],
    steps: [
      { type: 'talk', npc: 'melati', obj: 'Talk to Bu Melati about the garden', lines: [
        ['Look, Wira — weeds! They are small now, but they grow very fast.', 'Lihat, Wira — gulma! Sekarang masih kecil, tapi tumbuhnya cepat sekali.'],
        ['We must nip it in the bud. Can you pull out four weeds for me?', 'Kita harus menghentikannya sejak awal. Bisa cabutkan empat gulma untukku?'],
      ] },
      { type: 'collect', items: [[-109.5, 55], [-135, 59.4], [-143, 18.2], [-109.5, 23]], what: 'weeds', one: 'a weed', color: '#606c38', size: [0.4, 0.7, 0.4], obj: 'Pull out 4 dark green weeds on the garden paths' },
      { type: 'listen', from: 'Bu Melati', spot: 'windmill', obj: 'Listen to the voice message and go to the right place',
        note: 'Wonderful work, Wira! Now the flowers need water. Please go to the tall white tower on the west side of the lake. It has a red roof, and its arms turn in the wind. The keeper is next to it.',
        noteId: 'Kerja bagus, Wira! Sekarang bunga-bunga butuh air. Tolong pergi ke menara putih tinggi di sisi barat danau. Atapnya merah, dan lengannya berputar ditiup angin. Penjaganya ada di sebelahnya.',
        arrive: ['A white tower with turning arms... this is the windmill!', 'Menara putih dengan lengan berputar... ini kincir angin!'] },
      { type: 'choice', npc: 'made', obj: 'Ask Pak Made for water', intro: [['A small hole in my water pipe. It is only a little hole...', 'Ada lubang kecil di pipa airku. Cuma lubang kecil...']],
        q: ['Should I fix it today or next month?', 'Kuperbaiki hari ini atau bulan depan?'], options: [
          { t: "You should fix it today, before it gets bigger.", ok: true, r: ['You are right. Nip it in the bud!', 'Kamu benar. Hentikan sejak awal!'] },
          { t: 'You should fix it today, before it gets more big.', r: ['"Big" is short: "biggER", not "more big".', '"Big" kata pendek: "biggER", bukan "more big".'] },
          { t: 'Next month. A small hole is no problem.', r: ['Hmm, small problems grow — just like weeds!', 'Hmm, masalah kecil bisa membesar — seperti gulma!'] },
        ], after: [['There, the pipe is fixed. The water is running again!', 'Nah, pipanya beres. Airnya mengalir lagi!']] },
      { type: 'talk', npc: 'melati', obj: 'Go back to Bu Melati', lines: [
        ['No weeds, no broken pipe. We nipped every problem in the bud!', 'Tak ada gulma, tak ada pipa bocor. Kita menghentikan semua masalah sejak awal!'],
      ] },
      quiz('nip it in the bud', 'Stop a problem while it is still small', 'Pick a beautiful flower', 'Wait for a problem to end', '"Nip it in the bud" means stopping a problem early.'),
    ],
  },
  {
    id: 'm34', title: 'Turn over a new leaf', meaning: 'to change your behavior and start again', meaningId: 'membuka lembaran baru; memperbaiki kebiasaan',
    example: 'I was lazy last year, but now I will turn over a new leaf.', zone: 'garden', level: 'A2', requires: ['m31'], xp: 70, coins: 40, item: 'shoes_garden', words: ['greenhouse', 'seeds', 'habit', 'promise'],
    steps: [
      { type: 'talk', npc: 'tegar', obj: 'Talk to Tegar near the greenhouse', lines: [
        ['I used to play games all day. I never helped anyone.', 'Dulu aku main game seharian. Aku tidak pernah membantu siapa pun.'],
        ['But this year I want to turn over a new leaf. I will grow flowers!', 'Tapi tahun ini aku mau membuka lembaran baru. Aku akan menanam bunga!'],
        ['Can you ask the windmill keeper for some seeds, please?', 'Bisa tolong mintakan benih ke penjaga kincir angin?'],
      ] },
      { type: 'choice', npc: 'made', obj: 'Ask Pak Made at the windmill for seeds', intro: [['Hello! What brings you to my windmill?', 'Halo! Ada perlu apa ke kincirku?']],
        q: ['What do you need?', 'Kamu butuh apa?'], options: [
          { t: 'Could I have some flower seeds, please?', ok: true, r: ['Of course! Here are some sunflower seeds.', 'Tentu! Ini benih bunga matahari.'] },
          { t: 'Could I have a seeds, please?', r: ['"Seeds" is plural: "SOME seeds", not "a seeds".', '"Seeds" jamak: "SOME seeds", bukan "a seeds".'] },
          { t: 'Give me seeds.', r: ['A little more polite: "Could I have..., please?"', 'Lebih sopan sedikit: "Could I have..., please?"'] },
        ],
        gives: { id: 'p_seeds', label: 'For: the boy in an ORANGE hoodie\nwith black HEADPHONES.\nHe is near the GREENHOUSE.', labelId: 'Untuk: anak laki-laki berhoodie ORANYE dengan HEADPHONE hitam. Dia dekat RUMAH KACA.' } },
      { type: 'deliver', parcel: 'p_seeds', target: 'tegar', thanks: [
        ['My seeds! Thank you, Wira. I will water them every morning.', 'Benihku! Terima kasih, Wira. Aku akan menyiramnya setiap pagi.'],
      ] },
      { type: 'choice', npc: 'tegar', obj: 'Encourage Tegar', intro: [['It is hard to change old habits...', 'Susah mengubah kebiasaan lama...']],
        q: ['Do you have a new habit, too?', 'Kamu juga punya kebiasaan baru?'], options: [
          { t: 'Yes! I will read English every day.', ok: true, r: ["Cool! Let's turn over a new leaf together.", 'Keren! Ayo kita buka lembaran baru bersama.'] },
          { t: 'Yes! I will to read English every day.', r: ['After "will", use the base verb: "I will READ".', 'Setelah "will", pakai kata kerja dasar: "I will READ".'] },
          { t: 'Yes! I will reading English every day.', r: ['After "will", no -ing: "I will READ".', 'Setelah "will", tanpa -ing: "I will READ".'] },
        ] },
      quiz('turn over a new leaf', 'Change your behavior and start again', 'Clean the garden', 'Read the next page of a book', '"Turn over a new leaf" means starting fresh with better habits.'),
    ],
  },
  // ======================= TROWONGAN BAWAH TANAH (Mystery & Courage) =======================
  {
    id: 'm36', title: 'Get cold feet', meaning: 'to suddenly become too scared to do something', meaningId: 'tiba-tiba takut atau ragu melakukan sesuatu',
    example: 'I wanted to sing on stage, but I got cold feet.', zone: 'tunnel', level: 'A2', requires: ['m26'], xp: 90, coins: 30, item: 'hat_explorer', words: ['tunnel', 'candle', 'matches', 'dark'],
    steps: [
      { type: 'talk', npc: 'wiryo', obj: 'Talk to Pak Wiryo at the tunnel gate, next to the Cable Car Station', lines: [
        ['Shh... do you hear that? A student went into the old tunnel this morning.', 'Ssst... kamu dengar itu? Seorang siswa masuk ke trowongan tua pagi ini.'],
        ['He wanted to cross it, but he got cold feet. Now he is too scared to move!', 'Dia mau menyeberanginya, tapi nyalinya ciut. Sekarang dia terlalu takut untuk bergerak!'],
        ['Why is everyone afraid of this tunnel?', 'Kenapa semua orang takut pada trowongan ini?', 'wira'],
        ['Because you are never alone down there...', 'Karena di bawah sana kamu tidak pernah sendirian...'],
      ] },
      { type: 'pickup', npc: 'wiryo', obj: 'Take the matches from Pak Wiryo', lines: [
        ['Take these matches to him. And here is a candle for you. It is small, so stop at every candle stand!', 'Bawakan korek api ini untuknya. Dan ini lilin untukmu. Lilinnya kecil, jadi berhentilah di setiap tempat lilin!'],
        ['If a ghost comes, run to a safe room. Good luck, Wira.', 'Kalau ada hantu, lari ke ruangan aman. Semoga berhasil, Wira.'],
      ], parcel: { id: 'p_matches', label: 'For: the boy in a YELLOW raincoat.\nHe is hiding UNDERGROUND,\nin the room with many old BOOKS.', labelId: 'Untuk: anak laki-laki berjas hujan KUNING. Dia bersembunyi di BAWAH TANAH, di ruangan dengan banyak BUKU tua.' } },
      { type: 'deliver', parcel: 'p_matches', target: 'galih', thanks: [
        ['AAAH! Oh... you are not a ghost. You are a courier!', 'AAAH! Oh... kamu bukan hantu. Kamu kurir!'],
        ['Matches! Now I can light my candle again. Thank you!', 'Korek api! Sekarang aku bisa menyalakan lilinku lagi. Terima kasih!'],
      ] },
      { type: 'choice', npc: 'galih', obj: 'Help Galih feel brave', intro: [['I walked in, and then I got cold feet. My legs are still shaking.', 'Aku masuk, lalu nyaliku ciut. Kakiku masih gemetar.']],
        q: ['What should I do when I feel scared?', 'Aku harus bagaimana saat merasa takut?'], options: [
          { t: 'You should breathe slowly and stay near the light.', ok: true, r: ['Breathe slowly... Yes, I feel better already.', 'Bernapas pelan... Ya, aku sudah merasa lebih baik.'] },
          { t: 'You should to breathe slowly.', r: ['After "should", use the base verb without "to": "You should BREATHE".', 'Setelah "should", pakai kata kerja dasar tanpa "to": "You should BREATHE".'] },
          { t: 'You should breathing slowly.', r: ['After "should", no -ing: "You should BREATHE".', 'Setelah "should", tanpa -ing: "You should BREATHE".'] },
        ] },
      quiz('get cold feet', 'Suddenly become too scared to do something', 'Forget to wear your shoes', 'Walk in cold water', 'If you get cold feet, you lose your courage at the last moment.'),
    ],
  },
  {
    id: 'm37', title: 'Jump out of your skin', meaning: 'to be extremely surprised or frightened', meaningId: 'terkejut setengah mati',
    example: 'The door slammed and I nearly jumped out of my skin!', zone: 'tunnel', level: 'A2', requires: ['m36'], xp: 110, coins: 30, item: 'shoes_tunnel', words: ['scream', 'suddenly', 'underground', 'scared'],
    steps: [
      { type: 'talk', npc: 'galih', obj: 'Talk to Galih in the Old Library, underground', lines: [
        ['I was walking in the dark when, suddenly, a white ghost jumped at me!', 'Aku sedang berjalan dalam gelap ketika tiba-tiba hantu putih melompat ke arahku!'],
        ['I nearly jumped out of my skin! I screamed, I ran... and I dropped my notebooks.', 'Aku terkejut setengah mati! Aku menjerit, lari... dan menjatuhkan buku-buku catatanku.'],
        ['There are four red notebooks. I dropped them in the PRISON, the CLINIC, the WELL room, and the CLASSROOM.', 'Ada empat buku catatan merah. Jatuhnya di PENJARA, KLINIK, ruang SUMUR, dan ruang KELAS.'],
      ] },
      { type: 'collect', under: true, what: 'notebooks', one: 'a red notebook', color: '#c1272d', size: [0.45, 0.12, 0.6], lift: 0.9, obj: 'Find 4 red notebooks: prison, clinic, well room, classroom',
        items: [[ROOMS.prison.x, ROOMS.prison.z], [ROOMS.clinic.x, ROOMS.clinic.z], [ROOMS.well.x - 4, ROOMS.well.z - 4], [ROOMS.classroom.x - 0.4, ROOMS.classroom.z - 4.6]] },
      { type: 'choice', npc: 'galih', obj: 'Take the notebooks back to Galih', intro: [['All four notebooks! But your face is so pale. What happened?', 'Keempat bukuku! Tapi wajahmu pucat sekali. Ada apa?']],
        q: ['What were you doing when you saw the ghost?', 'Kamu sedang apa waktu melihat hantu itu?'], options: [
          { t: 'I was looking for your notebooks when it appeared.', ok: true, r: ['And you did not stop? You are the bravest courier in town!', 'Dan kamu tidak berhenti? Kamu kurir paling berani di kota!'] },
          { t: 'I looking for your notebooks when it appeared.', r: ['You need "was": "I WAS looking for...".', 'Perlu "was": "I WAS looking for...".'] },
          { t: 'I am looking for your notebooks when it appeared.', r: ['It happened in the past, so say "I WAS looking".', 'Kejadiannya sudah lewat, jadi pakai "I WAS looking".'] },
        ], after: [['A doctor of old things is digging in the CANDLE ROOM. He heard you scream, too!', 'Seorang ahli benda kuno sedang menggali di RUANG LILIN. Dia juga mendengar jeritanmu!']] },
      { type: 'talk', npc: 'bagas', obj: 'Find Dr. Bagas in the Candle Room, underground', lines: [
        ['WAAH! Oh, it is only you. I nearly jumped out of my skin!', 'WAAH! Oh, ternyata kamu. Aku terkejut setengah mati!'],
        ['Sorry! Ghosts are everywhere down here.', 'Maaf! Di bawah sini hantu ada di mana-mana.', 'wira'],
        ['I know. One of them plays the piano at night... Ask Bu Laras at the museum about it.', 'Aku tahu. Salah satunya bermain piano di malam hari... Tanyakan pada Bu Laras di museum.'],
      ] },
      quiz('jump out of your skin', 'Be extremely surprised or frightened', 'Change your clothes quickly', 'Jump very high for fun', 'You "jump out of your skin" when something scares you suddenly.'),
    ],
  },
  {
    id: 'm38', title: 'A skeleton in the closet', meaning: 'an embarrassing secret from the past', meaningId: 'rahasia memalukan dari masa lalu',
    example: 'Every family has a skeleton in the closet.', zone: 'tunnel', level: 'B1', requires: ['m37'], xp: 120, coins: 30, item: 'bag_cape_night', words: ['secret', 'diary', 'curator', 'hide'],
    steps: [
      { type: 'talk', npc: 'laras', obj: 'Talk to Bu Laras beside the Museum', lines: [
        ['A ghost who plays the piano? So the old story is true...', 'Hantu yang bermain piano? Jadi cerita lama itu benar...'],
        ['One hundred years ago, the first mayor closed the tunnel. Nobody knows why.', 'Seratus tahun lalu, wali kota pertama menutup trowongan itu. Tak ada yang tahu alasannya.'],
        ['I think our city has a skeleton in the closet. Go down, and I will send you a voice message.', 'Kurasa kota kita menyimpan rahasia kelam. Turunlah, nanti kukirim pesan suara.'],
      ] },
      { type: 'listen', from: 'Bu Laras', spot: 'under_music', obj: 'Listen to the voice message and find the right room underground',
        note: 'Wira, listen carefully. Do not go to the crypt, and stay away from the train depot. You are looking for a room with red walls. There is a big black piano, and an old clock that stopped at midnight. Somebody is waiting for you there.',
        noteId: 'Wira, dengarkan baik-baik. Jangan ke ruang makam, dan jauhi depo kereta. Kamu mencari ruangan berdinding merah. Di sana ada piano hitam besar dan jam tua yang berhenti di tengah malam. Seseorang sedang menunggumu di sana.',
        arrive: ['A black piano and an old clock... this is the music room. W-who is there?', 'Piano hitam dan jam tua... ini ruang musik. S-siapa di sana?'] },
      { type: 'choice', npc: 'clara', obj: 'Speak kindly to the lady in white', intro: [
        ['You can see me? And you did not run away?', 'Kamu bisa melihatku? Dan kamu tidak lari?'],
        ['I was a piano teacher. The mayor took my money and hid the truth down here.', 'Dulu aku guru piano. Wali kota mengambil uangku dan menyembunyikan kebenarannya di sini.'],
      ],
        q: ['For one hundred years, nobody has listened to me.', 'Selama seratus tahun, tidak ada yang mendengarkanku.'], options: [
          { t: "I'm sorry to hear that. How can I help you?", ok: true, r: ['Such kind words... Please, take my diary to the museum.', 'Kata-kata yang baik sekali... Tolong bawa buku harianku ke museum.'] },
          { t: "I'm sorry to hearing that.", r: ['After "sorry to", use the base verb: "sorry to HEAR that".', 'Setelah "sorry to", pakai kata kerja dasar: "sorry to HEAR that".'] },
          { t: "That's not my problem.", r: ['How cold... Even a ghost has feelings. Try something kinder.', 'Dingin sekali... Hantu pun punya perasaan. Coba kalimat yang lebih baik.'] },
        ], gives: { id: 'p_diary', label: 'For: the museum CURATOR.\nShe wears RED glasses and a dark red suit.\nShe is outside, BESIDE THE MUSEUM.', labelId: 'Untuk: KURATOR museum. Dia berkacamata MERAH dan bersetelan merah tua. Dia di luar, DI SAMPING MUSEUM.' } },
      { type: 'deliver', parcel: 'p_diary', target: 'laras', thanks: [
        ['Her diary! So this is the skeleton in the closet: the mayor was a thief.', 'Buku hariannya! Jadi inilah rahasia kelam itu: sang wali kota seorang pencuri.'],
        ['Tomorrow everyone will read the true story in our museum.', 'Besok semua orang akan membaca kisah sebenarnya di museum kami.'],
      ] },
      quiz('a skeleton in the closet', 'An embarrassing secret from the past', 'Old bones in a museum', 'A very thin person', 'It means a secret that somebody wants to hide.'),
    ],
  },
  {
    id: 'm39', title: 'Light at the end of the tunnel', meaning: 'a sign that a difficult time will soon end', meaningId: 'tanda bahwa masa sulit akan segera berakhir',
    example: 'The exams are hard, but there is light at the end of the tunnel.', zone: 'tunnel', level: 'B1', requires: ['m38'], xp: 150, coins: 30, item: 'jacket_lantern', words: ['exit', 'lantern', 'hope', 'brave'],
    steps: [
      { type: 'pickup', npc: 'laras', obj: 'Talk to Bu Laras beside the Museum', lines: [
        ['The whole city knows the truth now. I wrote a letter to Noni Clara.', 'Seluruh kota kini tahu kebenarannya. Aku menulis surat untuk Noni Clara.'],
        ['She has waited so long. Please tell her there is light at the end of the tunnel.', 'Dia sudah menunggu begitu lama. Tolong sampaikan bahwa masa sulitnya akan berakhir.'],
      ], parcel: { id: 'p_letter_clara', label: 'For: the lady in WHITE\nwith a wide WHITE hat.\nShe waits UNDERGROUND, near the black piano.', labelId: 'Untuk: wanita berbaju PUTIH bertopi PUTIH lebar. Dia menunggu di BAWAH TANAH, dekat piano hitam.' } },
      { type: 'deliver', parcel: 'p_letter_clara', target: 'clara', thanks: [
        ['"We believe you, Clara." ... Oh! After one hundred years, somebody believes me!', '"Kami percaya padamu, Clara." ... Oh! Setelah seratus tahun, ada yang percaya padaku!'],
      ] },
      { type: 'collect', under: true, what: 'golden lanterns', one: 'a golden lantern', color: '#ffc83d', size: [0.36, 0.55, 0.36], lift: 0.9, obj: 'Find 3 golden lanterns: crypt, train depot, statue hall',
        items: [[ROOMS.crypt.x, ROOMS.crypt.z], [ROOMS.depot.x + 5, ROOMS.depot.z], [ROOMS.statues.x, ROOMS.statues.z + 1.5]] },
      { type: 'choice', npc: 'clara', obj: 'Bring the golden lanterns to Noni Clara', intro: [['My three lanterns! They showed people the way out, long ago.', 'Tiga lenteraku! Dulu lentera ini menunjukkan jalan keluar kepada orang-orang.']],
        q: ['If I light them, what will happen?', 'Kalau kunyalakan, apa yang akan terjadi?'], options: [
          { t: 'If you light them, everyone will find the exit.', ok: true, r: ['Yes! Nobody will be lost down here again.', 'Ya! Tidak akan ada lagi yang tersesat di sini.'] },
          { t: 'If you will light them, everyone finds the exit.', r: ['Use the present after "if": "If you LIGHT them, everyone WILL find...".', 'Setelah "if" pakai bentuk sekarang: "If you LIGHT them, everyone WILL find...".'] },
          { t: 'If you lit them, everyone will find the exit.', r: ['For a real plan: "If you LIGHT them, everyone WILL find...".', 'Untuk rencana nyata: "If you LIGHT them, everyone WILL find...".'] },
        ], after: [
          ['One last test, brave courier. Leave the tunnel, then cross it from one gate to the other.', 'Ujian terakhir, kurir pemberani. Keluarlah, lalu seberangi trowongan dari satu gerbang ke gerbang lainnya.'],
          ['Do not lose hope in the dark. There is always light at the end of the tunnel.', 'Jangan hilang harapan dalam gelap. Selalu ada cahaya di ujung trowongan.'],
        ] },
      { type: 'ride', ride: 'tunnel', npc: 'laras', obj: 'Cross the whole tunnel: go in at one gate and come out at the other', after: [
        ['I made it! I can see the sky again. There really is light at the end of the tunnel!', 'Aku berhasil! Aku bisa melihat langit lagi. Benar-benar ada cahaya di ujung trowongan!', 'wira'],
      ] },
      { type: 'talk', npc: 'laras', obj: 'Tell Bu Laras that Noni Clara is happy', lines: [
        ['Noni Clara is smiling now. She lit her lanterns again.', 'Noni Clara sekarang tersenyum. Dia menyalakan lenteranya lagi.', 'wira'],
        ['Then her long wait is over. You are the bravest courier I know!', 'Berarti penantian panjangnya selesai. Kamu kurir paling berani yang kukenal!'],
      ] },
      quiz('light at the end of the tunnel', 'A sign that a difficult time will soon end', 'A train is coming', 'A lamp for underground workers', 'It means things will get better soon.'),
    ],
  },
  // ======================= RAHASIA TROWONGAN: ruangan tersembunyi & teka-teki =======================
  {
    id: 'm45', title: 'Read between the lines', meaning: 'to find the hidden meaning in something', meaningId: 'menangkap makna yang tersirat',
    example: 'He said "fine", but I read between the lines. He was sad.', zone: 'tunnel', level: 'B1', requires: ['m38'], xp: 130, coins: 0, item: 'hat_detective', words: ['poem', 'symbol', 'hidden', 'puzzle'],
    steps: [
      { type: 'talk', npc: 'bagas', obj: 'Talk to Dr. Bagas in the Candle Room, underground', lines: [
        ['Wira! I found something strange. The mayor stole a lot of gold, but nobody has ever found it.', 'Wira! Aku menemukan hal aneh. Wali kota mencuri banyak emas, tapi tidak ada yang pernah menemukannya.'],
        ['He wrote a poem about this tunnel. Somebody tore it into three pieces.', 'Dia menulis puisi tentang trowongan ini. Seseorang merobeknya menjadi tiga.'],
        ['Look in the PRISON, the CLASSROOM, and the STATUE HALL. I think the poem hides a secret.', 'Cari di PENJARA, ruang KELAS, dan AULA PATUNG. Kurasa puisi itu menyembunyikan rahasia.'],
      ] },
      { type: 'collect', under: true, what: 'pieces of the poem', one: 'a piece of the poem', color: '#e8d9a8', size: [0.5, 0.04, 0.65], lift: 0.9, obj: 'Find 3 pieces of the old poem: prison, classroom, statue hall',
        items: [[ROOMS.prison.x, ROOMS.prison.z], [ROOMS.classroom.x - 0.4, ROOMS.classroom.z - 4.6], [ROOMS.statues.x, ROOMS.statues.z + 1.5]] },
      { type: 'puzzle', kind: 'plates', opens: 'study', answer: [0, 1, 2, 3], obj: 'Go to the Old Library. Walk on the four picture stones in the order of the poem', clue: [
        ['The poem says: "I come when the day is over, round and silver."', 'Puisinya berbunyi: "Aku datang saat hari berakhir, bulat dan perak."'],
        ['"Then make a wish on my tiny light. After the night, I wake the world with gold."', '"Lalu ucapkan harapan pada cahayaku yang mungil. Setelah malam, kubangunkan dunia dengan emas."'],
        ['"At last, look at me, and I will look at you."', '"Terakhir, tataplah aku, dan aku akan menatapmu."'],
        ['Four pictures, one order... I must read between the lines and walk on the stones.', 'Empat gambar, satu urutan... Aku harus menangkap maknanya dan menginjak batu-batunya.', 'wira'],
      ], solved: ['The wall is moving! There is a hidden room behind the library!', 'Dindingnya bergerak! Ada ruangan tersembunyi di balik perpustakaan!'] },
      { type: 'collect', under: true, what: 'old letter', one: "the mayor's old letter", color: '#f3e3b3', size: [0.55, 0.05, 0.4], lift: 1.0, obj: 'Go into the Secret Study and take the old letter',
        items: [[ROOMS.study.x, ROOMS.study.z + 0.6]] },
      { type: 'choice', npc: 'bagas', obj: 'Show the letter to Dr. Bagas', intro: [
        ['Let me read it... "My dear friend, the weather is lovely, and our FOUR friends in the prison are well."', 'Coba kubaca... "Sahabatku, cuacanya indah, dan EMPAT teman kita di penjara baik-baik saja."'],
      ],
        q: ['That is a strange letter. What do you think it means?', 'Surat yang aneh. Menurutmu apa artinya?'], options: [
          { t: 'I think it might be a secret code.', ok: true, r: ['Yes! The letter is not about friends. It is about NUMBERS!', 'Ya! Surat itu bukan tentang teman. Surat itu tentang ANGKA!'] },
          { t: 'I think it might to be a secret code.', r: ['After "might", use the base verb: "it might BE".', 'Setelah "might", pakai kata kerja dasar: "it might BE".'] },
          { t: 'I am thinking the weather was lovely.', r: ['Do not believe every word. Read between the lines!', 'Jangan percaya setiap kata. Tangkap makna tersiratnya!'] },
        ] },
      quiz('read between the lines', 'Find a hidden meaning', 'Write very small letters', 'Read a book quickly', 'The real message is not in the words. It is "between" them.'),
    ],
  },
  {
    id: 'm46', title: 'Crack the code', meaning: 'to solve a difficult secret or problem', meaningId: 'memecahkan kode atau masalah yang sulit',
    example: 'After three hours, she finally cracked the code.', zone: 'tunnel', level: 'B1', requires: ['m45'], xp: 140, coins: 0, item: 'bag_detective', words: ['code', 'count', 'unlock', 'empty'],
    steps: [
      { type: 'talk', npc: 'galih', obj: 'Talk to Galih in the Old Library, underground', lines: [
        ['A secret room, right behind me! And I found another stone door, in the CRYPT.', 'Ruangan rahasia, tepat di belakangku! Dan aku menemukan pintu batu lain, di RUANG MAKAM.'],
        ['It has a lock with four numbers. The letter says: "Count the cells, count the beds, count the carts, count the tears of stone."', 'Pintunya punya kunci empat angka. Suratnya berbunyi: "Hitung selnya, hitung ranjangnya, hitung keretanya, hitung tangisan batu."'],
        ['Cells in the PRISON, beds in the CLINIC, carts in the TRAIN DEPOT, and crying statues in the STATUE HALL!', 'Sel di PENJARA, ranjang di KLINIK, kereta di DEPO KERETA, dan patung menangis di AULA PATUNG!'],
      ] },
      { type: 'puzzle', kind: 'code', opens: 'vault', answer: [4, 5, 3, 6], obj: 'Count the cells, beds, carts, and crying statues. Then open the stone door in the Crypt', clue: [
        ['How many CELLS are there in the prison?', 'Ada berapa SEL di penjara?'],
        ['How many BEDS are there in the clinic?', 'Ada berapa RANJANG di klinik?'],
        ['How many CARTS are there in the train depot?', 'Ada berapa KERETA di depo?'],
        ['How many STATUES are crying in the statue hall?', 'Ada berapa PATUNG yang menangis di aula patung?'],
      ], solved: ['Click! I cracked the code. The stone door is opening!', 'Klik! Aku memecahkan kodenya. Pintu batunya terbuka!'] },
      { type: 'collect', under: true, what: 'golden button', one: 'a golden button', color: '#ffd23f', size: [0.3, 0.3, 0.1], lift: 0.8, obj: 'Look inside the Hidden Vault',
        items: [[ROOMS.vault.x - 0.6, ROOMS.vault.z + 1]] },
      { type: 'choice', npc: 'galih', obj: 'Tell Galih what you found in the vault', intro: [['You opened it! Is the gold there? Are we rich?', 'Kamu membukanya! Apa emasnya ada? Apa kita kaya?']],
        q: ['How much gold is there in the vault?', 'Ada berapa banyak emas di brankas itu?'], options: [
          { t: "There isn't any gold. The boxes are empty.", ok: true, r: ['Empty?! Then somebody moved the gold. But who?', 'Kosong?! Berarti ada yang memindahkan emasnya. Tapi siapa?'] },
          { t: "There isn't some gold.", r: ['In negative sentences, use "any": "There isn\'t ANY gold".', 'Di kalimat negatif pakai "any": "There isn\'t ANY gold".'] },
          { t: "There aren't any gold.", r: ['"Gold" is uncountable, so use "isn\'t": "There ISN\'T any gold".', '"Gold" tidak bisa dihitung, jadi pakai "isn\'t": "There ISN\'T any gold".'] },
        ], after: [['Look, this button is gold. It is from a very expensive coat. Keep it, detective!', 'Lihat, kancing ini dari emas. Ini dari mantel yang sangat mahal. Simpanlah, detektif!']] },
      quiz('crack the code', 'Solve a difficult secret or problem', 'Break a window', 'Write a computer game', 'When you "crack" a code, you find out what it means.'),
    ],
  },
  {
    id: 'm47', title: 'Shed light on', meaning: 'to make something easier to understand', meaningId: 'memperjelas suatu perkara',
    example: 'This diary sheds light on the old story.', zone: 'tunnel', level: 'B1', requires: ['m46'], xp: 140, coins: 0, item: 'shoes_detective', words: ['flame', 'watchman', 'blame', 'innocent'],
    steps: [
      { type: 'talk', npc: 'bagas', obj: 'Talk to Dr. Bagas in the Candle Room, underground', lines: [
        ['Wira, listen! I can hear somebody behind this wall. He is walking up and down.', 'Wira, dengar! Aku mendengar seseorang di balik dinding ini. Dia berjalan mondar-mandir.'],
        ['There are six old candles next to the wall. When I touch one, the candles beside it change too!', 'Ada enam lilin tua di samping dinding. Saat kusentuh satu, lilin di sebelahnya ikut berubah!'],
        ['Maybe the door opens when all six candles are burning.', 'Mungkin pintunya terbuka kalau keenam lilin menyala.'],
      ] },
      { type: 'puzzle', kind: 'candles', opens: 'watchroom', answer: [0, 1, 0, 0, 0, 0], obj: 'Light all six candles at the wall of the Candle Room', clue: [
        ['Each candle changes itself and the candles next to it. Light them all!', 'Setiap lilin mengubah dirinya dan lilin di sebelahnya. Nyalakan semuanya!'],
      ], solved: ['Six flames! The wall is going down... and somebody is there!', 'Enam nyala api! Dindingnya turun... dan ada seseorang di sana!'] },
      { type: 'choice', npc: 'jaga', obj: "Go into the Watchman's Room and speak to the old watchman", intro: [
        ['Light! At last... I have waited in the dark for one hundred years.', 'Cahaya! Akhirnya... Aku menunggu dalam gelap selama seratus tahun.'],
        ['I was the night watchman. When the gold disappeared, everybody blamed me.', 'Dulu aku penjaga malam. Saat emas itu hilang, semua orang menyalahkanku.'],
      ],
        q: ['Do YOU think I stole the gold?', 'Apa MENURUTMU aku yang mencuri emas itu?'], options: [
          { t: "I don't know yet, but I will listen to your story.", ok: true, r: ['A fair answer. Nobody has ever listened to me.', 'Jawaban yang adil. Belum pernah ada yang mendengarkanku.'] },
          { t: "I don't know yet, but I will listening your story.", r: ['Use "will" + base verb, and "listen TO": "I will LISTEN TO your story".', 'Pakai "will" + kata kerja dasar, dan "listen TO": "I will LISTEN TO your story".'] },
          { t: 'Yes, you are the thief!', r: ['Do not blame people without proof. Try again.', 'Jangan menyalahkan orang tanpa bukti. Coba lagi.'] },
        ], after: [
          ['That night I saw a tall man. He was carrying heavy bags, and his coat had GOLD BUTTONS.', 'Malam itu aku melihat pria tinggi. Dia membawa tas-tas berat, dan mantelnya berkancing EMAS.'],
          ['Your golden button sheds light on everything, young detective!', 'Kancing emasmu memperjelas semuanya, detektif muda!'],
        ] },
      quiz('shed light on', 'Make something easier to understand', 'Turn off the lamp', 'Buy new candles', 'New information is like a light. It helps people see the truth.'),
    ],
  },
  {
    id: 'm48', title: 'Get to the bottom of', meaning: 'to find the real cause or truth of something', meaningId: 'mengungkap duduk perkara yang sebenarnya',
    example: 'The detective got to the bottom of the mystery.', zone: 'tunnel', level: 'B1', requires: ['m47', 'm39'], xp: 180, coins: 0, item: 'jacket_detective', words: ['mystery', 'treasure', 'proof', 'truth'],
    steps: [
      { type: 'talk', npc: 'jaga', obj: "Talk to Ki Jaga in the Watchman's Room, underground", lines: [
        ['Three people had a key to the vault: the MAYOR, the PIANO TEACHER, and me.', 'Tiga orang punya kunci brankas: WALI KOTA, GURU PIANO, dan aku.'],
        ['The thief left three things in the tunnel that night. Find them, and we will get to the bottom of this.', 'Malam itu si pencuri meninggalkan tiga benda di trowongan. Temukan, dan kita akan mengungkap semuanya.'],
        ['Look in the CLINIC, in the WELL room, and in the CRYPT.', 'Cari di KLINIK, di ruang SUMUR, dan di RUANG MAKAM.'],
      ] },
      { type: 'collect', under: true, what: 'pieces of proof', one: 'a piece of proof', color: '#5fc9c1', size: [0.5, 0.35, 0.5], lift: 0.8, obj: 'Find 3 pieces of proof: clinic, well room, crypt',
        items: [[ROOMS.clinic.x, ROOMS.clinic.z], [ROOMS.well.x - 4, ROOMS.well.z - 4], [ROOMS.crypt.x, ROOMS.crypt.z]] },
      { type: 'choice', npc: 'jaga', obj: 'Show the proof to Ki Jaga and name the thief', intro: [
        ['Let me see. A very LARGE boot. The piano teacher has small feet.', 'Coba kulihat. Sepatu bot yang sangat BESAR. Kaki guru piano itu kecil.'],
        ['A TRAIN TICKET with the date of that night. I never left the tunnel, so it is not mine.', 'TIKET KERETA bertanggal malam itu. Aku tidak pernah meninggalkan trowongan, jadi itu bukan milikku.'],
        ['And a COAT with one golden button missing. I was poor. I never had a coat like this.', 'Dan sebuah MANTEL yang kehilangan satu kancing emas. Aku miskin. Aku tidak pernah punya mantel seperti ini.'],
      ],
        q: ['So, detective... who moved the gold?', 'Jadi, detektif... siapa yang memindahkan emasnya?'], options: [
          { t: 'It must be the mayor. The coat and the boot are his.', ok: true, r: ['Yes! The truth, after one hundred years!', 'Ya! Kebenaran, setelah seratus tahun!'] },
          { t: 'It must be the piano teacher. She has large boots.', r: ['Listen again: the piano teacher has SMALL feet.', 'Dengarkan lagi: kaki guru piano itu KECIL.'] },
          { t: 'It must be you. You bought a train ticket.', r: ['Listen again: I never left the tunnel, and I was poor.', 'Dengarkan lagi: aku tidak pernah meninggalkan trowongan, dan aku miskin.'] },
        ] },
      { type: 'listen', from: 'Ki Jaga', spot: 'under_depot', obj: 'Listen to Ki Jaga and find the place where the mayor hid the gold',
        note: 'I remember now. That night I heard wheels on iron. The mayor could not carry the gold up the stairs, because it was too heavy. So he hid it in a room with rails on the floor. Do not look in the vault. Look near the rusty carts.',
        noteId: 'Aku ingat sekarang. Malam itu aku mendengar roda di atas besi. Wali kota tidak kuat membawa emas itu naik tangga karena terlalu berat. Jadi dia menyembunyikannya di ruangan yang lantainya berel. Jangan cari di brankas. Cari di dekat kereta-kereta berkarat.',
        arrive: ['Rails on the floor and rusty carts... it is the train depot! The gold must be here.', 'Rel di lantai dan kereta berkarat... ini depo kereta! Emasnya pasti di sini.'] },
      { type: 'collect', under: true, what: 'lost treasure', one: 'the lost treasure', color: '#ffc21a', size: [0.9, 0.6, 0.6], lift: 0.7, obj: 'Take the lost treasure from the train depot',
        items: [[ROOMS.depot.x1 - 5, ROOMS.depot.z + 1.4]] },
      { type: 'choice', npc: 'laras', obj: 'Take the treasure to Bu Laras beside the Museum', intro: [['Is this... the lost gold of the city? Wira, you are amazing!', 'Apakah ini... emas kota yang hilang? Wira, kamu luar biasa!']],
        q: ['What should we do with it?', 'Apa yang sebaiknya kita lakukan dengan emas ini?'], options: [
          { t: 'We should tell everyone that the watchman was innocent.', ok: true, r: ['Yes. His name will be on the first page of our museum book.', 'Ya. Namanya akan ada di halaman pertama buku museum kami.'] },
          { t: 'We should told everyone the truth.', r: ['After "should", use the base verb: "We should TELL".', 'Setelah "should", pakai kata kerja dasar: "We should TELL".'] },
          { t: "Let's keep it and say nothing.", r: ['Then we are like the mayor! Think again.', 'Kalau begitu kita sama seperti wali kota! Pikirkan lagi.'] },
        ], after: [['You got to the bottom of a one-hundred-year-old mystery. Thank you, detective Wira!', 'Kamu mengungkap misteri berusia seratus tahun. Terima kasih, detektif Wira!']] },
      quiz('get to the bottom of', 'Find the truth about something', 'Swim down to the sea floor', 'Finish last in a race', 'The truth is deep "at the bottom", so you must look for it.'),
    ],
  },
  // ======================= DI DALAM GEDUNG KAFE & KANTOR =======================
  {
    id: 'm40', title: 'Get the ball rolling', meaning: 'to start something', meaningId: 'memulai sesuatu',
    example: "Everyone is here. Let's get the ball rolling!", zone: 'office', level: 'A2', requires: ['m13'], xp: 90, coins: 10, item: 'hat_barista', words: ['upstairs', 'rooftop', 'owner', 'cup'],
    steps: [
      { type: 'talk', npc: 'bagus', obj: 'Go inside Kopi Corner and talk to Mas Bagus', lines: [
        ['Come in, Wira! Today I want to open a rooftop café, right above us.', 'Masuk, Wira! Hari ini aku ingin membuka kafe atap, tepat di atas kita.'],
        ['But three coffee cups are missing. One is down here, and two are upstairs on the roof.', 'Tapi tiga cangkir kopi hilang. Satu di bawah sini, dan dua di atas, di atap.'],
        ["Take the stairs at the back. Let's get the ball rolling!", 'Naiklah lewat tangga di belakang. Ayo kita mulai!'],
      ] },
      { type: 'collect', what: 'coffee cups', one: 'a coffee cup', color: '#ffffff', size: [0.35, 0.4, 0.35], obj: 'Find 3 coffee cups: 1 inside Kopi Corner, 2 on its rooftop',
        items: [spotIn('kopi', 0, -4.1, 0.4), spotIn('kopi', 1, -4.1, 0.2), spotIn('kopi', 1, 3.9, 3)] },
      { type: 'choice', npc: 'bagus', obj: 'Bring the cups to Mas Bagus', intro: [['All three cups! Now a customer wants to sit outside.', 'Ketiga cangkirnya! Sekarang ada pelanggan yang ingin duduk di luar.']],
        q: ['What should I tell the customer?', 'Apa yang sebaiknya kukatakan kepada pelanggan itu?'], options: [
          { t: 'Please go upstairs. The rooftop is open now.', ok: true, r: ['Perfect! Clear and polite.', 'Sempurna! Jelas dan sopan.'] },
          { t: 'Please go to upstairs. The rooftop open now.', r: ['Say "go upstairs" without "to", and "the rooftop IS open".', 'Katakan "go upstairs" tanpa "to", dan "the rooftop IS open".'] },
          { t: 'Go up! Quick!', r: ['That is too rude for a customer. Start with "Please".', 'Itu terlalu kasar untuk pelanggan. Mulailah dengan "Please".'] },
        ], after: [['The rooftop café is open! Thank you for getting the ball rolling.', 'Kafe atapnya buka! Terima kasih sudah membantu memulainya.']] },
      quiz('get the ball rolling', 'Start something', 'Play football with friends', 'Drop something down the stairs', 'You "get the ball rolling" when you make something begin.'),
    ],
  },
  {
    id: 'm41', title: 'Climb the corporate ladder', meaning: 'to get better and better jobs in a company', meaningId: 'naik jabatan sedikit demi sedikit',
    example: 'She climbed the corporate ladder and became the manager.', zone: 'office', level: 'B1', requires: ['m40'], xp: 120, coins: 10, item: 'jacket_office', words: ['receptionist', 'floor', 'lift', 'promotion'],
    steps: [
      { type: 'pickup', npc: 'vina', obj: 'Go inside the Tech Hub and talk to Mbak Vina in the lobby', lines: [
        ['Welcome to the Tech Hub! We have seven floors and a roof garden.', 'Selamat datang di Tech Hub! Kami punya tujuh lantai dan taman atap.'],
        ['This letter is about a promotion. Take the stairs or the lift, please.', 'Surat ini tentang kenaikan jabatan. Silakan naik tangga atau lift.'],
      ], parcel: { id: 'p_promo', label: 'For: the team leader on the FOURTH FLOOR.\nHe wears RED glasses and a PURPLE hoodie.\nTECH HUB.', labelId: 'Untuk: ketua tim di LANTAI EMPAT. Dia berkacamata MERAH dan berhoodie UNGU. TECH HUB.' } },
      { type: 'deliver', parcel: 'p_promo', target: 'reza', thanks: [
        ['A promotion! Five years ago I was an intern on the first floor.', 'Kenaikan jabatan! Lima tahun lalu aku anak magang di lantai satu.'],
        ['I climbed the corporate ladder step by step — just like you climbed our stairs!', 'Aku naik jabatan selangkah demi selangkah — seperti kamu menaiki tangga kami!'],
      ] },
      { type: 'choice', npc: 'reza', obj: 'Congratulate Pak Reza', intro: [['I still cannot believe it!', 'Aku masih tidak percaya!']],
        q: ['I am the new manager now!', 'Sekarang aku manajer baru!'], options: [
          { t: 'Congratulations on your promotion!', ok: true, r: ['Thank you, Wira! You are very kind.', 'Terima kasih, Wira! Kamu baik sekali.'] },
          { t: 'Congratulations for you promotion!', r: ['We say "congratulations ON YOUR promotion".', 'Kita bilang "congratulations ON YOUR promotion".'] },
          { t: 'Good luck with your exam.', r: ['There is no exam! Use "Congratulations" for good news.', 'Tidak ada ujian! Pakai "Congratulations" untuk kabar baik.'] },
        ] },
      { type: 'listen', from: 'Pak Reza', spot: 'tech_roof', obj: 'Follow Pak Reza\'s voice note inside the Tech Hub',
        note: 'Wira, my team has a small surprise for you. Go up to the very top of the building. Go past the meeting room on the seventh floor, and keep climbing until you can see the sky. Stand between the two green sofas.',
        noteId: 'Wira, timku punya kejutan kecil untukmu. Naiklah ke bagian paling atas gedung. Lewati ruang rapat di lantai tujuh, dan terus naik sampai kamu bisa melihat langit. Berdirilah di antara dua sofa hijau.',
        arrive: ['Wow! I can see the whole city from the roof of the Tech Hub!', 'Wow! Aku bisa melihat seluruh kota dari atap Tech Hub!'] },
      quiz('climb the corporate ladder', 'Get better and better jobs in a company', 'Repair the roof of an office', 'Take the stairs for exercise', 'Each step of the "ladder" is a higher position at work.'),
    ],
  },
  {
    id: 'm42', title: 'Safe and sound', meaning: 'not hurt or damaged; out of danger', meaningId: 'aman dan selamat, tidak kurang suatu apa pun',
    example: 'The children came home safe and sound.', zone: 'office', level: 'A2', requires: ['m40'], xp: 110, coins: 11, item: 'bag_vault', words: ['vault', 'key', 'guard', 'customer'],
    steps: [
      { type: 'talk', npc: 'hana', obj: 'Go inside the City Bank and talk to Bu Hana', lines: [
        ['Oh, Wira! A customer dropped three gold bars on the way to the vault.', 'Oh, Wira! Seorang nasabah menjatuhkan tiga batang emas di jalan menuju brankas.'],
        ['One on this floor, one on the second floor, and one on the roof. Please find them!', 'Satu di lantai ini, satu di lantai dua, dan satu di atap. Tolong temukan!'],
      ] },
      { type: 'collect', what: 'gold bars', one: 'a gold bar', color: '#f4c430', size: [0.6, 0.25, 0.3], obj: 'Find 3 gold bars in the City Bank: floor 1, floor 2, and the roof',
        items: [spotIn('bank', 0, -4.8, 3.6), spotIn('bank', 1, 3.6, 2.2), spotIn('bank', 3, 0, 3)] },
      { type: 'pickup', npc: 'hana', obj: 'Go back to Bu Hana on the first floor', lines: [
        ['You found them all! Here is the key to the vault.', 'Kamu menemukan semuanya! Ini kunci brankasnya.'],
        ['Take it to our guard. He must open the vault himself.', 'Bawa ke penjaga kami. Dia sendiri yang harus membuka brankas.'],
      ], parcel: { id: 'p_vault_key', label: 'For: the VAULT GUARD.\nHe has a BEARD and a BLUE uniform.\nCITY BANK, THIRD FLOOR.', labelId: 'Untuk: PENJAGA BRANKAS. Dia BERJANGGUT dan berseragam BIRU. CITY BANK, LANTAI TIGA.' } },
      { type: 'deliver', parcel: 'p_vault_key', target: 'gatot', thanks: [
        ['The key! And the gold is back too. Everything is safe and sound.', 'Kuncinya! Dan emasnya juga kembali. Semuanya aman dan selamat.'],
      ] },
      { type: 'choice', npc: 'gatot', obj: 'Answer Pak Gatot', intro: [['Wait. Rules are rules, young courier.', 'Tunggu. Aturan tetap aturan, kurir muda.']],
        q: ['Did you open the vault?', 'Apakah kamu membuka brankasnya?'], options: [
          { t: "No, I didn't open it. I only brought the key.", ok: true, r: ['Good answer. I trust you.', 'Jawaban bagus. Aku percaya padamu.'] },
          { t: "No, I didn't opened it.", r: ['After "didn\'t", use the base verb: "I didn\'t OPEN it".', 'Setelah "didn\'t", pakai kata kerja dasar: "I didn\'t OPEN it".'] },
          { t: 'No, I not open it.', r: ['Use "did not" for the past: "I DID NOT open it".', 'Pakai "did not" untuk masa lampau: "I DID NOT open it".'] },
        ] },
      quiz('safe and sound', 'Not hurt or damaged', 'Very loud music', 'Inside a bank', 'People or things that are "safe and sound" are out of danger.'),
    ],
  },
  {
    id: 'm43', title: 'Think outside the box', meaning: 'to think in a new and creative way', meaningId: 'berpikir kreatif di luar kebiasaan',
    example: 'We need a new idea. Think outside the box!', zone: 'office', level: 'B1', requires: ['m41'], xp: 120, coins: 11, item: 'shoes_studio', words: ['idea', 'designer', 'sticky note', 'creative'],
    steps: [
      { type: 'talk', npc: 'dara', obj: 'Go up to the second floor of the Co-working building and talk to Kak Dara', lines: [
        ['Hi! We must design a poster for the city, but all our ideas are boring.', 'Hai! Kami harus mendesain poster untuk kota, tapi semua ide kami membosankan.'],
        ['The wind blew my best sticky notes away. Look downstairs, on this floor, and on the roof!', 'Angin menerbangkan catatan tempel terbaikku. Cari di lantai bawah, di lantai ini, dan di atap!'],
      ] },
      { type: 'collect', what: 'sticky notes', one: 'a sticky note', color: '#ffe066', size: [0.5, 0.5, 0.06], obj: 'Find 3 yellow sticky notes in the Co-working building: floor 1, floor 2, and the roof',
        items: [spotIn('cowork', 0, 4, 1), spotIn('cowork', 1, -2, 1.6), spotIn('cowork', 2, 1, 2.2)] },
      { type: 'choice', npc: 'dara', obj: 'Share your idea with Kak Dara', intro: [['You found them! They say: "bridge", "zoo", and "flying".', 'Kamu menemukannya! Tulisannya: "jembatan", "kebun binatang", dan "terbang".']],
        q: ['What if we put them all together?', 'Bagaimana kalau semuanya digabung?'], options: [
          { t: 'How about drawing an elephant on the flyover?', ok: true, r: ['Ha ha! That is really thinking outside the box!', 'Ha ha! Itu benar-benar berpikir kreatif!'] },
          { t: 'How about to draw an elephant?', r: ['After "How about", use the -ing form: "How about DRAWING...".', 'Setelah "How about", pakai bentuk -ing: "How about DRAWING...".'] },
          { t: "I don't have idea.", r: ['Say "I don\'t have AN idea" — but try to be creative!', 'Katakan "I don\'t have AN idea" — tapi cobalah kreatif!'] },
        ], gives: { id: 'p_poster', label: 'For: the woman who works in HR.\nPURPLE suit and PURPLE glasses.\nIn front of the CO-WORKING building.', labelId: 'Untuk: perempuan yang bekerja di bagian HR. Jas UNGU dan kacamata UNGU. Di depan gedung CO-WORKING.' } },
      { type: 'deliver', parcel: 'p_poster', target: 'putri', thanks: [['An elephant on a flyover? I love it! We will print it today.', 'Gajah di jalan layang? Aku suka sekali! Kami cetak hari ini.']] },
      quiz('think outside the box', 'Think in a new and creative way', 'Open a parcel carefully', 'Work outside the office', 'The "box" is the usual way of thinking.'),
    ],
  },
  {
    id: 'm44', title: 'On top of the world', meaning: 'extremely happy', meaningId: 'sangat bahagia, serasa di puncak dunia',
    example: 'I passed the exam! I feel on top of the world!', zone: 'office', level: 'B1', requires: ['m42', 'm43'], xp: 150, coins: 14, item: 'jacket_hotel', words: ['guest', 'stage', 'sing', 'view'],
    steps: [
      { type: 'pickup', npc: 'rangga', obj: 'Go inside the Grand Hotel and talk to Pak Rangga', lines: [
        ['Good evening, Wira! A famous singer is our guest tonight.', 'Selamat malam, Wira! Malam ini tamu kami seorang penyanyi terkenal.'],
        ['She will sing on the roof, but she forgot her microphone. Could you take it to her?', 'Dia akan bernyanyi di atap, tapi mikrofonnya tertinggal. Bisakah kamu mengantarnya?'],
      ], parcel: { id: 'p_mic', label: 'For: the SINGER in a RED dress\nand a wide SUN HAT.\nOn the ROOF of the GRAND HOTEL.', labelId: 'Untuk: PENYANYI bergaun MERAH dan bertopi LEBAR. Di ATAP GRAND HOTEL.' } },
      { type: 'deliver', parcel: 'p_mic', target: 'nadine', thanks: [
        ['My microphone! But... my song book is missing too.', 'Mikrofonku! Tapi... buku laguku juga hilang.'],
      ] },
      { type: 'listen', from: 'Nadine', spot: 'hotel_room', obj: 'Listen to Nadine\'s voice note and find her room in the hotel',
        note: 'I think I left my song book in my room. It is not on the second floor. It is one floor higher. My room has two beds. Look between the stairs and the bed with the blue blanket.',
        noteId: 'Sepertinya buku laguku tertinggal di kamar. Bukan di lantai dua. Satu lantai di atasnya. Kamarku punya dua tempat tidur. Cari di antara tangga dan tempat tidur berselimut biru.',
        arrive: ['Here it is! The song book is on the third floor.', 'Ini dia! Buku lagunya ada di lantai tiga.'] },
      { type: 'choice', npc: 'nadine', obj: 'Go back to Nadine on the roof', intro: [['You found my song book! Now I can sing.', 'Kamu menemukan buku laguku! Sekarang aku bisa bernyanyi.']],
        q: ['How do you feel up here?', 'Bagaimana perasaanmu di atas sini?'], options: [
          { t: 'I feel on top of the world! The view is beautiful.', ok: true, r: ['Me too! This song is for you, Wira.', 'Aku juga! Lagu ini untukmu, Wira.'] },
          { t: 'I am feel on top of the world!', r: ['Do not use "am" with "feel": "I FEEL on top of the world".', 'Jangan pakai "am" dengan "feel": "I FEEL on top of the world".'] },
          { t: 'I feel happily.', r: ['After "feel", use an adjective: "I feel HAPPY".', 'Setelah "feel", pakai kata sifat: "I feel HAPPY".'] },
        ], after: [['La la la... Look at the city lights! We are on top of the world!', 'La la la... Lihat lampu-lampu kota! Kita di puncak dunia!']] },
      quiz('on top of the world', 'Extremely happy', 'Living on a mountain', 'Very tall', 'When you are "on top of the world", you feel wonderful.'),
    ],
  },
  // ======================= SEA WORLD (m49–m60) =======================
  ...SEA_MISSIONS,
  // ======================= PEGUNUNGAN SALJU (m61–m78) =======================
  ...SNOW_MISSIONS,
];

/** misi & langkah yang membuka tiap ruangan rahasia */
export const SECRET_STEP = Object.fromEntries(MISSIONS.flatMap((m) => m.steps.flatMap((s, step) => (s.type === 'puzzle' ? [[s.opens, { mission: m.id, step }]] : [])))) as Record<SecretId, { mission: string; step: number }>;
export const MISSION_BY_ID: Record<string, Mission> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

/** Misi pembuka untuk pemain baru: yang tidak bergantung pada misi lain selain m1, dari yang termudah. */
export const STARTERS: Mission[] = MISSIONS.filter((m) => m.requires.every((r) => r === 'm1')).sort((a, b) => a.level.localeCompare(b.level));

const SNOW_HINT: Partial<Record<string, string>> = {
  ski: 'Naik gondola ke puncak, lalu meluncur sampai garis akhir.', slalom: 'Meluncur dari puncak dan lewati minimal 10 gawang bendera.',
  snowgondola: 'Naik gondola sampai stasiun seberang. Ikuti panah.', snowboat: 'Naik perahu kecil sampai dermaga seberang. Ikuti panah.',
  scarewolf: 'Cari serigala di hutan, lalu lempar bola salju. Ikuti panah.', scarebear: 'Cari beruang, lalu lempar bola salju. Ikuti panah.', scaretiger: 'Cari harimau putih di lembah barat, lalu lempar bola salju. Ikuti panah.',
};

/** keterangan langkah dalam bahasa Indonesia; `who` = nama & tempat warga yang dituju */
export function stepHintId(s: Step, who: string, left = 0): string {
  switch (s.type) {
    case 'talk': return `Temui ${who}. Ikuti panah.`;
    case 'pickup': return `Ambil paket dari ${who}. Ikuti panah.`;
    case 'choice': return `Temui ${who}, lalu pilih jawaban yang benar.`;
    case 'deliver': return 'Antar paketmu ke penerimanya. Baca labelnya, lalu ikuti panah.';
    case 'listen': return `Dengarkan pesan suara ${s.from}, lalu ikuti panah.`;
    case 'collect': return `Cari dan ambil barangnya (${left} lagi). Ikuti panah.`;
    case 'puzzle': return { plates: 'Injak batu bergambar sesuai urutan puisinya. Ikuti panah.', code: 'Hitung bendanya di tiap ruangan, lalu buka kunci angkanya. Ikuti panah.', candles: 'Nyalakan keenam lilin di dekat dinding. Ikuti panah.' }[s.kind];
    case 'tank': return `${{ photo: 'Potret', feed: 'Beri makan', check: 'Periksa', touch: 'Sentuh perlahan' }[s.act]} hewannya di akuarium (${left} lagi). Ikuti panah, lalu tekan tombol bicara.`;
    case 'ride': return SNOW_HINT[s.ride] ?? (s.ride === 'aquarium' ? 'Lewati Sea World, lalu naik lewat tangga keluar di timur.' : s.ride === 'tunnel' ? 'Masuk trowongan, lalu keluar di gerbang seberang.' : 'Naik sampai selesai. Ikuti panah.');
    case 'quiz': return 'Jawab pertanyaan arti idiomnya.';
  }
}

export function stepObjective(s: Step): string {
  switch (s.type) {
    case 'deliver': return s.obj ?? 'Read the parcel label and find the right person';
    case 'quiz': return 'Answer the idiom question';
    default: return s.obj;
  }
}
