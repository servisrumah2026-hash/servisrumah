import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { SlotWarning } from "@/components/SlotWarning";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { TIME_SLOT_LABELS, type RescheduleRequest, type ServiceRequest, type Technician, type TimeSlot, type WarrantyClaimInfo } from "@/lib/servis";

const fieldClass = "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100";

/** Operator, on the original job: see the warranty claim and assign/schedule its free check-up visit. */
export function WarrantyClaimAdmin({ claim, technicians, originalTechnicianId }: { claim: WarrantyClaimInfo; technicians: Technician[]; originalTechnicianId: string | null }) {
  const queryClient = useQueryClient();
  const visit = useQuery({ queryKey: ["technician-request", claim.request_id], queryFn: () => apiGet<ServiceRequest>(`/technician/requests/${claim.request_id}`) });
  const data = visit.isError ? undefined : visit.data;
  const active = technicians.filter((tech) => tech.active);
  const [techId, setTechId] = useState("");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<TimeSlot | "">("");
  const chosenTech = techId || data?.technician_id || (active.some((tech) => tech.id === originalTechnicianId) ? originalTechnicianId ?? "" : "");
  const chosenDate = date || data?.preferred_date || "";
  const chosenSlot = (slot || data?.time_slot || "pagi") as TimeSlot;

  const save = useMutation({
    mutationFn: (payload: RescheduleRequest) => apiPost<ServiceRequest>(`/technician/requests/${claim.request_id}/reschedule`, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["technician-request", claim.request_id], updated);
      for (const key of ["technician-requests", "technician-calendar", "technician-summary", "technician-route", "technician-daily-recap"]) queryClient.invalidateQueries({ queryKey: [key] });
      toast.success(`Klaim ${updated.request_code} dijadwalkan`, { description: `${updated.technician_name ?? "Belum ditugaskan"} · ${updated.preferred_date}, ${TIME_SLOT_LABELS[updated.time_slot]}` });
      setTechId("");
      setDate("");
      setSlot("");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Klaim garansi gagal dijadwalkan")),
  });
  const closed = data ? ["completed", "cancelled"].includes(data.status) : false;
  const unchanged = data ? chosenTech === (data.technician_id ?? "") && chosenDate === data.preferred_date && chosenSlot === data.time_slot : true;

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4" data-testid="warranty-claim-admin">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold text-[#065F46]"><ShieldCheck className="size-4" />Klaim garansi {claim.request_code}</p>
        {data && <StatusBadge status={data.status} testId="warranty-claim-admin-status" className="text-[10px]" />}
      </div>
      <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700" data-testid="warranty-claim-admin-description">“{claim.description}”</p>
      {data && !closed && (
        <div className="mt-3 space-y-2">
          <label className="block text-xs font-semibold text-slate-600">Teknisi
            <select value={chosenTech} onChange={(event) => setTechId(event.target.value)} className={fieldClass} data-testid="warranty-claim-admin-technician-select">
              {!data.technician_id && <option value="">Pilih teknisi</option>}
              {active.map((tech) => <option key={tech.id} value={tech.id}>{tech.name}{tech.id === originalTechnicianId ? " · teknisi awal" : ""}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-slate-600">Tanggal<input type="date" value={chosenDate} onChange={(event) => event.target.value && setDate(event.target.value)} className={fieldClass} data-testid="warranty-claim-admin-date-input" /></label>
            <label className="text-xs font-semibold text-slate-600">Waktu
              <select value={chosenSlot} onChange={(event) => setSlot(event.target.value as TimeSlot)} className={fieldClass} data-testid="warranty-claim-admin-slot-select">
                {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((value) => <option key={value} value={value}>{TIME_SLOT_LABELS[value]}</option>)}
              </select>
            </label>
          </div>
          <SlotWarning technicianId={chosenTech || null} date={chosenDate} slot={chosenSlot} excludeId={claim.request_id} testId="warranty-claim-admin-slot-warning" />
          <Button type="button" onClick={() => save.mutate({ preferred_date: chosenDate, time_slot: chosenSlot, technician_id: chosenTech || null })} disabled={!chosenTech || unchanged || save.isPending} className="w-full bg-[#059669] hover:bg-[#047857]" data-testid="warranty-claim-admin-save-button">
            {save.isPending && <Loader2 className="size-4 animate-spin" />}{data.technician_id ? "Simpan jadwal klaim" : "Tetapkan teknisi"}
          </Button>
        </div>
      )}
      {data?.technician_id && <p className="mt-2 text-xs text-slate-500" data-testid="warranty-claim-admin-assigned">Saat ini: {data.technician_name} · {data.preferred_date}, {TIME_SLOT_LABELS[data.time_slot]}</p>}
      {visit.isLoading && <p className="mt-2 text-xs text-slate-400">Memuat klaim...</p>}
    </div>
  );
}
