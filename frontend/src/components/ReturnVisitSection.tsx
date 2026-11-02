import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { SlotWarning } from "@/components/SlotWarning";
import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { TIME_SLOT_LABELS, formatDate, type ReturnVisitCreate, type ServiceRequest, type Technician, type TimeSlot } from "@/lib/servis";

const fieldClass = "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100";

/** Inside a complaint card: book a free return visit (new linked request) or show the one already booked. */
export function ReturnVisitSection({ request, technicians }: { request: ServiceRequest; technicians: Technician[] }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(request.preferred_date);
  const [slot, setSlot] = useState<TimeSlot>(request.time_slot);
  const [techId, setTechId] = useState(technicians.find((tech) => tech.active && tech.id === request.technician_id)?.id ?? "");
  const [note, setNote] = useState("");

  const book = useMutation({
    mutationFn: (payload: ReturnVisitCreate) => apiPost<ServiceRequest>(`/technician/requests/${request.id}/return-visit`, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["technician-request", request.id], updated);
      for (const key of ["technician-requests", "technician-calendar", "technician-summary", "technician-route"]) queryClient.invalidateQueries({ queryKey: [key] });
      toast.success("Kunjungan ulang gratis dijadwalkan · pelanggan mendapat notifikasi", { description: updated.return_visit?.request_code });
      setOpen(false);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Kunjungan ulang gagal dijadwalkan")),
  });

  const booked = request.return_visit;
  if (booked) {
    return (
      <div className="mt-3 rounded-lg border border-blue-100 bg-white p-3 text-sm" data-testid="return-visit-info">
        <p className="flex items-center gap-2 font-bold text-[#0F52BA]"><CalendarPlus className="size-4" />Kunjungan ulang gratis {booked.request_code}</p>
        <p className="mt-1 text-slate-600" data-testid="return-visit-schedule">{formatDate(booked.preferred_date)} · {TIME_SLOT_LABELS[booked.time_slot]} · {booked.technician_name ?? "teknisi belum ditetapkan"}</p>
      </div>
    );
  }
  if (!open) {
    return (
      <Button type="button" variant="outline" onClick={() => setOpen(true)} className="mt-3 w-full bg-white" data-testid="return-visit-open-button">
        <CalendarPlus className="size-4" />Jadwalkan kunjungan ulang gratis
      </Button>
    );
  }
  return (
    <div className="mt-3 space-y-2.5 rounded-lg border border-blue-100 bg-white p-3" data-testid="return-visit-form">
      <p className="text-sm font-bold text-slate-800">Kunjungan ulang gratis</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold text-slate-600">Tanggal<input type="date" value={date} onChange={(event) => event.target.value && setDate(event.target.value)} className={fieldClass} data-testid="return-visit-date-input" /></label>
        <label className="text-xs font-semibold text-slate-600">Waktu
          <select value={slot} onChange={(event) => setSlot(event.target.value as TimeSlot)} className={fieldClass} data-testid="return-visit-slot-select">
            {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((value) => <option key={value} value={value}>{TIME_SLOT_LABELS[value]}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-xs font-semibold text-slate-600">Teknisi
        <select value={techId} onChange={(event) => setTechId(event.target.value)} className={fieldClass} data-testid="return-visit-technician-select">
          <option value="">Tetapkan nanti</option>
          {technicians.filter((tech) => tech.active).map((tech) => <option key={tech.id} value={tech.id}>{tech.name} · {tech.specialty}</option>)}
        </select>
      </label>
      <label className="block text-xs font-semibold text-slate-600">Catatan untuk teknisi (opsional)
        <input value={note} onChange={(event) => setNote(event.target.value.slice(0, 500))} placeholder="Cek ulang lampu & sensor pintu" className={fieldClass} data-testid="return-visit-note-input" />
      </label>
      <SlotWarning technicianId={techId || null} date={date} slot={slot} testId="return-visit-slot-warning" />
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={() => setOpen(false)} className="flex-1" data-testid="return-visit-cancel-button">Batal</Button>
        <Button type="button" onClick={() => book.mutate({ preferred_date: date, time_slot: slot, technician_id: techId || null, note })} disabled={book.isPending} className="flex-1 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="return-visit-submit-button">
          {book.isPending && <Loader2 className="size-4 animate-spin" />}Jadwalkan
        </Button>
      </div>
    </div>
  );
}
