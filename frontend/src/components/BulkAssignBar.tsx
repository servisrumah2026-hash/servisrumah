import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Users, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { formatDate, TIME_SLOT_LABELS, type BulkAssign, type BulkAssignResult, type Technician, type TimeSlot } from "@/lib/servis";

/** Sticky bar shown while the operator has queue rows ticked: assign them all to one technician. */
export function BulkAssignBar({ selectedIds, technicians, onClear }: { selectedIds: string[]; technicians: Technician[]; onClear: () => void }) {
  const queryClient = useQueryClient();
  const [technicianId, setTechnicianId] = useState("");
  const [pending, setPending] = useState<BulkAssignResult | null>(null);
  const assign = useMutation({
    mutationFn: (payload: BulkAssign) => apiPost<BulkAssignResult>("/operator/bulk-assign", payload),
    onSuccess: (result) => {
      if (result.needs_confirmation) return setPending(result);
      setPending(null);
      ["technician-requests", "technician-summary", "technician-calendar", "technician-request", "slot-load"].forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      if (result.assigned.length) toast.success(`${result.assigned.length} pesanan ditugaskan`);
      if (result.skipped.length) toast.warning(`${result.skipped.length} dilewati: ${result.skipped.slice(0, 3).join("; ")}${result.skipped.length > 3 ? "…" : ""}`);
      onClear();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Penugasan massal gagal")),
  });
  const active = technicians.filter((technician) => technician.active);
  const run = (force: boolean) => technicianId && assign.mutate({ request_ids: selectedIds, technician_id: technicianId, force });
  if (selectedIds.length === 0) return null;

  return (
    <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4" data-testid="bulk-assign-bar">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.45)] backdrop-blur animate-reveal-up">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-sm font-bold text-slate-900" data-testid="bulk-assign-count"><Users className="size-4 text-[#0F52BA]" />{selectedIds.length} dipilih</span>
          <select value={technicianId} onChange={(event) => { setTechnicianId(event.target.value); setPending(null); }} className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="bulk-assign-technician">
            <option value="">Pilih teknisi…</option>
            {active.map((technician) => <option key={technician.id} value={technician.id}>{technician.name} · {technician.specialty} · maks {technician.max_per_slot}/slot</option>)}
          </select>
          <Button type="button" onClick={() => run(false)} disabled={!technicianId || assign.isPending} className="h-9 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="bulk-assign-submit">{assign.isPending && <Loader2 className="size-4 animate-spin" />}Tugaskan semua</Button>
          <button type="button" onClick={() => { setPending(null); onClear(); }} className="rounded-md p-1.5 text-slate-400 transition-[color,background-color] duration-150 hover:bg-slate-100 hover:text-slate-700" aria-label="Batalkan pilihan" data-testid="bulk-assign-clear"><X className="size-4" /></button>
        </div>
        {pending && (
          <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900" data-testid="bulk-assign-warning">
            <p className="flex items-center gap-1.5 font-bold"><AlertTriangle className="size-3.5" />Beberapa slot akan melebihi batas:</p>
            <ul className="mt-1 space-y-0.5">{pending.slot_issues.map((issue) => <li key={`${issue.date}-${issue.time_slot}`}>{formatDate(issue.date)} · {TIME_SLOT_LABELS[issue.time_slot as TimeSlot] ?? issue.time_slot}: {issue.taken} + {issue.adding} dari maks {issue.limit}</li>)}</ul>
            {pending.skipped.length > 0 && <p className="mt-1 text-amber-800">Dilewati: {pending.skipped.join("; ")}</p>}
            <div className="mt-2 flex gap-2">
              <Button type="button" onClick={() => run(true)} disabled={assign.isPending} className="h-8 bg-amber-600 text-xs hover:bg-amber-700" data-testid="bulk-assign-force">Tetap tugaskan</Button>
              <Button type="button" variant="outline" onClick={() => setPending(null)} className="h-8 text-xs" data-testid="bulk-assign-cancel">Pilih teknisi lain</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
