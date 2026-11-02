import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, MessageSquareWarning } from "lucide-react";
import { toast } from "sonner";

import { ReturnVisitSection } from "@/components/ReturnVisitSection";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { formatDateTime, type FollowUpCreate, type ServiceRequest, type Technician } from "@/lib/servis";

/** Operator-only card for 1–2 star reviews: record what was done, once. */
export function ComplaintFollowUpCard({ request, technicians }: { request: ServiceRequest; technicians: Technician[] }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const save = useMutation({
    mutationFn: (payload: FollowUpCreate) => apiPost<ServiceRequest>(`/technician/requests/${request.id}/follow-up`, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["technician-request", request.id], updated);
      queryClient.invalidateQueries({ queryKey: ["technician-requests"] });
      queryClient.invalidateQueries({ queryKey: ["technician-ratings"] });
      toast.success("Keluhan ditandai sudah ditindaklanjuti");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Tindak lanjut gagal disimpan")),
  });
  const done = request.complaint_followup;

  if (done) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4" data-testid="followup-done-card">
        <p className="flex items-center gap-2 text-sm font-bold text-[#065F46]"><CheckCircle2 className="size-4" />Sudah ditindaklanjuti</p>
        <p className="mt-2 whitespace-pre-line break-words text-sm text-slate-700" data-testid="followup-done-note">{done.note}</p>
        <p className="mt-2 text-xs text-slate-500" data-testid="followup-done-meta">{done.by_name} · {formatDateTime(done.at)}</p>
        <ReturnVisitSection request={request} technicians={technicians} />
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-[#FCA5A5] bg-[#FEE2E2]/50 p-4" data-testid="followup-form">
      <p className="flex items-center gap-2 text-sm font-bold text-[#991B1B]"><MessageSquareWarning className="size-4" />Perlu tindak lanjut</p>
      <p className="mt-0.5 text-xs text-slate-600">Catat apa yang sudah dilakukan, misalnya menelepon pelanggan atau menjadwalkan kunjungan ulang. Catatan ini hanya terlihat oleh operator.</p>
      <Textarea value={note} onChange={(event) => setNote(event.target.value.slice(0, 1000))} placeholder="Contoh: Menelepon Bu Rina, kunjungan ulang gratis dijadwalkan besok." className="mt-3 min-h-20 bg-white" data-testid="followup-note-textarea" />
      <Button type="button" onClick={() => save.mutate({ note })} disabled={note.trim().length < 3 || save.isPending} className="mt-3 w-full bg-[#991B1B] hover:bg-[#7F1D1D]" data-testid="followup-submit-button">
        {save.isPending && <Loader2 className="size-4 animate-spin" />}Tandai sudah ditindaklanjuti
      </Button>
      <ReturnVisitSection request={request} technicians={technicians} />
    </div>
  );
}
