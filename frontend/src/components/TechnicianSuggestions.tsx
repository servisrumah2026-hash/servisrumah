import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";

import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { TechnicianSuggestion } from "@/lib/servis";

/** Top-ranked technicians for a visit (skill · free slot · distance). Clicking a chip picks that technician. */
export function TechnicianSuggestions({ requestId, onPick, limit = 3, compact = false, testId }: { requestId: string; onPick: (technicianId: string) => void; limit?: number; compact?: boolean; testId: string }) {
  const suggestions = useQuery({
    queryKey: ["technician-suggestions", requestId],
    queryFn: () => apiGet<TechnicianSuggestion[]>(`/operator/requests/${requestId}/suggestions`),
    staleTime: 30000,
  });
  const top = (suggestions.data ?? []).filter((item) => item.score > 0).slice(0, limit);
  if (suggestions.isLoading) return <p className="text-xs text-slate-400" data-testid={`${testId}-loading`}>Mencari teknisi terbaik…</p>;
  if (top.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", compact ? "" : "mt-2")} data-testid={testId}>
      <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-violet-700"><Sparkles className="size-3" />Disarankan</span>
      {top.map((item, index) => (
        <button
          key={item.technician_id}
          type="button"
          onClick={() => onPick(item.technician_id)}
          title={item.reasons.join(" · ")}
          className={cn(
            "group flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-95",
            index === 0 ? "border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100" : "border-slate-200 bg-white text-slate-700 hover:border-violet-200 hover:bg-violet-50",
          )}
          data-testid={`${testId}-chip-${item.technician_id}`}
        >
          <span>{item.name.split(" ")[0]}</span>
          <span className="rounded-full bg-white/80 px-1.5 text-[10px] font-bold tabular-nums text-violet-700 ring-1 ring-violet-200">{item.score}</span>
          {!compact && <span className="font-normal text-slate-500">{item.skill_match === "match" ? "ahli" : item.skill_match === "general" ? "umum" : "lain"} · {item.slot_limit - item.slot_taken} slot{item.distance_km !== null ? ` · ${item.distance_km} km` : ""}</span>}
        </button>
      ))}
    </div>
  );
}
