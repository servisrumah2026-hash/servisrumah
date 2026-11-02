# ServisRumah MVP

## What it does
ServisRumah membantu pelanggan mengajukan jasa servis alat rumah tangga dan melihat status permintaan mereka.

## Data model
- `ServiceCategory`: kategori AC, kulkas, mesin cuci, kompor, dan lainnya.
- `ServiceRequest`: identitas pelanggan, telepon, kategori, keluhan, alamat, tanggal dan slot kunjungan, catatan, kode permintaan, status, dan waktu dibuat.

## Key flows
1. Pelanggan memilih kategori dan keluhan.
2. Pelanggan mengisi nama, nomor telepon, alamat, tanggal, dan slot waktu.
3. Pelanggan meninjau ringkasan lalu mengirim permintaan servis.
4. Permintaan tersimpan ke MongoDB dengan status `pending` dan tampil di bagian Lacak Servis.

## Auth and roles
Tidak ada autentikasi pada MVP ini. Semua permintaan ditampilkan sebagai demo pelanggan pada perangkat yang sama.

## Integrations
Tidak ada integrasi pihak ketiga. WhatsApp/telepon ditampilkan sebagai tautan kontak biasa.