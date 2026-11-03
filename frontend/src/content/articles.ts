// Maintenance tips articles (/tips, /tips/:slug). Each links readers to a service page.
export interface ArticleSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface Article {
  slug: string;
  title: string;
  description: string;
  excerpt: string;
  readMinutes: number;
  published: string;
  serviceSlug: string;
  serviceName: string;
  sections: ArticleSection[];
}

export const ARTICLES: Article[] = [
  {
    slug: "kapan-harus-cuci-ac", serviceSlug: "servis-ac", serviceName: "Servis AC", readMinutes: 4, published: "2026-11-03",
    title: "Kapan Harus Cuci AC? Tanda-tanda dan Jadwal Ideal",
    description: "Berapa bulan sekali AC harus dicuci? Kenali tanda AC kotor, jadwal cuci AC yang ideal untuk rumah di Bandung, dan manfaatnya bagi tagihan listrik.",
    excerpt: "AC yang jarang dicuci bekerja lebih berat, kurang dingin, dan boros listrik. Ini jadwal ideal dan tanda-tanda AC Anda sudah perlu dibersihkan.",
    sections: [
      { heading: "Jadwal ideal cuci AC", paragraphs: [
        "Untuk pemakaian rumah tangga, AC split sebaiknya dicuci setiap 3–4 bulan. Jika AC menyala lebih dari 8 jam sehari, berada di dekat jalan raya yang berdebu, atau di rumah ada hewan peliharaan, jadwalkan cuci setiap 2–3 bulan.",
        "Di Bandung yang udaranya relatif sejuk, banyak AC hanya dipakai siang hari. Meski begitu, debu dan kelembapan tetap menumpuk di filter dan evaporator, sehingga pembersihan rutin tetap diperlukan setidaknya setiap 4–6 bulan.",
      ] },
      { heading: "Tanda AC sudah perlu dicuci", bullets: [
        "Udara yang keluar tidak sedingin biasanya walau suhu remote sudah rendah.",
        "Muncul bau apek atau bau tidak sedap saat AC dinyalakan.",
        "Ada tetesan air dari unit indoor karena saluran pembuangan tersumbat kotoran.",
        "Filter terlihat abu-abu atau tertutup debu tebal.",
        "Tagihan listrik naik padahal pola pemakaian sama.",
      ] },
      { heading: "Apa yang dikerjakan saat cuci AC?", paragraphs: [
        "Cuci AC yang benar tidak hanya membersihkan filter. Teknisi akan mencuci evaporator dan blower di unit indoor dengan air bertekanan, membersihkan bak dan saluran pembuangan, lalu membersihkan kondensor di unit outdoor. Setelah itu teknisi mengecek arus listrik dan tekanan freon untuk memastikan AC bekerja normal.",
      ] },
      { heading: "Yang bisa Anda lakukan sendiri", bullets: [
        "Lepas dan bilas filter AC setiap 2–4 minggu dengan air mengalir, keringkan sebelum dipasang kembali.",
        "Pastikan unit outdoor tidak tertutup barang atau tanaman.",
        "Gunakan suhu 24–26°C agar AC tidak bekerja terlalu berat.",
      ] },
      { heading: "Kesimpulan", paragraphs: [
        "Cuci AC rutin membuat ruangan lebih cepat dingin, udara lebih bersih, dan listrik lebih hemat. Jika sudah lebih dari 4 bulan sejak terakhir dicuci, atau muncul salah satu tanda di atas, saatnya menjadwalkan cuci AC.",
      ] },
    ],
  },
  {
    slug: "penyebab-ac-tidak-dingin", serviceSlug: "servis-ac", serviceName: "Servis AC", readMinutes: 4, published: "2026-11-03",
    title: "7 Penyebab AC Tidak Dingin dan Cara Mengatasinya",
    description: "AC menyala tapi tidak dingin? Ketahui 7 penyebab paling umum, mulai dari filter kotor hingga freon habis, serta kapan harus memanggil teknisi AC.",
    excerpt: "AC menyala tapi udaranya tidak dingin? Sebelum panik, cek dulu tujuh penyebab yang paling sering ditemui teknisi berikut ini.",
    sections: [
      { heading: "1. Filter dan evaporator kotor", paragraphs: ["Debu yang menumpuk menghambat aliran udara sehingga dingin tidak tersebar. Ini penyebab paling umum dan biasanya selesai dengan cuci AC."] },
      { heading: "2. Freon kurang atau bocor", paragraphs: ["Freon yang berkurang membuat AC hanya mengeluarkan angin. Biasanya ada kebocoran kecil di sambungan pipa yang perlu dicari dan diperbaiki sebelum freon diisi ulang."] },
      { heading: "3. Kapasitor melemah", paragraphs: ["Kapasitor membantu kompresor dan kipas outdoor berputar. Jika melemah, kompresor tidak menyala sehingga AC tidak dingin meski kipas indoor tetap berputar."] },
      { heading: "4. Unit outdoor terhalang atau terkena matahari langsung", paragraphs: ["Kondensor yang tertutup barang atau terpapar panas terik sulit membuang panas, sehingga kinerja pendinginan menurun."] },
      { heading: "5. Kapasitas PK tidak sesuai ruangan", paragraphs: ["AC 1/2 PK untuk ruangan besar akan selalu terasa kurang dingin. Sebagai patokan, 1/2 PK untuk sekitar 9–12 m², 1 PK untuk 14–18 m²."] },
      { heading: "6. Pengaturan remote keliru", paragraphs: ["Pastikan mode yang dipilih adalah Cool, bukan Fan atau Dry, dan baterai remote masih baik."] },
      { heading: "7. Kerusakan sensor atau modul", paragraphs: ["Sensor suhu yang rusak bisa membuat AC berhenti mendinginkan terlalu cepat. Kasus ini perlu diagnosis teknisi."] },
      { heading: "Kapan harus memanggil teknisi?", bullets: [
        "Sudah membersihkan filter tetapi AC tetap tidak dingin.",
        "Kipas outdoor tidak berputar atau terdengar bunyi dengung keras.",
        "Ada bunga es di pipa atau unit indoor.",
      ] },
    ],
  },
  {
    slug: "kulkas-tidak-dingin-penyebab-dan-solusi", serviceSlug: "servis-kulkas", serviceName: "Servis Kulkas", readMinutes: 4, published: "2026-11-03",
    title: "Kulkas Tidak Dingin? Ini Penyebab dan Solusinya",
    description: "Kulkas tidak dingin atau hanya freezer yang dingin? Pelajari penyebab umum seperti thermostat, karet pintu, dan sistem defrost, serta langkah pertama yang bisa dicoba.",
    excerpt: "Makanan cepat basi dan minuman tidak dingin? Ini penyebab kulkas tidak dingin yang paling sering dan langkah yang bisa Anda coba sebelum memanggil teknisi.",
    sections: [
      { heading: "Cek hal sederhana dulu", bullets: [
        "Pastikan steker terpasang kencang dan lampu kulkas menyala.",
        "Periksa pengatur suhu (thermostat) tidak berada di angka paling rendah.",
        "Beri jarak minimal 10 cm antara bagian belakang kulkas dan dinding.",
        "Jangan memasukkan makanan panas dan jangan mengisi kulkas terlalu penuh.",
      ] },
      { heading: "Karet pintu rusak", paragraphs: ["Karet pintu yang getas atau sobek membuat udara dingin keluar. Coba jepit selembar kertas di pintu: jika mudah ditarik, karet perlu diganti."] },
      { heading: "Freezer dingin, bawah tidak dingin", paragraphs: ["Pada kulkas dua pintu, kondisi ini biasanya disebabkan bunga es yang menyumbat saluran udara atau kipas evaporator yang mati. Sistem defrost (heater, timer, atau sensor) kemungkinan bermasalah."] },
      { heading: "Kompresor tidak menyala atau bising", paragraphs: ["Jika bagian belakang kulkas tidak terasa hangat dan tidak ada bunyi kompresor, kemungkinan relay, overload, atau kompresornya bermasalah. Bunyi keras dan bergetar juga tanda kompresor perlu diperiksa."] },
      { heading: "Freon bocor", paragraphs: ["Kebocoran freon membuat kulkas perlahan tidak dingin. Perbaikannya perlu menemukan titik bocor, menambal, lalu mengisi ulang freon sesuai tipe kulkas."] },
      { heading: "Kesimpulan", paragraphs: ["Jika langkah sederhana di atas tidak berhasil dalam 24 jam, segera panggil teknisi agar kerusakan tidak merembet ke kompresor yang biayanya lebih besar."] },
    ],
  },
  {
    slug: "merawat-mesin-cuci-agar-awet", serviceSlug: "servis-mesin-cuci", serviceName: "Servis Mesin Cuci", readMinutes: 3, published: "2026-11-03",
    title: "Cara Merawat Mesin Cuci agar Awet dan Tidak Mudah Rusak",
    description: "Tips merawat mesin cuci bukaan atas dan bukaan depan: membersihkan tabung dan filter, takaran deterjen, hingga posisi mesin agar tidak bergetar.",
    excerpt: "Mesin cuci yang dirawat dengan benar bisa bertahan bertahun-tahun. Ini kebiasaan sederhana yang membuat mesin cuci tetap awet.",
    sections: [
      { heading: "Bersihkan tabung sebulan sekali", paragraphs: ["Jalankan siklus kosong dengan air hangat dan pembersih tabung atau campuran cuka dan soda kue. Ini menghilangkan sisa deterjen, lumut, dan bau apek."] },
      { heading: "Rutin bersihkan filter", paragraphs: ["Filter serabut dan filter pompa pembuangan menahan kotoran, koin, dan rambut. Filter yang tersumbat membuat air tidak terbuang dan pompa bekerja terlalu berat."] },
      { heading: "Jangan berlebihan", bullets: [
        "Isi cucian sesuai kapasitas (kg) mesin, jangan dipadatkan.",
        "Gunakan deterjen secukupnya. Busa berlebih justru membebani motor dan meninggalkan residu.",
        "Pisahkan barang berat seperti selimut agar putaran seimbang.",
      ] },
      { heading: "Posisi dan kabel", paragraphs: ["Letakkan mesin di lantai rata dan atur kaki-kakinya agar tidak bergoyang. Hindari tempat yang terkena hujan, dan pastikan stop kontak memiliki arde."] },
      { heading: "Tanda perlu servis", bullets: [
        "Tabung tidak berputar atau berhenti di tengah siklus.",
        "Air tidak terbuang atau bocor di bawah mesin.",
        "Getaran dan bunyi sangat keras saat mengeringkan.",
        "Muncul kode error di panel.",
      ] },
    ],
  },
  {
    slug: "api-kompor-gas-kecil-atau-merah", serviceSlug: "servis-kompor", serviceName: "Servis Kompor", readMinutes: 3, published: "2026-11-03",
    title: "Api Kompor Gas Kecil atau Merah? Penyebab dan Cara Aman Mengatasinya",
    description: "Kenali penyebab api kompor gas kecil, merah, atau tidak menyala, cara membersihkan burner dengan aman, dan langkah darurat saat tercium bau gas.",
    excerpt: "Api kompor yang sehat berwarna biru dan stabil. Jika apinya kecil, merah, atau sulit menyala, ini penyebab dan cara aman mengatasinya.",
    sections: [
      { heading: "Arti warna api", paragraphs: ["Api biru menandakan pembakaran sempurna. Api merah atau kuning menandakan campuran gas dan udara tidak seimbang, biasanya karena burner kotor, dan bisa meninggalkan jelaga hitam di panci."] },
      { heading: "Penyebab umum", bullets: [
        "Lubang burner tersumbat sisa makanan atau kerak minyak.",
        "Gas di tabung hampir habis atau regulator bermasalah.",
        "Selang tertekuk, getas, atau bocor.",
        "Pemantik atau thermocouple pada kompor tanam rusak.",
      ] },
      { heading: "Cara membersihkan burner", paragraphs: ["Matikan kompor dan regulator, tunggu dingin, lalu lepas tutup burner. Rendam dalam air sabun hangat, sikat lubang-lubangnya dengan sikat gigi bekas atau jarum, bilas, dan keringkan sepenuhnya sebelum dipasang kembali."] },
      { heading: "Jika tercium bau gas", bullets: [
        "Segera tutup regulator dan jangan menyalakan api atau saklar listrik.",
        "Buka pintu dan jendela agar gas keluar.",
        "Lepaskan tabung dan bawa ke tempat terbuka bila memungkinkan.",
        "Setelah aman, minta teknisi memeriksa selang, regulator, dan sambungan.",
      ] },
      { heading: "Kapan perlu teknisi?", paragraphs: ["Jika api tetap kecil setelah burner dibersihkan, kompor tanam tidak mau menyala, atau ada indikasi kebocoran, serahkan pada teknisi. Perbaikan gas sebaiknya diakhiri dengan uji kebocoran."] },
    ],
  },
  {
    slug: "tips-hemat-listrik-alat-rumah-tangga", serviceSlug: "servis-ac", serviceName: "Servis AC", readMinutes: 3, published: "2026-11-03",
    title: "Tips Hemat Listrik untuk AC, Kulkas, dan Mesin Cuci",
    description: "Cara sederhana menghemat tagihan listrik dari AC, kulkas, dan mesin cuci: pengaturan suhu, perawatan rutin, dan kebiasaan pemakaian yang tepat.",
    excerpt: "AC, kulkas, dan mesin cuci adalah penyumbang terbesar tagihan listrik rumah. Kebiasaan kecil ini bisa membuat tagihan lebih ringan.",
    sections: [
      { heading: "AC", bullets: [
        "Atur suhu 24–26°C dan gunakan mode timer saat tidur.",
        "Tutup pintu dan jendela saat AC menyala, pasang tirai untuk menahan panas matahari.",
        "Cuci AC rutin setiap 3–4 bulan agar kompresor tidak bekerja terlalu keras.",
      ] },
      { heading: "Kulkas", bullets: [
        "Jangan terlalu sering membuka pintu dan jangan memasukkan makanan panas.",
        "Atur thermostat di posisi tengah, tidak perlu paling dingin.",
        "Bersihkan kondensor di belakang kulkas dan beri jarak dari dinding.",
        "Ganti karet pintu yang sudah tidak rapat.",
      ] },
      { heading: "Mesin cuci", bullets: [
        "Cuci dengan muatan penuh sesuai kapasitas, bukan sedikit-sedikit.",
        "Gunakan air biasa kecuali noda membandel. Pemanas air memakan listrik besar.",
        "Pilih durasi pengeringan sesuai jenis kain.",
      ] },
      { heading: "Perawatan = hemat", paragraphs: ["Alat yang kotor atau rusak ringan selalu mengonsumsi listrik lebih banyak. Servis berkala sering kali lebih murah daripada selisih tagihan listrik dan biaya perbaikan besar di kemudian hari."] },
    ],
  },
];
