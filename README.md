# Wirdan-Game — Multipemain · Cloudflare Workers + D1 SQLite + R2 (GitHub Auto-Deploy)

Game petualangan 3D bergaya sinematik untuk belajar bahasa Inggris (A1–B1). Tokoh utamanya **Wira**, kurir kota kecil.
Struktur proyek standar Cloudflare Workers + Static Assets + D1 SQLite + R2 yang siap di-deploy **100% lewat browser GitHub dan Cloudflare Dashboard** (tanpa PowerShell / CLI).

**Baru di versi ini**
- **Bentuk mobil & motor baru:** skutik, motor sport, roadster, jip, mobil kota, taksi, dan angkot dibentuk ulang dengan bodi berlekuk, velg, lampu, interior, dan mesin. Bagian bergeraknya terpisah dan benar-benar bergerak; lihat [Kendaraan & Perabot](#kendaraan--perabot).
- **Perabot high-poly:** sofa, kursi, meja, rak buku, ranjang, meja kafe berpayung, dan bangku taman. Letak dan tabrakannya tidak berubah.
- **Pegunungan Salju (baru):** arena besar di sebelah barat **Sekolah**, **Kebun Binatang**, dan **Taman Bunga**, masuk lewat tiga gerbang biru *SNOWY MOUNTAINS*. Gunung setinggi ±100 m, hutan pinus bersalju, sungai lebar, danau luas dengan pulau di tengahnya, dua jembatan melengkung, dan desa dengan 14 bangunan. Ada **ski** 420 m, **gondola** ke puncak, **perahu kecil** ke pulau, binatang buas, 13 warga baru, dan 18 misi (m61–m78). Lihat [Pegunungan Salju](#pegunungan-salju).
- **Peta bisa digeser dan diperbesar:** seret untuk menggeser, cubit / roda tetikus / tombol ＋ － untuk memperbesar, ◎ kembali ke posisimu, ⛶ melihat seluruh peta.
- **Database:** strukturnya tetap. Cukup jalankan `db/tambah_misi_m61_m78.sql` di Console D1 supaya nama misi baru tampil di laporan admin.
- **Harga disesuaikan:** Koki cilik, Pelukis kota, Santri rapi, dan Hari di pantai kini 850 koin, karena misi baru menambah 190 koin.
- **Gaya visual baru "Sinematik"** (bawaan), dirender ulang dengan 12 teknik; lihat [Gaya Sinematik](#gaya-sinematik). Gaya **Kartun** dan **Klasik** tetap ada di Pengaturan ⚙️ → Visual style. Misi, server, dan database tidak berubah.
- **Karakter lebih realistis:** Wira, Bu Sari, dan Pak Budi memakai model `.glb` buatan Blender (3 file, total ±1,6 MB) yang dimuat **setelah** game tampil. Warga lain memakai rig prosedural yang sambungannya sudah dihaluskan.
- **Wajah hidup:** berkedip, mulut bergerak saat bicara, dan tersenyum setelah menerima paket.
- **Kepala oval proporsional untuk semua karakter:** rahang, dagu pendek, hidung, dan bibir yang rata. Bentuknya ada di satu tabel, `src/engine/head.ts` (salin angkanya ke `HEAD` di `buat_karakter.py`).
- **Wira baru, mengikuti lembar desain premium:** rambut hitam berlapis per jumput dengan kilap helai, mata besar yang ramah, hoodie oranye dengan lipatan kain, jogger hitam, sneakers kuning bertali hitam, headphone putih, dan ransel arang beritsleting. Kulit, rambut, kain, karet, dan logam punya kilap masing-masing di gaya Sinematik.
- **Wira bisa joget:** 8 gaya (Goyang Santai, Hip-Hop, Robot, Shuffle, Floss, Disko, Ombak, Nusantara). Tekan **J** atau tombol joget; pemain lain ikut melihatnya.
- **Bayangan 3 pita + cahaya tepi**, garis tinta karakter terpisah dari bangunan, serta gerak lentur saat melompat, juga pada rambut dan ransel.
- **Baju warga berganti tiap hari**, sama untuk semua pemain. Pakaian yang menjadi petunjuk misi tidak pernah berubah.
- Database dan Worker tidak berubah: cukup timpa file di GitHub.
- **Jalan layang penyambung:** tiga jalan buntu di **Kampung Warga** (Canal Road, Main Street, Sea Road) dan dua jalan buntu di **Kebun Binatang & Taman Bunga** (Main Street, Sea Road) kini tersambung. Mobil, taksi, angkot, dan motor melewatinya dua arah.
- **Motor & mobil milik sendiri:** beli di **Lemari** (600–1.500 koin), lalu kemudikan dengan tombol 🚗 / **G**. Setelah dibeli, kendaraan diparkir di dekatmu dengan tanda 🚗. Pemain lain tidak bisa mengemudikannya, tetapi bisa kamu ajak menumpang (👥 / **H**): 1 orang di motor, 3 orang di mobil.
- **Gedung bisa dimasuki:** Kopi Corner, Tech Hub (7 lantai), City Bank, Grand Hotel, dan Co-working punya isi, tangga sampai atap, dan lift di dua gedung. Ada 5 misi baru di dalamnya (m40–m44).
- **Struktur database tidak berubah.** Cukup tambah 5 baris data misi: jalankan `db/tambah_misi_m40_m44.sql` di Console D1.
- **Sea World (baru):** akuarium bawah laut di bawah pelabuhan. Turun lewat tangga di ujung barat pelabuhan (dekat **Taman Bunga**), keluar lewat tangga di ujung timur (dekat **Kampung Warga**). Kaca besar menghadap laut dengan lumba-lumba, hiu, dan paus; 13 ruangan, 34 jenis hewan, 12 misi (m49–m60).
- **Trowongan Bawah Tanah:** arena yang gelap di bawah kota, masuk di sebelah **Stasiun** dan tembus ke samping **Museum**. Tiga aula besar yang seram (Aula Ritual, Balai Manekin, Aula Cermin), 10 ruangan misi, dan 3 ruangan rahasia berteka-teki, 10 jenis hantu, dan cahaya sebatang lilin. Ada 4 misi baru (m36–m39).
- **Admin** bisa memblokir / menghapus pemain dan membersihkan chat dari panel `/admin`.
- **Kostum lebih mahal:** gaya lengkap 850–1.400 koin dan baru bisa dibeli setelah semua misi tamat; item satuan 100–650 koin bisa dibeli kapan saja.
- **Pilih gaya saat login:** 4 gaya gratis dan 10 gaya terkunci yang dibuka dengan koin hasil misi.
- **Log admin** menampilkan email dan lokasi di kota pada setiap catatan; klik nama pemain untuk melihat biodatanya.

**Versi multipemain**
- Semua pemain berada di **satu kota yang sama** dan saling melihat bergerak secara langsung. Setiap pemain mendapat **misi berbeda** dari server.
- Pemain **mendaftar dengan akun Gmail**, lalu mengisi nama, alamat, dan umur.
- **Chat bebas** antar pemain dengan filter kata kurang pantas di server.
- **Panel admin** di `/admin`: biodata, lokasi pemain, misi terakhir, dan log aktivitas.

![Gaya sinematik](docs/gaya-sinematik.jpg)

![Kendaraan PBR dan perabot high-poly](docs/kendaraan-perabot.jpg)

![Jalan layang, kendaraan, dan gedung](docs/kendaraan-gedung.jpg)

![Pegunungan Salju](docs/pegunungan-salju.jpg)

![Sea World bawah laut](docs/sea-world.jpg)

![Trowongan bawah tanah](docs/trowongan.jpg)

![Mode kartun](docs/mode-kartun.jpg)

![Karakter anime](docs/karakter-anime.jpg)

![Lembar karakter Wira, dirender dari model game](docs/wira-lembar.jpg)

## Struktur Folder
- `wrangler.toml` — Konfigurasi Worker, Static Assets (`./dist` hasil build), D1 Binding (`DB`), dan R2 Binding (`BUCKET`)
- `package.json` — Perintah build (`npm run build`) dan dependensi (Three.js, Vite, TypeScript, Tailwind, Wrangler)
- `worker/src/index.ts` — Backend API: akun, progres, admin, R2 · `auth.ts` + `firebase.ts` (login) · `filter.ts` (filter kata)
- `worker/src/world.ts` — Server dunia bersama (Durable Object + WebSocket): gerakan, chat, pembagian misi, log
- `src/net/`, `src/game/remotes.ts`, `src/ui/chat.ts`, `src/ui/login.ts` — Sisi multipemain di browser
- `admin.html`, `src/admin/` — Panel admin
- `src/` — Kode game (`main.ts`, mesin 3D, mode kartun, karakter anime, lalu lintas `game/traffic.ts`, Taman Ria `world/funfair.ts`, Kebun Binatang `world/zoo.ts`, Taman Bunga & danau `world/garden.ts`, kereta gantung `world/cablecar.ts`, trowongan `world/tunnelMap.ts` (denah) + `world/tunnel.ts` (bangunan) + `world/halls.ts` (tiga aula besar) + `game/underground.ts` (lilin, pintu, kejutan) + `game/ghosts.ts` (hantu), kendaraan pemain `game/driving.ts` + `game/data/vehicles.ts`, jalan layang `world/flyover.ts` + `world/viaduct.ts`, isi gedung `world/officeMap.ts` (denah) + `world/interiors.ts` (bangunan), 60 misi, 95 NPC, HUD)
- `src/engine/character.ts` + `shapes.ts` (rig prosedural), `models.ts` (pemuat `.glb`), `faces.ts` (wajah), `motion.ts` (gerak lentur), `src/game/wardrobe.ts` (baju harian)
- `src/assets/models/*.glb` + `dev/blender/buat_karakter.py` — Model tokoh dan skrip Blender pembuatnya
- `dev/lembar.html` — Lembar karakter Wira dari model game (depan, wajah, samping, belakang, lari): `npm run dev` lalu buka `/dev/lembar.html`. Tambahkan `?bag=bag_brown&hat=hat_cap_yellow` untuk mencoba barang
- `dev/showcase.html` — Prototipe interaktif karakter (tidak ikut build). Jadikan satu file: `npx vite build -c dev/vite.showcase.ts`
- `index.html`, `vite.config.ts`, `tsconfig.json` — Halaman utama dan konfigurasi build game
- `db/schema_dan_seed_d1.sql` — 9 tabel + 2 view SQLite + data 78 misi idiom
- `db/tambah_misi_m40_m44.sql` — Untuk database yang sudah berjalan: hanya menambah 5 baris data misi baru
- `db/tambah_misi_m45_m48.sql` — Sama, untuk 4 misi rahasia trowongan (m45–m48)
- `db/tambah_misi_m49_m60.sql` — Sama, untuk 12 misi Sea World (m49–m60)
- `db/tambah_misi_m61_m78.sql` — Sama, untuk 18 misi Pegunungan Salju (m61–m78)
- `docs/` — Gambar pratinjau

## Kendaraan & Perabot

| Teknik | Berkas |
| --- | --- |
| PBR kendaraan (logam, kekasaran, pernis, pantulan langit) dan **Fresnel rim** | `src/engine/pbr.ts`: tabel `FINISH`, kekuatan cahaya tepi `pbr.uRim` |
| Bentuk bodi, pipa, roda, dan simpul bergerak | `src/world/vehicleShapes.ts` |
| Model tiap kendaraan dan geraknya (`animateVehicle`) | `src/world/vehicles.ts` |
| Perabot **high-poly** | `src/world/furniture.ts` |
| Pergantian versi halus / ringkas menurut jarak | `src/world/lod.ts` |
| **ACES** tone mapping | Sinematik: seluruh gambar, di `src/engine/cinepass.ts`. Kartun, Klasik, dan gambar di Lemari: hanya pada kendaraan, di `src/engine/pbr.ts` |

Bagian yang bergerak: roda (sesuai jarak tempuh), roda depan & setang / setir, garpu depan dan lengan ayun, bodi yang memantul dan mengangguk saat gas/rem, pintu saat naik dan turun, standar motor, jarum spidometer, lampu rem, dan sein. Diuji di `worker/test/rig.test.ts`.

## Pegunungan Salju

- **Berkas:** denah, tinggi tanah, dan panah misi di `src/world/snowMap.ts` (tanpa Three.js, diuji `worker/test/snow.test.ts`); bentuk 3D di `src/world/snow.ts`; ski di `src/game/ski.ts`; binatang buas di `src/game/predators.ts`; misi di `src/game/data/snowMissions.ts`; peta geser di `src/ui/mapView.ts`.
- **Ski:** naik gondola di ujung selatan danau, lalu tekan tombol bicara di gerbang *SKI START*. Kiri/kanan = belok, atas = merunduk (cepat), bawah = rem, Spasi = lompat. Ada 16 gawang bendera. Pemain lain melihat papan skimu.
- **Gondola & perahu:** memakai jadwal jam, jadi semua pemain melihatnya di tempat yang sama.
- **Binatang buas:** 5 serigala, 3 beruang, dan 3 harimau putih (albino). Mereka mengejar pemain yang terlihat dan mencakar (5 hati di kiri atas). Lempar **bola salju** dengan tombol bicara, atau lari ke api unggun, desa, atau perkemahan. Hati pulih sendiri. Bila habis, pemain terbangun di klinik desa; misi dan koin tidak hilang. Setiap pemain melihat binatangnya sendiri, jadi tidak ada beban tambahan di server.
- **Kendaraan** tidak bisa masuk; ia menunggu di luar gerbang.

## Gaya Sinematik
| # | Teknik | Wujudnya di game | Kode |
|---|---|---|---|
| 1 | Skeletal animation | Lapisan gerak di atas klip rangka: bernapas, kepala menoleh ke lawan bicara, kaki menapak di anak tangga | `src/engine/rig.ts` |
| 2 | Texture mapping | 16 bahan (bata, paving, kayu, kain, rumput, dan lain-lain) dipilih dari warna palet | `src/engine/surfaces.ts` |
| 3 | Normal mapping | Relief tiap bahan dan kilap mengikuti arah matahari | `src/engine/cine.ts` |
| 4 | Sky dome | Kubah langit berawan yang bergerak | `src/world/environment.ts` |
| 5 | Camera projection | Lukisan gunung diproyeksikan ke tiga lapis relief di cakrawala | `src/world/matte.ts` |
| 6 | Parallax | Paving dan bata punya kedalaman; jendela memperlihatkan ruangan di baliknya | `src/engine/cine.ts` |
| 7 | Alpha cutout | Daun, bunga, dan rumpun rumput | `src/world/foliage.ts` |
| 8 | Sprite animation | Percikan air mancur, debu langkah, kupu-kupu, daun gugur (8 bingkai) | `src/world/sprites.ts` |
| 9 | Light baking | Cahaya langit dan pantulan warna dihitung sekali, disimpan di `cahaya.webp` | `dev/bake.ts` |
| 10 | Shadow mapping | Bayangan matahari 4096 px (HIGH) atau 1024 px (LOW) | `src/main.ts` |
| 11 | Planar reflections | Kanal, danau, dan laut memantulkan kota | `src/engine/reflection.ts` |
| 12 | Depth of field | Latar kabur halus saat bermain, lebih kuat saat berbicara; bisa dimatikan di Pengaturan | `src/engine/cinepass.ts` |

**Grafis LOW** mematikan parallax permukaan dan bayangan sudut (SSAO), serta mengurangi rumput, resolusi tekstur, dan pantulan. Bila masih berat, pilih gaya **Klasik**.

| Yang diubah | Tempatnya |
|---|---|
| Bahan untuk warna tertentu, ukuran, relief, kilap | `SURFACES` dan `LOOKS` di `src/engine/surfaces.ts` |
| Terang matahari, cahaya langit, kabut | blok `if (cineOn)` di `applyQuality`, `src/main.ts` |
| Terang gambar dan kekuatan kabur | `film.exposure` dan `film.blur` di `drawCine`, `src/main.ts` |
| Gambar tekstur | `python3 dev/tekstur/buat_tekstur.py` (perlu numpy, scipy, pillow) |

**Setelah mengubah bentuk kota**, hitung ulang cahaya dan letak rumput: `node dev/bake.mjs` (perlu Playwright dan Chromium). Tanpa langkah ini, bangunan baru tetap tampil, tetapi cahaya di sekitarnya masih memakai denah lama.

## Mengubah Tampilan Karakter
| Yang diubah | Tempatnya |
|---|---|
| Warna & batas pita bayangan | `RAMPS` di `src/engine/materials.ts` |
| Tebal garis luar / garis dalam karakter | `uCharLine` / `uInner` di `src/engine/comic.ts` |
| Kekuatan gerak lentur | `BodyMotion.amount` di `src/engine/motion.ts` |
| Pilihan warna baju, siapa yang boleh berganti | `src/game/wardrobe.ts` |
| Gaya joget (tambah nama barunya ke `ANIMS` di `src/net/protocol.ts`) | `DANCES` di `src/engine/dance.ts` |
| Bentuk Wira, Bu Sari, Pak Budi | `dev/blender/buat_karakter.py`, atau ganti file `.glb`-nya |

**Memakai model sendiri (Blender / VRoid):** simpan sebagai `src/assets/models/wira.glb`, tinggi ±1,85 m menghadap depan. Game memerlukan nama tulang `hips spine head hair bag armL/R foreL/R handL/R thighL/R shinL/R` dan nama material `face_eyes`, `face_mouth` (UV wajah), `top`, `bottom`, `shoes`, `trim` (ikut warna Lemari). Ekspor VRoid memakai nama lain, jadi tulang dan materialnya harus diganti nama dulu di Blender. Tekstur gambar tidak dibaca; warnanya diambil dari *Base Color* material. Bila file salah atau gagal dimuat, game otomatis memakai rig prosedural.

## Cara Deploy lewat Browser (Tanpa PowerShell)
1. **Buat D1 Database:** Cloudflare Dashboard → **Storage & Databases → D1 SQL Database → Create** (nama: `wirdan-db`). Salin **Database ID** (UUID). Buka tab **Console**, tempel seluruh isi `db/schema_dan_seed_d1.sql`, klik **Execute**.
2. **Buat R2 Bucket (opsional):** Cloudflare Dashboard → **Storage & Databases → R2 Object Storage → Create bucket** (nama: `wirdan-assets`). Jika R2 belum diaktifkan di akun Anda dan tidak ingin memakainya, hapus blok `[[r2_buckets]]` (3 baris) di `wrangler.toml` pada Langkah 4. Game tetap berjalan tanpa R2.
3. **Upload ke GitHub:** Ekstrak ZIP ini, lalu drag & drop seluruh isi folder (`wrangler.toml`, `package.json`, `package-lock.json`, `index.html`, `admin.html`, `vite.config.ts`, `tsconfig.json`, `src/`, `public/`, `worker/`, `db/`, `docs/`, `README.md`, `.gitignore`) ke repository GitHub baru lewat menu **Add file → Upload files** → **Commit changes**.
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

**Memperbarui dari versi lama:** timpa semua file di GitHub (tetap isi `database_id` milik Anda), jalankan ulang seluruh isi `db/schema_dan_seed_d1.sql` di Console D1 (data lama tidak terhapus), lalu lakukan langkah 6–8. Pemain lama yang mendaftar dari browser yang sama akan membawa progresnya. Pemain yang terakhir berada di bekas area stasiun lama akan mulai lagi di alun-alun; progres dan koinnya tetap.

Setiap kali Anda mengubah file di GitHub (misalnya menambah misi di `src/game/data/missions.ts`), Cloudflare akan **build dan deploy ulang secara otomatis**.

## Cara Bermain
| Aksi | PC (default) | HP |
|---|---|---|
| Jalan | Panah ↑ ↓ ← → | joystick (separuh kiri layar) |
| Putar kamera kiri / kanan (160° saat berjalan, bebas 360° saat diam) | **A / D** | seret separuh kanan layar |
| Lihat depan Wira (wajah & pakaian) | **V** | — |
| Kamera turun / naik | **S / E** | seret separuh kanan layar |
| Bicara / ambil paket / naik-turun wahana | **F** / Enter | tombol tangan |
| Lari | Shift | tombol lari |
| Lompat | Spasi | tombol panah atas |
| Joget (tekan lagi = gaya berikutnya, jalan = berhenti) | **J** | tombol joget, lalu pilih gaya |
| Zoom | scroll mouse | — |
| Naik / turun kendaraan | G (atau F di dekat kendaraan) | tombol 🚗 / ✋ |
| Ajak pemain di dekatmu menumpang (saat mengemudi) | H | tombol 👥 |
| Jawab ajakan menumpang | Y = naik, X = tidak | tombol di layar |
| Mengemudi | panah atas = gas, bawah = rem/mundur, kiri/kanan = belok, Shift = ngebut, Spasi = klakson | joystick, tombol lari = ngebut, tombol lompat = klakson |
| Checklist / Lemari / Notebook / Peta | Q / B / N / M | tombol ikon di kanan |
| Chat | **T**, lalu Enter untuk mengirim | tombol 💬 Chat |
| Daftar pemain online | tombol 👥 | tombol 👥 |

Skema lama (**WASD** = jalan, **E** = bicara, kamera bebas 360° dengan mouse) bisa dipilih di **⚙️ → Keyboard · Kontrol**.

- **11 area:** Pusat Kota (Daily Life), Pelabuhan (Travel & Directions), Taman Bukit (Nature & Idioms), Distrik Kafe & Kantor (Work & Social), **Kampung Warga** (gang sempit, warung, pos ronda, musala, teras atas bertangga), **Taman Ria** di sudut timur laut, serta di sisi barat **Sekolah** (gedung sekolah, tiang bendera, kantin, lapangan sepak bola & basket — masuk dari Taman Bukit atau Kebun Binatang), **Kebun Binatang** (ujung barat Main Street), dan **Taman Bunga** (ujung barat Sea Road). **Stasiun Kereta Gantung** ada di sudut barat laut Pusat Kota.
- **Kebun Binatang:** gajah, jerapah, singa, orangutan, pinguin, dan komodo berjalan di kandangnya masing-masing. Ada jalan tembus ke Sekolah dan Taman Bunga.
- **Taman Bunga & danau:** hamparan bunga, rumah kaca, kincir angin, dan danau dengan pulau kecil. **Tiga perahu angsa** berkeliling pulau; tunggu perahu singgah di dermaga (paling lama ±10 detik), lalu tekan **F**. Satu putaran 50 detik.
- **Kereta gantung:** dua gondola bolak-balik antara stasiun Pusat Kota dan **stasiun mini di Taman Ria**, bisa dinaiki dari kedua ujung dengan **F**. Perjalanan 36 detik; gondola berikutnya datang paling lama ±36 detik (hitung mundur tampil di layar). Selama perahu/gondola berjalan pemain tidak bisa turun. Jadwalnya memakai jam perangkat, jadi pemain lain melihat gondola di tempat yang sama selama jam perangkatnya tepat. Atur waktu di `CABLE` (`src/world/cablecar.ts`) dan `BOAT` (`src/world/garden.ts`).
- **Sea World:** tangga sungguhan, tanpa layar gelap: cahaya kota berubah perlahan menjadi cahaya laut. Dari lobi ada dua jalur: deretan selatan (Terumbu Karang, Aula Samudra dengan kaca besar dan Kubah Kaca, Teluk Penyu, Toko Suvenir) dan deretan utara (Raksasa Sungai, Ubur-ubur, Kuda Laut, Laut Dalam, Gurita, Kolam Sentuh, Laboratorium).
  - Dekati akuarium lalu tekan tombol bicara untuk membaca kartu hewannya (Inggris + Indonesia). Dalam misi, tombol yang sama dipakai untuk memotret, memberi makan, memeriksa, atau menyentuh.
  - Denah, pintu, akuarium: `src/world/seaMap.ts`. Bangunan: `src/world/seaworld.ts`. Model & gerak hewan: `src/world/seaLife.ts`. Suasana: `src/game/seaworld.ts`. Teks hewan: `src/game/data/fish.ts`. Misi: `src/game/data/seaMissions.ts`.
- **Trowongan Bawah Tanah:** berjalan saja ke dalam gerbang batu di sebelah stasiun (dijaga Pak Wiryo) atau di samping museum. Tiga aula besar (±46–52 × 34 m) berderet dari gerbang ke gerbang, dan semua ruangan misi terbuka langsung ke aula. Tidak ada jalan buntu, dan panah misi mengitari benda besar.
  - **Aula Ritual:** altar dengan kitab melayang di atas lingkaran merah yang berdenyut, dikelilingi sepuluh sosok berjubah, tungku api, dan batu bersimbol.
  - **Balai Manekin:** 26 patung dan manekin tua di atas podium, plus satu patung raksasa. Kepalanya hampir diam saat dilihat, lalu menoleh ke pemain begitu lepas dari pandangan.
  - **Aula Cermin:** 31 cermin tinggi berbingkai emas kusam dengan pantulan sungguhan (lebih ringan di grafis LOW). Sesekali siluet hantu berjalan dari cermin ke cermin atau di balik kabut tipis; siluet ini tidak mengejar.
  - Letak benda di `src/world/tunnelMap.ts`, bentuk dan geraknya di `src/world/halls.ts` (warna kabut dan cahaya: `MOOD`).
  - **Lilin** habis dalam ±2¾ menit. Dekati tempat lilin untuk menyalakannya penuh lagi. Lilin yang habis hanya meredup, tidak pernah gelap total.
  - **Ruang aman** (hantu tidak bisa masuk): Perpustakaan Tua, Ruang Musik, Ruang Lilin, ruangan rahasia, dan ruang di kedua gerbang. Ruang lain: Penjara, Klinik, Ruang Makam, Ruang Sumur, Ruang Kelas, Depo Kereta, Aula Patung.
  - **10 jenis hantu, semuanya hanya mengejar** (tanpa jumpscare): Pocong, Kuntilanak, Tuyul, Genderuwo, Suster Ngesot, Muka Rata, Banaspati, Jelangkung, Buto Ijo, dan Tengkorak. Semuanya kalah cepat dari lari. Bila tertangkap, lilin meredup dan hantunya menghilang; pemain tetap di tempat, dan koin serta progres tidak berkurang. Kecepatan dan jumlahnya di `SPEC` (`src/game/ghosts.ts`).
  - **3 ruangan rahasia:** Ruang Kerja Rahasia (di balik Perpustakaan), Brankas Tersembunyi (di balik Ruang Makam), dan Kamar Penjaga Malam (di balik Ruang Lilin). Pintu batunya terbuka setelah teka-teki di misi m45–m47 terpecahkan: menginjak batu bergambar sesuai puisi, kunci empat angka, dan menyalakan enam lilin.
  - **Musik seram:** orkestra horor (senar bergetar, paduan suara, brass, timpani, biola solo) menggantikan musik kota selama di trowongan; selo cepat dan genderang jantung menguat saat hantu mendekat. Ikut mati dengan tombol musik. Berkasnya di `src/assets/`, dibuat oleh `dev/musik_trowongan.py`.
  - Hantu berjalan di perangkat masing-masing, jadi tiap pemain melihat hantu yang berbeda. Pemain lain di trowongan tetap terlihat.
  - Peta (**M**) di bawah tanah hanya menggambar bagian yang sudah dilewati.
- **Taman Ria (wahana bisa dinaiki):** Bianglala, Komidi Putar, Ayunan Terbang — dekati papan wahana lalu tekan **F** untuk naik/turun; **Perosotan** (naik tangga, luncuran otomatis) dan **Trampolin** (memantul tinggi). Masuk lewat gerbang dari Distrik Kantor atau dari gang utara Kampung Warga.
- **Sungai hutan:** ujung barat kanal berbelok ke utara masuk ke hutan Taman Bukit lalu mengalir ke gorong-gorong; ada jembatan kayu dari hutan ke gerbang Sekolah. Sekolah dan hutan dibatasi dinding; Kebun Binatang & Taman Bunga dipagari besi dengan gerbang di Main Street & Sea Road. Sekolah punya parkiran mobil/motor serta meja-kursi (berpayung).
- **Bundaran air mancur** di tengah kota menyambung Main Street dan Harbor Road.
- **Lalu lintas:** mobil, taksi, angkot, dan motor berjalan di lajur kiri & memutari bundaran searah jarum jam. Jika Wira menghalangi, kendaraan berhenti dan membunyikan klakson dengan marah ("Hey! Watch out!", "Look both ways!").
- **Jalan layang** di atas kanal: naik dari ujung barat Canal Road, berbelok di timur Balai Kota, lalu turun ke **Hall Road** yang menyambung ke Park Road. Mobil dan motor melewatinya dua arah. Jalur pejalan kaki di sampingnya bisa dimasuki dari kedua ujung atau lewat dua tangga di Canal Road (papan **SKYWALK**). Ukuran dan rutenya di `src/world/flyover.ts`, jumlah kendaraannya di `src/game/traffic.ts`.
- **Jalan layang Kampung Warga:** tiga tanjakan dari sebelah timur East Street bertemu di simpang tiga di atas gang utama kampung. **Jalan layang Kebun Binatang–Taman Bunga:** melengkung dari Main Street ke Sea Road melewati atas kandang dan tepi danau. Rute dan ukurannya di `src/world/viaduct.ts`.
- **Mengemudi:** kendaraan muncul saat tombol 🚗 / **G** ditekan di tempat yang cukup lapang, dan tetap terparkir di layar pemiliknya setelah turun. Kendaraan tidak bisa masuk gedung atau trowongan. Harga dan kecepatannya di `src/game/data/vehicles.ts`.
- **Gedung kantor:** masuk lewat pintu yang terbuka; tangga ada di dinding belakang, lift (Tech Hub & Grand Hotel) di samping. Kotak area di layar menampilkan nama gedung dan lantai, dan kompas memberi tahu **naik** atau **turun** bila tujuan ada di lantai lain.
- **Jembatan penyeberangan** di atas Main Street dengan tangga di kedua ujung — Wira bisa naik, menyeberang, dan turun.
- **78 misi idiom:** antar paket dengan membaca label, pilih jawaban dialog, kuis makna idiom, misi dengar (suara), koleksi barang, naik wahana.
- **Misi Kampung Warga (m17–m20):** *Home sweet home* (antar hadiah ke tetangga baru di teras atas), *Lend a hand* (cari 3 kemeja yang terbang dari jemuran), *Hit the sack* (minta kunci Mbah Darmo ke cucunya), *Many hands make light work* (kerja bakti: kumpulkan 4 kantong sampah lalu ikuti pesan suara ke tandon air).
- **Misi Sekolah (m25):** *Practice makes perfect* (minta izin masuk ruang guru, antar soal latihan, cari 3 bola, beri saran dengan "should/must").
- **Misi Stasiun (m26, m35):** *Better late than never* (antar dompet penumpang; dengarkan pengumuman untuk menemukan peron yang benar; menyebut jam "a quarter past four"), *The sky's the limit* (naik kereta gantung mengantar surat ke operator stasiun mini, lalu naik lagi untuk kembali).
- **Misi Kebun Binatang (m27–m30):** *Hold your horses* (cari 3 keranjang daun, "taller than"), *Monkey business* (cari barang Bimo yang diambil orangutan), *The elephant in the room* (pesan suara, membicarakan masalah dengan sopan), *The lion's share* (membagi makanan, "the most").
- **Misi Taman Bunga (m31–m34):** *Fresh as a daisy* (buket untuk Oma Ros), *Rock the boat* (naik perahu angsa, mendamaikan Pak Jaka & Kirana), *Nip it in the bud* (cabut 4 gulma, pesan suara ke kincir angin), *Turn over a new leaf* (benih untuk Tegar).
- **Misi Trowongan (m36–m39, terbuka setelah m26):** *Get cold feet* (antar korek api ke Galih yang bersembunyi), *Jump out of your skin* (cari 4 buku catatan di ruangan berhantu), *A skeleton in the closet* (dengarkan pesan suara untuk menemukan ruang Noni Clara, bawa buku hariannya ke museum), *Light at the end of the tunnel* (3 lentera emas, lalu menyeberangi seluruh trowongan).
- **Misi Sea World (m49–m60, terbuka setelah m1, mulai dari Pak Bahar di gerbang barat):** *Dive right in*, *A fish out of water*, *Have a whale of a time*, *Come out of your shell*, *Go with the flow*, *Packed like sardines*, *A big fish in a small pond*, *Something fishy*, *The tip of the iceberg*, *Plenty more fish in the sea*, *In deep water*, *The world is your oyster*.
- **Misi rahasia trowongan (m45–m48, terbuka setelah m38):** *Read between the lines*, *Crack the code*, *Shed light on*, *Get to the bottom of* — mencari emas curian wali kota lewat puisi, kunci angka, lilin, dan barang bukti. Hadiahnya XP dan kostum detektif.
- **Misi di dalam gedung (m40–m44, terbuka setelah m13):** *Get the ball rolling* (membuka kafe atap Kopi Corner), *Climb the corporate ladder* (antar surat ke lantai 4 Tech Hub, lalu naik sampai atap), *Safe and sound* (3 batang emas dan kunci brankas City Bank), *Think outside the box* (catatan tempel di Co-working), *On top of the world* (konser di atap Grand Hotel).
- **Misi Taman Ria (m21–m24):** *Have a blast* (beli tiket, naik komidi putar), *On cloud nine* (beli gulali untuk Sekar, naik bianglala bersama), *Butterflies in my stomach* (naik ayunan terbang untuk menyemangati Dika), *Jump for joy* (cari 3 balon Om Popo, meluncur di perosotan, memantul di trampolin). Langkah wahana hanya dihitung bila dinaiki **sampai selesai**.
- **Pilihan ganda = jawaban Wira:** setiap pilihan di dialog & kuis idiom tampil sebagai balon ucapan Wira. Setelah dipilih, Wira mengucapkannya (teks + suara + animasi bicara), lalu lawan bicara menanggapi — jawaban salah dikoreksi dan pemain bisa memilih lagi.
- **Hadiah:** XP, koin, kostum (jaket/topi/tas/sepatu), dan kosakata baru di **Notebook**.
- **Lemari (B):** setiap item tampil sebagai gambar 3D Wira yang memakainya (jaket, topi, tas dari belakang, sepatu dari dekat), plus pratinjau seluruh badan. Ketuk item terkunci untuk mencobanya di pratinjau sebelum membeli.
- **Gaya lengkap:** pilih di layar login, layar judul, atau Lemari. Gaya gratis langsung dipakai; gaya terkunci (750–1.400 koin) bisa dicoba dulu, lalu dibeli setelah **semua misi tamat**. Menamatkan semua misi menghasilkan sekitar 1.750 koin. Harga gaya = jumlah harga item yang belum dimiliki. Atur daftarnya di `src/game/data/styles.ts` dan harga item di `src/game/data/items.ts`.
- **Layar biru muda kosong (hanya tombol yang terlihat):** browser memutus kartu grafis. Game kini memulihkannya sendiri dan pindah ke grafis LOW; bila belum pulih dalam 4 detik, muncul tombol **Muat ulang**. Kodenya di `src/ui/gpuLost.ts`.
- **Penyeberangan:** zebra cross dengan lampu orang (letaknya di `src/world/crossings.ts`): hijau **WALK** saat lampu kendaraannya merah, merah **STOP** saat lampu kendaraannya hijau, dan hijau berkedip menjelang berganti. Di luar persimpangan, lampu kendaraan menjadi merah setelah pemain menunggu sebentar di ujung zebra. Kendaraan berhenti saat pemain menyeberang di zebra.
- **Menumpang:** server (`worker/src/world.ts`) membagi jok dan hanya menerima pemain yang diajak; tidak ada yang disimpan ke database.
- **Penunjuk arah:** panah, jarak, dan keterangan misi selalu tampil di setiap langkah. Petunjuk 5 koin hanya membuka nama penerima atau tempatnya.
- **Lampu lalu lintas:** semua perempatan dan pertigaan memakai lampu merah (`src/world/junctions.ts`, giliran nyala di `src/world/signalPlan.ts`). Tiap lengan jalan hijau bergantian; di bundaran, kendaraan yang sudah berputar didahulukan. Letak garis henti dan tiang per arah bisa diatur (`at`, `side`) supaya tidak menutup jembatan. Kendaraan pemain ikut dihitung, tetapi tidak ada denda bila menerobos.
- **Ikon aplikasi:** `public/icon-*.png` dan `public/manifest.webmanifest` (nama "Wirdan_Game"). Setelah mengganti gambar, naikkan angka `?v=` di manifest dan `index.html` supaya HP mengambil ikon baru.
- **Penjaga layar:** game memeriksa sendiri apakah dunia 3D tergambar. Bila tidak, grafis aman (Klasik + LOW) dinyalakan; bila tetap kosong, muncul panel berisi versi, kartu grafis, browser, dan pesan error untuk disalin. Kodenya di `src/ui/diag.ts`. Nomor versi tampil di layar judul.
- **Pengaturan ⚙️ → Visual style:** **Sinematik** (bawaan, paling berat), **Kartun** (garis tinta & warna pastel) atau **Klasik** (lebih ringan untuk HP lama).

## Multipemain
- **Satu server, misi berbeda:** pemain baru langsung mendapat salah satu dari 11 misi pembuka yang paling sedikit dikerjakan pemain lain yang sedang online. Setelah misi selesai, server memilihkan misi berikutnya dengan cara yang sama. Misi yang sudah setengah jalan tidak diganti, dan pemain tetap bebas memilih misi lain di Checklist. Bila pemain lebih banyak daripada misi yang terbuka, sebagian akan mendapat misi yang sama.
- **NPC, paket, dan barang misi milik masing-masing pemain**, jadi pemain tidak saling berebut.
- **Satu akun = satu permainan aktif.** Bila akun yang sama dibuka di perangkat lain, permainan di perangkat lama dihentikan.
- **Batas pemain:** `MAX_PLAYERS` di `wrangler.toml` (bawaan 60 pemain online). Posisi dikirim maksimal 5× per detik dan hanya saat bergerak, untuk menghemat kuota Cloudflare. Untuk satu kelas yang bermain berjam-jam setiap hari, pantau pemakaian di Dashboard; paket gratis punya batas harian.

### Filter chat
Pesan disaring **di server** sebelum dikirim ke pemain lain. Kata kasar diganti bintang, termasuk yang disamarkan (`4nj1ng`, `a n j i n g`, `anjiiing`). Kata wajar seperti *pantai*, *masuk*, atau *Tai Chi* tidak terkena. Tambah kata sendiri di `BLOCKED_WORDS` (`wrangler.toml`), atau ubah daftar di `worker/src/filter.ts`. Tidak ada filter kata yang sempurna, jadi admin tetap perlu memantau; teks asli pesan yang disensor terlihat di panel admin. Pengiriman dibatasi 5 pesan per 10 detik.

### Panel admin (`/admin`)
- **Pemain:** nama, email, umur, alamat, status online, lokasi di dalam kota, misi terakhir + langkahnya, level.
- **Peta** posisi pemain yang sedang online (diperbarui tiap 5 detik).
- **Log:** daftar, masuk, keluar, pindah area, misi dimulai/selesai, dan chat. Setiap catatan menampilkan email dan lokasi pemain di dalam kota. Klik satu pemain (di tabel atau di log) untuk melihat biodata, lokasi sekarang/terakhir (★ di peta), dan log miliknya saja. Lokasi yang dimaksud adalah lokasi **di dalam game**, bukan GPS.
- **Bersihkan log:** tombol 🧹 menghapus log yang sedang ditampilkan — semua pemain atau satu pemain yang dipilih, semua jenis atau satu jenis — seluruhnya atau hanya yang lebih lama dari 7/30/90 hari. Jumlahnya ditampilkan dulu sebelum dihapus. Log yang dihapus tidak bisa dikembalikan; akun, biodata, koin, dan progres misi tidak berubah.

- **Blokir:** pemain langsung dikeluarkan dan tidak bisa login sampai blokir dibuka. Datanya tetap ada. Tandanya disimpan di tabel `sessions` (`token_hash` = `blokir:…`), jadi struktur database tidak berubah; jangan mengosongkan tabel itu secara manual karena semua blokir ikut terbuka.
- **Hapus:** menghapus permanen biodata, progres, log, chat, dan cadangan save pemain. Tanpa mencentang *Blokir juga*, orang itu masih bisa mendaftar lagi sebagai pemain baru. Akun admin tidak bisa diblokir atau dihapus.
- **🧹 Bersihkan chat:** mengosongkan kotak chat di layar semua pemain, dan bila dicentang juga catatan chat di log.

### Data pribadi
Game menyimpan nama, email, alamat, umur, lokasi di dalam game, misi, dan chat. Pemain lain hanya melihat **nama**, posisi, misi, dan chat; email, alamat, dan umur hanya terlihat admin. Formulir meminta persetujuan, termasuk izin orang tua/wali untuk pemain di bawah 18 tahun. Data disimpan sampai Anda menghapusnya. Contoh di Console D1:
```sql
-- hapus log yang lebih lama dari 90 hari (sama dengan tombol Bersihkan log di panel admin)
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
| `missions` | Daftar 78 misi (idiom, zona, level CEFR) |
| `accounts` | Biodata: email Google, alamat, umur, waktu daftar |
| `sessions` | Sesi login (hanya hash token) dan tanda akun yang diblokir |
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
| `POST /api/account/delete` | **Login** — pemain menghapus akunnya sendiri |
| `/privasi` · `/hapus-akun` · `/.well-known/assetlinks.json` | Halaman & verifikasi untuk Play Store (lihat `PLAYSTORE.md`) |
| `GET /api/ws` | **Login** — WebSocket dunia bersama |
| `GET /api/progress` · `PUT /api/progress` | **Login** — ambil / simpan progres (dipakai otomatis oleh game) |
| `GET /api/leaderboard?limit=20` | **Login** — papan peringkat |
| `GET /r2/<kunci>` | Unduh file dari R2 |
| `GET /api/admin/players` · `/live` · `/logs?player=&type=&before=` | **Admin** — data untuk panel admin |
| `DELETE /api/admin/logs?upto=&player=&type=&days=` · `GET /api/admin/logs/count` | **Admin** — bersihkan log / hitung dulu yang akan dihapus |
| `DELETE /api/admin/players/:id?block=1` · `POST /api/admin/players/:id/block` | **Admin** — hapus / blokir pemain |
| `GET /api/admin/blocked` · `DELETE /api/admin/blocked?sub=` | **Admin** — daftar akun diblokir / buka blokir |
| `GET /api/admin/chat` · `DELETE /api/admin/chat?log=1` | **Admin** — jumlah chat tersimpan / bersihkan chat |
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
- **Layar penuh:** game masuk layar penuh pada ketukan pertama (browser melarangnya sebelum ada sentuhan) dan saat tombol main ditekan. Bisa dimatikan di **Settings → Full screen**. iPhone tidak mendukungnya di browser: pakai **Bagikan → Tambah ke Layar Utama** (`public/manifest.webmanifest`). Kodenya di `src/ui/fullscreen.ts`.
- **Satwa:** burung di atas kota dan dermaga, ikan koi di danau, dua kawanan lumba-lumba, dan seekor hiu ada di `src/world/wildlife.ts`; gerakan hewan kebun binatang ada di `src/world/zoo.ts`. Jumlah, jalur, dan kecepatannya bisa diubah di `flocks`, `schools`, `PODS`, dan `SHARK`. Semua mengikuti jam, jadi setiap pemain melihat hal yang sama dan server tidak terbebani.
- **Laut dan lengkungan dunia:** laut mengelilingi seluruh kota dan melengkung tanpa batas jarak (`uCurvature` di `src/engine/materials.ts`). Makin tinggi pemain, makin landai lengkungannya (`baseCurve` di `src/main.ts`) supaya laut tetap terlihat dari kereta gantung. Tepi daratan dibatasi tembok laut (`seaWall` di `src/world/city.ts`).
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
