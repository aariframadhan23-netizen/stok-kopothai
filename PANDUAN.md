# Panduan Aplikasi Stok KO PO THAI (versi tim)

Link aplikasi: **https://aariframadhan23-netizen.github.io/stok-kopothai/**

Satu aplikasi untuk owner dan semua karyawan. Semua orang melihat data yang sama: stok saat ini, barang masuk, barang keluar, dan apa yang perlu dibeli.
Aplikasi ini menggantikan sheet **UPDATE STOK**, **BON KASIR**, dan **LAPORAN BULANAN**.

## Cara masuk
1. Buka link di HP, tablet, atau laptop.
2. Isi **nama** dan **PIN pribadi** kamu (6 angka). Setiap orang punya akun sendiri; minta PIN ke owner/admin. PIN jangan dipinjamkan, karena setiap angka yang masuk tercatat atas nama akunmu.
3. Ganti PIN sendiri kapan saja di **Lainnya → Ganti PIN saya**.
4. Kalau HP dipakai bergantian, selalu **Keluar** dulu (Lainnya → Keluar / ganti orang). Data di HP itu ikut dihapus; data tim tetap aman di server.
5. Pasang di layar utama:
   - Android (Chrome): menu ⋮ → *Instal aplikasi*.
   - iPhone (Safari): tombol Bagikan → *Tambahkan ke Layar Utama*.

## Akun & hak akses
| | Karyawan | Owner/Admin |
|---|---|---|
| Menu yang terlihat | Catat & Lainnya saja | Semua |
| Catat (masuk, keluar, rusak, event, catatan) | Hari ini & kemarin, sampai laporan ditandai selesai atau dicek owner | Semua tanggal, kapan saja |
| Awal & Sisa | Otomatis, tidak bisa diubah | Bisa diubah (Stok awal / Hitung Fisik) |
| Hitung fisik | Tidak | Ya |
| Penjualan, resep, laporan | Tidak bisa melihat | Ya |
| Kelola akun, monitoring karyawan | Tidak | Ya |

- Aturan ini dijaga **server**, bukan cuma disembunyikan di aplikasi, jadi tidak bisa diakali dari HP.
- Karyawan cukup mengisi **Masuk, Keluar, Rusak, Event**. **Awal** dan **Sisa** dihitung otomatis: Sisa = Awal + Masuk − Keluar − Rusak − Event, dan Sisa hari ini jadi Awal besok. Ini mengurangi salah hitung manual.
- **Setiap barang wajib dicek.** Di atas daftar ada hitungan "41 dari 69 barang sudah dicek" dan tombol **Belum dicek** untuk melihat yang tersisa. Barang tanpa perubahan atau yang stoknya habis cukup diketuk **✓ Tidak ada masuk/keluar** / **✓ Tetap habis**.
- Angka yang jauh dari biasanya (dibanding 14 hari terakhir, mis. Keluar 210 padahal biasanya 21) dan Sisa minus diberi peringatan kuning.
- Saat menekan **Selesai**, aplikasi menampilkan barang yang belum dicek dan angka yang perlu dicek ulang. Karyawan bisa kembali memeriksa, atau menyatakan barang sisanya memang tidak ada perubahan. Owner melihat "x/69 barang dicek" di baris laporan selesai.
- Yang dipantau: **Masuk** dicocokkan dengan belanja, **Keluar** dicocokkan dengan penjualan struk × resep (Laporan → Kontrol dan Laporan → Karyawan).
- Kalau owner mengisi **Hitung Fisik** atau mengubah **Stok awal**, angka itu yang dipakai sebagai Awal hari berikutnya.
- Selesai mengisi, karyawan menekan **Selesai — laporan sudah lengkap**. Sejak itu tanggal tersebut **terkunci** untuk semua karyawan. Tanggal juga terkunci kalau owner memberi status **Sesuai/Janggal**.
- Kalau ada yang salah setelah terkunci, karyawan menekan **Ajukan revisi**: pilih barang, kolom, angka yang benar, dan alasannya (atau tulis bebas).
- Owner melihat permintaan itu di atas halaman **Catat** → **Terapkan** (angka langsung diganti), **Tolak**, atau **Sudah ditangani**. Karyawan melihat statusnya di bawah halaman Catat.
- Owner bisa membuka lagi tanggal yang terkunci lewat **Buka lagi untuk karyawan** di bagian Status cek.
- Akun dibuat di **Lainnya → Pengguna & akses**: tambah orang, pilih peran, PIN dibuat otomatis dan hanya tampil sekali. Di sana juga bisa membuat PIN baru, mengganti peran, atau menonaktifkan akun (orang itu langsung keluar dari semua HP).
- Salah PIN tidak dibatasi: bisa langsung dicoba lagi.

## Tanpa internet
- Setelah pernah dibuka sekali, aplikasi tetap bisa dipakai tanpa sinyal.
- Angka yang dicatat disimpan dulu di HP, lalu **otomatis terkirim** ke tim begitu ada internet.
- Status di kanan atas menunjukkan kondisinya:
  - **Tersinkron**: semua data sudah terkirim.
  - **Offline · N antre**: ada N angka yang menunggu sinyal.
  - Ketuk status itu untuk sinkron sekarang.
- Data dari HP lain ikut masuk setiap 30 detik saat aplikasi terbuka.

## Alur kerja harian
1. **Catat → Masuk & Keluar.** Kolomnya: *Stok awal · Masuk · Keluar · Rusak · Event*.
   - *Stok awal* otomatis diambil dari sisa kemarin. Kalau ternyata beda, ubah saja. Kotaknya jadi kuning, dan angka itu dicatat sebagai hitung fisik akhir kemarin. Kosongkan untuk kembali ke angka otomatis.
   - Sisa langsung terhitung, tanpa tombol simpan.
2. **Penjualan.** Isi porsi per menu dari bon kasir. Aplikasi menghitung pemakaian bahan *seharusnya* lalu membandingkannya dengan *Keluar*. Hasilnya: Pas, Boros, atau Kurang.
   - **Isi dari foto struk:** ketuk tombol emas, lalu pilih atau ambil foto laporan penjualan.
   - Aplikasi membaca nama menu dan jumlahnya. Kamu cek dulu, baru simpan.
   - Tanda kuning **cek** berarti angka atau nama kurang jelas. Di bawahnya ada potongan foto baris itu untuk dicocokkan. Begitu angkanya kamu isi atau betulkan, tandanya hilang.
   - *Ganti angka* menimpa angka penjualan tanggal itu. *Tambahkan ke yang ada* dipakai kalau struknya lebih dari satu.
   - Kalau ada menu yang salah dikenali, pilih menu yang benar. Aplikasi akan mengingatnya untuk scan berikutnya, di semua HP.
   - Kalau tanggal di struk beda dengan tanggal yang dipilih, aplikasi menawarkan untuk memakai tanggal struk.
   - Scan butuh internet. Pertama kali ±10–20 detik untuk mengunduh pemindai.
   - Tips foto: struk lurus, terang, tidak terpotong, dan tidak kena bayangan.
3. **Catat → Hitung Fisik** (kalau sempat). Isi sisa nyata di akhir hari. Stok besok mulai dari angka ini.
4. **Status cek & catatan.** Pilih Sesuai atau Janggal, lalu tulis catatan.

## Update aplikasi
- Aplikasi di HP memperbarui dirinya sendiri, jadi tidak perlu install ulang.
- Kalau ada versi baru, muncul tulisan **Versi baru tersedia** di bawah. Ketuk **Perbarui**.
- Data tidak hilang saat update.
- HP yang sedang offline ikut update begitu dapat internet.

## Laporan
| Bagian | Isi |
|---|---|
| Stok | Awal, masuk, pakai, event, rusak, koreksi, dan akhir per barang. Rentang tanggal bebas. |
| Kontrol | Pemakaian seharusnya dibanding tercatat (selisih = seharusnya − dicatat: minus = boros, plus = kelebihan), total dan per hari. |
| Penjualan | Porsi per menu beserta persentasenya. |
| Aktivitas | Siapa mengubah apa, dan kapan, dari semua anggota tim. |
| Karyawan | Monitoring per tanggal: siapa mengisi, jam berapa, sudah tandai selesai atau belum, **cocok resep** (keluar dicatat vs penjualan × resep), **fisik pas** (hitung sisa vs sisa di buku), isian yang diubah (termasuk mengubah isian orang lain), dan percobaan yang **ditolak**. Plus ringkasan 7 hari per orang. |

Ekspor yang tersedia: CSV untuk Excel (tabel lengkap), laporan untuk WhatsApp, dan salin ke sheet UPDATE STOK.

**Laporan WhatsApp** mengikuti format laporan manual owner dan hanya berisi selisih resep per tanggal:
- **Selisih/Minus** = boros (keluar lebih banyak dari penjualan × resep), **Efisien/Hemat** = kelebihan.
- **Spoil/Rusak** dari kolom Rusak, di daftar tanggal masing-masing.
- **Event/Test Food** dari kolom Event.
- **NOTE** berisi catatan tanggal itu.
- Pilih 1 tanggal untuk laporan harian. Pilih **Minggu ini** / **Minggu lalu** (blok 1–7, 8–14, 15–21, 22–28, 29–akhir bulan) untuk laporan mingguan.
- Tanggal yang penjualannya belum diisi ditulis "Penjualan belum diisi".

## Di balik layar (untuk owner)
- Data tim disimpan di Google Sheet **"Database Stok KO PO THAI (jangan diedit manual)"** di akun aariframadhan23@gmail.com, tab **LOG**. Setiap baris berisi satu perubahan dan siapa yang membuatnya.
- **Jangan menghapus atau mengubah baris di tab LOG.** Kalau ada angka yang salah, perbaiki lewat aplikasi.
- Servernya adalah proyek Apps Script **"Server Stok KO PO THAI"** di akun yang sama. Kodenya ada di folder `kopothai-stok-server/Code.gs` di Mac, dan tidak ada di GitHub.
- Kolom **oleh** dan **id akun** di tab LOG diisi server dari akun yang masuk, jadi tidak bisa dipalsukan dari HP.
- Percobaan mengubah data yang tidak diizinkan dicatat di tab **DITOLAK**.
- **Karyawan keluar:** nonaktifkan akunnya di Pengguna & akses. Tidak perlu mengganti PIN orang lain.
- **Lupa PIN admin:** buka proyek Apps Script → fungsi `buatAtauResetAdmin` → isi `NAMA` → jalankan → PIN baru ada di Log eksekusi.
- Jangan bagikan Google Sheet database ke karyawan.
- Kalau dua orang mengubah angka yang sama, yang **paling akhir** yang dipakai.

## Resep
Diatur di **Lainnya → Menu & resep**. Resep yang masih perkiraan diberi tanda *perlu dicek*: Chinese Dough, Fried Dumpling, dan Tiramisu.
