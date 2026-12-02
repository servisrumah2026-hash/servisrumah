import { BalanceReminders } from "@/components/PaymentPanel";
import { LoyaltyCard } from "@/components/LoyaltyCard";
import { PromoBanner } from "@/components/PromoBanner";
import { HomeAbout } from "@/components/HomeAbout";
import { FeaturedReviews } from "@/components/FeaturedReviews";
import { TutorialVideoButton, trackTutorialBooking } from "@/components/TutorialVideo";
import { AdSlider } from "@/components/AdSlider";
import { LandingLinks } from "@/components/LandingLayout";
import { HOME_META, usePageMeta } from "@/lib/usePageMeta";
import { phoneTel, whatsappUrl } from "@/content/business";
import { BusinessLdSync, useBusiness } from "@/lib/useBusiness";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ClipboardList,
  HardHat,
  ImageIcon,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wrench,
} from "lucide-react";

import { CategoryIcon } from "@/components/CategoryIcon";
import { NotificationCenter } from "@/components/NotificationCenter";
import { RequestDetailDialog } from "@/components/RequestDetailDialog";
import { RequestWizard } from "@/components/RequestWizard";
import { StatusBadge } from "@/components/StatusBadge";
import { Card, CardContent } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  CATEGORY_FALLBACKS,
  CLOSED_STATUSES,
  TIME_SLOT_LABELS,
  addMyRequestId,
  formatDate,
  getMyRequestIds,
  type ServiceCategory,
  type TechnicianUser,
  type ServiceRequest,
} from "@/lib/servis";

type TrackingFilter = "all" | "active" | "completed";

function RequestStatusCard({ request, onOpen }: { request: ServiceRequest; onOpen: () => void }) {
  return (
    <Card className="cursor-pointer border-slate-200 shadow-sm transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md" onClick={onOpen} data-testid={`request-card-${request.id}`}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-bold tracking-wider text-slate-400" data-testid={`request-code-${request.id}`}>{request.request_code}</p>
            <h3 className="mt-1 font-heading text-base font-bold text-slate-900" data-testid={`request-category-${request.id}`}>{request.category_name} · {request.issue}</h3>
          </div>
          <StatusBadge status={request.status} testId={`request-status-${request.id}`} />
        </div>
        <div className="mt-4 grid gap-2 text-sm text-slate-500">
          <p className="flex items-center gap-2" data-testid={`request-date-${request.id}`}><CalendarDays className="size-4 text-slate-400" />{formatDate(request.preferred_date)} · {TIME_SLOT_LABELS[request.time_slot]}</p>
          <p className="flex items-start gap-2" data-testid={`request-address-${request.id}`}><MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" />{request.address}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p className="flex items-center gap-2" data-testid={`request-technician-${request.id}`}><UserRound className="size-4 text-slate-400" />{request.technician_name ?? "Menunggu penugasan"}</p>
            {request.photo_ids.length > 0 && <p className="flex items-center gap-2" data-testid={`request-photo-count-${request.id}`}><ImageIcon className="size-4 text-slate-400" />{request.photo_ids.length} foto</p>}
          </div>
        </div>
        <p className="mt-4 flex items-center gap-1 text-xs font-bold text-[#0F52BA]" data-testid={`request-open-${request.id}`}>Lihat progres <ArrowRight className="size-3.5" /></p>
      </CardContent>
    </Card>
  );
}

export default function Home() {
  const business = useBusiness();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<TrackingFilter>("all");
  const [myIds, setMyIds] = useState<string[]>(() => getMyRequestIds());
  const [openRequestId, setOpenRequestId] = useState<string | null>(null);
  const idsKey = myIds.join(",");

  const staffSession = useQuery({ queryKey: ["auth", "session"], queryFn: () => apiGet<TechnicianUser | null>("/auth/session"), retry: false, staleTime: 60000 });
  const isStaff = Boolean(staffSession.data);
  const categoriesQuery = useQuery({ queryKey: ["service-categories"], queryFn: () => apiGet<ServiceCategory[]>("/services/categories"), retry: false });
  const requestsQuery = useQuery({
    queryKey: ["my-requests", idsKey],
    queryFn: () => apiGet<ServiceRequest[]>(`/service-requests?ids=${encodeURIComponent(idsKey)}`),
    enabled: myIds.length > 0,
    refetchInterval: 15000,
    retry: false,
  });
  // Free return visits booked by the operator arrive linked to a known request: remember them on this device.
  useEffect(() => {
    const unknown = (requestsQuery.data ?? []).filter((request) => !myIds.includes(request.id));
    if (unknown.length > 0) {
      let next = myIds;
      for (const request of unknown) next = addMyRequestId(request.id);
      setMyIds(next);
    }
  }, [requestsQuery.data, myIds]);
  const categories = categoriesQuery.data ?? CATEGORY_FALLBACKS;
  const requests = useMemo(() => (requestsQuery.isError ? [] : requestsQuery.data ?? []), [requestsQuery.isError, requestsQuery.data]);
  const filteredRequests = useMemo(
    () =>
      requests.filter((request) =>
        statusFilter === "all" ? true : statusFilter === "completed" ? request.status === "completed" : !CLOSED_STATUSES.includes(request.status),
      ),
    [statusFilter, requests],
  );

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const [prefillPromo, setPrefillPromo] = useState<{ code: string; nonce: number } | null>(null);
  const applyPromo = (code: string) => {
    setPrefillPromo({ code, nonce: Date.now() });
    window.setTimeout(() => scrollTo("request-section"), 50);
  };
  usePageMeta(HOME_META);
  const [searchParams, setSearchParams] = useSearchParams();
  const promoFromLink = searchParams.get("promo");
  const trackFromLink = searchParams.get("lacak");
  const presenceFromLink = searchParams.get("hadir");
  const bookFromLink = searchParams.get("pesan");
  const [prefillCategory, setPrefillCategory] = useState<{ id: string; nonce: number } | null>(null);
  useEffect(() => {
    // "Pesan teknisi" from a /layanan or /area landing page: preselect the appliance and jump to the form.
    if (!bookFromLink) return;
    setPrefillCategory({ id: bookFromLink, nonce: Date.now() });
    setSearchParams({}, { replace: true });
    window.setTimeout(() => scrollTo("request-section"), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookFromLink]);
  useEffect(() => {
    // "Ya, saya ada di rumah" button in the H-1 reminder email: confirm presence, then open the order.
    if (!presenceFromLink || !/^[0-9a-f-]{36}$/i.test(presenceFromLink)) return;
    setMyIds(addMyRequestId(presenceFromLink));
    setSearchParams({}, { replace: true });
    apiPost<ServiceRequest>(`/service-requests/${presenceFromLink}/confirm-presence`)
      .then((updated) => {
        queryClient.setQueryData(["service-request", presenceFromLink], updated);
        void queryClient.invalidateQueries({ queryKey: ["my-requests"] });
        toast.success("Terima kasih! Kehadiran Anda sudah dikonfirmasi", { id: `presence-${presenceFromLink}`, description: `Teknisi akan datang sesuai jadwal pesanan ${updated.request_code}.` });
      })
      .catch((error: unknown) => toast.error(apiErrorMessage(error, "Konfirmasi kehadiran gagal")))
      .finally(() => setOpenRequestId(presenceFromLink));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenceFromLink]);
  useEffect(() => {
    // Tracking link from the confirmation / reminder email: remember the order on this device and open it.
    if (!trackFromLink || !/^[0-9a-f-]{36}$/i.test(trackFromLink)) return;
    setMyIds(addMyRequestId(trackFromLink));
    setOpenRequestId(trackFromLink);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackFromLink]);
  useEffect(() => {
    if (!promoFromLink) return;
    applyPromo(promoFromLink.toUpperCase());
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promoFromLink]);

  return (
    <main className="min-h-screen overflow-hidden bg-[#F8FAFC] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl" data-testid="site-header">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <button type="button" className="flex items-center gap-2.5" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} data-testid="brand-home-button"><span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white shadow-sm"><Wrench className="size-5" /></span><span className="font-heading text-lg font-bold tracking-tight text-slate-950" data-testid="brand-name">Servis<span className="text-[#0F52BA]">Rumah</span></span></button>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex" data-testid="desktop-navigation"><button type="button" onClick={() => scrollTo("services-section")} className="transition-colors hover:text-[#0F52BA]" data-testid="nav-services-button">Layanan</button><button type="button" onClick={() => scrollTo("tracking-section")} className="transition-colors hover:text-[#0F52BA]" data-testid="nav-tracking-button">Lacak servis</button></nav>
          <div className="flex items-center gap-2">
            {isStaff && <Link to="/teknisi" className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#0F52BA]/30 bg-blue-50 px-3 text-sm font-bold text-[#0F52BA] transition-colors duration-150 hover:bg-[#0F52BA] hover:text-white" data-testid="header-team-panel-button"><ClipboardList className="size-4" />Panel tim</Link>}
            <NotificationCenter requestIds={myIds} onOpenRequest={setOpenRequestId} requests={requestsQuery.data ?? []} />
            <Button type="button" onClick={() => scrollTo("request-section")} className="hidden bg-[#0F52BA] hover:bg-[#0B3C88] sm:inline-flex" size="lg" data-testid="header-book-button">Pesan teknisi <ArrowRight className="size-4" /></Button>
          </div>
        </div>
      </header>

      <PromoBanner onUse={applyPromo} />
      <section className="relative border-b border-slate-200 bg-white" data-testid="hero-section">
        <div className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-blue-100/60 blur-3xl" />
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16 lg:px-8 lg:py-20">
          <div className="relative">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0F52BA]" data-testid="hero-trust-badge"><Sparkles className="size-3.5" />Teknisi berpengalaman, rumah lebih nyaman</div>
            <h1 className="max-w-2xl font-heading text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 sm:text-5xl lg:text-[3.75rem]" data-testid="hero-title">Alat rumah bermasalah? <span className="text-[#0F52BA]">Kami bereskan.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 sm:text-lg" data-testid="hero-description">Pesan teknisi terpercaya untuk AC, kulkas, mesin cuci, dan alat rumah tangga lainnya. Lampirkan foto kerusakan dan pantau progresnya langsung dari sini.</p>
            <div className="mt-8 flex flex-wrap items-center gap-4"><Button type="button" onClick={() => scrollTo("request-section")} className="h-11 bg-[#0F52BA] px-5 hover:bg-[#0B3C88]" data-testid="hero-book-button">Jadwalkan servis <ArrowRight className="size-4" /></Button><button type="button" onClick={() => scrollTo("tracking-section")} className="flex items-center gap-2 text-sm font-bold text-slate-600 transition-colors hover:text-[#0F52BA]" data-testid="hero-track-button"><Search className="size-4" />Lacak permintaan</button><TutorialVideoButton onBook={() => scrollTo("request-section")} /></div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs font-semibold text-slate-500" data-testid="hero-proof-row"><span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" />Estimasi transparan</span><span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" />Garansi servis</span><span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" />Notifikasi progres</span></div>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
          <div className="relative min-h-[330px] overflow-hidden rounded-3xl bg-[#0F52BA] shadow-[0_28px_70px_-30px_rgba(15,82,186,0.7)]" data-testid="hero-image-card">
            <img src="https://images.unsplash.com/photo-1792799888905-8696bd32a11a?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1MDZ8MHwxfHNlYXJjaHwyfHxhcHBsaWFuY2UlMjByZXBhaXIlMjB0ZWNobmljaWFuJTIwZml4aW5nJTIwYWlyJTIwY29uZGl0aW9uZXIlMjByZWZyaWdlcmF0b3IlMjB3YXNoaW5nJTIwbWFjaGluZXxlbnwwfHx8fDE3OTM1ODExMzh8MA&ixlib=rb-4.1.0&q=85" alt="Teknisi memperbaiki alat rumah tangga" className="absolute inset-0 size-full object-cover opacity-80" data-testid="hero-technician-image" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#062e70] via-transparent to-blue-900/10" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white"><div><p className="text-sm font-semibold text-blue-100" data-testid="hero-image-eyebrow">Servis panggilan ke rumah</p><p className="mt-1 font-heading text-xl font-bold" data-testid="hero-image-title">Satu pesan, teknisi meluncur.</p></div><div className="flex size-12 shrink-0 animate-soft-float items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md"><ShieldCheck className="size-6" /></div></div>
          </div>
            <AdSlider />
          </div>
        </div>
      </section>

      <section id="services-section" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20" data-testid="services-section">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="services-eyebrow">Layanan kami</p><h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="services-title">Apa yang perlu diperbaiki?</h2></div><p className="max-w-sm text-sm leading-6 text-slate-500 sm:text-right" data-testid="services-description">Pilih kategori alat untuk melihat layanan yang tersedia.</p></div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-testid="service-category-grid">
          {categories.map((category) => <button key={category.id} type="button" onClick={() => scrollTo("request-section")} className="group flex min-h-48 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-[0_18px_40px_-26px_rgba(15,82,186,0.65)]" data-testid={`service-category-${category.id}-card`}><div><span className="flex size-11 items-center justify-center rounded-xl bg-blue-50 text-[#0F52BA] transition-colors group-hover:bg-[#0F52BA] group-hover:text-white"><CategoryIcon iconKey={category.icon_key} /></span><h3 className="mt-5 font-heading text-base font-bold text-slate-900" data-testid={`service-card-${category.id}-title`}>{category.name}</h3><p className="mt-2 text-sm leading-5 text-slate-500" data-testid={`service-card-${category.id}-description`}>{category.description}</p></div><p className="mt-4 text-xs font-bold text-[#059669]" data-testid={`service-card-${category.id}-price`}>{category.price_estimate}</p></button>)}
        </div>
      </section>

      <section id="request-section" className="scroll-mt-20 border-y border-slate-200 bg-[#F1F5F9]" data-testid="request-section">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-start lg:gap-20 lg:px-8 lg:py-20">
          <div className="pt-2 lg:sticky lg:top-24"><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="request-eyebrow">Mudah dan cepat</p><h2 className="mt-3 font-heading text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl" data-testid="request-title">Ceritakan masalahnya, kami carikan solusinya.</h2><p className="mt-5 max-w-md text-base leading-7 text-slate-600" data-testid="request-description">Isi detail singkat dan lampirkan foto agar teknisi datang dengan persiapan yang tepat.</p><div className="mt-8 space-y-5" data-testid="request-benefits"><div className="flex gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0F52BA] shadow-sm"><Clock3 className="size-4" /></span><div><p className="text-sm font-bold text-slate-800" data-testid="benefit-fast-title">Konfirmasi dalam 15 menit</p><p className="mt-1 text-sm text-slate-500" data-testid="benefit-fast-description">Kabar terbaru langsung masuk ke notifikasi.</p></div></div><div className="flex gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0F52BA] shadow-sm"><ShieldCheck className="size-4" /></span><div><p className="text-sm font-bold text-slate-800" data-testid="benefit-trust-title">Teknisi terverifikasi</p><p className="mt-1 text-sm text-slate-500" data-testid="benefit-trust-description">Pengerjaan rapi dan ada garansi servis.</p></div></div></div></div>
          <RequestWizard categories={categories} onSubmitted={(request) => { setMyIds(addMyRequestId(request.id)); trackTutorialBooking(); }} onViewRequest={setOpenRequestId} prefillPromo={prefillPromo} prefillCategory={prefillCategory} />
        </div>
      </section>

      <section id="tracking-section" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20" data-testid="tracking-section">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="tracking-eyebrow">Pantau progres</p><h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="tracking-title">Lacak servis Anda</h2><p className="mt-2 text-sm text-slate-500" data-testid="tracking-description">Permintaan yang dibuat dari perangkat ini, diperbarui otomatis.</p></div><div className="flex w-fit items-center gap-1 rounded-xl bg-slate-100 p-1" data-testid="tracking-filter-tabs">{([["all", "Semua"], ["active", "Proses"], ["completed", "Selesai"]] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setStatusFilter(value)} className={`rounded-lg px-3 py-2 text-xs font-bold transition-[background-color,color,box-shadow] duration-150 ${statusFilter === value ? "bg-white text-[#0F52BA] shadow-sm" : "text-slate-500 hover:text-slate-800"}`} data-testid={`tracking-filter-${value}-button`}>{label}</button>)}</div></div>
        <BalanceReminders requests={requests} onOpen={setOpenRequestId} />
        <LoyaltyCard requests={requests} />
        <div className="mt-8 grid gap-5 md:grid-cols-2" data-testid="request-history-grid">{filteredRequests.map((request) => <RequestStatusCard key={request.id} request={request} onOpen={() => setOpenRequestId(request.id)} />)}</div>
        {filteredRequests.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center" data-testid="request-empty-state">
            <p className="font-heading text-lg font-bold text-slate-800" data-testid="request-empty-title">{requests.length === 0 ? "Belum ada permintaan dari perangkat ini" : "Belum ada servis di status ini"}</p>
            <p className="mt-2 text-sm text-slate-500" data-testid="request-empty-description">{requests.length === 0 ? "Buat permintaan servis pertama Anda, progresnya akan tampil di sini." : "Coba pilih filter lain."}</p>
            {requests.length === 0 && <button type="button" onClick={() => scrollTo("request-section")} className={cn(buttonVariants({ variant: "outline" }), "mt-5")} data-testid="request-empty-book-button">Pesan teknisi</button>}
          </div>
        )}
      </section>

      <FeaturedReviews />
      <HomeAbout />
      <LandingLinks />

      <BusinessLdSync /><footer className="border-t border-slate-200 bg-white" data-testid="site-footer"><div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8"><div><p className="font-heading font-bold text-slate-900" data-testid="footer-brand">ServisRumah</p><p className="mt-1 text-sm text-slate-500" data-testid="footer-tagline">Bikin rumah kembali nyaman.</p>{business.address && <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-500" data-testid="footer-address">{business.maps_url ? <a href={business.maps_url} target="_blank" rel="noopener noreferrer" className="hover:text-[#0F52BA]" data-testid="footer-address-map-link">{business.address}</a> : business.address}</p>}</div><div className="flex flex-wrap items-center gap-4 text-sm text-slate-500"><Link to="/daftar-teknisi" className="flex items-center gap-2 font-semibold text-[#0F52BA] hover:text-[#0B3C88]" data-testid="footer-apply-technician-link"><HardHat className="size-4" />Daftar jadi teknisi</Link>{isStaff && <Link to="/teknisi" className="flex items-center gap-2 hover:text-[#0F52BA]" data-testid="footer-technician-link"><ClipboardList className="size-4" />Panel tim</Link>}<Link to="/tips.html" className="flex items-center gap-2 hover:text-[#0F52BA]" data-testid="footer-tips-link">Tips perawatan</Link><Link to="/syarat-ketentuan" className="flex items-center gap-2 hover:text-[#0F52BA]" data-testid="footer-terms-link">Syarat &amp; Ketentuan</Link><a href={`tel:${phoneTel(business.phone)}`} className="flex items-center gap-2 hover:text-[#0F52BA]" data-testid="footer-phone-link"><Phone className="size-4" />{business.phone}</a><a href={whatsappUrl("Halo ServisRumah, saya ingin bertanya tentang servis.", business.whatsapp)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-[#059669]" data-testid="footer-whatsapp-link"><MessageCircle className="size-4" />WhatsApp</a><span className="text-xs text-slate-400" data-testid="footer-hours">{business.hours_label}</span></div></div></footer>

      <RequestDetailDialog requestId={openRequestId} onClose={() => setOpenRequestId(null)} />
    </main>
  );
}
