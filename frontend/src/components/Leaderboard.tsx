import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Medal, Trophy } from "lucide-react";

import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Leaderboard as LeaderboardData } from "@/lib/servis";

const pct = (value: number | null) => (value === null ? "-" : `${Math.round(value * 100)}%`);
const MEDAL = ["text-amber-500", "text-slate-400", "text-orange-700"];

function shiftMonth(month: string, delta: number) {
  const [year, m] = month.split("-").map(Number);
  const date = new Date(year, m - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string) {
  const [year, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date(year, m - 1, 1));
}

/** Monthly ranking for everyone; the top eligible technician is "Teknisi Teladan". */
export function Leaderboard({ myTechnicianId }: { myTechnicianId: string | null }) {
  const [month, setMonth] = useState<string | null>(null);
  const board = useQuery({ queryKey: ["leaderboard", month], queryFn: () => apiGet<LeaderboardData>(`/technician/leaderboard${month ? `?month=${month}` : ""}`) });
  const data = board.data;
  const shown = month ?? data?.month ?? "";
  const champion = data?.entries.find((entry) => entry.is_champion);
  return (
    <section className="space-y-4" data-testid="leaderboard">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-heading text-lg font-bold text-slate-900"><Trophy className="size-5 text-amber-500" />Papan peringkat bulanan</p>
          <p className="text-sm text-slate-500">Skor = rata-rata tingkat selesai dan tepat waktu. Minimal {data?.min_jobs ?? 3} pekerjaan tuntas untuk masuk peringkat.</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          <button type="button" disabled={!shown} onClick={() => setMonth(shiftMonth(shown, -1))} className="rounded-md p-1.5 text-slate-600 transition-[background-color] duration-150 hover:bg-slate-100" aria-label="Bulan sebelumnya" data-testid="leaderboard-prev-month"><ChevronLeft className="size-4" /></button>
          <span className="min-w-32 text-center text-sm font-bold capitalize text-slate-800" data-testid="leaderboard-month">{shown ? monthLabel(shown) : "…"}</span>
          <button type="button" disabled={!data || shown >= data.current_month} onClick={() => setMonth(shiftMonth(shown, 1))} className="rounded-md p-1.5 text-slate-600 transition-[background-color] duration-150 hover:bg-slate-100 disabled:opacity-30" aria-label="Bulan berikutnya" data-testid="leaderboard-next-month"><ChevronRight className="size-4" /></button>
        </div>
      </div>

      {champion ? (
        <div className="relative overflow-hidden rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5 shadow-sm" data-testid="leaderboard-champion">
          <Trophy className="absolute -right-4 -top-4 size-28 text-amber-100" aria-hidden />
          <p className="relative text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Teknisi Teladan {shown && monthLabel(shown)}</p>
          <p className="relative mt-1 font-heading text-2xl font-bold text-slate-950" data-testid="leaderboard-champion-name">{champion.name}{champion.technician_id === myTechnicianId && " (Anda)"}</p>
          <p className="relative text-sm text-slate-600">Skor {champion.score} · selesai {pct(champion.completion_rate)} · tepat waktu {pct(champion.on_time_rate)} · {champion.completed} pekerjaan</p>
        </div>
      ) : data && (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500" data-testid="leaderboard-no-champion">Belum ada teknisi dengan {data.min_jobs} pekerjaan tuntas bulan ini — teknisi teladan belum ditentukan.</p>
      )}

      <ol className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm" data-testid="leaderboard-list">
        {data?.entries.map((entry) => {
          const mine = entry.technician_id === myTechnicianId;
          return (
            <li key={entry.technician_id} className={cn("flex items-center gap-3 px-4 py-3 transition-[background-color] duration-150", mine ? "bg-blue-50" : "hover:bg-slate-50", !entry.eligible && "opacity-70")} data-testid={`leaderboard-row-${entry.technician_id}`}>
              <span className="flex w-8 shrink-0 justify-center font-heading text-lg font-bold tabular-nums text-slate-400" data-testid={`leaderboard-rank-${entry.technician_id}`}>
                {entry.eligible && entry.rank <= 3 ? <Medal className={cn("size-6", MEDAL[entry.rank - 1])} aria-label={`Peringkat ${entry.rank}`} /> : entry.eligible ? entry.rank : "–"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-900">
                  {entry.name}
                  {mine && <span className="ml-1.5 rounded bg-[#0F52BA] px-1.5 py-0.5 text-[10px] font-bold text-white">Anda</span>}
                  {entry.is_champion && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800" data-testid={`leaderboard-badge-${entry.technician_id}`}>Teladan</span>}
                </p>
                <p className="truncate text-xs text-slate-500">{entry.specialty} · {entry.completed} selesai dari {entry.closed} tuntas{entry.avg_rating !== null && ` · ★ ${entry.avg_rating.toLocaleString("id-ID")}`}</p>
              </div>
              <div className="hidden w-40 shrink-0 gap-3 text-right text-xs sm:flex">
                <p className="flex-1"><span className="block text-slate-400">Selesai</span><span className="font-bold tabular-nums">{pct(entry.completion_rate)}</span></p>
                <p className="flex-1"><span className="block text-slate-400">Tepat waktu</span><span className="font-bold tabular-nums">{pct(entry.on_time_rate)}</span></p>
              </div>
              <div className="w-16 shrink-0 text-right">
                {entry.score !== null ? <p className="font-heading text-xl font-bold tabular-nums text-[#0F52BA]" data-testid={`leaderboard-score-${entry.technician_id}`}>{entry.score}</p> : <p className="text-[11px] leading-tight text-slate-400" data-testid={`leaderboard-score-${entry.technician_id}`}>Kurang {data.min_jobs - entry.closed} lagi</p>}
              </div>
            </li>
          );
        })}
        {data && data.entries.length === 0 && <li className="p-4 text-sm text-slate-500">Belum ada teknisi.</li>}
        {board.isError && <li className="p-4 text-sm text-red-700" data-testid="leaderboard-error">Peringkat belum bisa dimuat.</li>}
      </ol>
    </section>
  );
}
