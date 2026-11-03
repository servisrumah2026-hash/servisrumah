import { usePageMeta } from "@/lib/usePageMeta";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, BadgeCheck, CalendarClock, CheckCircle2, FileText, ImagePlus, Loader2, ShieldCheck, Trash2, Wallet, Wrench } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiGet, apiPost, apiUpload } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  APPLICANT_FILE_LABELS,
  EDUCATION_OPTIONS,
  type ApplicantFile,
  type ApplicantFileKind,
  type ApplicationCreate,
  type ApplicationSubmitted,
  type Education,
  type ServiceCategory,
} from "@/lib/servis";

interface Uploaded extends ApplicantFile {
  preview: string | null;
}

const MAX_DOCS = 6;

function uploadFile(kind: ApplicantFileKind, file: File): Promise<ApplicantFile> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  return apiUpload<ApplicantFile>("/applications/files", form);
}

function Section({ step, title, hint, children, testId }: { step: number; title: string; hint: string; children: ReactNode; testId: string }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" data-testid={testId}>
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#0F52BA] font-heading text-sm font-bold text-white">{step}</span>
        <div><h2 className="font-heading text-lg font-bold text-slate-950">{title}</h2><p className="text-sm text-slate-500">{hint}</p></div>
      </div>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

function Field({ label, children, optional }: { label: string; children: ReactNode; optional?: boolean }) {
  return (
    <label className="block text-sm font-semibold text-slate-700">
      {label}{optional && <span className="ml-1 font-normal text-slate-400">(opsional)</span>}
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

/** One upload slot: uploads immediately, shows a thumbnail (images) or file name (PDF). */
function FileSlot({ kind, value, onChange, imageOnly, testId }: { kind: ApplicantFileKind; value: Uploaded | null; onChange: (file: Uploaded | null) => void; imageOnly?: boolean; testId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const saved = await uploadFile(kind, file);
      onChange({ ...saved, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null });
    } catch (error) {
      toast.error(apiErrorMessage(error, "File gagal diunggah"));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className={cn("relative flex min-h-28 items-center gap-3 rounded-xl border-2 border-dashed p-3 transition-colors duration-150", value ? "border-[#059669]/40 bg-[#ECFDF5]" : "border-slate-200 bg-slate-50 hover:border-[#0F52BA]/50")} data-testid={testId}>
      <input ref={input} type="file" accept={imageOnly ? "image/*" : "image/*,application/pdf"} capture={kind === "selfie" ? "user" : undefined} className="hidden" onChange={(event) => void pick(event.target.files?.[0])} data-testid={`${testId}-input`} />
      {value ? (
        <>
          {value.preview ? <img src={value.preview} alt="" className="size-20 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" /> : <span className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200"><FileText className="size-8" /></span>}
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-bold text-[#065F46]"><CheckCircle2 className="size-4" />{APPLICANT_FILE_LABELS[kind]}</p>
            <p className="truncate text-xs text-slate-500" data-testid={`${testId}-name`}>{value.filename}</p>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={() => onChange(null)} className="text-slate-500 hover:text-red-700" aria-label="Hapus file" data-testid={`${testId}-remove`}><Trash2 className="size-4" /></Button>
        </>
      ) : (
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="flex w-full items-center gap-3 text-left" data-testid={`${testId}-button`}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-white text-[#0F52BA] ring-1 ring-slate-200">{busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}</span>
          <span><span className="block text-sm font-bold text-slate-800">{busy ? "Mengunggah..." : `Unggah ${APPLICANT_FILE_LABELS[kind].toLowerCase()}`}</span><span className="block text-xs text-slate-500">{imageOnly ? "Foto JPG/PNG, maks. 5 MB" : "Foto atau PDF, maks. 5 MB"}</span></span>
        </button>
      )}
    </div>
  );
}

const EMPTY = { name: "", phone: "", email: "", city: "", experience_years: "", experience_story: "", education: "" as Education | "", trainings: "" };

export default function TechnicianApply() {
  usePageMeta({
    title: "Daftar Jadi Teknisi ServisRumah — Lowongan Teknisi AC, Kulkas & Mesin Cuci Bandung",
    description: "Bergabung sebagai teknisi ServisRumah di Bandung Raya. Daftar online, ikuti wawancara dan uji praktik, lalu terima pekerjaan servis AC, kulkas, mesin cuci, dan kompor.",
    canonical: "https://www.servisrumah.com/daftar-teknisi",
  });
  const categories = useQuery({ queryKey: ["service-categories"], queryFn: () => apiGet<ServiceCategory[]>("/services/categories") });
  const [form, setForm] = useState(EMPTY);
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [selfie, setSelfie] = useState<Uploaded | null>(null);
  const [ktp, setKtp] = useState<Uploaded | null>(null);
  const [docs, setDocs] = useState<{ kind: ApplicantFileKind; file: Uploaded | null }[]>([{ kind: "ijazah", file: null }, { kind: "sertifikat", file: null }]);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = useMutation({
    mutationFn: (payload: ApplicationCreate) => apiPost<ApplicationSubmitted>("/applications", payload),
    onSuccess: () => window.scrollTo({ top: 0, behavior: "smooth" }),
    onError: (err) => setError(apiErrorMessage(err, "Pendaftaran gagal dikirim. Coba lagi.")),
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const problem = specialties.length === 0 ? "Pilih minimal satu keahlian"
      : !form.education ? "Pilih pendidikan terakhir"
      : form.experience_story.trim().length < 20 ? "Ceritakan pengalaman kerja minimal 20 huruf"
      : !selfie ? "Unggah foto diri"
      : !ktp ? "Unggah foto KTP"
      : !consent ? "Centang persetujuan penggunaan data"
      : "";
    if (problem || !selfie || !ktp || !form.education) {
      setError(problem);
      return;
    }
    submit.mutate({
      name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim(), city: form.city.trim(), specialties,
      experience_years: Number(form.experience_years) || 0, experience_story: form.experience_story.trim(), education: form.education,
      trainings: form.trainings.trim(), selfie_file_id: selfie.id, ktp_file_id: ktp.id,
      document_file_ids: docs.flatMap((doc) => (doc.file ? [doc.file.id] : [])), consent,
    });
  };

  if (submit.isSuccess) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] px-4 py-16">
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]" data-testid="apply-success">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-[#D1FAE5] text-[#065F46]"><BadgeCheck className="size-7" /></span>
          <h1 className="mt-5 font-heading text-2xl font-bold text-slate-950">Pendaftaran terkirim!</h1>
          <p className="mt-2 text-slate-600" data-testid="apply-success-message">{submit.data.message}</p>
          <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">Nomor pendaftaran <span className="font-heading text-lg font-bold text-[#0F52BA]" data-testid="apply-success-code">{submit.data.code}</span></p>
          <Link to={`/daftar-teknisi/status?kode=${encodeURIComponent(submit.data.code)}`} className="mt-6 flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0F52BA] text-sm font-semibold text-white transition-colors hover:bg-[#0B3C88]" data-testid="apply-success-status-link">Cek status pendaftaran</Link>
          <Link to="/" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#0F52BA] hover:underline" data-testid="apply-success-home-link"><ArrowLeft className="size-4" />Kembali ke beranda</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8FAFC]" data-testid="apply-page">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" data-testid="apply-brand-link">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span>
            <span className="font-heading text-lg font-bold">Servis<span className="text-[#0F52BA]">Rumah</span></span>
          </Link>
          <Link to="/" className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 transition-colors hover:text-[#0F52BA]" data-testid="apply-back-link"><ArrowLeft className="size-4" />Beranda</Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:py-14">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#0F52BA]">Karier teknisi</p>
          <h1 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight text-slate-950" data-testid="apply-title">Daftar jadi teknisi ServisRumah</h1>
          <p className="mt-4 text-slate-600">Punya keahlian memperbaiki peralatan rumah tangga? Bergabunglah dan dapatkan pekerjaan rutin di sekitar area Anda.</p>
          <ul className="mt-6 space-y-3 text-sm text-slate-700">
            {[[CalendarClock, "Atur jadwal kunjungan lewat aplikasi tim di HP"], [Wallet, "Pembayaran pelanggan tercatat rapi dan transparan"], [ShieldCheck, "Data pribadi & KTP hanya dilihat tim penilai"]].map(([Icon, text]) => {
              const I = Icon as typeof CalendarClock;
              return <li key={text as string} className="flex items-start gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#0F52BA]"><I className="size-4" /></span><span className="pt-1.5">{text as string}</span></li>;
            })}
          </ul>
          <p className="mt-6 rounded-xl bg-white p-4 text-sm text-slate-500 ring-1 ring-slate-200">Proses: isi formulir → tinjau berkas → wawancara / uji praktik → penilaian → hasil dikirim ke email Anda. Jika disetujui, email berisi data login panel tim.</p>
          <Link to="/daftar-teknisi/status" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F52BA] hover:underline" data-testid="apply-status-link">Sudah mendaftar? Cek status pendaftaran →</Link>
        </aside>

        <form onSubmit={onSubmit} className="space-y-5" data-testid="apply-form">
          <Section step={1} title="Data diri" hint="Pastikan email aktif — hasil pendaftaran dikirim ke sini." testId="apply-section-identity">
            <Field label="Nama lengkap (sesuai KTP)"><Input required minLength={3} value={form.name} onChange={(e) => set("name")(e.target.value)} className="h-11" data-testid="apply-name-input" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="No. HP / WhatsApp"><Input required type="tel" inputMode="tel" minLength={8} value={form.phone} onChange={(e) => set("phone")(e.target.value)} placeholder="08xxxxxxxxxx" className="h-11" data-testid="apply-phone-input" /></Field>
              <Field label="Email"><Input required type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} placeholder="nama@gmail.com" className="h-11" data-testid="apply-email-input" /></Field>
            </div>
            <Field label="Kota / area kerja"><Input required minLength={3} value={form.city} onChange={(e) => set("city")(e.target.value)} placeholder="mis. Bandung Timur, Cimahi" className="h-11" data-testid="apply-city-input" /></Field>
          </Section>

          <Section step={2} title="Keahlian & pengalaman" hint="Pilih semua peralatan yang bisa Anda perbaiki." testId="apply-section-skills">
            <div className="flex flex-wrap gap-2" data-testid="apply-specialties">
              {(categories.data ?? []).map((category) => {
                const on = specialties.includes(category.name);
                return (
                  <button key={category.id} type="button" onClick={() => setSpecialties((current) => (on ? current.filter((name) => name !== category.name) : [...current, category.name]))}
                    className={cn("rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors duration-150", on ? "border-[#0F52BA] bg-[#0F52BA] text-white" : "border-slate-200 bg-white text-slate-700 hover:border-[#0F52BA]/50")}
                    aria-pressed={on} data-testid={`apply-specialty-${category.id}`}>{category.name}</button>
                );
              })}
            </div>
            <Field label="Lama pengalaman (tahun)"><Input required type="number" min={0} max={50} value={form.experience_years} onChange={(e) => set("experience_years")(e.target.value)} className="h-11 w-32" data-testid="apply-experience-years-input" /></Field>
            <Field label="Cerita singkat pengalaman kerja"><Textarea required minLength={20} maxLength={1500} rows={4} value={form.experience_story} onChange={(e) => set("experience_story")(e.target.value)} placeholder="Tempat kerja sebelumnya, jenis kerusakan yang biasa ditangani, dll." data-testid="apply-experience-story-input" /></Field>
          </Section>

          <Section step={3} title="Pendidikan & pelatihan" hint="Pendidikan terakhir dan pelatihan teknis yang pernah diikuti." testId="apply-section-education">
            <div className="flex flex-wrap gap-2" data-testid="apply-education">
              {EDUCATION_OPTIONS.map((option) => (
                <button key={option} type="button" onClick={() => set("education")(option)} aria-pressed={form.education === option}
                  className={cn("rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors duration-150", form.education === option ? "border-[#0F52BA] bg-blue-50 text-[#0F52BA]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300")}
                  data-testid={`apply-education-${option.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`}>{option}</button>
              ))}
            </div>
            <Field label="Pelatihan / kursus yang pernah dijalani" optional><Textarea maxLength={1500} rows={3} value={form.trainings} onChange={(e) => set("trainings")(e.target.value)} placeholder="mis. BLK Teknik Pendingin 2021, Sertifikasi BNSP Refrigerasi" data-testid="apply-trainings-input" /></Field>
          </Section>

          <Section step={4} title="Dokumen" hint="Foto diri dan KTP wajib. Ijazah & sertifikat membantu penilaian." testId="apply-section-documents">
            <div className="grid gap-3 sm:grid-cols-2">
              <FileSlot kind="selfie" value={selfie} onChange={setSelfie} imageOnly testId="apply-file-selfie" />
              <FileSlot kind="ktp" value={ktp} onChange={setKtp} imageOnly testId="apply-file-ktp" />
              {docs.map((doc, index) => (
                <FileSlot key={`${doc.kind}-${index}`} kind={doc.kind} value={doc.file} onChange={(file) => setDocs((current) => current.map((item, i) => (i === index ? { ...item, file } : item)))} testId={`apply-file-doc-${index}`} />
              ))}
            </div>
            {docs.length < MAX_DOCS && (
              <Button type="button" variant="outline" onClick={() => setDocs((current) => [...current, { kind: "sertifikat", file: null }])} data-testid="apply-add-document-button"><ImagePlus className="size-4" />Tambah sertifikat / dokumen</Button>
            )}
            <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600" data-testid="apply-consent">
              <Checkbox checked={consent} onCheckedChange={(value) => setConsent(value === true)} className="mt-0.5" data-testid="apply-consent-checkbox" />
              Saya menyatakan data di atas benar dan setuju data serta dokumen saya dipakai ServisRumah untuk menilai pendaftaran ini.
            </label>
          </Section>

          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" data-testid="apply-error">{error}</p>}
          <Button type="submit" disabled={submit.isPending} className="h-12 w-full bg-[#0F52BA] text-base hover:bg-[#0B3C88]" data-testid="apply-submit-button">
            {submit.isPending ? <><Loader2 className="size-4 animate-spin" />Mengirim...</> : "Kirim pendaftaran"}
          </Button>
        </form>
      </div>
    </main>
  );
}
