import { SEA_ROOMS as SR, SEA_Y } from '../../world/seaMap';
import type { Mission, Option, Step } from './missions';

/** Misi Sea World (m49–m60). Dipisah dari missions.ts supaya mudah ditambah. */
const quiz = (idiom: string, right: string, w1: string, w2: string, why: string): Step => ({
  type: 'quiz', q: `What does "${idiom}" mean?`,
  options: [
    { t: right, ok: true, r: ['Correct! ' + why, 'Benar! Kamu memahami idiomnya.'] },
    { t: w1, r: ['Not quite. Think about how the idiom was used in the story.', 'Belum tepat. Ingat bagaimana idiom ini dipakai dalam cerita.'] },
    { t: w2, r: ["Hmm, no. Idioms don't mean exactly what the words say!", 'Hmm, bukan. Idiom tidak berarti persis seperti kata-katanya!'] },
  ] as Option[],
});
/** barang di lantai ruangan: geser dari tengah ruangan */
const at = (r: keyof typeof SR, dx: number, dz: number): [number, number, number] => [SR[r].x + dx, SR[r].z + dz, SEA_Y];

export const SEA_MISSIONS: Mission[] = [
  {
    id: 'm49', title: 'Dive right in', meaning: 'to start something with energy and without waiting', meaningId: 'langsung memulai sesuatu dengan semangat',
    example: "Don't be shy. Dive right in and speak English!", zone: 'seaworld', level: 'A2', requires: ['m1'], xp: 60, coins: 15, item: 'hat_seaworld', words: ['aquarium', 'stairs', 'dolphin', 'shark'],
    steps: [
      { type: 'pickup', npc: 'bahar', obj: 'Talk to Pak Bahar at the Sea World gate, at the west end of the harbor', lines: [
        ['Welcome to Sea World! It is right under our harbor.', 'Selamat datang di Sea World! Letaknya tepat di bawah pelabuhan kita.'],
        ['Under the harbor? Is it dark down there?', 'Di bawah pelabuhan? Apa di bawah sana gelap?', 'wira'],
        ['Not at all! Just walk down the stairs and dive right in. Please give this map to our guide.', 'Sama sekali tidak! Turuni saja tangganya dan langsung jelajahi. Tolong berikan peta ini kepada pemandu kami.'],
      ], parcel: { id: 'p_seamap', label: 'For: our GUIDE.\nShe wears a TURQUOISE shirt\nand a WHITE cap.\nWELCOME LOBBY — down the stairs.', labelId: 'Untuk: PEMANDU kami. Dia memakai baju BIRU TOSKA dan topi PUTIH. LOBI — di bawah tangga.' } },
      { type: 'deliver', parcel: 'p_seamap', target: 'marina', thanks: [
        ['Hello! I am Marina. Thank you for the new map!', 'Halo! Aku Marina. Terima kasih atas peta barunya!'],
        ['Are you ready? Take photos of our three stars: the dolphins, the great white shark, and the blue whale.', 'Sudah siap? Potret tiga bintang kami: lumba-lumba, hiu putih besar, dan paus biru.'],
      ] },
      { type: 'tank', act: 'photo', tanks: ['dolphin', 'shark', 'whale'], obj: 'Take photos of the dolphins, the shark, and the blue whale' },
      { type: 'ride', ride: 'aquarium', npc: 'marina', obj: 'Walk through Sea World and leave by the exit stairs in the east', after: [
        ['I am back on the harbor! The kampung is right over there.', 'Aku kembali di pelabuhan! Kampung Warga ada tepat di sana.', 'wira'],
      ] },
      quiz('dive right in', 'Start something with energy, without waiting', 'Swim without clothes', 'Fall into the water by accident', 'When you "dive right in", you start at once and with energy.'),
    ],
  },
  {
    id: 'm50', title: 'A fish out of water', meaning: 'a person who feels uncomfortable in a new place', meaningId: 'orang yang merasa canggung di tempat baru',
    example: 'On my first day at school, I felt like a fish out of water.', zone: 'seaworld', level: 'A2', requires: ['m49'], xp: 70, coins: 15, words: ['stripe', 'coral', 'nervous', 'tail'],
    steps: [
      { type: 'talk', npc: 'arya', obj: 'Talk to Kak Arya in the Coral Reef room', lines: [
        ['Hi... I am Arya. Today is my first day here.', 'Hai... aku Arya. Hari ini hari pertamaku di sini.'],
        ['Everyone knows the fish, but I do not. I feel like a fish out of water.', 'Semua orang mengenal ikan-ikannya, tapi aku tidak. Aku merasa sangat canggung.'],
        ['Let me help you. We can learn the names together!', 'Ayo kubantu. Kita bisa belajar namanya bersama!', 'wira'],
      ] },
      { type: 'tank', act: 'check', tanks: ['clownfish', 'bluetang', 'lionfish', 'pufferfish'], obj: 'Check 4 reef tanks: clownfish, blue tang, lionfish, pufferfish' },
      { type: 'choice', npc: 'arya', obj: 'Tell Kak Arya what you learned', intro: [['You are back! A visitor asked me about the clownfish.', 'Kamu kembali! Seorang pengunjung bertanya padaku tentang ikan badut.']],
        q: ['What does a clownfish look like?', 'Seperti apa rupa ikan badut?'], options: [
          { t: 'It is orange and it has white stripes.', ok: true, r: ['Orange with white stripes. Now I will never forget!', 'Oranye bergaris putih. Sekarang aku tidak akan lupa!'] },
          { t: 'It is orange and it have white stripes.', r: ['Almost! "It HAS", not "it have".', 'Hampir! "It HAS", bukan "it have".'] },
          { t: 'It is blue and it has a yellow tail.', r: ['That is the blue tang. Look at the clownfish again.', 'Itu ikan botana biru. Lihat lagi ikan badutnya.'] },
        ], after: [['I do not feel like a fish out of water anymore. Thank you!', 'Aku tidak merasa canggung lagi. Terima kasih!']] },
      quiz('a fish out of water', 'A person who feels uncomfortable in a new place', 'A fish that can walk', 'A person who cannot swim', 'You feel like "a fish out of water" when everything is new and strange.'),
    ],
  },
  {
    id: 'm51', title: 'Have a whale of a time', meaning: 'to enjoy yourself very much', meaningId: 'bersenang-senang sepuasnya',
    example: 'We had a whale of a time at the beach!', zone: 'seaworld', level: 'A2', requires: ['m49'], xp: 70, coins: 15, item: 'bag_seaworld', words: ['whale', 'dome', 'huge', 'lose'],
    steps: [
      { type: 'talk', npc: 'koral', obj: 'Talk to Koral in the Glass Dome', lines: [
        ['Look up! A manta ray is flying over us! I am having a whale of a time!', 'Lihat ke atas! Pari manta terbang di atas kita! Aku senang sekali!'],
        ['But I ran too fast, and I lost my three toy whales in the Ocean Hall.', 'Tapi aku berlari terlalu cepat, dan tiga mainan pausku hilang di Aula Samudra.'],
      ] },
      { type: 'collect', what: 'toy whales', one: 'a toy whale', color: '#3a86c8', size: [0.4, 0.35, 0.7], lift: 0.7, obj: 'Find 3 toy whales in the Ocean Hall', items: [at('ocean', -39, -6), at('ocean', 14, 5), at('ocean', 39, 6)] },
      { type: 'choice', npc: 'koral', obj: 'Give the toy whales to Koral', intro: [['My whales! You found all of them!', 'Paus-pausku! Kamu menemukan semuanya!']],
        q: ['Which animal is the biggest in the world?', 'Hewan apa yang terbesar di dunia?'], options: [
          { t: 'The blue whale is the biggest animal in the world.', ok: true, r: ['Yes! It is as long as three buses!', 'Ya! Panjangnya seperti tiga bus!'] },
          { t: 'The blue whale is the most big animal.', r: ['Short adjectives use -est: "the BIGGEST".', 'Kata sifat pendek memakai -est: "the BIGGEST".'] },
          { t: 'The blue whale is bigger animal in the world.', r: ['Compare with everything: "the BIGGEST animal".', 'Dibandingkan dengan semuanya: "the BIGGEST animal".'] },
        ] },
      { type: 'tank', act: 'photo', tanks: ['whale', 'manta', 'hammerhead'], obj: 'Take 3 photos from the Glass Dome: whale, manta ray, hammerhead' },
      quiz('have a whale of a time', 'Enjoy yourself very much', 'Wait for a long time', 'Study big animals', 'If you have a whale of a time, you have a lot of fun.'),
    ],
  },
  {
    id: 'm52', title: 'Come out of your shell', meaning: 'to become less shy', meaningId: 'menjadi lebih berani bergaul, tidak pemalu lagi',
    example: 'She came out of her shell and made new friends.', zone: 'seaworld', level: 'A2', requires: ['m49'], xp: 70, coins: 15, words: ['shell', 'shy', 'gently', 'touch'],
    steps: [
      { type: 'pickup', npc: 'tirta', obj: 'Talk to Mas Tirta at the Touch Pool', lines: [
        ['Welcome to the Touch Pool! Here you can touch the animals, but gently.', 'Selamat datang di Kolam Sentuh! Di sini kamu boleh menyentuh hewannya, tapi pelan-pelan.'],
        ['A girl is standing alone in the Seahorse Garden. She is very shy. Please give her this shell.', 'Ada anak perempuan berdiri sendirian di Taman Kuda Laut. Dia sangat pemalu. Tolong berikan cangkang ini.'],
      ], parcel: { id: 'p_shell', label: 'For: the shy girl\nin a PURPLE hoodie.\nSEAHORSE GARDEN — near the tank\nwhere the FATHERS carry the babies.', labelId: 'Untuk: gadis pemalu berhoodie UNGU. TAMAN KUDA LAUT — dekat akuarium hewan yang bayinya dikandung AYAH.' } },
      { type: 'deliver', parcel: 'p_shell', target: 'salma', thanks: [['For... for me? It is beautiful. Thank you.', 'Untuk... untukku? Indah sekali. Terima kasih.']] },
      { type: 'choice', npc: 'salma', obj: 'Invite Salma kindly', intro: [['I want to see the starfish, but there are many people there.', 'Aku ingin melihat bintang laut, tapi di sana ramai sekali.']],
        q: ['What if they laugh at me?', 'Bagaimana kalau mereka menertawakanku?'], options: [
          { t: "Don't worry. Would you like to come with me?", ok: true, r: ['With you? Okay... I would like that!', 'Bersamamu? Baiklah... aku mau!'] },
          { t: 'Would you like come with me?', r: ['Add "to": "Would you like TO come with me?"', 'Tambahkan "to": "Would you like TO come with me?"'] },
          { t: 'You are too shy.', r: ['That does not help. Try to be kind.', 'Itu tidak membantu. Cobalah lebih ramah.'] },
        ] },
      { type: 'tank', act: 'touch', tanks: ['starfish', 'crab', 'clam'], obj: 'Gently touch the animals in the 3 touch pools' },
      { type: 'talk', npc: 'tirta', obj: 'Tell Mas Tirta about Salma', lines: [
        ['Salma touched a starfish, and then she talked to five other children!', 'Salma menyentuh bintang laut, lalu mengobrol dengan lima anak lain!', 'wira'],
        ['Wonderful! She finally came out of her shell.', 'Hebat! Akhirnya dia tidak malu-malu lagi.'],
      ] },
      quiz('come out of your shell', 'Become less shy', 'Open an oyster', 'Leave your house early', 'A shy person who starts talking to others "comes out of their shell".'),
    ],
  },
  {
    id: 'm53', title: 'Go with the flow', meaning: 'to relax and accept what happens', meaningId: 'santai dan mengikuti keadaan',
    example: "I don't have a plan today. I'll just go with the flow.", zone: 'seaworld', level: 'A2', requires: ['m50'], xp: 80, coins: 15, words: ['jellyfish', 'flow', 'plan', 'photographer'],
    steps: [
      { type: 'talk', npc: 'pandu', obj: 'Talk to the photographer in the Jellyfish Gallery', lines: [
        ['Oh no, my plan is ruined! I wanted a photo of every jellyfish in ten minutes.', 'Aduh, rencanaku berantakan! Aku ingin memotret semua ubur-ubur dalam sepuluh menit.'],
        ['But they never stay in one place!', 'Tapi mereka tidak pernah diam!'],
        ['Look at them, Pandu. They just go with the flow.', 'Lihat mereka, Pandu. Mereka hanya mengikuti arus.', 'wira'],
      ] },
      { type: 'tank', act: 'photo', tanks: ['moonjelly', 'lionsmane', 'bluejelly'], obj: 'Photograph the 3 kinds of jellyfish for Pandu' },
      { type: 'choice', npc: 'pandu', obj: 'Show Pandu your photos', intro: [['These photos are perfect! How did you do it?', 'Foto-foto ini sempurna! Bagaimana caranya?']],
        q: ['Did you follow them around the tank?', 'Apa kamu mengejar mereka mengelilingi akuarium?'], options: [
          { t: "No, I didn't. I waited, and they came to me.", ok: true, r: ['You waited... I should go with the flow, too!', 'Kamu menunggu... Aku juga harus lebih santai!'] },
          { t: "No, I didn't followed them.", r: ['After "didn\'t", use the base verb: "I didn\'t FOLLOW them".', 'Setelah "didn\'t", pakai kata kerja dasar: "I didn\'t FOLLOW them".'] },
          { t: 'No, I not follow them.', r: ['For the past, say "I DIDN\'T follow them".', 'Untuk masa lampau: "I DIDN\'T follow them".'] },
        ], gives: { id: 'p_jellyphoto', label: 'For: the shop owner.\nShe wears a YELLOW apron.\nGIFT SHOP — next to the EXIT stairs.', labelId: 'Untuk: pemilik toko. Dia memakai celemek KUNING. TOKO SUVENIR — di sebelah tangga KELUAR.' } },
      { type: 'deliver', parcel: 'p_jellyphoto', target: 'gina', thanks: [['Jellyfish photos! I will sell them as postcards.', 'Foto ubur-ubur! Akan kujual sebagai kartu pos.']] },
      quiz('go with the flow', 'Relax and accept what happens', 'Swim very fast', 'Follow the leader', 'Jellyfish go with the flow, and so do relaxed people.'),
    ],
  },
  {
    id: 'm54', title: 'Packed like sardines', meaning: 'very crowded', meaningId: 'penuh sesak, berdesakan',
    example: 'The bus was full. We were packed like sardines.', zone: 'seaworld', level: 'A2', requires: ['m50'], xp: 80, coins: 15, item: 'shoes_seaworld', words: ['crowded', 'school of fish', 'ticket', 'empty'],
    steps: [
      { type: 'talk', npc: 'marina', obj: 'Talk to Marina in the Welcome Lobby', lines: [
        ['Three school buses arrived together this morning. The lobby was packed like sardines!', 'Tiga bus sekolah datang bersamaan pagi ini. Lobi penuh sesak!'],
        ['Just like the fish behind you. The children dropped their entrance tickets everywhere.', 'Persis seperti ikan di belakangmu. Anak-anak menjatuhkan tiket masuk di mana-mana.'],
      ] },
      { type: 'tank', act: 'check', tanks: ['sardine'], obj: 'Look at the sardines in the lobby' },
      { type: 'collect', what: 'lost tickets', one: 'a lost ticket', color: '#ffd166', size: [0.6, 0.04, 0.3], lift: 0.8, obj: 'Find 4 lost tickets: lobby, reef, river room, jellyfish gallery', items: [at('lobby', 4, -3), at('reef', -5, -4), at('rivers', 3, -2), at('jelly', 0, 0)] },
      { type: 'choice', npc: 'marina', obj: 'Bring the tickets to Marina', intro: [['All four tickets! You have sharp eyes.', 'Keempat tiketnya! Matamu jeli.']],
        q: ['How many people were there this morning?', 'Ada berapa orang tadi pagi?'], options: [
          { t: 'There were too many people. It was very crowded.', ok: true, r: ['Exactly! Tomorrow each bus will come at a different time.', 'Tepat! Besok tiap bus akan datang di waktu berbeda.'] },
          { t: 'There was too much people.', r: ['People can be counted: "There WERE too MANY people".', 'Orang bisa dihitung: "There WERE too MANY people".'] },
          { t: 'There is many people yesterday.', r: ['Use the past: "There WERE many people".', 'Pakai bentuk lampau: "There WERE many people".'] },
        ] },
      quiz('packed like sardines', 'Very crowded', 'Ready to travel', 'Full after eating fish', 'Sardines are pressed together in a can, just like people on a full bus.'),
    ],
  },
  {
    id: 'm55', title: 'A big fish in a small pond', meaning: 'an important person in a small place', meaningId: 'orang penting di lingkungan yang kecil',
    example: 'At my old school, I was a big fish in a small pond.', zone: 'seaworld', level: 'B1', requires: ['m51'], xp: 90, coins: 15, words: ['pond', 'river', 'champion', 'compete'],
    steps: [
      { type: 'talk', npc: 'farel', obj: 'Talk to Farel in the River Giants room', lines: [
        ['I am the best swimmer in my village. Nobody can beat me!', 'Aku perenang terbaik di desaku. Tidak ada yang bisa mengalahkanku!'],
        ['But next week I will compete in the big city. Maybe I am just a big fish in a small pond.', 'Tapi minggu depan aku bertanding di kota besar. Mungkin aku cuma hebat di tempat kecil.'],
      ] },
      { type: 'tank', act: 'feed', tanks: ['arapaima', 'piranha', 'axolotl'], obj: 'Feed the river animals with Farel: arapaima, piranhas, axolotls' },
      { type: 'choice', npc: 'farel', obj: 'Encourage Farel', intro: [['The arapaima was small once, too. Then it moved to a bigger river and grew.', 'Arapaima juga pernah kecil. Lalu ia pindah ke sungai yang lebih besar dan tumbuh.']],
        q: ['Do you think I should go to the city?', 'Menurutmu aku harus pergi ke kota?'], options: [
          { t: 'Yes. If you never try, you will never know.', ok: true, r: ['You are right. I will train every morning!', 'Kamu benar. Aku akan berlatih setiap pagi!'] },
          { t: 'Yes. If you will never try, you never know.', r: ['After "if", use the present: "If you NEVER TRY, you WILL never know".', 'Setelah "if", pakai bentuk sekarang: "If you NEVER TRY, you WILL never know".'] },
          { t: 'No. You will lose.', r: ['Ouch! Try to encourage him.', 'Aduh! Coba beri dia semangat.'] },
        ], gives: { id: 'p_form', label: 'For: the DIVER.\nShe has a RED headband and a BLACK suit.\nOCEAN HALL — in front of the biggest glass.', labelId: 'Untuk: PENYELAM. Dia memakai ikat kepala MERAH dan baju HITAM. AULA SAMUDRA — di depan kaca terbesar.' } },
      { type: 'deliver', parcel: 'p_form', target: 'nala', thanks: [
        ["Farel's competition form! I was the champion once. I will train him.", 'Formulir lomba Farel! Dulu aku juaranya. Aku akan melatihnya.'],
      ] },
      quiz('a big fish in a small pond', 'An important person in a small place', 'A fish that is too fat', 'A rich fisherman', 'In a bigger place, that person may not be so special.'),
    ],
  },
  {
    id: 'm56', title: 'Something fishy', meaning: 'something strange or suspicious', meaningId: 'sesuatu yang mencurigakan',
    example: 'The door was open. Something fishy was going on.', zone: 'seaworld', level: 'B1', requires: ['m52'], xp: 100, coins: 15, item: 'hat_diver', words: ['suspicious', 'clue', 'octopus', 'escape'],
    steps: [
      { type: 'talk', npc: 'badu', obj: 'Talk to the security guard in the Deep Sea room', lines: [
        ['Every night, somebody steals the crabs from the Touch Pool. There is something fishy going on!', 'Setiap malam ada yang mencuri kepiting dari Kolam Sentuh. Ada yang mencurigakan!'],
        ['The doors are locked. The cameras see nobody. Please look for clues.', 'Pintunya terkunci. Kamera tidak melihat siapa pun. Tolong cari petunjuk.'],
      ] },
      { type: 'collect', what: 'wet clues', one: 'a wet clue', color: '#7fd8c4', size: [0.5, 0.08, 0.5], lift: 0.6, obj: 'Find 3 wet clues: touch pool, octopus cave, deep sea', items: [at('touch', 2, 0), at('octopus', 4, 0), at('deep', 4, 1)] },
      { type: 'listen', from: 'Pak Badu', spot: 'sea_octopus', obj: "Listen to Pak Badu's voice note and find the thief",
        note: 'Wira, I looked at the clues. They are small, round, and wet. The thief has no bones, so it can go through a tiny hole. It is very clever. It has eight arms and three hearts. Go to its cave and look at its tank!',
        noteId: 'Wira, aku sudah melihat petunjuknya. Bentuknya kecil, bulat, dan basah. Pencurinya tidak bertulang, jadi bisa melewati lubang kecil. Dia sangat cerdas. Dia punya delapan lengan dan tiga jantung. Pergilah ke guanya dan lihat akuariumnya!',
        arrive: ['The octopus! And there are crab shells in its tank...', 'Guritanya! Dan ada cangkang kepiting di akuariumnya...'] },
      { type: 'choice', npc: 'badu', obj: 'Tell Pak Badu who the thief is', intro: [['Did you catch the thief?', 'Apa kamu menangkap pencurinya?']],
        q: ['Who stole the crabs?', 'Siapa yang mencuri kepitingnya?'], options: [
          { t: 'The octopus did! It climbed out of its tank at night.', ok: true, r: ['The octopus?! So the thief lives here! Ha ha!', 'Gurita?! Jadi pencurinya tinggal di sini! Ha ha!'] },
          { t: 'The octopus did! It climb out yesterday.', r: ['Use the past form: "It CLIMBED out".', 'Pakai bentuk lampau: "It CLIMBED out".'] },
          { t: 'The octopus was stole the crabs.', r: ['Say "The octopus STOLE the crabs".', 'Katakan "The octopus STOLE the crabs".'] },
        ], after: [['I will put a heavy lid on that tank tonight.', 'Malam ini akan kupasang tutup yang berat di akuarium itu.']] },
      quiz('something fishy', 'Something strange or suspicious', 'Something that tastes like fish', 'A new kind of fish', 'If something is "fishy", you feel that something is not right.'),
    ],
  },
  {
    id: 'm57', title: 'The tip of the iceberg', meaning: 'a small part of a much bigger problem', meaningId: 'puncak gunung es: bagian kecil dari masalah besar',
    example: 'These two mistakes are only the tip of the iceberg.', zone: 'seaworld', level: 'B1', requires: ['m53'], xp: 110, coins: 15, item: 'jacket_diver', words: ['plastic', 'pollution', 'ocean', 'protect'],
    steps: [
      { type: 'talk', npc: 'samudra', obj: 'Talk to Dr. Samudra in the Marine Lab', lines: [
        ['Look at this baby turtle, Wira. It ate a plastic bag.', 'Lihat tukik ini, Wira. Ia memakan kantong plastik.'],
        ['That is terrible! Will it get better?', 'Kasihan sekali! Apa dia akan sembuh?', 'wira'],
        ['Yes, but one turtle is only the tip of the iceberg. There is plastic everywhere, even in here!', 'Ya, tapi satu penyu hanyalah puncak gunung es. Plastik ada di mana-mana, bahkan di sini!'],
      ] },
      { type: 'collect', what: 'plastic trash', one: 'a piece of plastic', color: '#e63946', size: [0.35, 0.6, 0.35], lift: 0.7, obj: 'Pick up 5 pieces of plastic: turtle bay, gift shop, ocean hall, glass dome, seahorse garden', items: [at('turtle', -3, -1), at('shop', 0, -2), at('ocean', 6, -4), at('dome', 9, 3), at('seahorse', -5, 2)] },
      { type: 'tank', act: 'feed', tanks: ['babyturtle', 'turtle'], obj: 'Feed the baby turtles and the big sea turtles' },
      { type: 'choice', npc: 'samudra', obj: 'Go back to Dr. Samudra', intro: [['Thank you. The turtles are eating well.', 'Terima kasih. Penyu-penyunya makan dengan lahap.']],
        q: ['What can people do to protect the ocean?', 'Apa yang bisa dilakukan orang untuk melindungi laut?'], options: [
          { t: 'We should use less plastic and clean the beaches.', ok: true, r: ['Exactly. Small actions can solve big problems.', 'Tepat. Tindakan kecil bisa menyelesaikan masalah besar.'] },
          { t: 'We should use fewer plastic.', r: ['Plastic cannot be counted: "LESS plastic".', 'Plastik tidak bisa dihitung: "LESS plastic".'] },
          { t: 'We should using less plastic.', r: ['After "should", use the base verb: "should USE".', 'Setelah "should", pakai kata kerja dasar: "should USE".'] },
        ] },
      quiz('the tip of the iceberg', 'A small part of a much bigger problem', 'The coldest place in the sea', 'The best part of a trip', 'Most of an iceberg is hidden under the water, like a big problem.'),
    ],
  },
  {
    id: 'm58', title: 'Plenty more fish in the sea', meaning: 'there are many other chances or people', meaningId: 'masih banyak kesempatan atau orang lain',
    example: "You didn't get the job? There are plenty more fish in the sea.", zone: 'seaworld', level: 'B1', requires: ['m55'], xp: 110, coins: 15, words: ['plenty', 'chance', 'apply', 'disappointed'],
    steps: [
      { type: 'talk', npc: 'gina', obj: 'Talk to Gina in the Gift Shop', lines: [
        ['I wanted to be a dolphin trainer, but they said no.', 'Aku ingin menjadi pelatih lumba-lumba, tapi aku ditolak.'],
        ['I am so disappointed, Wira.', 'Aku kecewa sekali, Wira.'],
        ["I'm sorry, Gina. But there are plenty more fish in the sea!", 'Aku ikut sedih, Gina. Tapi masih banyak kesempatan lain!', 'wira'],
      ] },
      { type: 'listen', from: 'Nala', spot: 'sea_lab', obj: "Listen to Nala's voice note and find the job for Gina",
        note: 'Hi, this is Nala. I know a new job for Gina! It is not in the ocean hall and not in the lobby. The room is bright and clean, next to the gift shop. Somebody there takes care of baby turtles and small sharks. Ask for the form there.',
        noteId: 'Hai, ini Nala. Aku tahu pekerjaan baru untuk Gina! Bukan di aula samudra dan bukan di lobi. Ruangannya terang dan bersih, di sebelah toko suvenir. Di sana ada yang merawat tukik dan hiu kecil. Mintalah formulirnya di sana.',
        arrive: ['Baby turtles and small sharks... It is the Marine Lab!', 'Tukik dan hiu kecil... Ini Laboratorium Laut!'] },
      { type: 'pickup', npc: 'samudra', obj: 'Ask Dr. Samudra for the job form', lines: [
        ['Yes, I need a helper for the baby animals. Gina would be perfect!', 'Ya, aku butuh asisten untuk bayi-bayi hewan. Gina pasti cocok!'],
        ['Please tell her to apply today.', 'Tolong beri tahu dia untuk melamar hari ini.'],
      ], parcel: { id: 'p_job', label: 'For: a person who loves animals\nand wears a YELLOW apron.\nShe sells postcards.', labelId: 'Untuk: orang yang menyayangi hewan dan memakai celemek KUNING. Dia menjual kartu pos.' } },
      { type: 'deliver', parcel: 'p_job', target: 'gina', thanks: [
        ['A job with baby turtles? That is even better!', 'Pekerjaan merawat tukik? Itu malah lebih bagus!'],
        ['You were right. There really are plenty more fish in the sea!', 'Kamu benar. Memang masih banyak kesempatan lain!'],
      ] },
      quiz('plenty more fish in the sea', 'There are many other chances or people', 'The fishermen are lazy', 'Fish is cheap today', 'We say it to comfort somebody who has lost a chance.'),
    ],
  },
  {
    id: 'm59', title: 'In deep water', meaning: 'in serious trouble', meaningId: 'berada dalam masalah besar',
    example: 'He lost the money, and now he is in deep water.', zone: 'seaworld', level: 'B1', requires: ['m56'], xp: 120, coins: 15, item: 'bag_diver', words: ['oxygen', 'trouble', 'diver', 'repair'],
    steps: [
      { type: 'talk', npc: 'nala', obj: 'Talk to Nala, the diver in the Ocean Hall', lines: [
        ['We are in deep water, Wira! The air pumps stopped ten minutes ago.', 'Kita dalam masalah besar, Wira! Pompa udaranya berhenti sepuluh menit lalu.'],
        ['Without oxygen, the fish cannot breathe. Check the tanks in the dark room first!', 'Tanpa oksigen, ikan tidak bisa bernapas. Periksa dulu akuarium di ruangan gelap!'],
      ] },
      { type: 'tank', act: 'check', tanks: ['anglerfish', 'lanternfish', 'squid'], obj: 'Check the 3 tanks in the Deep Sea room' },
      { type: 'collect', what: 'pump parts', one: 'a pump part', color: '#ff9f1c', size: [0.5, 0.5, 0.5], lift: 0.7, obj: 'Find 4 pump parts: deep sea, octopus cave, turtle bay, marine lab', items: [at('deep', -5, 2), at('octopus', -2, 3), at('turtle', 4, 0), at('lab', 0, 0)] },
      { type: 'choice', npc: 'nala', obj: 'Take the pump parts to Nala', intro: [['You found every part! Quick, the fish are waiting.', 'Kamu menemukan semua bagiannya! Cepat, ikannya menunggu.']],
        q: ['Has the pump been broken for long?', 'Apa pompanya sudah lama rusak?'], options: [
          { t: 'Yes. It has been broken for twenty minutes.', ok: true, r: ['Then we must hurry... There! It works again!', 'Kalau begitu kita harus cepat... Nah! Sudah menyala lagi!'] },
          { t: 'Yes. It has been broken since twenty minutes.', r: ['Use "for" with a length of time: "FOR twenty minutes".', 'Pakai "for" untuk lamanya waktu: "FOR twenty minutes".'] },
          { t: 'Yes. It is broken for twenty minutes.', r: ['It started in the past and continues: "It HAS BEEN broken".', 'Mulai di masa lalu dan masih berlanjut: "It HAS BEEN broken".'] },
        ], after: [['Look, the bubbles are back! You saved the whole aquarium.', 'Lihat, gelembungnya kembali! Kamu menyelamatkan seluruh akuarium.']] },
      quiz('in deep water', 'In serious trouble', 'Good at diving', 'Very thirsty', 'When you are "in deep water", you have a big problem.'),
    ],
  },
  {
    id: 'm60', title: 'The world is your oyster', meaning: 'you can do anything or go anywhere', meaningId: 'kamu bebas meraih apa pun yang kamu mau',
    example: 'You are young and smart. The world is your oyster!', zone: 'seaworld', level: 'B1', requires: ['m57', 'm58', 'm59'], xp: 160, coins: 20, item: 'jacket_seaworld', words: ['oyster', 'pearl', 'dream', 'future'],
    steps: [
      { type: 'pickup', npc: 'samudra', obj: 'Talk to Dr. Samudra in the Marine Lab', lines: [
        ['Wira, you know this place better than anyone now!', 'Wira, sekarang kamu mengenal tempat ini lebih baik daripada siapa pun!'],
        ['An oyster in the Touch Pool made a pearl for us. Take this empty box to Mas Tirta.', 'Seekor tiram di Kolam Sentuh membuat mutiara untuk kita. Bawa kotak kosong ini kepada Mas Tirta.'],
      ], parcel: { id: 'p_pearlbox', label: 'For: the keeper with a GREEN bucket hat.\nHe works at the TOUCH POOL.', labelId: 'Untuk: penjaga bertopi ember HIJAU. Dia bekerja di KOLAM SENTUH.' } },
      { type: 'deliver', parcel: 'p_pearlbox', target: 'tirta', thanks: [['The pearl box! But first, say thank you to our animals. Feed them one last time today.', 'Kotak mutiaranya! Tapi berterima kasihlah dulu pada hewan-hewan kita. Beri mereka makan sekali lagi hari ini.']] },
      { type: 'tank', act: 'feed', tanks: ['clownfish', 'seahorse', 'octopus', 'turtle', 'sharkpup'], obj: 'Feed 5 friends: clownfish, seahorses, octopus, turtles, bamboo sharks' },
      { type: 'choice', npc: 'tirta', obj: 'Return to Mas Tirta at the Touch Pool', intro: [['They all know you now. Here, the pearl is for you.', 'Mereka semua mengenalmu sekarang. Ini, mutiaranya untukmu.']],
        q: ['What would you like to be in the future?', 'Kamu ingin menjadi apa di masa depan?'], options: [
          { t: "I'd like to travel and learn about the ocean.", ok: true, r: ['Then go and do it. The world is your oyster!', 'Kalau begitu, lakukanlah. Dunia ini milikmu!'] },
          { t: "I'd like travelling the world.", r: ['After "I\'d like", use "to": "I\'d like TO TRAVEL".', 'Setelah "I\'d like", pakai "to": "I\'d like TO TRAVEL".'] },
          { t: 'I like to be yesterday.', r: ['The question is about the future. Try again.', 'Pertanyaannya tentang masa depan. Coba lagi.'] },
        ] },
      { type: 'ride', ride: 'aquarium', npc: 'samudra', obj: 'Leave Sea World by the exit stairs in the east', after: [
        ['The sun, the sea, the city... The world is my oyster!', 'Matahari, laut, kota... Dunia terbuka lebar untukku!', 'wira'],
      ] },
      quiz('the world is your oyster', 'You can do anything or go anywhere', 'You like to eat seafood', 'The sea is dangerous', 'Like an oyster with a pearl, the world is full of good chances for you.'),
    ],
  },
];
