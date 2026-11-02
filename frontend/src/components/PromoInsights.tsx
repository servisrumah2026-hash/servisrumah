import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, CheckCircle2, Loader2, MessageCircle, Send, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { formatDate, formatDateTime, formatRupiah, promoLabel, type PromoReport, type WinbackOverview, type WinbackSend, type WinbackSendResult } from "@/lib/servis";

/** Super admin: loyal customers who went quiet → send their personal KANGEN code via WhatsApp (manual trigger). */
export function WinbackWhatsAppPanel() {
  const queryClient = useQueryClient();
  const overview = useQuery({ queryKey: ["superadmin-winback"], queryFn: () => apiGet<WinbackOverview>("/superadmin/winback") });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<WinbackSendResult[] | null>(null);
  const send = useMutation({
    mutationFn: (payload: WinbackSend) => apiPost<WinbackSendResult[]>("/superadmin/winback/send", payload),
    onSuccess: (list) => {
      setResults(list);
      setSelected(new Set());
      queryClient.invalidateQueries({ queryKey: ["superadmin-winback"] });
      queryClient.invalidateQueries({ queryKey: ["superadmin-promos"] });
      const ok = list.filter((item) => item.sent).length;
      if (ok) toast.success(`${ok} pesan WhatsApp terkirim`);
      if (ok < list.length) toast.error(`${list.length - ok} pesan gagal — lihat rinciannya`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Pesan WhatsApp gagal dikirim")),
  });
  const data = overview.data;
  const sendable = (data?.candidates ?? []).filter((candidate) => !candidate.code_used);
  const toggle = (key: string) => setSelected((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const allSelected = sendable.length > 0 && sendable.every((candidate) => selected.has(candidate.phone_key));

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="winback-wa-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><MessageCircle className="size-4 text-[#25D366]" />Kirim hadiah kangen via WhatsApp</p>
          <p className="text-sm text-slate-500">Pelanggan setia yang tidak memesan ≥ {data?.winback_days ?? "…"} hari. Kode pribadi diskon {data?.winback_percent ?? "…"}% dibuat otomatis bila belum ada.</p>
        </div>
        <Button type="button" onClick={() => send.mutate({ phone_keys: [...selected] })} disabled={!data?.whatsapp_ready || selected.size === 0 || send.isPending} className="bg-[#128C7E] hover:bg-[#0E6F63]" data-testid="winback-send-button">
          {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Kirim ke {selected.size} pelanggan
        </Button>
      </div>
      {data && !data.whatsapp_ready && (
        <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="winback-wa-not-ready">
          WhatsApp belum dihubungkan. Tambahkan token akses & Phone Number ID WhatsApp Cloud API, dan pastikan template <b className="font-mono">{data.template_name}</b> ({data.template_language}) sudah disetujui Meta dengan isi: nama, kode, diskon %, berlaku sampai.
        </p>
      )}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm" data-testid="winback-table">
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="w-8 py-2"><input type="checkbox" checked={allSelected} disabled={sendable.length === 0} onChange={() => setSelected(allSelected ? new Set() : new Set(sendable.map((candidate) => candidate.phone_key)))} aria-label="Pilih semua" data-testid="winback-select-all" /></th>
              <th className="py-2 pr-3">Pelanggan</th><th className="py-2 pr-3">Servis</th><th className="py-2 pr-3">Terakhir pesan</th><th className="py-2 pr-3">Kode</th><th className="py-2">WhatsApp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.candidates ?? []).map((candidate) => (
              <tr key={candidate.phone_key} data-testid={`winback-row-${candidate.phone_key}`}>
                <td className="py-2"><input type="checkbox" checked={selected.has(candidate.phone_key)} disabled={candidate.code_used} onChange={() => toggle(candidate.phone_key)} aria-label={`Pilih ${candidate.customer_name}`} data-testid={`winback-select-${candidate.phone_key}`} /></td>
                <td className="py-2 pr-3"><p className="font-semibold">{candidate.customer_name}</p><p className="text-xs text-slate-500">{candidate.phone}</p></td>
                <td className="py-2 pr-3 tabular-nums">{candidate.completed}×</td>
                <td className="py-2 pr-3 text-xs">{formatDate(candidate.last_order_at.slice(0, 10))}<p className="text-slate-500">{candidate.days_idle} hari lalu</p></td>
                <td className="py-2 pr-3 text-xs">{candidate.code ? <><p className="font-mono font-bold">{candidate.code}</p><p className={candidate.code_used ? "font-semibold text-emerald-700" : "text-slate-500"}>{candidate.code_used ? "Sudah dipakai" : `s/d ${candidate.code_ends_on}`}</p></> : <span className="text-slate-400">Dibuat saat dikirim</span>}</td>
                <td className="py-2 text-xs" data-testid={`winback-wa-status-${candidate.phone_key}`}>{candidate.wa_sent_at ? <span className="flex items-center gap-1 font-semibold text-emerald-700"><CheckCircle2 className="size-3.5" />Terkirim {formatDateTime(candidate.wa_sent_at)}</span> : candidate.wa_error ? <span className="flex items-center gap-1 font-semibold text-red-700"><XCircle className="size-3.5" />{candidate.wa_error}</span> : <span className="text-slate-400">Belum dikirim</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.candidates.length === 0 && <p className="py-6 text-center text-sm text-slate-400" data-testid="winback-empty">Belum ada pelanggan setia yang lama tidak memesan.</p>}
      </div>
      {results && results.some((item) => !item.sent) && (
        <div className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-800" data-testid="winback-send-errors">
          {results.filter((item) => !item.sent).map((item) => <p key={item.phone_key}><b>{item.customer_name || item.phone_key}</b>: {item.error}</p>)}
        </div>
      )}
    </section>
  );
}

/** Super admin: which promo codes actually bring orders and money. */
export function PromoReportCard() {
  const [month, setMonth] = useState("");
  const report = useQuery({ queryKey: ["superadmin-promo-report", month], queryFn: () => apiGet<PromoReport>(`/superadmin/promo-report${month ? `?month=${month}` : ""}`) });
  const data = report.data;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="promo-report">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><BarChart3 className="size-4 text-[#0F52BA]" />Efektivitas promo</p><p className="text-sm text-slate-500">Pesanan yang memakai tiap kode, potongan yang diberikan, dan uang yang benar-benar masuk.</p></div>
        <div className="flex items-center gap-2">
          <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="promo-report-month" />
          {month && <button type="button" onClick={() => setMonth("")} className="text-xs font-bold text-slate-500 hover:text-slate-800" data-testid="promo-report-all-time">Semua waktu</button>}
        </div>
      </div>
      {data && (
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[["Pesanan berpromo", String(data.total_orders), "promo-report-orders"], ["Total potongan promo", formatRupiah(data.total_discount), "promo-report-discount"], ["Pendapatan dari pesanan berpromo", formatRupiah(data.total_revenue), "promo-report-revenue"]].map(([label, value, testId]) => (
            <div key={testId} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-1 font-heading text-lg font-bold tabular-nums" data-testid={testId}>{value}</p></div>
          ))}
        </div>
      )}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm" data-testid="promo-report-table">
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500"><tr><th className="py-2 pr-3">Kode</th><th className="py-2 pr-3">Pesanan</th><th className="py-2 pr-3">Disetujui</th><th className="py-2 pr-3">Selesai</th><th className="py-2 pr-3">Batal</th><th className="py-2 pr-3">Potongan</th><th className="py-2 pr-3">Pendapatan</th><th className="py-2">Rasio</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.rows ?? []).map((row) => {
              const ratio = row.discount_given > 0 ? row.revenue / row.discount_given : null;
              const conversion = row.orders ? Math.round((row.approved / row.orders) * 100) : 0;
              return (
                <tr key={row.code} data-testid={`promo-report-row-${row.code}`}>
                  <td className="py-2 pr-3"><p className="font-mono font-bold">{row.code}</p><p className="text-xs text-slate-500">{promoLabel(row)}{row.origin === "winback" ? " · hadiah kangen" : ""}</p></td>
                  <td className="py-2 pr-3 tabular-nums">{row.orders}</td>
                  <td className="py-2 pr-3 tabular-nums">{row.approved} <span className="text-xs text-slate-400">({conversion}%)</span></td>
                  <td className="py-2 pr-3 tabular-nums">{row.completed}</td>
                  <td className="py-2 pr-3 tabular-nums">{row.cancelled}</td>
                  <td className="py-2 pr-3 tabular-nums text-red-700">−{formatRupiah(row.discount_given)}</td>
                  <td className="py-2 pr-3 font-semibold tabular-nums text-emerald-700">{formatRupiah(row.revenue)}</td>
                  <td className="py-2 text-xs" title="Pendapatan per Rp 1 potongan">{ratio === null ? "-" : `${ratio.toLocaleString("id-ID", { maximumFractionDigits: 1 })}×`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {data?.rows.length === 0 && <p className="py-6 text-center text-sm text-slate-400" data-testid="promo-report-empty">Belum ada pesanan yang memakai kode promo{month ? " di bulan ini" : ""}.</p>}
      </div>
    </section>
  );
}
