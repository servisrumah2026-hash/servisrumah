import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, LockKeyhole, LockOpen } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatDateTime, type StaffAlert, type StaffAlertList } from "@/lib/servis";

/** Header bell for operators and super admins: locked-account alerts with a one-tap unlock. */
export function StaffAlertsBell({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const queryClient = useQueryClient();
  const alerts = useQuery({ queryKey: ["staff-alerts"], queryFn: () => apiGet<StaffAlertList>("/staff-alerts"), refetchInterval: 20000 });
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!alerts.data) return;
    const fresh = alerts.data.alerts.filter((alert) => !alert.read && seen.current !== null && !seen.current.has(alert.id));
    fresh.forEach((alert) => toast.warning(alert.title, { description: alert.message }));
    seen.current = new Set(alerts.data.alerts.map((alert) => alert.id));
  }, [alerts.data]);
  const readAll = useMutation({
    mutationFn: () => apiPost<StaffAlertList>("/staff-alerts/read-all"),
    onSuccess: (data) => queryClient.setQueryData(["staff-alerts"], data),
  });
  const unlock = useMutation({
    mutationFn: (alert: StaffAlert) => alert.role === "technician"
      ? apiPost(`/operator/accounts/technicians/${alert.technician_id}/unlock`)
      : apiPost(`/superadmin/operators/${alert.user_id}/unlock`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["operator-accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["superadmin-operators"] });
      void queryClient.invalidateQueries({ queryKey: ["operator-account-events"] });
      toast.success("Kunci login dibuka", { description: "Akun bisa langsung masuk lagi." });
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Kunci gagal dibuka")),
  });
  const unread = alerts.data?.unread ?? 0;
  const list = alerts.data?.alerts ?? [];
  return (
    <Popover onOpenChange={(open) => { if (!open && unread > 0) readAll.mutate(); }}>
      <PopoverTrigger className="relative flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition-[color,box-shadow] duration-150 hover:text-[#0F52BA] hover:shadow-md" aria-label="Peringatan staf" data-testid="staff-alerts-bell">
        <Bell className="size-4" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white ring-2 ring-white" data-testid="staff-alerts-unread-count">{unread}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0" data-testid="staff-alerts-panel">
        <p className="border-b border-slate-100 px-4 py-3 font-heading text-sm font-bold text-slate-900">Peringatan keamanan</p>
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
          {list.map((alert) => {
            const canUnlock = alert.still_locked && (alert.role === "technician" ? Boolean(alert.technician_id) : isSuperAdmin);
            return (
              <li key={alert.id} className={cn("flex gap-3 px-4 py-3 text-sm", !alert.read && "bg-amber-50/60")} data-testid={`staff-alert-${alert.id}`}>
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700"><LockKeyhole className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{alert.title}</p>
                  <p className="text-xs leading-5 text-slate-600">{alert.message}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">{formatDateTime(alert.created_at)}</span>
                    {!alert.still_locked && <span className="text-[11px] font-semibold text-emerald-700" data-testid={`staff-alert-resolved-${alert.id}`}>Sudah terbuka</span>}
                    {canUnlock && <Button type="button" size="sm" disabled={unlock.isPending} onClick={() => unlock.mutate(alert)} className="h-7 bg-amber-600 text-white hover:bg-amber-700" data-testid={`staff-alert-unlock-${alert.id}`}><LockOpen className="size-3.5" />Buka kunci</Button>}
                  </div>
                </div>
              </li>
            );
          })}
          {list.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-400" data-testid="staff-alerts-empty">Belum ada peringatan.</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
