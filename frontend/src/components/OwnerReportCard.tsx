import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, MailCheck, Send, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import { formatDateTime, type OwnerReportSettings, type OwnerReportView } from "@/lib/servis";

const VALID = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Super admin: where the 07.00 WIB daily summary goes, plus a "send now" for yesterday. */
export function OwnerReportCard() {
  const queryClient = useQueryClient();
  const report = useQuery({ queryKey: ["owner-report"], queryFn: () => apiGet<OwnerReportView>("/superadmin/owner-report") });
  const [email, setEmail] = useState("");
  const [enabled, setEnabled] = useState(true);
  useEffect(() => { if (report.data) { setEmail(report.data.email); setEnabled(report.data.enabled); } }, [report.data]);
  const save = useMutation({
    mutationFn: () => apiPut<OwnerReportView>("/superadmin/owner-report", { email: email.trim(), enabled } satisfies OwnerReportSettings),
    onSuccess: (data) => { queryClient.setQueryData(["owner-report"], data); toast.success("Pengaturan ringkasan disimpan"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan")),
  });
  const sendNow = useMutation({
    mutationFn: () => apiPost<OwnerReportView>("/superadmin/owner-report/send"),
    onSuccess: (data) => {
      queryClient.setQueryData(["owner-report"], data);
      if (data.last_status === "sent") toast.success(`Ringkasan terkirim ke ${data.email}`);
      else toast.error(`Ringkasan gagal: ${data.last_detail}`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Ringkasan gagal dikirim")),
  });
  const data = report.data;
  const changed = data && (email.trim() !== data.email || enabled !== data.enabled);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="owner-report-card">
      <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><MailCheck className="size-4 text-[#0F52BA]" />Ringkasan harian ke email pemilik</p>
      <p className="text-sm text-slate-500">Setiap pukul 07.00 WIB: pendapatan, pesanan baru/selesai/batal, ulasan, dan sisa tagihan hari sebelumnya.</p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); if (VALID.test(email.trim())) save.mutate(); }} data-testid="owner-report-form">
        <div className="min-w-64 flex-1 space-y-1.5">
          <Label htmlFor="owner-report-email">Email penerima</Label>
          <Input id="owner-report-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} data-testid="owner-report-email-input" />
        </div>
        <label className="flex h-9 items-center gap-2 text-sm font-semibold text-slate-700" htmlFor="owner-report-enabled">
          <Checkbox id="owner-report-enabled" checked={enabled} onCheckedChange={(value) => setEnabled(Boolean(value))} data-testid="owner-report-enabled-checkbox" />Kirim otomatis
        </label>
        <Button type="submit" disabled={!changed || !VALID.test(email.trim()) || save.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="owner-report-save-button">{save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan</Button>
        <Button type="button" variant="outline" disabled={sendNow.isPending || Boolean(changed)} onClick={() => sendNow.mutate()} data-testid="owner-report-send-now-button">{sendNow.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Kirim ringkasan kemarin</Button>
      </form>
      {data?.last_sent_at && (
        <p className={`mt-3 flex items-center gap-1.5 text-xs ${data.last_status === "sent" ? "text-emerald-700" : "text-red-700"}`} data-testid="owner-report-last">
          {data.last_status === "sent" ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
          Terakhir {formatDateTime(data.last_sent_at)} · {data.last_status === "sent" ? data.last_detail : `gagal: ${data.last_detail}`}
        </p>
      )}
    </section>
  );
}
