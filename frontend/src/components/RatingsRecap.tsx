import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Star } from "lucide-react";

import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { RatingsOverview } from "@/lib/servis";

const fmt = (value: number | null) => (value === null ? "–" : value.toFixed(1).replace(".", ","));

/** Per-technician average stars + review count, with a shortcut into the low-rating queue filter. */
export function RatingsRecap({ lowOnly, onToggleLow }: { lowOnly: boolean; onToggleLow: () => void }) {
  const ratings = useQuery({ queryKey: ["technician-ratings"], queryFn: () => apiGet<RatingsOverview>("/technician/ratings"), refetchInterval: 30000 });
  const data = ratings.isError ? undefined : ratings.data;

  return (
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="ratings-recap">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Kualitas layanan</p>
          <p className="mt-1 flex items-center gap-2 font-heading text-lg font-bold text-slate-950" data-testid="ratings-recap-overall">
            <Star className="size-5 fill-[#F59E0B] text-[#F59E0B]" />
            {fmt(data?.average ?? null)}
            <span className="text-sm font-medium text-slate-500">dari {data?.count ?? 0} ulasan</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleLow}
          className={cn(
            "flex w-fit items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-[background-color,border-color,color] duration-150",
            lowOnly ? "border-[#991B1B] bg-[#991B1B] text-white" : "border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B] hover:border-[#991B1B]",
          )}
          data-testid="ratings-recap-low-button"
        >
          <AlertTriangle className="size-3.5" />Rating rendah (1–2★) · {data?.low_count ?? 0}
          {(data?.low_open_count ?? 0) > 0 && <span className={cn("rounded px-1.5 py-0.5", lowOnly ? "bg-white/20" : "bg-white")} data-testid="ratings-recap-low-open">{data?.low_open_count} perlu tindak lanjut</span>}
        </button>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {(data?.technicians ?? []).map((tech) => (
          <div key={tech.technician_id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5" data-testid={`ratings-recap-${tech.technician_id}`}>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-800">{tech.technician_name}</p>
              <p className="text-xs text-slate-500" data-testid={`ratings-recap-${tech.technician_id}-count`}>
                {tech.count} ulasan{tech.low_count > 0 && <span className="font-semibold text-[#991B1B]"> · {tech.low_count} rendah</span>}
              </p>
            </div>
            <p className="flex shrink-0 items-center gap-1 font-heading text-lg font-bold text-slate-900" data-testid={`ratings-recap-${tech.technician_id}-average`}>
              <Star className="size-4 fill-[#F59E0B] text-[#F59E0B]" />{fmt(tech.average)}
            </p>
          </div>
        ))}
        {!data && <p className="text-sm text-slate-400" data-testid="ratings-recap-empty">{ratings.isLoading ? "Memuat rekap rating..." : "Rekap rating belum bisa dimuat."}</p>}
      </div>
    </section>
  );
}
