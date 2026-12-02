import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, ChevronDown, Clock, MapPin, Phone, Wrench } from "lucide-react";
import { AREA_PAGES, DISTRICT_PAGES, SERVICE_PAGES } from "@/content/landing";
import type { SeoItem } from "@/content/landing";
import { ARTICLES } from "@/content/articles";
import { phoneTel } from "@/content/business";
import { BusinessLdSync, useBusiness } from "@/lib/useBusiness";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";

export function LandingLayout({ children, bookHref, whatsappMessage }: { children: ReactNode; bookHref: string; whatsappMessage: string }) {
  return (
    <main className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl" data-testid="landing-header">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5" data-testid="landing-brand-link">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-4" /></span>
            <span className="font-heading text-lg font-bold text-slate-900">Servis<span className="text-[#0F52BA]">Rumah</span></span>
          </Link>
          <Link to={bookHref} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0F52BA] px-4 text-sm font-bold text-white transition-colors duration-150 hover:bg-[#0B3C88]" data-testid="landing-header-book-link">Pesan teknisi <ArrowRight className="size-4" /></Link>
        </div>
      </header>
      {children}
      <LandingLinks />
      <ContactStrip />
      <WhatsAppFloat message={whatsappMessage} />
    </main>
  );
}

export function LandingHero({ eyebrow, title, intro, bookHref, aside }: { eyebrow: string; title: string; intro: string[]; bookHref: string; aside?: ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-white" data-testid="landing-hero">
      <div className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-blue-100/60 blur-3xl" />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end lg:gap-16 lg:px-8 lg:py-20">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="landing-eyebrow">{eyebrow}</p>
          <h1 className="mt-3 max-w-3xl font-heading text-4xl font-bold leading-[1.1] tracking-tight text-slate-950 sm:text-5xl" data-testid="landing-title">{title}</h1>
          {intro.map((text, index) => <p key={index} className="mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg" data-testid={`landing-intro-${index}`}>{text}</p>)}
          <Link to={bookHref} className="mt-8 inline-flex h-11 items-center gap-2 rounded-lg bg-[#0F52BA] px-5 text-sm font-bold text-white transition-colors duration-150 hover:bg-[#0B3C88]" data-testid="landing-hero-book-link">Jadwalkan servis sekarang <ArrowRight className="size-4" /></Link>
        </div>
        {aside}
      </div>
    </section>
  );
}

export function LandingFaq({ title, items }: { title: string; items: SeoItem[] }) {
  return (
    <section className="border-t border-slate-200 bg-[#F1F5F9]" data-testid="landing-faq-section">
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="font-heading text-2xl font-bold tracking-tight text-slate-950" data-testid="landing-faq-title">{title}</h2>
        <div className="mt-6 space-y-3">
          {items.map((item, index) => (
            <details key={item.title} className="group rounded-2xl border border-slate-200 bg-white p-5 open:shadow-sm" data-testid={`landing-faq-item-${index}`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading font-bold text-slate-900" data-testid={`landing-faq-question-${index}`}>{item.title}<ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-180" /></summary>
              <p className="mt-3 text-sm leading-6 text-slate-600" data-testid={`landing-faq-answer-${index}`}>{item.text}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Internal links to every service & area page (shown on landing pages and the homepage). */
export function LandingLinks() {
  return (
    <section className="border-t border-slate-200 bg-white" data-testid="landing-links-section">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-3 lg:px-8">
        <div>
          <h2 className="font-heading text-lg font-bold text-slate-900" data-testid="landing-links-services-title">Layanan servis</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {SERVICE_PAGES.map((page) => <li key={page.slug}><Link to={`/layanan/${page.slug}.html`} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-3.5 py-1.5 text-sm font-semibold text-slate-700 transition-colors duration-150 hover:border-[#0F52BA] hover:text-[#0F52BA]" data-testid={`landing-link-service-${page.slug}`}><Wrench className="size-3.5" />{page.name}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="font-heading text-lg font-bold text-slate-900" data-testid="landing-links-areas-title">Area layanan Bandung Raya</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {[...AREA_PAGES, ...DISTRICT_PAGES].map((page) => <li key={page.slug}><Link to={`/area/${page.slug}.html`} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-3.5 py-1.5 text-sm font-semibold text-slate-700 transition-colors duration-150 hover:border-[#059669] hover:text-[#059669]" data-testid={`landing-link-area-${page.slug}`}><MapPin className="size-3.5" />{page.name}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className="font-heading text-lg font-bold text-slate-900" data-testid="landing-links-tips-title"><Link to="/tips.html" className="hover:text-[#0F52BA]" data-testid="landing-link-tips-index">Tips perawatan</Link></h2>
          <ul className="mt-4 space-y-2">
            {ARTICLES.map((article) => <li key={article.slug}><Link to={`/tips/${article.slug}.html`} className="flex items-start gap-2 text-sm font-medium text-slate-600 transition-colors duration-150 hover:text-[#0F52BA]" data-testid={`landing-link-tip-${article.slug}`}><BookOpen className="mt-0.5 size-3.5 shrink-0" />{article.title}</Link></li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

function ContactStrip() {
  const business = useBusiness();
  return (
    <footer className="border-t border-slate-200 bg-[#0B1B3A] text-slate-300" data-testid="landing-contact-strip">
      <BusinessLdSync />
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 pb-24 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-6 sm:pr-64 lg:pl-8">
        <p className="font-heading font-bold text-white" data-testid="landing-contact-brand">{business.name} · Servis panggilan {business.region}</p>
        {business.address && <p className="text-xs text-slate-400 sm:max-w-sm" data-testid="landing-contact-address">{business.maps_url ? <a href={business.maps_url} target="_blank" rel="noopener noreferrer" className="hover:text-white">{business.address}</a> : business.address}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <a href={`tel:${phoneTel(business.phone)}`} className="flex items-center gap-1.5 hover:text-white" data-testid="landing-contact-phone"><Phone className="size-4" />{business.phone}</a>
          <span className="flex items-center gap-1.5" data-testid="landing-contact-hours"><Clock className="size-4" />{business.hours_label}</span>
        </div>
      </div>
    </footer>
  );
}
