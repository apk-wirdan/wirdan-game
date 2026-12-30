import type { DLine, Mission, Option, Step } from './missions';

/** Misi Pegunungan Salju (m61–m78). Dipisah dari missions.ts supaya mudah ditambah. */
const quiz = (idiom: string, right: string, w1: string, w2: string, why: string): Step => ({
  type: 'quiz', q: `What does "${idiom}" mean?`,
  options: [
    { t: right, ok: true, r: ['Correct! ' + why, 'Benar! Kamu memahami idiomnya.'] },
    { t: w1, r: ['Not quite. Think about how the idiom was used in the story.', 'Belum tepat. Ingat bagaimana idiom ini dipakai dalam cerita.'] },
    { t: w2, r: ["Hmm, no. Idioms don't mean exactly what the words say!", 'Hmm, bukan. Idiom tidak berarti persis seperti kata-katanya!'] },
  ] as Option[],
});
const o = (t: string, en: string, id: string, ok = false): Option => ({ t, ...(ok ? { ok } : {}), r: [en, id] as DLine });

export const SNOW_MISSIONS: Mission[] = [
  {
    id: 'm61', title: 'Break the ice', meaning: 'to start a friendly conversation with new people', meaningId: 'mencairkan suasana dengan orang yang baru dikenal',
    example: 'He told a funny story to break the ice.', zone: 'snow', level: 'A2', requires: ['m1'], xp: 60, coins: 10, item: 'hat_snow', words: ['snow', 'mountain', 'ranger', 'inn'],
    steps: [
      { type: 'pickup', npc: 'salwa', obj: 'Talk to Ranger Salwa in the Snowy Mountains (gates: Zoo, School, or Flower Garden)', lines: [
        ['Welcome to the Snowy Mountains! Are you cold?', 'Selamat datang di Pegunungan Salju! Kamu kedinginan?'],
        ['A little. And I do not know anybody here.', 'Sedikit. Dan aku tidak kenal siapa pun di sini.', 'wira'],
        ['Then let\'s break the ice! Take this map to the owner of our inn. She loves to talk.', 'Kalau begitu, ayo cairkan suasana! Antar peta ini ke pemilik penginapan kami. Ia suka mengobrol.'],
      ], parcel: { id: 'p_snowmap', label: 'For: the INN OWNER.\nShe wears a RED sweater\nand a WHITE apron.\nSNOWFLAKE INN — next to the plaza.', labelId: 'Untuk: PEMILIK PENGINAPAN. Ia memakai sweter MERAH dan celemek PUTIH. SNOWFLAKE INN — di sebelah plaza.' } },
      { type: 'deliver', parcel: 'p_snowmap', target: 'frida', thanks: [['A new map for my guests! Thank you, dear.', 'Peta baru untuk para tamuku! Terima kasih, Nak.']] },
      { type: 'choice', npc: 'frida', obj: 'Break the ice with Bu Frida', intro: [['I am Frida. I do not think we have met.', 'Aku Frida. Sepertinya kita belum pernah bertemu.']],
        q: ['What is a friendly way to start?', 'Bagaimana cara ramah untuk memulai obrolan?'], options: [
          o('Nice to meet you, Bu Frida! How long have you lived here?', 'Nice to meet you too! I have lived here for twenty years.', 'Senang bertemu denganmu juga! Aku sudah tinggal di sini dua puluh tahun.', true),
          o('How old are you, and how much money do you have?', 'Oh! That is a very personal question for a first meeting.', 'Oh! Itu pertanyaan yang sangat pribadi untuk pertemuan pertama.'),
          o('How long you live here?', 'Almost! Say "How long HAVE you LIVED here?"', 'Hampir! Ucapkan "How long HAVE you LIVED here?"'),
        ] },
      quiz('break the ice', 'Start a friendly conversation with new people', 'Cut ice for a cold drink', 'Fall into a frozen lake', 'You "break the ice" when you help people feel relaxed together.'),
    ],
  },
  {
    id: 'm62', title: 'Leave someone out in the cold', meaning: 'to not include someone in a group or activity', meaningId: 'mengabaikan atau tidak mengajak seseorang',
    example: "Invite Dodi too. Don't leave him out in the cold!", zone: 'snow', level: 'A2', requires: ['m61'], xp: 65, coins: 10, words: ['firewood', 'invite', 'fireplace', 'warm'],
    steps: [
      { type: 'talk', npc: 'frida', obj: 'Talk to Bu Frida at the Snowflake Inn', lines: [
        ['Tonight we have a campfire party in the plaza. Everyone is coming!', 'Malam ini ada pesta api unggun di plaza. Semua orang datang!'],
        ['But the new boy, Reno, says nobody invited him. We must not leave him out in the cold.', 'Tapi Reno, si anak baru, bilang tidak ada yang mengundangnya. Kita tidak boleh mengabaikannya.'],
        ['First, could you find some firewood for the party?', 'Sebelum itu, bisakah kamu mencari kayu bakar untuk pestanya?'],
      ] },
      { type: 'collect', what: 'firewood', one: 'some firewood', color: '#8a5a3c', size: [0.9, 0.4, 0.4], lift: 0.55, obj: 'Find 4 bundles of firewood around the village', items: [[-212, -22], [-176, -23], [-176, 25], [-214, 22]] },
      { type: 'choice', npc: 'reno', obj: 'Invite Reno to the party', intro: [['Hi. You look busy. Is there a party tonight?', 'Hai. Kamu kelihatan sibuk. Apa ada pesta malam ini?']],
        q: ['How do you invite Reno?', 'Bagaimana cara mengajak Reno?'], options: [
          o('Would you like to come to the campfire party with us?', 'Really? I would love to! Thank you!', 'Sungguh? Aku mau sekali! Terima kasih!', true),
          o('Would you like come to the party?', 'Close! It is "would you like TO come".', 'Hampir! Yang benar "would you like TO come".'),
          o('Yes, but it is not for you.', 'Oh... that leaves me out in the cold.', 'Oh... itu berarti aku tidak diajak.'),
        ] },
      { type: 'talk', npc: 'frida', obj: 'Bring the firewood to Bu Frida', lines: [['Wonderful! The fire will be warm, and nobody is left out.', 'Bagus sekali! Apinya akan hangat, dan tidak ada yang ditinggalkan.']] },
      quiz('leave someone out in the cold', 'Not include someone in a group', 'Forget to close the window', 'Give someone a cold drink', 'A person who is "left out in the cold" is not invited or included.'),
    ],
  },
  {
    id: 'm63', title: "It's all downhill from here", meaning: 'the hard part is finished; the rest is easy', meaningId: 'bagian sulitnya sudah lewat, sisanya mudah',
    example: 'We finished the last exam. It\'s all downhill from here!', zone: 'snow', level: 'A2', requires: ['m61'], xp: 80, coins: 10, item: 'jacket_snow', words: ['ski', 'slope', 'summit', 'bend'],
    steps: [
      { type: 'talk', npc: 'erik', obj: 'Talk to Kak Erik at the Ski Rental', lines: [
        ['Do you want to learn to ski? Bend your knees, look ahead, and turn slowly.', 'Mau belajar ski? Tekuk lututmu, lihat ke depan, dan berbeloklah perlahan.'],
        ['Is it difficult?', 'Apakah sulit?', 'wira'],
        ['Going up is the hard part. After that, it\'s all downhill from here! Take the gondola at the far end of the lake.', 'Naiknya yang sulit. Sesudah itu, semuanya mudah! Naiklah gondola di ujung danau.'],
      ] },
      { type: 'ride', ride: 'snowgondola', npc: 'erik', obj: 'Take the Snow Gondola to the summit', after: [['Wow! I can see the whole lake from here!', 'Wah! Aku bisa melihat seluruh danau dari sini!', 'wira']] },
      { type: 'ride', ride: 'ski', npc: 'erik', obj: 'Ski down the long slope to the village', after: [['I did it! I skied all the way down!', 'Aku berhasil! Aku meluncur sampai ke bawah!', 'wira']] },
      { type: 'choice', npc: 'erik', obj: 'Tell Kak Erik about your ski run', intro: [['You are back in one piece! How was it?', 'Kamu kembali dengan selamat! Bagaimana rasanya?']],
        q: ['How was it?', 'Bagaimana rasanya?'], options: [
          o('It was scary at first, but then it was really fun!', 'Ha ha, that is what everybody says!', 'Ha ha, semua orang bilang begitu!', true),
          o('It was scary at first, but then it is really fun!', 'Keep the same tense: "it WAS really fun".', 'Pakai waktu yang sama: "it WAS really fun".'),
          o('It were scary.', 'We say "it WAS", not "it were".', 'Yang benar "it WAS", bukan "it were".'),
        ] },
      quiz("it's all downhill from here", 'The hard part is finished', 'We must climb again', 'The road is broken', 'Going downhill is easier than going up.'),
    ],
  },
  {
    id: 'm64', title: 'Cry wolf', meaning: 'to ask for help when there is no real danger', meaningId: 'pura-pura minta tolong padahal tidak ada bahaya',
    example: "Don't cry wolf, or nobody will believe you.", zone: 'snow', level: 'A2', requires: ['m61'], xp: 80, coins: 10, words: ['wolf', 'snowball', 'believe', 'howl'],
    steps: [
      { type: 'talk', npc: 'reno', obj: 'Talk to Reno near the plaza', lines: [
        ['Help! There are wolves near the northern forest!', 'Tolong! Ada serigala di dekat hutan utara!'],
        ['Ranger Salwa says you said that yesterday too, and it was a joke.', 'Ranger Salwa bilang kemarin kamu juga berkata begitu, dan ternyata bercanda.', 'wira'],
        ['I know, I cried wolf. But today it is true! Please believe me!', 'Aku tahu, kemarin aku bohong. Tapi hari ini benar! Tolong percaya padaku!'],
      ] },
      { type: 'ride', ride: 'scarewolf', npc: 'reno', obj: 'Find a wolf in the northern forest and scare it with a snowball', after: [['It ran away! So Reno told the truth this time.', 'Serigalanya kabur! Jadi kali ini Reno berkata jujur.', 'wira']] },
      { type: 'choice', npc: 'reno', obj: 'Talk to Reno about the truth', intro: [['Did you see them? I was not lying!', 'Kamu melihatnya? Aku tidak bohong!']],
        q: ['What is good advice?', 'Apa nasihat yang baik?'], options: [
          o("I believe you. But you shouldn't cry wolf again.", 'You are right. I will always tell the truth from now on.', 'Kamu benar. Mulai sekarang aku akan selalu jujur.', true),
          o("You shouldn't to cry wolf.", 'After "should", use the verb without "to".', 'Setelah "should", pakai kata kerja tanpa "to".'),
          o('You should joke more often.', 'Then nobody will help me next time!', 'Nanti tidak ada yang mau menolongku!'),
        ] },
      quiz('cry wolf', 'Ask for help when there is no danger', 'Sing like an animal', 'Be sad about a pet', 'It comes from an old story about a boy who lied about a wolf.'),
    ],
  },
  {
    id: 'm65', title: 'Snowed under', meaning: 'having too much work to do', meaningId: 'kewalahan karena terlalu banyak pekerjaan',
    example: "I can't come. I'm snowed under with homework.", zone: 'snow', level: 'A2', requires: ['m62'], xp: 75, coins: 10, words: ['cocoa', 'order', 'clinic', 'mug'],
    steps: [
      { type: 'pickup', npc: 'cici', obj: 'Talk to Bu Cici at the Cocoa House', lines: [
        ['Ten cups here, twelve cups there... I am snowed under today!', 'Sepuluh cangkir di sini, dua belas cangkir di sana... hari ini aku kewalahan!'],
        ['I can help you deliver the cocoa.', 'Aku bisa membantu mengantar cokelatnya.', 'wira'],
        ['You are an angel! Take this one first. Read the label!', 'Kamu baik sekali! Antar yang ini dulu. Baca labelnya!'],
      ], parcel: { id: 'p_cocoa1', label: 'For: the DOCTOR.\nHe wears a WHITE coat\nand GLASSES.\nCLINIC — across from the inn.', labelId: 'Untuk: DOKTER. Ia memakai jas PUTIH dan KACAMATA. KLINIK — di seberang penginapan.' } },
      { type: 'deliver', parcel: 'p_cocoa1', target: 'hanif', thanks: [['Hot cocoa! Just what I needed. Many people have a cold today.', 'Cokelat panas! Pas sekali. Hari ini banyak orang yang pilek.']] },
      { type: 'pickup', npc: 'cici', obj: 'Go back to Bu Cici for the next order', lines: [['So fast! The next one is for someone at the lake.', 'Cepat sekali! Yang berikutnya untuk seseorang di danau.']],
        parcel: { id: 'p_cocoa2', label: 'For: the BOATMAN.\nHe wears a BLUE sweater\nand a YELLOW scarf.\nBOAT DOCK — east side of the lake.', labelId: 'Untuk: TUKANG PERAHU. Ia memakai sweter BIRU dan syal KUNING. DERMAGA PERAHU — sisi timur danau.' } },
      { type: 'deliver', parcel: 'p_cocoa2', target: 'seno', thanks: [['Aaah, it is still hot. Thank you, young courier!', 'Aaah, masih panas. Terima kasih, kurir muda!']] },
      quiz('snowed under', 'Having too much work', 'Standing under a tree in winter', 'Sleeping under a thick blanket', 'Imagine your work is snow and it covers you!'),
    ],
  },
  {
    id: 'm66', title: 'Bear with me', meaning: 'please be patient with me', meaningId: 'mohon bersabar sebentar',
    example: 'Bear with me while I find the right page.', zone: 'snow', level: 'A2', requires: ['m64'], xp: 85, coins: 10, words: ['bear', 'cabin', 'axe', 'patient'],
    steps: [
      { type: 'talk', npc: 'burhan', obj: 'Cross the bridges and find Pak Burhan at the Forest Cabin', lines: [
        ['Bear with me, young man... I mean, young courier. I cannot find my things!', 'Sabar sebentar ya, kurir muda. Aku tidak bisa menemukan barang-barangku!'],
        ['Did you say bear?', 'Tadi Bapak bilang beruang?', 'wira'],
        ['Ha ha! "Bear with me" means "be patient". But yes, there is a real bear too. It lives in the cave.', 'Ha ha! "Bear with me" artinya "sabar ya". Tapi memang ada beruang sungguhan juga. Ia tinggal di gua.'],
      ] },
      { type: 'collect', what: 'axes', one: 'an axe', color: '#c1121f', size: [0.25, 0.25, 0.9], lift: 0.7, obj: 'Find the 3 axes in the forest near the cabin', items: [[-279, -35], [-309, -24], [-289, -46]] },
      { type: 'ride', ride: 'scarebear', npc: 'burhan', obj: 'Scare a bear away with a snowball, so Pak Burhan can work', after: [['Phew! Bears are huge! I am glad I kept my distance.', 'Fiuh! Beruang besar sekali! Untung aku menjaga jarak.', 'wira']] },
      { type: 'choice', npc: 'burhan', obj: 'Return the axes to Pak Burhan', intro: [['My axes! Bear with me while I count them. One, two...', 'Kapakku! Sabar ya, kuhitung dulu. Satu, dua...']],
        q: ['What do you say?', 'Apa yang kamu katakan?'], options: [
          o('Take your time. There are three of them.', 'Three! All of them are here. Thank you for being so patient.', 'Tiga! Semuanya ada. Terima kasih sudah bersabar.', true),
          o('There is three of them.', 'Three is plural: "there ARE three".', 'Tiga itu jamak: "there ARE three".'),
          o('Hurry up! I am bored.', 'Oh dear. A little patience, please!', 'Waduh. Sabar sedikit, ya!'),
        ] },
      quiz('bear with me', 'Please be patient with me', 'Come and see a bear', 'Carry this heavy thing', '"To bear" can also mean "to accept or to wait with patience".'),
    ],
  },
  {
    id: 'm67', title: 'In the same boat', meaning: 'in the same difficult situation', meaningId: 'senasib; mengalami kesulitan yang sama',
    example: "I failed the test too. We're in the same boat.", zone: 'snow', level: 'A2', requires: ['m65'], xp: 80, coins: 10, words: ['row', 'oar', 'candle', 'keeper'],
    steps: [
      { type: 'pickup', npc: 'seno', obj: 'Talk to Pak Seno at the Boat Dock', lines: [
        ['The lantern on the island is out, and I cannot row in the dark.', 'Lentera di pulau padam, dan aku tidak bisa mendayung dalam gelap.'],
        ['The keeper has no candles, and I have no light. We are in the same boat!', 'Penjaganya kehabisan lilin, dan aku tidak punya cahaya. Kami senasib!'],
        ['Please take these candles to the island. My boat leaves every thirty seconds.', 'Tolong bawa lilin-lilin ini ke pulau. Perahuku berangkat setiap tiga puluh detik.'],
      ], parcel: { id: 'p_candles', label: 'For: the LANTERN KEEPER.\nShe wears a PURPLE coat\nand a PINK scarf.\nLANTERN ISLAND — go by boat.', labelId: 'Untuk: PENJAGA LENTERA. Ia memakai mantel UNGU dan syal MERAH MUDA. PULAU LENTERA — naik perahu.' } },
      { type: 'ride', ride: 'snowboat', npc: 'seno', obj: 'Take the rowing boat to the island', after: [['The water is so clear, and there is ice everywhere!', 'Airnya jernih sekali, dan ada es di mana-mana!', 'wira']] },
      { type: 'deliver', parcel: 'p_candles', target: 'zara', thanks: [
        ['Candles! Now Pak Seno and I are both saved.', 'Lilin! Sekarang Pak Seno dan aku sama-sama tertolong.'],
        ['When one of us has a problem, the other one has it too. We are really in the same boat.', 'Kalau salah satu dari kami punya masalah, yang lain juga. Kami benar-benar senasib.'],
      ] },
      quiz('in the same boat', 'In the same difficult situation', 'On a holiday together', 'Afraid of the water', 'People "in the same boat" share the same problem.'),
    ],
  },
  {
    id: 'm68', title: 'Make a mountain out of a molehill', meaning: 'to make a small problem seem very big', meaningId: 'membesar-besarkan masalah kecil',
    example: "It's only a small scratch. Don't make a mountain out of a molehill!", zone: 'snow', level: 'A2', requires: ['m63'], xp: 80, coins: 10, words: ['gondola', 'noise', 'screw', 'exaggerate'],
    steps: [
      { type: 'talk', npc: 'eko', obj: 'Talk to Mas Eko at the lake end of the gondola', lines: [
        ['Listen! "Squeak!" The gondola is broken! We must close the whole mountain!', 'Dengar! "Ciit!" Gondolanya rusak! Kita harus menutup seluruh gunung!'],
        ['It is only a small noise. Maybe you are making a mountain out of a molehill.', 'Itu cuma bunyi kecil. Mungkin Mas membesar-besarkan masalah.', 'wira'],
        ['Hmm. A few small screws did fall in the snow around the station...', 'Hmm. Memang ada beberapa sekrup kecil yang jatuh di salju sekitar stasiun...'],
      ] },
      { type: 'collect', what: 'screws', one: 'a screw', color: '#adb5bd', size: [0.25, 0.4, 0.25], lift: 0.7, obj: 'Find 3 screws around the gondola station', items: [[-253, 122], [-276, 121], [-267, 124]] },
      { type: 'choice', npc: 'eko', obj: 'Give the screws to Mas Eko', intro: [['Three screws! That was the whole problem?', 'Tiga sekrup! Hanya itu masalahnya?']],
        q: ['What do you say?', 'Apa yang kamu katakan?'], options: [
          o('Yes. It was smaller than you thought.', 'You are right. I should not exaggerate. Let me fix it.', 'Kamu benar. Aku tidak boleh melebih-lebihkan. Kuperbaiki dulu.', true),
          o('Yes. It was more small than you thought.', 'Short adjectives use -er: "SMALLER than".', 'Kata sifat pendek memakai -er: "SMALLER than".'),
          o('No! Close everything forever!', 'Now who is making a mountain out of a molehill?', 'Nah, sekarang siapa yang membesar-besarkan masalah?'),
        ] },
      { type: 'ride', ride: 'snowgondola', npc: 'eko', obj: 'Test the gondola: ride it to the other station', after: [['No noise at all! It is perfect.', 'Tidak ada bunyi sama sekali! Sempurna.', 'wira']] },
      quiz('make a mountain out of a molehill', 'Make a small problem seem very big', 'Build a house on a mountain', 'Dig a hole in the snow', 'A molehill is tiny. A mountain is huge!'),
    ],
  },
  {
    id: 'm69', title: 'Cross that bridge when you come to it', meaning: 'to deal with a problem only when it happens', meaningId: 'memikirkan masalah nanti saat benar-benar terjadi',
    example: "Don't worry about next year. Cross that bridge when you come to it.", zone: 'snow', level: 'B1', requires: ['m66'], xp: 90, coins: 10, words: ['worry', 'research', 'path', 'bridge'],
    steps: [
      { type: 'pickup', npc: 'salwa', obj: 'Talk to Ranger Salwa at the Ranger Station', lines: [
        ['Our researcher needs these notebooks. She works at West Camp, behind the forest.', 'Peneliti kita butuh buku catatan ini. Ia bekerja di West Camp, di balik hutan.'],
        ['What if the path is closed? What if I meet a tiger? What if it gets dark?', 'Bagaimana kalau jalannya ditutup? Kalau aku bertemu harimau? Kalau hari gelap?', 'wira'],
        ['Cross that bridge when you come to it! First, walk to the camp.', 'Pikirkan nanti kalau sudah terjadi! Sekarang, jalan dulu ke perkemahan.'],
      ], parcel: { id: 'p_notebooks', label: 'For: the RESEARCHER.\nShe wears a BLUE coat\nand carries BINOCULARS.\nWEST CAMP — southwest of the lake.', labelId: 'Untuk: PENELITI. Ia memakai mantel BIRU dan membawa TEROPONG. WEST CAMP — barat daya danau.' } },
      { type: 'listen', from: 'Ranger Salwa', spot: 'snow_bridge', obj: "Follow Ranger Salwa's voice note",
        note: 'Hi, it is Salwa. Go straight past the plaza and cross the first red bridge. Then keep walking west, turn north, and cross the second red bridge. Stop on the other side and look for animal tracks.',
        noteId: 'Hai, ini Salwa. Jalan lurus melewati plaza dan seberangi jembatan merah pertama. Lalu terus ke barat, belok ke utara, dan seberangi jembatan merah kedua. Berhentilah di seberangnya dan cari jejak hewan.',
        arrive: ['Two bridges, and no problem at all! I worried too much.', 'Dua jembatan, dan tidak ada masalah sama sekali! Aku terlalu khawatir.'] },
      { type: 'deliver', parcel: 'p_notebooks', target: 'wilda', thanks: [['My notebooks! You walked all this way? You must be brave.', 'Buku catatanku! Kamu berjalan sejauh ini? Kamu pasti pemberani.']] },
      quiz('cross that bridge when you come to it', 'Deal with a problem only when it happens', 'Never use a bridge', 'Walk across a river quickly', 'It is a kind way to say: do not worry too early.'),
    ],
  },
  {
    id: 'm70', title: 'Out of the woods', meaning: 'no longer in danger or difficulty', meaningId: 'sudah lepas dari bahaya atau kesulitan',
    example: 'She is still in hospital, but she is out of the woods.', zone: 'snow', level: 'B1', requires: ['m69'], xp: 95, coins: 10, words: ['fever', 'recover', 'blanket', 'danger'],
    steps: [
      { type: 'pickup', npc: 'hanif', obj: 'Talk to Dr. Hanif at the Clinic', lines: [
        ['A little girl at West Camp has had a fever since last night.', 'Seorang anak perempuan di West Camp demam sejak tadi malam.'],
        ['Is she going to be all right?', 'Apa dia akan baik-baik saja?', 'wira'],
        ['She is not out of the woods yet. If she takes this medicine today, she will recover.', 'Ia belum lepas dari bahaya. Kalau minum obat ini hari ini, ia akan pulih.'],
      ], parcel: { id: 'p_fever', label: 'For: LILA, a little GIRL.\nShe wears a YELLOW jacket\nand has a PONYTAIL.\nWEST CAMP — by the orange tent.', labelId: 'Untuk: LILA, seorang ANAK PEREMPUAN. Ia memakai jaket KUNING dan rambutnya DIKUNCIR. WEST CAMP — dekat tenda oranye.' } },
      { type: 'deliver', parcel: 'p_fever', target: 'lila', thanks: [['Achoo! Is it bitter? OK... I will be brave.', 'Hacii! Obatnya pahit? Oke... aku akan berani.'], ['I am still cold. We lost our blankets when the wolves came.', 'Aku masih kedinginan. Selimut kami hilang saat serigala datang.']] },
      { type: 'collect', what: 'blankets', one: 'a blanket', color: '#e76f51', size: [0.8, 0.3, 0.6], lift: 0.6, obj: 'Find 3 blankets near West Camp', items: [[-374, 91], [-352, 111], [-378, 82]] },
      { type: 'choice', npc: 'lila', obj: 'Give the blankets to Lila', intro: [['So warm! I feel much better now.', 'Hangat sekali! Sekarang aku merasa jauh lebih baik.']],
        q: ['What do you say?', 'Apa yang kamu katakan?'], options: [
          o("Great! You're out of the woods now, but you should rest.", 'I will sleep and drink warm milk. Thank you!', 'Aku akan tidur dan minum susu hangat. Terima kasih!', true),
          o("You're out of the woods, so run in the snow!", 'The doctor says I should rest first.', 'Kata dokter aku harus istirahat dulu.'),
          o('You should resting.', 'After "should" we say "REST", not "resting".', 'Setelah "should" kita pakai "REST", bukan "resting".'),
        ] },
      quiz('out of the woods', 'No longer in danger', 'Lost in a forest', 'Without any trees', 'If you are "out of the woods", the worst part is over.'),
    ],
  },
  {
    id: 'm71', title: "Can't see the forest for the trees", meaning: 'to look at small details and miss the main point', meaningId: 'terlalu sibuk dengan hal kecil sampai lupa gambaran besarnya',
    example: 'You corrected every comma but forgot the topic. You can\'t see the forest for the trees.', zone: 'snow', level: 'B1', requires: ['m69'], xp: 90, coins: 10, words: ['detail', 'footprint', 'measure', 'pattern'],
    steps: [
      { type: 'talk', npc: 'wilda', obj: 'Talk to Dr. Wilda at West Camp', lines: [
        ['I have measured four hundred trees, but I still do not know where the animals go.', 'Aku sudah mengukur empat ratus pohon, tapi masih belum tahu ke mana hewan-hewan itu pergi.'],
        ['My boss says I can\'t see the forest for the trees.', 'Kata atasanku, aku terlalu sibuk dengan hal kecil.'],
        ['Could you collect my three cameras? Maybe the pictures show the big picture!', 'Bisakah kamu mengambil tiga kameraku? Mungkin fotonya menunjukkan gambaran besarnya!'],
      ] },
      { type: 'collect', what: 'cameras', one: 'a camera', color: '#2b2d42', size: [0.5, 0.4, 0.35], lift: 0.8, obj: 'Collect 3 cameras in the western forest', items: [[-376, 58], [-356, 34], [-334, 22]] },
      { type: 'choice', npc: 'wilda', obj: 'Look at the photos with Dr. Wilda', intro: [['In every photo, the animals are walking toward the river in the evening.', 'Di setiap foto, hewan-hewan berjalan ke arah sungai pada sore hari.']],
        q: ['What does it mean?', 'Apa artinya?'], options: [
          o('They all go to the river because they need water.', 'Of course! The answer was right in front of me.', 'Tentu saja! Jawabannya ada tepat di depanku.', true),
          o('This tree is 12.4 meters tall.', 'Ha ha! Now you can\'t see the forest for the trees!', 'Ha ha! Sekarang kamu yang terlalu sibuk dengan hal kecil!'),
          o('They goes to the river.', '"They GO", without -es.', '"They GO", tanpa -es.'),
        ] },
      quiz("can't see the forest for the trees", 'Look at small details and miss the main point', 'Need new glasses', 'Get lost at night', 'You look at each tree and forget the whole forest.'),
    ],
  },
  {
    id: 'm72', title: 'Pure as the driven snow', meaning: 'completely good and innocent (often a joke)', meaningId: 'suci tanpa dosa (sering dipakai bercanda)',
    example: 'He says he is pure as the driven snow, but he ate the cake!', zone: 'snow', level: 'B1', requires: ['m68'], xp: 90, coins: 10, words: ['sample', 'innocent', 'crumbs', 'admit'],
    steps: [
      { type: 'talk', npc: 'frida', obj: 'Talk to Bu Frida at the Snowflake Inn', lines: [
        ['Someone ate my whole apple cake! I asked everybody.', 'Seseorang menghabiskan kue apelku! Aku sudah bertanya kepada semua orang.'],
        ['Kak Erik says he is as pure as the driven snow. But I found crumbs going to the ski finish.', 'Kak Erik bilang ia suci tanpa dosa. Tapi aku menemukan remah-remah ke arah garis akhir ski.'],
      ] },
      { type: 'collect', what: 'cake crumbs', one: 'some cake crumbs', color: '#d4a373', size: [0.35, 0.25, 0.35], lift: 0.6, obj: 'Follow the 4 cake crumbs north to the ski finish', items: [[-200, -20], [-196, -29], [-193, -38], [-196, -46]] },
      { type: 'choice', npc: 'erik', obj: 'Ask Kak Erik about the cake', intro: [['Cake? What cake? I am as pure as the driven snow!', 'Kue? Kue apa? Aku suci tanpa dosa!']],
        q: ['There is cream on his face. What do you ask?', 'Ada krim di wajahnya. Apa yang kamu tanyakan?'], options: [
          o("Then why is there cream on your face?", 'Oh no... OK, I admit it. It was delicious.', 'Aduh... oke, kuakui. Kuenya enak sekali.', true),
          o('Then why there is cream on your face?', 'In questions, the verb comes first: "why IS there".', 'Dalam pertanyaan, kata kerja di depan: "why IS there".'),
          o('OK. I believe you. Goodbye!', 'Phew! I mean... goodbye!', 'Fiuh! Maksudku... dah!'),
        ] },
      { type: 'talk', npc: 'frida', obj: 'Tell Bu Frida what happened', lines: [['So it was Erik! Well, at least he told the truth in the end. He will help me bake a new one.', 'Jadi ternyata Erik! Yah, setidaknya akhirnya ia jujur. Ia akan membantuku membuat kue baru.']] },
      quiz('pure as the driven snow', 'Completely good and innocent', 'Very cold and white', 'Clean after a bath', 'People often say it as a joke, when the person is not innocent at all.'),
    ],
  },
  {
    id: 'm73', title: "A wolf in sheep's clothing", meaning: 'a dangerous person who looks kind', meaningId: 'orang jahat yang tampak baik',
    example: "Be careful online. A friendly stranger can be a wolf in sheep's clothing.", zone: 'snow', level: 'B1', requires: ['m70'], xp: 100, coins: 10, words: ['stranger', 'trap', 'hunter', 'fake'],
    steps: [
      { type: 'talk', npc: 'burhan', obj: 'Talk to Pak Burhan at the Forest Cabin', lines: [
        ['A stranger visited me. He was so polite! He said he was an animal lover.', 'Ada orang asing mengunjungiku. Sopan sekali! Katanya ia penyayang binatang.'],
        ['But this morning I saw traps near the bear cave.', 'Tapi pagi ini aku melihat jebakan di dekat gua beruang.'],
        ["Then he is a wolf in sheep's clothing! He is a hunter.", 'Kalau begitu ia jahat tapi pura-pura baik! Ia pemburu liar.', 'wira'],
      ] },
      { type: 'listen', from: 'Pak Burhan', spot: 'snow_cave', obj: "Follow Pak Burhan's voice note to find the traps",
        note: 'It is Burhan. From my cabin, walk west along the path, past the second red bridge. You will see big grey rocks and a dark hole. Bones are lying in front of it. Go there, but be quiet!',
        noteId: 'Ini Burhan. Dari pondokku, jalan ke barat mengikuti jalan setapak, melewati jembatan merah kedua. Kamu akan melihat batu abu-abu besar dan lubang gelap. Ada tulang di depannya. Ke sanalah, tapi jangan berisik!',
        arrive: ['There are three traps here. I have to take them away!', 'Ada tiga jebakan di sini. Aku harus menyingkirkannya!'] },
      { type: 'collect', what: 'traps', one: 'a trap', color: '#6c757d', size: [0.7, 0.2, 0.7], lift: 0.6, obj: 'Remove 3 traps around the bear cave', items: [[-350, -31], [-337, -36], [-332, -27]] },
      { type: 'choice', npc: 'salwa', obj: 'Report the hunter to Ranger Salwa', intro: [['You look serious. What happened?', 'Wajahmu serius. Ada apa?']],
        q: ['How do you report it?', 'Bagaimana kamu melaporkannya?'], options: [
          o('A man who said he loved animals has set traps near the cave.', 'Thank you for telling me. My team will stop him today.', 'Terima kasih sudah melapor. Timku akan menghentikannya hari ini.', true),
          o('A man which love animals set traps.', 'For people we use "WHO": "a man WHO said...".', 'Untuk orang kita pakai "WHO": "a man WHO said...".'),
          o('It is nothing. He is very polite.', 'A polite person can still do bad things. Tell me more.', 'Orang sopan pun bisa berbuat jahat. Ceritakan lagi.'),
        ] },
      quiz("a wolf in sheep's clothing", 'A dangerous person who looks kind', 'An animal with thick fur', 'A person with a warm coat', 'The clothes are friendly, but the wolf is inside!'),
    ],
  },
  {
    id: 'm74', title: 'Have a tiger by the tail', meaning: 'to be in a situation that is hard to control', meaningId: 'berada dalam situasi yang sulit dikendalikan',
    example: 'The business grew too fast. We had a tiger by the tail!', zone: 'snow', level: 'B1', requires: ['m71'], xp: 110, coins: 10, item: 'bag_snow', words: ['tiger', 'rare', 'fur', 'control'],
    steps: [
      { type: 'talk', npc: 'wilda', obj: 'Talk to Dr. Wilda at West Camp', lines: [
        ['Three white tigers live in the western valley. They are albino: their fur has almost no color.', 'Tiga harimau putih tinggal di lembah barat. Mereka albino: bulunya hampir tidak berwarna.'],
        ['I wanted to count one or two. Now they follow me everywhere. I have a tiger by the tail!', 'Tadinya aku hanya mau menghitung satu dua ekor. Kini mereka mengikutiku ke mana-mana. Situasinya sulit kukendalikan!'],
        ['Scare one away with a snowball, please. Do not hurt it. They are very rare.', 'Tolong usir satu dengan bola salju. Jangan sakiti. Mereka sangat langka.'],
      ] },
      { type: 'ride', ride: 'scaretiger', npc: 'wilda', obj: 'Scare a white tiger away in Tiger Valley', after: [['It is beautiful... and terrifying!', 'Indah sekali... dan menakutkan!', 'wira']] },
      { type: 'collect', what: 'tiger fur samples', one: 'a fur sample', color: '#fdf0f3', size: [0.35, 0.2, 0.35], lift: 0.7, obj: 'Collect 3 fur samples in Tiger Valley', items: [[-390, 66], [-398, 60], [-384, 74]] },
      { type: 'choice', npc: 'wilda', obj: 'Bring the fur samples to Dr. Wilda', intro: [['Real white tiger fur! How did you do it?', 'Bulu harimau putih sungguhan! Bagaimana caranya?']],
        q: ['How did you do it?', 'Bagaimana caranya?'], options: [
          o('I threw a snowball and waited until the tiger had left.', 'Smart and safe. That is how a scientist works!', 'Pintar dan aman. Begitulah cara kerja ilmuwan!', true),
          o('I throwed a snowball at it.', '"Throw" is irregular: throw, THREW, thrown.', '"Throw" tidak beraturan: throw, THREW, thrown.'),
          o('I pulled its tail.', 'What?! Then you really had a tiger by the tail!', 'Apa?! Itu namanya mencari bahaya!'),
        ] },
      quiz('have a tiger by the tail', 'Be in a situation that is hard to control', 'Own a big cat', 'Be the winner of a race', 'If you hold a tiger\'s tail, you cannot let go, and you cannot relax!'),
    ],
  },
  {
    id: 'm75', title: 'Skating on thin ice', meaning: 'doing something risky', meaningId: 'melakukan sesuatu yang berisiko',
    example: "You're late again? You're skating on thin ice!", zone: 'snow', level: 'B1', requires: ['m72'], xp: 110, coins: 10, item: 'shoes_snow', words: ['risk', 'gate', 'speed', 'warn'],
    steps: [
      { type: 'talk', npc: 'erik', obj: 'Talk to Kak Erik at the Ski Rental', lines: [
        ['The slalom race is today! If you miss too many gates, you are out.', 'Lomba slalom diadakan hari ini! Kalau terlalu banyak gawang terlewat, kamu gugur.'],
        ['Can I go straight down as fast as possible?', 'Boleh aku meluncur lurus secepat mungkin?', 'wira'],
        ['Then you are skating on thin ice! Speed is good, but control is better.', 'Itu berisiko sekali! Cepat itu baik, tapi kendali lebih baik.'],
      ] },
      { type: 'ride', ride: 'slalom', npc: 'erik', obj: 'Ski from the summit and pass at least 10 flag gates', after: [['More than ten gates! My legs are shaking!', 'Lebih dari sepuluh gawang! Kakiku gemetar!', 'wira']] },
      { type: 'choice', npc: 'erik', obj: 'Tell Kak Erik your result', intro: [['I watched you! What was your secret?', 'Aku melihatmu! Apa rahasiamu?']],
        q: ['What was your secret?', 'Apa rahasiamu?'], options: [
          o('If I had gone faster, I would have missed the gates.', 'Exactly! You did not take a silly risk. Congratulations!', 'Tepat! Kamu tidak mengambil risiko konyol. Selamat!', true),
          o('If I would go faster, I missed the gates.', 'For the past: "If I HAD GONE..., I WOULD HAVE MISSED...".', 'Untuk masa lampau: "If I HAD GONE..., I WOULD HAVE MISSED...".'),
          o('I closed my eyes.', 'Now THAT is skating on thin ice!', 'Nah, ITU baru namanya berisiko!'),
        ] },
      quiz('skating on thin ice', 'Doing something risky', 'Winning a winter race', 'Being very slim', 'Thin ice can break at any moment.'),
    ],
  },
  {
    id: 'm76', title: 'A snowball effect', meaning: 'when something small grows bigger and bigger', meaningId: 'hal kecil yang makin lama makin besar',
    example: 'One person smiled, and it had a snowball effect.', zone: 'snow', level: 'B1', requires: ['m73'], xp: 100, coins: 10, words: ['kindness', 'spread', 'grow', 'scarf'],
    steps: [
      { type: 'pickup', npc: 'reno', obj: 'Talk to Reno near the plaza', lines: [
        ['You invited me to the party, so I want to be kind to someone too.', 'Kamu mengajakku ke pesta, jadi aku juga ingin berbuat baik kepada orang lain.'],
        ['I made this scarf. Could you give it to the person at the summit? It is cold up there!', 'Aku membuat syal ini. Bisakah kamu memberikannya kepada orang di puncak? Di atas sana dingin!'],
      ], parcel: { id: 'p_scarf', label: 'For: the PHOTOGRAPHER.\nHe wears an ORANGE jacket\nand a GREEN hat.\nSUMMIT — take the gondola.', labelId: 'Untuk: FOTOGRAFER. Ia memakai jaket ORANYE dan topi HIJAU. PUNCAK — naik gondola.' } },
      { type: 'deliver', parcel: 'p_scarf', target: 'galang', thanks: [['For me? Nobody has ever made me a scarf!', 'Untukku? Belum pernah ada yang membuatkanku syal!'], ['Now I want to do something kind too. Take my best photo to the doctor. He works so hard.', 'Sekarang aku juga ingin berbuat baik. Bawa foto terbaikku untuk dokter. Ia bekerja sangat keras.']] },
      { type: 'pickup', npc: 'galang', obj: 'Take the photo from Mas Galang', lines: [['Here it is: the lake in the morning sun. You can ski down, it is faster!', 'Ini dia: danau dalam cahaya pagi. Kamu bisa turun dengan ski, lebih cepat!']],
        parcel: { id: 'p_lakephoto', label: 'For: the DOCTOR.\nHe wears a WHITE coat\nand GLASSES.\nCLINIC — in the village.', labelId: 'Untuk: DOKTER. Ia memakai jas PUTIH dan KACAMATA. KLINIK — di desa.' } },
      { type: 'deliver', parcel: 'p_lakephoto', target: 'hanif', thanks: [['What a beautiful photo! It made my day. I will give free check-ups this week!', 'Foto yang indah! Hariku jadi menyenangkan. Minggu ini aku akan memberi pemeriksaan gratis!'], ['One scarf, one photo, and now the whole village is happy. Kindness has a snowball effect!', 'Satu syal, satu foto, dan kini seluruh desa bahagia. Kebaikan makin lama makin besar!', 'wira']] },
      quiz('a snowball effect', 'Something small grows bigger and bigger', 'A fight with snowballs', 'A sudden change of weather', 'A small ball of snow gets bigger as it rolls down the hill.'),
    ],
  },
  {
    id: 'm77', title: 'Chill out', meaning: 'to relax and stop worrying', meaningId: 'bersantai dan berhenti khawatir',
    example: "Chill out! We still have two hours.", zone: 'snow', level: 'A2', requires: ['m67'], xp: 75, coins: 10, words: ['igloo', 'relaxed', 'view', 'snowman'],
    steps: [
      { type: 'talk', npc: 'zara', obj: 'Take the boat and talk to Kak Zara on Lantern Island', lines: [
        ['You run, you ride, you deliver. Do you ever stop?', 'Kamu berlari, berkendara, mengantar paket. Pernahkah kamu berhenti?'],
        ['There is always another parcel!', 'Selalu ada paket berikutnya!', 'wira'],
        ['Chill out! Look for my three glass stars on this island. It is quiet, and no wild animals can swim here.', 'Santai dulu! Carilah tiga bintang kacaku di pulau ini. Di sini tenang, dan tidak ada binatang buas yang bisa berenang ke sini.'],
      ] },
      { type: 'collect', what: 'glass stars', one: 'a glass star', color: '#ffd166', size: [0.4, 0.4, 0.15], lift: 0.8, obj: 'Find 3 glass stars on Lantern Island', items: [[-298, 67], [-297, 79], [-286, 65]] },
      { type: 'choice', npc: 'zara', obj: 'Give the stars to Kak Zara', intro: [['You found them. And you are smiling! How do you feel?', 'Kamu menemukannya. Dan kamu tersenyum! Bagaimana perasaanmu?']],
        q: ['How do you feel?', 'Bagaimana perasaanmu?'], options: [
          o('I feel relaxed. This place is so peaceful.', 'Good. Come back whenever you need to chill out.', 'Bagus. Kembalilah kapan pun kamu perlu bersantai.', true),
          o('I feel relaxing.', 'YOU are relaxED. The PLACE is relaxING.', 'KAMU relaxED. TEMPATNYA yang relaxING.'),
          o('I am late! I have to go!', 'Oh dear. Take a deep breath first.', 'Waduh. Tarik napas dalam-dalam dulu.'),
        ] },
      quiz('chill out', 'Relax and stop worrying', 'Put food in the fridge', 'Go outside without a coat', 'We say "chill out" to someone who is stressed.'),
    ],
  },
  {
    id: 'm78', title: 'Move mountains', meaning: 'to do something that seems impossible', meaningId: 'melakukan hal yang tampaknya mustahil',
    example: 'With good friends, you can move mountains.', zone: 'snow', level: 'B1', requires: ['m74', 'm75', 'm76', 'm77'], xp: 160, coins: 20, item: 'hat_yeti', words: ['impossible', 'festival', 'effort', 'together'],
    steps: [
      { type: 'pickup', npc: 'salwa', obj: 'Talk to Ranger Salwa about the Lantern Festival', lines: [
        ['Tonight is the Lantern Festival, but the special lamp oil is still here. The boat to the island leaves soon!', 'Malam ini Festival Lentera, tapi minyak lampu khususnya masih di sini. Perahu ke pulau segera berangkat!'],
        ['And someone must light the first lamp at the summit too. It is impossible in one day!', 'Dan harus ada yang menyalakan lampu pertama di puncak juga. Mustahil dalam sehari!'],
        ['Together we can move mountains. Give me the oil!', 'Bersama-sama, kita bisa melakukan hal yang mustahil. Berikan minyaknya padaku!', 'wira'],
      ], parcel: { id: 'p_lampoil', label: 'For: the PHOTOGRAPHER.\nHe wears an ORANGE jacket\nand a GREEN hat.\nSUMMIT — take the gondola.', labelId: 'Untuk: FOTOGRAFER. Ia memakai jaket ORANYE dan topi HIJAU. PUNCAK — naik gondola.' } },
      { type: 'deliver', parcel: 'p_lampoil', target: 'galang', thanks: [['The first lamp is burning! Now hurry down, and take the second bottle to the island.', 'Lampu pertama sudah menyala! Sekarang cepat turun, dan bawa botol kedua ke pulau.']] },
      { type: 'ride', ride: 'ski', npc: 'galang', obj: 'Ski down to the village', after: [['Down in one minute! Next stop: the island.', 'Turun dalam semenit! Berikutnya: pulau.', 'wira']] },
      { type: 'ride', ride: 'snowboat', npc: 'seno', obj: 'Take the rowing boat to the island', after: [['I can see the tower. Almost there!', 'Aku bisa melihat menaranya. Hampir sampai!', 'wira']] },
      { type: 'choice', npc: 'zara', obj: 'Give the oil to Kak Zara', intro: [['You came! From the summit to the island in one evening? I thought it was impossible!', 'Kamu datang! Dari puncak ke pulau dalam satu malam? Kukira mustahil!']],
        q: ['What do you say?', 'Apa yang kamu katakan?'], options: [
          o('Everyone helped me. Together we can move mountains.', 'Look! The whole valley is shining. Happy Lantern Festival!', 'Lihat! Seluruh lembah bersinar. Selamat Festival Lentera!', true),
          o('Everyone were helping me.', '"Everyone" is singular: "everyone WAS helping".', '"Everyone" itu tunggal: "everyone WAS helping".'),
          o('It was easy. I did not need anyone.', 'Really? What about the boat, the gondola, and your skis?', 'Sungguh? Bagaimana dengan perahu, gondola, dan skimu?'),
        ] },
      quiz('move mountains', 'Do something that seems impossible', 'Travel to another country', 'Carry heavy stones', 'With enough effort and good friends, you can "move mountains".'),
    ],
  },
];
