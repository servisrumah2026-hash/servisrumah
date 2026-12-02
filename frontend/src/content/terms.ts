/**
 * Syarat & Ketentuan + Kebijakan Privasi ServisRumah.
 * Bump TERMS_VERSION (and backend models/service.py TERMS_VERSION) whenever the substance changes:
 * orders store the version the customer agreed to.
 */
import type { PublicBusiness } from "@/content/business";

export const TERMS_VERSION = "2026-12-02";
export const TERMS_EFFECTIVE = "2 Desember 2026";

export interface TermsSection {
  id: string;
  title: string;
  /** Short legal basis shown under the heading. */
  basis?: string;
  items: string[];
}

export function termsSections(b: PublicBusiness): TermsSection[] {
  return [
    {
      id: "definisi",
      title: "Pasal 1 — Definisi",
      items: [
        `"ServisRumah", "Kami" adalah penyedia layanan servis dan perbaikan alat rumah tangga panggilan yang mengelola situs www.servisrumah.com, beralamat di ${b.address}.`,
        `"Pelanggan", "Anda" adalah orang perseorangan yang cakap hukum (berusia minimal 18 tahun atau sudah menikah) yang memesan layanan melalui Situs.`,
        `"Teknisi" adalah tenaga servis yang ditugaskan ServisRumah untuk mendatangi lokasi Pelanggan.`,
        `"Layanan" adalah pemeriksaan (diagnosa), servis, perawatan, dan/atau perbaikan AC, kulkas, mesin cuci, kompor, dan alat rumah tangga lain yang tersedia di Situs.`,
        `"Biaya Kunjungan" adalah biaya yang dibayar di muka untuk penjadwalan dan kedatangan Teknisi. "Rincian Biaya" adalah perkiraan biaya jasa dan suku cadang yang disusun Teknisi setelah pemeriksaan di lokasi.`,
        `"Pesanan" adalah permintaan Layanan yang dibuat Pelanggan melalui Situs dan tercatat dengan kode pesanan (SRV-xxxxxx).`,
      ],
    },
    {
      id: "persetujuan",
      title: "Pasal 2 — Persetujuan & Keberlakuan",
      basis: "KUHPerdata Pasal 1320 & 1338; UU No. 11/2008 jo. UU No. 1/2024 tentang ITE; PP No. 71/2019 (PSTE)",
      items: [
        "Dengan mencentang kotak persetujuan dan mengirim Pesanan, Anda menyatakan telah membaca, memahami, dan menyetujui Syarat & Ketentuan ini. Persetujuan elektronik ini sah dan mengikat sebagai kontrak elektronik.",
        "Syarat & Ketentuan ini disusun dalam Bahasa Indonesia yang jelas. Bila ada bagian yang kurang dipahami, Anda dapat bertanya kepada Kami sebelum memesan.",
        "Versi Syarat & Ketentuan yang berlaku untuk suatu Pesanan adalah versi yang Anda setujui pada saat Pesanan dibuat; versi dan waktu persetujuan tersimpan pada data Pesanan.",
        "Bila ada ketentuan yang dinyatakan tidak berlaku oleh hukum, ketentuan lainnya tetap berlaku sepenuhnya.",
      ],
    },
    {
      id: "identitas",
      title: "Pasal 3 — Identitas & Kontak Penyedia Layanan",
      basis: "PP No. 80/2019 tentang Perdagangan Melalui Sistem Elektronik (PMSE)",
      items: [
        `Nama usaha: ${b.name}. Alamat: ${b.address}.`,
        `Telepon/WhatsApp layanan & pengaduan: ${b.phone}. Jam layanan: ${b.hours_label}.`,
        `Wilayah layanan: ${b.region}.`,
      ],
    },
    {
      id: "pesanan",
      title: "Pasal 4 — Pemesanan & Kewajiban Data yang Benar",
      items: [
        "Pelanggan wajib mengisi nama, nomor WhatsApp, alamat lengkap, dan titik lokasi yang benar serta keluhan alat dengan jujur. Foto kerusakan sangat dianjurkan.",
        "Bila Pelanggan memesan untuk alamat lain (misalnya rumah orang tua), Pelanggan bertanggung jawab memastikan ada orang dewasa yang berwenang di lokasi dan telah menyetujui kedatangan Teknisi.",
        "Pesanan dinyatakan diterima setelah Biaya Kunjungan dibayar (bila berlaku) dan dikonfirmasi oleh sistem. Kami dapat menolak atau membatalkan Pesanan yang datanya tidak benar, berada di luar wilayah layanan, atau terindikasi penyalahgunaan, dengan pengembalian dana penuh bila sudah membayar.",
      ],
    },
    {
      id: "layanan",
      title: "Pasal 5 — Pelaksanaan Layanan & Rincian Biaya",
      basis: "UU No. 8/1999 tentang Perlindungan Konsumen (UUPK) Pasal 4 & Pasal 7",
      items: [
        "Teknisi datang sesuai jadwal dan rentang waktu yang dipilih. Status Pesanan, identitas Teknisi, dan perkiraan kedatangan dapat dipantau di Situs.",
        "Teknisi memeriksa alat lalu mengirim Rincian Biaya (jasa dan suku cadang) melalui Situs. Perbaikan hanya dikerjakan setelah Pelanggan menyetujui Rincian Biaya. Tanpa persetujuan, tidak ada biaya tambahan yang dibebankan.",
        "Bila di tengah pekerjaan ditemukan kerusakan lain, Teknisi wajib meminta persetujuan baru atas biaya tambahan sebelum mengerjakannya.",
        "Teknisi mendokumentasikan foto sebelum dan sesudah pekerjaan sebagai bukti kondisi alat.",
        "Bila alat tidak dapat diperbaiki atau suku cadang tidak tersedia, Teknisi menjelaskan alasannya; Pelanggan hanya dikenai Biaya Kunjungan sebagai biaya pemeriksaan dan transportasi.",
      ],
    },
    {
      id: "harga",
      title: "Pasal 6 — Harga & Pembayaran",
      basis: "UU No. 7/2011 tentang Mata Uang Pasal 21; UUPK Pasal 7",
      items: [
        "Semua harga dinyatakan dalam Rupiah. Harga mulai yang tercantum di Situs adalah perkiraan; harga akhir mengikuti Rincian Biaya yang Anda setujui.",
        "Biaya Kunjungan dipotong dari total tagihan bila Anda menyetujui Rincian Biaya.",
        "Pembayaran sah hanya melalui metode yang tersedia di Situs atau rekening resmi atas nama usaha ServisRumah. Demi keamanan Anda, jangan mentransfer ke rekening pribadi Teknisi; laporkan kepada Kami bila ada permintaan tersebut.",
        "Bukti pembayaran/kuitansi elektronik tersedia di halaman Pesanan dan dapat dikirim lewat email/WhatsApp.",
      ],
    },
    {
      id: "jadwal",
      title: "Pasal 7 — Jadwal, Keterlambatan & Ganti Jadwal",
      items: [
        "Pelanggan dapat mengganti jadwal sendiri melalui Situs selama Teknisi belum berangkat.",
        "Bila Teknisi berhalangan atau terlambat lebih dari 2 jam dari rentang waktu yang dijanjikan, Kami akan memberi tahu Pelanggan dan menawarkan jadwal pengganti, Teknisi pengganti, atau pembatalan dengan pengembalian Biaya Kunjungan 100%.",
        "Bila Pelanggan tidak berada di lokasi atau Teknisi tidak dapat masuk ke lokasi pada jadwal yang disepakati tanpa pemberitahuan sebelumnya, kunjungan dianggap telah dilakukan.",
      ],
    },
    {
      id: "pembatalan",
      title: "Pasal 8 — Pembatalan & Pengembalian Dana",
      basis: "UUPK Pasal 4 huruf h & Pasal 7 huruf f–g",
      items: [
        "Pelanggan dapat membatalkan sendiri melalui Situs selama Teknisi belum berangkat, dengan memilih alasan pembatalan. Setelah Teknisi berangkat, pembatalan dilakukan dengan menghubungi Kami lewat WhatsApp.",
        "Teknisi BELUM melakukan kunjungan: Biaya Kunjungan dikembalikan 90% melalui transfer ke rekening yang Pelanggan isi saat membatalkan. Potongan 10% merupakan biaya administrasi atas proses penjadwalan, penugasan Teknisi, dan biaya transaksi pembayaran.",
        "Teknisi SUDAH melakukan kunjungan (telah datang ke lokasi, memeriksa alat, atau mengirim Rincian Biaya): Biaya Kunjungan tidak dikembalikan karena telah digunakan untuk waktu, transportasi, dan pemeriksaan oleh Teknisi.",
        "Pembatalan oleh pihak ServisRumah (misalnya Teknisi berhalangan atau di luar wilayah layanan): Biaya Kunjungan dikembalikan 100% tanpa potongan.",
        "Pengembalian dana diproses paling lambat 2×24 jam kerja setelah pembatalan dan dikonfirmasi melalui Situs/WhatsApp. Pelanggan wajib memastikan nama bank, nomor rekening, dan nama pemilik rekening benar; Kami akan menghubungi Pelanggan bila transfer gagal.",
        "Bila Pelanggan menolak Rincian Biaya setelah pemeriksaan, Biaya Kunjungan tidak dikembalikan sebagai biaya pemeriksaan dan transportasi, dan tidak ada biaya lain yang dibebankan.",
      ],
    },
    {
      id: "suku-cadang",
      title: "Pasal 9 — Suku Cadang",
      items: [
        "Suku cadang yang dipasang adalah suku cadang baru, asli, atau kompatibel yang setara, dan jenisnya disebutkan dalam Rincian Biaya.",
        "Suku cadang lama yang diganti menjadi milik Pelanggan dan dapat diminta untuk disimpan; bila tidak diminta, Teknisi akan membuangnya secara layak.",
      ],
    },
    {
      id: "garansi",
      title: "Pasal 10 — Garansi Servis",
      basis: "UUPK Pasal 7 huruf e, Pasal 25 & Pasal 26",
      items: [
        "Setiap Layanan yang selesai bergaransi 30 hari kalender sejak tanggal selesai, untuk kerusakan yang sama pada bagian yang dikerjakan. Klaim garansi diajukan melalui halaman Pesanan atau WhatsApp.",
        "Klaim garansi yang sah ditangani tanpa biaya jasa dan tanpa Biaya Kunjungan tambahan; suku cadang yang dipasang Kami dan cacat dalam masa garansi diganti tanpa biaya.",
        "Garansi tidak berlaku untuk: kerusakan baru pada bagian lain; kerusakan akibat pemakaian yang tidak sesuai petunjuk, korsleting/tegangan listrik tidak stabil, banjir, kebakaran, atau bencana; alat yang telah dibongkar atau diperbaiki pihak lain setelah servis Kami; serta servis perawatan rutin (misalnya cuci AC) di luar hasil pekerjaan itu sendiri.",
        "Garansi ini tidak mengurangi garansi pabrik yang mungkin masih dimiliki alat Pelanggan.",
      ],
    },
    {
      id: "kewajiban-pelanggan",
      title: "Pasal 11 — Kewajiban Pelanggan",
      basis: "UUPK Pasal 5",
      items: [
        "Memberikan akses yang aman ke alat (termasuk unit outdoor AC), aliran listrik/air yang diperlukan, dan memastikan ada orang dewasa di lokasi selama pekerjaan.",
        "Memberitahukan riwayat kerusakan, perbaikan sebelumnya, dan kondisi berbahaya (misalnya kebocoran gas, kabel terkelupas) secara jujur.",
        "Mengamankan barang berharga serta hewan peliharaan di sekitar area kerja.",
        "Memperlakukan Teknisi dengan baik. Kami berhak menghentikan Layanan bila Teknisi mengalami ancaman, kekerasan, pelecehan, atau kondisi kerja yang membahayakan keselamatan.",
        "Membayar biaya yang telah disetujui sesuai Syarat & Ketentuan ini.",
      ],
    },
    {
      id: "tanggung-jawab",
      title: "Pasal 12 — Tanggung Jawab & Ganti Rugi",
      basis: "UUPK Pasal 19, Pasal 18 & Pasal 28; KUHPerdata Pasal 1365",
      items: [
        "Kami bertanggung jawab atas kerugian yang nyata-nyata timbul akibat kesalahan atau kelalaian Teknisi dalam melaksanakan Layanan, termasuk kerusakan alat atau properti di lokasi kerja.",
        "Ganti rugi dapat berupa perbaikan ulang tanpa biaya, penggantian suku cadang/barang yang sejenis atau setara nilainya, atau pengembalian uang, dan diberikan paling lambat 7 (tujuh) hari setelah klaim disepakati.",
        "Agar dapat diperiksa secara adil, klaim kerusakan disampaikan dengan foto/video dan keterangan kejadian sesegera mungkin, dianjurkan dalam 7 hari sejak Layanan selesai. Dokumentasi foto sebelum–sesudah dari Teknisi dipakai sebagai bahan pembuktian bersama.",
        "Kami tidak bertanggung jawab atas kerusakan yang sudah ada sebelum Layanan (terdokumentasi pada foto sebelum pekerjaan), kerusakan akibat usia pakai/keausan alami alat yang tidak berkaitan dengan pekerjaan Teknisi, atau kerusakan akibat tindakan Pelanggan/pihak lain setelah Layanan selesai.",
        "Ketentuan ini tidak dimaksudkan untuk mengalihkan atau menghapus tanggung jawab Kami yang diwajibkan oleh peraturan perundang-undangan.",
      ],
    },
    {
      id: "perilaku-teknisi",
      title: "Pasal 13 — Standar Perilaku Teknisi",
      items: [
        "Teknisi wajib bersikap sopan, menunjukkan identitas sesuai yang tercantum di Situs, menjaga kebersihan area kerja, dan tidak meminta pembayaran di luar Rincian Biaya yang disetujui.",
        "Pelanggan dapat melaporkan pelanggaran standar perilaku melalui fitur ulasan atau WhatsApp pengaduan; laporan akan ditindaklanjuti dan dirahasiakan.",
      ],
    },
    {
      id: "ulasan",
      title: "Pasal 14 — Ulasan & Konten Pelanggan",
      basis: "UU ITE Pasal 27A & Pasal 28",
      items: [
        "Pelanggan dapat memberi rating dan ulasan secara jujur. Ulasan yang memuat SARA, ujaran kebencian, data pribadi orang lain, atau tuduhan yang tidak berdasar dapat disembunyikan.",
        "Ulasan dan foto hasil pekerjaan dapat ditampilkan di Situs tanpa menampilkan data pribadi Pelanggan (nama disingkat, tanpa alamat/nomor telepon).",
      ],
    },
    {
      id: "privasi",
      title: "Pasal 15 — Kebijakan Privasi & Pelindungan Data Pribadi",
      basis: "UU No. 27/2022 tentang Pelindungan Data Pribadi (UU PDP) Pasal 5–13, 20–22, 32, 46; PP No. 71/2019",
      items: [
        "Data yang dikumpulkan: nama, nomor WhatsApp, email (opsional), alamat dan titik lokasi, foto alat, riwayat Pesanan dan pembayaran, data rekening untuk pengembalian dana, serta ulasan.",
        "Tujuan pemrosesan: melaksanakan Pesanan (penjadwalan, navigasi Teknisi ke lokasi, komunikasi status), pembayaran dan pengembalian dana, garansi, penanganan pengaduan, keamanan, dan kewajiban hukum. Dasar pemrosesan adalah persetujuan Pelanggan dan pelaksanaan perjanjian Layanan.",
        "Lokasi hanya diambil saat Pelanggan atau penghuni rumah membagikannya untuk Pesanan; Kami tidak melacak lokasi Pelanggan di luar itu.",
        "Data hanya dibagikan kepada Teknisi yang ditugaskan (sebatas yang diperlukan), penyedia pembayaran, dan penyedia layanan pengiriman pesan WhatsApp/email yang bekerja atas nama Kami, serta kepada aparat bila diwajibkan hukum. Kami tidak menjual data pribadi.",
        "Pesan WhatsApp mengenai status Pesanan dikirim hanya bila Pelanggan menyetujuinya saat memesan; Pelanggan dapat berhenti kapan saja dengan menghubungi Kami.",
        "Hak Pelanggan sebagai subjek data: mendapatkan informasi, mengakses dan memperoleh salinan, memperbaiki, menghapus, menarik persetujuan, dan mengajukan keberatan. Permintaan akses ditanggapi paling lambat 3×24 jam sejak diterima, melalui kontak pada Pasal 3.",
        "Data Pesanan disimpan selama diperlukan untuk Layanan, garansi, dan kewajiban pencatatan keuangan, lalu dihapus atau dianonimkan. Data rekening pengembalian dana hanya dipakai untuk transfer tersebut.",
        "Kami menerapkan pengamanan yang wajar (akses terbatas untuk petugas, koneksi terenkripsi HTTPS). Bila terjadi kegagalan pelindungan data pribadi, Kami memberi tahu Pelanggan yang terdampak dan lembaga berwenang paling lambat 3×24 jam.",
      ],
    },
    {
      id: "hki",
      title: "Pasal 16 — Hak Kekayaan Intelektual",
      basis: "UU No. 28/2014 tentang Hak Cipta; UU No. 20/2016 tentang Merek",
      items: ["Nama, logo, tampilan, teks, dan foto di Situs adalah milik ServisRumah atau pemberi lisensinya dan tidak boleh digunakan tanpa izin tertulis."],
    },
    {
      id: "kahar",
      title: "Pasal 17 — Keadaan Kahar (Force Majeure)",
      basis: "KUHPerdata Pasal 1244 & 1245",
      items: [
        "Kami tidak dianggap lalai bila Layanan tertunda atau tidak dapat dilaksanakan karena keadaan di luar kendali yang wajar, seperti bencana alam, banjir, kerusuhan, pemadaman listrik luas, wabah, atau kebijakan pemerintah.",
        "Dalam keadaan tersebut Kami akan memberi tahu Pelanggan dan menawarkan jadwal ulang atau pengembalian Biaya Kunjungan 100% bila kunjungan belum dilakukan.",
      ],
    },
    {
      id: "pengaduan",
      title: "Pasal 18 — Layanan Pengaduan",
      basis: "UUPK Pasal 4 huruf d; PP No. 80/2019 tentang PMSE",
      items: [
        `Pengaduan disampaikan melalui WhatsApp ${b.phone} atau fitur di halaman Pesanan dengan menyebutkan kode pesanan.`,
        "Kami menanggapi pengaduan paling lambat 1×24 jam pada hari kerja dan berupaya menyelesaikannya paling lambat 14 hari kerja.",
      ],
    },
    {
      id: "sengketa",
      title: "Pasal 19 — Penyelesaian Sengketa",
      basis: "UUPK Pasal 45–48 & Pasal 52; UU No. 30/1999 tentang Arbitrase dan APS",
      items: [
        "Setiap perselisihan diupayakan diselesaikan terlebih dahulu secara musyawarah untuk mufakat dalam waktu 30 hari sejak pengaduan disampaikan.",
        "Bila musyawarah tidak berhasil, Pelanggan dan Kami dapat menempuh penyelesaian melalui Badan Penyelesaian Sengketa Konsumen (BPSK) setempat atau melalui pengadilan negeri sesuai ketentuan peraturan perundang-undangan.",
      ],
    },
    {
      id: "perubahan",
      title: "Pasal 20 — Perubahan Syarat & Ketentuan",
      basis: "UUPK Pasal 18 ayat (1) huruf g",
      items: [
        "Kami dapat memperbarui Syarat & Ketentuan ini untuk menyesuaikan layanan atau peraturan. Versi baru diumumkan di halaman ini dengan tanggal berlaku.",
        "Perubahan hanya berlaku untuk Pesanan yang dibuat setelah tanggal berlaku versi baru dan tidak berlaku surut terhadap Pesanan yang sedang berjalan.",
      ],
    },
    {
      id: "hukum",
      title: "Pasal 21 — Hukum yang Berlaku",
      basis: "UU No. 24/2009 Pasal 31",
      items: ["Syarat & Ketentuan ini tunduk pada hukum Negara Kesatuan Republik Indonesia dan dibuat dalam Bahasa Indonesia."],
    },
  ];
}

export const LEGAL_BASIS: string[] = [
  "Kitab Undang-Undang Hukum Perdata (Pasal 1320, 1338, 1365, 1244–1245)",
  "UU No. 8 Tahun 1999 tentang Perlindungan Konsumen",
  "UU No. 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik sebagaimana diubah terakhir dengan UU No. 1 Tahun 2024",
  "UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi",
  "PP No. 71 Tahun 2019 tentang Penyelenggaraan Sistem dan Transaksi Elektronik",
  "PP No. 80 Tahun 2019 tentang Perdagangan Melalui Sistem Elektronik",
  "UU No. 7 Tahun 2011 tentang Mata Uang",
  "UU No. 24 Tahun 2009 tentang Bendera, Bahasa, dan Lambang Negara, serta Lagu Kebangsaan",
];
