-- Wirdan-Game · skema + data awal Cloudflare D1 (SQLite)
-- Tempel SELURUH isi file ini di Cloudflare Dashboard → D1 → wirdan-db → Console → Execute.
-- Aman dijalankan ulang (IF NOT EXISTS / INSERT OR REPLACE).



-- Pemain (id dibuat di browser: crypto.randomUUID)
CREATE TABLE IF NOT EXISTS players (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL DEFAULT 'Wira',
  created_at  INTEGER NOT NULL,
  last_seen   INTEGER NOT NULL
);

-- Snapshot save lengkap (JSON SaveState) + kolom ringkas untuk query
CREATE TABLE IF NOT EXISTS progress (
  player_id      TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  data           TEXT    NOT NULL,
  xp             INTEGER NOT NULL DEFAULT 0,
  level          INTEGER NOT NULL DEFAULT 1,
  coins          INTEGER NOT NULL DEFAULT 0,
  missions_done  INTEGER NOT NULL DEFAULT 0,
  words_count    INTEGER NOT NULL DEFAULT 0,
  deliveries     INTEGER NOT NULL DEFAULT 0,
  correct        INTEGER NOT NULL DEFAULT 0,
  wrong          INTEGER NOT NULL DEFAULT 0,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_progress_xp ON progress(xp DESC);

-- Riwayat misi selesai (satu baris per pemain per misi)
CREATE TABLE IF NOT EXISTS mission_log (
  player_id     TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  mission_id    TEXT NOT NULL,
  mistakes      INTEGER NOT NULL DEFAULT 0,
  completed_at  INTEGER NOT NULL,
  PRIMARY KEY (player_id, mission_id)
);
CREATE INDEX IF NOT EXISTS idx_mission_log_mission ON mission_log(mission_id);

-- Kosakata yang sudah dibuka pemain (Notebook)
CREATE TABLE IF NOT EXISTS vocab_progress (
  player_id   TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  word        TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, word)
);

-- Daftar misi (referensi untuk laporan guru)
CREATE TABLE IF NOT EXISTS missions (
  id     TEXT PRIMARY KEY,
  idiom  TEXT NOT NULL,
  zone   TEXT NOT NULL,
  cefr   TEXT NOT NULL
);

-- Papan peringkat
CREATE VIEW IF NOT EXISTS leaderboard AS
  SELECT p.id, p.name, g.xp, g.level, g.missions_done, g.words_count, g.updated_at
  FROM progress g JOIN players p ON p.id = g.player_id
  ORDER BY g.xp DESC;

-- Statistik per misi (berapa pemain menyelesaikan, rata-rata kesalahan)
CREATE VIEW IF NOT EXISTS mission_stats AS
  SELECT m.id, m.idiom, m.zone, m.cefr,
         COUNT(l.player_id)          AS completions,
         ROUND(AVG(l.mistakes), 2)   AS avg_mistakes
  FROM missions m LEFT JOIN mission_log l ON l.mission_id = m.id
  GROUP BY m.id;

-- Data referensi misi (sinkron dengan src/game/data/missions.ts)
INSERT OR REPLACE INTO missions (id, idiom, zone, cefr) VALUES
 ('m1','Hit the road','downtown','A1'),
 ('m2','A piece of cake','downtown','A1'),
 ('m3','Under the weather','downtown','A1'),
 ('m4','Keep an eye on','downtown','A2'),
 ('m5','Missed the boat','harbor','A2'),
 ('m6','Learn the ropes','harbor','A2'),
 ('m7','Smooth sailing','harbor','A2'),
 ('m8','All hands on deck','harbor','B1'),
 ('m9','Once in a blue moon','park','A2'),
 ('m10','Beat around the bush','park','B1'),
 ('m11','Stop and smell the roses','park','B1'),
 ('m12','Every cloud has a silver lining','park','B1'),
 ('m13','Spill the beans','office','A2'),
 ('m14','Break a leg','office','B1'),
 ('m15','Call it a day','office','B1'),
 ('m16','Go the extra mile','downtown','B1'),
 ('m17','Home sweet home','kampung','A1'),
 ('m18','Lend a hand','kampung','A2'),
 ('m19','Hit the sack','kampung','A2'),
 ('m20','Many hands make light work','kampung','B1'),
 ('m21','Have a blast','funfair','A1'),
 ('m22','On cloud nine','funfair','A2'),
 ('m23','Butterflies in my stomach','funfair','A2'),
 ('m24','Jump for joy','funfair','B1'),
 ('m25','Practice makes perfect','school','A2'),
 ('m26','Better late than never','station','B1'),
 ('m27','Hold your horses','zoo','A2'),
 ('m28','Monkey business','zoo','A2'),
 ('m29','The elephant in the room','zoo','B1'),
 ('m30','The lion''s share','zoo','B1'),
 ('m31','Fresh as a daisy','garden','A1'),
 ('m32','Rock the boat','garden','B1'),
 ('m33','Nip it in the bud','garden','B1'),
 ('m34','Turn over a new leaf','garden','A2'),
 ('m35','The sky''s the limit','station','A2'),
 ('m36','Get cold feet','tunnel','A2'),
 ('m37','Jump out of your skin','tunnel','A2'),
 ('m38','A skeleton in the closet','tunnel','B1'),
 ('m39','Light at the end of the tunnel','tunnel','B1'),
 ('m40','Get the ball rolling','office','A2'),
 ('m41','Climb the corporate ladder','office','B1'),
 ('m42','Safe and sound','office','A2'),
 ('m43','Think outside the box','office','B1'),
 ('m44','On top of the world','office','B1'),
 ('m45','Read between the lines','tunnel','B1'),
 ('m46','Crack the code','tunnel','B1'),
 ('m47','Shed light on','tunnel','B1'),
 ('m48','Get to the bottom of','tunnel','B1'),
 ('m49','Dive right in','seaworld','A2'),
 ('m50','A fish out of water','seaworld','A2'),
 ('m51','Have a whale of a time','seaworld','A2'),
 ('m52','Come out of your shell','seaworld','A2'),
 ('m53','Go with the flow','seaworld','A2'),
 ('m54','Packed like sardines','seaworld','A2'),
 ('m55','A big fish in a small pond','seaworld','B1'),
 ('m56','Something fishy','seaworld','B1'),
 ('m57','The tip of the iceberg','seaworld','B1'),
 ('m58','Plenty more fish in the sea','seaworld','B1'),
 ('m59','In deep water','seaworld','B1'),
 ('m60','The world is your oyster','seaworld','B1'),
 ('m61','Break the ice','snow','A2'),
 ('m62','Leave someone out in the cold','snow','A2'),
 ('m63','It''s all downhill from here','snow','A2'),
 ('m64','Cry wolf','snow','A2'),
 ('m65','Snowed under','snow','A2'),
 ('m66','Bear with me','snow','A2'),
 ('m67','In the same boat','snow','A2'),
 ('m68','Make a mountain out of a molehill','snow','A2'),
 ('m69','Cross that bridge when you come to it','snow','B1'),
 ('m70','Out of the woods','snow','B1'),
 ('m71','Can''t see the forest for the trees','snow','B1'),
 ('m72','Pure as the driven snow','snow','B1'),
 ('m73','A wolf in sheep''s clothing','snow','B1'),
 ('m74','Have a tiger by the tail','snow','B1'),
 ('m75','Skating on thin ice','snow','B1'),
 ('m76','A snowball effect','snow','B1'),
 ('m77','Chill out','snow','A2'),
 ('m78','Move mountains','snow','B1');


-- ================= MULTIPEMAIN: akun, sesi, dan pemantauan admin =================

-- Biodata pemain terdaftar (satu akun Google = satu pemain)
CREATE TABLE IF NOT EXISTS accounts (
  player_id   TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  google_sub  TEXT NOT NULL UNIQUE,
  email       TEXT NOT NULL,
  address     TEXT NOT NULL,
  age         INTEGER NOT NULL,
  consent_at  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

-- Sesi login (hanya hash token yang disimpan)
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  google_sub  TEXT NOT NULL,
  email       TEXT NOT NULL,
  expires_at  INTEGER NOT NULL
);

-- Lokasi terakhir & misi terakhir tiap pemain
CREATE TABLE IF NOT EXISTS player_status (
  player_id      TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  zone           TEXT NOT NULL,
  x              REAL NOT NULL,
  z              REAL NOT NULL,
  seen_at        INTEGER NOT NULL,
  mission_id     TEXT,
  mission_step   INTEGER,
  mission_state  TEXT,
  mission_at     INTEGER
);

-- Log aktivitas: daftar, masuk, keluar, pindah, misi_mulai, misi_selesai, chat
-- original = teks chat asli sebelum disensor (hanya bila ada kata yang disensor)
CREATE TABLE IF NOT EXISTS activity_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id  TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  at         INTEGER NOT NULL,
  type       TEXT NOT NULL,
  detail     TEXT,
  original   TEXT,
  zone       TEXT,
  x          REAL,
  z          REAL
);
CREATE INDEX IF NOT EXISTS idx_activity_player ON activity_log(player_id, id);
