import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Clock3, Home, UserX } from "lucide-react";

import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { DailyRecap as DailyRecapData } from "@/lib/servis";

function longDate(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

/** Operator: one day's visits per technician — done, still pending, confirmed presence, complaints. */
export function DailyRecap() {
  const [date, setDate] = useState<string | null>(null);
  const recap = useQuery({
    queryKey: ["technician-daily-recap", date],
    queryFn: () => apiGet<DailyRecapData>(`/technician/daily-recap${date ? `?date=${date}` : ""}`),
    refetchInterval: 30000,
  });
  const data = recap.isError ? undefined : recap.data;
  const tiles = data
    ? [
        { label: "Selesai", value: data.completed, icon: CheckCircle2, tone: "text-[#059669]" },
        { label: "Tertunda", value: data.pending, icon: Clock3, tone: "text-amber-600" },
        { label: "Belum ditugaskan", value: data.unassigned, icon: UserX, tone: "text-slate-500" },
        { label: "Keluhan", value: data.complaints, icon: AlertTriangle, tone: "text-[#991B1B]" },
      ]
    : [];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="daily-recap">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500"><ClipboardCheck className="size-3.5" />Rekap harian</p>
          <p className="mt-1 font-heading text-lg font-bold text-slate-950" data-testid="daily-recap-date">{data ? `${longDate(data.date)} · ${data.total} kunjungan` : "Memuat..."}</p>
        </div>
        <input type="date" value={date ?? data?.date ?? ""} onChange={(event) => setDate(event.target.value || null)} className="h-9 w-fit rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="daily-recap-date-input" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-lg bg-slate-50 px-3 py-2.5" data-testid={`daily-recap-tile-${tile.label.toLowerCase().replace(/\s+/g, "-")}`}>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><tile.icon className={cn("size-3.5", tile.tone)} />{tile.label}</p>
            <p className="mt-0.5 font-heading text-xl font-bold text-slate-900">{tile.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm" data-testid="daily-recap-table">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs font-bold uppercase tracking-wider text-slate-400">
              <th className="py-2 pr-3">Teknisi</th>
              <th className="px-2 py-2 text-right">Kunjungan</th>
              <th className="px-2 py-2 text-right">Selesai</th>
              <th className="px-2 py-2 text-right">Tertunda</th>
              <th className="px-2 py-2 text-right"><span className="inline-flex items-center gap-1"><Home className="size-3" />Konfirmasi</span></th>
              <th className="py-2 pl-2 text-right">Keluhan</th>
            </tr>
          </thead>
          <tbody>
            {(data?.technicians ?? []).map((tech) => (
              <tr key={tech.technician_id} className="border-b border-slate-50 last:border-0" data-testid={`daily-recap-row-${tech.technician_id}`}>
                <td className="py-2.5 pr-3 font-semibold text-slate-800">{tech.technician_name}{!tech.active && <span className="ml-1.5 text-xs font-normal text-slate-400">(nonaktif)</span>}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{tech.total}</td>
                <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-[#059669]" data-testid={`daily-recap-completed-${tech.technician_id}`}>{tech.completed}</td>
                <td className={cn("px-2 py-2.5 text-right tabular-nums", tech.pending > 0 ? "font-semibold text-amber-700" : "text-slate-400")} data-testid={`daily-recap-pending-${tech.technician_id}`}>{tech.pending}</td>
                <td className="px-2 py-2.5 text-right tabular-nums text-slate-600">{tech.presence_confirmed}/{tech.total}</td>
                <td className="py-2.5 pl-2 text-right" data-testid={`daily-recap-complaints-${tech.technician_id}`}>
                  {tech.complaints === 0 ? <span className="text-slate-400">0</span> : (
                    <span className={cn("rounded px-1.5 py-0.5 text-xs font-bold", tech.complaints_open > 0 ? "bg-[#FEE2E2] text-[#991B1B]" : "bg-[#D1FAE5] text-[#065F46]")}>
                      {tech.complaints}{tech.complaints_open > 0 ? ` · ${tech.complaints_open} terbuka` : " · ditangani"}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data && <p className="py-4 text-center text-sm text-slate-400" data-testid="daily-recap-empty">{recap.isLoading ? "Memuat rekap..." : "Rekap belum bisa dimuat."}</p>}
      </div>
    </section>
  );
}
