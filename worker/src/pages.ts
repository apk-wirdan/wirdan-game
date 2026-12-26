/** Halaman & berkas yang diwajibkan Google Play: kebijakan privasi, cara hapus akun, dan verifikasi aplikasi Android. */
import type { Env } from './env';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** kunci APK yang dibagikan langsung (bukan rahasia; kunci Play Store ditambahkan lewat ANDROID_CERT_SHA256) */
export const APK_CERT = '24:FB:52:41:D9:CE:51:B9:DB:1C:2F:9B:96:CF:BF:64:26:3E:05:E8:A6:F5:D9:C1:EE:D5:C2:C0:62:E6:11:AD';

/** Digital Asset Links: membuktikan bahwa aplikasi Android dan situs ini milik orang yang sama (tanpa ini muncul bilah alamat). */
export function assetLinks(env: Pick<Env, 'ANDROID_PACKAGE' | 'ANDROID_CERT_SHA256'>): unknown[] {
  const extra = (env.ANDROID_CERT_SHA256 ?? '').split(',').map((s) => s.trim().toUpperCase()).filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  const certs = [...new Set([APK_CERT, ...extra])];
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: env.ANDROID_PACKAGE || 'com.wirdan.game', sha256_cert_fingerprints: certs },
  }];
}

function page(title: string, body: string): Response {
  return new Response(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Wirdan-Game</title><style>body{font:17px/1.6 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px 18px 60px;color:#1d1a2b;background:#fffdf6}h1{line-height:1.2}h2{margin-top:1.6em;font-size:1.2em}a{color:#1b62a5}</style></head>
<body><h1>${title}</h1>${body}<p><a href="/">← Kembali ke Wirdan-Game</a></p></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}

function contact(env: Env): string {
  const mail = (env.CONTACT_EMAIL ?? '').trim();
  return mail ? `<a href="mailto:${esc(mail)}">${esc(mail)}</a>` : 'alamat email pengembang yang tercantum di halaman Wirdan-Game di Google Play';
}

export const privacyPage = (env: Env): Response => page('Kebijakan Privasi', `
<p>Berlaku untuk game <b>Wirdan-Game</b>, baik di browser maupun aplikasi Android.</p>
<h2>Data yang disimpan</h2><ul>
<li><b>Akun Google:</b> alamat email dan ID akun, untuk login. Kata sandi Google tidak pernah kami terima.</li>
<li><b>Biodata yang Anda isi:</b> nama, alamat, dan umur.</li>
<li><b>Permainan:</b> progres, koin, misi, kosakata, posisi tokoh di dalam kota game, waktu masuk dan keluar. Posisi ini bukan lokasi GPS; game tidak meminta izin lokasi.</li>
<li><b>Chat:</b> isi pesan, termasuk teks asli pesan yang disensor, serta laporan antar pemain.</li></ul>
<h2>Kegunaan</h2><p>Untuk menjalankan game bersama, menyimpan progres, dan menjaga keamanan pemain. Data tidak dijual dan game tidak menampilkan iklan.</p>
<h2>Siapa yang bisa melihat</h2><ul>
<li><b>Pemain lain:</b> nama, tokoh dan posisinya di kota, misi, dan chat Anda.</li>
<li><b>Admin game:</b> semua data di atas, untuk mengelola dan mengawasi permainan.</li>
<li><b>Penyedia layanan:</b> Cloudflare (server dan database) dan Google Firebase (login) memproses data atas nama kami.</li></ul>
<h2>Keamanan dan penyimpanan</h2><p>Data dikirim lewat koneksi terenkripsi (HTTPS). Data disimpan selama akun ada, atau sampai dihapus oleh Anda atau admin.</p>
<h2>Menghapus data</h2><p>Anda bisa menghapus akun kapan saja. Caranya ada di <a href="/hapus-akun">halaman hapus akun</a>.</p>
<h2>Anak-anak</h2><p>Pemain di bawah 18 tahun harus mendapat izin orang tua atau wali. Orang tua atau wali dapat meminta data anaknya dilihat atau dihapus lewat kontak di bawah.</p>
<h2>Kontak</h2><p>Hubungi ${contact(env)}.</p>`);

export const deletePage = (env: Env): Response => page('Hapus Akun Wirdan-Game', `
<h2>Hapus sendiri (langsung)</h2><ol><li>Buka <a href="/">Wirdan-Game</a> dan masuk dengan akun Google Anda.</li>
<li>Di layar judul, ketuk <b>Hapus akun</b>.</li><li>Ketuk <b>Ya, hapus permanen</b>.</li></ol>
<h2>Lewat permintaan</h2><p>Bila tidak bisa masuk, kirim permintaan dari email yang terdaftar ke ${contact(env)}.</p>
<h2>Yang dihapus</h2><p>Email, nama, alamat, umur, progres, koin, misi, kosakata, posisi, log aktivitas, chat, dan cadangan progres. Penghapusan permanen dan tidak bisa dibatalkan.</p>
<p>Bila akun sedang diblokir karena pelanggaran, email dan ID akunnya tetap disimpan sebagai tanda blokir.</p>`);
