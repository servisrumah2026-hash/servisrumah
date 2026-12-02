import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { CANCEL_REASON_LABELS, formatRupiah, type CancelPreview, type CancelReason, type CustomerCancel, type ServiceRequest } from "@/lib/servis";

/** Customer cancels their own order (until the technician departs). Visit-fee outcome follows the Syarat & Ketentuan. */
export function CustomerCancelButton({ request }: { request: ServiceRequest }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<CancelReason | "">("");
  const [note, setNote] = useState("");
  const [bank, setBank] = useState({ bank_name: "", account_number: "", account_name: "" });

  const preview = useQuery({
    queryKey: ["cancel-preview", request.id],
    queryFn: () => apiGet<CancelPreview>(`/service-requests/${request.id}/cancel-preview`),
    enabled: open,
  });
  const policy = preview.data;
  const needsBank = policy?.outcome === "refund";
  const bankValid = !needsBank || (bank.bank_name.trim().length >= 2 && /^\d{5,20}$/.test(bank.account_number.replace(/[\s-]/g, "")) && bank.account_name.trim().length >= 3);

  const cancel = useMutation({
    mutationFn: (payload: CustomerCancel) => apiPost<ServiceRequest>(`/service-requests/${request.id}/cancel`, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["service-request", request.id], updated);
      queryClient.invalidateQueries({ queryKey: ["my-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Pesanan dibatalkan", {
        description: needsBank && policy ? `${formatRupiah(policy.refund_amount)} akan ditransfer maksimal 2×24 jam kerja` : policy?.outcome === "forfeit" ? "Biaya kunjungan hangus sesuai Syarat & Ketentuan" : undefined,
      });
      setOpen(false);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Pesanan gagal dibatalkan")),
  });

  const field = (key: keyof typeof bank, label: string, placeholder: string, inputMode?: "numeric") => (
    <label className="block text-xs font-semibold text-slate-600">{label}
      <Input value={bank[key]} onChange={(e) => setBank({ ...bank, [key]: e.target.value })} placeholder={placeholder} inputMode={inputMode} className="mt-1 h-9 bg-white" data-testid={`customer-cancel-${key.replace(/_/g, "-")}`} />
    </label>
  );

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => { setReason(""); setNote(""); setBank({ bank_name: "", account_number: "", account_name: "" }); setOpen(true); }} className="self-start text-rose-600 transition-colors duration-150 hover:bg-rose-50 hover:text-rose-700" data-testid="request-detail-cancel-button">
        <XCircle className="size-4" />Batalkan pesanan
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" data-testid="customer-cancel-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Batalkan pesanan {request.request_code}?</DialogTitle>
            <DialogDescription data-testid="customer-cancel-policy">
              {!policy ? "Memeriksa ketentuan pembatalan…"
                : policy.outcome === "refund" ? `Teknisi belum berkunjung. Biaya kunjungan ${formatRupiah(policy.fee_paid)} dikembalikan ${formatRupiah(policy.refund_amount)} (potongan administrasi ${policy.admin_fee_percent}% = ${formatRupiah(policy.admin_fee)}) lewat transfer ke rekening Anda, maksimal 2×24 jam kerja.`
                : policy.outcome === "forfeit" ? `Teknisi sudah melakukan kunjungan, sehingga biaya kunjungan ${formatRupiah(policy.fee_paid)} hangus dan tidak dapat dikembalikan.`
                : "Pesanan yang dibatalkan tidak bisa diaktifkan lagi, tetapi Anda bisa memesan ulang kapan saja."}
              {" "}<a href="/syarat-ketentuan" target="_blank" rel="noreferrer" className="font-semibold text-[#0F52BA] hover:underline" data-testid="customer-cancel-terms-link">Syarat &amp; Ketentuan</a>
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
          {needsBank && (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3" data-testid="customer-cancel-bank-form">
              <p className="text-sm font-semibold text-amber-900">Rekening untuk pengembalian {formatRupiah(policy.refund_amount)}</p>
              {field("bank_name", "Nama bank / e-wallet", "Contoh: BCA, BRI, Mandiri, DANA")}
              {field("account_number", "Nomor rekening", "Hanya angka", "numeric")}
              {field("account_name", "Nama pemilik rekening", "Sesuai buku tabungan")}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} data-testid="customer-cancel-keep">Tidak jadi</Button>
            <Button
              type="button"
              disabled={!policy || !reason || (reason === "other" && note.trim().length < 3) || !bankValid || cancel.isPending}
              onClick={() => reason && cancel.mutate({ reason, note: note.trim(), ...bank })}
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
