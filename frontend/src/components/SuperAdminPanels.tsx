import { UserAvatar } from "@/components/UserAvatar";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, FileSpreadsheet, FlaskConical, Gift, LayoutList, Pencil, Table2, Target, Ticket, Trash2, Undo2, KeyRound, Lock, LockOpen, Loader2, Plus, Power, ShieldCheck, UserPlus } from "lucide-react";
import { DeleteOperatorDialog, EditOperatorDialog } from "@/components/OperatorAccountDialogs";
import { PromoReportCard, WinbackWhatsAppPanel } from "@/components/PromoInsights";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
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
  formatThousands,
  type ActiveUpdate,
  type DailyRevenue,
  type FinanceTransaction,
  type PromoCode,
  type PromoCreate,
  promoLabel,
  type RefundCreate,
  type ServiceRequest,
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
  const [draft, setDraft] = useState<PaymentSettings | null>(null);
  const save = useMutation({
    mutationFn: (payload: PaymentSettings) => apiPut<PaymentSettings>("/superadmin/payment-settings", payload),
    onSuccess: (saved) => {
      queryClient.setQueryData(["superadmin-payment-settings"], saved);
      queryClient.invalidateQueries({ queryKey: ["superadmin-finance"] });
      setDraft(null);
      toast.success("Pengaturan disimpan · berlaku untuk pesanan baru");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Pengaturan gagal disimpan")),
  });
  const current = draft ?? settings.data;
  if (!current) return <p className="text-sm text-slate-400" data-testid="visit-fee-loading">Memuat pengaturan…</p>;
  const set = (patch: Partial<PaymentSettings>) => setDraft({ ...current, ...patch });
  const num = (value: string) => Number(value.replace(/\D/g, "") || 0);
  return (
    <section className="grid gap-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:grid-cols-2" data-testid="visit-fee-card">
      <div>
        <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Banknote className="size-4 text-[#059669]" />Biaya kunjungan pertama</p>
        <p className="mt-1 text-sm text-slate-500">Dibayar online saat memesan. Dipotong dari tagihan bila perbaikan dilanjutkan, hangus sebagai pengganti transport bila tidak. Isi 0 untuk menonaktifkan.</p>
        <div className="mt-3 space-y-1.5"><Label htmlFor="visit-fee-input">Tarif (Rp)</Label><Input id="visit-fee-input" inputMode="numeric" value={formatThousands(current.visit_fee)} onChange={(event) => set({ visit_fee: num(event.target.value) })} className="h-10 w-40" data-testid="visit-fee-input" /></div>
      </div>
      <div>
        <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Gift className="size-4 text-violet-600" />Diskon pelanggan setia</p>
        <p className="mt-1 text-sm text-slate-500">Otomatis untuk nomor telepon yang sudah beberapa kali menyelesaikan servis berbayar.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5"><Label htmlFor="loyalty-threshold-input">Setelah servis ke-</Label><Input id="loyalty-threshold-input" inputMode="numeric" value={String(current.loyalty_threshold)} onChange={(event) => set({ loyalty_threshold: num(event.target.value) })} className="h-10 w-24" data-testid="loyalty-threshold-input" /></div>
          <div className="space-y-1.5"><Label htmlFor="loyalty-percent-input">Diskon (%)</Label><Input id="loyalty-percent-input" inputMode="numeric" value={String(current.loyalty_percent)} onChange={(event) => set({ loyalty_percent: num(event.target.value) })} className="h-10 w-24" data-testid="loyalty-percent-input" /></div>
          <label className="flex h-10 items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={current.loyalty_free_visit} onChange={(event) => set({ loyalty_free_visit: event.target.checked })} className="size-4 accent-[#0F52BA]" data-testid="loyalty-free-visit-checkbox" />Gratis biaya kunjungan</label>
        </div>
      </div>
      <div className="lg:col-span-2">
        <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Gift className="size-4 text-violet-600" />Tugaskan otomatis</p>
        <p className="mt-1 text-sm text-slate-500">Begitu biaya kunjungan diterima, sistem langsung menugaskan teknisi dengan skor tertinggi (keahlian, slot kosong, jarak, tingkat selesai). Bila tidak ada yang mencapai skor minimum, pesanan tetap di antrean untuk operator.</p>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <label className="flex h-10 items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={current.auto_assign_enabled} onChange={(event) => set({ auto_assign_enabled: event.target.checked })} className="size-4 accent-violet-600" data-testid="auto-assign-enabled-checkbox" />Aktif</label>
          <div className="space-y-1.5"><Label htmlFor="auto-assign-score-input">Skor minimum (0–100)</Label><Input id="auto-assign-score-input" inputMode="numeric" value={String(current.auto_assign_min_score)} onChange={(event) => set({ auto_assign_min_score: Math.min(num(event.target.value), 100) })} className="h-10 w-28" data-testid="auto-assign-score-input" /></div>
        </div>
      </div>
      <div className="lg:col-span-2">
        <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Ticket className="size-4 text-emerald-600" />Hadiah kangen otomatis</p>
        <p className="mt-1 text-sm text-slate-500">Pelanggan setia yang lama tidak memesan menerima kode promo pribadi (sekali pakai, khusus nomornya) lewat notifikasi aplikasi.</p>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <label className="flex h-10 items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={current.winback_enabled} onChange={(event) => set({ winback_enabled: event.target.checked })} className="size-4 accent-[#059669]" data-testid="winback-enabled-checkbox" />Aktif</label>
          <div className="space-y-1.5"><Label htmlFor="winback-days-input">Tidak memesan selama (hari)</Label><Input id="winback-days-input" inputMode="numeric" value={String(current.winback_days)} onChange={(event) => set({ winback_days: num(event.target.value) })} className="h-10 w-28" data-testid="winback-days-input" /></div>
          <div className="space-y-1.5"><Label htmlFor="winback-percent-input">Diskon (%)</Label><Input id="winback-percent-input" inputMode="numeric" value={String(current.winback_percent)} onChange={(event) => set({ winback_percent: num(event.target.value) })} className="h-10 w-24" data-testid="winback-percent-input" /></div>
          <div className="space-y-1.5"><Label htmlFor="winback-valid-input">Berlaku (hari)</Label><Input id="winback-valid-input" inputMode="numeric" value={String(current.winback_valid_days)} onChange={(event) => set({ winback_valid_days: num(event.target.value) })} className="h-10 w-24" data-testid="winback-valid-input" /></div>
        </div>
      </div>
      <div className="lg:col-span-2">
        <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Target className="size-4 text-[#D97706]" />Target pendapatan bulanan</p>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5"><Label htmlFor="monthly-target-input">Target (Rp)</Label><Input id="monthly-target-input" inputMode="numeric" value={formatThousands(current.monthly_target)} onChange={(event) => set({ monthly_target: num(event.target.value) })} className="h-10 w-48" data-testid="monthly-target-input" /></div>
          <p className="pb-2 text-xs text-slate-500">Isi 0 untuk menyembunyikan garis target di grafik.</p>
        </div>
      </div>
      <div className="flex items-center gap-3 lg:col-span-2">
        <Button type="button" onClick={() => save.mutate(current)} disabled={draft === null || save.isPending} className="h-10 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="visit-fee-save-button">{save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan pengaturan</Button>
        {settings.data && <span className="text-sm text-slate-500" data-testid="visit-fee-current">Saat ini {formatRupiah(settings.data.visit_fee)} · setia setelah {settings.data.loyalty_threshold}× servis</span>}
      </div>
    </section>
  );
}

const shortRupiah = (value: number) => {
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  return sign + (abs >= 1_000_000 ? `${(abs / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })}jt` : abs >= 1000 ? `${Math.round(abs / 1000)}rb` : String(abs));
};

function RevenueChart({ daily, target }: { daily: DailyRevenue[]; target: number }) {
  const dailyTarget = target > 0 && daily.length ? Math.round(target / daily.length) : 0;
  let running = 0;
  const rows = daily.map((day, index) => {
    running += day.visit + day.balance - day.refunded;
    return { ...day, label: String(Number(day.date.slice(8))), refunded: -day.refunded, cumulative: running, pace: target > 0 ? Math.round((target * (index + 1)) / daily.length) : null };
  });
  const net = running;
  const empty = daily.every((day) => !day.visit && !day.balance && !day.refunded);
  const percent = target > 0 ? Math.round((net / target) * 100) : null;
  return (
    <div className="mt-5 grid gap-4 xl:grid-cols-2" data-testid="finance-revenue-chart">
      <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
        <p className="mb-2 text-sm font-semibold text-slate-700">Pendapatan harian{dailyTarget > 0 && <span className="font-normal text-slate-500"> · target {formatRupiah(dailyTarget)}/hari</span>}</p>
        {empty ? <p className="py-10 text-center text-sm text-slate-400" data-testid="finance-chart-empty">Belum ada pemasukan di bulan ini.</p> : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} stackOffset="sign">
                <CartesianGrid vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" />
                <YAxis tickFormatter={shortRupiah} tickLine={false} axisLine={false} fontSize={11} width={56} />
                <Tooltip formatter={(value, name) => [formatRupiah(Math.abs(Number(value))), String(name)]} labelFormatter={(label) => `Tanggal ${label}`} cursor={{ fill: "rgba(15,82,186,0.06)" }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="visit" name="Biaya kunjungan" stackId="a" fill="#0F52BA" />
                <Bar dataKey="balance" name="Pelunasan" stackId="a" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="refunded" name="Dikembalikan" stackId="a" fill="#DC2626" />
                {dailyTarget > 0 && <ReferenceLine y={dailyTarget} stroke="#D97706" strokeDasharray="6 4" strokeWidth={2} label={{ value: "Target harian", position: "insideTopRight", fill: "#B45309", fontSize: 11 }} />}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3" data-testid="finance-cumulative-chart">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-semibold text-slate-700">Akumulasi bulan ini</p>
          <p className="text-sm" data-testid="finance-target-progress">
            <b className="tabular-nums">{formatRupiah(net)}</b>
            {percent !== null ? <span className={percent >= 100 ? "font-bold text-emerald-700" : "text-slate-500"}> dari {formatRupiah(target)} · {percent}%</span> : <span className="text-slate-400"> · belum ada target</span>}
          </p>
        </div>
        {target > 0 && (
          <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-200" data-testid="finance-target-bar">
            <div className={`h-full rounded-full transition-[width] duration-700 ${percent !== null && percent >= 100 ? "bg-emerald-500" : "bg-[#D97706]"}`} style={{ width: `${Math.min(percent ?? 0, 100)}%` }} />
          </div>
        )}
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#E2E8F0" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" />
              <YAxis tickFormatter={shortRupiah} tickLine={false} axisLine={false} fontSize={11} width={56} domain={[0, (max: number) => Math.max(max, target)]} />
              <Tooltip formatter={(value, name) => [formatRupiah(Number(value)), String(name)]} labelFormatter={(label) => `Sampai tanggal ${label}`} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="cumulative" name="Pendapatan bersih" stroke="#0F52BA" strokeWidth={2.5} dot={false} />
              {target > 0 && <Line type="linear" dataKey="pace" name="Laju target" stroke="#D97706" strokeDasharray="6 4" strokeWidth={2} dot={false} />}
              {target > 0 && <ReferenceLine y={target} stroke="#B45309" strokeWidth={1} label={{ value: "Target", position: "insideTopLeft", fill: "#B45309", fontSize: 11 }} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const EMPTY_PROMO = (): PromoCreate => ({ code: "", kind: "percent", value: 10, description: "", starts_on: today(), ends_on: today(), max_uses: null });

export function PromoPanel() {
  const queryClient = useQueryClient();
  const promos = useQuery({ queryKey: ["superadmin-promos"], queryFn: () => apiGet<PromoCode[]>("/superadmin/promos") });
  const [open, setOpen] = useState(false);
  const [showPersonal, setShowPersonal] = useState(false);
  const [form, setForm] = useState<PromoCreate>(EMPTY_PROMO);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["superadmin-promos"] });
  const create = useMutation({
    mutationFn: (payload: PromoCreate) => apiPost<PromoCode>("/superadmin/promos", payload),
    onSuccess: (promo) => { refresh(); setOpen(false); setForm(EMPTY_PROMO()); toast.success(`Kode ${promo.code} dibuat`); },
    onError: (error) => toast.error(apiErrorMessage(error, "Kode promo gagal dibuat")),
  });
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => apiPatch<PromoCode>(`/superadmin/promos/${id}/active`, { active } satisfies ActiveUpdate),
    onSuccess: refresh,
    onError: (error) => toast.error(apiErrorMessage(error, "Status promo gagal diubah")),
  });
  const now = today();
  const valid = form.code.length >= 3 && form.value > 0 && form.ends_on >= form.starts_on && (form.kind === "amount" || form.value <= 90);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="promo-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Ticket className="size-4 text-emerald-600" />Kode promo musiman</p><p className="text-sm text-slate-500">Pelanggan memasukkan kode saat memesan. Bisa digabung dengan diskon pelanggan setia.</p></div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={showPersonal} onChange={(event) => setShowPersonal(event.target.checked)} className="size-3.5 accent-[#059669]" data-testid="promo-show-personal-checkbox" />Tampilkan kode kangen ({(promos.data ?? []).filter((promo) => promo.origin === "winback").length})</label>
          <Button type="button" onClick={() => setOpen(true)} className="bg-[#059669] hover:bg-[#047857]" data-testid="promo-create-button"><Plus className="size-4" />Buat kode</Button>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm" data-testid="promo-table">
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-2 pr-3">Kode</th><th className="py-2 pr-3">Diskon</th><th className="py-2 pr-3">Berlaku</th><th className="py-2 pr-3">Dipakai</th><th className="py-2">Status</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {(promos.data ?? []).filter((promo) => showPersonal || promo.origin !== "winback").map((promo) => {
              const state = !promo.active ? "Nonaktif" : now > promo.ends_on ? "Berakhir" : now < promo.starts_on ? "Terjadwal" : promo.max_uses !== null && promo.used >= promo.max_uses ? "Kuota habis" : "Aktif";
              return (
                <tr key={promo.id} data-testid={`promo-row-${promo.code}`}>
                  <td className="py-2 pr-3"><p className="font-mono font-bold">{promo.code}</p>{promo.origin === "winback" ? <p className="text-xs text-violet-700">Pribadi · {promo.customer_name}</p> : promo.description && <p className="text-xs text-slate-500">{promo.description}</p>}</td>
                  <td className="py-2 pr-3 font-semibold">{promoLabel(promo)}</td>
                  <td className="py-2 pr-3 text-xs">{promo.starts_on} → {promo.ends_on}</td>
                  <td className="py-2 pr-3 tabular-nums" data-testid={`promo-used-${promo.code}`}>{promo.used}{promo.max_uses !== null ? ` / ${promo.max_uses}` : ""}</td>
                  <td className="py-2"><span className={`mr-2 rounded-md px-2 py-0.5 text-xs font-bold ${state === "Aktif" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`} data-testid={`promo-state-${promo.code}`}>{state}</span><Button type="button" variant="outline" onClick={() => toggle.mutate({ id: promo.id, active: !promo.active })} className="h-7 px-2 text-xs" data-testid={`promo-toggle-${promo.code}`}>{promo.active ? "Nonaktifkan" : "Aktifkan"}</Button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {promos.data?.length === 0 && <p className="py-6 text-center text-sm text-slate-400" data-testid="promo-empty">Belum ada kode promo.</p>}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="promo-create-dialog">
          <DialogHeader><DialogTitle>Buat kode promo</DialogTitle><DialogDescription>Diskon dipotong dari total perbaikan saat teknisi mengirim rincian biaya.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="promo-code">Kode</Label><Input id="promo-code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20) })} placeholder="LEBARAN25" className="font-mono" data-testid="promo-code-field" /></div>
            <div className="space-y-1.5"><Label>Jenis</Label><div className="flex gap-1 rounded-lg bg-slate-100 p-1">{(["percent", "amount"] as const).map((kind) => <button key={kind} type="button" onClick={() => setForm({ ...form, kind })} className={`flex-1 rounded-md px-2 py-1.5 text-xs font-bold transition-[background-color,color] duration-150 ${form.kind === kind ? "bg-white text-[#0F52BA] shadow-sm" : "text-slate-500"}`} data-testid={`promo-kind-${kind}`}>{kind === "percent" ? "Persen" : "Nominal"}</button>)}</div></div>
            <div className="space-y-1.5"><Label htmlFor="promo-value">{form.kind === "percent" ? "Diskon (%)" : "Potongan (Rp)"}</Label><Input id="promo-value" inputMode="numeric" value={form.kind === "percent" ? String(form.value) : formatThousands(form.value)} onChange={(event) => setForm({ ...form, value: Number(event.target.value.replace(/\D/g, "") || 0) })} data-testid="promo-value-field" /></div>
            <div className="space-y-1.5"><Label htmlFor="promo-start">Mulai</Label><Input id="promo-start" type="date" value={form.starts_on} onChange={(event) => setForm({ ...form, starts_on: event.target.value })} data-testid="promo-start-field" /></div>
            <div className="space-y-1.5"><Label htmlFor="promo-end">Berakhir</Label><Input id="promo-end" type="date" value={form.ends_on} onChange={(event) => setForm({ ...form, ends_on: event.target.value })} data-testid="promo-end-field" /></div>
            <div className="space-y-1.5"><Label htmlFor="promo-quota">Kuota (kosong = tanpa batas)</Label><Input id="promo-quota" inputMode="numeric" value={form.max_uses === null ? "" : String(form.max_uses)} onChange={(event) => { const digits = event.target.value.replace(/\D/g, ""); setForm({ ...form, max_uses: digits ? Number(digits) : null }); }} data-testid="promo-quota-field" /></div>
            <div className="space-y-1.5"><Label htmlFor="promo-desc">Keterangan</Label><Input id="promo-desc" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value.slice(0, 120) })} placeholder="Promo Lebaran" data-testid="promo-description-field" /></div>
          </div>
          <DialogFooter><Button type="button" onClick={() => create.mutate(form)} disabled={!valid || create.isPending} className="bg-[#059669] hover:bg-[#047857]" data-testid="promo-create-submit">{create.isPending && <Loader2 className="size-4 animate-spin" />}Buat kode</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function RefundDialog({ transaction, mode, onClose }: { transaction: FinanceTransaction | null; mode: FinanceSummary["mode"]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<RefundCreate["method"]>("manual");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const refund = useMutation({
    mutationFn: (payload: RefundCreate) => apiPost<ServiceRequest>(`/superadmin/requests/${transaction?.request_id}/refund`, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["superadmin-finance"] });
      toast.success(updated.payment?.refund?.status === "pending" ? "Pengembalian dikirim ke Xendit · menunggu konfirmasi" : "Pengembalian dicatat · pelanggan diberi tahu");
      setReference(""); setNote(""); onClose();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Pengembalian gagal dicatat")),
  });
  const bank = transaction?.refund_request ?? null; // customer cancelled before the visit: transfer fee minus admin fee
  const canXendit = mode === "xendit" && transaction?.mode === "xendit" && !bank;
  const valid = method === "xendit" ? canXendit : reference.trim().length >= 3;
  return (
    <Dialog open={transaction !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent data-testid="refund-dialog">
        <DialogHeader>
          <DialogTitle>Kembalikan biaya kunjungan</DialogTitle>
          <DialogDescription>{transaction?.request_code} · {transaction?.customer_name} · {formatRupiah(transaction?.amount ?? 0)}. {bank ? "Dibatalkan pelanggan sebelum kunjungan." : "Gunakan bila pesanan dibatalkan pihak bengkel."}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {bank && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-testid="refund-bank-details">
              <p className="font-bold">Transfer {formatRupiah(bank.amount)} ke rekening pelanggan</p>
              <p className="mt-1">{bank.bank_name} · <span className="font-mono">{bank.account_number}</span> · a.n. {bank.account_name}</p>
              <p className="mt-1 text-xs text-amber-800">Biaya kunjungan {formatRupiah(bank.amount + bank.admin_fee)} − administrasi {formatRupiah(bank.admin_fee)} (sesuai Syarat & Ketentuan)</p>
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {([["manual", "Transfer manual", "Anda transfer sendiri, lalu catat referensinya"], ["xendit", "Otomatis lewat Xendit", canXendit ? "Uang kembali ke metode bayar pelanggan" : "Hanya untuk pembayaran via Xendit asli"]] as const).map(([value, label, hint]) => (
              <label key={value} className={`cursor-pointer rounded-lg border p-3 text-sm transition-[border-color,background-color] duration-150 has-[:checked]:border-[#0F52BA] has-[:checked]:bg-blue-50 ${value === "xendit" && !canXendit ? "opacity-50" : ""}`}>
                <input type="radio" name="refund-method" value={value} checked={method === value} disabled={value === "xendit" && !canXendit} onChange={() => setMethod(value)} className="mr-2" data-testid={`refund-method-${value}`} />
                <b>{label}</b><span className="mt-0.5 block text-xs text-slate-500">{hint}</span>
              </label>
            ))}
          </div>
          {method === "manual" && <div className="space-y-1.5"><Label htmlFor="refund-reference">Nomor referensi transfer</Label><Input id="refund-reference" value={reference} onChange={(event) => setReference(event.target.value.slice(0, 100))} placeholder="Contoh: BCA 0211 2026 1102" data-testid="refund-reference-input" /></div>}
          <div className="space-y-1.5"><Label htmlFor="refund-note">Catatan (opsional)</Label><Input id="refund-note" value={note} onChange={(event) => setNote(event.target.value.slice(0, 300))} placeholder="Contoh: teknisi berhalangan, dibatalkan bengkel" data-testid="refund-note-input" /></div>
        </div>
        <DialogFooter><Button type="button" onClick={() => refund.mutate({ method, reference, note })} disabled={!valid || refund.isPending} className="bg-red-600 hover:bg-red-700" data-testid="refund-submit-button">{refund.isPending && <Loader2 className="size-4 animate-spin" />}Kembalikan {formatRupiah(bank?.amount ?? transaction?.amount ?? 0)}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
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
  const [refunding, setRefunding] = useState<FinanceTransaction | null>(null);
  return (
    <div className="space-y-5" data-testid="finance-panel">
      {data && (data.mode === "simulasi" ? (
        <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="finance-mode-banner"><FlaskConical className="mt-0.5 size-4 shrink-0" />Pembayaran berjalan dalam MODE SIMULASI — tidak ada uang sungguhan. Pasang kunci Xendit untuk menerima pembayaran nyata.</p>
      ) : (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" data-testid="finance-mode-banner"><ShieldCheck className="size-4" />Terhubung ke Xendit.</p>
      ))}
      <VisitFeeCard />
      <PromoPanel />
      <PromoReportCard />
      <WinbackWhatsAppPanel />
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-heading text-base font-bold text-slate-900">Ringkasan keuangan</p>
          <div className="flex items-center gap-2">
            <input type="month" value={month} max={thisMonth()} onChange={(event) => event.target.value && setMonth(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="finance-month-input" />
            <a href={`/api/superadmin/finance.xlsx?month=${month}`} download className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#059669] px-3 text-sm font-semibold text-white transition-[background-color] duration-150 hover:bg-[#047857]" data-testid="finance-export-button"><FileSpreadsheet className="size-4" />Unduh Excel</a>
          </div>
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
              <Stat label="Menunggu keputusan / perlu ditinjau" value={formatRupiah(data.visit_fees_held)} tone="border-slate-200 bg-white text-slate-900" testId="finance-held" />
              <Stat label="Dikembalikan ke pelanggan" value={formatRupiah(data.visit_fees_refunded)} tone="border-red-100 bg-white text-red-800" testId="finance-refunded" />
              <Stat label="Pesanan belum bayar" value={String(data.awaiting_payment_orders)} tone="border-orange-200 bg-orange-50 text-orange-900" testId="finance-awaiting-orders" />
            </div>
            <RevenueChart daily={data.daily} target={data.monthly_target} />
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm" data-testid="finance-transactions-table">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-2 pr-3">Pesanan</th><th className="py-2 pr-3">Jenis</th><th className="py-2 pr-3">Jumlah</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Metode</th><th className="py-2 pr-3">Waktu</th><th className="py-2">Pengembalian</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.transactions.map((t) => (
                    <tr key={`${t.request_id}-${t.kind}`} data-testid={`finance-row-${t.request_code}-${t.kind}`}>
                      <td className="py-2 pr-3"><p className="font-mono text-xs font-bold">{t.request_code}</p><p className="text-xs text-slate-500">{t.customer_name}</p></td>
                      <td className="py-2 pr-3">{t.kind === "visit" ? "Biaya kunjungan" : "Pelunasan"}{t.fee_outcome && t.status === "paid" && <p className="text-xs text-slate-500">{FEE_OUTCOME_LABELS[t.fee_outcome]}</p>}</td>
                      <td className="py-2 pr-3 font-semibold tabular-nums">{formatRupiah(t.amount)}</td>
                      <td className="py-2 pr-3"><span className={`rounded-md px-2 py-0.5 text-xs font-bold ${t.status === "paid" ? "bg-emerald-100 text-emerald-800" : t.status === "expired" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-800"}`}>{t.status === "paid" ? "Lunas" : t.status === "expired" ? "Kedaluwarsa" : "Menunggu"}</span>{t.mode === "simulasi" && <span className="ml-1 text-[10px] font-bold text-amber-700">SIMULASI</span>}</td>
                      <td className="py-2 pr-3 text-xs">{t.method || "-"}</td>
                      <td className="py-2 pr-3 text-xs text-slate-500">{formatDateTime(t.paid_at ?? t.created_at)}</td>
                      <td className="py-2 text-xs">
                        {t.refund && <p className={t.refund.status === "succeeded" ? "font-semibold text-emerald-700" : t.refund.status === "failed" ? "font-semibold text-red-700" : "font-semibold text-amber-700"} data-testid={`finance-refund-status-${t.request_code}`}>{t.refund.status === "succeeded" ? "Dikembalikan" : t.refund.status === "failed" ? `Gagal ${t.refund.failure_code}` : "Diproses"} · {t.refund.method === "manual" ? `transfer ${t.refund.reference}` : "Xendit"}</p>}
                        {t.refundable && <Button type="button" variant="outline" onClick={() => setRefunding(t)} className="mt-1 h-7 px-2 text-xs text-red-700" data-testid={`finance-refund-button-${t.request_code}`}><Undo2 className="size-3.5" />Kembalikan</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.transactions.length === 0 && <p className="py-6 text-center text-sm text-slate-400" data-testid="finance-empty">Belum ada transaksi di bulan ini.</p>}
            </div>
          </>
        )}
      </section>
      {data && <RefundDialog transaction={refunding} mode={data.mode} onClose={() => setRefunding(null)} />}
    </div>
  );
}

const EMPTY_OPERATOR: OperatorCreate = { name: "", email: "", password: "", role: "operator" };

export function OperatorsPanel() {
  const queryClient = useQueryClient();
  const operators = useQuery({ queryKey: ["superadmin-operators"], queryFn: () => apiGet<OperatorAccount[]>("/superadmin/operators") });
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<OperatorCreate>(EMPTY_OPERATOR);
  const [temporary, setTemporary] = useState<TemporaryPassword | null>(null);
  const [editing, setEditing] = useState<OperatorAccount | null>(null);
  const [deleting, setDeleting] = useState<OperatorAccount | null>(null);
  const [layout, setLayout] = useState<"list" | "table">(() => (localStorage.getItem("sr-operators-layout") === "table" ? "table" : "list"));
  const chooseLayout = (next: "list" | "table") => { setLayout(next); localStorage.setItem("sr-operators-layout", next); };
  const roleLabel = (role: OperatorAccount["role"]) => (role === "superadmin" ? "Super admin" : role === "assessor" ? "Asesor" : "Operator");
  const roleTone = (role: OperatorAccount["role"]) => (role === "superadmin" ? "bg-violet-100 text-violet-800" : role === "assessor" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-[#0F52BA]");
  const isLocked = (account: OperatorAccount) => Boolean(account.locked_until && new Date(account.locked_until) > new Date());
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["superadmin-operators"] });
  const onError = (fallback: string) => (error: unknown) => toast.error(apiErrorMessage(error, fallback));
  const create = useMutation({
    mutationFn: (payload: OperatorCreate) => apiPost<OperatorAccount>("/superadmin/operators", payload),
    onSuccess: () => { refresh(); setCreating(false); setForm(EMPTY_OPERATOR); toast.success(form.role === "assessor" ? "Akun asesor dibuat" : "Akun operator dibuat"); },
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
  const unlock = useMutation({
    mutationFn: (id: string) => apiPost<OperatorAccount>(`/superadmin/operators/${id}/unlock`),
    onSuccess: (account) => { refresh(); toast.success(`Kunci login ${account.name} dibuka`); },
    onError: onError("Kunci gagal dibuka"),
  });
  const valid = form.name.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim()) && (form.password === "" || form.password.length >= 8);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="operators-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="font-heading text-base font-bold text-slate-900">Akun operator & asesor</p><p className="text-sm text-slate-500">Operator mengelola antrean, jadwal, dan teknisi. Asesor hanya menilai pendaftaran teknisi baru. Hanya super admin yang melihat keuangan.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1" data-testid="operators-layout-toggle">
            {([["list", "Daftar", LayoutList], ["table", "Tabel", Table2]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" onClick={() => chooseLayout(value)} aria-pressed={layout === value} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-bold transition-colors duration-150 ${layout === value ? "bg-white text-[#0F52BA] shadow-sm" : "text-slate-500 hover:text-slate-800"}`} data-testid={`operators-layout-${value}`}><Icon className="size-4" />{label}</button>
            ))}
          </div>
          <Button type="button" onClick={() => setCreating(true)} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="operators-create-button"><UserPlus className="size-4" />Tambah akun</Button>
        </div>
      </div>
      {layout === "table" ? (
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200" data-testid="operators-table">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Nama</th><th className="px-3 py-3">Email login</th><th className="px-3 py-3">Peran</th><th className="px-3 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(operators.data ?? []).map((account) => (
                <tr key={account.id} className="transition-colors duration-150 hover:bg-slate-50/70" data-testid={`operator-table-row-${account.id}`}>
                  <td className="px-4 py-2.5"><div className="flex items-center gap-2.5"><UserAvatar name={account.name} photoUrl={account.photo_url} size="sm" testId={`operator-table-avatar-${account.id}`} /><span className="font-semibold text-slate-900">{account.name}</span></div></td>
                  <td className="px-3 py-2.5 break-all text-slate-600">{account.email}{account.must_change_password && <span className="ml-1.5 text-[11px] text-slate-400">wajib ganti sandi</span>}</td>
                  <td className="px-3 py-2.5"><span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${roleTone(account.role)}`}>{roleLabel(account.role)}</span></td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${account.active ? "bg-[#D1FAE5] text-[#065F46]" : "bg-red-100 text-red-800"}`} data-testid={`operator-table-status-${account.id}`}>{account.active ? "Aktif" : "Nonaktif"}</span>
                    {isLocked(account) && <span className="ml-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Terkunci</span>}
                  </td>
                  <td className="px-4 py-2.5">
                    {account.role === "superadmin" ? <p className="text-right text-xs text-slate-400">Pemilik — tidak bisa diubah di sini</p> : (
                      <div className="flex justify-end gap-1">
                        <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(account)} data-testid={`operator-table-edit-${account.id}`}><Pencil className="size-3.5" />Edit</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => reset.mutate(account.id)} disabled={reset.isPending} aria-label="Reset sandi" title="Reset sandi" data-testid={`operator-table-reset-${account.id}`}><KeyRound className="size-3.5" /></Button>
                        {isLocked(account) && <Button type="button" variant="ghost" size="sm" onClick={() => unlock.mutate(account.id)} aria-label="Buka kunci" title="Buka kunci" className="text-amber-700" data-testid={`operator-table-unlock-${account.id}`}><LockOpen className="size-3.5" /></Button>}
                        <Button type="button" variant="ghost" size="sm" onClick={() => toggle.mutate({ id: account.id, active: !account.active })} disabled={toggle.isPending} aria-label={account.active ? "Nonaktifkan" : "Aktifkan"} title={account.active ? "Nonaktifkan" : "Aktifkan"} className={account.active ? "text-slate-600" : "text-emerald-700"} data-testid={`operator-table-toggle-${account.id}`}><Power className="size-3.5" /></Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setDeleting(account)} className="text-red-700 hover:bg-red-50 hover:text-red-800" data-testid={`operator-table-delete-${account.id}`}><Trash2 className="size-3.5" />Hapus</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
      <div className="mt-4 divide-y divide-slate-100">
        {(operators.data ?? []).map((account) => (
          <div key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid={`operator-row-${account.id}`}>
            <div className="flex min-w-0 items-center gap-3">
              <UserAvatar name={account.name} photoUrl={account.photo_url} testId={`operator-avatar-${account.id}`} />
              <div className="min-w-0">
              <p className="font-semibold text-slate-900">{account.name} <span className={`ml-1 rounded px-1.5 py-0.5 text-[11px] font-bold ${account.role === "superadmin" ? "bg-violet-100 text-violet-800" : account.role === "assessor" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-[#0F52BA]"}`} data-testid={`operator-role-${account.id}`}>{account.role === "superadmin" ? "Super admin" : account.role === "assessor" ? "Asesor" : "Operator"}</span>{!account.active && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-bold text-red-800">Nonaktif</span>}</p>
              <p className="text-xs text-slate-500">{account.email}{account.must_change_password ? " · wajib ganti sandi" : ""}</p>
              {account.locked_until && new Date(account.locked_until) > new Date() && (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-800" data-testid={`operator-locked-${account.id}`}>
                  <Lock className="size-3.5" />Terkunci sampai {new Date(account.locked_until).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })}
                  <Button type="button" size="sm" disabled={unlock.isPending} onClick={() => unlock.mutate(account.id)} className="h-6 bg-amber-600 px-2 text-white hover:bg-amber-700" data-testid={`operator-unlock-${account.id}`}><LockOpen className="size-3" />Buka kunci</Button>
                </p>
              )}
              </div>
            </div>
            {account.role !== "superadmin" && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(account)} className="h-8" data-testid={`operator-edit-${account.id}`}><Pencil className="size-3.5" />Edit</Button>
                <Button type="button" variant="outline" onClick={() => reset.mutate(account.id)} disabled={reset.isPending} className="h-8" data-testid={`operator-reset-${account.id}`}><KeyRound className="size-3.5" />Reset sandi</Button>
                <Button type="button" variant="outline" onClick={() => toggle.mutate({ id: account.id, active: !account.active })} disabled={toggle.isPending} className={`h-8 ${account.active ? "text-red-700" : "text-emerald-700"}`} data-testid={`operator-toggle-${account.id}`}><Power className="size-3.5" />{account.active ? "Nonaktifkan" : "Aktifkan"}</Button>
                <Button type="button" variant="ghost" onClick={() => setDeleting(account)} className="h-8 text-red-700 hover:bg-red-50" data-testid={`operator-delete-${account.id}`}><Trash2 className="size-3.5" />Hapus</Button>
              </div>
            )}
          </div>
        ))}
      </div>
      )}
      {editing && <EditOperatorDialog key={editing.id} account={editing} onClose={() => setEditing(null)} />}
      {deleting && <DeleteOperatorDialog key={deleting.id} account={deleting} onClose={() => setDeleting(null)} />}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent data-testid="operator-create-dialog">
          <DialogHeader><DialogTitle>Tambah akun operator / asesor</DialogTitle><DialogDescription>Akun baru wajib mengganti kata sandi saat pertama masuk.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Peran</Label>
              <div className="grid grid-cols-2 gap-2" data-testid="operator-role-picker">
                {([["operator", "Operator", "Antrean, jadwal, teknisi"], ["assessor", "Asesor", "Menilai pendaftar teknisi"]] as const).map(([value, label, hint]) => (
                  <button key={value} type="button" onClick={() => setForm((current) => ({ ...current, role: value }))} className={`rounded-lg border p-2.5 text-left transition-colors duration-150 ${form.role === value ? "border-[#0F52BA] bg-blue-50" : "border-slate-200 hover:border-slate-300"}`} data-testid={`operator-role-${value}-option`}>
                    <span className="block text-sm font-bold text-slate-900">{label}</span><span className="block text-xs text-slate-500">{hint}</span>
                  </button>
                ))}
              </div>
            </div>
            {(["name", "email", "password"] as const).map((key) => (
              <div key={key} className="space-y-1.5"><Label htmlFor={`operator-${key}`}>{key === "name" ? "Nama" : key === "email" ? "Email" : "Kata sandi awal (kosongkan = sandi standar)"}</Label><Input id={`operator-${key}`} type={key === "password" ? "text" : key === "email" ? "email" : "text"} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} data-testid={`operator-${key}-input`} /></div>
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
