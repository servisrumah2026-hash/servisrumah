import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, FlaskConical, KeyRound, Loader2, Plus, Power, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";
import {
  FEE_OUTCOME_LABELS,
  formatDateTime,
  formatRupiah,
  type ActiveUpdate,
  type FinanceSummary,
  type OperatorAccount,
  type OperatorCreate,
  type PaymentSettings,
  type TemporaryPassword,
} from "@/lib/servis";

const thisMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(new Date());

function VisitFeeCard() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["superadmin-payment-settings"], queryFn: () => apiGet<PaymentSettings>("/superadmin/payment-settings") });
  const [draft, setDraft] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (payload: PaymentSettings) => apiPut<PaymentSettings>("/superadmin/payment-settings", payload),
    onSuccess: (saved) => {
      queryClient.setQueryData(["superadmin-payment-settings"], saved);
      queryClient.invalidateQueries({ queryKey: ["superadmin-finance"] });
      setDraft(null);
      toast.success("Biaya kunjungan disimpan · berlaku untuk pesanan baru");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Biaya kunjungan gagal disimpan")),
  });
  const value = draft ?? String(settings.data?.visit_fee ?? "");
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="visit-fee-card">
      <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Banknote className="size-4 text-[#059669]" />Biaya kunjungan pertama</p>
      <p className="mt-1 text-sm text-slate-500">Dibayar online saat memesan. Dipotong dari tagihan bila perbaikan dilanjutkan, hangus sebagai pengganti transport bila tidak. Isi 0 untuk menonaktifkan.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="space-y-1.5"><Label htmlFor="visit-fee-input">Tarif (Rp)</Label><Input id="visit-fee-input" inputMode="numeric" value={value} onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))} className="h-10 w-40" data-testid="visit-fee-input" /></div>
        <Button type="button" onClick={() => save.mutate({ visit_fee: Number(value || 0) })} disabled={draft === null || save.isPending} className="h-10 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="visit-fee-save-button">{save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan</Button>
        {settings.data && <span className="pb-2 text-sm text-slate-500" data-testid="visit-fee-current">Saat ini {formatRupiah(settings.data.visit_fee)}</span>}
      </div>
    </section>
  );
}

function Stat({ label, value, tone, testId }: { label: string; value: string; tone: string; testId: string }) {
  return (
    <div className={`rounded-xl border p-4 ${tone}`}>
      <p className="text-xs font-semibold opacity-80">{label}</p>
      <p className="mt-1 font-heading text-xl font-bold tabular-nums" data-testid={testId}>{value}</p>
    </div>
  );
}

export function FinancePanel() {
  const [month, setMonth] = useState(thisMonth);
  const finance = useQuery({ queryKey: ["superadmin-finance", month], queryFn: () => apiGet<FinanceSummary>(`/superadmin/finance?month=${month}`), refetchInterval: 30000 });
  const data = finance.data;
  return (
    <div className="space-y-5" data-testid="finance-panel">
      {data && (data.mode === "simulasi" ? (
        <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="finance-mode-banner"><FlaskConical className="mt-0.5 size-4 shrink-0" />Pembayaran berjalan dalam MODE SIMULASI — tidak ada uang sungguhan. Pasang kunci Xendit untuk menerima pembayaran nyata.</p>
      ) : (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" data-testid="finance-mode-banner"><ShieldCheck className="size-4" />Terhubung ke Xendit.</p>
      ))}
      <VisitFeeCard />
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-heading text-base font-bold text-slate-900">Ringkasan keuangan</p>
          <input type="month" value={month} max={thisMonth()} onChange={(event) => event.target.value && setMonth(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="finance-month-input" />
        </div>
        {finance.isError ? <p className="mt-4 text-sm text-red-700" data-testid="finance-error">Ringkasan belum bisa dimuat.</p> : !data ? <p className="mt-4 text-sm text-slate-400">Memuat…</p> : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Total diterima" value={formatRupiah(data.total_received)} tone="border-emerald-200 bg-emerald-50 text-emerald-900" testId="finance-total-received" />
              <Stat label="Biaya kunjungan dibayar" value={formatRupiah(data.visit_fees_paid)} tone="border-slate-200 bg-slate-50 text-slate-900" testId="finance-visit-paid" />
              <Stat label="Pelunasan dibayar" value={formatRupiah(data.balances_paid)} tone="border-slate-200 bg-slate-50 text-slate-900" testId="finance-balance-paid" />
              <Stat label="Sisa tagihan belum dibayar" value={formatRupiah(data.outstanding_balance)} tone="border-amber-200 bg-amber-50 text-amber-900" testId="finance-outstanding" />
              <Stat label="Kunjungan dipotong ke tagihan" value={formatRupiah(data.visit_fees_credited)} tone="border-blue-100 bg-blue-50 text-[#0B3C88]" testId="finance-credited" />
              <Stat label="Kunjungan hangus (transport)" value={formatRupiah(data.visit_fees_forfeited)} tone="border-red-100 bg-red-50 text-red-900" testId="finance-forfeited" />
              <Stat label="Menunggu keputusan pelanggan" value={formatRupiah(data.visit_fees_held)} tone="border-slate-200 bg-white text-slate-900" testId="finance-held" />
              <Stat label="Pesanan belum bayar" value={String(data.awaiting_payment_orders)} tone="border-orange-200 bg-orange-50 text-orange-900" testId="finance-awaiting-orders" />
            </div>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm" data-testid="finance-transactions-table">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-2 pr-3">Pesanan</th><th className="py-2 pr-3">Jenis</th><th className="py-2 pr-3">Jumlah</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Metode</th><th className="py-2">Waktu</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.transactions.map((t) => (
                    <tr key={`${t.request_id}-${t.kind}`} data-testid={`finance-row-${t.request_code}-${t.kind}`}>
                      <td className="py-2 pr-3"><p className="font-mono text-xs font-bold">{t.request_code}</p><p className="text-xs text-slate-500">{t.customer_name}</p></td>
                      <td className="py-2 pr-3">{t.kind === "visit" ? "Biaya kunjungan" : "Pelunasan"}{t.fee_outcome && t.status === "paid" && <p className="text-xs text-slate-500">{FEE_OUTCOME_LABELS[t.fee_outcome]}</p>}</td>
                      <td className="py-2 pr-3 font-semibold tabular-nums">{formatRupiah(t.amount)}</td>
                      <td className="py-2 pr-3"><span className={`rounded-md px-2 py-0.5 text-xs font-bold ${t.status === "paid" ? "bg-emerald-100 text-emerald-800" : t.status === "expired" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-800"}`}>{t.status === "paid" ? "Lunas" : t.status === "expired" ? "Kedaluwarsa" : "Menunggu"}</span>{t.mode === "simulasi" && <span className="ml-1 text-[10px] font-bold text-amber-700">SIMULASI</span>}</td>
                      <td className="py-2 pr-3 text-xs">{t.method || "-"}</td>
                      <td className="py-2 text-xs text-slate-500">{formatDateTime(t.paid_at ?? t.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.transactions.length === 0 && <p className="py-6 text-center text-sm text-slate-400" data-testid="finance-empty">Belum ada transaksi di bulan ini.</p>}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

const EMPTY_OPERATOR: OperatorCreate = { name: "", email: "", password: "" };

export function OperatorsPanel() {
  const queryClient = useQueryClient();
  const operators = useQuery({ queryKey: ["superadmin-operators"], queryFn: () => apiGet<OperatorAccount[]>("/superadmin/operators") });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<OperatorCreate>(EMPTY_OPERATOR);
  const [temporary, setTemporary] = useState<TemporaryPassword | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["superadmin-operators"] });
  const onError = (fallback: string) => (error: unknown) => toast.error(apiErrorMessage(error, fallback));
  const create = useMutation({
    mutationFn: (payload: OperatorCreate) => apiPost<OperatorAccount>("/superadmin/operators", payload),
    onSuccess: () => { refresh(); setCreating(false); setForm(EMPTY_OPERATOR); toast.success("Akun operator dibuat"); },
    onError: onError("Akun operator gagal dibuat"),
  });
  const reset = useMutation({
    mutationFn: (id: string) => apiPost<TemporaryPassword>(`/superadmin/operators/${id}/reset-password`, {}),
    onSuccess: (result) => { refresh(); setTemporary(result); },
    onError: onError("Kata sandi gagal direset"),
  });
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => apiPatch<OperatorAccount>(`/superadmin/operators/${id}/active`, { active } satisfies ActiveUpdate),
    onSuccess: (account) => { refresh(); toast.success(account.active ? "Akun diaktifkan" : "Akun dinonaktifkan"); },
    onError: onError("Status akun gagal diubah"),
  });
  const valid = form.name.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim()) && form.password.length >= 8;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="operators-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="font-heading text-base font-bold text-slate-900">Akun operator</p><p className="text-sm text-slate-500">Operator mengelola antrean, jadwal, dan teknisi. Hanya super admin yang melihat keuangan.</p></div>
        <Button type="button" onClick={() => setCreating(true)} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="operators-create-button"><UserPlus className="size-4" />Tambah operator</Button>
      </div>
      <div className="mt-4 divide-y divide-slate-100">
        {(operators.data ?? []).map((account) => (
          <div key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid={`operator-row-${account.id}`}>
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{account.name} <span className={`ml-1 rounded px-1.5 py-0.5 text-[11px] font-bold ${account.role === "superadmin" ? "bg-violet-100 text-violet-800" : "bg-blue-50 text-[#0F52BA]"}`}>{account.role === "superadmin" ? "Super admin" : "Operator"}</span>{!account.active && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-bold text-red-800">Nonaktif</span>}</p>
              <p className="text-xs text-slate-500">{account.email}{account.must_change_password ? " · wajib ganti sandi" : ""}</p>
            </div>
            {account.role === "operator" && (
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => reset.mutate(account.id)} disabled={reset.isPending} className="h-8" data-testid={`operator-reset-${account.id}`}><KeyRound className="size-3.5" />Reset sandi</Button>
                <Button type="button" variant="outline" onClick={() => toggle.mutate({ id: account.id, active: !account.active })} disabled={toggle.isPending} className={`h-8 ${account.active ? "text-red-700" : "text-emerald-700"}`} data-testid={`operator-toggle-${account.id}`}><Power className="size-3.5" />{account.active ? "Nonaktifkan" : "Aktifkan"}</Button>
              </div>
            )}
          </div>
        ))}
      </div>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent data-testid="operator-create-dialog">
          <DialogHeader><DialogTitle>Tambah operator</DialogTitle><DialogDescription>Operator wajib mengganti kata sandi saat pertama masuk.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            {(["name", "email", "password"] as const).map((key) => (
              <div key={key} className="space-y-1.5"><Label htmlFor={`operator-${key}`}>{key === "name" ? "Nama" : key === "email" ? "Email" : "Kata sandi awal (min. 8)"}</Label><Input id={`operator-${key}`} type={key === "password" ? "text" : key === "email" ? "email" : "text"} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} data-testid={`operator-${key}-input`} /></div>
            ))}
          </div>
          <DialogFooter><Button type="button" onClick={() => create.mutate({ ...form, name: form.name.trim(), email: form.email.trim() })} disabled={!valid || create.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="operator-create-submit"><Plus className="size-4" />Buat akun</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={temporary !== null} onOpenChange={(open) => { if (!open) setTemporary(null); }}>
        <DialogContent data-testid="operator-temp-password-dialog">
          <DialogHeader><DialogTitle>Kata sandi sementara</DialogTitle><DialogDescription>Berikan ke {temporary?.email}. Hanya ditampilkan sekali.</DialogDescription></DialogHeader>
          <p className="rounded-lg bg-slate-100 px-4 py-3 text-center font-mono text-lg font-bold" data-testid="operator-temp-password">{temporary?.temporary_password}</p>
        </DialogContent>
      </Dialog>
    </section>
  );
}
