// Service & area landing pages. Rendered by pages/ServiceLanding + pages/AreaLanding and,
// at build time, pre-rendered into static HTML per URL by vite.config.ts for crawlers.

import { ARTICLES } from "./articles.ts";
import { BUSINESS, phoneTel, type PublicBusiness } from "./business.ts";

export const SITE = "https://www.servisrumah.com";

export interface SeoItem {
  title: string;
  text: string;
}

export interface ServicePage {
  slug: string;
  categoryId: string;
  name: string;
  title: string;
  description: string;
  h1: string;
  priceFrom: string;
  intro: string[];
  problems: SeoItem[];
  faq: SeoItem[];
}

export interface AreaPage {
  slug: string;
  name: string;
  title: string;
  description: string;
  h1: string;
  intro: string[];
  districts: string[];
  faq: SeoItem[];
  /** Set on kecamatan pages: slug of the kota/kabupaten page they belong to. */
  parentSlug?: string;
}

export const SERVICE_PAGES: ServicePage[] = [
  {
    slug: "servis-ac", categoryId: "ac", name: "Servis AC", priceFrom: "Rp 75.000",
    title: "Servis AC Bandung — Perbaikan AC, Cuci AC & Isi Freon Panggilan ke Rumah | ServisRumah",
    description: "Servis & perbaikan AC panggilan di Bandung, Cimahi, Kab. Bandung & Bandung Barat: cuci AC, isi freon, AC tidak dingin, bocor air, dan bising. Mulai Rp 75.000, harga jelas sebelum dikerjakan, garansi 30 hari.",
    h1: "Servis & perbaikan AC panggilan ke rumah di Bandung",
    intro: [
      "AC yang tidak dingin, meneteskan air, atau berbunyi bising membuat rumah tidak nyaman. Teknisi AC ServisRumah datang ke rumah Anda untuk memeriksa unit indoor dan outdoor, membersihkan filter dan evaporator, mengecek tekanan freon, serta memperbaiki kerusakan yang ditemukan.",
      "Sebelum perbaikan dimulai, Anda menerima rincian biaya lewat aplikasi dan bebas memutuskan. Biaya kunjungan dipotong dari tagihan, dan setiap pekerjaan dilengkapi foto sebelum–sesudah serta garansi servis 30 hari.",
    ],
    problems: [
      { title: "AC tidak dingin", text: "Pengecekan freon, kebocoran pipa, kapasitor, dan kebersihan evaporator agar AC kembali dingin." },
      { title: "AC bocor air", text: "Pembersihan saluran pembuangan yang tersumbat dan perbaikan kemiringan unit indoor." },
      { title: "Cuci AC rutin", text: "Cuci filter, evaporator, blower, dan unit outdoor. Disarankan setiap 3–4 bulan." },
      { title: "Isi atau tambah freon", text: "Pengisian freon R32/R410A/R22 sesuai kebutuhan unit dengan pengukuran tekanan." },
      { title: "Suara bising & bau", text: "Pemeriksaan kipas, dinamo, dan kotoran yang menumpuk penyebab bunyi atau bau tak sedap." },
      { title: "Bongkar pasang AC", text: "Pemindahan unit AC split lengkap dengan vakum dan pengecekan instalasi." },
    ],
    faq: [
      { title: "Berapa biaya servis AC di ServisRumah?", text: "Servis AC mulai dari Rp 75.000. Biaya akhir mengikuti pekerjaan dan suku cadang yang Anda setujui di rincian biaya sebelum perbaikan." },
      { title: "Berapa lama cuci AC?", text: "Cuci AC split biasanya memakan waktu 45–90 menit per unit, tergantung tingkat kekotoran dan akses unit outdoor." },
      { title: "Apakah servis AC bergaransi?", text: "Ya. Setiap servis yang selesai mendapat garansi 30 hari. Jika kerusakan yang sama muncul lagi, ajukan klaim garansi dari aplikasi." },
    ],
  },
  {
    slug: "servis-kulkas", categoryId: "kulkas", name: "Servis Kulkas", priceFrom: "Rp 100.000",
    title: "Servis Kulkas Bandung — Perbaikan Kulkas Tidak Dingin & Bunga Es ke Rumah | ServisRumah",
    description: "Servis & perbaikan kulkas panggilan di Bandung Raya (Bandung, Cimahi, Kab. Bandung, Bandung Barat) untuk kulkas tidak dingin, bunga es, kompresor bising, dan bocor. Mulai Rp 100.000, teknisi datang ke rumah, bergaransi 30 hari.",
    h1: "Servis & perbaikan kulkas panggilan ke rumah di Bandung",
    intro: [
      "Kulkas yang kurang dingin bisa membuat makanan cepat basi. Teknisi kulkas ServisRumah memeriksa thermostat, kompresor, kipas, sistem defrost, hingga kebocoran freon langsung di rumah Anda, untuk kulkas satu pintu, dua pintu, maupun side-by-side.",
      "Anda melihat rincian biaya sebelum pekerjaan dimulai, memantau kedatangan teknisi secara langsung, dan mendapatkan bukti servis digital dengan garansi 30 hari.",
    ],
    problems: [
      { title: "Kulkas tidak dingin", text: "Pemeriksaan thermostat, kompresor, kapasitor, dan sirkulasi udara di dalam kabinet." },
      { title: "Bunga es berlebih", text: "Perbaikan sistem defrost (heater, timer, sensor) yang menyebabkan es menumpuk." },
      { title: "Kompresor bising", text: "Pengecekan kompresor dan kipas kondensor yang berbunyi keras atau bergetar." },
      { title: "Kulkas bocor air", text: "Pembersihan saluran pembuangan air defrost dan penggantian karet pintu yang rusak." },
      { title: "Isi freon kulkas", text: "Penanganan kebocoran pipa dan pengisian ulang freon sesuai tipe kulkas." },
    ],
    faq: [
      { title: "Berapa biaya servis kulkas?", text: "Servis kulkas mulai dari Rp 100.000. Penggantian komponen seperti thermostat atau kompresor dicantumkan di rincian biaya untuk Anda setujui terlebih dahulu." },
      { title: "Apakah kulkas perlu dibawa ke bengkel?", text: "Sebagian besar perbaikan dikerjakan di rumah. Jika perlu perbaikan berat, teknisi akan menjelaskan pilihannya terlebih dahulu." },
      { title: "Apakah servis kulkas bergaransi?", text: "Ya, garansi servis 30 hari berlaku untuk setiap pekerjaan yang selesai." },
    ],
  },
  {
    slug: "servis-mesin-cuci", categoryId: "mesin_cuci", name: "Servis Mesin Cuci", priceFrom: "Rp 90.000",
    title: "Servis Mesin Cuci Bandung — Perbaikan Mesin Cuci Tidak Berputar & Bocor | ServisRumah",
    description: "Servis & perbaikan mesin cuci panggilan di Bandung Raya (Bandung, Cimahi, Kab. Bandung, Bandung Barat): tidak berputar, tidak membuang air, bocor, bergetar, dan kode error. Mulai Rp 90.000, harga jelas, garansi 30 hari.",
    h1: "Servis & perbaikan mesin cuci panggilan ke rumah di Bandung",
    intro: [
      "Mesin cuci yang macet di tengah cucian tentu merepotkan. Teknisi ServisRumah menangani mesin cuci bukaan atas, bukaan depan, maupun dua tabung: mulai dari dinamo, pompa pembuangan, van belt, modul elektronik, sampai sensor pintu.",
      "Rincian biaya dikirim lewat aplikasi sebelum perbaikan, sehingga tidak ada biaya tersembunyi. Hasil pekerjaan didokumentasikan dengan foto dan dilindungi garansi servis 30 hari.",
    ],
    problems: [
      { title: "Tidak berputar", text: "Pemeriksaan dinamo, van belt, kapasitor, dan gearbox penyebab tabung tidak berputar." },
      { title: "Air tidak terbuang", text: "Pembersihan filter dan pompa pembuangan yang tersumbat atau rusak." },
      { title: "Mesin cuci bocor", text: "Penggantian selang, seal, atau karet pintu yang menyebabkan air merembes." },
      { title: "Getaran & bunyi keras", text: "Pengecekan bearing, shock absorber, dan keseimbangan tabung." },
      { title: "Muncul kode error", text: "Diagnosis modul elektronik dan sensor pada mesin cuci otomatis." },
    ],
    faq: [
      { title: "Berapa biaya servis mesin cuci?", text: "Servis mesin cuci mulai dari Rp 90.000. Biaya suku cadang seperti pompa atau modul tercantum di rincian biaya yang Anda setujui." },
      { title: "Apakah melayani mesin cuci bukaan depan?", text: "Ya, kami melayani mesin cuci bukaan atas, bukaan depan, dan dua tabung dari berbagai merek." },
      { title: "Bagaimana jika rusak lagi setelah diservis?", text: "Ajukan klaim garansi 30 hari dari aplikasi dan teknisi akan memeriksa ulang tanpa biaya." },
    ],
  },
  {
    slug: "servis-kompor", categoryId: "kompor", name: "Servis Kompor", priceFrom: "Rp 80.000",
    title: "Servis Kompor Gas Bandung — Perbaikan Kompor Api Kecil & Pemantik | ServisRumah",
    description: "Jasa servis kompor gas & kompor tanam panggilan di Bandung Raya: api kecil, tidak menyala, pemantik mati, selang & regulator bocor. Mulai Rp 80.000, bergaransi 30 hari.",
    h1: "Servis & perbaikan kompor gas panggilan ke rumah di Bandung",
    intro: [
      "Kompor yang apinya kecil, merah, atau tidak mau menyala tidak hanya mengganggu kegiatan memasak tetapi juga berisiko. Teknisi ServisRumah memeriksa burner, pemantik, thermocouple, selang, dan regulator pada kompor biasa maupun kompor tanam.",
      "Keselamatan menjadi prioritas: setiap perbaikan diakhiri uji kebocoran gas. Anda menyetujui rincian biaya terlebih dahulu dan mendapatkan garansi servis 30 hari.",
    ],
    problems: [
      { title: "Api kecil atau merah", text: "Pembersihan burner dan lubang gas yang tersumbat agar api kembali biru dan stabil." },
      { title: "Kompor tidak menyala", text: "Pemeriksaan katup, thermocouple, dan aliran gas pada kompor tanam maupun biasa." },
      { title: "Pemantik mati", text: "Perbaikan atau penggantian pemantik dan busi kompor." },
      { title: "Bau atau bocor gas", text: "Pengecekan dan penggantian selang, regulator, serta sambungan yang bocor." },
    ],
    faq: [
      { title: "Berapa biaya servis kompor?", text: "Servis kompor mulai dari Rp 80.000. Penggantian selang, regulator, atau pemantik tercantum di rincian biaya sebelum dikerjakan." },
      { title: "Apakah melayani kompor tanam?", text: "Ya, kami melayani kompor tanam (built-in) dan kompor gas biasa berbagai merek." },
      { title: "Apa yang dilakukan jika tercium bau gas?", text: "Segera matikan regulator, buka jendela, dan jangan menyalakan api atau saklar listrik. Setelah aman, pesan teknisi untuk pemeriksaan kebocoran." },
    ],
  },
];

const areaFaq = (name: string): SeoItem[] => [
  { title: `Apakah ServisRumah melayani ${name}?`, text: `Ya. Teknisi ServisRumah melayani servis AC, kulkas, mesin cuci, dan kompor panggilan di wilayah ${name}. Pilih tanggal dan slot kunjungan saat memesan.` },
  { title: `Berapa biaya servis di ${name}?`, text: "Harga mulai dari Rp 75.000 (AC), Rp 80.000 (kompor), Rp 90.000 (mesin cuci), dan Rp 100.000 (kulkas). Biaya akhir mengikuti rincian yang Anda setujui sebelum perbaikan." },
  { title: "Bagaimana cara memesan?", text: "Pesan langsung dari situs ini: pilih alat dan keluhan, isi alamat serta jadwal, lalu bayar biaya kunjungan secara online. Teknisi terdekat akan ditugaskan." },
];

function area(slug: string, name: string, districts: string[], context: string): AreaPage {
  return {
    slug, name, districts, faq: areaFaq(name),
    title: `Servis AC, Kulkas & Mesin Cuci ${name} — Perbaikan Alat Rumah Panggilan | ServisRumah`,
    description: `Servis rumah & perbaikan alat panggilan di ${name}: servis AC, kulkas, mesin cuci, dan kompor langsung ke rumah. Harga jelas sebelum dikerjakan, pantau teknisi, garansi 30 hari.`,
    h1: `Servis & perbaikan alat rumah tangga panggilan di ${name}`,
    intro: [
      `ServisRumah melayani servis AC, kulkas, mesin cuci, dan kompor panggilan di ${name}. ${context}`,
      "Pesan dari HP, pilih jadwal pagi, siang, atau sore, lalu pantau teknisi yang sedang dalam perjalanan. Rincian biaya dikirim sebelum perbaikan dimulai, dan setiap pekerjaan bergaransi 30 hari.",
    ],
  };
}

export const AREA_PAGES: AreaPage[] = [
  area("kota-bandung", "Kota Bandung", ["Coblong", "Sukajadi", "Cicendo", "Bandung Wetan", "Sumur Bandung", "Lengkong", "Buahbatu", "Antapani", "Arcamanik", "Ujungberung", "Cibiru", "Kiaracondong", "Batununggal", "Regol", "Rancasari", "Gedebage", "Sukasari", "Cidadap", "Andir", "Bandung Kulon"],
    "Dari kawasan Dago, Pasteur, dan Buahbatu hingga Antapani, Ujungberung, dan Gedebage, teknisi kami siap datang ke rumah, apartemen, maupun kos-kosan."),
  area("kabupaten-bandung", "Kabupaten Bandung", ["Soreang", "Baleendah", "Bojongsoang", "Dayeuhkolot", "Margahayu", "Margaasih", "Katapang", "Cileunyi", "Rancaekek", "Majalaya", "Banjaran", "Ciparay", "Pameungpeuk", "Cimenyan", "Cilengkrang", "Pangalengan"],
    "Kami menjangkau perumahan di Bojongsoang, Baleendah, Margahayu, Cileunyi, Rancaekek, hingga Soreang dan sekitarnya."),
  area("kabupaten-bandung-barat", "Kabupaten Bandung Barat", ["Ngamprah", "Padalarang", "Lembang", "Parongpong", "Cisarua", "Batujajar", "Cipatat", "Cikalong Wetan", "Cililin", "Cihampelas"],
    "Wilayah Padalarang, Ngamprah, Lembang, Parongpong, dan Batujajar termasuk area layanan kami, termasuk villa dan rumah peristirahatan."),
  area("kota-cimahi", "Kota Cimahi", ["Cimahi Utara", "Cimahi Tengah", "Cimahi Selatan", "Cibabat", "Cibeureum", "Leuwigajah", "Baros", "Melong", "Citeureup", "Padasuka"],
    "Seluruh kecamatan di Cimahi Utara, Cimahi Tengah, dan Cimahi Selatan kami layani, dari Cibabat hingga Leuwigajah dan Melong."),
  area("kabupaten-sumedang", "Kabupaten Sumedang", ["Jatinangor", "Tanjungsari", "Cimanggung", "Pamulihan", "Sukasari", "Rancakalong", "Sumedang Utara", "Sumedang Selatan"],
    "Kawasan kampus dan perumahan di Jatinangor, Tanjungsari, Cimanggung, hingga pusat Kota Sumedang menjadi bagian area layanan kami."),
];

export const AREA_NAMES = AREA_PAGES.map((page) => page.name);

function district(slug: string, name: string, parentSlug: string, places: string[], context: string): AreaPage {
  const parent = AREA_PAGES.find((page) => page.slug === parentSlug);
  const base = area(slug, name, places, context);
  return {
    ...base,
    parentSlug,
    title: `Servis AC & Kulkas Panggilan di ${name}, ${parent?.name ?? "Bandung Raya"} | ServisRumah`,
    description: `Teknisi servis AC, kulkas, mesin cuci, dan kompor panggilan di ${name} (${parent?.name ?? "Bandung Raya"}). ${BUSINESS.hours_label}, harga jelas sebelum dikerjakan, garansi 30 hari.`,
  };
}

export const DISTRICT_PAGES: AreaPage[] = [
  district("jatinangor", "Jatinangor", "kabupaten-sumedang", ["Cikeruh", "Hegarmanah", "Cibeusi", "Sayang", "Cileles", "Jatimukti", "Cintamulya", "Cipacing"],
    "Kawasan kampus Jatinangor yang padat kos-kosan, apartemen mahasiswa, dan perumahan menjadi salah satu area tersibuk kami."),
  district("lembang", "Lembang", "kabupaten-bandung-barat", ["Jayagiri", "Gudangkahuripan", "Kayuambon", "Cibogo", "Cikole", "Langensari", "Sukajaya", "Wangunsari"],
    "Dari rumah tinggal hingga villa dan penginapan di kawasan sejuk Lembang, teknisi kami siap merawat kulkas, mesin cuci, kompor, maupun AC."),
  district("buahbatu", "Buahbatu", "kota-bandung", ["Cijawura", "Jatisari", "Margasari", "Sekejati"],
    "Perumahan, ruko, dan rumah di sekitar Jalan Buahbatu hingga Soekarno-Hatta kami layani setiap hari."),
  district("coblong-dago", "Coblong (Dago)", "kota-bandung", ["Dago", "Lebakgede", "Lebaksiliwangi", "Sadangserang", "Sekeloa", "Cipaganti"],
    "Kawasan Dago, Dipatiukur, dan sekitar kampus di Coblong yang dipenuhi rumah, kos, dan kafe termasuk area layanan rutin kami."),
  district("antapani", "Antapani", "kota-bandung", ["Antapani Kidul", "Antapani Kulon", "Antapani Tengah", "Antapani Wetan"],
    "Perumahan Antapani hingga kawasan Terusan Jakarta kami jangkau dengan teknisi yang berbasis di Bandung timur."),
  district("bojongsoang", "Bojongsoang", "kabupaten-bandung", ["Bojongsoang", "Lengkong", "Cipagalo", "Buahbatu", "Tegalluar", "Bojongsari"],
    "Kompleks perumahan baru dan kos-kosan di sekitar kawasan kampus Bojongsoang menjadi area layanan kami."),
  district("cimahi-tengah", "Cimahi Tengah", "kota-cimahi", ["Baros", "Cigugur Tengah", "Karangmekar", "Setiamanah", "Padasuka", "Cimahi"],
    "Pusat Kota Cimahi beserta perumahan di sekitarnya kami layani untuk servis harian maupun perawatan rutin."),
  district("padalarang", "Padalarang", "kabupaten-bandung-barat", ["Kertajaya", "Laksanamekar", "Jayamekar", "Cimerang", "Kertamulya", "Padalarang"],
    "Dari kawasan Kota Baru Parahyangan hingga perumahan di Padalarang, teknisi kami siap datang ke rumah Anda."),
];

export const ALL_AREA_PAGES: AreaPage[] = [...AREA_PAGES, ...DISTRICT_PAGES];
export const districtsOf = (parentSlug: string) => DISTRICT_PAGES.filter((page) => page.parentSlug === parentSlug);

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface StaticPage {
  path: string;
  title: string;
  description: string;
  body: string;
  ld: string;
}

function items(list: SeoItem[]) {
  return `<ul>${list.map((item) => `<li><h3>${esc(item.title)}</h3><p>${esc(item.text)}</p></li>`).join("")}</ul>`;
}

function links() {
  const services = SERVICE_PAGES.map((page) => `<li><a href="/layanan/${page.slug}.html">${esc(page.name)}</a></li>`).join("");
  const areas = ALL_AREA_PAGES.map((page) => `<li><a href="/area/${page.slug}.html">Servis di ${esc(page.name)}</a></li>`).join("");
  const tips = ARTICLES.map((article) => `<li><a href="/tips/${article.slug}.html">${esc(article.title)}</a></li>`).join("");
  return `<nav><h2>Layanan</h2><ul>${services}</ul><h2>Area layanan</h2><ul>${areas}</ul><h2>Tips perawatan</h2><ul>${tips}</ul><p>Telepon/WhatsApp: ${esc(BUSINESS.phone)} · ${esc(BUSINESS.hours_label)}</p></nav>`;
}

const wrap = (inner: string) => `<div style="max-width:72rem;margin:0 auto;padding:2rem 1rem;font-family:system-ui,sans-serif;color:#0f172a;line-height:1.6"><p><a href="/">ServisRumah</a></p>${inner}${links()}</div>`;

/** Every landing URL with its static, crawlable HTML body. */
export function staticLandingPages(): StaticPage[] {
  const services = SERVICE_PAGES.map((page) => ({
    path: `/layanan/${page.slug}.html`, title: page.title, description: page.description, ld: faqLd(page.faq),
    body: wrap(`<h1>${esc(page.h1)}</h1><p><strong>Mulai dari ${esc(page.priceFrom)}</strong> · Area Bandung Raya: ${esc(AREA_NAMES.join(", "))}</p>${page.intro.map((p) => `<p>${esc(p)}</p>`).join("")}<h2>Kerusakan yang kami tangani</h2>${items(page.problems)}<h2>Pertanyaan seputar ${esc(page.name.toLowerCase())}</h2>${items(page.faq)}<p><a href="/?pesan=${page.categoryId}">Pesan ${esc(page.name.toLowerCase())} sekarang</a></p>`),
  }));
  const areas = ALL_AREA_PAGES.map((page) => ({
    path: `/area/${page.slug}.html`, title: page.title, description: page.description, ld: faqLd(page.faq),
    body: wrap(`<h1>${esc(page.h1)}</h1>${districtsOf(page.slug).length ? `<p>Kecamatan populer: ${districtsOf(page.slug).map((d) => `<a href="/area/${d.slug}.html">${esc(d.name)}</a>`).join(", ")}</p>` : ""}${page.intro.map((p) => `<p>${esc(p)}</p>`).join("")}<h2>Kecamatan & wilayah yang dilayani</h2><p>${esc(page.districts.join(", "))}</p><h2>Layanan di ${esc(page.name)}</h2><ul>${SERVICE_PAGES.map((s) => `<li><a href="/layanan/${s.slug}.html">${esc(s.name)} di ${esc(page.name)}</a> — mulai ${esc(s.priceFrom)}</li>`).join("")}</ul><h2>Pertanyaan umum</h2>${items(page.faq)}`),
  }));
  const tipsIndex: StaticPage = {
    path: "/tips.html", title: "Tips Perawatan AC, Kulkas, Mesin Cuci & Kompor | ServisRumah",
    description: "Kumpulan tips perawatan alat rumah tangga dari teknisi ServisRumah: kapan cuci AC, kulkas tidak dingin, merawat mesin cuci, api kompor, dan hemat listrik.",
    ld: JSON.stringify({ "@context": "https://schema.org", "@type": "Blog", name: "Tips perawatan ServisRumah", url: `${SITE}/tips.html` }),
    body: wrap(`<h1>Tips perawatan alat rumah tangga</h1><ul>${ARTICLES.map((a) => `<li><h2><a href="/tips/${a.slug}.html">${esc(a.title)}</a></h2><p>${esc(a.excerpt)}</p></li>`).join("")}</ul>`),
  };
  const articles = ARTICLES.map((article) => ({
    path: `/tips/${article.slug}.html`, title: `${article.title} | ServisRumah`, description: article.description,
    ld: articleLd(article.slug),
    body: wrap(`<article><h1>${esc(article.title)}</h1><p>${esc(article.excerpt)}</p>${article.sections.map((section) => `<h2>${esc(section.heading)}</h2>${(section.paragraphs ?? []).map((p) => `<p>${esc(p)}</p>`).join("")}${section.bullets ? `<ul>${section.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}`).join("")}<p><a href="/layanan/${article.serviceSlug}.html">Butuh teknisi? Lihat layanan ${esc(article.serviceName.toLowerCase())}</a></p></article>`),
  }));
  return [...services, ...areas, tipsIndex, ...articles];
}

export function articleLd(slug: string): string {
  const article = ARTICLES.find((item) => item.slug === slug) ?? ARTICLES[0];
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    datePublished: article.published,
    author: { "@type": "Organization", name: BUSINESS.name },
    publisher: { "@type": "Organization", name: BUSINESS.name, logo: { "@type": "ImageObject", url: `${SITE}/logo.png` } },
    mainEntityOfPage: `${SITE}/tips/${article.slug}.html`,
  });
}

export function faqLd(faq: SeoItem[]): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({ "@type": "Question", name: item.title, acceptedAnswer: { "@type": "Answer", text: item.text } })),
  });
}

export { esc as escapeHtml };


/** LocalBusiness structured data for every page; `info` = live "Data Usaha" at runtime, defaults at build time. */
export function businessLd(info: PublicBusiness = BUSINESS): string {
  const tel = phoneTel(info.phone);
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "HomeAndConstructionBusiness",
    "@id": `${SITE}/#business`,
    name: info.name,
    url: `${SITE}/`,
    logo: `${SITE}/logo.png`,
    image: `${SITE}/logo.png`,
    telephone: tel,
    description: "Servis alat rumah tangga panggilan di Bandung Raya: AC, kulkas, mesin cuci, dan kompor. Teknisi datang ke rumah, harga jelas, garansi 30 hari.",
    priceRange: "Rp75.000 - Rp1.000.000",
    address: info.address
      ? { "@type": "PostalAddress", streetAddress: info.address, addressRegion: "Jawa Barat", addressCountry: "ID" }
      : { "@type": "PostalAddress", addressLocality: "Bandung", addressRegion: "Jawa Barat", addressCountry: "ID" },
    ...(info.maps_url ? { hasMap: info.maps_url } : {}),
    areaServed: ALL_AREA_PAGES.map((page) => ({ "@type": "AdministrativeArea", name: page.name })),
    openingHoursSpecification: [{
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      opens: info.opens,
      closes: info.closes,
    }],
    contactPoint: [{ "@type": "ContactPoint", telephone: tel, contactType: "customer service", areaServed: "ID", availableLanguage: ["id"] }],
    sameAs: [`https://wa.me/${info.whatsapp}`],
    makesOffer: SERVICE_PAGES.map((page) => ({ "@type": "Offer", url: `${SITE}/layanan/${page.slug}.html`, itemOffered: { "@type": "Service", name: page.name } })),
  });
}
