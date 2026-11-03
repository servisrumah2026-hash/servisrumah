import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ClipboardCheck, Loader2, MapPin, Star } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  INTERVIEW_LABELS,
  SCORE_CRITERIA,
  formatDate,
  type AssessmentInput,
  type AssessmentScores,
  type InterviewKind,
  type InterviewSchedule,
  type TechnicianApplication,
} from "@/lib/servis";

function useSave<T>(application: TechnicianApplication, path: string, success: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: T) => apiPost<TechnicianApplication>(`/applications/${application.id}/${path}`, payload as never),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      toast.success(success);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan")),
  });
}

const todayJakarta = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

/** Step 1: invite the applicant to an interview and/or practical test (emailed to them). */
export function InterviewSection({ application, editable }: { application: TechnicianApplication; editable: boolean }) {
  const current = application.interview;
  const [editing, setEditing] = useState(!current);
  const [form, setForm] = useState<InterviewSchedule>(current ? { kind: current.kind, date: current.date, time: current.time, location: current.location, note: current.note } : { kind: "wawancara_dan_uji", date: "", time: "09:00", location: "", note: "" });
  const save = useSave<InterviewSchedule>(application, "interview", "Jadwal disimpan & dikirim ke email pendaftar");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(form, { onSuccess: () => setEditing(false) });
  };

  return (
    <div className="rounded-xl border border-slate-200 p-4" data-testid="interview-section">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-heading font-bold text-slate-900"><CalendarClock className="size-4 text-[#0F52BA]" />1. Wawancara / uji praktik</p>
        {editable && current && !editing && <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)} data-testid="interview-edit-button">Ubah jadwal</Button>}
      </div>
      {current && !editing ? (
        <div className="mt-2 text-sm text-slate-700" data-testid="interview-summary">
          <p className="font-semibold">{INTERVIEW_LABELS[current.kind]} · {formatDate(current.date)}, {current.time} WIB</p>
          <p className="flex items-center gap-1.5 text-slate-500"><MapPin className="size-3.5" />{current.location}</p>
          {current.note && <p className="mt-1 text-slate-500">Catatan: {current.note}</p>}
          <p className="mt-1 text-xs text-slate-400">Dijadwalkan {current.scheduled_by_name} · {application.interview_reminded_for === current.date ? "pengingat H-1 sudah dikirim" : "pengingat email & WhatsApp dikirim H-1 pukul 07.00"}</p>
        </div>
      ) : editable ? (
        <form onSubmit={submit} className="mt-3 space-y-3" data-testid="interview-form">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(INTERVIEW_LABELS) as InterviewKind[]).map((kind) => (
              <button key={kind} type="button" onClick={() => setForm((f) => ({ ...f, kind }))} aria-pressed={form.kind === kind} className={cn("rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors duration-150", form.kind === kind ? "border-[#0F52BA] bg-blue-50 text-[#0F52BA]" : "border-slate-200 text-slate-600 hover:border-slate-300")} data-testid={`interview-kind-${kind}`}>{INTERVIEW_LABELS[kind]}</button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="date" required min={todayJakarta()} value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} data-testid="interview-date-input" />
            <Input type="time" required value={form.time} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} data-testid="interview-time-input" />
          </div>
          <Input required minLength={3} value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} placeholder="Tempat, mis. Kantor ServisRumah atau rumah pelanggan uji" data-testid="interview-location-input" />
          <Input value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} maxLength={500} placeholder="Catatan untuk pendaftar (opsional), mis. bawa alat kerja" data-testid="interview-note-input" />
          <div className="flex justify-end gap-2">
            {current && <Button type="button" variant="ghost" onClick={() => setEditing(false)} data-testid="interview-cancel-button">Batal</Button>}
            <Button type="submit" disabled={save.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="interview-save-button">{save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan & kirim undangan</Button>
          </div>
        </form>
      ) : (
        <p className="mt-2 text-sm text-slate-400">Tidak ada jadwal.</p>
      )}
    </div>
  );
}

/** Step 2: score the applicant after the interview / practical test. */
export function AssessmentSection({ application, editable }: { application: TechnicianApplication; editable: boolean }) {
  const current = application.assessment;
  const [scores, setScores] = useState<AssessmentScores>(current?.scores ?? { keahlian: 0, pengalaman: 0, komunikasi: 0, sikap: 0, dokumen: 0 });
  const [note, setNote] = useState(current?.note ?? "");
  const save = useSave<AssessmentInput>(application, "assessment", "Skor penilaian disimpan");
  const values = Object.values(scores);
  const complete = values.every((v) => v >= 1);
  const total = complete ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 20) : null;
  const locked = !application.interview;

  return (
    <div className={cn("rounded-xl border border-slate-200 p-4", locked && "opacity-60")} data-testid="assessment-section">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-heading font-bold text-slate-900"><ClipboardCheck className="size-4 text-[#0F52BA]" />2. Skor penilaian</p>
        {(total ?? current?.total) != null && <span className={cn("rounded-lg px-2.5 py-1 font-heading text-sm font-bold", (total ?? current?.total ?? 0) >= 70 ? "bg-[#D1FAE5] text-[#065F46]" : "bg-amber-50 text-amber-800")} data-testid="assessment-total">{total ?? current?.total}/100</span>}
      </div>
      {locked && editable && <p className="mt-1 text-xs text-slate-500">Jadwalkan wawancara / uji praktik dulu.</p>}
      <div className="mt-3 space-y-2">
        {(Object.keys(SCORE_CRITERIA) as (keyof AssessmentScores)[]).map((key) => (
          <div key={key} className="flex items-center justify-between gap-3">
            <span className="text-sm text-slate-700">{SCORE_CRITERIA[key]}</span>
            <span className="flex gap-0.5" data-testid={`assessment-score-${key}`}>
              {[1, 2, 3, 4, 5].map((value) => (
                <button key={value} type="button" disabled={!editable || locked} onClick={() => setScores((s) => ({ ...s, [key]: value }))} aria-label={`${SCORE_CRITERIA[key]} ${value}`} className="p-0.5 transition-transform duration-150 enabled:hover:scale-110 disabled:cursor-default" data-testid={`assessment-score-${key}-${value}`}>
                  <Star className={cn("size-5", value <= scores[key] ? "fill-amber-400 text-amber-400" : "text-slate-300")} />
                </button>
              ))}
            </span>
          </div>
        ))}
      </div>
      {editable && !locked ? (
        <div className="mt-3 space-y-2">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} placeholder="Catatan hasil wawancara / uji praktik (internal)" data-testid="assessment-note-input" />
          <div className="flex justify-end">
            <Button type="button" disabled={!complete || save.isPending} onClick={() => save.mutate({ scores, note })} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="assessment-save-button">{save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan skor</Button>
          </div>
        </div>
      ) : current?.note ? <p className="mt-2 text-sm text-slate-500">Catatan: {current.note}</p> : null}
      {current && <p className="mt-1 text-xs text-slate-400" data-testid="assessment-by">Dinilai {current.by_name}</p>}
    </div>
  );
}
