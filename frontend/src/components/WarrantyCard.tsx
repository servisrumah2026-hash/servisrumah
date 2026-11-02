import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { TIME_SLOT_LABELS, formatDate, type ServiceRequest, type TimeSlot, type WarrantyClaimCreate } from "@/lib/servis";

const fieldClass = "mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100";
const DAY_MS = 86400000;

/** Customer: 30-day warranty status after completion, with a one-time free check-up claim. */
export function WarrantyCard({ request, today }: { request: ServiceRequest; today: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);
  const [slot, setSlot] = useState<TimeSlot>("pagi");
  const claim = useMutation({
    mutationFn: (payload: WarrantyClaimCreate) => apiPost<ServiceRequest>(`/service-requests/${request.id}/warranty-claim`, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(["service-request", request.id], updated);
      queryClient.invalidateQueries({ queryKey: ["my-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Klaim garansi terkirim", { description: `Kunjungan cek gratis ${updated.warranty_claim?.request_code ?? ""}` });
      setOpen(false);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Klaim garansi gagal dikirim")),
  });

  if (!request.warranty_until) return null;
  const until = new Date(request.warranty_until);
  const daysLeft = Math.ceil((until.getTime() - Date.now()) / DAY_MS);
  const active = daysLeft > 0;
  const claimed = request.warranty_claim;

  return (
    <div className={cn("rounded-xl border p-4", active ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-slate-50")} data-testid="warranty-card">
      <div className="flex items-start gap-3">
        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", active ? "bg-[#059669] text-white" : "bg-slate-200 text-slate-500")}>
          {active ? <ShieldCheck className="size-5" /> : <ShieldOff className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading font-bold text-slate-900" data-testid="warranty-status">{active ? `Garansi aktif · ${daysLeft} hari lagi` : "Masa garansi berakhir"}</p>
          <p className="text-xs text-slate-600" data-testid="warranty-until">Garansi servis 30 hari, berlaku s/d {formatDate(request.warranty_until.slice(0, 10))}</p>
        </div>
      </div>
      {claimed ? (
        <p className="mt-3 rounded-lg bg-white px-3 py-2 text-sm text-slate-700 ring-1 ring-emerald-100" data-testid="warranty-claimed">
          Garansi diklaim · kunjungan cek gratis <span className="font-mono font-bold">{claimed.request_code}</span> ada di daftar servis Anda.
        </p>
      ) : active && !open ? (
        <Button type="button" variant="outline" onClick={() => setOpen(true)} className="mt-3 w-full bg-white" data-testid="warranty-claim-open-button">Klaim garansi · cek gratis</Button>
      ) : active ? (
        <div className="mt-3 space-y-2.5 rounded-lg bg-white p-3 ring-1 ring-emerald-100" data-testid="warranty-claim-form">
          <label className="block text-xs font-semibold text-slate-600">Apa masalahnya?
            <Textarea value={description} onChange={(event) => setDescription(event.target.value.slice(0, 1000))} placeholder="Contoh: AC kembali meneteskan air sejak kemarin." className="mt-1 min-h-20" data-testid="warranty-claim-description" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-slate-600">Tanggal<input type="date" value={date} min={today} onChange={(event) => event.target.value && setDate(event.target.value)} className={fieldClass} data-testid="warranty-claim-date-input" /></label>
            <label className="text-xs font-semibold text-slate-600">Waktu
              <select value={slot} onChange={(event) => setSlot(event.target.value as TimeSlot)} className={fieldClass} data-testid="warranty-claim-slot-select">
                {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((value) => <option key={value} value={value}>{TIME_SLOT_LABELS[value]}</option>)}
              </select>
            </label>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="flex-1" data-testid="warranty-claim-cancel-button">Batal</Button>
            <Button type="button" onClick={() => claim.mutate({ description, preferred_date: date, time_slot: slot })} disabled={description.trim().length < 5 || claim.isPending} className="flex-1 bg-[#059669] hover:bg-[#047857]" data-testid="warranty-claim-submit-button">
              {claim.isPending && <Loader2 className="size-4 animate-spin" />}Kirim klaim
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
