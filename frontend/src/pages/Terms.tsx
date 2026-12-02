import { Link } from "react-router-dom";

import { LandingLayout } from "@/components/LandingLayout";
import { SITE } from "@/content/landing";
import { usePageMeta } from "@/lib/usePageMeta";

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "1. Pemesanan & biaya kunjungan",
    items: [
      "Pesanan dibuat melalui website ServisRumah dengan data diri, alamat, dan titik lokasi yang benar.",
      "Biaya kunjungan dibayar di muka agar teknisi dijadwalkan. Biaya ini dipotong dari total tagihan bila Anda menyetujui rincian biaya perbaikan.",
      "Rincian biaya (jasa dan suku cadang) dikirim teknisi lewat aplikasi sebelum perbaikan dimulai. Perbaikan hanya dikerjakan setelah Anda menyetujuinya.",
    ],
  },
  {
    title: "2. Pembatalan oleh pelanggan",
    items: [
      "Pelanggan dapat membatalkan sendiri dari halaman pesanan selama teknisi belum berangkat, dengan memilih alasan pembatalan.",
      "Setelah teknisi berangkat, pembatalan hanya dapat dilakukan dengan menghubungi admin lewat WhatsApp.",
    ],
  },
  {
    title: "3. Pengembalian biaya kunjungan",
    items: [
      "Teknisi BELUM melakukan kunjungan: biaya kunjungan dikembalikan 90% melalui transfer ke rekening yang Anda isi saat membatalkan. Potongan 10% adalah biaya administrasi.",
      "Teknisi SUDAH melakukan kunjungan (telah datang, memeriksa, atau mengirim rincian biaya): biaya kunjungan dinyatakan hangus dan tidak dapat dikembalikan, sebagai pengganti waktu dan transportasi teknisi.",
      "Pengembalian diproses maksimal 2×24 jam kerja setelah pembatalan. Pastikan nama bank, nomor rekening, dan nama pemilik rekening benar; kesalahan data rekening menjadi tanggung jawab pelanggan.",
      "Bila pesanan dibatalkan oleh pihak ServisRumah (misalnya teknisi berhalangan), biaya kunjungan dikembalikan penuh 100%.",
    ],
  },
  {
    title: "4. Penolakan rincian biaya",
    items: ["Bila Anda menolak rincian biaya setelah teknisi memeriksa di lokasi, biaya kunjungan menjadi pengganti transportasi dan pemeriksaan, sehingga tidak dikembalikan."],
  },
  {
    title: "5. Garansi servis",
    items: [
      "Setiap servis yang selesai bergaransi 30 hari untuk kerusakan yang sama. Klaim garansi diajukan dari halaman pesanan.",
      "Garansi tidak berlaku untuk kerusakan baru, kerusakan akibat pemakaian yang salah, bencana, atau perbaikan oleh pihak lain.",
    ],
  },
  {
    title: "6. Data & privasi",
    items: ["Data dan lokasi Anda hanya dipakai untuk melayani pesanan, menghubungi Anda, dan mengirim kabar pesanan lewat WhatsApp bila Anda menyetujuinya."],
  },
];

export default function TermsPage() {
  usePageMeta({
    title: "Syarat & Ketentuan, Pembatalan & Pengembalian Dana | ServisRumah",
    description: "Syarat dan ketentuan layanan ServisRumah: biaya kunjungan, pembatalan pesanan, pengembalian dana 90% bila teknisi belum berkunjung, dan garansi servis 30 hari.",
    canonical: `${SITE}/syarat-ketentuan`,
  });
  return (
    <LandingLayout bookHref="/?pesan=ac" whatsappMessage="Halo ServisRumah, saya ingin bertanya tentang syarat & ketentuan.">
      <article className="mx-auto max-w-3xl px-5 py-14 sm:px-8" data-testid="terms-page">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]">ServisRumah</p>
        <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl" data-testid="terms-title">Syarat &amp; Ketentuan Layanan</h1>
        <p className="mt-3 text-sm text-slate-500">Berlaku sejak 2 Desember 2026.</p>
        <div className="mt-8 space-y-8">
          {SECTIONS.map((section, index) => (
            <section key={section.title} data-testid={`terms-section-${index + 1}`}>
              <h2 className="font-heading text-lg font-bold text-slate-900">{section.title}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-slate-700">
                {section.items.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
          ))}
        </div>
        <p className="mt-10 text-sm text-slate-500">Pertanyaan? Hubungi kami lewat WhatsApp atau kembali ke <Link to="/" className="font-semibold text-[#0F52BA] hover:underline" data-testid="terms-home-link">beranda</Link>.</p>
      </article>
    </LandingLayout>
  );
}
