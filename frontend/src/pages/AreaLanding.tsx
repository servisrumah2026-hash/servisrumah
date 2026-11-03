import { Link, useParams } from "react-router-dom";
import { ArrowRight, MapPin } from "lucide-react";
import { AREA_PAGES, SERVICE_PAGES, SITE } from "@/content/landing";
import { FeaturedReviews } from "@/components/FeaturedReviews";
import { LandingFaq, LandingHero, LandingLayout } from "@/components/LandingLayout";
import { usePageMeta } from "@/lib/usePageMeta";
import Home from "@/pages/Home";

export default function AreaLanding() {
  const { slug } = useParams();
  const page = AREA_PAGES.find((item) => item.slug === slug);
  if (!page) return <Home />;
  return <AreaLandingContent slug={page.slug} />;
}

function AreaLandingContent({ slug }: { slug: string }) {
  const page = AREA_PAGES.find((item) => item.slug === slug) ?? AREA_PAGES[0];
  usePageMeta({ title: page.title, description: page.description, canonical: `${SITE}/area/${page.slug}` });

  return (
    <LandingLayout bookHref="/?pesan=ac">
      <LandingHero
        eyebrow={`Area layanan · ${page.name}`}
        title={page.h1}
        intro={page.intro}
        bookHref="/?pesan=ac"
        aside={
          <div className="rounded-3xl border border-slate-200 bg-[#F8FAFC] p-6 shadow-sm" data-testid="area-landing-districts-card">
            <p className="flex items-center gap-2 font-heading font-bold text-slate-900"><MapPin className="size-4 text-[#059669]" />Wilayah yang dilayani</p>
            <ul className="mt-4 flex flex-wrap gap-1.5" data-testid="area-landing-districts">
              {page.districts.map((district) => <li key={district} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">{district}</li>)}
            </ul>
          </div>
        }
      />
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20" data-testid="area-landing-services">
        <h2 className="font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="area-landing-services-title">Layanan servis di {page.name}</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICE_PAGES.map((service) => (
            <li key={service.slug}>
              <Link to={`/layanan/${service.slug}`} className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#0F52BA]/40 hover:shadow-md" data-testid={`area-landing-service-${service.slug}`}>
                <h3 className="font-heading font-bold text-slate-900">{service.name}</h3>
                <p className="mt-1.5 flex-1 text-sm leading-6 text-slate-600">{service.problems.slice(0, 3).map((item) => item.title).join(", ")}, dan lainnya.</p>
                <p className="mt-4 flex items-center justify-between text-sm font-bold text-[#0F52BA]">Mulai {service.priceFrom}<ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" /></p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <FeaturedReviews title={`Ulasan pelanggan ServisRumah`} limit={3} />
      <LandingFaq title="Pertanyaan umum" items={page.faq} />
    </LandingLayout>
  );
}
