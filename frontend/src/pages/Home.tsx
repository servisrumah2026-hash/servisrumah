import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Flame,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Refrigerator,
  Search,
  ShieldCheck,
  Sparkles,
  Wind,
  Wrench,
  WashingMachine,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/api";

interface ServiceCategory {
  id: string;
  name: string;
  description: string;
  price_estimate: string;
  icon_key: string;
}

type TimeSlot = "pagi" | "siang" | "sore";
type RequestStatus = "pending" | "assigned" | "in_progress" | "completed" | "cancelled";

interface BookingForm {
  customer_name: string;
  phone: string;
  category_id: string;
  issue: string;
  address: string;
  preferred_date: string;
  time_slot: TimeSlot | "";
  notes: string;
}

interface ServiceRequest {
  id: string;
  request_code: string;
  customer_name: string;
  phone: string;
  category_id: string;
  category_name: string;
  issue: string;
  address: string;
  preferred_date: string;
  time_slot: TimeSlot;
  notes: string;
  status: RequestStatus;
  created_at: string;
}

const CATEGORY_FALLBACKS: ServiceCategory[] = [
  { id: "ac", name: "AC", description: "Tidak dingin, bocor, atau perlu cuci AC", price_estimate: "Mulai dari Rp 75.000", icon_key: "wind" },
  { id: "kulkas", name: "Kulkas", description: "Kurang dingin, bunga es, atau kompresor bising", price_estimate: "Mulai dari Rp 100.000", icon_key: "refrigerator" },
  { id: "mesin_cuci", name: "Mesin Cuci", description: "Tidak berputar, bocor, atau modul error", price_estimate: "Mulai dari Rp 90.000", icon_key: "washing-machine" },
  { id: "kompor", name: "Kompor", description: "Api kecil, pemantik mati, atau bocor gas", price_estimate: "Mulai dari Rp 80.000", icon_key: "flame" },
  { id: "lainnya", name: "Lainnya", description: "Microwave, dispenser, pompa air, dan lainnya", price_estimate: "Konsultasi awal gratis", icon_key: "package" },
];

const ISSUE_OPTIONS: Record<string, string[]> = {
  ac: ["Tidak dingin", "Bocor air", "Suara bising", "Cuci AC / maintenance", "Mati total"],
  kulkas: ["Kurang dingin", "Bocor / bunga es", "Lampu mati", "Kompresor bising", "Freon habis"],
  mesin_cuci: ["Tidak mau berputar", "Air tidak mengalir", "Bocor", "Suara bergetar kencang", "Modul error"],
  kompor: ["Api merah / kecil", "Pemantik mati", "Bocor gas", "Tersumbat", "Service berkala"],
  lainnya: ["Microwave / oven", "Dispenser air", "Water heater", "Pompa air", "TV / smart device"],
};

const SAMPLE_REQUESTS: ServiceRequest[] = [
  {
    id: "sample-1", request_code: "SRV-8K2P1A", customer_name: "Rina", phone: "081234567890", category_id: "ac", category_name: "AC", issue: "Tidak dingin", address: "Jl. Melati No. 12", preferred_date: "2026-05-12", time_slot: "pagi", notes: "", status: "in_progress", created_at: "2026-05-09T08:30:00Z",
  },
  {
    id: "sample-2", request_code: "SRV-3M7Q9C", customer_name: "Bagus", phone: "081298765432", category_id: "kulkas", category_name: "Kulkas", issue: "Kurang dingin", address: "Komplek Anggrek Blok B", preferred_date: "2026-05-05", time_slot: "siang", notes: "", status: "completed", created_at: "2026-05-02T10:15:00Z",
  },
];

const INITIAL_FORM: BookingForm = {
  customer_name: "",
  phone: "",
  category_id: "ac",
  issue: ISSUE_OPTIONS.ac[0],
  address: "",
  preferred_date: "",
  time_slot: "",
  notes: "",
};

const statusLabels: Record<RequestStatus, string> = {
  pending: "Menunggu konfirmasi",
  assigned: "Teknisi ditugaskan",
  in_progress: "Sedang dikerjakan",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

const statusStyles: Record<RequestStatus, string> = {
  pending: "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]",
  assigned: "border-[#BAE6FD] bg-[#E0F2FE] text-[#075985]",
  in_progress: "border-[#C7D2FE] bg-[#E0E7FF] text-[#3730A3]",
  completed: "border-[#A7F3D0] bg-[#D1FAE5] text-[#065F46]",
  cancelled: "border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]",
};

const timeSlotLabels: Record<TimeSlot, string> = { pagi: "Pagi · 08.00–11.00", siang: "Siang · 11.00–14.00", sore: "Sore · 14.00–17.00" };

function CategoryIcon({ iconKey, className = "size-6" }: { iconKey: string; className?: string }) {
  const icons = { wind: Wind, refrigerator: Refrigerator, "washing-machine": WashingMachine, flame: Flame, package: Package };
  const Icon = icons[iconKey as keyof typeof icons] ?? Wrench;
  return <Icon className={className} aria-hidden="true" />;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}

function RequestWizard({ categories, onSubmitted }: { categories: ServiceCategory[]; onSubmitted: (request: ServiceRequest) => void }) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<BookingForm>(INITIAL_FORM);
  const [submittedRequest, setSubmittedRequest] = useState<ServiceRequest | null>(null);
  const selectedCategory = categories.find((category) => category.id === form.category_id) ?? categories[0];
  const issues = ISSUE_OPTIONS[form.category_id] ?? ISSUE_OPTIONS.ac;
  const queryClient = useQueryClient();

  const createRequest = useMutation({
    mutationFn: (payload: BookingForm) => apiPost<ServiceRequest>("/service-requests", payload),
    onSuccess: (request) => {
      queryClient.invalidateQueries({ queryKey: ["service-requests"] });
      setSubmittedRequest(request);
      onSubmitted(request);
      toast.success("Permintaan servis berhasil dikirim");
    },
    onError: () => toast.error("Permintaan belum terkirim. Coba lagi sebentar."),
  });

  const updateField = (field: keyof BookingForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const continueStep = () => {
    if (step === 1 && (!form.category_id || !form.issue)) return toast.warning("Pilih alat dan keluhan terlebih dahulu");
    if (step === 2 && (!form.customer_name || !form.phone || !form.address)) return toast.warning("Lengkapi data kontak dan alamat");
    if (step === 3 && (!form.preferred_date || !form.time_slot)) return toast.warning("Pilih tanggal dan slot waktu kunjungan");
    setStep((current) => Math.min(current + 1, 4));
  };

  const startNewRequest = () => {
    setForm(INITIAL_FORM);
    setStep(1);
    setSubmittedRequest(null);
  };

  const submitRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createRequest.mutate(form);
  };

  if (submittedRequest) {
    return (
      <Card className="border-emerald-200 bg-white shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]" data-testid="service-request-success-card">
        <CardContent className="flex flex-col items-center px-6 py-10 text-center sm:px-10">
          <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 className="size-8" /></div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-700" data-testid="service-request-success-label">Permintaan diterima</p>
          <h2 className="font-heading text-2xl font-bold text-slate-950" data-testid="service-request-success-title">Kami segera menghubungi Anda</h2>
          <p className="mt-3 max-w-sm text-sm leading-6 text-slate-600" data-testid="service-request-success-message">Simpan kode ini untuk melacak permintaan servis Anda.</p>
          <div className="my-6 rounded-xl bg-slate-50 px-6 py-4" data-testid="service-request-code-card">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Kode permintaan</p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-[#0F52BA]" data-testid="service-request-code">{submittedRequest.request_code}</p>
          </div>
          <Button type="button" variant="outline" onClick={startNewRequest} data-testid="service-request-new-button">Buat permintaan baru <ArrowRight className="size-4" /></Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200 bg-white shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]" data-testid="service-request-wizard-card">
      <CardHeader className="border-b border-slate-100 px-5 pb-5 pt-6 sm:px-7">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="wizard-eyebrow">Pesan teknisi</p>
            <CardTitle className="mt-2 text-xl font-bold text-slate-950" data-testid="wizard-title">Jadwalkan servis di rumah</CardTitle>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0F52BA]" data-testid="wizard-step-indicator">Langkah {step} dari 4</span>
        </div>
        <div className="mt-5 grid grid-cols-4 gap-2" data-testid="wizard-progress">
          {[1, 2, 3, 4].map((item) => <div key={item} className={`h-1.5 rounded-full ${item <= step ? "bg-[#0F52BA]" : "bg-slate-100"}`} data-testid={`wizard-progress-step-${item}`} />)}
        </div>
      </CardHeader>
      <CardContent className="px-5 py-6 sm:px-7">
        <form onSubmit={submitRequest} data-testid="service-request-form">
          {step === 1 && (
            <div className="space-y-5" data-testid="service-request-step-category">
              <div><h3 className="font-heading text-lg font-bold text-slate-950" data-testid="category-step-title">Apa yang perlu diperbaiki?</h3><p className="mt-1 text-sm text-slate-500" data-testid="category-step-description">Pilih alat rumah tangga dan keluhannya.</p></div>
              <div className="grid grid-cols-2 gap-3" data-testid="category-selection-grid">
                {categories.map((category) => <button type="button" key={category.id} onClick={() => { updateField("category_id", category.id); updateField("issue", (ISSUE_OPTIONS[category.id] ?? [""])[0]); }} className={`flex min-h-24 flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md ${form.category_id === category.id ? "border-[#0F52BA] bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 bg-white"}`} data-testid={`category-${category.id}-button`}>
                  <span className={`flex size-9 items-center justify-center rounded-lg ${form.category_id === category.id ? "bg-[#0F52BA] text-white" : "bg-slate-100 text-slate-600"}`}><CategoryIcon iconKey={category.icon_key} className="size-4" /></span>
                  <span className="text-sm font-bold text-slate-900" data-testid={`category-${category.id}-name`}>{category.name}</span>
                </button>)}
              </div>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="issue-select">Keluhan utama <select id="issue-select" value={form.issue} onChange={(event) => updateField("issue", event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none transition focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="service-issue-select">{issues.map((issue) => <option key={issue} value={issue}>{issue}</option>)}</select></label>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-5" data-testid="service-request-step-contact">
              <div><h3 className="font-heading text-lg font-bold text-slate-950" data-testid="contact-step-title">Ke mana teknisi datang?</h3><p className="mt-1 text-sm text-slate-500" data-testid="contact-step-description">Kami gunakan data ini untuk konfirmasi jadwal.</p></div>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="customer-name">Nama lengkap<Input id="customer-name" value={form.customer_name} onChange={(event) => updateField("customer_name", event.target.value)} placeholder="Contoh: Dimas Pratama" className="mt-2 h-11" data-testid="service-customer-name-input" /></label>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="customer-phone">Nomor WhatsApp / telepon<Input id="customer-phone" type="tel" value={form.phone} onChange={(event) => updateField("phone", event.target.value)} placeholder="08xx xxxx xxxx" className="mt-2 h-11" data-testid="service-customer-phone-input" /></label>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="customer-address">Alamat lengkap & patokan<Textarea id="customer-address" value={form.address} onChange={(event) => updateField("address", event.target.value)} placeholder="Jalan, nomor rumah, kecamatan, dan patokan" className="mt-2 min-h-24" data-testid="service-address-input" /></label>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-5" data-testid="service-request-step-schedule">
              <div><h3 className="font-heading text-lg font-bold text-slate-950" data-testid="schedule-step-title">Pilih waktu kunjungan</h3><p className="mt-1 text-sm text-slate-500" data-testid="schedule-step-description">Teknisi akan menghubungi Anda sebelum berangkat.</p></div>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="preferred-date">Tanggal pilihan<div className="relative mt-2"><CalendarDays className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" /><Input id="preferred-date" type="date" value={form.preferred_date} onChange={(event) => updateField("preferred_date", event.target.value)} className="h-11 pl-10" data-testid="service-preferred-date-input" /></div></label>
              <fieldset><legend className="text-sm font-semibold text-slate-700" data-testid="time-slot-label">Slot waktu</legend><div className="mt-2 grid gap-2" data-testid="time-slot-options">{(Object.keys(timeSlotLabels) as TimeSlot[]).map((slot) => <button type="button" key={slot} onClick={() => updateField("time_slot", slot)} className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left text-sm transition ${form.time_slot === slot ? "border-[#0F52BA] bg-blue-50 font-semibold text-[#0F52BA]" : "border-slate-200 text-slate-700 hover:border-blue-300"}`} data-testid={`time-slot-${slot}-button`}><span>{timeSlotLabels[slot]}</span>{form.time_slot === slot && <Check className="size-4" />}</button>)}</div></fieldset>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="service-notes">Catatan tambahan <span className="font-normal text-slate-400">(opsional)</span><Textarea id="service-notes" value={form.notes} onChange={(event) => updateField("notes", event.target.value)} placeholder="Contoh: rumah di samping minimarket" className="mt-2 min-h-20" data-testid="service-notes-input" /></label>
            </div>
          )}
          {step === 4 && (
            <div className="space-y-5" data-testid="service-request-step-confirmation">
              <div><h3 className="font-heading text-lg font-bold text-slate-950" data-testid="confirmation-step-title">Cek kembali pesanan Anda</h3><p className="mt-1 text-sm text-slate-500" data-testid="confirmation-step-description">Pastikan detailnya sudah benar sebelum dikirim.</p></div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50" data-testid="service-request-summary">
                {[["Jenis alat", selectedCategory?.name ?? "-"], ["Keluhan", form.issue], ["Pelanggan", form.customer_name], ["Kunjungan", form.preferred_date ? `${formatDate(form.preferred_date)} · ${timeSlotLabels[form.time_slot as TimeSlot] ?? ""}` : "-"], ["Alamat", form.address]].map(([label, value]) => <div className="flex gap-4 px-4 py-3 text-sm" key={label}><span className="w-24 shrink-0 text-slate-500" data-testid={`summary-label-${label}`}>{label}</span><span className="font-semibold text-slate-800" data-testid={`summary-value-${label}`}>{value}</span></div>)}
              </div>
              <div className="flex gap-3 rounded-xl bg-blue-50 p-4 text-sm text-blue-900" data-testid="service-request-trust-note"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#0F52BA]" /><p>Gratis biaya survei awal. Estimasi harga dikonfirmasi teknisi setelah melihat kondisi alat.</p></div>
            </div>
          )}
          <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
            {step > 1 ? <Button type="button" variant="ghost" onClick={() => setStep((current) => current - 1)} data-testid="service-request-back-button">Kembali</Button> : <span />}
            {step < 4 ? <Button type="button" onClick={continueStep} className="bg-[#0F52BA] px-5 hover:bg-[#0B3C88]" data-testid="service-request-next-button">Lanjut <ChevronRight className="size-4" /></Button> : <Button type="submit" disabled={createRequest.isPending} className="bg-[#059669] px-5 hover:bg-[#047857]" data-testid="service-request-submit-button">{createRequest.isPending ? "Mengirim..." : "Kirim permintaan"}<ArrowRight className="size-4" /></Button>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function RequestStatusCard({ request, sample = false }: { request: ServiceRequest; sample?: boolean }) {
  return <Card className="border-slate-200 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md" data-testid={`request-card-${request.id}`}>
    <CardContent className="p-5">
      <div className="flex items-start justify-between gap-3"><div><p className="font-mono text-xs font-bold tracking-wider text-slate-400" data-testid={`request-code-${request.id}`}>{request.request_code}</p><h3 className="mt-1 font-heading text-base font-bold text-slate-900" data-testid={`request-category-${request.id}`}>{request.category_name} · {request.issue}</h3></div><Badge className={statusStyles[request.status]} data-testid={`request-status-${request.id}`}>{statusLabels[request.status]}</Badge></div>
      <div className="mt-4 grid gap-2 text-sm text-slate-500"><p className="flex items-center gap-2" data-testid={`request-date-${request.id}`}><CalendarDays className="size-4 text-slate-400" />{formatDate(request.preferred_date)} · {timeSlotLabels[request.time_slot]}</p><p className="flex items-start gap-2" data-testid={`request-address-${request.id}`}><MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" />{request.address}</p></div>
      {sample && <p className="mt-4 text-xs font-medium text-slate-400" data-testid={`request-sample-label-${request.id}`}>Contoh tampilan permintaan</p>}
    </CardContent>
  </Card>;
}

export default function Home() {
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed">("all");
  const [latestRequest, setLatestRequest] = useState<ServiceRequest | null>(null);
  const categoriesQuery = useQuery({ queryKey: ["service-categories"], queryFn: () => apiGet<ServiceCategory[]>("/services/categories"), retry: false });
  const requestsQuery = useQuery({ queryKey: ["service-requests"], queryFn: () => apiGet<ServiceRequest[]>("/service-requests"), retry: false });
  const categories = categoriesQuery.data ?? CATEGORY_FALLBACKS;
  const requests = requestsQuery.data ?? [];
  const visibleRequests = requests.length > 0 ? requests : SAMPLE_REQUESTS;
  const filteredRequests = useMemo(() => visibleRequests.filter((request) => statusFilter === "all" || (statusFilter === "completed" ? request.status === "completed" : request.status !== "completed" && request.status !== "cancelled")), [statusFilter, visibleRequests]);

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <main className="min-h-screen overflow-hidden bg-[#F8FAFC] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl" data-testid="site-header">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <button type="button" className="flex items-center gap-2.5" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} data-testid="brand-home-button"><span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white shadow-sm"><Wrench className="size-5" /></span><span className="font-heading text-lg font-bold tracking-tight text-slate-950" data-testid="brand-name">Servis<span className="text-[#0F52BA]">Rumah</span></span></button>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex" data-testid="desktop-navigation"><button type="button" onClick={() => scrollTo("services-section")} className="transition-colors hover:text-[#0F52BA]" data-testid="nav-services-button">Layanan</button><button type="button" onClick={() => scrollTo("tracking-section")} className="transition-colors hover:text-[#0F52BA]" data-testid="nav-tracking-button">Lacak servis</button><a href="tel:08001234567" className="flex items-center gap-2 text-[#0F52BA]" data-testid="nav-phone-link"><Phone className="size-4" />0800-123-4567</a></nav>
          <Button type="button" onClick={() => scrollTo("request-section")} className="hidden bg-[#0F52BA] hover:bg-[#0B3C88] sm:inline-flex" data-testid="header-book-button">Pesan teknisi <ArrowRight className="size-4" /></Button>
        </div>
      </header>

      <section className="relative border-b border-slate-200 bg-white" data-testid="hero-section">
        <div className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-blue-100/60 blur-3xl" />
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16 lg:px-8 lg:py-20">
          <div className="relative">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#0F52BA]" data-testid="hero-trust-badge"><Sparkles className="size-3.5" />Teknisi berpengalaman, rumah lebih nyaman</div>
            <h1 className="max-w-2xl font-heading text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 sm:text-5xl lg:text-[3.75rem]" data-testid="hero-title">Alat rumah bermasalah? <span className="text-[#0F52BA]">Kami bereskan.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 sm:text-lg" data-testid="hero-description">Pesan teknisi terpercaya untuk AC, kulkas, mesin cuci, dan alat rumah tangga lainnya. Praktis, transparan, langsung datang ke rumah.</p>
            <div className="mt-8 flex flex-wrap items-center gap-4"><Button type="button" onClick={() => scrollTo("request-section")} className="h-11 bg-[#0F52BA] px-5 hover:bg-[#0B3C88]" data-testid="hero-book-button">Jadwalkan servis <ArrowRight className="size-4" /></Button><button type="button" onClick={() => scrollTo("tracking-section")} className="flex items-center gap-2 text-sm font-bold text-slate-600 transition-colors hover:text-[#0F52BA]" data-testid="hero-track-button"><Search className="size-4" />Lacak permintaan</button></div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs font-semibold text-slate-500" data-testid="hero-proof-row"><span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" />Estimasi transparan</span><span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" />Garansi servis</span><span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-600" />Respon cepat</span></div>
          </div>
          <div className="relative min-h-[330px] overflow-hidden rounded-3xl bg-[#0F52BA] shadow-[0_28px_70px_-30px_rgba(15,82,186,0.7)]" data-testid="hero-image-card">
            <img src="https://images.unsplash.com/photo-1792799888905-8696bd32a11a?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1MDZ8MHwxfHNlYXJjaHwyfHxhcHBsaWFuY2UlMjByZXBhaXIlMjB0ZWNobmljaWFuJTIwZml4aW5nJTIwYWlyJTIwY29uZGl0aW9uZXIlMjByZWZyaWdlcmF0b3IlMjB3YXNoaW5nJTIwbWFjaGluZXxlbnwwfHx8fDE3OTM1ODExMzh8MA&ixlib=rb-4.1.0&q=85" alt="Teknisi memperbaiki alat rumah tangga" className="absolute inset-0 size-full object-cover opacity-80" data-testid="hero-technician-image" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#062e70] via-transparent to-blue-900/10" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white"><div><p className="text-sm font-semibold text-blue-100" data-testid="hero-image-eyebrow">Servis panggilan ke rumah</p><p className="mt-1 font-heading text-xl font-bold" data-testid="hero-image-title">Satu pesan, teknisi meluncur.</p></div><div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md"><ShieldCheck className="size-6" /></div></div>
          </div>
        </div>
      </section>

      <section id="services-section" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20" data-testid="services-section">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="services-eyebrow">Layanan kami</p><h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="services-title">Apa yang perlu diperbaiki?</h2></div><p className="max-w-sm text-sm leading-6 text-slate-500 sm:text-right" data-testid="services-description">Pilih kategori alat untuk melihat layanan yang tersedia.</p></div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-testid="service-category-grid">
          {categories.map((category) => <button key={category.id} type="button" onClick={() => { scrollTo("request-section"); }} className="group flex min-h-48 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-[0_18px_40px_-26px_rgba(15,82,186,0.65)]" data-testid={`service-category-${category.id}-card`}><div><span className="flex size-11 items-center justify-center rounded-xl bg-blue-50 text-[#0F52BA] transition-colors group-hover:bg-[#0F52BA] group-hover:text-white"><CategoryIcon iconKey={category.icon_key} /></span><h3 className="mt-5 font-heading text-base font-bold text-slate-900" data-testid={`service-card-${category.id}-title`}>{category.name}</h3><p className="mt-2 text-sm leading-5 text-slate-500" data-testid={`service-card-${category.id}-description`}>{category.description}</p></div><p className="mt-4 text-xs font-bold text-[#059669]" data-testid={`service-card-${category.id}-price`}>{category.price_estimate}</p></button>)}
        </div>
      </section>

      <section id="request-section" className="scroll-mt-20 border-y border-slate-200 bg-[#F1F5F9]" data-testid="request-section">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-start lg:gap-20 lg:px-8 lg:py-20">
          <div className="pt-2 lg:sticky lg:top-24"><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="request-eyebrow">Mudah dan cepat</p><h2 className="mt-3 font-heading text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl" data-testid="request-title">Ceritakan masalahnya, kami carikan solusinya.</h2><p className="mt-5 max-w-md text-base leading-7 text-slate-600" data-testid="request-description">Isi detail singkat agar teknisi kami datang dengan persiapan yang tepat.</p><div className="mt-8 space-y-5" data-testid="request-benefits"><div className="flex gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0F52BA] shadow-sm"><Clock3 className="size-4" /></span><div><p className="text-sm font-bold text-slate-800" data-testid="benefit-fast-title">Konfirmasi dalam 15 menit</p><p className="mt-1 text-sm text-slate-500" data-testid="benefit-fast-description">Kami hubungi untuk memastikan jadwal terbaik.</p></div></div><div className="flex gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0F52BA] shadow-sm"><ShieldCheck className="size-4" /></span><div><p className="text-sm font-bold text-slate-800" data-testid="benefit-trust-title">Teknisi terverifikasi</p><p className="mt-1 text-sm text-slate-500" data-testid="benefit-trust-description">Pengerjaan rapi dan ada garansi servis.</p></div></div></div></div>
          <RequestWizard categories={categories} onSubmitted={setLatestRequest} />
        </div>
      </section>

      <section id="tracking-section" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14 sm:px-6 lg:px-8 lg:py-20" data-testid="tracking-section">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="tracking-eyebrow">Pantau progres</p><h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="tracking-title">Lacak servis Anda</h2><p className="mt-2 text-sm text-slate-500" data-testid="tracking-description">Status terbaru dari permintaan servis Anda.</p></div><div className="flex w-fit items-center gap-1 rounded-xl bg-slate-100 p-1" data-testid="tracking-filter-tabs">{[["all", "Semua"], ["active", "Proses"], ["completed", "Selesai"]].map(([value, label]) => <button key={value} type="button" onClick={() => setStatusFilter(value as "all" | "active" | "completed")} className={`rounded-lg px-3 py-2 text-xs font-bold transition ${statusFilter === value ? "bg-white text-[#0F52BA] shadow-sm" : "text-slate-500 hover:text-slate-800"}`} data-testid={`tracking-filter-${value}-button`}>{label}</button>)}</div></div>
        {latestRequest && <div className="mt-6 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800" data-testid="latest-request-notice"><CheckCircle2 className="size-5 shrink-0" /><p><strong>Permintaan {latestRequest.request_code}</strong> sudah masuk dan menunggu konfirmasi teknisi.</p></div>}
        <div className="mt-8 grid gap-5 md:grid-cols-2" data-testid="request-history-grid">{filteredRequests.map((request, index) => <RequestStatusCard key={request.id} request={request} sample={requests.length === 0 && index < SAMPLE_REQUESTS.length} />)}</div>
        {filteredRequests.length === 0 && <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center" data-testid="request-empty-state"><p className="font-heading text-lg font-bold text-slate-800" data-testid="request-empty-title">Belum ada servis di status ini</p><p className="mt-2 text-sm text-slate-500" data-testid="request-empty-description">Coba pilih filter lain atau buat permintaan servis baru.</p></div>}
      </section>

      <footer className="border-t border-slate-200 bg-white" data-testid="site-footer"><div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8"><div><p className="font-heading font-bold text-slate-900" data-testid="footer-brand">ServisRumah</p><p className="mt-1 text-sm text-slate-500" data-testid="footer-tagline">Bikin rumah kembali nyaman.</p></div><div className="flex items-center gap-4 text-sm text-slate-500"><a href="tel:08001234567" className="flex items-center gap-2 hover:text-[#0F52BA]" data-testid="footer-phone-link"><Phone className="size-4" />0800-123-4567</a><a href="https://wa.me/628001234567" className="flex items-center gap-2 hover:text-[#059669]" data-testid="footer-whatsapp-link"><MessageCircle className="size-4" />WhatsApp</a></div></div></footer>
    </main>
  );
}