// Homepage descriptive copy. Rendered by <HomeAbout /> and injected as static HTML into
// index.html's #root at build time (vite.config.ts) so crawlers see the text without JS.

import { ALL_AREA_PAGES, SERVICE_PAGES, faqLd, type SeoItem } from "./landing.ts";
import { ARTICLES } from "./articles.ts";
import { BUSINESS, phoneTel } from "./business.ts";

export type { SeoItem };

export const HOME_SEO = {
  intro: {
    eyebrow: "Tentang ServisRumah",
    title: "Jasa servis AC, kulkas, mesin cuci & kompor panggilan ke rumah",
    paragraphs: [
      "ServisRumah adalah layanan servis alat rumah tangga panggilan yang mempertemukan Anda dengan teknisi berpengalaman. Cukup pesan dari HP, pilih tanggal dan jam kunjungan, lalu teknisi datang langsung ke rumah untuk memeriksa dan memperbaiki AC, kulkas, mesin cuci, kompor, maupun alat lain seperti dispenser, microwave, dan pompa air.",
      "Setiap pesanan dikerjakan secara transparan: Anda melihat rincian biaya sebelum perbaikan dimulai, memantau teknisi yang sedang dalam perjalanan, menerima foto sebelum dan sesudah pengerjaan, serta mendapatkan bukti servis digital dengan garansi 30 hari.",
      "Area layanan kami mencakup Bandung Raya: Kota Bandung, Kabupaten Bandung, Kabupaten Bandung Barat, Kota Cimahi, dan Kabupaten Sumedang.",
    ],
  },
  benefits: {
    title: "Kenapa memilih ServisRumah?",
    items: [
      { title: "Teknisi terseleksi", text: "Setiap teknisi melewati seleksi berkas, wawancara, dan uji praktik sebelum menangani rumah pelanggan." },
      { title: "Harga jelas sebelum dikerjakan", text: "Rincian biaya dikirim lewat aplikasi. Perbaikan baru dimulai setelah Anda menyetujuinya, dan biaya kunjungan dipotong dari tagihan." },
      { title: "Pantau progres secara langsung", text: "Status pesanan, jadwal, dan perkiraan kedatangan teknisi tampil real-time, lengkap dengan notifikasi di HP dan email." },
      { title: "Garansi servis 30 hari", text: "Jika kerusakan yang sama muncul lagi dalam 30 hari, ajukan klaim garansi dan teknisi akan memeriksa ulang tanpa biaya." },
      { title: "Pembayaran aman & fleksibel", text: "Bayar dengan QRIS, e-wallet, virtual account, atau kartu. Kuitansi dan bukti servis PDF tersimpan otomatis." },
      { title: "Promo & diskon pelanggan setia", text: "Gunakan kode promo yang sedang berlaku dan nikmati potongan otomatis setelah beberapa kali servis." },
    ] as SeoItem[],
  },
  steps: {
    title: "Cara pesan teknisi di ServisRumah",
    items: [
      { title: "Pilih alat & keluhan", text: "Pilih jenis alat seperti AC atau kulkas, keluhan utama, dan lampirkan foto kerusakan bila ada." },
      { title: "Tentukan jadwal kunjungan", text: "Isi alamat lengkap, pilih tanggal serta slot pagi, siang, atau sore yang paling sesuai." },
      { title: "Bayar biaya kunjungan", text: "Pembayaran online yang aman mengonfirmasi pesanan dan langsung mencarikan teknisi terdekat." },
      { title: "Teknisi datang & memperbaiki", text: "Setujui rincian biaya, teknisi mengerjakan perbaikan, lalu bukti servis dan garansi terbit otomatis." },
    ] as SeoItem[],
  },
  services: {
    title: "Layanan servis yang tersedia",
    items: [
      { title: "Servis AC", text: "Cuci AC, isi freon, AC tidak dingin, AC bocor air, suara bising, hingga bongkar pasang AC split." },
      { title: "Servis kulkas", text: "Kulkas kurang dingin, bunga es berlebih, kompresor bising, bocor air, dan penggantian komponen." },
      { title: "Servis mesin cuci", text: "Mesin cuci tidak berputar, tidak membuang air, bocor, getaran keras, atau muncul kode error." },
      { title: "Servis kompor", text: "Api kecil atau tidak menyala, pemantik mati, selang dan regulator bocor gas pada kompor tanam maupun biasa." },
      { title: "Alat rumah tangga lainnya", text: "Dispenser, microwave, pompa air, water heater, dan perangkat rumah lain dengan konsultasi awal gratis." },
    ] as SeoItem[],
  },
  faq: {
    title: "Pertanyaan yang sering diajukan",
    items: [
      { title: "Berapa biaya servis di ServisRumah?", text: "Harga mulai dari Rp 75.000 untuk AC, Rp 80.000 untuk kompor, Rp 90.000 untuk mesin cuci, dan Rp 100.000 untuk kulkas. Biaya akhir mengikuti rincian pekerjaan yang Anda setujui sebelum perbaikan." },
      { title: "Apakah biaya kunjungan hangus?", text: "Tidak, jika Anda melanjutkan perbaikan. Biaya kunjungan dipotong dari total tagihan. Biaya hanya menjadi pengganti transport bila Anda menolak rincian biaya." },
      { title: "Bagaimana cara melacak teknisi?", text: "Buka bagian Lacak servis di halaman ini. Status pesanan, nama teknisi, dan perkiraan jam tiba akan diperbarui otomatis." },
      { title: "Apakah servis bergaransi?", text: "Ya. Setiap servis yang selesai mendapat garansi 30 hari dan bukti servis digital yang dapat diunduh atau dicetak." },
      { title: "Bagaimana jika saya tidak bisa hadir di jadwal kunjungan?", text: "Anda akan menerima pengingat sehari sebelumnya dan dapat memilih jadwal pengganti langsung dari aplikasi tanpa perlu menelepon." },
      { title: "Saya teknisi, bagaimana cara bergabung?", text: "Klik Daftar jadi teknisi di bagian bawah halaman, lengkapi data diri, pengalaman, dan dokumen. Tim asesor akan menghubungi Anda untuk wawancara." },
    ] as SeoItem[],
  },
};

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function list(title: string, items: SeoItem[], tag: "ul" | "ol" = "ul") {
  const lis = items.map((item) => `<li><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></li>`).join("");
  return `<section><h2>${esc(title)}</h2><${tag}>${lis}</${tag}></section>`;
}

/** Plain semantic HTML placed inside #root; React replaces it on mount. */
export function renderHomeSeoHtml(): string {
  const s = HOME_SEO;
  return [
    `<div style="max-width:72rem;margin:0 auto;padding:2rem 1rem;font-family:system-ui,sans-serif;color:#0f172a;line-height:1.6">`,
    `<h1>Servis Rumah Bandung — Servis &amp; Perbaikan AC, Kulkas, Mesin Cuci Panggilan</h1>`,
    `<p>ServisRumah adalah jasa servis rumah dan servis alat rumah tangga panggilan di Bandung Raya: Kota Bandung, Kabupaten Bandung, Bandung Barat, Cimahi, dan Sumedang. Kami melayani servis AC, perbaikan AC, servis mesin cuci, perbaikan mesin cuci, servis kulkas, perbaikan kulkas, serta servis kompor. Teknisi datang ke rumah, harga jelas sebelum dikerjakan, bergaransi 30 hari. Lampirkan foto kerusakan dan pantau progresnya langsung dari HP.</p>`,
    `<section><h2>${esc(s.intro.title)}</h2>${s.intro.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}</section>`,
    list(s.services.title, s.services.items),
    list(s.benefits.title, s.benefits.items),
    list(s.steps.title, s.steps.items, "ol"),
    list(s.faq.title, s.faq.items),
    `<section><h2>Halaman layanan</h2><ul>${SERVICE_PAGES.map((page) => `<li><a href="/layanan/${page.slug}.html">${esc(page.name)}</a></li>`).join("")}</ul></section>`,
    `<section><h2>Area layanan Bandung Raya</h2><ul>${ALL_AREA_PAGES.map((page) => `<li><a href="/area/${page.slug}.html">Servis di ${esc(page.name)}</a></li>`).join("")}</ul></section>`,
    `<section><h2>Tips perawatan</h2><ul>${ARTICLES.map((a) => `<li><a href="/tips/${a.slug}.html">${esc(a.title)}</a></li>`).join("")}</ul></section>`,
    `<p>Telepon/WhatsApp: <a href="tel:${phoneTel(BUSINESS.phone)}">${esc(BUSINESS.phone)}</a> · ${esc(BUSINESS.hours_label)}</p>`,
    `<p><a href="/daftar-teknisi">Daftar jadi teknisi ServisRumah</a></p>`,
    `</div>`,
  ].join("");
}

export function faqJsonLd(): string {
  return faqLd(HOME_SEO.faq.items);
}
