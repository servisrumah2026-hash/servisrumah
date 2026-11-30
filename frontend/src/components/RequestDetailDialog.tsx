import { AssignedTechnicianCard } from "@/components/AssignedTechnicianCard";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin, NotebookPen, UserRound } from "lucide-react";

import { BeforeAfterPhotos } from "@/components/BeforeAfterPhotos";
import { EtaCard } from "@/components/EtaCard";
import { CustomerRescheduleButton, canCustomerReschedule } from "@/components/CustomerReschedule";
import { CustomerCancelButton } from "@/components/CustomerCancel";
import { CUSTOMER_CANCELLABLE } from "@/lib/servis";
import { CustomerPaymentPanel } from "@/components/PaymentPanel";
import { PresenceButton } from "@/components/PresenceButton";
import { ProofButtons } from "@/components/ProofButtons";
import { WarrantyCard } from "@/components/WarrantyCard";
import { RequestTimeline } from "@/components/RequestTimeline";
import { RatingDisplay, ServiceRatingForm } from "@/components/ServiceRating";
import { ShareResultButton } from "@/components/ShareResultButton";
import { StatusBadge } from "@/components/StatusBadge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiGet } from "@/lib/api";
import { TIME_SLOT_LABELS, formatDate, photoUrl, type ServiceRequest } from "@/lib/servis";

export function RequestDetailDialog({ requestId, onClose }: { requestId: string | null; onClose: () => void }) {
  const detail = useQuery({
    queryKey: ["service-request", requestId],
    queryFn: () => apiGet<ServiceRequest>(`/service-requests/${requestId}`),
    enabled: requestId !== null,
    refetchInterval: 15000,
    retry: false,
  });
  const request = detail.isError ? undefined : detail.data;

  return (
    <Dialog open={requestId !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" data-testid="request-detail-dialog">
        <DialogHeader>
          <p className="font-mono text-xs font-bold tracking-wider text-slate-400" data-testid="request-detail-code">
            {request?.request_code ?? "Memuat..."}
          </p>
          <DialogTitle className="font-heading text-xl font-bold" data-testid="request-detail-title">
            {request ? `${request.category_name} · ${request.issue}` : "Detail permintaan"}
          </DialogTitle>
          <DialogDescription data-testid="request-detail-description">
            {detail.isError ? "Detail belum bisa dimuat. Coba lagi sebentar." : "Progres servis diperbarui otomatis."}
          </DialogDescription>
        </DialogHeader>
        {request && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={request.status} testId="request-detail-status" />
              {request.is_free && <span className="rounded-md bg-[#D1FAE5] px-2 py-0.5 text-xs font-bold text-[#065F46]" data-testid="request-detail-free-badge">{request.is_warranty ? "Klaim garansi · gratis" : "Kunjungan ulang gratis"}</span>}
            </div>
            {request.return_visit && (
              <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-sm" data-testid="request-detail-return-visit">
                <p className="font-bold text-[#0F52BA]">Kunjungan ulang gratis dijadwalkan</p>
                <p className="mt-1 text-slate-600">{request.return_visit.request_code} · {formatDate(request.return_visit.preferred_date)} · {TIME_SLOT_LABELS[request.return_visit.time_slot]}{request.return_visit.technician_name ? ` · ${request.return_visit.technician_name}` : ""}</p>
              </div>
            )}
            <CustomerPaymentPanel key={`payment-${request.id}`} request={request} />
            <AssignedTechnicianCard request={request} />
            <EtaCard request={request} />
            {!["completed", "cancelled", "awaiting_payment"].includes(request.status) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4" data-testid="request-detail-presence">
                <p className="text-sm text-slate-700">{request.presence_confirmed_at ? "Teknisi tahu Anda ada di rumah saat kunjungan." : "Pastikan Anda ada di rumah saat kunjungan?"}</p>
                <div className="flex flex-wrap gap-2">
                  <PresenceButton requestId={request.id} confirmed={Boolean(request.presence_confirmed_at)} testId="request-detail-presence-button" />
                  {canCustomerReschedule(request.status) && <CustomerRescheduleButton requestId={request.id} currentDate={request.preferred_date} currentSlot={request.time_slot} testId="request-detail-reschedule-button" />}
                </div>
              </div>
            )}
            {request.status === "cancelled" && request.cancel_reason && (
              <p className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-sm text-rose-800" data-testid="request-detail-cancel-reason">Dibatalkan{request.cancelled_by === "customer" ? " oleh Anda" : ""}: {request.cancel_reason}</p>
            )}
            <div className="grid gap-2.5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              <p className="flex items-center gap-2" data-testid="request-detail-schedule"><CalendarDays className="size-4 text-slate-400" />{formatDate(request.preferred_date)} · {TIME_SLOT_LABELS[request.time_slot]}</p>
              <p className="flex items-start gap-2" data-testid="request-detail-address"><MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" />{request.address}</p>
              <p className="flex items-center gap-2" data-testid="request-detail-technician"><UserRound className="size-4 text-slate-400" />{request.technician_name ?? "Teknisi belum ditetapkan"}</p>
              {request.notes && <p className="flex items-start gap-2" data-testid="request-detail-notes"><NotebookPen className="mt-0.5 size-4 shrink-0 text-slate-400" />{request.notes}</p>}
            </div>
            {CUSTOMER_CANCELLABLE.includes(request.status) && <CustomerCancelButton request={request} />}
            {request.status === "completed" && (
              request.rating ? (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Penilaian Anda</p>
                  <RatingDisplay rating={request.rating} testIdPrefix="request-detail" />
                </div>
              ) : (
                <ServiceRatingForm key={`rating-${request.id}`} request={request} />
              )
            )}
            {request.status === "completed" && <ShareResultButton key={`share-${request.id}`} request={request} />}
            {request.status === "completed" && <ProofButtons requestId={request.id} testIdPrefix="request-detail" />}
            {request.status === "completed" && <WarrantyCard key={`warranty-${request.id}`} request={request} today={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date())} />}
            {request.work_note && (
              <div className="rounded-xl border border-slate-200 bg-white p-4" data-testid="request-detail-work-note">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Catatan pengerjaan</p>
                <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-6 text-slate-800">{request.work_note}</p>
                {request.signature_photo_id && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold text-slate-500">Ditandatangani pelanggan</p>
                    <img src={photoUrl(request.signature_photo_id)} alt="Tanda tangan pelanggan" className="mt-1 h-16 w-auto" data-testid="request-detail-signature" />
                  </div>
                )}
              </div>
            )}
            <BeforeAfterPhotos beforeIds={request.photo_ids} afterIds={request.after_photo_ids} testIdPrefix="request-detail" />
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Progres servis</p>
              <RequestTimeline request={request} testIdPrefix="request-detail" />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
