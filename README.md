# Wirdan-Game — Multipemain · Cloudflare Workers + D1 SQLite + R2 (GitHub Auto-Deploy)

Game petualangan 3D bergaya kartun untuk belajar bahasa Inggris (A1–B1). Tokoh utamanya **Wira**, kurir kota kecil.
Struktur proyek standar Cloudflare Workers + Static Assets + D1 SQLite + R2 yang siap di-deploy **100% lewat browser GitHub dan Cloudflare Dashboard** (tanpa PowerShell / CLI).

**Baru di versi multipemain**
- Semua pemain berada di **satu kota yang sama** dan saling melihat bergerak secara langsung. Setiap pemain mendapat **misi berbeda** dari server.
- Pemain **mendaftar dengan akun Gmail**, lalu mengisi nama, alamat, dan umur.
- **Chat bebas** antar pemain dengan filter kata kurang pantas di server.
- **Panel admin** di `/admin`: biodata, lokasi pemain, misi terakhir, dan log aktivitas.

![Mode kartun](docs/mode-kartun.jpg)

![Karakter anime](docs/karakter-anime.jpg)

![Desain Wira](docs/wira-desain.png)

## Struktur Folder
- `wrangler.toml` — Konfigurasi Worker, Static Assets (`./dist` hasil build), D1 Binding (`DB`), dan R2 Binding (`BUCKET`)
- `package.json` — Perintah build (`npm run build`) dan dependensi (Three.js, Vite, TypeScript, Tailwind, Wrangler)
- `worker/src/index.ts` — Backend API: akun, progres, admin, R2 · `auth.ts` + `firebase.ts` (login) · `filter.ts` (filter kata)
- `worker/src/world.ts` — Server dunia bersama (Durable Object + WebSocket): gerakan, chat, pembagian misi, log
- `src/net/`, `src/game/remotes.ts`, `src/ui/chat.ts`, `src/ui/login.ts` — Sisi multipemain di browser
- `admin.html`, `src/admin/` — Panel admin
- `src/` — Kode game (`main.ts`, mesin 3D, mode kartun, karakter anime, lalu lintas `game/traffic.ts`, Taman Ria `world/funfair.ts`, 26 misi, 57 NPC, HUD)
- `dev/showcase.html` — Halaman pratinjau karakter untuk developer (tidak ikut build)
- `index.html`, `vite.config.ts`, `tsconfig.json` — Halaman utama dan konfigurasi build game
- `db/schema_dan_seed_d1.sql` — 9 tabel + 2 view SQLite + data 26 misi idiom
- `docs/` — Gambar pratinjau

## Cara Deploy lewat Browser (Tanpa PowerShell)
1. **Buat D1 Database:** Cloudflare Dashboard → **Storage & Databases → D1 SQL Database → Create** (nama: `wirdan-db`). Salin **Database ID** (UUID). Buka tab **Console**, tempel seluruh isi `db/schema_dan_seed_d1.sql`, klik **Execute**.
2. **Buat R2 Bucket (opsional):** Cloudflare Dashboard → **Storage & Databases → R2 Object Storage → Create bucket** (nama: `wirdan-assets`). Jika R2 belum diaktifkan di akun Anda dan tidak ingin memakainya, hapus blok `[[r2_buckets]]` (3 baris) di `wrangler.toml` pada Langkah 4. Game tetap berjalan tanpa R2.
3. **Upload ke GitHub:** Ekstrak ZIP ini, lalu drag & drop seluruh isi folder (`wrangler.toml`, `package.json`, `package-lock.json`, `index.html`, `admin.html`, `vite.config.ts`, `tsconfig.json`, `src/`, `worker/`, `db/`, `docs/`, `README.md`, `.gitignore`) ke repository GitHub baru lewat menu **Add file → Upload files** → **Commit changes**.
4. **Isi `database_id` di GitHub:** Klik file `wrangler.toml` di GitHub → klik ikon pensil (Edit) → ganti `GANTI_DENGAN_DATABASE_ID_D1_ANDA` dengan Database ID dari Langkah 1 → klik **Commit changes**.
5. **Hubungkan ke Cloudflare Workers:** Cloudflare Dashboard → **Compute (Workers) → Create → Import a repository** → pilih repo GitHub Anda → isi **Build command** dengan `npm run build` → pastikan **Deploy command** adalah `npx wrangler deploy` → klik **Create and deploy**.
6. **Aktifkan login Google lewat Firebase (wajib, gratis, tanpa kartu kredit):**
   1. Buka [Firebase Console](https://console.firebase.google.com/) → **Create a project** → beri nama (mis. `wirdan-game`). Google Analytics boleh dimatikan.
   2. Buka **Authentication → Get started → Sign-in method** → pilih **Google** → **Enable** → pilih *support email* → **Save**. Metode lain tidak perlu diaktifkan.
   3. Buka **Authentication → Settings → Authorized domains → Add domain** → isi `wirdan-game.<subdomain>.workers.dev` (tanpa `https://`).
   4. Buka **⚙️ Project settings → General → Your apps** → klik ikon web **`</>`** → beri nama → **Register app**. *Firebase Hosting* tidak perlu dicentang.
   5. Dari kode `firebaseConfig` yang muncul, salin `apiKey` ke `FIREBASE_API_KEY` dan `projectId` ke `FIREBASE_PROJECT_ID` di `wrangler.toml` lewat GitHub → **Commit changes**. Keduanya bukan rahasia; nilai lainnya tidak dipakai.
7. **Tentukan admin (wajib untuk panel admin):** Buka Worker `wirdan-game` → **Settings → Variables and Secrets → Add** → Type: **Secret**, Name: `ADMIN_EMAILS`, Value: email Google admin (beberapa email dipisah koma) → **Deploy**. Opsional: secret `ADMIN_TOKEN` untuk mengelola aset R2 / laporan lewat API.
8. **Verifikasi:** Buka `https://wirdan-game.<subdomain>.workers.dev/api/health` dan pastikan `"dbConnected": true`, `"googleLogin": true`, dan `"admins": true`. Lalu buka alamat game untuk bermain dan `/admin` untuk memantau.

**Memperbarui dari versi lama:** timpa semua file di GitHub (tetap isi `database_id` milik Anda), jalankan ulang seluruh isi `db/schema_dan_seed_d1.sql` di Console D1 (data lama tidak terhapus), lalu lakukan langkah 6–8. Pemain lama yang mendaftar dari browser yang sama akan membawa progresnya.

Setiap kali Anda mengubah file di GitHub (misalnya menambah misi di `src/game/data/missions.ts`), Cloudflare akan **build dan deploy ulang secara otomatis**.

## Cara Bermain
| Aksi | PC (default) | HP |
|---|---|---|
| Jalan | Panah ↑ ↓ ← → | joystick (separuh kiri layar) |
| Putar kamera kiri / kanan (160° saat berjalan, bebas 360° saat diam) | **A / D** | seret separuh kanan layar |
| Lihat depan Wira (wajah & pakaian) | **V** | tombol 📷 |
| Kamera turun / naik | **S / E** | seret separuh kanan layar |
| Bicara / ambil paket / naik-turun wahana | **F** / Enter | tombol tangan |
| Lari | Shift | tombol lari |
| Lompat | Spasi | tombol panah atas |
| Zoom | scroll mouse | — |
| Checklist / Lemari / Notebook / Peta | Q / B / N / M | tombol ikon di kanan |
| Chat | **T**, lalu Enter untuk mengirim | tombol 💬 Chat |
| Daftar pemain online | tombol 👥 | tombol 👥 |

Skema lama (**WASD** = jalan, **E** = bicara, kamera bebas 360° dengan mouse) bisa dipilih di **⚙️ → Keyboard · Kontrol**.

- **8 area:** Pusat Kota (Daily Life), Pelabuhan (Travel & Directions), Taman Bukit (Nature & Idioms), Distrik Kafe & Kantor (Work & Social), **Kampung Warga** (gang sempit, warung, pos ronda, musala, teras atas bertangga), **Taman Ria** di sudut timur laut, serta di sisi barat **Sekolah** (gedung sekolah, tiang bendera, kantin, lapangan sepak bola & basket — masuk dari Taman Bukit) dan **Stasiun Kereta** (gedung stasiun, 2 peron, papan jadwal, terowongan, dan 2 kereta yang datang & berangkat — masuk dari ujung barat Main Street / Sea Road).
- **Taman Ria (wahana bisa dinaiki):** Bianglala, Komidi Putar, Ayunan Terbang — dekati papan wahana lalu tekan **F** untuk naik/turun; **Perosotan** (naik tangga, luncuran otomatis) dan **Trampolin** (memantul tinggi). Masuk lewat gerbang dari Distrik Kantor atau dari gang utara Kampung Warga.
- **Sungai hutan:** ujung barat kanal berbelok ke utara masuk ke hutan Taman Bukit lalu mengalir ke gorong-gorong; ada jembatan kayu dari hutan ke gerbang Sekolah. Sekolah dan hutan dibatasi dinding; Stasiun dipagari besi dengan gerbang di Main Street & Sea Road. Stasiun & Sekolah punya parkiran mobil/motor serta meja-kursi (berpayung).
- **Bundaran air mancur** di tengah kota menyambung Main Street dan Harbor Road.
- **Lalu lintas:** mobil, taksi, angkot, dan motor berjalan di lajur kiri & memutari bundaran searah jarum jam. Jika Wira menghalangi, kendaraan berhenti dan membunyikan klakson dengan marah ("Hey! Watch out!", "Look both ways!").
- **Jembatan penyeberangan** di atas Main Street dengan tangga di kedua ujung — Wira bisa naik, menyeberang, dan turun.
- **26 misi idiom:** antar paket dengan membaca label, pilih jawaban dialog, kuis makna idiom, misi dengar (suara), koleksi barang, naik wahana.
- **Misi Kampung Warga (m17–m20):** *Home sweet home* (antar hadiah ke tetangga baru di teras atas), *Lend a hand* (cari 3 kemeja yang terbang dari jemuran), *Hit the sack* (minta kunci Mbah Darmo ke cucunya), *Many hands make light work* (kerja bakti: kumpulkan 4 kantong sampah lalu ikuti pesan suara ke tandon air).
- **Misi Sekolah (m25) & Stasiun (m26):** *Practice makes perfect* (minta izin masuk ruang guru, antar soal latihan, cari 3 bola, beri saran dengan "should/must"), *Better late than never* (antar dompet penumpang; dengarkan pengumuman stasiun untuk menemukan peron yang benar; menyebut jam "a quarter past four").
- **Misi Taman Ria (m21–m24):** *Have a blast* (beli tiket, naik komidi putar), *On cloud nine* (beli gulali untuk Sekar, naik bianglala bersama), *Butterflies in my stomach* (naik ayunan terbang untuk menyemangati Dika), *Jump for joy* (cari 3 balon Om Popo, meluncur di perosotan, memantul di trampolin). Langkah wahana hanya dihitung bila dinaiki **sampai selesai**.
- **Pilihan ganda = jawaban Wira:** setiap pilihan di dialog & kuis idiom tampil sebagai balon ucapan Wira. Setelah dipilih, Wira mengucapkannya (teks + suara + animasi bicara), lalu lawan bicara menanggapi — jawaban salah dikoreksi dan pemain bisa memilih lagi.
- **Hadiah:** XP, koin, kostum (jaket/topi/tas/sepatu), dan kosakata baru di **Notebook**.
- **Lemari (B):** setiap item tampil sebagai gambar 3D Wira yang memakainya (jaket, topi, tas dari belakang, sepatu dari dekat), plus pratinjau seluruh badan. Ketuk item terkunci untuk mencobanya di pratinjau sebelum membeli.
- **Pengaturan ⚙️ → Visual style:** **Kartun** (garis tinta & warna pastel) atau **Klasik** (lebih ringan untuk HP lama).

## Multipemain
- **Satu server, misi berbeda:** pemain baru langsung mendapat salah satu dari 9 misi pembuka yang paling sedikit dikerjakan pemain lain yang sedang online. Setelah misi selesai, server memilihkan misi berikutnya dengan cara yang sama. Misi yang sudah setengah jalan tidak diganti, dan pemain tetap bebas memilih misi lain di Checklist. Bila pemain lebih banyak daripada misi yang terbuka, sebagian akan mendapat misi yang sama.
- **NPC, paket, dan barang misi milik masing-masing pemain**, jadi pemain tidak saling berebut.
- **Satu akun = satu permainan aktif.** Bila akun yang sama dibuka di perangkat lain, permainan di perangkat lama dihentikan.
- **Batas pemain:** `MAX_PLAYERS` di `wrangler.toml` (bawaan 60 pemain online). Posisi dikirim maksimal 5× per detik dan hanya saat bergerak, untuk menghemat kuota Cloudflare. Untuk satu kelas yang bermain berjam-jam setiap hari, pantau pemakaian di Dashboard; paket gratis punya batas harian.

### Filter chat
Pesan disaring **di server** sebelum dikirim ke pemain lain. Kata kasar diganti bintang, termasuk yang disamarkan (`4nj1ng`, `a n j i n g`, `anjiiing`). Kata wajar seperti *pantai*, *masuk*, atau *Tai Chi* tidak terkena. Tambah kata sendiri di `BLOCKED_WORDS` (`wrangler.toml`), atau ubah daftar di `worker/src/filter.ts`. Tidak ada filter kata yang sempurna, jadi admin tetap perlu memantau; teks asli pesan yang disensor terlihat di panel admin. Pengiriman dibatasi 5 pesan per 10 detik.

### Panel admin (`/admin`)
- **Pemain:** nama, email, umur, alamat, status online, lokasi di dalam kota, misi terakhir + langkahnya, level.
- **Peta** posisi pemain yang sedang online (diperbarui tiap 5 detik).
- **Log:** daftar, masuk, keluar, pindah area, misi dimulai/selesai, dan chat. Klik satu pemain untuk melihat log miliknya saja.

### Data pribadi
Game menyimpan nama, email, alamat, umur, lokasi di dalam game, misi, dan chat. Pemain lain hanya melihat **nama**, posisi, misi, dan chat; email, alamat, dan umur hanya terlihat admin. Formulir meminta persetujuan, termasuk izin orang tua/wali untuk pemain di bawah 18 tahun. Data disimpan sampai Anda menghapusnya. Contoh di Console D1:
```sql
-- hapus log yang lebih lama dari 90 hari
DELETE FROM activity_log WHERE at < (unixepoch() - 90*86400) * 1000;
-- hapus seorang pemain beserta seluruh datanya
DELETE FROM players WHERE id = (SELECT player_id FROM accounts WHERE email = 'pemain@gmail.com');
```

## Database D1 (isi `db/schema_dan_seed_d1.sql`)
| Tabel / View | Isi |
|---|---|
| `players` | ID pemain, nama, waktu dibuat, terakhir aktif |
| `progress` | Save lengkap (JSON) + ringkasan: XP, level, koin, misi selesai, jumlah kata, pengantaran benar/salah |
| `mission_log` | Misi yang diselesaikan tiap pemain + jumlah kesalahan |
| `vocab_progress` | Kata yang sudah dibuka di Notebook |
| `missions` | Daftar 26 misi (idiom, zona, level CEFR) |
| `accounts` | Biodata: email Google, alamat, umur, waktu daftar |
| `sessions` | Sesi login (hanya hash token) |
| `player_status` | Lokasi & misi terakhir tiap pemain |
| `activity_log` | Log aktivitas & chat |
| `leaderboard` (view) | Peringkat XP |
| `mission_stats` (view) | Jumlah penyelesaian & rata-rata kesalahan per misi |

Data bisa dilihat langsung di Dashboard → **D1 → wirdan-db → Console**, contoh:
```sql
SELECT * FROM leaderboard LIMIT 20;
SELECT * FROM mission_stats;
```

## R2 Bucket `wirdan-assets`
| Folder | Isi |
|---|---|
| `models/` | Model 3D `.glb` (dari Blender) |
| `audio/` | Musik / suara `.ogg` / `.mp3` |
| `textures/` | Gambar & atlas warna |
| `saves/<id-pemain>/<tanggal>.json` | Cadangan save harian (otomatis, tidak bisa diakses publik) |

File bisa diunggah lewat Dashboard → **R2 → wirdan-assets → Upload** lalu diakses game di `/r2/<nama-file>`, misalnya `/r2/models/wira.glb`.

## Daftar API
| Alamat | Fungsi |
|---|---|
| `GET /api/health` | Cek status (`dbConnected`, `googleLogin`, `admins`, `r2Connected`) |
| `GET /api/me` · `POST /api/auth/google` · `POST /api/auth/logout` · `POST /api/register` | Login & biodata |
| `GET /api/ws` | **Login** — WebSocket dunia bersama |
| `GET /api/progress` · `PUT /api/progress` | **Login** — ambil / simpan progres (dipakai otomatis oleh game) |
| `GET /api/leaderboard?limit=20` | **Login** — papan peringkat |
| `GET /r2/<kunci>` | Unduh file dari R2 |
| `GET /api/admin/players` · `/live` · `/logs?player=&type=&before=` | **Admin** — data untuk panel admin |
| `GET /api/admin/report` | **Admin** — laporan guru: jumlah pemain, rata-rata XP, statistik per misi |
| `GET /api/admin/assets` · `PUT` / `DELETE /api/admin/assets/<kunci>` | **Admin** — kelola file R2 |
| `GET /api/admin/backups/:id` | **Admin** — daftar cadangan save seorang pemain |

Endpoint admin bisa dipakai setelah login dengan email di `ADMIN_EMAILS`, atau dengan header `Authorization: Bearer <ADMIN_TOKEN>`.

## Pemecahan Masalah
- **Build gagal di Cloudflare:** pastikan `package.json` dan `package-lock.json` ikut ter-upload dan **Build command** = `npm run build`.
- **“Login Google belum diatur”:** `FIREBASE_API_KEY` atau `FIREBASE_PROJECT_ID` masih kosong di `wrangler.toml`.
- **“Alamat game belum terdaftar”:** tambahkan alamat game di **Authorized domains** (Langkah 6.3).
- **“Login Google belum aktif”:** aktifkan Google di **Sign-in method** (Langkah 6.2).
- **Login gagal saat tautan dibuka dari WhatsApp / Instagram:** Google menolak login di browser bawaan aplikasi. Buka tautannya di Chrome atau Safari.
- **Akun sekolah ditolak:** tambahkan domainnya, misalnya `ALLOWED_EMAIL_DOMAINS = "gmail.com,belajar.id"`.
- **“Bukan admin” di `/admin`:** email yang dipakai login belum ada di secret `ADMIN_EMAILS`.
- **`dbConnected: false`:** `database_id` di `wrangler.toml` belum benar, atau isi `db/schema_dan_seed_d1.sql` belum dijalankan di Console D1.
- **Deploy gagal menyebut R2 / bucket:** buat bucket `wirdan-assets` (Langkah 2) atau hapus blok `[[r2_buckets]]` dari `wrangler.toml`.
- **Tanah / air tampak tembus di kejauhan:** sudah diperbaiki — lantai & jalan lebar dibagi per ±4 m agar ikut efek dunia melengkung.
- **Tidak bisa naik tangga:** jalan pelan ke arah tangga (panah ↑); tangga memakai bidang landai tak terlihat sehingga tidak perlu melompat.
- **Game berat di HP:** buka ⚙️ → Visual style → **Klasik**, dan Graphics → **LOW**.
- Pendaftaran dan multipemain memerlukan server Cloudflare. Tanpa server, game hanya bisa dimainkan sendiri lewat `npm run dev`.

## Untuk Developer (opsional, perlu Node.js 20+)
Bagian ini hanya untuk yang ingin mengubah kode di komputer sendiri; tidak diperlukan untuk deploy lewat browser.
```bash
npm install
npm run dev          # game saja, tanpa akun & multipemain: http://localhost:5173
cp .dev.vars.example .dev.vars   # login uji tanpa Google (hanya di localhost)
npm run db:local     # buat database D1 lokal (sekali saja)
npm run cf:dev       # game + server lengkap: http://localhost:8787
npm test             # uji filter kata & verifikasi login Google
```
Kode mode kartun ada di `src/engine/comic.ts`; data misi di `src/game/data/missions.ts`.
