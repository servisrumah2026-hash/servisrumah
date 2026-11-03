import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Navigation, Plus, ReceiptText, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { FEE_OUTCOME_LABELS, formatRupiah, formatThousands, mapsRouteToUrl, visitPlace, type EstimateCreate, type ServiceRequest } from "@/lib/servis";

const ESTIMATE_STATUSES = ["assigned", "on_the_way", "in_progress"];

/** Technician/operator one-tap Google Maps navigation to the customer (GPS pin if shared, else address). */
export function RouteToCustomerButton({ request, testId }: { request: ServiceRequest; testId: string }) {
  return (
    <a href={mapsRouteToUrl(visitPlace(request))} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0F52BA] px-3 text-sm font-semibold text-white transition-[background-color] duration-150 hover:bg-[#0B3C88]" data-testid={testId}>
      <Navigation className="size-4" />Rute ke pelanggan{request.customer_location ? " (titik GPS)" : ""}
    </a>
  );
}

/** Staff view of the order's money: visit fee outcome, estimate editor, balance. */
export function StaffPaymentCard({ request, onUpdated }: { request: ServiceRequest; onUpdated: (updated: ServiceRequest) => void }) {
  const queryClient = useQueryClient();
  const payment = request.payment;
  const estimate = payment?.estimate ?? null;
  const [items, setItems] = useState(() => (estimate?.items.length ? estimate.items.map((item) => ({ name: item.name, amount: String(item.amount) })) : [{ name: "", amount: "" }]));
  const [note, setNote] = useState(estimate?.note ?? "");
  const [editing, setEditing] = useState(false);
  const send = useMutation({
    mutationFn: (payload: EstimateCreate) => apiPost<ServiceRequest>(`/technician/requests/${request.id}/estimate`, payload),
    onSuccess: (updated) => {
      onUpdated(updated);
      queryClient.invalidateQueries({ queryKey: ["technician-requests"] });
      setEditing(false);
      toast.success("Rincian biaya terkirim ke pelanggan");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Rincian biaya belum terkirim")),
  });
  if (!payment) return null;

  const visitPaid = payment.visit?.status === "paid" || payment.visit_fee === 0;
  const percent = payment.loyalty?.percent ?? 0;
  const promo = payment.promo;
  const canEdit = visitPaid && ESTIMATE_STATUSES.includes(request.status) && (!estimate || estimate.decision === "pending");
  const parsed = items.map((item) => ({ name: item.name.trim(), amount: Number(item.amount.replace(/\D/g, "")) || 0 }));
  const total = parsed.reduce((sum, item) => sum + item.amount, 0);
  const loyaltyCut = Math.round((total * percent) / 100);
  const promoCut = promo ? Math.max(Math.min(promo.kind === "percent" ? Math.round((total * promo.value) / 100) : promo.value, total - loyaltyCut), 0) : 0;
  const valid = parsed.length > 0 && parsed.every((item) => item.name.length >= 2) && total > 0;
  const showEditor = canEdit && (editing || !estimate);

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4" data-testid="staff-payment-card">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500"><ReceiptText className="size-3.5" />Pembayaran</p>
      <div className="grid gap-1 text-sm">
        <p className="flex justify-between gap-2"><span className="text-slate-500">Biaya kunjungan</span><span className="font-semibold" data-testid="staff-payment-visit">{payment.visit_fee === 0 ? "Gratis (pelanggan setia)" : `${formatRupiah(payment.visit_fee)} · ${visitPaid ? (payment.fee_outcome ? FEE_OUTCOME_LABELS[payment.fee_outcome] : "Lunas") : "Belum dibayar"}`}</span></p>
        {promo && <p className="text-xs font-semibold text-emerald-800" data-testid="staff-payment-promo">Kode promo {promo.code} · {promo.kind === "percent" ? `${promo.value}%` : formatRupiah(promo.value)}</p>}
        {payment.loyalty && <p className="text-xs font-semibold text-violet-800" data-testid="staff-payment-loyalty">Pelanggan setia · {payment.loyalty.completed_before}× servis{percent ? ` · diskon ${percent}% otomatis` : ""}</p>}
        {estimate && <p className="flex justify-between gap-2"><span className="text-slate-500">Rincian biaya</span><span className="font-semibold" data-testid="staff-payment-estimate">{formatRupiah(estimate.total)} · {estimate.decision === "pending" ? "Menunggu persetujuan" : estimate.decision === "approved" ? "Disetujui" : "Ditolak"}</span></p>}
        {estimate?.decision === "approved" && <p className="flex justify-between gap-2"><span className="text-slate-500">Sisa tagihan</span><span className="font-semibold" data-testid="staff-payment-balance">{payment.balance_due ? `${formatRupiah(payment.balance_due)} · ${payment.balance?.status === "paid" ? "Lunas" : "Belum dibayar"}` : "Tidak ada"}</span></p>}
        {estimate?.decline_reason && <p className="text-xs text-red-700">Alasan pelanggan: {estimate.decline_reason}</p>}
      </div>
      {estimate && estimate.decision === "pending" && !editing && (
        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600" data-testid="staff-estimate-sent">
          {estimate.items.map((item, index) => <p key={index} className="flex justify-between"><span>{item.name}</span><span>{formatRupiah(item.amount)}</span></p>)}
          {canEdit && <Button type="button" variant="outline" onClick={() => setEditing(true)} className="mt-2 h-8" data-testid="staff-estimate-revise-button">Revisi rincian</Button>}
        </div>
      )}
      {showEditor && (
        <div className="space-y-2" data-testid="staff-estimate-editor">
          <p className="text-xs text-slate-500">Isi biaya setelah memeriksa alat. Pelanggan menyetujui di aplikasi; biaya kunjungan {formatRupiah(payment.visit_fee)} otomatis dipotong.</p>
          {items.map((item, index) => (
            <div key={index} className="flex gap-2">
              <Input value={item.name} onChange={(event) => setItems((current) => current.map((row, i) => (i === index ? { ...row, name: event.target.value } : row)))} placeholder="Contoh: Isi freon R32" className="h-9 min-w-0 flex-1" data-testid={`staff-estimate-item-name-${index}`} />
              <Input value={formatThousands(item.amount)} inputMode="numeric" onChange={(event) => setItems((current) => current.map((row, i) => (i === index ? { ...row, amount: event.target.value.replace(/\D/g, "") } : row)))} placeholder="Rp" className="h-9 w-28" data-testid={`staff-estimate-item-amount-${index}`} />
              <Button type="button" variant="ghost" onClick={() => setItems((current) => current.filter((_, i) => i !== index))} disabled={items.length === 1} className="h-9 px-2" aria-label="Hapus baris" data-testid={`staff-estimate-item-remove-${index}`}><Trash2 className="size-4" /></Button>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => setItems((current) => [...current, { name: "", amount: "" }])} disabled={items.length >= 20} className="h-8" data-testid="staff-estimate-add-item"><Plus className="size-3.5" />Tambah baris</Button>
          <Textarea value={note} onChange={(event) => setNote(event.target.value.slice(0, 500))} placeholder="Catatan untuk pelanggan (opsional)" className="min-h-16" data-testid="staff-estimate-note" />
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm" data-testid="staff-estimate-total">Total <b>{formatRupiah(total)}</b>{loyaltyCut > 0 && <> · setia −{formatRupiah(loyaltyCut)}</>}{promoCut > 0 && <> · promo −{formatRupiah(promoCut)}</>} · sisa <b>{formatRupiah(Math.max(total - loyaltyCut - promoCut - payment.visit_fee, 0))}</b></p>
            <Button type="button" onClick={() => send.mutate({ items: parsed, note })} disabled={!valid || send.isPending} className="h-9 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="staff-estimate-send-button"><Send className="size-4" />Kirim ke pelanggan</Button>
          </div>
        </div>
      )}
    </section>
  );
}
