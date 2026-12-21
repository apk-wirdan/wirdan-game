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
  | { type: 'collect'; items: [number, number][]; what: string; obj: string };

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
];

export const MISSION_BY_ID: Record<string, Mission> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

export function stepObjective(s: Step): string {
  switch (s.type) {
    case 'deliver': return s.obj ?? 'Read the parcel label and find the right person';
    case 'quiz': return 'Answer the idiom question';
    default: return s.obj;
  }
}
