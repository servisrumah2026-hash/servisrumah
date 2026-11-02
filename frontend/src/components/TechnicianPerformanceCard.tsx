import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Gauge } from "lucide-react";

import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { PerformanceReport } from "@/lib/servis";

const pct = (value: number | null) => (value === null ? "-" : `${Math.round(value * 100)}%`);
const tone = (value: number | null, good: number, ok: number) => (value === null ? "text-slate-400" : value >= good ? "text-emerald-700" : value >= ok ? "text-amber-700" : "text-red-700");

/** Operator: completion rate, average travel time and punctuality per technician (rolling window). */
export function TechnicianPerformanceCard() {
  const [days, setDays] = useState(30);
  const report = useQuery({ queryKey: ["technician-performance", days], queryFn: () => apiGet<PerformanceReport>(`/operator/technician-performance?days=${days}`), refetchInterval: 60000 });
  const rows = [...(report.data?.technicians ?? [])].sort((a, b) => (b.completion_rate ?? -1) - (a.completion_rate ?? -1) || b.completed - a.completed);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="technician-performance">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Gauge className="size-4 text-[#0F52BA]" />Kinerja teknisi</p>
          <p className="text-sm text-slate-500">Dipakai juga dalam skor saran & tugaskan otomatis.</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {[7, 30, 90].map((value) => (
            <button key={value} type="button" onClick={() => setDays(value)} className={cn("rounded-md px-2.5 py-1 text-xs font-bold transition-[background-color,color] duration-150", days === value ? "bg-white text-[#0F52BA] shadow-sm" : "text-slate-500")} data-testid={`performance-days-${value}`}>{value} hari</button>
          ))}
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm" data-testid="performance-table">
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
            <tr><th className="py-2 pr-3">Teknisi</th><th className="py-2 pr-3">Ditugaskan</th><th className="py-2 pr-3">Tingkat selesai</th><th className="py-2 pr-3">Rata-rata tiba</th><th className="py-2 pr-3">Tepat waktu</th><th className="py-2">Rating</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.technician_id} className={row.active ? "" : "opacity-50"} data-testid={`performance-row-${row.technician_id}`}>
                <td className="py-2 pr-3"><p className="font-semibold">{row.name}{!row.active && <span className="ml-1 text-xs font-normal">(nonaktif)</span>}</p><p className="text-xs text-slate-500">{row.specialty}</p></td>
                <td className="py-2 pr-3 tabular-nums">{row.assigned}<span className="text-xs text-slate-400"> · {row.completed} selesai · {row.cancelled} batal</span></td>
                <td className="py-2 pr-3">
                  <p className={cn("font-bold tabular-nums", tone(row.completion_rate, 0.9, 0.75))} data-testid={`performance-completion-${row.technician_id}`}>{pct(row.completion_rate)}</p>
                  {row.completion_rate !== null && <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0F52BA] transition-[width] duration-500" style={{ width: pct(row.completion_rate) }} /></div>}
                </td>
                <td className="py-2 pr-3 tabular-nums" data-testid={`performance-travel-${row.technician_id}`}>{row.avg_travel_minutes === null ? <span className="text-slate-400">-</span> : `${Math.round(row.avg_travel_minutes)} menit`}</td>
                <td className={cn("py-2 pr-3 font-semibold tabular-nums", tone(row.on_time_rate, 0.9, 0.7))} data-testid={`performance-ontime-${row.technician_id}`}>{pct(row.on_time_rate)}</td>
                <td className="py-2 tabular-nums">{row.avg_rating === null ? <span className="text-slate-400">-</span> : <>★ {row.avg_rating.toLocaleString("id-ID")} <span className="text-xs text-slate-400">({row.rating_count})</span></>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {report.isError && <p className="py-4 text-sm text-red-700" data-testid="performance-error">Kinerja belum bisa dimuat.</p>}
      </div>
      <p className="mt-2 text-xs text-slate-400">Rata-rata tiba = waktu dari "dalam perjalanan" sampai "mulai dikerjakan". Tepat waktu = mulai dikerjakan sebelum slot jadwal berakhir.</p>
    </section>
  );
}
