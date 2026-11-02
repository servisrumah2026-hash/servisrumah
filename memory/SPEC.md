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
19. Konfirmasi kehadiran: notifikasi kind='reminder' punya tombol 'Saya ada di rumah' (juga di dialog detail untuk kunjungan belum tutup) → POST /api/service-requests/{id}/confirm-presence (idempoten, set presence_confirmed_at, notifikasi 'Kehadiran dikonfirmasi'). Teknisi/operator melihat lencana 'Ada di rumah' di rute & detail.
20. Catatan pengerjaan: work_note wajib bagi teknisi saat menyelesaikan (status completed via /status {work_note} → 400 tanpa catatan; quick-complete {photo_ids, work_note} wajib). Operator opsional. Pelanggan melihat 'Catatan pengerjaan' di dialog.
21. Rekap harian (operator, atas tab Rute): GET /api/technician/daily-recap?date= → total/selesai/tertunda/belum ditugaskan/keluhan + per teknisi (kunjungan, selesai, tertunda, konfirmasi hadir, keluhan & terbuka).
22. Estimasi tiba: teknisi tekan 'Berangkat' (rute) → status on_the_way; LocationSharer (halaman teknisi terbuka) kirim GPS tiap ±30 dtk ke POST /api/technician/requests/{id}/location {lat,lng,accuracy} → live_eta {lat,lng,updated_at,eta_seconds,distance_meters,arrival_at}; ETA via Google Routes API maks 1x/menit (lib/eta.py), None jika kunci/Routes API tidak aktif. live_eta dihapus saat status berubah; publik hanya saat on_the_way. Pelanggan: EtaCard 'Tiba ± HH.MM' atau fallback 'lokasi diperbarui X menit lalu' + tautan peta.
23. Jadwal ulang pelanggan: tombol 'Tidak bisa hadir' di notifikasi pengingat & dialog detail (status pending/accepted/assigned) → POST /api/service-requests/{id}/reschedule {preferred_date ≥ hari ini, time_slot} langsung berlaku; teknisi tetap kecuali ia punya kunjungan lain di slot itu (→ dilepas, status assigned→accepted). presence_confirmed_at direset, customer_rescheduled_at diisi (lencana 'Dijadwal ulang pelanggan' di antrean), notifikasi 'Jadwal berhasil diubah'.
24. Tanda tangan: SignaturePad (canvas) di dialog 'Selesai + foto' & penyelesaian di detail teknisi; diunggah sebagai foto PNG → signature_photo_id. Teknisi wajib tanda tangan ATAU signature_skip_reason (≥3) → 400 bila tidak; operator opsional. Pelanggan melihat tanda tangan di 'Catatan pengerjaan'.
25. Garansi 30 hari: warranty_until diturunkan dari waktu event completed + 30 hari (tidak disimpan). Dialog pelanggan: kartu 'Garansi aktif · N hari lagi' / 'Masa garansi berakhir'; 'Klaim garansi' (sekali, selama aktif) → POST /api/service-requests/{id}/warranty-claim {description ≥5, preferred_date, time_slot} → permintaan baru pending is_free+is_warranty tertaut (parent_request_id), warranty_claim di asal, notifikasi.
26. Peta teknisi (operator, tab 'Peta'): GET /api/technician/live-map → teknisi on_the_way yang punya live_eta; Leaflet + OpenStreetMap (tanpa kunci), refresh 15 dtk, daftar di samping.
27. Bukti servis PDF: GET /api/service-requests/{id}/proof.pdf[?download=true] (reportlab, lib/proof_pdf.py; hanya status completed, 400 lainnya) berisi data pekerjaan, catatan, foto sebelum/sesudah (maks 4), garansi, rating, tanda tangan / alasan. Tombol 'Unduh bukti PDF' (attachment) & 'Cetak' (inline, tab baru) di dialog pelanggan dan detail teknisi.
28. Klaim garansi oleh operator: di detail pekerjaan asal yang punya warranty_claim → kartu WarrantyClaimAdmin (status klaim, deskripsi, pilih teknisi (default teknisi awal), tanggal, waktu) → POST /api/technician/requests/{claim_id}/reschedule.
29. Batas kunjungan: technicians.max_per_slot (default 3, 1–10) diatur di tab Akun (PUT /api/operator/accounts/technicians/{technician_id}/capacity, tercatat di Riwayat akun 'capacity_changed'). Jadwal ulang pelanggan: GET /api/service-requests/{id}/slot-availability?date= → slot penuh dinonaktifkan; POST reschedule ke slot penuh → 409 (teknisi tidak lagi dilepas).
30. Rute di peta: GET /api/technician/map-stops?date= → kunjungan hari itu + urutan rute + lat/lng via Google Geocoding API (cache koleksi geocodes; gagal dicoba ulang setelah 10 mnt). Peta operator: pin bernomor per teknisi (warna), garis putus-putus rute, daftar per teknisi; pesan 'Aktifkan Geocoding API' bila ditolak Google.
31. (lama) Teknisi: Ringkasan (Baru/Aktif/Selesai/Dibatalkan), filter status, antrean, panel detail (data pelanggan, foto, tindakan: Terima, Tetapkan teknisi, langkah berikutnya, ubah status manual, garis waktu).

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


## Pembayaran (biaya kunjungan + pelunasan) — Xendit / MODE SIMULASI
- Aturan: pelanggan membayar **biaya kunjungan pertama** (satu tarif, default Rp 50.000, diatur super admin; 0 = nonaktif) online saat memesan. Pesanan berstatus `awaiting_payment` dan TIDAK masuk antrean/kalender sampai dibayar; setelah lunas → `pending` + notifikasi "Pembayaran diterima".
- Teknisi/operator mengirim **rincian biaya** (baris item + catatan) saat status assigned/on_the_way/in_progress (`POST /api/technician/requests/{id}/estimate`, bisa direvisi selama belum diputuskan). Pelanggan menyetujui/menolak di dialog pesanan (`POST /api/service-requests/{id}/estimate/decision`).
  - Setuju → `fee_outcome=credited`, `balance_due = total − biaya kunjungan` (min 0); pelanggan bayar sisa via tombol "Bayar sisa tagihan".
  - Tolak → `fee_outcome=forfeited` (hangus sebagai pengganti transport), pesanan `cancelled`.
- Servis berbayar tidak bisa ditandai `completed` sebelum rincian biaya disetujui. Kunjungan ulang/klaim garansi gratis: `payment=null`.
- Checkout: `POST /api/service-requests/{id}/payments/{visit|balance}/checkout` → `invoice_url`. Halaman kembali `/pembayaran?request_id&kind` polling `.../refresh` (server menanyakan status ke Xendit; redirect tidak dipercaya). Webhook Xendit: `POST /api/payments/xendit/webhook` (verifikasi header `x-callback-token` vs `XENDIT_CALLBACK_TOKEN`, cek jumlah, idempoten).
- Tanpa `XENDIT_SECRET_KEY` → **MODE SIMULASI (MOCK)**: invoice_url = `/bayar-simulasi/{id}/{kind}`, tombol bayar memanggil `POST /api/payments/simulate/...` (ditolak 403 bila Xendit aktif). Memasang kunci otomatis beralih ke Xendit nyata.
- Model: `ServiceRequest.payment: PaymentInfo {visit_fee, visit, estimate, balance_due, balance, fee_outcome, attempts}` (backend/models/payment.py ↔ frontend/src/lib/servis.ts).
- PDF bukti servis menampilkan rincian biaya, potongan kunjungan, dan status pelunasan.

## Peran super admin
- Role `superadmin` (pemilik): semua kemampuan operator + tab **Keuangan** (atur biaya kunjungan, ringkasan bulanan: diterima, dipotong, hangus, menunggu keputusan, sisa belum dibayar, daftar transaksi) + tab **Operator** (buat akun operator, reset sandi sementara, aktif/nonaktif). Endpoint `/api/superadmin/*` (403 untuk operator).

## Lokasi pelanggan (Bagikan lokasi)
- Di langkah alamat formulir pesan, tombol "Bagikan lokasi" memakai geolocation browser → titik tampil di embed Google Maps → disimpan sebagai `customer_location {lat,lng,accuracy}`.
- Teknisi: tombol "Rute ke pelanggan" (Google Maps navigasi dari posisi teknisi ke titik GPS; fallback alamat). Rute harian, ETA, urutan otomatis, dan peta operator memakai titik GPS bila ada.

## Profil usaha, peringatan slot, laporan bulanan
- Operator (tab Akun) mengatur nama/alamat/telepon/logo usaha (`/api/operator/business`) → tampil di kepala setiap PDF bukti servis.
- Notifikasi "Servis selesai" pelanggan menampilkan tautan unduh PDF bukti.
- Saat menugaskan/menjadwal ulang teknisi ke slot yang penuh, operator melihat peringatan (`/api/operator/slot-load`), penugasan tetap diizinkan.
- Tab Rute: unduh laporan bulanan .xlsx (`/api/operator/reports/monthly.xlsx?month=YYYY-MM`): kunjungan selesai, penilaian, klaim garansi, ringkasan teknisi.

## Kuitansi, pengingat pelunasan, ekspor keuangan
- Setiap pembayaran lunas (kunjungan/pelunasan) membuat notifikasi `kind=receipt` (`payment_kind`) dengan tautan PDF kuitansi `GET /api/service-requests/{id}/receipt/{visit|balance}.pdf` (400 bila belum lunas). Kuitansi juga bisa diunduh dari panel Pembayaran di dialog pesanan.
- Pengingat pelunasan: pesanan `completed` dengan `balance_due>0` dan belum lunas → notifikasi `payment_reminder` (dibuat lazy saat aplikasi pelanggan memuat notifikasi; diulang maks. 1×/24 jam via `balance_reminded_at`) dengan tombol bayar, plus kartu pengingat di bagian "Lacak servis".
- Super admin: tombol "Unduh Excel" di tab Keuangan → `GET /api/superadmin/finance.xlsx?month=YYYY-MM` (sheet Ringkasan + Transaksi).

## Diskon pelanggan setia, pengembalian dana, grafik pendapatan
- Pelanggan setia = nomor telepon (dinormalisasi, +62→0) dengan ≥ `loyalty_threshold` (default 3) servis berbayar selesai. Saat memesan: `payment.loyalty` disimpan; jika `loyalty_free_visit` → biaya kunjungan 0 (langsung `pending`), dan `loyalty_percent` (default 10%) otomatis jadi `estimate.discount`. Sisa = total − diskon − biaya kunjungan. Pengaturan di tab Keuangan (super admin). Pratinjau: `GET /api/payments/loyalty?phone=`.
- Pengembalian: `POST /api/superadmin/requests/{id}/refund {method: manual|xendit, reference, note}` hanya bila pesanan `cancelled`, biaya kunjungan lunas, `fee_outcome=held` (dibatalkan bengkel, bukan ditolak pelanggan). Manual wajib referensi transfer → langsung `refunded`. Xendit: `POST /refunds` (invoice_id, IDEMPOTENCY-KEY), status pending → webhook `refund.succeeded/failed` di endpoint webhook yang sama; ditolak bila mode simulasi / metode tidak mendukung (mis. VA). Pelanggan diberi notifikasi.
- Keuangan: `daily[]` (biaya kunjungan, pelunasan, dikembalikan per hari WIB) → grafik batang; total diterima = bayar − dikembalikan; Excel punya sheet "Harian".
