import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Mail, Send, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { formatDateTime, type EmailKind, type EmailLogEntry, type EmailResend, type ServiceRequest } from "@/lib/servis";

const LABEL: Record<EmailKind, string> = { order_confirmation: "Konfirmasi pesanan", receipt_visit: "Kuitansi kunjungan", receipt_balance: "Kuitansi pelunasan", proof: "Bukti servis", balance_reminder: "Pengingat pelunasan", visit_reminder: "Pengingat jadwal" };

/** Operator: documents emailed to the customer automatically, with a manual re-send per document. */
export function CustomerEmailCard({ request }: { request: ServiceRequest }) {
  const queryClient = useQueryClient();
  const resend = useMutation({
    mutationFn: (kind: EmailKind) => apiPost<EmailLogEntry>(`/technician/requests/${request.id}/send-email`, { kind } satisfies EmailResend),
    onSuccess: (entry) => {
      void queryClient.invalidateQueries({ queryKey: ["technician-request", request.id] });
      void queryClient.invalidateQueries({ queryKey: ["technician-requests"] });
      toast.success(`${LABEL[entry.kind]} terkirim ke ${entry.to}`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Email gagal dikirim")),
  });
  if (!request.email) return null;
  const balanceUnpaid = request.status === "completed" && (request.payment?.balance_due ?? 0) > 0 && request.payment?.balance?.status !== "paid";
  const available: EmailKind[] = [
    "order_confirmation",
    ...(["pending", "accepted", "assigned"].includes(request.status) ? (["visit_reminder"] as const) : []),
    ...(request.payment?.visit?.status === "paid" ? (["receipt_visit"] as const) : []),
    ...(request.payment?.balance?.status === "paid" ? (["receipt_balance"] as const) : []),
    ...(request.status === "completed" ? (["proof"] as const) : []),
    ...(balanceUnpaid ? (["balance_reminder"] as const) : []),
  ];
  const last = (kind: EmailKind) => [...request.email_log].reverse().find((entry) => entry.kind === kind);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4" data-testid="customer-email-card">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500"><Mail className="size-4" />Email ke pelanggan</p>
      <p className="mt-1 text-sm text-slate-600">Konfirmasi pesanan, pengingat jadwal H-1, kuitansi, bukti servis, dan pengingat pelunasan (maks. 3x) otomatis dikirim ke <span className="font-semibold text-slate-900">{request.email}</span>.</p>
      {available.length === 0 ? (
        <p className="mt-2 text-xs text-slate-400" data-testid="customer-email-none">Belum ada dokumen yang bisa dikirim (menunggu pembayaran atau servis selesai).</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {available.map((kind) => {
            const entry = last(kind);
            return (
              <li key={kind} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm" data-testid={`customer-email-${kind}`}>
                <span className="font-semibold text-slate-800">{LABEL[kind]}</span>
                {entry ? (
                  <span className={`flex items-center gap-1 text-xs ${entry.status === "sent" ? "text-emerald-700" : "text-red-700"}`} data-testid={`customer-email-status-${kind}`}>
                    {entry.status === "sent" ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                    {entry.status === "sent" ? `Terkirim ${formatDateTime(entry.at)}` : `Gagal: ${entry.detail}`}
                  </span>
                ) : <span className="text-xs text-slate-400" data-testid={`customer-email-status-${kind}`}>Belum terkirim</span>}
                {kind === "balance_reminder" && <span className="text-[11px] text-slate-400" data-testid="customer-email-reminder-count">{request.email_log.filter((e) => e.kind === "balance_reminder" && e.status === "sent").length}/3 otomatis</span>}
                <Button type="button" variant="outline" size="sm" className="ml-auto h-7" disabled={resend.isPending} onClick={() => resend.mutate(kind)} data-testid={`customer-email-resend-${kind}`}>
                  {resend.isPending && resend.variables === kind ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}{entry ? "Kirim ulang" : "Kirim"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
