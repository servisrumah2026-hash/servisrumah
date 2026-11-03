import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, BadgeCheck, CalendarClock, CircleX, FileSearch, Hourglass, Loader2, MapPin, Search, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { INTERVIEW_LABELS, formatDate, formatDateTime, type ApplicationStatusView, type StatusLookup } from "@/lib/servis";

const STEPS: { key: ApplicationStatusView["stage"][]; label: string }[] = [
  { key: ["review", "interview", "decision", "approved", "rejected"], label: "Berkas diterima" },
  { key: ["interview", "decision", "approved"], label: "Wawancara / uji praktik" },
  { key: ["decision", "approved"], label: "Penilaian" },
  { key: ["approved", "rejected"], label: "Keputusan" },
];

/** Public: applicant checks their own application with registration number + email. */
export default function ApplicationStatus() {
  const [params] = useSearchParams();
  const [form, setForm] = useState<StatusLookup>({ code: params.get("kode") ?? "", email: "" });
  const lookup = useMutation({ mutationFn: (payload: StatusLookup) => apiPost<ApplicationStatusView>("/applications/status", payload) });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    lookup.mutate({ code: form.code.trim(), email: form.email.trim() });
  };
  const result = lookup.data;

  return (
    <main className="min-h-screen bg-[#F8FAFC]" data-testid="application-status-page">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" data-testid="status-brand-link">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span>
            <span className="font-heading text-lg font-bold">Servis<span className="text-[#0F52BA]">Rumah</span></span>
          </Link>
          <Link to="/daftar-teknisi" className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 transition-colors hover:text-[#0F52BA]" data-testid="status-apply-link"><ArrowLeft className="size-4" />Formulir daftar</Link>
        </div>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#0F52BA]">Karier teknisi</p>
        <h1 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="status-title">Cek status pendaftaran</h1>
        <p className="mt-2 text-slate-600">Masukkan nomor pendaftaran (mis. DFT-0012) dan email yang dipakai saat mendaftar.</p>

        <form onSubmit={submit} className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_1.4fr_auto] sm:p-5" data-testid="status-form">
          <Input required minLength={4} value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} placeholder="DFT-0000" className="h-11 font-semibold uppercase" data-testid="status-code-input" />
          <Input required type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="email@contoh.com" className="h-11" data-testid="status-email-input" />
          <Button type="submit" disabled={lookup.isPending} className="h-11 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="status-submit-button">{lookup.isPending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}Cek</Button>
        </form>
        {lookup.isError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" data-testid="status-error">{apiErrorMessage(lookup.error, "Status belum bisa dicek. Coba lagi.")}</p>}

        {result && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)] sm:p-6" data-testid="status-result">
            <div className="flex items-start gap-4">
              <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", result.stage === "approved" ? "bg-[#D1FAE5] text-[#065F46]" : result.stage === "rejected" ? "bg-red-50 text-red-700" : "bg-blue-50 text-[#0F52BA]")}>
                {result.stage === "approved" ? <BadgeCheck className="size-6" /> : result.stage === "rejected" ? <CircleX className="size-6" /> : result.stage === "interview" ? <CalendarClock className="size-6" /> : result.stage === "decision" ? <Hourglass className="size-6" /> : <FileSearch className="size-6" />}
              </span>
              <div>
                <p className="text-sm text-slate-500">Halo {result.name} · {result.code} · daftar {formatDateTime(result.created_at)}</p>
                <p className="font-heading text-xl font-bold text-slate-950" data-testid="status-stage-label">{result.stage_label}</p>
              </div>
            </div>
            <ol className="mt-6 grid grid-cols-4 gap-2" data-testid="status-steps">
              {STEPS.map((step, index) => {
                const done = step.key.includes(result.stage);
                return (
                  <li key={step.label} className="text-center">
                    <span className={cn("mx-auto flex size-8 items-center justify-center rounded-full text-sm font-bold", done ? (index === 3 && result.stage === "rejected" ? "bg-red-600 text-white" : "bg-[#0F52BA] text-white") : "bg-slate-100 text-slate-400")}>{index + 1}</span>
                    <span className={cn("mt-1.5 block text-[11px] font-semibold leading-tight sm:text-xs", done ? "text-slate-800" : "text-slate-400")}>{step.label}</span>
                  </li>
                );
              })}
            </ol>
            {result.interview && (
              <div className="mt-6 rounded-xl bg-blue-50 p-4 text-sm text-slate-700" data-testid="status-interview">
                <p className="font-heading font-bold text-[#0F52BA]">{INTERVIEW_LABELS[result.interview.kind]}</p>
                <p className="mt-1 font-semibold">{formatDate(result.interview.date)}, pukul {result.interview.time} WIB</p>
                <p className="flex items-center gap-1.5"><MapPin className="size-3.5" />{result.interview.location}</p>
                {result.interview.note && <p className="mt-1 text-slate-600">Catatan: {result.interview.note}</p>}
                <p className="mt-2 text-xs text-slate-500">{result.reschedule_requested ? "Permintaan jadwal lain Anda sedang ditinjau — jadwal baru dikirim lewat email. " : result.attendance_confirmed ? "✓ Anda sudah konfirmasi akan hadir. " : "Konfirmasi kehadiran lewat tombol \"Saya akan hadir\" di email undangan. "}Bawa KTP asli dan datang tepat waktu.</p>
              </div>
            )}
            {result.stage === "rejected" && result.rejection_note && <p className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800" data-testid="status-rejection-note">Catatan tim: {result.rejection_note}<br /><Link to="/daftar-teknisi" className="mt-2 inline-block font-semibold underline">Daftar lagi</Link></p>}
            {result.stage === "approved" && <p className="mt-6 rounded-xl bg-[#ECFDF5] p-4 text-sm text-[#065F46]" data-testid="status-approved-note">Selamat bergabung! Cek email Anda untuk data login panel tim, lalu ganti kata sandi saat pertama masuk.</p>}
          </section>
        )}
      </div>
    </main>
  );
}
