import type { ZoneId } from '../../world/city';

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
  | { type: 'collect'; items: [number, number][]; what: string; obj: string;
      /** nama tunggal untuk notifikasi, mis. 'a shirt' */ one?: string; color?: string; size?: [number, number, number]; lift?: number }
  /** naik wahana / perosotan / trampolin di Taman Ria sampai selesai */
  | { type: 'ride'; ride: 'ferris' | 'carousel' | 'swing' | 'slide' | 'trampoline'; npc: string; obj: string; after?: DLine[] };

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
  // ======================= STASIUN KERETA (Time & Schedules) =======================
  {
    id: 'm26', title: 'Better late than never', meaning: 'it is better to do something late than not at all', meaningId: 'lebih baik terlambat daripada tidak sama sekali',
    example: 'He finished his homework at midnight — better late than never!', zone: 'station', level: 'B1', requires: ['m1'], xp: 90, coins: 50, item: 'hat_conductor', words: ['platform', 'wallet', 'announcement', 'quarter past'],
    steps: [
      { type: 'talk', npc: 'yusuf', obj: 'Talk to Pak Yusuf at the Train Station', lines: [
        ['Wira! A passenger ran to catch his train and dropped his wallet.', 'Wira! Seorang penumpang berlari mengejar keretanya dan menjatuhkan dompetnya.'],
        ['He was late, but maybe he can still catch the train to Harbor City.', 'Dia terlambat, tapi mungkin dia masih bisa naik kereta ke Harbor City.'],
      ] },
      { type: 'pickup', npc: 'yusuf', obj: 'Take the wallet from Pak Yusuf', lines: [
        ['Here is the wallet. Listen to the station announcement — it tells you the platform!', 'Ini dompetnya. Dengarkan pengumuman stasiun — di situ disebutkan peronnya!'],
      ], parcel: { id: 'p_wallet', label: 'For: the man in a BROWN COAT\nwith GLASSES and a LAPTOP BAG.\nHe is taking the train to HARBOR CITY.\n(Which platform? Listen to the announcement!)', labelId: 'Untuk: pria bermantel COKELAT, BERKACAMATA, dan membawa TAS LAPTOP. Dia naik kereta ke HARBOR CITY. (Peron berapa? Dengarkan pengumumannya!)' } },
      { type: 'listen', from: 'Station announcement', spot: 'platform2', obj: 'Listen to the announcement and go to the right platform',
        note: 'Attention, please. The train to Hill Town will leave from platform 1 at half past four. The train to Harbor City is delayed. It will leave from platform 2 at a quarter past four. Thank you.',
        noteId: 'Mohon perhatian. Kereta ke Hill Town akan berangkat dari peron 1 pukul setengah lima. Kereta ke Harbor City terlambat. Kereta itu akan berangkat dari peron 2 pukul empat lewat seperempat. Terima kasih.',
        arrive: ['Platform 2 — the train to Harbor City! I see a man in a brown coat.', 'Peron 2 — kereta ke Harbor City! Aku melihat pria bermantel cokelat.'] },
      { type: 'deliver', parcel: 'p_wallet', target: 'surya', thanks: [
        ['My wallet! I thought I lost it forever. Thank you so much!', 'Dompetku! Kukira hilang selamanya. Terima kasih banyak!'],
      ] },
      { type: 'choice', npc: 'surya', obj: 'Answer Pak Surya', intro: [['Oh no, what time is it? Did I miss my train?', 'Aduh, jam berapa sekarang? Apa aku ketinggalan kereta?']],
        q: ['What time does my train leave?', 'Jam berapa keretaku berangkat?'], options: [
          { t: "Don't worry! It leaves at a quarter past four, from this platform.", ok: true, r: ['Phew! A quarter past four — I still have time.', 'Fiuh! Jam empat lewat seperempat — masih ada waktu.'] },
          { t: 'It leave at four fifteen.', r: ['With "it", add -s: "It leaveS".', 'Dengan "it", tambahkan -s: "It leaveS".'] },
          { t: 'It left at a quarter past four.', r: ['"Left" is the past — the train hasn\'t gone yet! Use "leaves".', '"Left" bentuk lampau — keretanya belum berangkat! Pakai "leaves".'] },
        ], after: [['I was late today, but I found my wallet AND my train. Better late than never!', 'Aku terlambat hari ini, tapi dompet DAN keretaku ketemu. Lebih baik terlambat daripada tidak sama sekali!']] },
      quiz('better late than never', 'Doing something late is better than not doing it', 'Always arrive late', 'Never take the train', '"Better late than never" means it is better to do something late than not at all.'),
    ],
  },
];

export const MISSION_BY_ID: Record<string, Mission> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

/** Misi pembuka untuk pemain baru: yang tidak bergantung pada misi lain selain m1, dari yang termudah. */
export const STARTERS: Mission[] = MISSIONS.filter((m) => m.requires.every((r) => r === 'm1')).sort((a, b) => a.level.localeCompare(b.level));

export function stepObjective(s: Step): string {
  switch (s.type) {
    case 'deliver': return s.obj ?? 'Read the parcel label and find the right person';
    case 'quiz': return 'Answer the idiom question';
    default: return s.obj;
  }
}
