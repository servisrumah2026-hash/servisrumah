import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";

import { apiGet } from "@/lib/api";
import { TIME_SLOT_LABELS, type SlotLoad, type TimeSlot } from "@/lib/servis";

/** Operator heads-up when the chosen technician's slot is already at its per-slot limit (assignment still allowed). */
export function SlotWarning({ technicianId, date, slot, excludeId, testId }: { technicianId: string | null; date: string; slot: TimeSlot; excludeId?: string; testId: string }) {
  const load = useQuery({
    queryKey: ["slot-load", technicianId, date, slot, excludeId],
    queryFn: () => {
      const params = new URLSearchParams({ technician_id: technicianId ?? "", date, time_slot: slot });
      if (excludeId) params.set("exclude_id", excludeId);
      return apiGet<SlotLoad>(`/operator/slot-load?${params.toString()}`);
    },
    enabled: Boolean(technicianId && date),
  });
  if (!technicianId || !load.data?.full) return null;
  return (
    <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900" data-testid={testId}>
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
      Slot {TIME_SLOT_LABELS[slot]} sudah penuh untuk teknisi ini ({load.data.taken}/{load.data.limit} kunjungan). Anda tetap bisa menugaskan, tetapi jadwalnya akan padat.
    </p>
  );
}
