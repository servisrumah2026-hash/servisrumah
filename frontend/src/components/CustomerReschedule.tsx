import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { TIME_SLOT_LABELS, type CustomerReschedule, type ServiceRequest, type SlotAvailability, type TimeSlot } from "@/lib/servis";

const fieldClass = "mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100";
const RESCHEDULABLE = ["pending", "accepted", "assigned"];

export const canCustomerReschedule = (status: string) => RESCHEDULABLE.includes(status);

/** Customer "Tidak bisa hadir": pick a new date/slot; applied immediately. */
export function CustomerRescheduleButton({ requestId, currentDate, currentSlot, testId, onDone }: { requestId: string; currentDate: string; currentSlot: TimeSlot; testId: string; onDone?: () => void }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(currentDate);
  const [slot, setSlot] = useState<TimeSlot>(currentSlot);
  const unchanged = date === currentDate && slot === currentSlot;
  const availability = useQuery({
    queryKey: ["slot-availability", requestId, date],
    queryFn: () => apiGet<SlotAvailability>(`/service-requests/${requestId}/slot-availability?date=${date}`),
    enabled: open,
  });
  const isFull = (value: TimeSlot) => availability.data?.slots[value] === false && !(date === currentDate && value === currentSlot);

  const save = useMutation({
    mutationFn: (payload: CustomerReschedule) => apiPost<ServiceRequest>(`/service-requests/${requestId}/reschedule`, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["service-request", requestId], updated);
      queryClient.invalidateQueries({ queryKey: ["my-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Jadwal berhasil diubah", { description: updated.technician_name ? `${updated.technician_name} tetap menangani` : "Kami carikan teknisi yang tersedia" });
      setOpen(false);
      onDone?.();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Jadwal gagal diubah")),
  });

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={(event) => { event.stopPropagation(); setDate(currentDate); setSlot(currentSlot); setOpen(true); }} className="bg-white" data-testid={testId}>
        <CalendarClock className="size-3.5" />Tidak bisa hadir
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm" onClick={(event) => event.stopPropagation()} data-testid="customer-reschedule-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Pilih jadwal baru</DialogTitle>
            <DialogDescription>Jadwal langsung diperbarui. Teknisi yang sama tetap datang bila ia masih kosong di waktu itu.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm font-semibold text-slate-700">Tanggal
            <input type="date" value={date} onChange={(event) => event.target.value && setDate(event.target.value)} className={fieldClass} data-testid="customer-reschedule-date-input" />
          </label>
          <label className="block text-sm font-semibold text-slate-700">Waktu
            <select value={slot} onChange={(event) => setSlot(event.target.value as TimeSlot)} className={fieldClass} data-testid="customer-reschedule-slot-select">
              {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((value) => <option key={value} value={value} disabled={isFull(value)}>{TIME_SLOT_LABELS[value]}{isFull(value) ? " · penuh" : ""}</option>)}
            </select>
          </label>
          {isFull(slot) && <p className="text-xs font-semibold text-red-600" data-testid="customer-reschedule-full">Waktu ini sudah penuh untuk {availability.data?.technician_name ?? "teknisi Anda"}. Pilih waktu lain.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} data-testid="customer-reschedule-cancel-button">Batal</Button>
            <Button type="button" onClick={() => save.mutate({ preferred_date: date, time_slot: slot })} disabled={unchanged || isFull(slot) || availability.isLoading || save.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="customer-reschedule-save-button">
              {save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan jadwal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
