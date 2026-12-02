import { Link, useNavigate, useParams } from "react-router-dom";
import { BadgeCheck, CheckCircle2, MapPin } from "lucide-react";
import { AREA_NAMES, AREA_PAGES, SERVICE_PAGES, SITE } from "@/content/landing";
import { FeaturedReviews } from "@/components/FeaturedReviews";
import { TutorialVideoSection } from "@/components/TutorialVideo";
import { LandingFaq, LandingHero, LandingLayout } from "@/components/LandingLayout";
import { usePageMeta } from "@/lib/usePageMeta";
import Home from "@/pages/Home";

export default function ServiceLanding() {
  const slug = useParams().slug?.replace(/\.html$/, ""); // crawlable URLs end in .html
  const page = SERVICE_PAGES.find((item) => item.slug === slug);
  if (!page) return <Home />;
  return <ServiceLandingContent slug={page.slug} />;
}

function ServiceLandingContent({ slug }: { slug: string }) {
  const page = SERVICE_PAGES.find((item) => item.slug === slug) ?? SERVICE_PAGES[0];
  usePageMeta({ title: page.title, description: page.description, canonical: `${SITE}/layanan/${page.slug}.html` });
  const bookHref = `/?pesan=${page.categoryId}`;
  const navigate = useNavigate();

  return (
    <LandingLayout bookHref={bookHref} whatsappMessage={`Halo ServisRumah, saya ingin bertanya tentang ${page.name.toLowerCase()}.`}>
      <LandingHero
        eyebrow="Layanan ServisRumah"
        title={page.h1}
        intro={page.intro}
        bookHref={bookHref}
        aside={
          <div className="rounded-3xl border border-slate-200 bg-[#F8FAFC] p-6 shadow-sm" data-testid="service-landing-price-card">
            <p className="text-sm font-semibold text-slate-500">{page.name}</p>
            <p className="mt-1 font-heading text-3xl font-bold text-[#0F52BA]" data-testid="service-landing-price">Mulai {page.priceFrom}</p>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
              {["Rincian biaya sebelum dikerjakan", "Biaya kunjungan dipotong dari tagihan", "Foto sebelum & sesudah", "Garansi servis 30 hari"].map((text, index) => <li key={text} className="flex items-center gap-2" data-testid={`service-landing-perk-${index}`}><CheckCircle2 className="size-4 text-[#059669]" />{text}</li>)}
            </ul>
          </div>
        }
      />
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20" data-testid="service-landing-problems">
        <h2 className="font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="service-landing-problems-title">Kerusakan {page.name.replace("Servis ", "")} yang kami tangani</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {page.problems.map((item, index) => (
            <li key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5 transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#0F52BA]/40" data-testid={`service-landing-problem-${index}`}>
              <BadgeCheck className="size-5 text-[#0F52BA]" />
              <h3 className="mt-3 font-heading font-bold text-slate-900">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">{item.text}</p>
            </li>
          ))}
        </ul>
        <div className="mt-10 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-5" data-testid="service-landing-areas">
          <p className="flex items-center gap-2 font-heading font-bold text-slate-900"><MapPin className="size-4 text-[#059669]" />Melayani Bandung Raya</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">{page.name} panggilan tersedia di {AREA_NAMES.join(", ")}.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {AREA_PAGES.map((area) => <Link key={area.slug} to={`/area/${area.slug}.html`} className="text-sm font-semibold text-[#059669] underline-offset-4 hover:underline" data-testid={`service-landing-area-link-${area.slug}`}>{page.name} di {area.name}</Link>)}
          </div>
        </div>
      </section>
      <TutorialVideoSection onBook={() => navigate(bookHref)} />
      <FeaturedReviews categoryId={page.categoryId} title={`Ulasan pelanggan ${page.name.toLowerCase()}`} limit={3} />
      <LandingFaq title={`Pertanyaan seputar ${page.name.toLowerCase()}`} items={page.faq} />
    </LandingLayout>
  );
}
