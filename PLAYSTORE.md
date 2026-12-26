# Menerbitkan Wirdan-Game di Play Store

Aplikasi Android (folder `android/`) membuka alamat game lewat mesin Chrome (*Trusted Web Activity*). Perubahan game di GitHub langsung terlihat di aplikasi; AAB baru hanya diperlukan bila nama, ikon, atau alamat game berubah.

## 1. Perbarui situs game
1. Unggah semua file proyek ini ke GitHub. Di `wrangler.toml`, pertahankan `database_id`, `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, dan pengaturan lain milik Anda. Struktur database tidak berubah.
2. Isi `CONTACT_EMAIL` di `wrangler.toml`. Email ini tampil untuk umum.
3. Buka `/privasi` dan `/hapus-akun` di alamat game, lalu periksa isinya.

## 2. Buat file AAB
Isi `gameHost` di `android/gradle.properties`, lalu bangun dengan Android SDK 36 dan kunci upload (variabel `KEYSTORE_FILE` dan `KEYSTORE_PASSWORD`, alias `upload`): `gradle bundleRelease`.
`appId` tidak bisa diganti setelah terbit. **Simpan file kunci dan kata sandinya; jangan diunggah ke GitHub.**

## 3. Play Console
1. Daftar di https://play.google.com/console (biaya pendaftaran sekali bayar), lalu **Create app** → Game → Free.
2. Unggah AAB ke **Testing → Internal testing** dan pasang lewat tautan uji.
3. Buka halaman **App signing** (Play Console → pengaturan penandatanganan aplikasi), salin **SHA-256** dari *App signing key certificate* dan *Upload key certificate* ke `ANDROID_CERT_SHA256` di `wrangler.toml`, dipisah koma. Tanpa ini, bilah alamat tetap tampil di aplikasi.
4. Isi **App content**:
   - Privacy policy: `https://ALAMAT-GAME/privasi`
   - Account deletion URL: `https://ALAMAT-GAME/hapus-akun`
   - App access: beri akun uji, karena game wajib login
   - Data safety: nama, email, alamat, ID pengguna, umur (info pribadi lain), pesan dalam aplikasi, aktivitas aplikasi
   - Content rating: jawab bahwa pemain bisa saling chat
   - Target audience: lihat bagian 4
5. Akun pribadi baru biasanya wajib menjalankan **Closed testing** (12 penguji selama 14 hari berturut-turut) sebelum boleh rilis ke umum. Ikuti angka yang tampil di Play Console Anda.

## 4. Umur pemain dan alamat rumah
Game ini punya chat bebas dan meminta alamat, sedangkan formulir menerima umur mulai 5 tahun. Bila target audiens mencakup anak di bawah 13 tahun, kebijakan *Families* Google berlaku dan jauh lebih ketat. Pilihan paling aman: target 13+ dengan umur minimal 13 di formulir, dan kolom alamat dihapus.

## 5. Laporan pemain
Pemain mengetuk nama di chat atau di 👥 untuk melapor atau memblokir. Laporan muncul di `/admin` → Log → **Laporan pemain**. Google mengharapkan laporan ditindaklanjuti, jadi periksa secara rutin.
