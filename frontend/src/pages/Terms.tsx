import { Link } from "react-router-dom";

import { LandingLayout } from "@/components/LandingLayout";
import { SITE } from "@/content/landing";
import { LEGAL_BASIS, TERMS_EFFECTIVE, TERMS_VERSION, termsSections } from "@/content/terms";
import { useBusiness } from "@/lib/useBusiness";
import { usePageMeta } from "@/lib/usePageMeta";

export default function TermsPage() {
  const business = useBusiness();
  const sections = termsSections(business);
  usePageMeta({
    title: "Syarat & Ketentuan dan Kebijakan Privasi | ServisRumah",
    description: "Syarat & ketentuan layanan servis ServisRumah: pemesanan, rincian biaya, pembatalan & pengembalian dana, garansi 30 hari, tanggung jawab, pelindungan data pribadi, dan penyelesaian sengketa.",
    canonical: `${SITE}/syarat-ketentuan`,
  });
  return (
    <LandingLayout bookHref="/?pesan=ac" whatsappMessage="Halo ServisRumah, saya ingin bertanya tentang syarat & ketentuan.">
      <article className="mx-auto max-w-3xl px-5 py-14 sm:px-8" data-testid="terms-page">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]">{business.name}</p>
        <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl" data-testid="terms-title">Syarat &amp; Ketentuan Layanan dan Kebijakan Privasi</h1>
        <p className="mt-3 text-sm text-slate-500" data-testid="terms-version">Berlaku sejak {TERMS_EFFECTIVE} · versi {TERMS_VERSION}</p>
        <p className="mt-4 text-[15px] leading-relaxed text-slate-700">Mohon baca dengan saksama sebelum memesan. Ketentuan ini mengatur hak dan kewajiban Anda sebagai Pelanggan dan Kami sebagai penyedia layanan, dan disusun dengan berpedoman pada peraturan perundang-undangan Republik Indonesia.</p>

        <nav className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4" aria-label="Daftar isi" data-testid="terms-toc">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Daftar isi</p>
          <ol className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            {sections.map((section) => (
              <li key={section.id}><a href={`#${section.id}`} className="text-[#0F52BA] transition-colors duration-150 hover:text-[#0B3C88] hover:underline" data-testid={`terms-toc-${section.id}`}>{section.title}</a></li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-9">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-24" data-testid={`terms-section-${section.id}`}>
              <h2 className="font-heading text-lg font-bold text-slate-900">{section.title}</h2>
              {section.basis && <p className="mt-1 text-xs text-slate-500">Dasar hukum: {section.basis}</p>}
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-slate-700">
                {section.items.map((item) => <li key={item}>{item}</li>)}
              </ol>
            </section>
          ))}
        </div>

        <section className="mt-12 rounded-xl border border-slate-200 p-5" data-testid="terms-legal-basis">
          <h2 className="font-heading text-base font-bold text-slate-900">Peraturan yang menjadi pedoman</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            {LEGAL_BASIS.map((law) => <li key={law}>{law}</li>)}
          </ul>
        </section>
        <p className="mt-10 text-sm text-slate-500">Pertanyaan tentang ketentuan ini? Hubungi kami lewat WhatsApp {business.phone} atau kembali ke <Link to="/" className="font-semibold text-[#0F52BA] hover:underline" data-testid="terms-home-link">beranda</Link>.</p>
      </article>
    </LandingLayout>
  );
}
