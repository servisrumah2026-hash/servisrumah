import { useEffect, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  ImageIcon,
  Inbox,
  LogOut,
  Mail,
  MapPin,
  NotebookPen,
  Phone,
  Landmark,
  ShieldCheck,
  Trophy,
  MapPinned,
  RefreshCw,
  Route,
  UsersRound,
  UserRoundSearch,
  Search,
  UserRound,
  Wrench,
  X,
  XCircle,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";

import { AccountsPanel } from "@/components/AccountsPanel";
import { AccountMenu } from "@/components/AccountMenu";
import { StaffAccessCard } from "@/components/StaffAccessCard";
import { staffLoginPath } from "@/lib/staffLogin";
import { endSession } from "@/lib/session";
import { AfterPhotosManager } from "@/components/AfterPhotosManager";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";
import { ComplaintFollowUpCard } from "@/components/ComplaintFollowUpCard";
import { DailyRecap } from "@/components/DailyRecap";
import { DailyRoute } from "@/components/DailyRoute";
import { LiveMap } from "@/components/LiveMap";
import { Leaderboard } from "@/components/Leaderboard";
import { LeavePanel } from "@/components/LeavePanel";
import { BusinessProfileCard, MonthlyReportCard } from "@/components/OperatorSettings";
import { WhatsAppAutomationCard } from "@/components/WhatsAppAutomation";
import { ManualWhatsAppButton } from "@/components/ManualWhatsApp";
import { ProofButtons } from "@/components/ProofButtons";
import { SlotWarning } from "@/components/SlotWarning";
import { QuickAssign } from "@/components/QuickAssign";
import { TechnicianSuggestions } from "@/components/TechnicianSuggestions";
import { TechnicianPerformanceCard } from "@/components/TechnicianPerformanceCard";
import { BulkAssignBar } from "@/components/BulkAssignBar";
import { RouteToCustomerButton, StaffPaymentCard } from "@/components/StaffPaymentCard";
import { FinancePanel, OperatorsPanel } from "@/components/SuperAdminPanels";
import { TutorialVideoAdminCard } from "@/components/TutorialVideoAdmin";
import { AdsAdminCard } from "@/components/AdsAdmin";
import { WarrantyClaimAdmin } from "@/components/WarrantyClaimAdmin";
import { LocationSharer } from "@/components/LocationSharer";
import { EMPTY_SIGNATURE, SignaturePad, resolveSignature, signatureReady, type SignatureValue } from "@/components/SignaturePad";
import { RequestTimeline } from "@/components/RequestTimeline";
import { RatingsRecap } from "@/components/RatingsRecap";
import { RatingDisplay, RatingReplyForm, StarRow } from "@/components/ServiceRating";
import { StaffAlertsBell } from "@/components/StaffAlertsBell";
import { CustomerEmailCard } from "@/components/CustomerEmailCard";
import { OwnerReportCard } from "@/components/OwnerReportCard";
import { InstallStaffApp } from "@/components/InstallStaffApp";
import { PushNotificationsCard } from "@/components/PushNotificationsCard";
import { AssessorWorkspace } from "@/components/AssessorWorkspace";
import { TechnicianWelcome } from "@/components/TechnicianWelcome";
import { ApplicationsPanel } from "@/components/ApplicationsPanel";
import { UnconfirmedVisitsCard } from "@/components/UnconfirmedVisitsCard";
import { ReplyTemplatesEditor } from "@/components/ReplyTemplatesEditor";
import { TechnicianCalendar } from "@/components/TechnicianCalendar";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { ApiError, apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  CLOSED_STATUSES,
  STATUS_LABELS,
  TIME_SLOT_LABELS,
  formatDate,
  formatDateTime,
  formatReceived,
  timeAgo,
  isAdminRole,
  photoUrl,
  type DashboardSummary,
  type RequestStatus,
  type ServiceRequest,
  type StatusUpdate,
  type Technician,
  type TechnicianUser,
  formatRupiah,
  WA_EVENT_LABELS,
} from "@/lib/servis";

type QueueFilter = "all" | RequestStatus;

const FILTERS: { value: QueueFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "awaiting_payment", label: "Menunggu bayar" },
  { value: "pending", label: "Baru" },
  { value: "accepted", label: "Dikonfirmasi" },
  { value: "assigned", label: "Ditugaskan" },
  { value: "on_the_way", label: "Dalam perjalanan" },
  { value: "in_progress", label: "Dikerjakan" },
  { value: "completed", label: "Selesai" },
  { value: "cancelled", label: "Dibatalkan" },
];

// Field statuses an operator can set by hand; "pending" is the creation state only.
const MANUAL_STATUSES: RequestStatus[] = ["accepted", "on_the_way", "in_progress", "completed", "cancelled"];
// Field technicians may only move their own job forward on site.
const FIELD_STATUSES: RequestStatus[] = ["on_the_way", "in_progress", "completed"];

const NEXT_STEP: Partial<Record<RequestStatus, { status: RequestStatus; label: string }>> = {
  assigned: { status: "on_the_way", label: "Tandai teknisi berangkat" },
  on_the_way: { status: "in_progress", label: "Mulai pengerjaan" },
  in_progress: { status: "completed", label: "Selesaikan servis" },
};

/** Order-received stamp on queue cards; orders under 30 minutes old are highlighted for fast response. */
function ReceivedAt({ value, testId }: { value: string; testId: string }) {
  const fresh = Date.now() - new Date(value).getTime() < 30 * 60_000;
  return (
    <p className={cn("mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold", fresh ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700")} data-testid={testId}>
      <Clock3 className="size-3" />Masuk {formatReceived(value)}<span className={fresh ? "text-blue-100" : "font-normal text-slate-500"}>· {timeAgo(value)}</span>
    </p>
  );
}

type QueueSort = "action" | "schedule" | "newest" | "oldest";
const QUEUE_SORT_KEY = "servisrumah.queue-sort-v2"; // v2: default changed to newest-first
const QUEUE_SORTS: QueueSort[] = ["action", "schedule", "newest", "oldest"];
const BULK_STATUSES: RequestStatus[] = ["pending", "accepted", "assigned"];
const PAGE_SIZE = 20;
// Lower = needs the operator first: new/unassigned work, then today's field work, then closed.
const ATTENTION_RANK: Partial<Record<RequestStatus, number>> = { pending: 0, accepted: 1, awaiting_payment: 2, assigned: 3, on_the_way: 3, in_progress: 3, completed: 5, cancelled: 6 };
const ATTENTION_DOT: Partial<Record<RequestStatus, string>> = { pending: "bg-amber-500", accepted: "bg-[#0F52BA]", awaiting_payment: "bg-orange-400", assigned: "bg-sky-500", on_the_way: "bg-teal-500", in_progress: "bg-indigo-500", completed: "bg-emerald-500", cancelled: "bg-red-400" };
const SLOT_RANK = { pagi: 0, siang: 1, sore: 2 } as const;

function sortQueue(list: ServiceRequest[], sort: QueueSort): ServiceRequest[] {
  const bySchedule = (a: ServiceRequest, b: ServiceRequest) => a.preferred_date.localeCompare(b.preferred_date) || SLOT_RANK[a.time_slot] - SLOT_RANK[b.time_slot];
  const copy = [...list];
  if (sort === "newest") return copy.sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (sort === "oldest") return copy.sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (sort === "schedule") return copy.sort(bySchedule);
  const complaint = (r: ServiceRequest) => (r.rating && r.rating.stars <= 2 && !r.complaint_followup ? -1 : 0);
  return copy.sort((a, b) => complaint(a) - complaint(b) || (ATTENTION_RANK[a.status] ?? 4) - (ATTENTION_RANK[b.status] ?? 4) || bySchedule(a, b));
}

function useInvalidateQueue() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["technician-requests"] });
    queryClient.invalidateQueries({ queryKey: ["technician-summary"] });
    queryClient.invalidateQueries({ queryKey: ["technician-request"] });
    queryClient.invalidateQueries({ queryKey: ["technician-calendar"] });
    queryClient.invalidateQueries({ queryKey: ["technician-ratings"] });
  };
}

function SummaryCard({ label, value, icon: Icon, tone, testId }: { label: string; value: number | undefined; icon: typeof Inbox; tone: string; testId: string }) {
  return (
    <Card className="border-slate-200 shadow-sm" data-testid={testId}>
      <CardContent className="flex items-center gap-4 p-4 sm:p-5">
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", tone)}><Icon className="size-5" /></span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
          <p className="font-heading text-2xl font-bold text-slate-950" data-testid={`${testId}-value`}>{value ?? "–"}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function RequestDetailPanel({ requestId, technicians, isOperator }: { requestId: string; technicians: Technician[]; isOperator: boolean }) {
  const invalidate = useInvalidateQueue();
  const queryClient = useQueryClient();
  const queryClientSet = (updated: ServiceRequest) => queryClient.setQueryData(["technician-request", requestId], updated);
  const detail = useQuery({
    queryKey: ["technician-request", requestId],
    queryFn: () => apiGet<ServiceRequest>(`/technician/requests/${requestId}`),
    retry: false,
  });
  const request = detail.isError ? undefined : detail.data;
  const [assignee, setAssignee] = useState("");
  const [manualStatus, setManualStatus] = useState<RequestStatus | "">("");
  const [workNote, setWorkNote] = useState("");
  const [signature, setSignature] = useState<SignatureValue>(EMPTY_SIGNATURE);

  const onSuccess = (message: string) => (updated: ServiceRequest) => {
    invalidate();
    toast.success(`${message} · notifikasi terkirim ke pelanggan`, { description: `${updated.request_code} → ${STATUS_LABELS[updated.status]}` });
  };
  const onError = (error: unknown) => toast.error(apiErrorMessage(error, "Aksi gagal. Coba lagi."));

  const accept = useMutation({
    mutationFn: () => apiPost<ServiceRequest>(`/technician/requests/${requestId}/accept`),
    onSuccess: onSuccess("Permintaan diterima"),
    onError,
  });
  const assign = useMutation({
    mutationFn: (technicianId: string) => apiPost<ServiceRequest>(`/technician/requests/${requestId}/assign`, { technician_id: technicianId }),
    onSuccess: onSuccess("Teknisi ditetapkan"),
    onError,
  });
  const changeStatus = useMutation({
    mutationFn: async (status: RequestStatus) => {
      const payload: StatusUpdate = status === "completed" ? { status, work_note: workNote.trim(), ...(await resolveSignature(signature)) } : { status };
      return apiPost<ServiceRequest>(`/technician/requests/${requestId}/status`, payload);
    },
    onSuccess: (updated) => {
      setManualStatus("");
      setWorkNote("");
      setSignature(EMPTY_SIGNATURE);
      onSuccess("Status diperbarui")(updated);
    },
    onError,
  });
  const busy = accept.isPending || assign.isPending || changeStatus.isPending;

  if (!request) {
    return (
      <Card className="border-slate-200" data-testid="technician-detail-panel">
        <CardContent className="px-6 py-16 text-center text-sm text-slate-500" data-testid="technician-detail-loading">
          {detail.isError ? "Detail belum bisa dimuat." : "Memuat detail..."}
        </CardContent>
      </Card>
    );
  }

  const closed = CLOSED_STATUSES.includes(request.status);
  const next = NEXT_STEP[request.status];
  const completing = next?.status === "completed" || manualStatus === "completed";
  // Field technicians must say what they fixed; operators may close without a note.
  const noteMissing = completing && !isOperator && (workNote.trim().length < 3 || !signatureReady(signature, true));

  return (
    <Card className="animate-reveal-up border-slate-200 shadow-[0_24px_60px_-36px_rgba(15,23,42,0.4)]" data-testid="technician-detail-panel">
      <CardContent className="space-y-6 p-5 sm:p-6">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold tracking-wider text-slate-400" data-testid="technician-detail-code">{request.request_code}</p>
            <h2 className="mt-1 break-words font-heading text-xl font-bold text-slate-950" data-testid="technician-detail-title">{request.category_name} · {request.issue}</h2>
            <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-sm font-semibold text-slate-700" data-testid="technician-detail-created"><Clock3 className="size-4 text-[#0F52BA]" />Masuk {formatReceived(request.created_at)} <span className="font-normal text-slate-500">({timeAgo(request.created_at)})</span></p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <StatusBadge status={request.status} testId="technician-detail-status" />
            {request.presence_confirmed_at && <span className="rounded-md bg-[#D1FAE5] px-2 py-0.5 text-[11px] font-bold text-[#065F46]" data-testid="technician-detail-presence">Pelanggan ada di rumah</span>}
          </div>
        </div>

        <div className="grid gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-700 sm:grid-cols-2">
          <p className="flex items-center gap-2" data-testid="technician-detail-customer"><UserRound className="size-4 text-slate-400" />{request.customer_name}</p>
          <a href={`tel:${request.phone}`} className="flex items-center gap-2 font-semibold text-[#0F52BA] hover:underline" data-testid="technician-detail-phone"><Phone className="size-4" />{request.phone}</a>
          {request.email && <a href={`mailto:${request.email}`} className="flex min-w-0 items-center gap-2 break-all font-semibold text-[#0F52BA] hover:underline sm:col-span-2" data-testid="technician-detail-email"><Mail className="size-4 shrink-0" />{request.email}</a>}
          <p className="flex items-center gap-2 sm:col-span-2" data-testid="technician-detail-schedule"><CalendarDays className="size-4 text-slate-400" />{formatDate(request.preferred_date)} · {TIME_SLOT_LABELS[request.time_slot]}</p>
          <p className="flex min-w-0 items-start gap-2 break-words sm:col-span-2" data-testid="technician-detail-address"><MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" />{request.address}</p>
          {request.notes && <p className="flex items-start gap-2 sm:col-span-2" data-testid="technician-detail-notes"><NotebookPen className="mt-0.5 size-4 shrink-0 text-slate-400" />{request.notes}</p>}
        </div>

        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500"><ImageIcon className="size-3.5" />Foto sebelum (kerusakan)</p>
          {request.photo_ids.length > 0 ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" data-testid="technician-detail-photos">
              {request.photo_ids.map((id, index) => (
                <a key={id} href={photoUrl(id)} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-lg border border-slate-200" data-testid={`technician-detail-photo-${index}`}>
                  <img src={photoUrl(id)} alt={`Foto kerusakan ${index + 1}`} className="size-full object-cover transition-transform duration-300 hover:scale-105" />
                </a>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400" data-testid="technician-detail-no-photos">Pelanggan tidak melampirkan foto.</p>
          )}
        </div>

        {!closed && <div className="flex flex-wrap items-center gap-2" data-testid="technician-detail-route"><RouteToCustomerButton request={request} testId="technician-route-to-customer-button" />{request.customer_location ? <span className="text-xs text-slate-500">Pelanggan membagikan lokasi GPS (±{request.customer_location.accuracy ?? "?"} m)</span> : <span className="text-xs text-slate-500">Lokasi GPS tidak dibagikan — rute memakai alamat.</span>}</div>}
        <div className="flex flex-wrap items-center gap-2" data-testid="technician-detail-wa-actions"><ManualWhatsAppButton request={request} onSent={invalidate} /></div>
        {request.wa_log.length > 0 && (
          <div className="rounded-xl border border-slate-200 px-4 py-3 text-xs" data-testid="technician-detail-wa-log">
            <p className="mb-1 font-bold uppercase tracking-[0.16em] text-slate-500">Kabar WhatsApp</p>
            {request.wa_log.map((entry, index) => (
              <p key={index} className={entry.status === "sent" ? "text-emerald-700" : entry.status === "failed" ? "text-red-700" : "text-slate-500"} data-testid={`technician-wa-log-${index}`}>
                {WA_EVENT_LABELS[entry.kind] ?? entry.kind} · {{ sent: "terkirim", failed: "gagal", skipped: "tidak dikirim", received: "diterima" }[entry.status]}{entry.detail ? ` (${entry.detail})` : ""} · {formatDateTime(entry.at)}
              </p>
            ))}
            {!request.whatsapp_opt_in && <p className="text-slate-500">Pelanggan tidak memilih kabar WhatsApp.</p>}
          </div>
        )}
        <StaffPaymentCard key={`pay-${request.id}-${request.payment?.estimate?.sent_at ?? "none"}`} request={request} onUpdated={(updated) => { invalidate(); queryClientSet(updated); }} />

        {request.work_note && (
          <div className="rounded-xl border border-slate-200 p-4" data-testid="technician-detail-work-note">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Catatan pengerjaan</p>
            <p className="mt-1.5 whitespace-pre-line break-words text-sm text-slate-800">{request.work_note}</p>
            {request.signature_photo_id && <img src={photoUrl(request.signature_photo_id)} alt="Tanda tangan pelanggan" className="mt-3 h-14 w-auto border-t border-slate-100 pt-2" data-testid="technician-detail-signature" />}
            {request.signature_skip_reason && <p className="mt-2 text-xs text-amber-700" data-testid="technician-detail-signature-skipped">Tanpa tanda tangan: {request.signature_skip_reason}</p>}
          </div>
        )}

        {request.status === "completed" && <ProofButtons requestId={request.id} testIdPrefix="technician-detail" />}
        {isOperator && <CustomerEmailCard request={request} />}
        {isOperator && request.warranty_claim && <WarrantyClaimAdmin key={request.warranty_claim.request_id} claim={request.warranty_claim} technicians={technicians} originalTechnicianId={request.technician_id} />}

        {request.status !== "cancelled" && <AfterPhotosManager request={request} />}

        {request.status === "completed" && (
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Penilaian pelanggan</p>
            {request.rating ? <><RatingDisplay rating={request.rating} testIdPrefix="technician-detail" />{isOperator && <RatingReplyForm key={`${request.id}-${request.rating.reply ?? ""}`} request={request} />}</> : <p className="text-sm text-slate-400" data-testid="technician-detail-no-rating">Pelanggan belum memberi penilaian.</p>}
            {isOperator && request.rating && request.rating.stars <= 2 && <div className="mt-3"><ComplaintFollowUpCard key={request.id} request={request} technicians={technicians} /></div>}
          </div>
        )}

        <div className="space-y-4 rounded-xl border border-slate-200 p-4" data-testid="technician-actions">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Tindakan</p>
          {closed ? (
            <p className="text-sm text-slate-500" data-testid="technician-actions-closed">Permintaan sudah ditutup — tidak ada tindakan lanjutan.</p>
          ) : (
            <>
              {isOperator && request.status === "pending" && (
                <Button type="button" onClick={() => accept.mutate()} disabled={busy} className="h-10 w-full bg-[#059669] hover:bg-[#047857]" data-testid="technician-accept-button">
                  <CheckCircle2 className="size-4" /> Terima permintaan
                </Button>
              )}
              {isOperator ? (
              <div>
                <label htmlFor="assignee-select" className="text-sm font-semibold text-slate-700">Teknisi bertugas</label>
                <p className="text-xs text-slate-500" data-testid="technician-current-assignee">Saat ini: {request.technician_name ?? "belum ada"}</p>
                <div className="mt-2 flex gap-2">
                  <select id="assignee-select" value={assignee} onChange={(event) => setAssignee(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="technician-assignee-select">
                    <option value="">Pilih teknisi...</option>
                    {technicians.filter((technician) => technician.active).map((technician) => <option key={technician.id} value={technician.id}>{technician.name} · {technician.specialty}</option>)}
                  </select>
                  <Button type="button" onClick={() => assign.mutate(assignee)} disabled={!assignee || busy} className="h-10 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="technician-assign-button">Tetapkan</Button>
                </div>
                {!closed && request.status !== "awaiting_payment" && <TechnicianSuggestions requestId={request.id} onPick={setAssignee} testId="technician-assign-suggestions" />}
                {assignee && assignee !== request.technician_id && <div className="mt-2"><SlotWarning technicianId={assignee} date={request.preferred_date} slot={request.time_slot} excludeId={request.id} testId="technician-assign-slot-warning" /></div>}
              </div>
              ) : (
                <p className="text-xs text-slate-500" data-testid="technician-field-hint">Penugasan dan jadwal diatur operator. Anda dapat memperbarui progres pekerjaan dan foto hasil.</p>
              )}
              {completing && (
                <div>
                  <label htmlFor="work-note" className="text-sm font-semibold text-slate-700">Catatan pengerjaan {isOperator ? <span className="font-normal text-slate-400">(opsional)</span> : <span className="text-red-600">*</span>}</label>
                  <Textarea id="work-note" value={workNote} onChange={(event) => setWorkNote(event.target.value.slice(0, 1000))} placeholder="Contoh: Ganti kapasitor kipas & isi freon. Unit sudah dingin." className="mt-2 min-h-20" data-testid="technician-work-note-textarea" />
                  <p className="mt-1 text-xs text-slate-500">Pelanggan melihat catatan ini bersama foto hasil.</p>
                  {!isOperator && <div className="mt-4"><SignaturePad value={signature} onChange={setSignature} testIdPrefix="technician-complete" /></div>}
                </div>
              )}
              {next && (
                <Button type="button" onClick={() => changeStatus.mutate(next.status)} disabled={busy || (next.status === "completed" && noteMissing)} className="h-10 w-full bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="technician-next-status-button">
                  {next.label}
                </Button>
              )}
              <div>
                <label htmlFor="manual-status-select" className="text-sm font-semibold text-slate-700">Ubah status manual</label>
                <div className="mt-2 flex gap-2">
                  <select id="manual-status-select" value={manualStatus} onChange={(event) => setManualStatus(event.target.value as RequestStatus | "")} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="technician-status-select">
                    <option value="">Pilih status...</option>
                    {(isOperator ? MANUAL_STATUSES : FIELD_STATUSES).filter((status) => status !== request.status).map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
                  </select>
                  <Button type="button" variant="outline" onClick={() => manualStatus && changeStatus.mutate(manualStatus)} disabled={!manualStatus || busy || (manualStatus === "completed" && noteMissing)} className="h-10" data-testid="technician-status-update-button">Perbarui</Button>
                </div>
              </div>
            </>
          )}
        </div>

        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Garis waktu</p>
          <RequestTimeline request={request} testIdPrefix="technician-detail" />
        </div>
      </CardContent>
    </Card>
  );
}

type QueuePeriod = "all" | "today" | "yesterday" | "week" | "month" | "range";
const QUEUE_PERIODS: { value: QueuePeriod; label: string }[] = [
  { value: "all", label: "Semua waktu" },
  { value: "today", label: "Hari ini" },
  { value: "yesterday", label: "Kemarin" },
  { value: "week", label: "Minggu ini" },
  { value: "month", label: "Bulan ini" },
  { value: "range", label: "Rentang tanggal" },
];
function periodLabel(period: QueuePeriod, from: string, to: string): string {
  if (period !== "range") return (QUEUE_PERIODS.find((item) => item.value === period)?.label ?? "").toLowerCase();
  return !to || to === from ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`;
}

export default function TechnicianDashboard() {
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: () => apiGet<TechnicianUser>("/auth/me"), retry: false });
  if (me.data?.role === "assessor") return <AssessorWorkspace user={me.data} />;
  return <StaffDashboard />;
}

function StaffDashboard() {
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewChoice, setView] = useState<"queue" | "route" | "calendar" | "leaderboard" | "map" | "accounts" | "applicants" | "finance" | "operators" | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [unrepliedOnly, setUnrepliedOnly] = useState(false);
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [period, setPeriod] = useState<QueuePeriod>("all");
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const rangeReady = period !== "range" || (rangeFrom !== "" && (rangeTo === "" || rangeTo >= rangeFrom));
  const [sort, setSortState] = useState<QueueSort>(() => {
    const saved = window.localStorage.getItem(QUEUE_SORT_KEY) as QueueSort | null;
    return saved && QUEUE_SORTS.includes(saved) ? saved : "newest"; // newest on top → fastest response
  });
  // Kept across status tabs and visits on this device.
  const setSort = (next: QueueSort) => { setSortState(next); window.localStorage.setItem(QUEUE_SORT_KEY, next); };
  const [compact, setCompact] = useState(true);
  const [bulkIds, setBulkIds] = useState<string[]>([]);
  const toggleBulk = (id: string) => setBulkIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const queueKey = `${filter}|${term}|${lowOnly}|${unrepliedOnly}|${unpaidOnly}|${sort}|${period}|${rangeFrom}|${rangeTo}`;
  const [visibleState, setVisible] = useState({ key: queueKey, count: PAGE_SIZE });
  const visibleCount = visibleState.key === queueKey ? visibleState.count : PAGE_SIZE;
  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: () => apiGet<TechnicianUser>("/auth/me"), retry: false });
  const authed = Boolean(me.data) && !me.isError;
  const unauthorized = me.error instanceof ApiError && me.error.status === 401;
  const isOperator = isAdminRole(me.data?.role);
  const isSuperAdmin = me.data?.role === "superadmin";
  // Field technicians land on today's route sheet; operators on the queue.
  const view = viewChoice ?? (me.data && !isOperator ? "route" : "queue");
  const mustChangePassword = Boolean(me.data?.must_change_password);

  const requests = useQuery({
    queryKey: ["technician-requests", filter, term, lowOnly, unrepliedOnly, unpaidOnly, period, rangeFrom, rangeTo],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filter !== "all") params.set("status", filter);
      if (term) params.set("q", term);
      if (lowOnly) params.set("rating", "low");
      else if (unrepliedOnly) params.set("rating", "unreplied");
      if (unpaidOnly) params.set("payment", "unpaid");
      if (period !== "all" && rangeReady) {
        params.set("period", period);
        if (period === "range") {
          params.set("date_from", rangeFrom);
          params.set("date_to", rangeTo || rangeFrom);
        }
      }
      const qs = params.toString();
      return apiGet<ServiceRequest[]>(`/technician/requests${qs ? `?${qs}` : ""}`);
    },
    enabled: authed,
    refetchInterval: 20000,
  });
  const summary = useQuery({ queryKey: ["technician-summary"], queryFn: () => apiGet<DashboardSummary>("/technician/summary"), enabled: authed, refetchInterval: 20000 });
  const technicians = useQuery({ queryKey: ["technician-roster"], queryFn: () => apiGet<Technician[]>("/technician/technicians"), enabled: authed });

  // ↑/↓ (keyboard or the on-screen buttons) moves through the queue without scrolling the page.
  const moveSelection = (delta: 1 | -1): boolean => {
    const list = sortQueue(requests.data ?? [], sort).slice(0, visibleCount);
    if (list.length === 0) return false;
    const index = list.findIndex((request) => request.id === selectedId);
    const next = list[Math.max(0, Math.min(list.length - 1, index === -1 ? 0 : index + delta))];
    setSelectedId(next.id);
    document.querySelector(`[data-testid="queue-item-${next.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return true;
  };
  const moveRef = useRef(moveSelection);
  moveRef.current = moveSelection;
  useEffect(() => {
    if (view !== "queue") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const target = event.target as HTMLElement | null;
      // Arrows still work from the queue search box and checkboxes; fields that use arrows themselves keep them.
      const ownsArrows = target && (target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable
        || (target.tagName === "INPUT" && !["checkbox", "radio", "button"].includes((target as HTMLInputElement).type)
          && target.getAttribute("data-testid") !== "technician-queue-search-input"));
      if (ownsArrows) return;
      if (moveRef.current(event.key === "ArrowDown" ? 1 : -1)) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view]);

  if (unauthorized) return <Navigate to={staffLoginPath()} replace />;

  const queue = requests.isError ? [] : requests.data ?? [];
  const sortedQueue = sortQueue(queue, sort);
  const visibleQueue = sortedQueue.slice(0, visibleCount);
  const stats = summary.isError ? undefined : summary.data;

  const selectRequest = (id: string) => {
    setSelectedId(id);
    setView("queue");
    if (window.innerWidth < 1024) {
      window.setTimeout(() => document.getElementById("technician-detail-anchor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
  };

  return (
    <main className="min-h-screen bg-[#F1F5F9] text-slate-900">
      <meta name="robots" content="noindex, nofollow" />
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-xl" data-testid="technician-header">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2.5" data-testid="technician-brand-link">
              <span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span>
              <span className="hidden font-heading text-lg font-bold sm:inline">Servis<span className="text-[#0F52BA]">Rumah</span></span>
            </Link>
            <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600" data-testid="technician-panel-label">{me.data ? (isSuperAdmin ? "Super admin" : isOperator ? "Operator" : "Teknisi") : "Panel teknisi"}</span>
          </div>
          <div className="flex items-center gap-3">
            {me.data && <InstallStaffApp />}
            {isOperator && <StaffAlertsBell isSuperAdmin={me.data?.role === "superadmin"} onShowUnreplied={() => { setView("queue"); setLowOnly(false); setFilter("all"); setUnrepliedOnly(true); }} />}
            {me.data && <AccountMenu user={me.data} onChangePassword={() => setChangingPassword(true)} />}
            {me.data && <Button type="button" variant="outline" size="lg" onClick={() => void endSession(staffLoginPath())} className="text-red-700 hover:bg-red-50 hover:text-red-800" data-testid="header-logout-button"><LogOut className="size-4" /><span className="hidden sm:inline">Keluar</span></Button>}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="technician-eyebrow">{isOperator || !me.data ? "Operasional hari ini" : `Halo, ${me.data.name}`}</p>
            <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="technician-title">{view === "leaderboard" ? "Peringkat teknisi" : view === "finance" ? "Keuangan" : view === "operators" ? "Akun operator" : view === "map" ? "Peta teknisi" : view === "accounts" ? "Akun teknisi" : view === "applicants" ? "Pendaftar teknisi" : view === "route" ? (isOperator ? "Rute harian teknisi" : "Rute hari ini") : view === "calendar" ? (isOperator ? "Kalender teknisi" : "Jadwal saya") : isOperator ? "Antrean servis" : "Pekerjaan saya"}</h1>
          </div>
          <Button type="button" variant="ghost" onClick={() => { requests.refetch(); summary.refetch(); }} className="w-fit text-slate-600" data-testid="technician-refresh-button"><RefreshCw className={cn("size-4", requests.isFetching && "animate-spin")} />Muat ulang</Button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="technician-summary">
          <SummaryCard label="Baru" value={stats?.pending} icon={Inbox} tone="bg-[#FEF3C7] text-[#92400E]" testId="summary-pending" />
          <SummaryCard label="Aktif" value={stats?.active} icon={Clock3} tone="bg-blue-50 text-[#0F52BA]" testId="summary-active" />
          <SummaryCard label="Selesai" value={stats?.completed} icon={CheckCircle2} tone="bg-[#D1FAE5] text-[#065F46]" testId="summary-completed" />
          <SummaryCard label="Dibatalkan" value={stats?.cancelled} icon={XCircle} tone="bg-[#FEE2E2] text-[#991B1B]" testId="summary-cancelled" />
        </div>

        <div className="mt-6 flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200" data-testid="technician-view-tabs">
          {([...(isOperator ? [] : [["route", "Hari ini", Route]] as const), ["queue", "Antrean", ClipboardList], ...(isOperator ? [["route", "Rute", Route]] as const : []), ["calendar", "Kalender", CalendarDays], ["leaderboard", "Peringkat", Trophy], ...(isOperator ? [["map", "Peta", MapPinned], ["accounts", "Akun", UsersRound], ["applicants", "Pendaftar", UserRoundSearch]] as const : []), ...(isSuperAdmin ? [["finance", "Keuangan", Landmark], ["operators", "Operator", ShieldCheck]] as const : [])] as const).map(([value, label, Icon]) => (
            <button key={value} type="button" onClick={() => setView(value)} className={cn("flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold transition-[background-color,color] duration-150 sm:px-4", view === value ? "bg-[#0F52BA] text-white" : "text-slate-600 hover:text-slate-900")} data-testid={`technician-view-${value}-button`}>
              <Icon className="size-4" />{label}
            </button>
          ))}
        </div>

        {me.data && !isOperator && <LocationSharer />}
        {me.data && <PushNotificationsCard operator={isOperator} />}
        {view === "route" ? (
          <div className="mt-5 space-y-5">{isOperator && <><UnconfirmedVisitsCard onOpen={selectRequest} /><DailyRecap /><TechnicianPerformanceCard /><MonthlyReportCard /></>}<DailyRoute isOperator={isOperator} technicians={technicians.data ?? []} onOpen={selectRequest} /></div>
        ) : view === "finance" && isSuperAdmin ? (
          <div className="mt-5 space-y-5"><FinancePanel /><OwnerReportCard /></div>
        ) : view === "operators" && isSuperAdmin ? (
          <div className="mt-5 space-y-5"><BusinessProfileCard /><WhatsAppAutomationCard /><StaffAccessCard /><TutorialVideoAdminCard /><AdsAdminCard /><ReplyTemplatesEditor /><OperatorsPanel /></div>
        ) : view === "map" && isOperator ? (
          <div className="mt-5"><LiveMap /></div>
        ) : view === "accounts" && isOperator ? (
          <div className="mt-5"><AccountsPanel /></div>
        ) : view === "applicants" && isOperator ? (
          <div className="mt-5"><ApplicationsPanel /></div>
        ) : view === "leaderboard" ? (
          <div className="mt-5"><Leaderboard myTechnicianId={me.data?.technician_id ?? null} /></div>
        ) : view === "calendar" ? (
          <div className="mt-5 space-y-5"><LeavePanel isOperator={isOperator} technicians={technicians.data ?? []} /><TechnicianCalendar technicians={technicians.data ?? []} onOpen={selectRequest} canManage={isOperator} /></div>
        ) : (
        <>
        {isOperator && <RatingsRecap lowOnly={lowOnly} onToggleLow={() => (setUnrepliedOnly(false), setLowOnly((value) => !value))} />}

        <div className="relative mt-5" data-testid="technician-queue-search">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari kode, nama, nomor telepon, atau kategori..."
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm shadow-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100 [&::-webkit-search-cancel-button]:hidden"
            data-testid="technician-queue-search-input"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700" aria-label="Hapus pencarian" data-testid="technician-queue-search-clear">
              <X className="size-4" />
            </button>
          )}
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" data-testid="technician-filter-tabs">
          {FILTERS.map((item) => (
            <button key={item.value} type="button" onClick={() => setFilter(item.value)} className={cn("shrink-0 rounded-lg border px-3 py-2 text-xs font-bold transition-[background-color,color,border-color] duration-150", filter === item.value ? "border-[#0F52BA] bg-[#0F52BA] text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900")} data-testid={`technician-filter-${item.value}-button`}>
              {item.label}
            </button>
          ))}
          {isOperator && <button type="button" onClick={() => { setUnpaidOnly((value) => !value); setFilter("all"); }} className={cn("shrink-0 rounded-lg border px-3 py-2 text-xs font-bold transition-[background-color,color,border-color] duration-150", unpaidOnly ? "border-[#B45309] bg-[#B45309] text-white" : "border-amber-300 bg-white text-[#B45309] hover:bg-amber-50")} aria-pressed={unpaidOnly} data-testid="technician-filter-unpaid-button">
            Belum lunas
          </button>}
          {isOperator && <button type="button" onClick={() => (setUnrepliedOnly(false), setLowOnly((value) => !value))} className={cn("shrink-0 rounded-lg border px-3 py-2 text-xs font-bold transition-[background-color,color,border-color] duration-150", lowOnly ? "border-[#991B1B] bg-[#991B1B] text-white" : "border-[#FCA5A5] bg-white text-[#991B1B] hover:bg-[#FEE2E2]")} data-testid="technician-filter-low-rating-button">
            Rating 1–2★
          </button>}
          {isOperator && <button type="button" onClick={() => { setUnrepliedOnly((value) => !value); setLowOnly(false); }} className={cn("shrink-0 rounded-lg border px-3 py-2 text-xs font-bold transition-[background-color,color,border-color] duration-150", unrepliedOnly && !lowOnly ? "border-[#0F52BA] bg-[#0F52BA] text-white" : "border-blue-200 bg-white text-[#0F52BA] hover:bg-blue-50")} data-testid="technician-filter-unreplied-button">
            Belum dibalas
          </button>}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="technician-period-filter">
          <span className="mr-1 flex items-center gap-1 text-xs font-bold text-slate-500"><CalendarDays className="size-3.5" />Masuk:</span>
          {QUEUE_PERIODS.map((item) => (
            <button key={item.value} type="button" onClick={() => setPeriod(item.value)} aria-pressed={period === item.value}
              className={cn("h-7 shrink-0 rounded-full border px-3 text-xs font-bold transition-[background-color,color,border-color] duration-150", period === item.value ? "border-[#0F52BA] bg-[#0F52BA] text-white" : "border-slate-200 bg-white text-slate-600 hover:border-[#0F52BA] hover:text-[#0F52BA]")}
              data-testid={`technician-period-${item.value}-button`}>
              {item.label}
            </button>
          ))}
          {period === "range" && (
            <div className="flex flex-wrap items-center gap-1.5" data-testid="technician-period-range">
              <input type="date" value={rangeFrom} max={rangeTo || undefined} onChange={(event) => setRangeFrom(event.target.value)} aria-label="Dari tanggal" className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="technician-period-from-input" />
              <span className="text-xs text-slate-500">s/d</span>
              <input type="date" value={rangeTo} min={rangeFrom || undefined} onChange={(event) => setRangeTo(event.target.value)} aria-label="Sampai tanggal" className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="technician-period-to-input" />
              {!rangeReady && <span className="text-xs font-semibold text-[#B45309]" data-testid="technician-period-range-hint">{rangeFrom ? "Tanggal akhir harus setelah tanggal awal" : "Pilih tanggal awal"}</span>}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-500" data-testid="technician-queue-count">
            {requests.isLoading ? "Memuat..." : `${queue.length} permintaan${term ? ` cocok dengan “${term}”` : ""}${lowOnly ? " · rating rendah (perlu tindak lanjut)" : unrepliedOnly ? " · ulasan belum dibalas" : ""}${period !== "all" && rangeReady ? ` · masuk ${periodLabel(period, rangeFrom, rangeTo)}` : ""}${unpaidOnly ? ` · belum lunas, total ${formatRupiah(queue.reduce((sum, item) => sum + (item.payment?.balance_due ?? 0), 0))}` : ""}`}
          </p>
          <div className="flex items-center gap-1" data-testid="technician-queue-nav">
            <button type="button" onClick={() => moveSelection(-1)} disabled={visibleQueue.length === 0} className="flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-[background-color,color,transform] duration-150 hover:bg-blue-50 hover:text-[#0F52BA] active:scale-95 disabled:opacity-40" aria-label="Pesanan sebelumnya (↑)" title="Pesanan sebelumnya (tombol ↑)" data-testid="technician-queue-prev"><ChevronUp className="size-4" /></button>
            <button type="button" onClick={() => moveSelection(1)} disabled={visibleQueue.length === 0} className="flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-[background-color,color,transform] duration-150 hover:bg-blue-50 hover:text-[#0F52BA] active:scale-95 disabled:opacity-40" aria-label="Pesanan berikutnya (↓)" title="Pesanan berikutnya (tombol ↓)" data-testid="technician-queue-next"><ChevronDown className="size-4" /></button>
            <span className="ml-1 hidden text-xs text-slate-400 lg:inline" data-testid="technician-queue-nav-hint">atau tombol ↑ ↓ di keyboard</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Urutkan waktu masuk" data-testid="technician-queue-time-sort">
              {(["newest", "oldest"] as const).map((value) => (
                <button key={value} type="button" onClick={() => setSort(value)} aria-pressed={sort === value}
                  className={cn("h-7 rounded-md px-2.5 text-xs font-bold transition-[background-color,color] duration-150", sort === value ? "bg-[#0F52BA] text-white" : "text-slate-600 hover:bg-blue-50 hover:text-[#0F52BA]")}
                  data-testid={`technician-queue-sort-${value}`}>
                  {value === "newest" ? "Terbaru" : "Terlama"}
                </button>
              ))}
            </div>
            <select value={sort} onChange={(event) => setSort(event.target.value as QueueSort)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" aria-label="Urutkan antrean" data-testid="technician-queue-sort">
              <option value="action">Perlu tindakan dulu</option>
              <option value="schedule">Jadwal terdekat</option>
              <option value="newest">Terbaru masuk</option>
              <option value="oldest">Terlama masuk</option>
            </select>
            <button type="button" onClick={() => setCompact((value) => !value)} className={cn("h-8 rounded-lg border px-2.5 text-xs font-bold transition-[background-color,color,border-color] duration-150", compact ? "border-[#0F52BA] bg-blue-50 text-[#0F52BA]" : "border-slate-200 bg-white text-slate-600")} data-testid="technician-queue-compact-toggle">
              {compact ? "Ringkas" : "Lengkap"}
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
          <div className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1" data-testid="technician-queue">
            <div className={compact ? "space-y-1.5" : "space-y-3"}>
            {visibleQueue.map((request, index) => {
              const dayHeader = sort === "schedule" && (index === 0 || visibleQueue[index - 1].preferred_date !== request.preferred_date);
              return (
              <div key={request.id}>
              {dayHeader && <p className="sticky top-0 z-10 -mx-1 mb-1.5 mt-2 bg-[#F1F5F9]/95 px-1 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 backdrop-blur first:mt-0" data-testid={`queue-day-${request.preferred_date}`}>{formatDate(request.preferred_date)}</p>}
              <div className="flex items-stretch gap-2">
              {isOperator && (
                <label className={cn("flex w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-[background-color] duration-150", BULK_STATUSES.includes(request.status) ? "hover:bg-blue-50" : "invisible")} title="Pilih untuk tugaskan massal">
                  <input type="checkbox" checked={bulkIds.includes(request.id)} onChange={() => toggleBulk(request.id)} disabled={!BULK_STATUSES.includes(request.status)} className="size-4 accent-[#0F52BA]" aria-label={`Pilih ${request.request_code}`} data-testid={`queue-bulk-checkbox-${request.id}`} />
                </label>
              )}
              <div className="min-w-0 flex-1">
              <button type="button" onClick={() => selectRequest(request.id)} className={cn("w-full rounded-xl border bg-white text-left shadow-sm transition-[transform,border-color,box-shadow] duration-200 hover:shadow-md", compact ? "px-3 py-2.5" : "p-4 hover:-translate-y-0.5", selectedId === request.id ? "border-[#0F52BA] ring-2 ring-blue-100" : "border-slate-200")} data-testid={`queue-item-${request.id}`}>
                {compact ? (
                  <div className="flex items-center gap-3">
                    <span className={cn("size-2 shrink-0 rounded-full", ATTENTION_DOT[request.status] ?? "bg-slate-300")} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900" data-testid={`queue-title-${request.id}`}>{request.category_name} · {request.issue}</p>
                      <p className="truncate text-xs text-slate-500" data-testid={`queue-customer-${request.id}`}><span className="font-mono font-bold text-slate-400">{request.request_code}</span> · {request.customer_name} · Jadwal {formatDate(request.preferred_date)} {request.time_slot}{request.technician_name ? ` · ${request.technician_name}` : ""}</p>
                      <ReceivedAt value={request.created_at} testId={`queue-received-${request.id}`} />
                    </div>
                    {request.needs_reassign && <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800" title={request.needs_reassign} data-testid={`queue-needs-reassign-${request.id}`}>Perlu teknisi baru</span>}
                    {request.auto_assigned_score !== null && <span className="shrink-0 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800" title={`Ditugaskan otomatis, skor ${request.auto_assigned_score}`} data-testid={`queue-auto-${request.id}`}>Otomatis</span>}
                    {isOperator && request.rating && request.rating.stars <= 2 && !request.complaint_followup && <span className="shrink-0 rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-bold text-[#991B1B]" data-testid={`queue-followup-${request.id}`}>Keluhan</span>}
                    <StatusBadge status={request.status} testId={`queue-status-${request.id}`} className="shrink-0" />
                  </div>
                ) : (<>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold tracking-wider text-slate-400" data-testid={`queue-code-${request.id}`}>{request.request_code}</p>
                    <p className="mt-0.5 truncate font-heading text-sm font-bold text-slate-900" data-testid={`queue-title-${request.id}`}>{request.category_name} · {request.issue}</p>
                    <ReceivedAt value={request.created_at} testId={`queue-received-${request.id}`} />
                  </div>
                  <StatusBadge status={request.status} testId={`queue-status-${request.id}`} />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5" data-testid={`queue-customer-${request.id}`}><UserRound className="size-3.5" />{request.customer_name}</span>
                  <span className="flex items-center gap-1.5" data-testid={`queue-schedule-${request.id}`}><CalendarDays className="size-3.5" />{formatDate(request.preferred_date)} · {request.time_slot}</span>
                  {request.technician_name && <span className="flex items-center gap-1.5" data-testid={`queue-technician-${request.id}`}><Wrench className="size-3.5" />{request.technician_name}</span>}
                  {request.is_free && <span className="rounded bg-[#D1FAE5] px-1.5 py-0.5 text-[10px] font-bold text-[#065F46]" data-testid={`queue-free-${request.id}`}>{request.is_warranty ? "Klaim garansi" : "Kunjungan ulang gratis"}</span>}
                  {request.customer_rescheduled_at && !["completed", "cancelled"].includes(request.status) && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800" data-testid={`queue-customer-rescheduled-${request.id}`}>Dijadwal ulang pelanggan</span>}
                  {request.photo_ids.length > 0 && <span className="flex items-center gap-1.5" data-testid={`queue-photos-${request.id}`}><ImageIcon className="size-3.5" />{request.photo_ids.length}</span>}
                  {request.rating && <span className="flex items-center gap-1.5" data-testid={`queue-rating-${request.id}`}><StarRow value={request.rating.stars} testId={`queue-rating-stars-${request.id}`} size="size-3" /></span>}
                  {isOperator && request.rating && request.rating.stars <= 2 && (
                    <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold", request.complaint_followup ? "bg-[#D1FAE5] text-[#065F46]" : "bg-[#FEE2E2] text-[#991B1B]")} data-testid={`queue-followup-${request.id}`}>
                      {request.complaint_followup ? "Sudah ditindaklanjuti" : "Perlu tindak lanjut"}
                    </span>
                  )}
                </div>
                </>)}
              </button>
              {isOperator && !request.technician_id && (request.status === "pending" || request.status === "accepted") && <QuickAssign request={request} technicians={technicians.data ?? []} />}
              </div>
              </div>
              </div>
              );
            })}
            </div>
            {isOperator && visibleQueue.some((request) => BULK_STATUSES.includes(request.status)) && (
              <button type="button" onClick={() => { const ids = visibleQueue.filter((request) => BULK_STATUSES.includes(request.status)).map((request) => request.id); setBulkIds((current) => (ids.every((id) => current.includes(id)) ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])])); }} className="mt-3 text-xs font-bold text-[#0F52BA] hover:underline" data-testid="queue-bulk-select-visible">
                Pilih / batal pilih semua yang tampil
              </button>
            )}
            {sortedQueue.length > visibleQueue.length && (
              <Button type="button" variant="outline" onClick={() => setVisible((count) => ({ key: queueKey, count: count.count + PAGE_SIZE }))} className="mt-3 w-full" data-testid="technician-queue-show-more">
                Tampilkan {Math.min(PAGE_SIZE, sortedQueue.length - visibleQueue.length)} lagi · {visibleQueue.length} dari {sortedQueue.length}
              </Button>
            )}
            {queue.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center" data-testid="technician-queue-empty">
                <ClipboardList className="mx-auto size-8 text-slate-300" />
                <p className="mt-3 font-heading font-bold text-slate-800">{requests.isLoading ? "Memuat antrean..." : requests.isError ? "Antrean belum bisa dimuat" : term ? "Tidak ada hasil pencarian" : unpaidOnly ? "Semua tagihan sudah lunas" : lowOnly ? "Tidak ada ulasan rating rendah" : unrepliedOnly ? "Semua ulasan sudah dibalas" : "Tidak ada permintaan di status ini"}</p>
                {term && !requests.isLoading && <Button type="button" variant="outline" onClick={() => setSearch("")} className="mt-4" data-testid="technician-queue-empty-clear-button">Hapus pencarian</Button>}
              </div>
            )}
          </div>

          <div id="technician-detail-anchor" className="min-w-0 scroll-mt-20 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-xl">
            {selectedId && <button type="button" onClick={() => document.querySelector(`[data-testid="queue-item-${selectedId}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" })} className="mb-2 flex items-center gap-1 text-xs font-bold text-[#0F52BA] lg:hidden" data-testid="technician-back-to-queue">↑ Kembali ke antrean</button>}
            {selectedId ? (
              <RequestDetailPanel key={selectedId} requestId={selectedId} technicians={technicians.data ?? []} isOperator={isOperator} />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center" data-testid="technician-detail-placeholder">
                <p className="font-heading font-bold text-slate-800">Pilih permintaan dari antrean</p>
                <p className="mt-1 text-sm text-slate-500">Detail pelanggan, foto, dan tindakan akan tampil di sini.</p>
              </div>
            )}
          </div>
        </div>
        </>
        )}
      </div>
      {isOperator && <BulkAssignBar selectedIds={bulkIds} technicians={technicians.data ?? []} onClear={() => setBulkIds([])} />}
      {me.data?.needs_welcome && !mustChangePassword && <TechnicianWelcome user={me.data} />}
      {me.data && <ChangePasswordDialog open={mustChangePassword || changingPassword} forced={mustChangePassword} onClose={() => setChangingPassword(false)} />}
    </main>
  );
}
