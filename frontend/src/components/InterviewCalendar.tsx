import { useState } from "react";
import { AlertTriangle, CalendarSync, CheckCircle2, ChevronLeft, ChevronRight, UserCheck, UserX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CLASH_MINUTES, clashesWith } from "@/components/ApplicationAssessment";
import { cn } from "@/lib/utils";
import { INTERVIEW_LABELS, type TechnicianApplication } from "@/lib/servis";

const DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Month view of every scheduled interview / practical test, with clashes (< 60 min apart) flagged. */
export function InterviewCalendar({ applications, onOpen }: { applications: TechnicianApplication[]; onOpen: (id: string) => void }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const today = iso(new Date());
  const scheduled = applications.filter((a) => a.interview && a.status !== "rejected");
  const byDate = new Map<string, TechnicianApplication[]>();
  for (const a of scheduled) byDate.set(a.interview!.date, [...(byDate.get(a.interview!.date) ?? []), a]);
  for (const list of byDate.values()) list.sort((x, y) => (x.interview!.time < y.interview!.time ? -1 : 1));

  const lead = (cursor.getDay() + 6) % 7;
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + daysInMonth) / 7) * 7 }, (_, i) => {
    const day = i - lead + 1;
    return day >= 1 && day <= daysInMonth ? new Date(cursor.getFullYear(), cursor.getMonth(), day) : null;
  });
  const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(cursor);
  const upcoming = scheduled.filter((a) => a.status === "pending" && a.interview!.date >= today);
  const clashCount = upcoming.filter((a) => clashesWith(scheduled, a.id, a.interview!.date, a.interview!.time).length > 0).length;

  return (
    <div data-testid="interview-calendar">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="icon" onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1))} aria-label="Bulan sebelumnya" data-testid="interview-calendar-prev"><ChevronLeft className="size-4" /></Button>
          <p className="min-w-40 text-center font-heading font-bold capitalize text-slate-900" data-testid="interview-calendar-month">{monthLabel}</p>
          <Button type="button" variant="outline" size="icon" onClick={() => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1))} aria-label="Bulan berikutnya" data-testid="interview-calendar-next"><ChevronRight className="size-4" /></Button>
        </div>
        <p className="text-xs text-slate-500" data-testid="interview-calendar-summary">
          {upcoming.length} jadwal mendatang{clashCount > 0 && <span className="ml-2 font-bold text-red-700">· {clashCount} bentrok (&lt; {CLASH_MINUTES} menit)</span>}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase text-slate-400">{DAYS.map((d) => <span key={d}>{d}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((date, index) => {
          if (!date) return <div key={index} className="min-h-20 rounded-lg bg-slate-50/50" />;
          const key = iso(date);
          const items = byDate.get(key) ?? [];
          return (
            <div key={key} className={cn("min-h-20 rounded-lg border p-1 text-left", key === today ? "border-[#0F52BA] bg-blue-50/40" : "border-slate-100 bg-white")} data-testid={`interview-calendar-day-${key}`}>
              <p className={cn("px-1 text-xs font-bold", key === today ? "text-[#0F52BA]" : "text-slate-500")}>{date.getDate()}</p>
              <div className="mt-0.5 space-y-0.5">
                {items.map((a) => {
                  const clash = a.status === "pending" && clashesWith(scheduled, a.id, a.interview!.date, a.interview!.time).length > 0;
                  const confirmed = a.interview_confirmed_for === a.interview!.date;
                  const asked = a.reschedule_request?.for_date === a.interview!.date;
                  const came = a.attendance?.present;
                  return (
                    <button key={a.id} type="button" onClick={() => onOpen(a.id)} title={`${a.interview!.time} · ${a.name} · ${INTERVIEW_LABELS[a.interview!.kind]} · ${a.interview!.location}`}
                      className={cn("flex w-full items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[11px] font-semibold transition-colors duration-150",
                        a.status !== "pending" ? "bg-slate-100 text-slate-500" : a.attendance ? (came ? "bg-[#059669] text-white hover:bg-[#047857]" : "bg-slate-300 text-slate-700 line-through") : asked ? "bg-amber-100 text-amber-900 hover:bg-amber-200" : clash ? "bg-red-100 text-red-800 hover:bg-red-200" : confirmed ? "bg-[#D1FAE5] text-[#065F46] hover:bg-[#A7F3D0]" : "bg-blue-50 text-[#0F52BA] hover:bg-blue-100")}
                      data-testid={`interview-calendar-item-${a.id}`}>
                      {a.attendance ? (came ? <UserCheck className="size-3 shrink-0" /> : <UserX className="size-3 shrink-0" />) : asked ? <CalendarSync className="size-3 shrink-0" /> : clash ? <AlertTriangle className="size-3 shrink-0" /> : confirmed ? <CheckCircle2 className="size-3 shrink-0" /> : null}
                      <span className="truncate">{a.interview!.time} {a.name.split(" ")[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
        <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-blue-100" />Belum konfirmasi</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-[#A7F3D0]" />Konfirmasi hadir</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-red-200" />Bentrok</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-amber-200" />Minta jadwal lain</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-[#059669]" />Hadir</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-slate-300" />Tidak datang</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded bg-slate-200" />Sudah diputuskan</span>
      </div>
    </div>
  );
}
