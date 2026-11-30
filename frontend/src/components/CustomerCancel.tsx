import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { CANCEL_REASON_LABELS, formatRupiah, type CancelReason, type CustomerCancel, type ServiceRequest } from "@/lib/servis";

/** Customer cancels their own order (allowed until the technician departs); a reason is required. */
export function CustomerCancelButton({ request }: { request: ServiceRequest }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<CancelReason | "">("");
  const [note, setNote] = useState("");
  const visit = request.payment?.visit;
  const paidFee = visit?.status === "paid" && request.payment?.fee_outcome === "held" ? visit.amount : 0;

  const cancel = useMutation({
    mutationFn: (payload: CustomerCancel) => apiPost<ServiceRequest>(`/service-requests/${request.id}/cancel`, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["service-request", request.id], updated);
      queryClient.invalidateQueries({ queryKey: ["my-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Pesanan dibatalkan", { description: paidFee ? "Biaya kunjungan akan dikembalikan maksimal 2×24 jam kerja" : undefined });
      setOpen(false);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Pesanan gagal dibatalkan")),
  });

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => { setReason(""); setNote(""); setOpen(true); }} className="self-start text-rose-600 transition-colors duration-150 hover:bg-rose-50 hover:text-rose-700" data-testid="request-detail-cancel-button">
        <XCircle className="size-4" />Batalkan pesanan
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md" data-testid="customer-cancel-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Batalkan pesanan {request.request_code}?</DialogTitle>
            <DialogDescription>
              {paidFee
                ? `Biaya kunjungan ${formatRupiah(paidFee)} yang sudah dibayar akan kami kembalikan maksimal 2×24 jam kerja.`
                : "Pesanan yang dibatalkan tidak bisa diaktifkan lagi, tetapi Anda bisa memesan ulang kapan saja."}
            </DialogDescription>
          </DialogHeader>
          <fieldset className="space-y-1.5" data-testid="customer-cancel-reasons">
            <legend className="mb-1 text-sm font-semibold text-slate-700">Alasan pembatalan</legend>
            {(Object.keys(CANCEL_REASON_LABELS) as CancelReason[]).map((value) => (
              <label key={value} className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors duration-150 ${reason === value ? "border-rose-300 bg-rose-50 text-rose-800" : "border-slate-200 hover:bg-slate-50"}`} data-testid={`customer-cancel-reason-${value}`}>
                <input type="radio" name="cancel-reason" value={value} checked={reason === value} onChange={() => setReason(value)} className="accent-rose-600" />
                {CANCEL_REASON_LABELS[value]}
              </label>
            ))}
          </fieldset>
          <label className="block text-sm font-semibold text-slate-700">Catatan {reason === "other" ? "(wajib)" : "(opsional)"}
            <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={300} rows={2} placeholder="Ceritakan singkat bila perlu" className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-rose-400 focus:ring-4 focus:ring-rose-100" data-testid="customer-cancel-note" />
          </label>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} data-testid="customer-cancel-keep">Tidak jadi</Button>
            <Button
              type="button"
              disabled={!reason || (reason === "other" && note.trim().length < 3) || cancel.isPending}
              onClick={() => reason && cancel.mutate({ reason, note: note.trim() })}
              className="bg-rose-600 hover:bg-rose-700"
              data-testid="customer-cancel-confirm"
            >
              {cancel.isPending && <Loader2 className="size-4 animate-spin" />}Ya, batalkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
