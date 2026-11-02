import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { apiGet, apiPost } from "@/lib/api";
import { CustomerRescheduleButton, canCustomerReschedule } from "@/components/CustomerReschedule";
import { PayButton } from "@/components/PaymentPanel";
import { PresenceButton } from "@/components/PresenceButton";
import { cn } from "@/lib/utils";
import { hasUnpaidBalance, receiptPdfUrl, proofPdfUrl, STATUS_STYLES, formatDateTime, type MarkAllReadResult, type ServiceNotification , type ServiceRequest } from "@/lib/servis";

interface NotificationCenterProps {
  requestIds: string[];
  onOpenRequest: (requestId: string) => void;
  requests?: ServiceRequest[];
}

export function NotificationCenter({ requestIds, onOpenRequest, requests = [] }: NotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const idsKey = requestIds.join(",");
  const notifications = useQuery({
    queryKey: ["notifications", idsKey],
    queryFn: () => apiGet<ServiceNotification[]>(`/notifications?request_ids=${encodeURIComponent(idsKey)}`),
    enabled: requestIds.length > 0,
    refetchInterval: 15000,
    retry: false,
  });
  const items = notifications.isError ? [] : notifications.data ?? [];
  const unread = items.filter((item) => !item.read).length;

  const markRead = useMutation({
    mutationFn: (id: string) => apiPost<ServiceNotification>(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const markAll = useMutation({
    mutationFn: () => apiPost<MarkAllReadResult>("/notifications/read-all", { request_ids: requestIds }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const openNotification = (item: ServiceNotification) => {
    if (!item.read) markRead.mutate(item.id);
    setOpen(false);
    onOpenRequest(item.request_id);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        onClick={() => setOpen(true)}
        className="relative rounded-xl"
        aria-label="Buka notifikasi"
        data-testid="notification-bell-button"
      >
        <Bell className="size-[18px]" />
        {unread > 0 && (
          <span
            className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D97706] px-1 text-[10px] font-bold text-white ring-2 ring-white"
            data-testid="notification-unread-count"
          >
            {unread}
          </span>
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md" data-testid="notification-sheet">
          <SheetHeader className="border-b border-slate-100 px-5 py-5">
            <SheetTitle className="font-heading text-lg font-bold" data-testid="notification-sheet-title">Notifikasi</SheetTitle>
            <SheetDescription data-testid="notification-sheet-description">
              Pembaruan status dari permintaan servis Anda.
            </SheetDescription>
            {unread > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-2 w-fit px-0 text-[#0F52BA] hover:bg-transparent hover:text-[#0B3C88]"
                onClick={() => markAll.mutate()}
                disabled={markAll.isPending}
                data-testid="notification-mark-all-read-button"
              >
                <CheckCheck className="size-4" /> Tandai semua sudah dibaca
              </Button>
            )}
          </SheetHeader>
          <div className="flex-1 overflow-y-auto" data-testid="notification-list">
            {items.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center" data-testid="notification-empty-state">
                <span className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <BellOff className="size-5" />
                </span>
                <p className="mt-4 font-heading font-bold text-slate-800">Belum ada notifikasi</p>
                <p className="mt-1 text-sm text-slate-500">Kabar dari teknisi akan muncul di sini.</p>
              </div>
            ) : (
              items.map((item) => (
                <div key={item.id} className="border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => openNotification(item)}
                  className={cn(
                    "flex w-full gap-3 px-5 py-4 text-left transition-colors duration-150 hover:bg-slate-50",
                    !item.read && "bg-blue-50/50",
                  )}
                  data-testid={`notification-item-${item.id}`}
                >
                  <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", item.read ? "bg-transparent" : "bg-[#0F52BA]")} data-testid={`notification-unread-dot-${item.id}`} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900" data-testid={`notification-title-${item.id}`}>{item.title}</span>
                      <span className="shrink-0 text-[11px] text-slate-400">{formatDateTime(item.created_at)}</span>
                    </span>
                    <span className="mt-1 block text-sm leading-5 text-slate-600" data-testid={`notification-message-${item.id}`}>{item.message}</span>
                    {item.status === "completed" && item.kind === "status" && (
                      <a href={proofPdfUrl(item.request_id, true)} download onClick={(event) => event.stopPropagation()} className="mt-1.5 flex w-fit items-center gap-1 text-xs font-bold text-[#0F52BA] hover:underline" data-testid={`notification-proof-link-${item.id}`}>
                        Unduh bukti servis (PDF)
                      </a>
                    )}
                    {item.kind === "promo" && item.promo_code && (
                      <a href={`/?promo=${encodeURIComponent(item.promo_code)}`} onClick={(event) => event.stopPropagation()} className="mt-1.5 flex w-fit items-center gap-1.5 rounded-lg border border-dashed border-emerald-400 bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100" data-testid={`notification-promo-link-${item.id}`}>
                        <span className="font-mono">{item.promo_code}</span> · Pakai sekarang
                      </a>
                    )}
                    {item.kind === "receipt" && item.payment_kind && (
                      <a href={receiptPdfUrl(item.request_id, item.payment_kind)} download onClick={(event) => event.stopPropagation()} className="mt-1.5 flex w-fit items-center gap-1 text-xs font-bold text-[#059669] hover:underline" data-testid={`notification-receipt-link-${item.id}`}>
                        Unduh kuitansi (PDF)
                      </a>
                    )}
                    <span className={cn("mt-2 inline-block rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold", STATUS_STYLES[item.status])}>
                      {item.request_code}
                    </span>
                  </span>
                </button>
                {item.kind === "payment_reminder" && (() => {
                  const related = requests.find((request) => request.id === item.request_id);
                  if (!related || !hasUnpaidBalance(related) || !related.payment?.balance_due) return null;
                  return (
                    <div className={cn("px-5 pb-4 pl-[2.6rem]", !item.read && "bg-blue-50/50")}>
                      <PayButton requestId={related.id} kind="balance" amount={related.payment.balance_due} testId={`notification-pay-balance-button-${item.id}`} className="h-9 bg-[#059669] text-xs hover:bg-[#047857]" />
                    </div>
                  );
                })()}
                {item.kind === "reminder" && (() => {
                  const related = requests.find((request) => request.id === item.request_id);
                  if (related && ["completed", "cancelled"].includes(related.status)) return null;
                  return (
                    <div className={cn("flex flex-wrap gap-2 px-5 pb-4 pl-[2.6rem]", !item.read && "bg-blue-50/50")}>
                      <PresenceButton requestId={item.request_id} confirmed={Boolean(related?.presence_confirmed_at)} testId={`notification-presence-button-${item.id}`} />
                      {related && canCustomerReschedule(related.status) && !related.presence_confirmed_at && (
                        <CustomerRescheduleButton requestId={related.id} currentDate={related.preferred_date} currentSlot={related.time_slot} testId={`notification-reschedule-button-${item.id}`} />
                      )}
                    </div>
                  );
                })()}
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
