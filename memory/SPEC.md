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
- Akun super admin: parno86@gmail.com (pemilik) dan servisrumah2026@gmail.com (dibuat otomatis saat startup lewat lib/auth.py EXTRA_SUPERADMINS, sandi awal standar, wajib ganti saat login pertama). Akun super admin tidak bisa dihapus dari tab Operator.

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

## Kode promo, kartu poin setia, target pendapatan, antrean ringkas
- Kode promo (super admin, tab Keuangan): `GET/POST /api/superadmin/promos`, `PATCH /api/superadmin/promos/{id}/active`. Kode unik (huruf besar), jenis `percent` (≤90%) atau `amount` (Rp), periode `starts_on..ends_on` (WIB), kuota opsional `max_uses`, `used` naik atomik saat pesanan dibuat. Pelanggan cek kode via `GET /api/payments/promo?code=` lalu mengirim `promo_code` saat membuat pesanan → `payment.promo` (snapshot). Saat rincian biaya dikirim: `estimate.promo_discount` digabung dengan diskon setia (total potongan maks. = total). Sisa = total − diskon setia − promo − biaya kunjungan. Contoh kode: LEBARAN (15%), HEMAT25 (Rp 25.000, kuota 2, habis).
- Kartu poin setia di halaman pelanggan (bagian Lacak servis): progres "X dari N servis menuju diskon" memakai nomor telepon pesanan terbaru di perangkat (`GET /api/payments/loyalty`).
- Target pendapatan bulanan: `PaymentSettings.monthly_target` (0 = tanpa target, contoh saat ini Rp 5.000.000). Grafik batang harian punya garis target harian (target ÷ jumlah hari); grafik akumulasi menampilkan pendapatan bersih vs laju target + garis target, plus bilah progres %.
- Antrean operator/teknisi: daftar & detail masing-masing scroll sendiri (sticky, tinggi layar) sehingga halaman tidak memanjang; urutan "Perlu tindakan dulu" (keluhan terbuka → baru → dikonfirmasi → menunggu bayar → lapangan → selesai), "Jadwal terdekat" (dengan judul per tanggal), "Terbaru"; mode Ringkas/Lengkap; 20 item per halaman + "Tampilkan 20 lagi"; tombol ↑/↓ untuk berpindah item; di ponsel ada "Kembali ke antrean".

## Banner promo, hadiah kangen, penugasan cepat
- Banner promo di atas hero halaman utama: `GET /api/payments/promos/active` (kode publik, aktif, dalam periode, kuota tersisa). Tombol "Pakai" mengisi kode ke formulir pesanan (divalidasi otomatis di langkah konfirmasi); tombol salin.
- Hadiah kangen (win-back): pelanggan setia (≥ ambang servis selesai) yang pesanan terakhirnya ≥ `winback_days` (default 60) hari lalu otomatis mendapat kode pribadi `KANGEN-XXXXX` (persen `winback_percent` default 15%, berlaku `winback_valid_days` default 30 hari, sekali pakai, `phone_key` = hanya nomor penerima). Dibuat lazy & idempoten saat aplikasi pelanggan memuat notifikasi (maks. 1 kode per periode diam), dikirim sebagai notifikasi `kind=promo` (`promo_code`) dengan tautan `/?promo=KODE` yang mengisi formulir. Cek kode: `GET /api/payments/promo?code=&phone=`. Awalan `KANGEN-` dicadangkan. Pengaturan di tab Keuangan; tabel promo bisa menampilkan kode kangen (Pribadi · nama).
- Penugasan cepat: di antrean operator, baris pesanan `pending`/`accepted` tanpa teknisi punya dropdown "Tugaskan cepat"; mengecek `/api/operator/slot-load` dulu, bila slot penuh tampil peringatan + "Tetap tugaskan".

## WhatsApp hadiah kangen, efektivitas promo, tugaskan massal
- WhatsApp Cloud API (Meta, Graph v26.0) — lib/whatsapp.py. Env: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` (secret), opsional `WHATSAPP_TEMPLATE_NAME` (default `winback_promo`), `WHATSAPP_TEMPLATE_LANGUAGE` (default `id`). Template HARUS disetujui Meta (kategori Marketing) dengan 4 variabel body: {{1}} nama depan, {{2}} kode, {{3}} diskon %, {{4}} berlaku sampai. Nomor dikirim format 62xxx.
- Hanya manual oleh super admin (tab Keuangan → "Kirim hadiah kangen via WhatsApp"): `GET /api/superadmin/winback` (kandidat: pelanggan setia, pesanan terakhir ≥ winback_days, kode terbuka bila ada, status WA), `POST /api/superadmin/winback/send {phone_keys}` → buat/pakai ulang kode KANGEN pribadi (+ notifikasi in-app) lalu kirim template; simpan `wa_sent_at/wa_message_id/wa_error` di promo_codes. 400 bila WhatsApp belum dikonfigurasi. Kode in-app lazy tetap berjalan.
- Efektivitas promo: `GET /api/superadmin/promo-report?month=` (opsional) → per kode: pesanan, disetujui (konversi %), selesai, batal, potongan diberikan, pendapatan masuk (kunjungan+pelunasan lunas − pengembalian), rasio pendapatan/potongan. Kode KANGEN digabung satu baris.
- Tugaskan massal (operator): centang baris antrean berstatus pending/accepted/assigned (atau "Pilih semua yang tampil") → bar melayang: pilih teknisi → `POST /api/operator/bulk-assign {request_ids, technician_id, force}`. Tanpa force, slot yang akan melebihi `max_per_slot` dikembalikan (`needs_confirmation`) tanpa perubahan → "Tetap tugaskan". Item tidak valid dilaporkan di `skipped`.

## Kabar status WhatsApp & saran teknisi otomatis
- Formulir pesanan: centang "Kirim kabar via WhatsApp" (`whatsapp_opt_in`, default true).
- Saat status berubah ke `on_the_way` / `completed`, `apply_status` menjalankan tugas latar `lib/whatsapp.send_status_update` (tidak memblokir). Template Utility yang harus disetujui Meta: `status_on_the_way` ({{1}} nama depan, {{2}} teknisi, {{3}} kode, {{4}} link lacak) dan `status_completed` ({{1}} nama depan, {{2}} kode, {{3}} link PDF bukti). Nama bisa diganti via env `WHATSAPP_TEMPLATE_ON_THE_WAY` / `WHATSAPP_TEMPLATE_COMPLETED`. Hasil dicatat di `ServiceRequest.wa_log` (sent/failed/skipped + alasan) dan tampil di detail pesanan staf. Tanpa token → `skipped: WhatsApp belum dihubungkan`.
- Saran teknisi: `GET /api/operator/requests/{id}/suggestions` (operator) → peringkat skor 0–100 = keahlian (cocok 50 / umum 25 / lain 0, kata utuh dari kategori vs specialty) + sisa kapasitas slot (maks 30, slot penuh −40) + jarak (maks 20, ≤25 km; dari posisi langsung teknisi yang sedang berangkat atau kunjungan lain hari itu; tanpa data = 10). Titik pelanggan: GPS dibagikan atau geocode alamat. Tampil sebagai chip "Disarankan" di Tugaskan cepat (klik = tugaskan, cek slot) dan di detail pesanan (klik = pilih teknisi).

## Tugaskan otomatis penuh, balasan WhatsApp SETUJU/TOLAK, kinerja teknisi
- Tugaskan otomatis (`lib/auto_assign.py`): saat pesanan masuk `pending` (setelah biaya kunjungan dibayar, atau langsung bila gratis/pelanggan setia) sistem menugaskan saran teratas yang slotnya belum penuh dan skornya ≥ `auto_assign_min_score` (default 60). Pengaturan `auto_assign_enabled` (default aktif) di tab Keuangan super admin. Tercatat di riwayat ("Ditugaskan otomatis ke X (skor N)") dan `auto_assigned_score` → label "Otomatis" di antrean. Gagal/tidak memenuhi → tetap di antrean.
- Skor saran kini juga memakai tingkat selesai teknisi (60 hari, ≥3 pekerjaan tertutup: maks 10 poin; tanpa data 5).
- WhatsApp rincian biaya: saat teknisi mengirim/merevisi rincian, template `estimate_ready` ({{1}} nama, {{2}} kode, {{3}} total, {{4}} sisa bayar; isi: "balas SETUJU atau TOLAK") dikirim di latar (env `WHATSAPP_TEMPLATE_ESTIMATE`).
- Webhook masuk `GET/POST /api/whatsapp/webhook` (routers/whatsapp_webhook.py): verifikasi `hub.verify_token` = `WHATSAPP_VERIFY_TOKEN`; POST wajib `X-Hub-Signature-256` HMAC dengan `WHATSAPP_APP_SECRET` (401 bila salah); dedup per message id (`wa_inbound`). Teks/tombol "SETUJU/YA/OK/LANJUT" → setujui, "TOLAK/TIDAK/BATAL [alasan]" → tolak (biaya kunjungan hangus) pada pesanan terbaru nomor itu yang rinciannya menunggu; teks lain → balasan petunjuk. Balasan teks bebas dikirim (dalam jendela 24 jam). Tercatat `wa_log` kind `reply`.
- Kinerja teknisi: `GET /api/operator/technician-performance?days=7|30|90` → ditugaskan, selesai, batal, tingkat selesai, rata-rata tiba (on_the_way→in_progress), tepat waktu (mulai sebelum akhir slot), rating. Kartu di tab Rute.

## Papan peringkat bulanan & atur ulang otomatis
- `GET /api/technician/leaderboard?month=YYYY-MM` (semua login: operator, super admin, teknisi; default bulan ini WIB). Per teknisi berdasarkan tanggal kunjungan di bulan itu: selesai, tuntas (selesai+batal), tingkat selesai, tepat waktu, rating. Skor = rata-rata(tingkat selesai, tepat waktu) ×100; wajib ≥3 tuntas (`eligible`). Peringkat 1 yang eligible = **Teknisi Teladan** (`is_champion`). UI: tab "Peringkat" (components/Leaderboard.tsx), baris teknisi yang login ditandai "Anda".
- Libur teknisi (`technician_leaves`): `GET/POST /api/technician/leaves`, `DELETE /api/technician/leaves/{id}`. Teknisi hanya mengelola liburnya sendiri; operator untuk siapa saja. Tidak boleh tanggal lampau / bertumpuk (409). UI: panel di tab Kalender (components/LeavePanel.tsx). Teknisi libur dikeluarkan dari saran/tugaskan otomatis; tugaskan manual/massal/jadwal ulang ke teknisi libur ditolak (400).
- Atur ulang otomatis (`lib/reassign.py`): kunjungan belum dimulai (pending/accepted/assigned) dipindah ke saran teratas lain (slot kosong, skor ≥ `auto_assign_min_score`) saat: (1) teknisi dinonaktifkan (opsi lepas kunjungan; juga on_the_way/in_progress), (2) libur disimpan untuk tanggal kunjungan, (3) operator jadwal ulang ke slot yang melebihi kapasitas atau ke tanggal libur teknisi, (4) kapasitas slot teknisi diturunkan (semua slot mendatang). Riwayat: "Dipindah otomatis dari X ke Y — alasan (skor N)". Tanpa pengganti → status accepted, teknisi dikosongkan, `needs_reassign` = alasan → label "Perlu teknisi baru" di antrean (dihapus saat ditugaskan lagi).

## Tautan "Panel teknisi" di halaman umum
- Disembunyikan untuk pengunjung/pelanggan. Home memanggil `GET /api/auth/session` (200, `null` bila tidak login staf) dan baru menampilkan tautan di menu atas & footer bila yang masuk teknisi/operator/super admin. Halaman login staf tetap di `/teknisi/login` (akses via URL langsung).

## Foto akun, alamat login rahasia, WhatsApp akun baru
- Foto akun staf (`users.photo_id`, keluaran `photo_url` di UserPublic/TechnicianAccount/OperatorAccount). Unggah lewat `/api/photos`, lalu `PUT /api/auth/me/photo` (pemilik akun) atau `PUT /api/operator/accounts/technicians/{technician_id}/photo` (operator untuk teknisi). Menu akun kanan atas (components/AccountMenu.tsx): foto, nama, peran, ganti/hapus foto, ganti sandi, keluar. Foto (atau inisial) tampil di daftar akun teknisi dan operator. Pelanggan tanpa foto/akun.
- Alamat login rahasia (`settings.staff_access`: login_path, default_password): `GET/PUT /api/superadmin/staff-access` (kartu di tab Operator). Publik `GET /api/auth/login-gate?path=` → allowed. Route `/:loginPath` & `/teknisi/login` → pages/StaffLoginGate.tsx: form login hanya di alamat yang benar; lainnya menampilkan Home. /teknisi/login hanya berlaku bila alamat rahasia kosong. Perangkat mengingat alamat login terakhir (localStorage) untuk redirect saat keluar/sesi habis; tidak diketahui → "/".
- Akun teknisi baru: sandi boleh dikosongkan → sandi awal standar. Respons `AccountCreated` (login_url, initial_password, whatsapp). WhatsApp template `staff_welcome` (env WHATSAPP_TEMPLATE_STAFF_WELCOME; {{1}} nama, {{2}} tautan login, {{3}} email, {{4}} sandi awal) dikirim ke nomor teknisi; tanpa kredensial Meta → "skipped" dan dialog menampilkan data untuk diteruskan manual.

## Kunci login & profil teknisi untuk pelanggan
- Login staf: 5 kali salah sandi (per email, dalam 30 menit) → `login_attempts.locked_until` = +10 menit, `POST /api/auth/login` membalas 429 "Akun dikunci…" (termasuk sandi benar) hingga waktu habis; pesan 401 menampilkan sisa percobaan. Login sukses menghapus hitungan.
- Pelanggan: `GET /api/service-requests/{id}/technician` → TechnicianProfile (nama, keahlian, foto, rata-rata rating, jumlah ulasan; tanpa nomor HP) atau null bila belum ditugaskan/dibatalkan. Kartu `AssignedTechnicianCard` di dialog lacak pesanan.
- Panel staf: tombol "Keluar" terlihat langsung di header (`header-logout-button`), selain di menu akun.
- Buka kunci manual: `TechnicianAccount.locked_until` (dari login_attempts). Operator `POST /api/operator/accounts/technicians/{technician_id}/unlock` menghapus kunci & hitungan salah sandi, dicatat di riwayat akun (aksi `unlocked`). UI: kotak kuning "Login terkunci sampai …" + tombol "Buka kunci" di kartu akun teknisi.
- Ulasan di kartu lacak: TechnicianProfile.reviews = 3 ulasan tertulis terbaru (bintang, teks, nama depan + inisial pelanggan, tanggal).

## Peringatan akun terkunci, buka kunci operator, balasan ulasan
- `staff_alerts` (lib/staff_alerts.py): saat akun terkunci (5x salah sandi) dibuat alert `account_locked`. Teknisi → audiens operator (operator + super admin melihat); operator/super admin → audiens superadmin. `GET /api/staff-alerts` (operator/superadmin; 14 hari, `read`, `still_locked`), `POST /api/staff-alerts/read-all`. UI: lonceng di header (StaffAlertsBell, polling 20 dtk, toast untuk alert baru, tombol "Buka kunci" bila masih terkunci; dibaca saat panel ditutup).
- Super admin: `OperatorAccount.locked_until` + `POST /api/superadmin/operators/{user_id}/unlock` (operator & super admin). Kotak "Terkunci sampai…" + "Buka kunci" di daftar operator.
- Balasan ulasan: `ServiceRating.reply/reply_by_name/replied_at`; `PUT /api/technician/requests/{id}/rating-reply` {reply} (operator; kosong = hapus; balasan pertama → notifikasi pelanggan). Tampil di RatingDisplay (pelanggan, hasil bagikan, panel staf) dan di ulasan kartu teknisi (`TechnicianReview.reply`). Form "Balas ulasan" di detail pesanan panel operator.

## Email pelanggan, template balasan, filter "Belum dibalas"
- Form pesan (langkah kontak): kolom Email opsional (`ServiceRequestCreate.email`, "" bila kosong, divalidasi format). Tampil di detail pesanan staf (mailto) dan bisa dicari di antrean.
- Template balasan cepat di form "Balas ulasan" (frontend `replyTemplates` di ServiceRating.tsx): 3 pilihan untuk 4–5★, 2 untuk 3★, 3 untuk 1–2★; memakai nama depan pelanggan, nama teknisi, kategori; sekali klik mengisi kotak (tetap bisa diedit).
- Filter antrean "Belum dibalas" (operator): `GET /api/technician/requests?rating=unreplied` → pesanan berulasan tanpa balasan.

## Email kuitansi & bukti servis, template balasan, pengingat ulasan
- Email (Emergent managed Resend; lib/email.py, env EMERGENT_EMAIL_KEY + EMAIL_FROM_NAME=ServisRumah; link PDF memakai APP_URL). Otomatis bila pelanggan mengisi email: kuitansi saat pembayaran kunjungan/pelunasan diterima (lib/payments mark paid), bukti servis saat status completed. Isi = tautan unduh PDF (bukan lampiran — proxy tidak mendukung lampiran). Log per pesanan `email_log` (sent/failed/skipped). Kirim ulang: `POST /api/technician/requests/{id}/send-email` {kind: receipt_visit|receipt_balance|proof} (operator). UI: kartu "Email ke pelanggan" di detail pesanan operator.
- Template balasan disimpan `settings.reply_templates` (bawaan di lib/reply_templates.py). `GET /api/technician/reply-templates` (operator), `PUT/DELETE /api/superadmin/reply-templates` (simpan / kembali ke bawaan). Placeholder {nama} {teknisi} {alat}; tone positive(4–5★)/neutral(3★)/negative(1–2★). Editor di tab Operator (super admin).
- Lonceng: `StaffAlertList.unreplied_reviews`; badge = peringatan belum dibaca + ulasan belum dibalas; baris "N ulasan belum dibalas" membuka antrean dengan filter Belum dibalas.

## Email konfirmasi, pengingat pelunasan, ringkasan harian pemilik (cron)
- Konfirmasi pesanan: dikirim (background) saat pesanan dibuat bila email diisi — ringkasan, jadwal, alamat, status biaya kunjungan, tombol "Lacak pesanan" → `APP_URL/?lacak={id}` (Home menyimpan id ke perangkat & membuka dialog).
- Cron platform `.emergent/crons.yml` `daily-0700-wib` (07.00 Asia/Jakarta) → `POST /api/cron/daily` (Bearer WEBHOOK_CRON_SECRET, idempotent via `cron_runs.run_id`, kerja di background — lib/daily_jobs.py):
  - Pengingat pelunasan: servis selesai + `balance_due>0` + pelunasan belum dibayar + ada email → maks 3 email (hari ke-1, 3, 7 setelah selesai), dihitung dari `email_log` kind `balance_reminder`.
  - Ringkasan harian kemarin (WIB) ke `settings.owner_report.email` (bawaan parno86@gmail.com): pendapatan (kunjungan/pelunasan), pesanan baru/selesai/batal, ulasan baru + rata-rata, ulasan belum dibalas, total sisa tagihan. `GET/PUT /api/superadmin/owner-report`, `POST /api/superadmin/owner-report/send` (kirim sekarang). Kartu di tab Keuangan.
- Kirim ulang manual juga untuk `order_confirmation` dan `balance_reminder`.

## Subdomain khusus staf
- `settings.staff_access.staff_host` (sekarang `tim.servisrumah.com`), diatur super admin di kartu "Alamat login staf". `GET /api/auth/login-gate?path=&host=` (host = window.location.hostname) → {allowed, staff_host}. Aturan (lib/staff_access.gate): di staff_host → login terbuka di `/` (RootGate), `/teknisi/login`, dan alamat rahasia; di domain merek lain (servisrumah.com, www.…) → login tidak pernah tampil; host lain (pratinjau/emergent.host/localhost) → hanya alamat rahasia (`/masuk-tim-sr26`) agar tidak terkunci sebelum DNS aktif. Tautan login di WA akun baru = https://{staff_host}/.
- (Revisi) Sebelum subdomain aktif, alamat rahasia berlaku juga di domain utama servisrumah.com. Penutupan otomatis alamat rahasia: kunjungan asli ke subdomain staf (header Host/X-Forwarded-Host = staff_host, bukan ?host= palsu) menyetel `staff_access.staff_host_live_at` → setelah itu alamat rahasia ditolak di SEMUA host (termasuk pratinjau). Darurat: `POST /api/superadmin/staff-access/reopen-secret` (tombol di kartu akses staf). Ganti staff_host → live_at direset.
- Halaman login di subdomain staf: tampilan tim (logo bisnis bila ada, sapaan "Selamat pagi/siang/sore/malam, Tim {brand}!", tanpa tautan ke beranda pelanggan). LoginGate berisi brand_name & logo_url hanya di staff host.
- Pengingat jadwal H-1: cron 07.00 WIB juga mengirim email `visit_reminder` ke pelanggan yang kunjungannya besok (status pending/accepted/assigned, ada email; sekali per tanggal) berisi jadwal, alamat, nama teknisi. Bisa dikirim manual dari kartu email.

## Konfirmasi hadir via email, logo, domain publik
- Email pengingat H-1 punya 2 tombol: "Ya, saya ada di rumah" → `{site}/?hadir={id}` (Home memanggil `POST /api/service-requests/{id}/confirm-presence` yang sudah ada, toast, membuka dialog) dan "Perlu ganti jadwal" → `?lacak={id}`. Jadwal ulang oleh operator kini juga mereset `presence_confirmed_at`.
- Logo bawaan: backend/assets/logo.png (dipakai PDF bila belum ada logo bisnis) dan frontend/public/logo.png (header email, login tim bila logo bisnis kosong). Logo bisnis yang diunggah (OperatorSettings) tetap diutamakan di PDF & login tim.
- lib/site.py `public_site_url()`: tautan pelanggan (email, WA, kembali dari pembayaran) memakai env PUBLIC_SITE_URL=https://servisrumah.com; di pod pratinjau tetap host pratinjau.
- Env bawaan akses staf untuk database baru (produksi): STAFF_HOST=tim.servisrumah.com, STAFF_LOGIN_PATH=masuk-tim-sr26 (nilai di DB menang setelah disimpan).

## Konfirmasi HADIR via WhatsApp & peringatan belum konfirmasi
- Cron 07.00: untuk kunjungan besok yang belum konfirmasi, selain email juga WhatsApp template `visit_reminder` (env WHATSAPP_TEMPLATE_VISIT_REMINDER; {{1}} nama, {{2}} kode, {{3}} jadwal, {{4}} teknisi; isi template: "Balas HADIR bila Anda ada di rumah") ke pelanggan opt-in. Tanpa kredensial Meta → wa_log "skipped".
- Webhook WA: balasan diawali HADIR/ADA → `presence_confirmed_at` pada kunjungan terdekat (pending/accepted/assigned, tanggal ≥ hari ini) milik nomor itu; wa_log kind `presence`; notifikasi in-app; balasan teks terima kasih. SETUJU/TOLAK tetap seperti sebelumnya.
- `GET /api/operator/unconfirmed-visits?date=` (default besok WIB) → total kunjungan + yang belum konfirmasi (dengan status pengingat email/WA). Kartu kuning di tab Rute (operator) dengan tombol Telepon & WhatsApp (wa.me dengan pesan siap kirim). Badge "Belum konfirmasi hadir" di setiap stop rute (hari ini/besok).

## PWA khusus tim ("ServisRumah Tim")
- frontend/public/tim.webmanifest (start_url /teknisi?app=tim, standalone, ikon tim-icon-192/512/maskable), sw-tim.js (network only, halaman offline sederhana).
- lib/staffPwa.ts `useStaffPwa()`: manifest + meta Apple hanya ditempel saat halaman staf terbuka (login & panel) — halaman pelanggan tidak menawarkan pemasangan. Komponen InstallStaffApp: banner di halaman login, tombol "Pasang di HP" di header panel; Chrome/Android pakai prompt asli, iPhone/lainnya panduan langkah. Saat dibuka tanpa sesi, /teknisi mengarah ke alamat login yang diingat perangkat.

## Akun pemilik
- Super admin = parno86@gmail.com (lib/auth.SUPERADMIN_LOGIN; sandi awal Pemilik123!). Akun lama pemilik@servisrumah.id dipindah otomatis ke email ini saat start (data & sandi tetap). Super admin punya semua kemampuan operator, jadi tidak ada akun operator terpisah dengan email yang sama (email unik per akun). Bila TECHNICIAN_EMAIL = email pemilik, seed operator dilewati.

## Akun contoh dinonaktifkan
- `retire_demo_accounts()` (lib/auth.py, saat startup, sekali per database): operator teknisi@servisrumah.id + teknisi Andi/Budi/Citra → active=false, sesi dihapus, kunjungan terbuka dipindah via reassign_many (atau "perlu teknisi baru"). Seed tidak lagi membuat akun operator dari .env maupun teknisi contoh. Super admin tetap bisa mengaktifkan ulang dari panel.

## Notifikasi HP tim (Web Push)
- Kunci VAPID: dari .env (VAPID_PRIVATE_KEY/VAPID_PUBLIC_KEY) bila ada, kalau tidak dibuat sekali & disimpan di `settings._id="vapid"`.
- `push_subscriptions {endpoint (unik), user_id, keys}`; `push_log` riwayat kirim. Endpoint: GET /api/push/config, POST /api/push/subscribe, /unsubscribe, /test (user dari sesi).
- Dikirim ke teknisi saat: status jadi "assigned" (manual, cepat, massal, otomatis, reassign — lewat apply_status), teknisi diganti operator, jadwal diubah operator, jadwal diubah pelanggan.
- UI: kartu "Nyalakan notifikasi HP" di panel teknisi (PushNotificationsCard); service worker /sw-tim.js menangani push + klik → /teknisi?app=tim. iPhone: wajib pasang aplikasi ke layar utama (iOS 16.4+).

## Lupa kata sandi & lihat kata sandi
- Login tim: tautan "Lupa kata sandi?" → dialog email → POST /api/auth/forgot-password. Jawaban selalu sama (tidak membocorkan email terdaftar). Untuk akun tim aktif: sandi sementara `SR-xxxxxxxx` dikirim via Emergent Managed Email; sandi baru hanya diganti SETELAH email terkirim; must_change_password=true, sesi lama & kunci login dihapus; jeda 5 menit per akun (429). Gagal kirim → 503 dengan saran minta reset ke operator.
- Semua kolom kata sandi memakai PasswordInput (ikon mata lihat/sembunyikan).

## Email asli teknisi, notifikasi operator, pengingat berangkat
- Tab Akun: tombol "Ubah email" (PUT /api/operator/accounts/{user_id}/email, unik → 409, dicatat "Email login diubah"). Email berakhiran @servisrumah.id ditandai "Email contoh". Form tambah teknisi meminta email asli.
- Operator & super admin juga bisa menyalakan notifikasi HP (kartu yang sama). Push "Pesanan baru butuh teknisi" saat pesanan lunas biaya kunjungan tapi tidak tertugaskan otomatis (lib/auto_assign.py), dan "Perlu teknisi pengganti" saat reassign tidak menemukan pengganti (lib/reassign.py). Tag "needs-tech" agar HP menimpa notifikasi lama.
- Cron `departure-reminder` "30 0,3,6 * * *" UTC = 07.30/10.30/13.30 WIB → POST /api/cron/departure → lib/push.departure_reminders(): kunjungan hari ini, slot yang mulai ≤45 menit lagi, status assigned → push ke teknisi, ditandai departure_reminded_at (reset saat jadwal diubah).

## Daftar jadi teknisi & peran Asesor
- Publik: /daftar-teknisi (tautan di footer beranda). Isian: nama, HP/WA, email, kota/area, keahlian (kategori layanan), lama & cerita pengalaman, pendidikan terakhir, pelatihan, foto diri + KTP (wajib, foto), ijazah/sertifikat/dokumen lain (foto/PDF, maks 6), persetujuan data.
- API: POST /api/applications/files (publik, 5 MB, koleksi applicant_files terpisah), POST /api/applications (publik; tolak bila email sudah akun tim atau ada pendaftaran pending dengan email/HP sama). Reviewer (operator/superadmin/assessor): GET /api/applications?status=, GET /api/applications/files/{id} (KTP hanya untuk reviewer), POST /{id}/approve (buat akun teknisi via provision_technician, sandi awal standar, foto diri → foto profil, email + WA data login), POST /{id}/reject (catatan wajib ≥5 huruf, email ke pendaftar). Klaim atomik status pending → tidak bisa diputus dua kali.
- Email: konfirmasi diterima, disetujui (data login), ditolak (alasan). Push "Pendaftar teknisi baru" ke operator, super admin, asesor.
- Peran `assessor`: dibuat super admin di tab Operator (pilih peran). Login di halaman staf yang sama → AssessorWorkspace (hanya penilaian pendaftar + notifikasi HP). Backend membatasi asesor ke /api/auth/, /api/push/, /api/applications (lainnya 403).
- Panel operator/super admin: tab "Pendaftar".
- Tahapan penilaian: POST /api/applications/{id}/interview (jenis wawancara/uji praktik/keduanya, tanggal ≥ hari ini, jam, tempat, catatan → email undangan ke pendaftar), POST /{id}/assessment (5 kriteria 1–5: keahlian, pengalaman, komunikasi, sikap, dokumen → total 0–100; wajib sudah ada jadwal). Approve WAJIB jadwal + skor (400 bila belum). Tolak boleh kapan saja.
- Publik cek status: /daftar-teknisi/status → POST /api/applications/status {code, email} (keduanya harus cocok, else 404). Menampilkan tahap (ditinjau / wawancara dijadwalkan / menunggu keputusan / disetujui / ditolak + alasan) dan jadwal wawancara; skor & catatan internal tidak ditampilkan. Tautan dari halaman daftar, layar sukses, dan email konfirmasi/undangan.

## Panel tim di beranda, pengingat wawancara, sambutan teknisi baru
- Beranda: tombol "Panel tim" di header (juga di HP) + tautan footer, hanya bila GET /api/auth/session mengembalikan staf yang login.
- Cron harian 07.00 WIB juga menjalankan send_interview_reminders(): pendaftar pending dengan interview.date = besok → email (send_application_interview reminder=True) + WhatsApp template `interview_reminder` ({{1}} nama, {{2}} jenis, {{3}} tanggal & jam, {{4}} tempat; WHATSAPP_TEMPLATE_INTERVIEW_REMINDER). Sekali per tanggal (interview_reminded_for), status di interview_reminder_status. Penilai melihat "pengingat H-1 sudah dikirim".
- UserPublic.needs_welcome (teknisi tanpa welcomed_at). Panduan 4 langkah (pasang aplikasi, notifikasi, alur pekerjaan, profil/lokasi/libur) tampil setelah ganti sandi wajib; "Mulai bekerja"/"Lewati"/tutup → POST /api/auth/me/welcomed.
- Konfirmasi hadir wawancara: saat dijadwalkan dibuat `attend_token` rahasia (tidak pernah dikirim di API reviewer). Email undangan & pengingat H-1 punya tombol "Saya akan hadir" → /daftar-teknisi/hadir?t=… (pendaftar harus menekan tombol, bukan otomatis) → POST /api/applications/attend {token} → interview_confirmed_for = tanggal jadwal saat ini (jadwal ubah → perlu konfirmasi ulang), push ke penilai. Penilai melihat "Pendaftar konfirmasi akan hadir"; halaman cek status juga.
- Kalender wawancara: tab "Kalender wawancara" di panel Pendaftar (GET /api/applications semua status), tampilan bulan, warna: belum konfirmasi / konfirmasi / bentrok (<60 menit, sesama pending) / sudah diputuskan; klik → detail. Form jadwal menampilkan jadwal lain di tanggal itu + peringatan bentrok (tetap boleh disimpan).
- Minta jadwal lain: halaman /daftar-teknisi/hadir punya tombol "Tidak bisa? Minta jadwal lain" → POST /api/applications/reschedule-request {token, date (≥ besok), time, reason} → reschedule_request {…, for_date}, konfirmasi hadir dihapus, push ke penilai. Penilai melihat kotak kuning + "Pakai usulan ini" (isi form jadwal); menyimpan jadwal baru menghapus reschedule_request & attendance. Kalender: kuning = minta jadwal lain. Cek status: "Permintaan jadwal lain sedang ditinjau".
- Daftar hadir: POST /api/applications/{id}/attendance {present} hanya pada/after tanggal wawancara (400 sebelum). Skor penilaian WAJIB attendance.present (400 bila belum). Kalender: hijau tua = hadir, abu coret = tidak datang.

## Tab Akun: tabel, edit, hapus
- Tombol Kartu/Tabel (pilihan disimpan di localStorage `sr-accounts-layout`). Tabel: foto+nama, keahlian, telepon, email (tanda "contoh"), maks/slot, status/terkunci, aksi (Edit, reset sandi, buka kunci, nonaktif/aktifkan, Hapus). Kartu juga punya Edit & Hapus.
- PUT /api/operator/accounts/technicians/{technician_id} {name, phone, specialty} (nama ikut ke akun login; riwayat "Data teknisi diubah"). Dialog Edit juga mengganti email via PUT /{user_id}/email.
- DELETE /api/operator/accounts/technicians/{technician_id}: kunjungan aktif dipindah via reassign_many, user/sesi/push/lock dihapus, roster ditandai deleted=true (disembunyikan dari semua daftar; riwayat servis/rating tetap). Konfirmasi UI: ketik nama depan. Riwayat "Akun dihapus".
- Ekspor: GET /api/operator/accounts/export.xlsx (operator/super admin) → sheet "Teknisi": nama, keahlian, telepon, email, status, terkunci, maks/slot, wajib ganti sandi. Tombol "Unduh Excel" di tab Akun.
- Tab Operator: Daftar/Tabel (localStorage `sr-operators-layout`), Edit (PUT /api/superadmin/operators/{id} {name, email, role operator|assessor}; ganti email/peran → sesi dihapus), Hapus (DELETE /api/superadmin/operators/{id}, ketik nama depan; super admin tidak bisa dihapus → 404).
- Hapus massal: bilah "Bersihkan akun contoh & uji" di tab Akun → "Pilih akun contoh & uji" (email @servisrumah.id / @example.com / @resend.dev atau tanpa login; pindah ke tampilan tabel), centang/hapus centang per baris atau pilih semua, "Hapus terpilih (n)" → dialog ketik HAPUS → POST /api/operator/accounts/technicians/bulk-delete {technician_ids} (logika sama dengan hapus satuan).

## SEO / Google
- Domain kanonik https://www.servisrumah.com (apex 308 → www). public/robots.txt (Disallow /api/, /teknisi, /daftar-teknisi/hadir; alamat login rahasia sengaja tidak disebut) + public/sitemap.xml (/, /daftar-teknisi, /daftar-teknisi/status).
- index.html: judul & deskripsi berkata kunci servis AC/kulkas/mesin cuci/kompor, Open Graph (logo), JSON-LD HomeAndConstructionBusiness (areaServed Indonesia). Canonical per halaman (Home, Daftar teknisi). Halaman staf (login, dashboard, asesor) render <meta robots noindex>.
- Verifikasi Google Search Console: file public/googlef27661db6b45705e.html (isi 1 baris "google-site-verification: googlef27661db6b45705e.html"), properti https://www.servisrumah.com. Jangan dihapus.

## Buku panduan training (PDF)
- frontend/public/panduan-f71dae75663a/Panduan-Training-ServisRumah.pdf (68 hlm, tautan tidak dipublikasikan/ tidak ada di sitemap). Dibuat dengan skrip di /tmp/guide (reportlab + screenshot Playwright dari pratinjau dengan data contoh). Isi: per peran + kerangka adegan video.

## SEO performa & konten beranda
- src/content/homeSeo.ts = satu sumber teks beranda (tentang, layanan, keunggulan, cara pesan, FAQ). Dirender oleh components/HomeAbout.tsx (sebelum footer) dan disuntik sebagai HTML statis ke #root + JSON-LD FAQPage lewat plugin `servisrumah-home-seo` di vite.config.ts (transformIndexHtml).
- App.tsx: halaman selain beranda/login di-lazy-load (React.lazy + Suspense) → bundle utama ~287 KB (dulu ~1,5 MB). build.minify/cssMinify eksplisit; banner lisensi CSS dibuat satu baris.

## Halaman layanan, area & ulasan pilihan (SEO lokal Bandung Raya)
- src/content/landing.ts: SERVICE_PAGES (servis-ac/kulkas/mesin-cuci/kompor) & AREA_PAGES (kota-bandung, kabupaten-bandung, kabupaten-bandung-barat, kota-cimahi, kabupaten-sumedang). Rute /layanan/:slug (pages/ServiceLanding) & /area/:slug (pages/AreaLanding); slug tak dikenal → beranda.
- Saat build, plugin vite `servisrumah-home-seo` (closeBundle) menulis dist/layanan/<slug>/index.html & dist/area/<slug>/index.html dengan title/description/canonical/OG/FAQ JSON-LD + teks statis sendiri. sitemap.xml memuat semua URL.
- lib/usePageMeta.ts mengatur title/description/canonical/OG di sisi klien (Home, TechnicianApply, landing).
- GET /api/services/featured-reviews?limit=1..12&category_id= → FeaturedReview[] (rating 5 bintang terbaru dengan teks, nama depan tanpa sapaan Ibu/Bapak). FeaturedReviews tampil otomatis di beranda (6) & halaman layanan/area (3); tersembunyi jika kosong.
- Tombol "Pesan teknisi" landing → /?pesan=<category_id>: beranda memilih alat di formulir & menggulir ke sana.

## Kecamatan, Tips, data bisnis & WhatsApp melayang
- content/business.ts: BUSINESS (telp/WA 0812-8052-324 = +628128052324, "Setiap hari 08.00–17.00 WIB"), whatsappUrl(). Dipakai footer beranda, ContactStrip landing, WhatsAppFloat, dan JSON-LD LocalBusiness (businessLd di landing.ts, disuntik plugin vite; tanpa alamat jalan — service-area business, addressLocality Bandung).
- DISTRICT_PAGES (parentSlug): jatinangor, lembang, buahbatu, coblong-dago, antapani, bojongsoang, cimahi-tengah, padalarang → /area/<slug> (AreaLanding; tautan ke induk & dari induk).
- content/articles.ts: 6 artikel → /tips & /tips/:slug (pages/Tips.tsx: TipsIndex, ArticlePage) dengan CTA ke halaman layanan; JSON-LD Article. Semua di-prerender + sitemap.
- WhatsAppFloat di semua halaman LandingLayout (layanan, area, tips) dengan pesan pra-isi per halaman.

## Video "Cara memesan servis" (beranda)
- Super Admin → tab Operator → kartu TutorialVideoAdminCard: unggah/ganti (MP4/WEBM/MOV ≤200 MB, unggah per potongan 8 MB dengan progres), hapus (soft-delete), ubah judul & teks langkah (1–8).
- Backend routers/tutorial_video.py: GET /api/tutorial-video (publik), GET /api/tutorial-video/file/{version} (FileResponse + Range 206; cache lokal /tmp/servisrumah-video, sumber Emergent Object Storage via lib/storage.py, key EMERGENT_LLM_KEY), POST /api/superadmin/tutorial-video/uploads → /{id}/chunk?index= → /{id}/finish, PUT /details, DELETE. Data di db.site_settings {_id:"tutorial_video"}.
- Beranda: tombol "Tonton cara pesan" (TutorialVideoButton) di baris tombol hero, hanya bila video tersedia → dialog video + daftar langkah + "Pesan sekarang"; overlay akhir video "Pesan sekarang / Putar ulang" menggulir ke formulir.
- Sampul: PUT /api/superadmin/tutorial-video/poster {photo_id|null} (gambar via /api/photos) → poster_url dipakai <video poster> & kartu sampul.
- Video juga tampil di semua halaman /layanan/* dan /area/* (TutorialVideoSection: kartu sampul + 4 langkah → dialog sama; "Pesan sekarang" → /?pesan=<kategori>).
- Statistik: POST /api/tutorial-video/events {event: open|play|complete|booked, session_id (localStorage sr_tutorial_session), page} — unik per sesi+event di db.tutorial_events; "booked" dikirim saat pesanan dibuat ≤7 hari setelah play (sr_tutorial_watched_at). GET /api/superadmin/tutorial-video/stats?days= → TutorialStats, tampil di kartu admin (7/30/90 hari).

## Slider flyer & video promo (beranda)
- Super Admin → tab Operator → AdsAdminCard: unggah banyak file (JPG/PNG/WEBP ≤8 MB, MP4/WEBM/MOV ≤50 MB, maks. 12), keterangan, naik/turun urutan, sembunyikan/tampilkan, hapus.
- Backend routers/ads.py (db.ad_items, Emergent Object Storage): GET /api/ads (aktif), GET /api/ads/file/{id} (Range, cache /tmp), GET/PATCH/DELETE /api/superadmin/ads[/{id}], POST /api/superadmin/ads/reorder, POST /api/superadmin/ads/{upload_id}/finish. Unggah per potongan lewat POST /api/superadmin/uploads + /{id}/chunk (alias generik dari endpoint video tutorial).
- Beranda: AdSlider di bawah kartu gambar hero "Servis panggilan ke rumah" — thumbnail kecil 4:5 (3 di HP, 4 di laptop, geser + panah), klik → dialog besar (gambar/video autoplay) dengan panah sebelumnya/berikutnya & penghitung, tanpa tombol aksi. Tersembunyi jika kosong.

## Slider promo — jadwal tayang, geser otomatis, statistik
- Each ad has optional `starts_on` / `ends_on` (YYYY-MM-DD, WIB, inclusive). Public `GET /api/ads` returns only active items inside their window; admin list shows `schedule_status` (live/scheduled/ended/hidden). `PUT /api/superadmin/ads/{id}/schedule` (400 if end < start; nulls = always on).
- `POST /api/ads/{id}/view {session_id}` (public, 204) when a visitor opens an item large: `opens` += 1, unique viewers via `ad_views` (ad_id+session_id from browser localStorage). Admin card shows "Dibuka N× · M pengunjung" per item + total.
- Homepage strip auto-advances one thumbnail every 4 s, loops, pauses on hover/touch/open viewer and on prefers-reduced-motion.
- Favicon / apple-touch-icon now generated from public/logo.png (ServisRumah logo), cache-busted with ?v=2.
- Chunked uploads (tutorial video + slider) are stored in MongoDB (`upload_sessions` + `upload_chunks`, 8 MB chunks, TTL 1 day) via backend/lib/chunked_upload.py — production has multiple backend replicas, so local temp files broke multi-chunk uploads ("Sesi unggah tidak ditemukan").
- Promo slider video limit is 100 MB (images 8 MB); admin card shows an upload progress bar with percentage (per 8 MB chunk, last 5% = server save).
- Slider video thumbnails autoplay muted + loop (AutoplayThumb sets the muted attribute + play() for Safari/iOS); clicking opens large with sound/controls. Downloadable static flyers (1080×1350) at /flyer-sr/ (flyer-1-servis-ac.jpg, flyer-2-promo-lebaran.jpg, flyer-3-semua-layanan.jpg, Flyer-ServisRumah.zip).
- WhatsApp Status / Instagram Story versions (1080×1920, content kept inside the story safe zone) at /flyer-sr/story-1-servis-ac.jpg, story-2-promo-lebaran.jpg, story-3-semua-layanan.jpg, Story-ServisRumah.zip.

## Data Usaha (business profile) — Super Admin → tab Operator (first card)
- One record `db.settings {key:"business"}`: name, address, phone, logo_photo_id, whatsapp (normalized 62…), days_label, opens, closes, region, maps_url.
- `GET /api/operator/business` (operator+), `PUT /api/operator/business` (**super admin only**, 422 on invalid WA/time/maps URL). Public `GET /api/business` → PublicBusiness (+ hours_label "Setiap hari 08.00–17.00 WIB").
- Used by proof/receipt PDF header, public footer (address + maps link, phone, WhatsApp, hours), landing contact strip, WhatsApp float button, and the LocalBusiness JSON-LD (`<script id="business-ld">` pre-rendered with defaults from src/content/business.ts, replaced at runtime by BusinessLdSync).
- Card moved from Akun tab (operators) to Super Admin. Old template placeholders (Jl. Merdeka… / 0812-3456-7890) are treated as empty/default.
- Queue filter "Belum lunas" (operator/super admin): `GET /api/technician/requests?payment=unpaid` → payment.balance_due > 0 and payment.balance.status != paid, excluding awaiting_payment/cancelled; combinable with status chips and search; summary line shows the total outstanding.
- Photo uploads (`POST /api/photos`, used by booking damage photos, after-photos, avatars, logo): raw limit 20 MB; backend/lib/photo_normalize.py (Pillow + pillow-heif) converts HEIC/HEIF → JPEG, applies EXIF rotation and downsizes to ≤ 2560 px (files > 1.5 MB re-encoded JPEG q85). Legacy stored HEIC photos are converted on first GET. HEIC sent as octet-stream with .heic name is accepted.
- Super admin `POST /api/superadmin/service-requests/bulk-delete {ids}` permanently removes orders + their notifications + photos (used once on 4 Nov 2026 to prune production sample orders to 2 per status: 102 deleted).
- Time display: Mongo returns naive UTC datetimes (serialized without zone). frontend/src/lib/api.ts parseJson marks zone-less ISO timestamps as UTC ("Z"); formatDateTime and lock-time labels always render in APP_TIME_ZONE = Asia/Jakarta (WIB). Date-only strings are untouched.

## WhatsApp otomatis (provider gateway, e.g. Bizeto) — Super Admin → tab Operator
- Generic HTTP gateway (backend/lib/wa_gateway.py): settings `db.settings {key:"wa_gateway"}` (send_url https, auth_header, auth_scheme, phone_field, message_field, phone_format 62/+62/0, body_format json/form, extra_fields JSON, enabled). Token = secret **WA_GATEWAY_TOKEN** (never in DB). HTTP 200 with {status:false} counts as failure.
- 13 events with editable texts + on/off (`db.settings {key:"wa_templates"}`), defaults in backend/lib/wa_notify.py EVENTS: welcome / order_received (first vs repeat phone), payment_visit + payment_balance (kuitansi PDF link), technician_assigned, on_the_way, estimate, visit_reminder (H-1), balance_reminder (1/3/7 days), completed (bukti PDF + rating link); technician: tech_new_job, tech_schedule_changed, tech_depart_reminder. Placeholders {nama} {kode} {layanan} {jadwal} {lacak} {kuitansi} …
- Customer sends respect `whatsapp_opt_in`; logged on order wa_log (kind = event) + global `wa_outbox` (masked numbers). When gateway not ready → existing Meta Cloud API template path (lib/whatsapp.py) or skipped.
- Endpoints (super admin): GET/PUT /api/superadmin/whatsapp/gateway, POST /test {phone}, GET /templates, PUT /templates/{event}, GET /outbox. Staff welcome + interview reminder also go via the gateway when ready.
- Incoming replies (SETUJU/TOLAK/HADIR) only work through the Meta webhook; not wired for the gateway.
- Manual WhatsApp from order detail ("Kirim WhatsApp" button, components/ManualWhatsApp.tsx): `POST /api/technician/requests/{id}/whatsapp {text}` (operators, super admin, assigned technician; 400 when gateway not ready) → gateway send, logged as wa_log kind "manual" ("oleh <nama>") + wa_outbox. 5 preset texts; "Buka di WhatsApp" wa.me fallback.
- Editable quick messages for the "Kirim WhatsApp" dialog: `db.settings {key:"wa_quick_messages"}` (max 12 {label,text}, placeholders {nama} {kode} {layanan} {jadwal} {teknisi} filled client-side). GET /api/technician/wa-quick-messages (staff), GET/PUT/DELETE(reset) /api/superadmin/whatsapp/quick-messages. Editor = "Pesan siap pakai" in the WhatsApp otomatis card.
- Provider in use: BiZETO (bizeto.samkarsa.com). Gateway config (set on production 30 Nov 2026): send_url https://bizeto.samkarsa.com/api/v1/gateway/send/text, header X-API-Key (no scheme), JSON fields phone (62…) + message; status endpoint GET /api/v1/gateway/status. Test send OK; "enabled" left OFF for the owner to switch on.

### WhatsApp gateway — BiZETO preset (30 Nov 2026)
- Koneksi penyedia card has an "Isi otomatis: BiZETO" button (testid `wa-gateway-preset-bizeto`) filling send URL `https://bizeto.samkarsa.com/api/v1/gateway/send/text`, header `X-API-Key` (no prefix), fields `phone`/`message`, JSON, 62 format.
- Provider HTTP 404/405 now returns readable "Alamat API salah (HTTP …)" instead of raw nginx HTML.

### Booking location is REQUIRED (30 Nov 2026)
- Step 2 of the wizard blocks "Lanjut" until a point is set; backend `POST /api/service-requests` returns 422 if `customer_location` is null.
- `GeoPoint.source`: "" | gps | pin | link | occupant. Four ways (tabs in `LocationShare`):
  - **Saya di lokasi** – browser GPS.
  - **Geser pin** – `PinPicker` (Leaflet/OSM, lazy) + `GET /api/location/search?q=` (Nominatim proxy, Indonesia only); tap map / drag pin.
  - **Link Maps** – `POST /api/location/resolve-link {url}`; accepts raw "lat, lng", long Google Maps URLs, and maps.app.goo.gl short links (redirects followed manually, Google hosts only).
  - **Minta penghuni** – `POST /api/location-requests {address}` → token (48h TTL, collection `location_requests`); booker sends `/bagikan-lokasi/:token` via WhatsApp/copy; occupant page `PUT /api/location-requests/{token}` with GPS; booking form polls `GET /api/location-requests/{token}` every 4s and auto-fills.

### Fix: WhatsApp on new booking without email (30 Nov 2026)
- `lib/email.send_wa_for_document()` sends the WA twin of a customer document; `create_service_request` calls it even when email is blank (previously the welcome/order_received WA only fired when an email was given).

### Customer cancellation (30 Nov 2026)
- `POST /api/service-requests/{id}/cancel {reason: fixed_myself|schedule|price|other_service|wrong_order|other, note}` — allowed while status ∈ awaiting_payment, pending, accepted, assigned (409 once on_the_way or closed). Stores `cancelled_by="customer"`, `cancel_reason` (label + note).
- Paid visit fee keeps `fee_outcome="held"` → appears as refundable in Super Admin › Keuangan (existing refund flow); customer gets in-app "Pengembalian dana diproses" (2×24 jam kerja).
- WA templates (editable): `cancelled` (customer, placeholders {alasan} {dana}) and `tech_job_cancelled` (technician); push to assigned technician.
- UI: "Batalkan pesanan" in customer RequestDetailDialog → `CustomerCancel.tsx` dialog (reason required; note required for "Alasan lain").

### WA gateway fallback (30 Nov 2026)
- Preview and production have SEPARATE databases; gateway settings saved in preview do not reach production.
- `lib/wa_gateway.get_config()`: when WA_GATEWAY_TOKEN is a BiZETO key (`bzt_…`) and the saved send URL is blank → uses verified BiZETO defaults with enabled=true; when a BiZETO dashboard URL was pasted → corrects URL/header/fields (keeps saved enabled). A valid saved URL with enabled=false is respected.

### Nomor tembusan operator (1 Dec 2026)
- Collection `wa_cc_contacts {id, name, phone(0…), note (area, for future geo routing), active, created_at}`; unlimited. Super admin CRUD: `GET/POST /api/superadmin/whatsapp/cc-contacts`, `PUT/DELETE /cc-contacts/{id}` (phone validated, duplicates 409).
- Audience "staff" templates (editable/toggle like others): op_new_order (create), op_needs_tech (auto_assign no match / reassign flagged), op_payment (mark_paid), op_cancelled (customer cancel), op_rescheduled (customer reschedule), op_estimate_declined, op_on_the_way, op_completed (apply_status). `wa_notify.notify_staff/spawn_staff` sends to every active contact; placeholders incl. {hp} {peta} {panel} {status} {nama_kontak}.
- UI: `WaCcContacts.tsx` inside WhatsApp otomatis card (toggle, Uji, edit, delete) + template group "Ke operator / nomor tembusan".

### Riwayat kiriman WA — search & filters (1 Dec 2026)
- `GET /api/superadmin/whatsapp/outbox?q=&status=sent|failed|skipped&technician=&date_from=YYYY-MM-DD&date_to=` (WIB days). `q` matches customer name, request code, customer phone (any format 08/62/+62, separators ok) and recipient `phone_digits` (stored on new outbox rows). Filtered → up to 200 rows, unfiltered → latest 30.
- Each row is enriched from service_requests: customer_name, customer_phone, technician_name, plus audience (pelanggan/teknisi/tembusan).

### Queue ↑/↓ navigation (1 Dec 2026)
- Operator/technician queue: on-screen buttons `technician-queue-prev/next` + keyboard ↑/↓ (also from the queue search box and checkboxes; ignored in textareas, selects and other inputs) move the selected order.
- Queue sort: "Terbaru"/"Terlama" toggle (`technician-queue-sort-newest/oldest`) + select options action|schedule|newest|oldest; applies to every status tab; default "newest" (Terbaru on top); saved per device in localStorage `servisrumah.queue-sort-v2`.
- Queue cards show "Masuk <hari, tgl bln thn · jam WIB> · x lalu" (`queue-received-{id}`, blue when < 30 min); detail header shows the same, larger (`technician-detail-created`). Helpers `formatReceived`, `timeAgo` in lib/servis.ts.

### SEO (2 Dec 2026)
- Production host serves exact files only (unknown paths → /index.html). So crawlable/canonical URLs are `/layanan/<slug>.html`, `/area/<slug>.html`, `/tips.html`, `/tips/<slug>.html`; vite `closeBundle` writes both `<path>.html` and legacy `<path>/index.html`, and regenerates `dist/sitemap.xml` from `staticLandingPages()`. Routes strip `.html` from `:slug`; `/tips.html` route added. All internal links use `.html`.
- Keyword focus (Bandung Raya): servis rumah, servis/perbaikan AC, kulkas, mesin cuci, servis alat — in titles, H1, descriptions, meta keywords, geo meta (ID-JB, Bandung).

### Cancellation refund policy / Syarat & Ketentuan (2 Dec 2026)
- `GET /api/service-requests/{id}/cancel-preview` → CancelPreview {cancellable, fee_paid, outcome none|refund|forfeit, visited, refund_amount, admin_fee, admin_fee_percent}. `visited` = estimate exists OR status_history has on_the_way/in_progress.
- Customer cancel: visited → fee_outcome "forfeited" (hangus); not visited & paid → bank details REQUIRED (bank_name, account_number 5–20 digits, account_name), stored as `payment.refund_request` {amount = fee − 10% admin, admin_fee}; stays "held" → refundable in Super Admin › Keuangan. Reason "other" requires note (server-validated).
- Refund dialog shows bank details & 90% amount; Xendit (full) refund blocked for customer-cancel refunds. Finance: partial refund counts refund.amount as refunded and the admin fee as forfeited.
- `/syarat-ketentuan` page (Terms.tsx); linked in footer, cancel dialog, and wizard step 4.
- Full Syarat & Ketentuan + Kebijakan Privasi (21 pasal, legal bases: KUHPerdata, UUPK 8/1999, UU ITE, UU PDP 27/2022, PP 71/2019, PP 80/2019, UU 7/2011, UU 24/2009) in `frontend/src/content/terms.ts` (TERMS_VERSION) rendered by `/syarat-ketentuan` with TOC; business identity from Data Usaha.
- Booking requires explicit consent: wizard step 4 checkbox `service-request-terms-checkbox`; backend 422 unless `terms_accepted`; order stores `terms_version` (backend TERMS_VERSION, keep in sync) + `terms_accepted_at`.
- Data Usaha `google_review_url` (validated Google link) → WA placeholder `{ulasan_google}` (full sentence, empty when unset) appended to default "completed" template.

## Filter waktu antrean
- Antrean punya filter cepat "Masuk": Semua waktu, Hari ini, Kemarin, Minggu ini (Senin–hari ini), Bulan ini, Rentang tanggal (dari–sampai). Dihitung di server dengan hari kalender WIB.
- API: GET /api/technician/requests?period=today|yesterday|week|month|range&date_from=YYYY-MM-DD&date_to=YYYY-MM-DD (berdasarkan created_at; rentang terbalik → 422). Bisa digabung dengan status, pencarian, dan filter lain.
