import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { SlotWarning } from "@/components/SlotWarning";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { TIME_SLOT_LABELS, type RescheduleRequest, type ServiceRequest, type Technician, type TimeSlot } from "@/lib/servis";

const fieldClass = "mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100";

export function RescheduleDialog({ request, technicians, onClose }: { request: ServiceRequest; technicians: Technician[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(request.preferred_date);
  const [slot, setSlot] = useState<TimeSlot>(request.time_slot);
  const [techId, setTechId] = useState(request.technician_id ?? "");
  const changed = date !== request.preferred_date || slot !== request.time_slot || (techId !== "" && techId !== request.technician_id);

  const save = useMutation({
    mutationFn: (payload: RescheduleRequest) => apiPost<ServiceRequest>(`/technician/requests/${request.id}/reschedule`, payload),
    onSuccess: (updated) => {
      for (const key of ["technician-calendar", "technician-requests", "technician-request", "technician-summary"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast.success("Jadwal diperbarui · notifikasi terkirim ke pelanggan", { description: `${updated.request_code} → ${updated.preferred_date}, ${updated.time_slot}${updated.technician_name ? ` · ${updated.technician_name}` : ""}` });
      onClose();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Jadwal gagal dipindah")),
  });

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md" data-testid="reschedule-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-bold" data-testid="reschedule-title">Geser jadwal {request.request_code}</DialogTitle>
          <DialogDescription>{request.customer_name} · {request.category_name}. Pelanggan akan menerima notifikasi perubahan.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="block text-sm font-semibold text-slate-700">Tanggal
            <input type="date" value={date} onChange={(event) => event.target.value && setDate(event.target.value)} className={fieldClass} data-testid="reschedule-date-input" />
          </label>
          <label className="block text-sm font-semibold text-slate-700">Waktu
            <select value={slot} onChange={(event) => setSlot(event.target.value as TimeSlot)} className={fieldClass} data-testid="reschedule-slot-select">
              {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((value) => <option key={value} value={value}>{TIME_SLOT_LABELS[value]}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">Teknisi
            <select value={techId} onChange={(event) => setTechId(event.target.value)} className={fieldClass} data-testid="reschedule-technician-select">
              {!request.technician_id && <option value="">Belum ditugaskan</option>}
              {technicians.filter((technician) => technician.active || technician.id === request.technician_id).map((technician) => <option key={technician.id} value={technician.id}>{technician.name} · {technician.specialty}</option>)}
            </select>
          </label>
          <SlotWarning technicianId={techId || null} date={date} slot={slot} excludeId={request.id} testId="reschedule-slot-warning" />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} data-testid="reschedule-cancel-button">Batal</Button>
          <Button type="button" onClick={() => save.mutate({ preferred_date: date, time_slot: slot, technician_id: techId || null })} disabled={!changed || save.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="reschedule-save-button">
            {save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan jadwal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
