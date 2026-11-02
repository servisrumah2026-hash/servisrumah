import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, MoveRight, UserRound, Wrench } from "lucide-react";

import { RescheduleDialog } from "@/components/RescheduleDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CLOSED_STATUSES, TIME_SLOT_LABELS, type CalendarDay, type ServiceRequest, type Technician, type TimeSlot } from "@/lib/servis";

const SLOTS: TimeSlot[] = ["pagi", "siang", "sore"];
const UNASSIGNED = "unassigned";

// Pure YYYY-MM-DD arithmetic on the server-provided date (UTC math, no local-timezone drift).
function shiftDate(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function longDate(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

export function TechnicianCalendar({ technicians, onOpen, canManage }: { technicians: Technician[]; onOpen: (id: string) => void; canManage: boolean }) {
  const [date, setDate] = useState<string | null>(null);
  const [techFilter, setTechFilter] = useState("all");
  const [moving, setMoving] = useState<ServiceRequest | null>(null);
  const calendar = useQuery({
    queryKey: ["technician-calendar", date],
    queryFn: () => apiGet<CalendarDay>(`/technician/calendar${date ? `?date=${date}` : ""}`),
    refetchInterval: 30000,
  });
  const day = calendar.isError ? undefined : calendar.data;
  const current = date ?? day?.date ?? null;
  const all = day?.requests ?? [];
  const visible = all.filter((request) =>
    techFilter === "all" ? true : techFilter === UNASSIGNED ? !request.technician_id : request.technician_id === techFilter,
  );
  const loadFor = (id: string | null) => all.filter((request) => request.technician_id === id).length;

  return (
    <div className="space-y-5" data-testid="technician-calendar-container">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <Button type="button" variant="outline" size="icon" onClick={() => current && setDate(shiftDate(current, -1))} disabled={!current} aria-label="Hari sebelumnya" data-testid="calendar-date-prev-button"><ChevronLeft className="size-4" /></Button>
          <Button type="button" variant="outline" size="icon" onClick={() => current && setDate(shiftDate(current, 1))} disabled={!current} aria-label="Hari berikutnya" data-testid="calendar-date-next-button"><ChevronRight className="size-4" /></Button>
          <Button type="button" variant="ghost" onClick={() => setDate(null)} disabled={!day || current === day.today} data-testid="calendar-date-today-button">Hari ini</Button>
          <p className="ml-1 min-w-0 truncate font-heading text-base font-bold text-slate-900" data-testid="calendar-date-label">{current ? longDate(current) : "Memuat..."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <CalendarDays className="size-4 text-slate-400" />
            <input type="date" value={current ?? ""} onChange={(event) => event.target.value && setDate(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="calendar-date-input" />
          </label>
          {canManage && <select value={techFilter} onChange={(event) => setTechFilter(event.target.value)} className="h-9 min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="calendar-technician-filter">
            <option value="all">Semua teknisi</option>
            {technicians.map((technician) => <option key={technician.id} value={technician.id}>{technician.name}</option>)}
            <option value={UNASSIGNED}>Belum ditugaskan</option>
          </select>}
        </div>
      </div>

      {canManage && <div className="flex gap-2 overflow-x-auto pb-1" data-testid="calendar-workload">
        {technicians.filter((technician) => technician.active || loadFor(technician.id) > 0).map((technician) => (
          <button key={technician.id} type="button" onClick={() => setTechFilter(techFilter === technician.id ? "all" : technician.id)} className={cn("flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-[background-color,border-color,color] duration-150", techFilter === technician.id ? "border-[#0F52BA] bg-[#0F52BA] text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300")} data-testid={`calendar-workload-${technician.id}`}>
            <Wrench className="size-3.5" />{technician.name}<span className={cn("rounded px-1.5 py-0.5", techFilter === technician.id ? "bg-white/20" : "bg-slate-100")} data-testid={`calendar-workload-${technician.id}-count`}>{loadFor(technician.id)}</span>
          </button>
        ))}
        <span className="flex shrink-0 items-center gap-2 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800" data-testid="calendar-workload-unassigned">Belum ditugaskan · {loadFor(null)}</span>
      </div>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {SLOTS.map((slot) => {
          const items = visible.filter((request) => request.time_slot === slot);
          return (
            <section key={slot} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/80 p-3" data-testid={`calendar-slot-${slot}`}>
              <div className="mb-3 flex items-center justify-between px-1">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-600">{TIME_SLOT_LABELS[slot]}</p>
                <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-slate-500 shadow-sm" data-testid={`calendar-slot-${slot}-count`}>{items.length}</span>
              </div>
              <div className="space-y-2.5">
                {items.map((request) => <CalendarEvent key={request.id} request={request} onOpen={onOpen} onMove={canManage ? setMoving : undefined} />)}
                {items.length === 0 && (
                  <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400" data-testid={`calendar-slot-${slot}-empty`}>
                    {calendar.isLoading ? "Memuat..." : calendar.isError ? "Jadwal belum bisa dimuat" : "Tidak ada kunjungan"}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {moving && <RescheduleDialog key={moving.id} request={moving} technicians={technicians} onClose={() => setMoving(null)} />}
    </div>
  );
}

function CalendarEvent({ request, onOpen, onMove }: { request: ServiceRequest; onOpen: (id: string) => void; onMove?: (request: ServiceRequest) => void }) {
  const movable = onMove !== undefined && !CLOSED_STATUSES.includes(request.status);
  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md" data-testid={`calendar-event-card-${request.id}`}>
      <button type="button" onClick={() => onOpen(request.id)} className="w-full p-3 pb-2 text-left" data-testid={`calendar-event-open-${request.id}`}>
        <div className="flex items-start justify-between gap-2">
          <p className="font-mono text-[11px] font-bold tracking-wider text-slate-400">{request.request_code}</p>
          <StatusBadge status={request.status} testId={`calendar-event-status-${request.id}`} className="text-[10px]" />
        </div>
        <p className="mt-1 truncate font-heading text-sm font-bold text-slate-900">{request.category_name} · {request.issue}</p>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500"><UserRound className="size-3.5 shrink-0" /><span className="truncate">{request.customer_name}</span></p>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-500"><MapPin className="mt-0.5 size-3.5 shrink-0" /><span className="line-clamp-2">{request.address}</span></p>
      </button>
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
        <p className={cn("flex min-w-0 items-center gap-1.5 truncate text-xs font-bold", request.technician_name ? "text-[#0F52BA]" : "text-amber-700")} data-testid={`calendar-event-technician-${request.id}`}>
          <Wrench className="size-3.5 shrink-0" />{request.technician_name ?? "Belum ditugaskan"}
        </p>
        {movable && (
          <button type="button" onClick={() => onMove?.(request)} className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-slate-600 transition-[background-color,color] duration-150 hover:bg-blue-50 hover:text-[#0F52BA]" data-testid={`calendar-event-move-${request.id}`}>
            Geser<MoveRight className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
