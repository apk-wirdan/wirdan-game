-- Hanya menambah 4 baris data misi baru (nama misi di laporan admin).
-- Tidak mengubah struktur tabel, dan tidak menyentuh data pemain. Aman dijalankan berulang kali.
INSERT OR REPLACE INTO missions (id, idiom, zone, cefr) VALUES
 ('m45','Read between the lines','tunnel','B1'),
 ('m46','Crack the code','tunnel','B1'),
 ('m47','Shed light on','tunnel','B1'),
 ('m48','Get to the bottom of','tunnel','B1');
