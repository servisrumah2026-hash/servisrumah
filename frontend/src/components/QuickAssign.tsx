import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { TechnicianSuggestions } from "@/components/TechnicianSuggestions";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { TIME_SLOT_LABELS, type ServiceRequest, type SlotLoad, type Technician } from "@/lib/servis";

/** Operator: assign a technician straight from the queue row; warns (but allows) when that slot is full. */
export function QuickAssign({ request, technicians }: { request: ServiceRequest; technicians: Technician[] }) {
  const queryClient = useQueryClient();
  const [full, setFull] = useState<{ technician: Technician; load: SlotLoad } | null>(null);
  const assign = useMutation({
    mutationFn: (technicianId: string) => apiPost<ServiceRequest>(`/technician/requests/${request.id}/assign`, { technician_id: technicianId }),
    onSuccess: (updated) => {
      setFull(null);
      queryClient.setQueryData(["technician-request", request.id], updated);
      queryClient.invalidateQueries({ queryKey: ["technician-requests"] });
      queryClient.invalidateQueries({ queryKey: ["technician-summary"] });
      queryClient.invalidateQueries({ queryKey: ["technician-calendar"] });
      queryClient.invalidateQueries({ queryKey: ["slot-load"] });
      toast.success(`${request.request_code} ditugaskan ke ${updated.technician_name}`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Penugasan gagal")),
  });
  const check = useMutation({
    mutationFn: (technician: Technician) =>
      apiGet<SlotLoad>(`/operator/slot-load?${new URLSearchParams({ technician_id: technician.id, date: request.preferred_date, time_slot: request.time_slot, exclude_id: request.id }).toString()}`),
    onSuccess: (load, technician) => (load.full ? setFull({ technician, load }) : assign.mutate(technician.id)),
    onError: (error) => toast.error(apiErrorMessage(error, "Kapasitas slot belum bisa dicek")),
  });
  const busy = assign.isPending || check.isPending;
  const active = technicians.filter((technician) => technician.active);

  return (
    <div className="-mt-1 rounded-b-xl border border-t-0 border-slate-200 bg-slate-50/80 px-3 pb-2 pt-3" data-testid={`quick-assign-${request.id}`}>
      {full ? (
        <div className="flex flex-wrap items-center gap-2 text-xs" data-testid={`quick-assign-warning-${request.id}`}>
          <AlertTriangle className="size-3.5 text-amber-600" />
          <span className="font-semibold text-amber-900">Slot {TIME_SLOT_LABELS[request.time_slot]} {full.technician.name} penuh ({full.load.taken}/{full.load.limit}).</span>
          <button type="button" onClick={() => assign.mutate(full.technician.id)} disabled={busy} className="rounded-md bg-amber-600 px-2 py-1 font-bold text-white transition-[background-color] duration-150 hover:bg-amber-700" data-testid={`quick-assign-force-${request.id}`}>Tetap tugaskan</button>
          <button type="button" onClick={() => setFull(null)} className="font-bold text-slate-500 hover:text-slate-800" data-testid={`quick-assign-cancel-${request.id}`}>Pilih lain</button>
        </div>
      ) : (
        <div className="space-y-2">
        <TechnicianSuggestions requestId={request.id} compact onPick={(id) => { const technician = active.find((item) => item.id === id); if (technician && !busy) check.mutate(technician); }} testId={`quick-assign-suggest-${request.id}`} />
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <UserPlus className="size-3.5" />}
          <span className="shrink-0">Tugaskan cepat</span>
          <select
            value=""
            disabled={busy || active.length === 0}
            onChange={(event) => {
              const technician = active.find((item) => item.id === event.target.value);
              if (technician) check.mutate(technician);
            }}
            className="h-7 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 text-xs outline-none focus:border-[#0F52BA] focus:ring-2 focus:ring-blue-100"
            data-testid={`quick-assign-select-${request.id}`}
          >
            <option value="">{active.length ? "Pilih teknisi…" : "Belum ada teknisi aktif"}</option>
            {active.map((technician) => <option key={technician.id} value={technician.id}>{technician.name} · {technician.specialty}</option>)}
          </select>
        </label>
        </div>
      )}
    </div>
  );
}
