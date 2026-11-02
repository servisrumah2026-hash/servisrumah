import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlarmClock, CheckCircle2, CreditCard, Download, Loader2, ReceiptText, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { FEE_OUTCOME_LABELS, formatRupiah, promoLabel, receiptPdfUrl, type PaymentInvoice, type EstimateDecision, type PaymentCheckout, type PaymentKind, type ServiceRequest } from "@/lib/servis";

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

function ReceiptLink({ requestId, invoice, testId }: { requestId: string; invoice: PaymentInvoice | null; testId: string }) {
  if (invoice?.status !== "paid") return null;
  return (
    <a href={receiptPdfUrl(requestId, invoice.kind)} download className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] hover:underline" data-testid={testId}>
      <Download className="size-3.5" />Kuitansi
    </a>
  );
}

/** Customer home: one card per finished visit that still has an unpaid balance. */
export function BalanceReminders({ requests, onOpen }: { requests: ServiceRequest[]; onOpen: (id: string) => void }) {
  const unpaid = requests.filter((request) => request.status === "completed" && request.payment?.balance_due && request.payment.balance?.status !== "paid");
  if (unpaid.length === 0) return null;
  return (
    <div className="mt-6 space-y-3" data-testid="balance-reminders">
      {unpaid.map((request) => (
        <div key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 animate-reveal-up" data-testid={`balance-reminder-${request.id}`}>
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800"><AlarmClock className="size-4" /></span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-amber-950">Pengingat pelunasan · {request.request_code}</p>
              <p className="text-sm text-amber-900">Servis {request.category_name} sudah selesai. Sisa tagihan <b>{formatRupiah(request.payment?.balance_due ?? 0)}</b> belum dibayar.</p>
              <button type="button" onClick={() => onOpen(request.id)} className="mt-0.5 text-xs font-bold text-amber-800 hover:underline" data-testid={`balance-reminder-open-${request.id}`}>Lihat rincian</button>
            </div>
          </div>
          <PayButton requestId={request.id} kind="balance" amount={request.payment?.balance_due ?? 0} testId={`balance-reminder-pay-${request.id}`} />
        </div>
      ))}
    </div>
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
      {payment.loyalty && (
        <p className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-900" data-testid="customer-loyalty-badge">
          Pelanggan setia ({payment.loyalty.completed_before}× servis): {[payment.loyalty.free_visit && "gratis biaya kunjungan", payment.loyalty.percent > 0 && `diskon ${payment.loyalty.percent}% dari total perbaikan`].filter(Boolean).join(" + ")}
        </p>
      )}
      {payment.promo && !estimate && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900" data-testid="customer-promo-badge">Kode promo <span className="font-mono">{payment.promo.code}</span> aktif · diskon {promoLabel(payment.promo)} dipotong saat teknisi mengirim rincian biaya</p>}
      {payment.refund && (
        <p className={`rounded-lg px-3 py-2 text-xs font-semibold ${payment.refund.status === "succeeded" ? "bg-emerald-50 text-emerald-900" : payment.refund.status === "failed" ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-900"}`} data-testid="customer-refund-status">
          {payment.refund.status === "succeeded" ? `Biaya kunjungan ${formatRupiah(payment.refund.amount)} sudah dikembalikan${payment.refund.method === "manual" ? ` (transfer, ref. ${payment.refund.reference})` : ""}.` : payment.refund.status === "pending" ? "Pengembalian biaya kunjungan sedang diproses." : "Pengembalian otomatis gagal — tim kami akan mentransfer manual."}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
        <div>
          <p className="text-sm font-semibold text-slate-800">Biaya kunjungan {payment.visit_fee > 0 ? formatRupiah(payment.visit_fee) : "gratis"}</p>
          <p className="text-xs text-slate-500" data-testid="customer-payment-visit-status">
            {payment.visit_fee === 0 ? "Hadiah pelanggan setia — tidak perlu bayar di awal" : visitPaid ? (payment.fee_outcome ? FEE_OUTCOME_LABELS[payment.fee_outcome] : "Lunas") : payment.visit?.status === "expired" ? "Tagihan kedaluwarsa — bayar ulang untuk melanjutkan" : "Belum dibayar — pesanan masuk antrean setelah dibayar"}
          </p>
        </div>
        {visitPaid ? <span className="flex items-center gap-2"><ReceiptLink requestId={request.id} invoice={payment.visit} testId="customer-visit-receipt-link" /><CheckCircle2 className="size-5 text-[#059669]" /></span> : request.status === "awaiting_payment" && <PayButton requestId={request.id} kind="visit" amount={payment.visit_fee} testId="customer-pay-visit-button" />}
      </div>
      {!estimate && (visitPaid || payment.visit_fee === 0) && request.status !== "cancelled" && <p className="text-xs leading-5 text-slate-500" data-testid="customer-payment-rule">Teknisi akan mengirim rincian biaya setelah memeriksa alat. Jika Anda lanjut, biaya kunjungan dipotong dari total tagihan. Jika tidak, biaya kunjungan menjadi pengganti transport.</p>}

      {estimate && (
        <div className="rounded-lg border border-blue-100 bg-blue-50/40 p-3" data-testid="customer-estimate">
          <p className="text-sm font-bold text-slate-900">Rincian biaya dari {estimate.sent_by_name}</p>
          <div className="mt-2 divide-y divide-blue-100/70">
            {estimate.items.map((item, index) => <Row key={`${item.name}-${index}`} label={item.name} value={formatRupiah(item.amount)} testId={`customer-estimate-item-${index}`} />)}
          </div>
          <div className="mt-1 border-t border-blue-200 pt-1">
            <Row label="Total perbaikan" value={formatRupiah(estimate.total)} strong testId="customer-estimate-total" />
            {estimate.decision !== "declined" && estimate.discount > 0 && <Row label={`Diskon pelanggan setia ${estimate.discount_percent}%`} value={`− ${formatRupiah(estimate.discount)}`} testId="customer-estimate-discount" />}
            {estimate.decision !== "declined" && estimate.promo_discount > 0 && <Row label={`Kode promo ${estimate.promo_code}`} value={`− ${formatRupiah(estimate.promo_discount)}`} testId="customer-estimate-promo" />}
            {estimate.decision !== "declined" && payment.visit_fee > 0 && <Row label="Potongan biaya kunjungan" value={`− ${formatRupiah(payment.visit_fee)}`} testId="customer-estimate-credit" />}
            {estimate.decision !== "declined" && <Row label="Sisa yang dibayar" value={formatRupiah(Math.max(estimate.total - estimate.discount - estimate.promo_discount - payment.visit_fee, 0))} strong testId="customer-estimate-balance" />}
          </div>
          {estimate.note && <p className="mt-2 text-xs text-slate-600" data-testid="customer-estimate-note">Catatan: {estimate.note}</p>}
          {estimate.decision === "pending" && request.whatsapp_opt_in && <p className="mt-2 text-xs text-slate-500" data-testid="customer-estimate-wa-hint">Bisa juga dibalas <b>SETUJU</b> atau <b>TOLAK</b> lewat WhatsApp.</p>}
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
            {balancePaid ? <span className="flex items-center gap-2"><ReceiptLink requestId={request.id} invoice={payment.balance} testId="customer-balance-receipt-link" /><CheckCircle2 className="size-5 text-[#059669]" /></span> : <PayButton requestId={request.id} kind="balance" amount={payment.balance_due} testId="customer-pay-balance-button" />}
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
