# ServisRumah

## What it does
Pelanggan mengajukan servis alat rumah tangga (dengan foto kerusakan opsional) dan memantau progres lewat pusat notifikasi in-app. Teknisi/operator masuk ke panel teknisi untuk mengelola antrean.

## Data model (MongoDB)
- `service_requests`: customer_name, phone, category_id/category_name, issue, address, preferred_date (YYYY-MM-DD), time_slot (pagi|siang|sore), notes, photo_ids[], request_code (SRV-XXXXXX), status, technician_id/technician_name, status_history[{status,label,note,at}], after_photo_ids[] (maks 5, foto hasil oleh teknisi, hanya saat in_progress/completed), rating {stars 1-5, review ≤1000, created_at} | null (sekali saja, hanya saat completed), complaint_followup {note, by_name, at} | null, is_free (kunjungan ulang gratis), parent_request_id (tautan ke keluhan asal), return_visit {request_id, request_code, preferred_date, time_slot, technician_name} | null (di permintaan asal) (catatan internal operator untuk rating 1–2, sekali; disembunyikan dari endpoint publik pelanggan), share_token (string acak, dibuat saat pelanggan klik 'Buat tautan'; null sebelumnya), created_at, updated_at.
- Status: pending → accepted → assigned → on_the_way → in_progress → completed; cancelled kapan saja sebelum ditutup. completed/cancelled = ditutup (tidak bisa diubah).
- `notifications`: request_id, request_code, status, title, message, read, created_at. Dibuat otomatis tiap perubahan status oleh teknisi (bukan saat pembuatan).
- `photos`: id, content_type, size, data (binary). Maks 5 MB, JPG/PNG/WEBP/GIF/HEIC. Maks 6 foto per permintaan.
- `technicians` (daftar penugasan, seed): tech-andi Andi Saputra, tech-budi Budi Hartono, tech-citra Citra Lestari.
- `users` {id,email,name,role operator|technician,technician_id?,password_hash,active (default true),must_change_password}
- `technicians` juga punya active. `route_orders` {technician_id,date,request_ids,optimized,distance_meters,duration_seconds}: urutan rute harian tersimpan. + `sessions` (TTL): akun login.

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
11. Ganti kata sandi: tombol 'Ganti sandi' di header (semua peran). Setelah reset oleh operator / akun baru dibuat operator, must_change_password=true → dialog wajib (tidak bisa ditutup) sampai diganti. Sesi lain dihapus.
12. Nonaktifkan akun (tab Akun): dialog dengan centang 'Lepas kunjungan aktifnya' (default on → status accepted, teknisi dikosongkan, notifikasi 'Teknisi sedang diganti'; off → tetap atas namanya). Akun nonaktif tidak bisa login (403), sesi dihapus, teknisi hilang dari pilihan penugasan; 'Aktifkan kembali' tersedia.
13. Kunjungan ulang gratis: di kartu keluhan (rating ≤2, operator) → 'Jadwalkan kunjungan ulang gratis' (tanggal, waktu, teknisi opsional, catatan) → permintaan baru is_free tertaut; notifikasi di permintaan asal; muncul otomatis di 'Lacak servis' pelanggan (GET ?ids menyertakan anak). Sekali per keluhan (409).
14. Rute harian: tab 'Hari ini' (default untuk teknisi) / 'Rute' (operator, pilih teknisi). Kunjungan hari itu (non-batal) urut slot lalu urutan tersimpan; panah naik/turun menyimpan urutan; tombol Peta per alamat & 'Buka rute di Google Maps' (tautan, tanpa kunci); 'Urutkan otomatis' via Google Routes API (round-trip dari kunjungan pertama) aktif hanya jika GOOGLE_MAPS_API_KEY ada (maps_enabled).
15. Jarak per kunjungan: setelah 'Urutkan otomatis' berhasil, tiap kunjungan (kecuali pertama) menampilkan '± X km · Y menit dari kunjungan sebelumnya' (route_orders.legs). Urutan manual menghapus legs.
16. Selesai cepat: tombol 'Selesai + foto' di rute harian (status assigned/on_the_way/in_progress) → kamera/file → unggah → POST /api/technician/requests/{id}/quick-complete {photo_ids ≥1} (foto wajib) → after_photo_ids + status completed + notifikasi.
17. Pengingat kunjungan: saat GET /api/notifications, untuk permintaan non-tutup bertanggal besok (mulai 18.00 WIB) atau hari ini, dibuat sekali notifikasi 'Pengingat: kunjungan besok/hari ini' (service_requests.reminder_for = tanggal; jadwal baru → pengingat baru).
18. Riwayat akun: account_events {technician_id, technician_name, action created|reset_password|deactivated|activated|password_changed, actor_name, detail, at}; GET /api/operator/accounts/events?technician_id= ; tampil di tab Akun dengan filter teknisi.
19. (lama) Teknisi: Ringkasan (Baru/Aktif/Selesai/Dibatalkan), filter status, antrean, panel detail (data pelanggan, foto, tindakan: Terima, Tetapkan teknisi, langkah berikutnya, ubah status manual, garis waktu).

## API
- Publik: GET /api/services/categories; POST /api/service-requests; GET /api/service-requests?ids=a,b; GET /api/service-requests/{id}; POST /api/photos (multipart `file`); GET /api/photos/{id}; GET /api/notifications?request_ids=a,b; POST /api/notifications/{id}/read; POST /api/notifications/read-all {request_ids}; POST /api/service-requests/{id}/rating {stars, review} (400 jika belum selesai, 409 jika sudah dinilai); POST /api/service-requests/{id}/share → {share_token} (400 jika belum selesai, idempoten); GET /api/shared-results/{token} (404 jika tidak ada).
- Auth: POST /api/auth/login, POST /api/auth/logout, GET /api/auth/me (cookie httpOnly `sr_session`).
- Teknisi (butuh login, 401 jika tidak): GET /api/technician/summary, /technicians, /requests?status=&q=&rating=low, /ratings, /requests/{id}, /calendar?date=YYYY-MM-DD; PUT /requests/{id}/after-photos {photo_ids}; POST /requests/{id}/reschedule {preferred_date, time_slot, technician_id|null} (400 jika ditutup/tidak ada perubahan); POST /requests/{id}/follow-up {note} (400 jika rating >2/tidak ada, 409 jika sudah). Operator-only (403 untuk teknisi): accept, assign, reschedule, ratings, follow-up. Teknisi: data di-scope ke technician_id; detail milik orang lain → 404; status selain field → 403.
- Operator: GET/POST /api/operator/accounts, POST /api/operator/accounts/{user_id}/deactivate {release_active_visits} → {account, released_visits}, POST /{user_id}/activate, POST /api/technician/requests/{id}/return-visit {preferred_date,time_slot,technician_id?,note}.
- Semua login: POST /api/auth/change-password {current_password,new_password}; GET /api/technician/route?date=&technician_id=, PUT /api/technician/route {date,technician_id?,request_ids}, POST /api/technician/route/optimize {date,technician_id?} (400 tanpa kunci).
- (lanjutan) Operator: POST /api/operator/accounts/{user_id}/reset-password → {email, temporary_password}. POST /requests/{id}/accept, /assign {technician_id}, /status {status}.

## Auth and roles
Dua peran: `operator` (akses penuh) dan `technician` (teknisi lapangan, terikat technician_id). Akun di-seed saat startup dari backend/.env (TECHNICIAN_EMAIL / TECHNICIAN_PASSWORD) — lihat memory/test_credentials.md. Pelanggan tanpa akun.

## Integrations
Google Maps Routes API (opsional, GOOGLE_MAPS_API_KEY di backend/.env) untuk 'Urutkan otomatis'. Tautan Google Maps biasa tidak butuh kunci. Notifikasi hanya in-app (tanpa WhatsApp/SMS/email).
