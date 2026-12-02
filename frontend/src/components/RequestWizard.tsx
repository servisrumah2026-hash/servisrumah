import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, Check, CheckCircle2, ChevronRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { CategoryIcon } from "@/components/CategoryIcon";
import { LocationShare } from "@/components/LocationShare";
import { PayButton } from "@/components/PaymentPanel";
import { PhotoUploader } from "@/components/PhotoUploader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import {
  ISSUE_OPTIONS,
  TIME_SLOT_LABELS,
  formatDate,
  formatRupiah,
  type LoyaltyStatus,
  type PaymentConfig,
  type PromoCheck,
  promoLabel,
  type PhotoUpload,
  type ServiceCategory,
  type ServiceRequest,
  type ServiceRequestCreate,
  LOCATION_SOURCE_LABELS,
  type TimeSlot,
} from "@/lib/servis";

type BookingForm = Omit<ServiceRequestCreate, "time_slot" | "photo_ids" | "customer_location" | "promo_code" | "whatsapp_opt_in" | "terms_accepted"> & { time_slot: TimeSlot | "" };

const INITIAL_FORM: BookingForm = {
  customer_name: "",
  phone: "",
  email: "",
  category_id: "ac",
  issue: ISSUE_OPTIONS.ac[0],
  address: "",
  preferred_date: "",
  time_slot: "",
  notes: "",
};

interface RequestWizardProps {
  categories: ServiceCategory[];
  onSubmitted: (request: ServiceRequest) => void;
  onViewRequest: (requestId: string) => void;
  /** Code chosen from the promo banner / a promo notification; `nonce` re-applies the same code. */
  prefillPromo?: { code: string; nonce: number } | null;
  prefillCategory?: { id: string; nonce: number } | null;
}

export function RequestWizard({ categories, onSubmitted, onViewRequest, prefillPromo, prefillCategory }: RequestWizardProps) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<BookingForm>(INITIAL_FORM);
  const [photos, setPhotos] = useState<PhotoUpload[]>([]);
  const [submittedRequest, setSubmittedRequest] = useState<ServiceRequest | null>(null);
  const [location, setLocation] = useState<ServiceRequestCreate["customer_location"]>(null);
  const [promoInput, setPromoInput] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [promo, setPromo] = useState<PromoCheck | null>(null);
  const checkPromo = useMutation({
    mutationFn: (code: string) => apiGet<PromoCheck>(`/payments/promo?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(form.phone)}`),
    onSuccess: (result) => { setPromo(result); if (result.valid) toast.success("Kode promo dipakai"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Kode promo belum bisa dicek")),
  });
  const appliedPromo = promo?.valid ? promo.promo : null;
  useEffect(() => {
    if (!prefillCategory || !ISSUE_OPTIONS[prefillCategory.id]) return;
    setForm((current) => ({ ...current, category_id: prefillCategory.id, issue: ISSUE_OPTIONS[prefillCategory.id][0] }));
    setStep(1);
  }, [prefillCategory]);
  useEffect(() => {
    if (!prefillPromo) return;
    setPromoInput(prefillPromo.code);
    setPromo(null);
    toast.success(`Kode ${prefillPromo.code} disiapkan · otomatis dipakai di langkah konfirmasi`);
  }, [prefillPromo]);
  // Personal codes are phone-bound, so validate once the customer reaches the summary step.
  useEffect(() => {
    if (step === 4 && promoInput && !promo && !checkPromo.isPending && prefillPromo?.code === promoInput) checkPromo.mutate(promoInput);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, prefillPromo]);
  const config = useQuery({ queryKey: ["payment-config"], queryFn: () => apiGet<PaymentConfig>("/payments/config"), staleTime: 60000 });
  const phoneDigits = form.phone.replace(/\D/g, "");
  const loyaltyQuery = useQuery({
    queryKey: ["loyalty", phoneDigits],
    queryFn: () => apiGet<LoyaltyStatus>(`/payments/loyalty?phone=${encodeURIComponent(form.phone)}`),
    enabled: step === 4 && phoneDigits.length >= 8,
    staleTime: 60000,
  });
  const loyalty = loyaltyQuery.data?.eligible ? loyaltyQuery.data : null;
  const visitFee = loyalty?.free_visit ? 0 : config.data?.visit_fee ?? 0;
  const selectedCategory = categories.find((category) => category.id === form.category_id) ?? categories[0];
  const issues = ISSUE_OPTIONS[form.category_id] ?? ISSUE_OPTIONS.ac;

  const createRequest = useMutation({
    mutationFn: (payload: ServiceRequestCreate) => apiPost<ServiceRequest>("/service-requests", payload),
    onSuccess: (request) => {
      setSubmittedRequest(request);
      onSubmitted(request);
      toast.success("Permintaan servis berhasil dikirim");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Permintaan belum terkirim. Coba lagi sebentar.")),
  });

  const updateField = (field: keyof BookingForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const continueStep = () => {
    if (step === 1 && (!form.category_id || !form.issue)) return toast.warning("Pilih alat dan keluhan terlebih dahulu");
    if (step === 2) {
      if (form.customer_name.trim().length < 2 || form.phone.trim().length < 8 || form.address.trim().length < 10) {
        return toast.warning("Lengkapi nama, nomor telepon (min. 8 digit), dan alamat (min. 10 karakter)");
      }
      if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) return toast.warning("Format email belum benar, atau kosongkan saja");
      if (!location) return toast.warning("Tentukan titik lokasi alat di peta agar teknisi tidak salah alamat");
    }
    if (step === 3 && (!form.preferred_date || !form.time_slot)) return toast.warning("Pilih tanggal dan slot waktu kunjungan");
    setStep((current) => Math.min(current + 1, 4));
  };

  const startNewRequest = () => {
    setForm(INITIAL_FORM);
    setPhotos([]);
    setStep(1);
    setLocation(null);
    setPromo(null);
    setPromoInput("");
    setSubmittedRequest(null);
  };

  const submitRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 4 && !termsAccepted) return void toast.warning("Centang persetujuan Syarat & Ketentuan terlebih dahulu");
    if (!form.time_slot) return;
    createRequest.mutate({ ...form, email: form.email.trim().toLowerCase(), time_slot: form.time_slot, photo_ids: photos.map((photo) => photo.id), customer_location: location, promo_code: appliedPromo?.code ?? "", whatsapp_opt_in: whatsappOptIn, terms_accepted: termsAccepted });
  };

  if (submittedRequest) {
    return (
      <Card className="animate-reveal-up border-emerald-200 bg-white shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]" data-testid="service-request-success-card">
        <CardContent className="flex flex-col items-center px-6 py-10 text-center sm:px-10">
          <div className="mb-5 flex size-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 className="size-8" /></div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-700" data-testid="service-request-success-label">Permintaan diterima</p>
          <h2 className="font-heading text-2xl font-bold text-slate-950" data-testid="service-request-success-title">Kami segera menghubungi Anda</h2>
          <p className="mt-3 max-w-sm text-sm leading-6 text-slate-600" data-testid="service-request-success-message">{submittedRequest.status === "awaiting_payment" ? "Selesaikan pembayaran biaya kunjungan agar pesanan masuk antrean teknisi." : "Simpan kode ini. Setiap pembaruan dari teknisi akan muncul di ikon notifikasi."}</p>
          <div className="my-6 rounded-xl bg-slate-50 px-6 py-4" data-testid="service-request-code-card">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Kode permintaan</p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-[#0F52BA]" data-testid="service-request-code">{submittedRequest.request_code}</p>
          </div>
          {submittedRequest.status === "awaiting_payment" && submittedRequest.payment && <div className="mb-4"><PayButton requestId={submittedRequest.id} kind="visit" amount={submittedRequest.payment.visit_fee} testId="service-request-pay-button" className="h-11 bg-[#059669] px-5 hover:bg-[#047857]" /></div>}
          <div className="flex flex-wrap justify-center gap-3">
            <Button type="button" onClick={() => onViewRequest(submittedRequest.id)} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="service-request-view-button">Lihat progres</Button>
            <Button type="button" variant="outline" onClick={startNewRequest} data-testid="service-request-new-button">Buat permintaan baru <ArrowRight className="size-4" /></Button>
          </div>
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
          {[1, 2, 3, 4].map((item) => <div key={item} className={`h-1.5 rounded-full transition-colors duration-300 ${item <= step ? "bg-[#0F52BA]" : "bg-slate-100"}`} data-testid={`wizard-progress-step-${item}`} />)}
        </div>
      </CardHeader>
      <CardContent className="px-5 py-6 sm:px-7">
        <form onSubmit={submitRequest} data-testid="service-request-form">
          {step === 1 && (
            <div className="animate-reveal-up space-y-5" data-testid="service-request-step-category">
              <div><h3 className="font-heading text-lg font-bold text-slate-950" data-testid="category-step-title">Apa yang perlu diperbaiki?</h3><p className="mt-1 text-sm text-slate-500" data-testid="category-step-description">Pilih alat rumah tangga dan keluhannya.</p></div>
              <div className="grid grid-cols-2 gap-3" data-testid="category-selection-grid">
                {categories.map((category) => <button type="button" key={category.id} onClick={() => setForm((current) => ({ ...current, category_id: category.id, issue: (ISSUE_OPTIONS[category.id] ?? [""])[0] }))} className={`flex min-h-24 flex-col items-start gap-2 rounded-xl border p-3 text-left transition-[transform,border-color,box-shadow,background-color] duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md ${form.category_id === category.id ? "border-[#0F52BA] bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 bg-white"}`} data-testid={`category-${category.id}-button`}>
                  <span className={`flex size-9 items-center justify-center rounded-lg ${form.category_id === category.id ? "bg-[#0F52BA] text-white" : "bg-slate-100 text-slate-600"}`}><CategoryIcon iconKey={category.icon_key} className="size-4" /></span>
                  <span className="text-sm font-bold text-slate-900" data-testid={`category-${category.id}-name`}>{category.name}</span>
                </button>)}
              </div>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="issue-select">Keluhan utama <select id="issue-select" value={form.issue} onChange={(event) => updateField("issue", event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="service-issue-select">{issues.map((issue) => <option key={issue} value={issue}>{issue}</option>)}</select></label>
            </div>
          )}
          {step === 2 && (
            <div className="animate-reveal-up space-y-5" data-testid="service-request-step-contact">
              <div><h3 className="font-heading text-lg font-bold text-slate-950" data-testid="contact-step-title">Ke mana teknisi datang?</h3><p className="mt-1 text-sm text-slate-500" data-testid="contact-step-description">Kami gunakan data ini untuk konfirmasi jadwal.</p></div>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="customer-name">Nama lengkap<Input id="customer-name" value={form.customer_name} onChange={(event) => updateField("customer_name", event.target.value)} placeholder="Contoh: Dimas Pratama" className="mt-2 h-11" data-testid="service-customer-name-input" /></label>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="customer-phone">Nomor WhatsApp / telepon<Input id="customer-phone" type="tel" value={form.phone} onChange={(event) => updateField("phone", event.target.value)} placeholder="08xx xxxx xxxx" className="mt-2 h-11" data-testid="service-customer-phone-input" /></label>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="customer-email">Email <span className="font-normal text-slate-400">(opsional)</span><Input id="customer-email" type="email" autoComplete="email" value={form.email} onChange={(event) => updateField("email", event.target.value)} placeholder="nama@email.com" className="mt-2 h-11" data-testid="service-customer-email-input" /></label>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="customer-address">Alamat lengkap & patokan<Textarea id="customer-address" value={form.address} onChange={(event) => updateField("address", event.target.value)} placeholder="Jalan, nomor rumah, kecamatan, dan patokan" className="mt-2 min-h-24" data-testid="service-address-input" /></label>
              <LocationShare value={location} onChange={setLocation} address={form.address} />
            </div>
          )}
          {step === 3 && (
            <div className="animate-reveal-up space-y-5" data-testid="service-request-step-schedule">
              <div><h3 className="font-heading text-lg font-bold text-slate-950" data-testid="schedule-step-title">Jadwal & foto kerusakan</h3><p className="mt-1 text-sm text-slate-500" data-testid="schedule-step-description">Foto membantu teknisi membawa suku cadang yang tepat.</p></div>
              <label className="block text-sm font-semibold text-slate-700" htmlFor="preferred-date">Tanggal pilihan<div className="relative mt-2"><CalendarDays className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" /><Input id="preferred-date" type="date" value={form.preferred_date} onChange={(event) => updateField("preferred_date", event.target.value)} className="h-11 pl-10" data-testid="service-preferred-date-input" /></div></label>
              <fieldset><legend className="text-sm font-semibold text-slate-700" data-testid="time-slot-label">Slot waktu</legend><div className="mt-2 grid gap-2 sm:grid-cols-3" data-testid="time-slot-options">{(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((slot) => <button type="button" key={slot} onClick={() => updateField("time_slot", slot)} className={`flex items-center justify-between rounded-lg border px-3 py-3 text-left text-sm transition-[border-color,background-color,color] duration-150 ${form.time_slot === slot ? "border-[#0F52BA] bg-blue-50 font-semibold text-[#0F52BA]" : "border-slate-200 text-slate-700 hover:border-blue-300"}`} data-testid={`time-slot-${slot}-button`}><span>{TIME_SLOT_LABELS[slot]}</span>{form.time_slot === slot && <Check className="size-4" />}</button>)}</div></fieldset>
              <PhotoUploader photos={photos} onAdd={(photo) => setPhotos((current) => [...current, photo])} onRemove={(id) => setPhotos((current) => current.filter((photo) => photo.id !== id))} />
              <label className="block text-sm font-semibold text-slate-700" htmlFor="service-notes">Catatan tambahan <span className="font-normal text-slate-400">(opsional)</span><Textarea id="service-notes" value={form.notes} onChange={(event) => updateField("notes", event.target.value)} placeholder="Contoh: rumah di samping minimarket" className="mt-2 min-h-20" data-testid="service-notes-input" /></label>
            </div>
          )}
          {step === 4 && (
            <div className="animate-reveal-up space-y-5" data-testid="service-request-step-confirmation">
              <div><h3 className="font-heading text-lg font-bold text-slate-950" data-testid="confirmation-step-title">Cek kembali pesanan Anda</h3><p className="mt-1 text-sm text-slate-500" data-testid="confirmation-step-description">Pastikan detailnya sudah benar sebelum dikirim.</p></div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50" data-testid="service-request-summary">
                {[
                  ["alat", "Jenis alat", selectedCategory?.name ?? "-"],
                  ["keluhan", "Keluhan", form.issue],
                  ["pelanggan", "Pelanggan", `${form.customer_name} · ${form.phone}${form.email.trim() ? ` · ${form.email.trim()}` : ""}`],
                  ["kunjungan", "Kunjungan", form.preferred_date && form.time_slot ? `${formatDate(form.preferred_date)} · ${TIME_SLOT_LABELS[form.time_slot]}` : "-"],
                  ["alamat", "Alamat", form.address],
                  ["lokasi", "Lokasi peta", location ? LOCATION_SOURCE_LABELS[location.source ?? ""] : "Belum diisi"],
                  ["foto", "Foto", photos.length > 0 ? `${photos.length} foto terlampir` : "Tanpa foto"],
                ].map(([key, label, value]) => <div className="flex gap-4 px-4 py-3 text-sm" key={key}><span className="w-24 shrink-0 text-slate-500" data-testid={`summary-label-${key}`}>{label}</span><span className="font-semibold text-slate-800" data-testid={`summary-value-${key}`}>{value}</span></div>)}
              </div>
              {photos.length > 0 && (
                <div className="flex gap-2" data-testid="summary-photo-strip">{photos.map((photo, index) => <img key={photo.id} src={photo.url} alt={`Foto ${index + 1}`} className="size-14 rounded-lg border border-slate-200 object-cover" data-testid={`summary-photo-${index}`} />)}</div>
              )}
              {loyalty && (
                <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900 animate-reveal-up" data-testid="service-request-loyalty-note">
                  <p className="font-bold">Terima kasih, pelanggan setia!</p>
                  <p className="mt-0.5">Anda sudah {loyalty.completed}× memakai ServisRumah. Pesanan ini dapat {[loyalty.free_visit && "gratis biaya kunjungan", loyalty.percent > 0 && `diskon ${loyalty.percent}% dari total perbaikan`].filter(Boolean).join(" dan ")}.</p>
                </div>
              )}
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 transition-[border-color,background-color] duration-150 has-[:checked]:border-[#25D366]/60 has-[:checked]:bg-[#25D366]/5" data-testid="service-request-whatsapp-optin">
                <input type="checkbox" checked={whatsappOptIn} onChange={(event) => setWhatsappOptIn(event.target.checked)} className="mt-0.5 size-4 accent-[#128C7E]" data-testid="whatsapp-optin-checkbox" />
                <span className="text-sm"><b className="text-slate-800">Kirim kabar via WhatsApp</b><span className="block text-slate-500">Kami kabari ke {form.phone || "nomor Anda"} saat teknisi berangkat dan saat servis selesai (dengan tautan bukti servis).</span></span>
              </label>
              <div className="rounded-xl border border-slate-200 p-4" data-testid="service-request-promo">
                <label htmlFor="promo-code-input" className="text-sm font-semibold text-slate-700">Kode promo <span className="font-normal text-slate-400">(opsional)</span></label>
                {appliedPromo ? (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm animate-reveal-up" data-testid="promo-applied">
                    <span><b className="font-mono">{appliedPromo.code}</b> · diskon {promoLabel(appliedPromo)} dari total perbaikan</span>
                    <button type="button" onClick={() => { setPromo(null); setPromoInput(""); }} className="text-xs font-bold text-slate-500 hover:text-red-700" data-testid="promo-remove-button">Hapus</button>
                  </div>
                ) : (
                  <div className="mt-2 flex gap-2">
                    <Input id="promo-code-input" value={promoInput} onChange={(event) => { setPromoInput(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20)); setPromo(null); }} placeholder="Contoh: LEBARAN25" className="h-10 font-mono uppercase" data-testid="promo-code-input" />
                    <Button type="button" variant="outline" onClick={() => promoInput && checkPromo.mutate(promoInput)} disabled={!promoInput || checkPromo.isPending} className="h-10" data-testid="promo-apply-button">Pakai</Button>
                  </div>
                )}
                {promo && !promo.valid && <p className="mt-1.5 text-xs font-semibold text-red-700" data-testid="promo-error">{promo.message}</p>}
              </div>
              <div className="flex gap-3 rounded-xl bg-blue-50 p-4 text-sm text-blue-900" data-testid="service-request-trust-note"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#0F52BA]" /><p>{visitFee > 0 ? <>Biaya kunjungan <b>{formatRupiah(visitFee)}</b> dibayar online setelah pesanan dikirim. Jika Anda melanjutkan perbaikan, biaya ini <b>dipotong dari total tagihan</b>. Jika tidak, biaya ini menjadi pengganti transport teknisi.</> : "Gratis biaya survei awal. Estimasi harga dikonfirmasi teknisi setelah melihat kondisi alat."}</p></div>
            </div>
          )}
          {step === 4 && (
            <label className={`mt-5 flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed transition-colors duration-150 ${termsAccepted ? "border-emerald-200 bg-emerald-50/50 text-slate-700" : "border-amber-200 bg-amber-50/60 text-slate-700"}`} data-testid="service-request-terms-note">
              <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[#0F52BA]" data-testid="service-request-terms-checkbox" />
              <span>Saya telah membaca dan menyetujui <a href="/syarat-ketentuan" target="_blank" rel="noreferrer" className="font-semibold text-[#0F52BA] underline-offset-2 hover:underline" data-testid="service-request-terms-link">Syarat &amp; Ketentuan</a> serta <a href="/syarat-ketentuan#privasi" target="_blank" rel="noreferrer" className="font-semibold text-[#0F52BA] underline-offset-2 hover:underline" data-testid="service-request-privacy-link">Kebijakan Privasi</a>, termasuk aturan pembatalan, pengembalian biaya kunjungan, dan pemrosesan data pribadi saya untuk layanan ini. <span className="text-rose-500">(wajib)</span></span>
            </label>
          )}
          <div className="mt-7 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
            {step > 1 ? <Button type="button" variant="ghost" onClick={() => setStep((current) => current - 1)} data-testid="service-request-back-button">Kembali</Button> : <span />}
            {/* Distinct keys: reusing one DOM button would flip it to type=submit mid-click and auto-submit step 3. */}
            {step < 4 ? <Button key="wizard-next" type="button" onClick={continueStep} className="bg-[#0F52BA] px-5 hover:bg-[#0B3C88]" data-testid="service-request-next-button">Lanjut <ChevronRight className="size-4" /></Button> : <Button key="wizard-submit" type="submit" disabled={createRequest.isPending || !termsAccepted} className="bg-[#059669] px-5 hover:bg-[#047857]" data-testid="service-request-submit-button">{createRequest.isPending ? "Mengirim..." : visitFee > 0 ? "Kirim & lanjut bayar" : "Kirim permintaan"}<ArrowRight className="size-4" /></Button>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
