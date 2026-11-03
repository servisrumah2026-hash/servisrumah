import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CircleX, ExternalLink, FileText, GraduationCap, Loader2, Mail, MapPin, Phone, UserRoundSearch, Wrench } from "lucide-react";
import { toast } from "sonner";

import { AssessmentSection, InterviewSection, useAllApplications } from "@/components/ApplicationAssessment";
import { InterviewCalendar } from "@/components/InterviewCalendar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { APPLICANT_FILE_LABELS, formatDateTime, type ApplicationDecision, type ApplicationStatus, type TechnicianApplication } from "@/lib/servis";

const STATUS_TABS: [ApplicationStatus, string][] = [["pending", "Menunggu"], ["approved", "Disetujui"], ["rejected", "Ditolak"]];
const fileUrl = (id: string) => `/api/applications/files/${id}`;

function Detail({ application, onClose }: { application: TechnicianApplication; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const decide = useMutation({
    mutationFn: ({ action }: { action: "approve" | "reject" }) => apiPost<TechnicianApplication>(`/applications/${application.id}/${action}`, { note } satisfies ApplicationDecision),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["operator-accounts"] });
      const mail = result.notify_status === "sent" ? "Email hasil sudah dikirim." : `Email belum terkirim (${result.notify_status}).`;
      toast.success(result.status === "approved" ? `${result.name} disetujui & akun teknisi dibuat` : `Pendaftaran ${result.name} ditolak`, { description: mail });
      onClose();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Keputusan gagal disimpan")),
  });
  const pending = application.status === "pending";
  const ready = Boolean(application.interview && application.assessment);
  const selfie = application.files.find((f) => f.kind === "selfie");

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-testid="application-detail-dialog">
        <DialogHeader>
          <div className="flex items-center gap-3">
            {selfie && <img src={fileUrl(selfie.id)} alt="" className="size-14 rounded-xl object-cover ring-1 ring-slate-200" data-testid="application-detail-selfie" />}
            <div>
              <DialogTitle className="font-heading text-xl" data-testid="application-detail-name">{application.name}</DialogTitle>
              <DialogDescription>{application.code} · daftar {formatDateTime(application.created_at)}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
          <p className="flex items-center gap-2"><Phone className="size-4 text-slate-400" />{application.phone}</p>
          <p className="flex items-center gap-2 break-all"><Mail className="size-4 shrink-0 text-slate-400" />{application.email}</p>
          <p className="flex items-center gap-2"><MapPin className="size-4 text-slate-400" />{application.city}</p>
          <p className="flex items-center gap-2"><GraduationCap className="size-4 text-slate-400" />{application.education}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4 text-sm">
          <p className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900"><Wrench className="size-4 text-[#0F52BA]" />{application.specialties.join(", ")} · {application.experience_years} tahun</p>
          <p className="mt-2 whitespace-pre-line text-slate-600" data-testid="application-detail-story">{application.experience_story}</p>
          {application.trainings && <p className="mt-3 whitespace-pre-line text-slate-600"><span className="font-semibold text-slate-800">Pelatihan:</span> {application.trainings}</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-3" data-testid="application-detail-files">
          {application.files.map((file) => (
            <a key={file.id} href={fileUrl(file.id)} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow duration-150 hover:shadow-md" data-testid={`application-file-${file.kind}-${file.id}`}>
              {file.content_type.startsWith("image/") ? <img src={fileUrl(file.id)} alt={APPLICANT_FILE_LABELS[file.kind]} className="h-28 w-full object-cover" /> : <span className="flex h-28 items-center justify-center bg-slate-50 text-slate-400"><FileText className="size-10" /></span>}
              <span className="flex items-center justify-between gap-1 px-3 py-2 text-xs font-semibold text-slate-700">{APPLICANT_FILE_LABELS[file.kind]}<ExternalLink className="size-3.5 text-slate-400 group-hover:text-[#0F52BA]" /></span>
            </a>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <InterviewSection key={`i-${application.interview?.scheduled_at ?? "none"}`} application={application} editable={pending} />
          <AssessmentSection key={`a-${application.assessment?.at ?? "none"}-${application.interview ? 1 : 0}`} application={application} editable={pending} />
        </div>
        {pending ? (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={2} placeholder="Catatan penilaian (wajib bila menolak — dikirim ke pendaftar)" data-testid="application-note-input" />
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ action: "reject" })} className="text-red-700 hover:bg-red-50" data-testid="application-reject-button">
                {decide.isPending && decide.variables?.action === "reject" ? <Loader2 className="size-4 animate-spin" /> : <CircleX className="size-4" />}Tolak
              </Button>
              <Button type="button" disabled={decide.isPending || !ready} onClick={() => decide.mutate({ action: "approve" })} className="bg-[#059669] hover:bg-[#047857]" data-testid="application-approve-button">
                {decide.isPending && decide.variables?.action === "approve" ? <Loader2 className="size-4 animate-spin" /> : <BadgeCheck className="size-4" />}Setujui & buat akun
              </Button>
            </div>
            {!ready && <p className="text-xs font-semibold text-amber-700" data-testid="application-approve-hint">Tombol setujui aktif setelah jadwal wawancara/uji praktik dibuat dan skor penilaian disimpan.</p>}
            <p className="text-xs text-slate-500">Disetujui: akun teknisi dibuat dengan kata sandi awal standar dan dikirim ke email pendaftar. Foto diri dipakai sebagai foto profil.</p>
          </div>
        ) : (
          <p className={cn("rounded-xl px-4 py-3 text-sm", application.status === "approved" ? "bg-[#D1FAE5] text-[#065F46]" : "bg-red-50 text-red-800")} data-testid="application-detail-decision">
            {application.status === "approved" ? "Disetujui" : "Ditolak"} oleh {application.reviewed_by_name} · {application.reviewed_at ? formatDateTime(application.reviewed_at) : ""}
            {application.review_note && <><br />Catatan: {application.review_note}</>}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Review queue for technician applications (operator, super admin, assessor). */
export function ApplicationsPanel() {
  const [status, setStatus] = useState<ApplicationStatus>("pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const [mode, setMode] = useState<"list" | "calendar">("list");
  const all = useAllApplications();
  const applications = useQuery({ queryKey: ["applications", status], queryFn: () => apiGet<TechnicianApplication[]>(`/applications?status=${status}`), refetchInterval: 30000 });
  const list = applications.data ?? [];
  const open = list.find((item) => item.id === openId) ?? (all.data ?? []).find((item) => item.id === openId) ?? null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="applications-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><UserRoundSearch className="size-5 text-[#0F52BA]" />Pendaftar teknisi</p>
          <p className="text-sm text-slate-500">Dari formulir "Daftar jadi teknisi" di situs. Hasil keputusan dikirim otomatis ke email pendaftar.</p>
        </div>
        <div className="flex flex-wrap gap-2">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1" data-testid="applications-mode-tabs">
          {([["list", "Daftar"], ["calendar", "Kalender wawancara"]] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setMode(value)} className={cn("rounded-md px-3 py-1.5 text-sm font-bold transition-colors duration-150", mode === value ? "bg-white text-[#0F52BA] shadow-sm" : "text-slate-500 hover:text-slate-800")} data-testid={`applications-mode-${value}`}>{label}</button>
          ))}
        </div>
        {mode === "list" && <div className="flex gap-1 rounded-lg bg-slate-100 p-1" data-testid="applications-status-tabs">
          {STATUS_TABS.map(([value, label]) => (
            <button key={value} type="button" onClick={() => setStatus(value)} className={cn("rounded-md px-3 py-1.5 text-sm font-bold transition-colors duration-150", status === value ? "bg-white text-[#0F52BA] shadow-sm" : "text-slate-500 hover:text-slate-800")} data-testid={`applications-tab-${value}`}>{label}</button>
          ))}
        </div>}
        </div>
      </div>
      {mode === "calendar" ? <div className="mt-4"><InterviewCalendar applications={all.data ?? []} onOpen={setOpenId} /></div> : (
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((application) => {
          const selfie = application.files.find((f) => f.kind === "selfie");
          return (
            <button key={application.id} type="button" onClick={() => setOpenId(application.id)} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-left transition-[border-color,box-shadow] duration-150 hover:border-[#0F52BA]/40 hover:shadow-md" data-testid={`application-card-${application.id}`}>
              {selfie ? <img src={fileUrl(selfie.id)} alt="" className="size-12 shrink-0 rounded-lg object-cover" /> : <span className="size-12 shrink-0 rounded-lg bg-slate-100" />}
              <span className="min-w-0">
                <span className="block truncate font-heading font-bold text-slate-900">{application.name}</span>
                <span className="block truncate text-xs text-slate-500">{application.city} · {application.experience_years} th · {application.education}</span>
                <span className="mt-1 block truncate text-xs font-semibold text-[#0F52BA]">{application.specialties.join(", ")}</span>
                <span className="mt-1 block text-[11px] text-slate-400">{application.code} · {formatDateTime(application.created_at)}</span>
                {application.status === "pending" && (
                  <span className={cn("mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-bold", application.assessment ? "bg-[#D1FAE5] text-[#065F46]" : application.interview ? "bg-blue-50 text-[#0F52BA]" : "bg-slate-100 text-slate-600")} data-testid={`application-stage-${application.id}`}>
                    {application.assessment ? `Skor ${application.assessment.total}/100 · siap diputuskan` : application.interview ? `Wawancara ${application.interview.date}` : "Tinjau berkas"}
                  </span>
                )}
              </span>
            </button>
          );
        })}
        {list.length === 0 && <p className="text-sm text-slate-400" data-testid="applications-empty">{applications.isLoading ? "Memuat..." : status === "pending" ? "Belum ada pendaftar yang menunggu." : "Belum ada data."}</p>}
      </div>
      )}
      {open && <Detail application={open} onClose={() => setOpenId(null)} />}
    </section>
  );
}
