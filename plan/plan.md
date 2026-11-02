# Proposal Pengembangan ServisRumah

ServisRumah diperluas menjadi ruang kerja operasional bagi teknisi, sekaligus tetap menjadi tempat pelanggan mengajukan servis alat rumah tangga.
Pelanggan dapat memberikan konteks kerusakan melalui foto dan menerima pembaruan status langsung di dalam aplikasi.

## Who it's for

- **Pelanggan rumah tangga** yang ingin memesan servis, melampirkan foto alat, dan memantau progres permintaan.
- **Teknisi atau operator servis** yang perlu melihat antrean permintaan, memahami kondisi alat sebelum datang, menetapkan penanggung jawab, dan memperbarui status pekerjaan.

## Core features and experience

### 1. Panel Teknisi

- Halaman login terpisah untuk pengguna teknisi.
- Dashboard antrean dengan filter status: baru, ditugaskan, dalam perjalanan, sedang dikerjakan, selesai, dan dibatalkan.
- Detail permintaan berisi data pelanggan, kontak, alamat, jadwal, kategori alat, keluhan, catatan, dan foto kerusakan.
- Aksi untuk menerima permintaan, menetapkan teknisi, dan mengubah status pengerjaan.
- Ringkasan singkat jumlah permintaan aktif dan pekerjaan yang selesai.

### 2. Foto Kerusakan

- Pelanggan dapat melampirkan satu atau beberapa foto dari langkah pengisian permintaan servis.
- Foto dapat ditinjau sebelum permintaan dikirim dan tampil di detail permintaan teknisi.
- Format gambar umum diterima dengan batas maksimal 5 MB per foto.
- Jika unggahan gagal atau format tidak sesuai, formulir tetap dapat digunakan tanpa foto dan menampilkan pesan yang jelas.

### 3. Notifikasi Status

- Pelanggan melihat pusat notifikasi di aplikasi dengan pembaruan status permintaan.
- Notifikasi dibuat saat permintaan dikonfirmasi, teknisi ditugaskan, teknisi berangkat, pekerjaan dimulai, dan servis selesai.
- Notifikasi yang belum dibaca memiliki penanda dan dapat ditandai sudah dibaca.
- Detail notifikasi membuka permintaan servis terkait.
- MVP memakai notifikasi di dalam aplikasi saja; tidak ada WhatsApp, SMS, atau email pada tahap ini.

## User flow

### Pelanggan

1. Memilih kategori alat dan keluhan.
2. Mengisi nama, nomor telepon, alamat, jadwal, catatan, dan foto kerusakan jika tersedia.
3. Meninjau ringkasan lalu mengirim permintaan.
4. Melihat kode permintaan dan status awal.
5. Membuka pusat notifikasi untuk mengikuti perubahan status sampai selesai.

### Teknisi atau operator

1. Masuk melalui halaman login teknisi.
2. Melihat antrean permintaan dan memprioritaskan pekerjaan yang baru masuk.
3. Membuka detail untuk memeriksa keluhan, jadwal, alamat, dan foto alat.
4. Menerima permintaan atau menetapkan teknisi yang bertugas.
5. Memperbarui status sesuai progres lapangan.
6. Melihat bahwa setiap perubahan status membuat notifikasi baru untuk pelanggan.

## UI/UX feel

- Tetap menggunakan karakter ServisRumah yang bersih, tepercaya, dan praktis dengan warna biru untuk aksi utama, hijau untuk progres positif, dan amber untuk pekerjaan yang menunggu.
- Panel teknisi lebih padat dan berorientasi kerja: ringkasan di bagian atas, antrean sebagai fokus utama, dan detail permintaan dalam panel yang mudah dipindai.
- Alur pelanggan tetap sederhana dengan wizard bertahap, label yang jelas, pratinjau foto, serta umpan balik sukses/gagal yang langsung terlihat.
- Status menggunakan badge warna dan garis waktu agar perubahan pekerjaan mudah dipahami tanpa membaca paragraf panjang.
- Layout responsif untuk penggunaan teknisi di desktop maupun ponsel saat berada di lapangan.

## Implementation phases

### Phase 1 — MVP (built now)

- Login sederhana untuk peran teknisi.
- Dashboard antrean dan detail permintaan.
- Aksi menerima, menetapkan teknisi, dan memperbarui status.
- Upload dan pratinjau foto kerusakan dengan batas 5 MB per foto.
- Pusat notifikasi in-app untuk pelanggan dan pembaruan otomatis setelah perubahan status.
- Pengalaman pelanggan yang sudah ada tetap menjadi jalur pemesanan utama.

### Phase 2 — Operational improvements (not built now)

- Kalender teknisi dan pembagian jadwal berdasarkan area.
- Riwayat pekerjaan per teknisi dan ringkasan performa.
- Pencarian permintaan berdasarkan kode, nama, kategori, atau nomor telepon.
- Penilaian pelanggan, bukti foto sebelum/sesudah, dan catatan biaya servis.

### Phase 3 — Communication and scale (not built now)

- Notifikasi WhatsApp, SMS, atau email setelah integrasi dan kredensial disepakati.
- Akun pelanggan agar riwayat servis tidak hanya bergantung pada perangkat yang sama.
- Pengelolaan banyak cabang, peran operator/admin, dan laporan bisnis.

## Assumptions

- Jawaban “Ys” berarti menyetujui default yang ditawarkan: login teknisi sederhana, notifikasi in-app tanpa integrasi pihak ketiga, serta foto maksimal 5 MB per file.
- MVP memakai satu peran teknisi/operator dengan hak mengelola permintaan; pembagian hak admin dan teknisi yang lebih rinci ditunda.
- Pelanggan belum diwajibkan membuat akun atau login.
- Notifikasi hanya tersedia di dalam aplikasi dan tidak menjanjikan pengiriman ke luar aplikasi.
- Foto yang dilampirkan berupa gambar alat atau area kerusakan, bukan video atau dokumen.
- Status “teknisi berangkat” menjadi salah satu status operasional yang dapat dipilih teknisi meskipun alur status sebelumnya memakai status proses yang lebih ringkas.
- Penetapan teknisi dilakukan secara manual oleh operator melalui daftar teknisi yang tersedia.
- Tidak ada pembayaran online, penjadwalan otomatis, peta, atau integrasi komunikasi pada Phase 1.