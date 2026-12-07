# Panduan Aplikasi Stok KO PO THAI

Aplikasi ini menggantikan pencatatan manual di sheet **UPDATE STOK**, **BON KASIR**, dan **LAPORAN BULANAN**.
Aplikasi berjalan di HP **tanpa internet**. Semua data tersimpan di HP itu sendiri.

## Isi folder
| File | Fungsi |
|---|---|
| `index.html`, `app.js` | Aplikasinya |
| `seed.js` | Daftar 68 barang dan resep menu (tanpa angka stok, karena repo GitHub bersifat publik) |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Supaya bisa dipasang di layar HP dan jalan offline |

## Memasukkan data awal (1–6 Des) ke HP
Angka stok 1–6 Des ada di file `kopothai-stok-data/backup-stok-kopothai-data-awal-1-6-des.json` di Mac, **tidak** di GitHub.
1. Kirim file itu ke HP, misalnya lewat WhatsApp ke nomor sendiri, lalu unduh.
2. Di aplikasi, buka **Lainnya → Backup & pindah HP → Pilih file backup…** dan pilih file tersebut.

## Alur kerja harian
1. **Catat → Masuk & Keluar.** Salin angka dari buku dapur. Isi *Masuk*, *Pakai*, *Event*, dan *Rusak* untuk setiap barang. Sisa langsung terhitung dan tersimpan otomatis, tanpa tombol simpan.
2. **Penjualan.** Isi jumlah porsi per menu dari bon kasir. Aplikasi langsung menghitung kebutuhan bahan *seharusnya* lalu membandingkannya dengan *Pakai*. Hasilnya: Pas, Boros +x, atau Kurang x. Hitungan telur, bakmi, udang dan bahan lain yang dulu dikerjakan manual di kolom catatan sekarang otomatis.
3. **Catat → Hitung Fisik** (kalau sempat). Isi hasil hitung barang di akhir hari. Selisihnya dengan sisa buku menjadi *koreksi*, dan stok besok mulai dari angka fisik.
4. **Status cek & catatan.** Di bawah halaman Catat ada *Pemeriksaan otomatis* yang menandai sisa minus, selisih hitung fisik, dan pemakaian yang tidak cocok dengan penjualan. Pilih status Sesuai atau Janggal/Rancu dan tulis catatan.

## Laporan
- **Stok:** awal, masuk, pakai, event, rusak, koreksi, dan akhir per barang untuk rentang tanggal mana saja.
- **Kontrol:** total dan per hari dari pemakaian seharusnya dibanding tercatat. Ini pengganti tab LAPORAN BULANAN (minus stock dan efisiensi).
- **Penjualan:** jumlah porsi per menu dan persentasenya.
- **Catatan:** riwayat status cek dan catatan harian.
- **Unduh CSV:** bisa dibuka di Excel atau Google Sheet.
- **Salin ke Google Sheet:** menyalin STOK, MASUK, KELUAR, SISA untuk satu tanggal dengan urutan yang sama seperti sheet UPDATE STOK. Klik sel STOK baris BAKMIE di tanggal itu, lalu tempel.
- **Bagikan ringkasan:** teks siap kirim ke WhatsApp berisi barang yang perlu dibeli, barang masuk, event/rusak, dan hal yang perlu dicek.

## Stok menipis
- Barang ditandai **Menipis** kalau stoknya diperkirakan habis dalam kurang dari 2 hari (dari rata-rata pemakaian 14 hari) atau sudah di bawah *batas minimum*.
- Batas minimum diatur per barang: ketuk barang di tab Stok, lalu buka *Pengaturan barang*.

## Resep (Lainnya → Menu & resep)
Resep awal diisi dari pola di sheet dan sudah dicocokkan dengan catatan 1–3 Des:
- Ko/Po Yum (halus/lebar): 1 bakmi, 2 udang, 3 bakso ikan, ½ telur
- Supreme Beef Krapao: 1 beef supreme, 2 telur
- Dirty Tots: 1 beef dirty, 1 potato dirty, 1 telur
- Thai Fried Chicken: 1 fried chicken, 1 telur
- Thai Omelette: 2 telur
- Egg tambahan: 1 telur
- Green Curry: 1 beef slice
- Chicken Wings: 1 pack
- Crying Tiger: 1 pocket

Resep yang **masih perkiraan** diberi tanda *perlu dicek*: Chinese Dough (2,5 cakwe), Fried Dumpling, dan Tiramisu.

## Penting
- Data hanya ada di HP tempat aplikasi dipakai. Kalau dua HP dipakai, datanya terpisah.
- **Backup** seminggu sekali lewat *Lainnya → Backup & pindah HP*. File backup bisa dipakai untuk pindah ke HP baru.
- Jangan hapus data situs atau cache Chrome untuk aplikasi ini.
