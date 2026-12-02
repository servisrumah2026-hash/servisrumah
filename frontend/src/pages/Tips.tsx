import { Link, useParams } from "react-router-dom";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { ARTICLES } from "@/content/articles";
import { SERVICE_PAGES, SITE } from "@/content/landing";
import { LandingLayout } from "@/components/LandingLayout";
import { usePageMeta } from "@/lib/usePageMeta";

const dateLabel = (value: string) => new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

export function TipsIndex() {
  usePageMeta({
    title: "Tips Perawatan AC, Kulkas, Mesin Cuci & Kompor | ServisRumah",
    description: "Kumpulan tips perawatan alat rumah tangga dari teknisi ServisRumah: kapan cuci AC, kulkas tidak dingin, merawat mesin cuci, api kompor, dan hemat listrik.",
    canonical: `${SITE}/tips.html`,
  });
  const [lead, ...rest] = ARTICLES;
  return (
    <LandingLayout bookHref="/?pesan=ac" whatsappMessage="Halo ServisRumah, saya ingin bertanya tentang perawatan alat rumah tangga.">
      <section className="border-b border-slate-200 bg-white" data-testid="tips-hero">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="tips-eyebrow">Tips & artikel</p>
          <h1 className="mt-3 max-w-3xl font-heading text-4xl font-bold leading-[1.1] tracking-tight text-slate-950 sm:text-5xl" data-testid="tips-title">Tips perawatan alat rumah tangga dari teknisi kami</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg" data-testid="tips-description">Panduan praktis agar AC, kulkas, mesin cuci, dan kompor Anda awet, hemat listrik, dan aman dipakai.</p>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16" data-testid="tips-list">
        <Link to={`/tips/${lead.slug}.html`} className="group grid gap-6 rounded-3xl border border-[#0F52BA]/20 bg-gradient-to-br from-blue-50 to-white p-6 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lg lg:grid-cols-[1.4fr_1fr] lg:p-10" data-testid={`tips-card-${lead.slug}`}>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#0F52BA]">Artikel pilihan · {lead.serviceName}</p>
            <h2 className="mt-3 font-heading text-2xl font-bold leading-tight text-slate-950 sm:text-3xl">{lead.title}</h2>
            <p className="mt-3 text-base leading-7 text-slate-600">{lead.excerpt}</p>
          </div>
          <div className="flex items-end justify-between gap-4 text-sm text-slate-500 lg:flex-col lg:items-end"><span className="flex items-center gap-1.5"><Clock className="size-4" />{lead.readMinutes} menit baca</span><span className="flex items-center gap-1.5 font-bold text-[#0F52BA]">Baca artikel<ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" /></span></div>
        </Link>
        <ul className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {rest.map((article) => (
            <li key={article.slug}>
              <Link to={`/tips/${article.slug}.html`} className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#0F52BA]/40 hover:shadow-md" data-testid={`tips-card-${article.slug}`}>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">{article.serviceName}</p>
                <h2 className="mt-2 font-heading text-lg font-bold leading-snug text-slate-900">{article.title}</h2>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{article.excerpt}</p>
                <span className="mt-4 flex items-center justify-between text-xs text-slate-500"><span className="flex items-center gap-1.5"><Clock className="size-3.5" />{article.readMinutes} menit</span><ArrowRight className="size-4 text-[#0F52BA] transition-transform duration-200 group-hover:translate-x-1" /></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </LandingLayout>
  );
}

export function ArticlePage() {
  const slug = useParams().slug?.replace(/\.html$/, ""); // crawlable URLs end in .html
  const article = ARTICLES.find((item) => item.slug === slug) ?? null;
  if (!article) return <TipsIndex />;
  return <ArticleContent slug={article.slug} />;
}

function ArticleContent({ slug }: { slug: string }) {
  const article = ARTICLES.find((item) => item.slug === slug) ?? ARTICLES[0];
  const service = SERVICE_PAGES.find((page) => page.slug === article.serviceSlug) ?? SERVICE_PAGES[0];
  usePageMeta({ title: `${article.title} | ServisRumah`, description: article.description, canonical: `${SITE}/tips/${article.slug}.html` });
  const related = ARTICLES.filter((item) => item.slug !== article.slug).slice(0, 3);

  return (
    <LandingLayout bookHref={`/?pesan=${service.categoryId}`} whatsappMessage={`Halo ServisRumah, saya membaca artikel "${article.title}" dan ingin bertanya.`}>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16" data-testid="article-page">
        <nav className="flex items-center gap-2 text-sm text-slate-500" data-testid="article-breadcrumb"><Link to="/tips.html" className="font-semibold text-[#0F52BA] hover:underline" data-testid="article-breadcrumb-tips-link">Tips</Link><span>/</span><span>{article.serviceName}</span></nav>
        <h1 className="mt-4 font-heading text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl" data-testid="article-title">{article.title}</h1>
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500" data-testid="article-meta"><span className="flex items-center gap-1.5"><BookOpen className="size-4" />Tim teknisi ServisRumah</span><span>{dateLabel(article.published)}</span><span className="flex items-center gap-1.5"><Clock className="size-4" />{article.readMinutes} menit baca</span></p>
        <p className="mt-6 text-lg leading-8 text-slate-700" data-testid="article-excerpt">{article.excerpt}</p>
        <div className="mt-8 space-y-8" data-testid="article-body">
          {article.sections.map((section, index) => (
            <section key={section.heading} data-testid={`article-section-${index}`}>
              <h2 className="font-heading text-xl font-bold text-slate-900">{section.heading}</h2>
              {(section.paragraphs ?? []).map((text, p) => <p key={p} className="mt-3 text-base leading-7 text-slate-600">{text}</p>)}
              {section.bullets && <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-7 text-slate-600 marker:text-[#0F52BA]">{section.bullets.map((text) => <li key={text}>{text}</li>)}</ul>}
            </section>
          ))}
        </div>
        <aside className="mt-12 rounded-3xl bg-[#0F52BA] p-6 text-white shadow-[0_28px_70px_-30px_rgba(15,82,186,0.7)] sm:p-8" data-testid="article-cta">
          <p className="text-sm font-semibold text-blue-100">Butuh bantuan teknisi?</p>
          <p className="mt-1 font-heading text-2xl font-bold">{service.name} mulai {service.priceFrom}</p>
          <p className="mt-2 text-sm leading-6 text-blue-100">Teknisi datang ke rumah di Bandung Raya, rincian biaya jelas sebelum dikerjakan, garansi 30 hari.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to={`/?pesan=${service.categoryId}`} className="inline-flex h-11 items-center gap-2 rounded-lg bg-white px-5 text-sm font-bold text-[#0F52BA] transition-colors duration-150 hover:bg-blue-50" data-testid="article-cta-book-link">Pesan {service.name.toLowerCase()}<ArrowRight className="size-4" /></Link>
            <Link to={`/layanan/${service.slug}.html`} className="inline-flex h-11 items-center rounded-lg border border-white/40 px-5 text-sm font-bold text-white transition-colors duration-150 hover:bg-white/10" data-testid="article-cta-service-link">Lihat detail layanan</Link>
          </div>
        </aside>
        <section className="mt-12" data-testid="article-related">
          <h2 className="font-heading text-lg font-bold text-slate-900">Artikel lainnya</h2>
          <ul className="mt-4 space-y-3">{related.map((item) => <li key={item.slug}><Link to={`/tips/${item.slug}.html`} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors duration-150 hover:border-[#0F52BA]/40 hover:text-[#0F52BA]" data-testid={`article-related-${item.slug}`}>{item.title}<ArrowRight className="size-4 shrink-0" /></Link></li>)}</ul>
        </section>
      </article>
    </LandingLayout>
  );
}
