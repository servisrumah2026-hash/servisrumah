import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, Loader2, ReceiptText, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { FEE_OUTCOME_LABELS, formatRupiah, type EstimateDecision, type PaymentCheckout, type PaymentKind, type ServiceRequest } from "@/lib/servis";

/** Opens the payment page (Xendit, or the in-app simulation while no key is configured). */
export function PayButton({ requestId, kind, amount, testId, className }: { requestId: string; kind: PaymentKind; amount: number; testId: string; className?: string }) {
  const checkout = useMutation({
    mutationFn: () => apiPost<PaymentCheckout>(`/service-requests/${requestId}/payments/${kind}/checkout`, {}),
    onSuccess: (result) => window.location.assign(result.invoice_url),
    onError: (error) => toast.error(apiErrorMessage(error, "Pembayaran belum bisa dibuka")),
  });
  return (
    <Button type="button" onClick={() => checkout.mutate()} disabled={checkout.isPending} className={className ?? "h-10 bg-[#059669] hover:bg-[#047857]"} data-testid={testId}>
      {checkout.isPending ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}
      {kind === "visit" ? "Bayar biaya kunjungan" : "Bayar sisa tagihan"} {formatRupiah(amount)}
    </Button>
  );
}

function Row({ label, value, strong, testId }: { label: string; value: string; strong?: boolean; testId: string }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-1.5 text-sm ${strong ? "font-bold text-slate-900" : "text-slate-600"}`}>
      <span>{label}</span><span className="tabular-nums" data-testid={testId}>{value}</span>
    </div>
  );
}

/** Customer: visit fee status, technician's estimate (approve/decline), remaining balance. */
export function CustomerPaymentPanel({ request }: { request: ServiceRequest }) {
  const queryClient = useQueryClient();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const payment = request.payment;
  const decide = useMutation({
    mutationFn: (payload: EstimateDecision) => apiPost<ServiceRequest>(`/service-requests/${request.id}/estimate/decision`, payload),
    onSuccess: (updated, payload) => {
      queryClient.setQueryData(["service-request", request.id], updated);
      queryClient.invalidateQueries({ queryKey: ["my-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      setDeclining(false);
      toast.success(payload.approve ? "Perbaikan disetujui" : "Perbaikan tidak dilanjutkan");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Keputusan belum tersimpan")),
  });
  if (!payment) return null;
  const estimate = payment.estimate;
  const visitPaid = payment.visit?.status === "paid";
  const balancePaid = payment.balance?.status === "paid";

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4" data-testid="customer-payment-panel">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500"><ReceiptText className="size-3.5" />Pembayaran</p>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
        <div>
          <p className="text-sm font-semibold text-slate-800">Biaya kunjungan {formatRupiah(payment.visit_fee)}</p>
          <p className="text-xs text-slate-500" data-testid="customer-payment-visit-status">
            {visitPaid ? (payment.fee_outcome ? FEE_OUTCOME_LABELS[payment.fee_outcome] : "Lunas") : payment.visit?.status === "expired" ? "Tagihan kedaluwarsa — bayar ulang untuk melanjutkan" : "Belum dibayar — pesanan masuk antrean setelah dibayar"}
          </p>
        </div>
        {visitPaid ? <CheckCircle2 className="size-5 text-[#059669]" /> : request.status === "awaiting_payment" && <PayButton requestId={request.id} kind="visit" amount={payment.visit_fee} testId="customer-pay-visit-button" />}
      </div>
      {!estimate && visitPaid && request.status !== "cancelled" && <p className="text-xs leading-5 text-slate-500" data-testid="customer-payment-rule">Teknisi akan mengirim rincian biaya setelah memeriksa alat. Jika Anda lanjut, biaya kunjungan dipotong dari total tagihan. Jika tidak, biaya kunjungan menjadi pengganti transport.</p>}

      {estimate && (
        <div className="rounded-lg border border-blue-100 bg-blue-50/40 p-3" data-testid="customer-estimate">
          <p className="text-sm font-bold text-slate-900">Rincian biaya dari {estimate.sent_by_name}</p>
          <div className="mt-2 divide-y divide-blue-100/70">
            {estimate.items.map((item, index) => <Row key={`${item.name}-${index}`} label={item.name} value={formatRupiah(item.amount)} testId={`customer-estimate-item-${index}`} />)}
          </div>
          <div className="mt-1 border-t border-blue-200 pt-1">
            <Row label="Total perbaikan" value={formatRupiah(estimate.total)} strong testId="customer-estimate-total" />
            {estimate.decision !== "declined" && <Row label="Potongan biaya kunjungan" value={`− ${formatRupiah(payment.visit_fee)}`} testId="customer-estimate-credit" />}
            {estimate.decision !== "declined" && <Row label="Sisa yang dibayar" value={formatRupiah(Math.max(estimate.total - payment.visit_fee, 0))} strong testId="customer-estimate-balance" />}
          </div>
          {estimate.note && <p className="mt-2 text-xs text-slate-600" data-testid="customer-estimate-note">Catatan: {estimate.note}</p>}
          {estimate.decision === "pending" && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" onClick={() => decide.mutate({ approve: true, reason: "" })} disabled={decide.isPending} className="h-9 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="customer-estimate-approve-button"><CheckCircle2 className="size-4" />Setujui & lanjutkan</Button>
              <Button type="button" variant="outline" onClick={() => setDeclining(true)} disabled={decide.isPending} className="h-9 border-red-200 text-red-700 hover:bg-red-50" data-testid="customer-estimate-decline-button"><XCircle className="size-4" />Tidak lanjut</Button>
            </div>
          )}
          {estimate.decision === "approved" && <p className="mt-2 text-xs font-semibold text-[#065F46]" data-testid="customer-estimate-approved">Disetujui — biaya kunjungan sudah dipotong dari tagihan.</p>}
          {estimate.decision === "declined" && <p className="mt-2 text-xs font-semibold text-red-700" data-testid="customer-estimate-declined">Tidak dilanjutkan — biaya kunjungan menjadi pengganti transport.</p>}
        </div>
      )}

      {estimate?.decision === "approved" && (
        payment.balance_due ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5" data-testid="customer-balance">
            <div>
              <p className="text-sm font-semibold text-slate-800">Sisa tagihan {formatRupiah(payment.balance_due)}</p>
              <p className="text-xs text-slate-500" data-testid="customer-balance-status">{balancePaid ? `Lunas${payment.balance?.method ? ` · ${payment.balance.method}` : ""}` : "Bisa dibayar sekarang atau setelah servis selesai"}</p>
            </div>
            {balancePaid ? <CheckCircle2 className="size-5 text-[#059669]" /> : <PayButton requestId={request.id} kind="balance" amount={payment.balance_due} testId="customer-pay-balance-button" />}
          </div>
        ) : <p className="text-xs font-semibold text-[#065F46]" data-testid="customer-balance-none">Tidak ada sisa tagihan — sudah tertutup biaya kunjungan.</p>
      )}

      <Dialog open={declining} onOpenChange={setDeclining}>
        <DialogContent data-testid="customer-decline-dialog">
          <DialogHeader>
            <DialogTitle>Tidak melanjutkan perbaikan?</DialogTitle>
            <DialogDescription>Biaya kunjungan {formatRupiah(payment.visit_fee)} tidak dikembalikan dan dianggap sebagai pengganti transport teknisi. Pesanan akan ditutup.</DialogDescription>
          </DialogHeader>
          <Textarea value={reason} onChange={(event) => setReason(event.target.value.slice(0, 300))} placeholder="Alasan (opsional), misalnya: biaya terlalu tinggi" data-testid="customer-decline-reason" />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setDeclining(false)} data-testid="customer-decline-cancel">Kembali</Button>
            <Button type="button" onClick={() => decide.mutate({ approve: false, reason })} disabled={decide.isPending} className="bg-red-600 hover:bg-red-700" data-testid="customer-decline-confirm">Ya, tidak lanjut</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
