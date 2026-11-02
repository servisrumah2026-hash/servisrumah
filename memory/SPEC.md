# ServisRumah

## What it does
Pelanggan mengajukan servis alat rumah tangga (dengan foto kerusakan opsional) dan memantau progres lewat pusat notifikasi in-app. Teknisi/operator masuk ke panel teknisi untuk mengelola antrean.

## Data model (MongoDB)
- `service_requests`: customer_name, phone, category_id/category_name, issue, address, preferred_date (YYYY-MM-DD), time_slot (pagi|siang|sore), notes, photo_ids[], request_code (SRV-XXXXXX), status, technician_id/technician_name, status_history[{status,label,note,at}], after_photo_ids[] (maks 5, foto hasil oleh teknisi, hanya saat in_progress/completed), rating {stars 1-5, review ≤1000, created_at} | null (sekali saja, hanya saat completed), complaint_followup {note, by_name, at} | null (catatan internal operator untuk rating 1–2, sekali; disembunyikan dari endpoint publik pelanggan), share_token (string acak, dibuat saat pelanggan klik 'Buat tautan'; null sebelumnya), created_at, updated_at.
- Status: pending → accepted → assigned → on_the_way → in_progress → completed; cancelled kapan saja sebelum ditutup. completed/cancelled = ditutup (tidak bisa diubah).
- `notifications`: request_id, request_code, status, title, message, read, created_at. Dibuat otomatis tiap perubahan status oleh teknisi (bukan saat pembuatan).
- `photos`: id, content_type, size, data (binary). Maks 5 MB, JPG/PNG/WEBP/GIF/HEIC. Maks 6 foto per permintaan.
- `technicians` (daftar penugasan, seed): tech-andi Andi Saputra, tech-budi Budi Hartono, tech-citra Citra Lestari.
- `users` {id,email,name,role operator|technician,technician_id?,password_hash} + `sessions` (TTL): akun login.

## Key flows
1. Pelanggan: wizard 4 langkah (kategori/keluhan → kontak/alamat → jadwal + foto + catatan → konfirmasi) → kode permintaan. ID permintaan disimpan di localStorage perangkat (`servisrumah.my-request-ids`); bagian "Lacak servis" & notifikasi hanya menampilkan permintaan dari perangkat ini.
2. Notifikasi: ikon lonceng di header, badge jumlah belum dibaca, klik item → tandai dibaca + buka dialog detail permintaan (timeline). "Tandai semua sudah dibaca". Polling 15 detik.
3. Teknisi: /teknisi/login → /teknisi. Tab Antrean | Kalender. Antrean: kotak pencarian (debounce 300ms, server-side `q` cocok ke kode/nama/telepon/kategori, case-insensitive) + filter status. Kalender: tanggal harian (default hari ini Asia/Jakarta dari server, prev/next/hari ini/input tanggal), filter teknisi + chip beban kerja, kolom Pagi/Siang/Sore; klik kartu → buka detail di tab Antrean. Detail: foto sebelum, uploader foto sesudah (tersimpan langsung), penilaian pelanggan.
4. Pelanggan: dialog detail menampilkan foto Sebelum & Sesudah; saat status Selesai muncul form rating bintang + ulasan; setelah dikirim tampil kartu penilaian (tidak bisa diulang).
5. Rekap rating (tab Antrean): rata-rata keseluruhan + per teknisi (rata-rata, jumlah ulasan, jumlah rendah). Tombol/filter 'Rating 1–2★' memfilter antrean ke ulasan rendah (bisa digabung dengan pencarian & status).
6. Geser jadwal: tombol 'Geser' di kartu kalender (status belum ditutup) → dialog tanggal/waktu/teknisi. Perubahan jadwal → notifikasi in-app 'Jadwal kunjungan diubah'; ganti teknisi → notifikasi 'Teknisi diganti' (atau status jadi assigned bila masih pending/accepted).
7. Bagikan hasil: dialog pelanggan (status Selesai) → 'Buat tautan' → /hasil/{token} publik: kode, layanan, nama depan pelanggan, nama teknisi, waktu selesai, rating/ulasan, foto sebelum & sesudah. Tanpa alamat/telepon/nama lengkap.
8. Akun (tab Akun, operator saja): daftar teknisi + email login; 'Tambah teknisi' membuat entri roster + akun; 'Reset kata sandi' → konfirmasi → kata sandi sementara SR-xxxx ditampilkan sekali, sesi lama teknisi dihapus.
9. Tindak lanjut keluhan: detail permintaan rating ≤2 (operator) → catatan + 'Tandai sudah ditindaklanjuti'; badge di antrean; rekap menampilkan jumlah 'perlu tindak lanjut'.
10. Login teknisi lapangan: hanya melihat antrean/kalender/ringkasan miliknya, bisa ubah status ke on_the_way/in_progress/completed dan unggah foto sesudah; tidak ada rekap rating, filter rating rendah, Geser, penugasan, terima, tab Akun.
11. (lama) Teknisi: Ringkasan (Baru/Aktif/Selesai/Dibatalkan), filter status, antrean, panel detail (data pelanggan, foto, tindakan: Terima, Tetapkan teknisi, langkah berikutnya, ubah status manual, garis waktu).

## API
- Publik: GET /api/services/categories; POST /api/service-requests; GET /api/service-requests?ids=a,b; GET /api/service-requests/{id}; POST /api/photos (multipart `file`); GET /api/photos/{id}; GET /api/notifications?request_ids=a,b; POST /api/notifications/{id}/read; POST /api/notifications/read-all {request_ids}; POST /api/service-requests/{id}/rating {stars, review} (400 jika belum selesai, 409 jika sudah dinilai); POST /api/service-requests/{id}/share → {share_token} (400 jika belum selesai, idempoten); GET /api/shared-results/{token} (404 jika tidak ada).
- Auth: POST /api/auth/login, POST /api/auth/logout, GET /api/auth/me (cookie httpOnly `sr_session`).
- Teknisi (butuh login, 401 jika tidak): GET /api/technician/summary, /technicians, /requests?status=&q=&rating=low, /ratings, /requests/{id}, /calendar?date=YYYY-MM-DD; PUT /requests/{id}/after-photos {photo_ids}; POST /requests/{id}/reschedule {preferred_date, time_slot, technician_id|null} (400 jika ditutup/tidak ada perubahan); POST /requests/{id}/follow-up {note} (400 jika rating >2/tidak ada, 409 jika sudah). Operator-only (403 untuk teknisi): accept, assign, reschedule, ratings, follow-up. Teknisi: data di-scope ke technician_id; detail milik orang lain → 404; status selain field → 403.
- Operator: GET/POST /api/operator/accounts, POST /api/operator/accounts/{user_id}/reset-password → {email, temporary_password}. POST /requests/{id}/accept, /assign {technician_id}, /status {status}.

## Auth and roles
Dua peran: `operator` (akses penuh) dan `technician` (teknisi lapangan, terikat technician_id). Akun di-seed saat startup dari backend/.env (TECHNICIAN_EMAIL / TECHNICIAN_PASSWORD) — lihat memory/test_credentials.md. Pelanggan tanpa akun.

## Integrations
Tidak ada integrasi pihak ketiga. Notifikasi hanya in-app (tanpa WhatsApp/SMS/email).
