import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AtSign, Gauge, LockOpen, History, KeyRound, Pencil, Trash2, UserCheck, UserPlus, UserX, type LucideIcon } from "lucide-react";

import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ACCOUNT_ACTION_LABELS, formatDateTime, type AccountAction, type AccountEvent, type TechnicianAccount } from "@/lib/servis";

const ACTION_STYLE: Record<AccountAction, { icon: LucideIcon; tone: string }> = {
  created: { icon: UserPlus, tone: "bg-blue-50 text-[#0F52BA]" },
  reset_password: { icon: KeyRound, tone: "bg-amber-50 text-amber-700" },
  deactivated: { icon: UserX, tone: "bg-[#FEE2E2] text-[#991B1B]" },
  activated: { icon: UserCheck, tone: "bg-[#D1FAE5] text-[#065F46]" },
  password_changed: { icon: KeyRound, tone: "bg-slate-100 text-slate-600" },
  capacity_changed: { icon: Gauge, tone: "bg-blue-50 text-[#0F52BA]" },
  unlocked: { icon: LockOpen, tone: "bg-[#D1FAE5] text-[#065F46]" },
  email_changed: { icon: AtSign, tone: "bg-blue-50 text-[#0F52BA]" },
  profile_changed: { icon: Pencil, tone: "bg-blue-50 text-[#0F52BA]" },
  deleted: { icon: Trash2, tone: "bg-red-50 text-red-700" },
};

/** Operator audit trail for technician logins. */
export function AccountHistory({ accounts }: { accounts: TechnicianAccount[] }) {
  const [techId, setTechId] = useState("");
  const events = useQuery({
    queryKey: ["operator-account-events", techId],
    queryFn: () => apiGet<AccountEvent[]>(`/operator/accounts/events${techId ? `?technician_id=${encodeURIComponent(techId)}` : ""}`),
    refetchInterval: 30000,
  });
  const list = events.isError ? [] : events.data ?? [];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="account-history">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><History className="size-4 text-slate-400" />Riwayat akun</p>
        <select value={techId} onChange={(event) => setTechId(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="account-history-filter">
          <option value="">Semua teknisi</option>
          {accounts.map((account) => <option key={account.technician_id} value={account.technician_id}>{account.name}</option>)}
        </select>
      </div>
      <ol className="mt-4 space-y-2" data-testid="account-history-list">
        {list.map((event) => {
          const style = ACTION_STYLE[event.action];
          const Icon = style.icon;
          return (
            <li key={event.id} className="flex items-start gap-3 rounded-lg border border-slate-100 px-3 py-2.5" data-testid={`account-history-item-${event.id}`}>
              <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", style.tone)}><Icon className="size-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-800">
                  <span className="font-bold" data-testid={`account-history-action-${event.id}`}>{ACCOUNT_ACTION_LABELS[event.action]}</span> · {event.technician_name}
                </p>
                <p className="text-xs text-slate-500" data-testid={`account-history-meta-${event.id}`}>
                  oleh {event.actor_name} · {formatDateTime(event.at)}{event.detail ? ` · ${event.detail}` : ""}
                </p>
              </div>
            </li>
          );
        })}
        {list.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-400" data-testid="account-history-empty">
            {events.isLoading ? "Memuat riwayat..." : events.isError ? "Riwayat belum bisa dimuat" : "Belum ada aktivitas tercatat"}
          </p>
        )}
      </ol>
    </section>
  );
}
