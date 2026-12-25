-- Hanya menambah 5 baris data misi baru (nama misi di laporan admin).
-- Tidak mengubah struktur tabel, dan tidak menyentuh data pemain. Aman dijalankan berulang kali.
INSERT OR REPLACE INTO missions (id, idiom, zone, cefr) VALUES
 ('m40','Get the ball rolling','office','A2'),
 ('m41','Climb the corporate ladder','office','B1'),
 ('m42','Safe and sound','office','A2'),
 ('m43','Think outside the box','office','B1'),
 ('m44','On top of the world','office','B1');
