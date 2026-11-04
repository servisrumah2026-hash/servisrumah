import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Camera, Car, Home, ImagePlus, Truck, CheckCircle2, Clock3, ExternalLink, Loader2, MapPin, Navigation, Phone, Route, Sparkles, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { MAX_PHOTO_BYTES } from "@/components/PhotoUploader";
import { EMPTY_SIGNATURE, SignaturePad, resolveSignature, signatureReady, type SignatureValue } from "@/components/SignaturePad";
import { apiErrorMessage, apiGet, apiPost, apiPut, apiUpload } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  TIME_SLOT_LABELS,
  formatKm,
  mapsDirectionsUrl,
  mapsRouteToUrl,
  visitPlace,
  type PhotoUpload,
  type QuickComplete,
  type RouteDay,
  type ServiceRequest,
  type RouteOptimize,
  type RouteOrderUpdate,
  type Technician,
} from "@/lib/servis";

function longDate(iso: string) {
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

const fieldClass = "h-9 min-w-0 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none transition-[border-color,box-shadow] focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100";

/** Today's visits for one technician in route order: reorder by hand, open in Maps, or optimise via Google. */
export function DailyRoute({ isOperator, technicians, onOpen }: { isOperator: boolean; technicians: Technician[]; onOpen: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [date, setDate] = useState<string | null>(null);
  const [pickedTech, setPickedTech] = useState("");
  const techId = isOperator ? pickedTech || technicians.find((tech) => tech.active)?.id || "" : null;
  const queryKey = ["technician-route", date, techId];

  const route = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams();
      if (date) params.set("date", date);
      if (techId) params.set("technician_id", techId);
      const qs = params.toString();
      return apiGet<RouteDay>(`/technician/route${qs ? `?${qs}` : ""}`);
    },
    enabled: !isOperator || Boolean(techId),
    refetchInterval: 30000,
  });
  const day = route.isError ? undefined : route.data;
  const stops = day?.stops ?? [];

  const onSaved = (updated: RouteDay) => queryClient.setQueryData(queryKey, updated);
  const reorder = useMutation({
    mutationFn: (payload: RouteOrderUpdate) => apiPut<RouteDay>("/technician/route", payload),
    onSuccess: onSaved,
    onError: (error) => {
      toast.error(apiErrorMessage(error, "Urutan gagal disimpan"));
      queryClient.invalidateQueries({ queryKey: ["technician-route"] });
    },
  });
  const optimize = useMutation({
    mutationFn: (payload: RouteOptimize) => apiPost<RouteDay>("/technician/route/optimize", payload),
    onSuccess: (updated) => {
      onSaved(updated);
      toast.success("Rute diurutkan otomatis berdasarkan jarak");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Urutan otomatis gagal. Urutan manual tetap dipakai.")),
  });

  const move = (index: number, delta: number) => {
    if (!day) return;
    const ids = stops.map((stop) => stop.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved);
    // Optimistic: show the new order immediately, the server confirms it.
    queryClient.setQueryData<RouteDay>(queryKey, { ...day, optimized: false, distance_meters: null, duration_seconds: null, stops: ids.map((id) => stops.find((stop) => stop.id === id)!) });
    reorder.mutate({ date: day.date, technician_id: techId, request_ids: ids });
  };

  // Finish from the route: after photo + short work note, both required.
  const fileRef = useRef<HTMLInputElement>(null);
  const [completing, setCompleting] = useState<ServiceRequest | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [workNote, setWorkNote] = useState("");
  const [signature, setSignature] = useState<SignatureValue>(EMPTY_SIGNATURE);
  const [busyId, setBusyId] = useState<string | null>(null);
  const closeComplete = () => {
    setCompleting(null);
    setPhotoFile(null);
    setWorkNote("");
    setSignature(EMPTY_SIGNATURE);
  };
  const depart = useMutation({
    mutationFn: (id: string) => apiPost<ServiceRequest>(`/technician/requests/${id}/status`, { status: "on_the_way" }),
    onMutate: (id) => setBusyId(id),
    onSuccess: (updated) => {
      for (const key of ["technician-route", "technician-requests", "technician-summary", "technician-calendar"]) queryClient.invalidateQueries({ queryKey: [key] });
      toast.success(`Berangkat ke ${updated.customer_name} · lokasi Anda dibagikan untuk estimasi tiba`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Status belum bisa diperbarui")),
    onSettled: () => setBusyId(null),
  });
  const finish = useMutation({
    mutationFn: async ({ id, file, note, sign }: { id: string; file: File; note: string; sign: SignatureValue }) => {
      const form = new FormData();
      form.append("file", file);
      const photo = await apiUpload<PhotoUpload>("/photos", form);
      const payload: QuickComplete = { photo_ids: [photo.id], work_note: note, ...(await resolveSignature(sign)) };
      return apiPost<ServiceRequest>(`/technician/requests/${id}/quick-complete`, payload);
    },
    onMutate: ({ id }) => setBusyId(id),
    onSuccess: (updated) => {
      closeComplete();
      for (const key of ["technician-route", "technician-requests", "technician-summary", "technician-calendar"]) queryClient.invalidateQueries({ queryKey: [key] });
      queryClient.setQueryData(["technician-request", updated.id], updated);
      toast.success(`${updated.request_code} selesai · foto hasil terkirim ke pelanggan`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Kunjungan belum bisa diselesaikan")),
    onSettled: () => setBusyId(null),
  });
  const onPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return void toast.error("File harus berupa gambar");
    if (file.size > MAX_PHOTO_BYTES) return void toast.error("Ukuran foto maksimal 20 MB");
    setPhotoFile(file);
  };
  const previewUrl = useMemo(() => (photoFile ? URL.createObjectURL(photoFile) : null), [photoFile]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const legFor = (id: string) => day?.legs.find((leg) => leg.request_id === id);

  const activeStops = stops.filter((stop) => stop.status !== "completed");
  const pending = reorder.isPending || optimize.isPending;

  return (
    <div className="space-y-4" data-testid="daily-route">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Ringkasan harian</p>
          <p className="mt-1 truncate font-heading text-lg font-bold text-slate-950" data-testid="daily-route-heading">
            {day ? `${longDate(day.date)} · ${day.technician_name}` : "Memuat..."}
          </p>
          <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-500" data-testid="daily-route-stats">
            <span>{stops.length} kunjungan</span>
            <span>{activeStops.length} belum selesai</span>
            {day?.optimized && day.distance_meters !== null && (
              <span className="text-[#059669]" data-testid="daily-route-distance">± {(day.distance_meters / 1000).toFixed(1).replace(".", ",")} km{day.duration_seconds ? ` · ${Math.round(day.duration_seconds / 60)} menit berkendara` : ""}</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isOperator && (
            <select value={techId ?? ""} onChange={(event) => setPickedTech(event.target.value)} className={fieldClass} data-testid="daily-route-technician-select">
              {technicians.map((tech) => <option key={tech.id} value={tech.id}>{tech.name}{tech.active ? "" : " (nonaktif)"}</option>)}
            </select>
          )}
          <input type="date" value={date ?? day?.date ?? ""} onChange={(event) => setDate(event.target.value || null)} className={fieldClass} data-testid="daily-route-date-input" />
          {day && date && date !== day.today && <Button type="button" variant="ghost" size="sm" onClick={() => setDate(null)} data-testid="daily-route-today-button">Hari ini</Button>}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => day && optimize.mutate({ date: day.date, technician_id: techId })}
            disabled={!day?.maps_enabled || stops.length < 3 || pending}
            className="bg-[#0F52BA] hover:bg-[#0B3C88]"
            data-testid="daily-route-optimize-button"
          >
            {optimize.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}Urutkan otomatis
          </Button>
          {stops.length > 0 && (
            <a href={mapsDirectionsUrl(stops.map((stop) => visitPlace(stop)))} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition-[background-color,border-color] duration-150 hover:border-blue-200 hover:bg-blue-50" data-testid="daily-route-open-maps-link">
              <Navigation className="size-4 text-[#0F52BA]" />Buka rute di Google Maps
            </a>
          )}
        </div>
        <p className="text-xs text-slate-500" data-testid="daily-route-mode">
          {day && !day.maps_enabled
            ? "Urutan otomatis belum aktif (kunci Google Maps belum dipasang). Atur urutan dengan panah."
            : day?.optimized
              ? "Diurutkan otomatis berdasarkan jarak, mulai & kembali ke kunjungan pertama."
              : "Urutan manual · gunakan panah untuk menggeser."}
        </p>
      </div>

      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto} data-testid="daily-route-complete-file-input" />
      <ol className="relative space-y-3" data-testid="daily-route-stops">
        {stops.map((stop, index) => {
          const done = stop.status === "completed";
          const leg = legFor(stop.id);
          const finishable = ["assigned", "on_the_way", "in_progress"].includes(stop.status);
          const departable = stop.status === "assigned" && !isOperator;
          return (
            <li key={stop.id} className={cn("flex gap-3 rounded-xl border bg-white p-3 shadow-sm transition-[border-color,opacity] duration-200 sm:p-4", done ? "border-slate-100 opacity-70" : "border-slate-200")} data-testid={`daily-route-stop-${stop.id}`}>
              <div className="flex flex-col items-center gap-1">
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full font-heading text-sm font-bold", done ? "bg-[#D1FAE5] text-[#065F46]" : "bg-[#0F52BA] text-white")} data-testid={`daily-route-stop-number-${index}`}>
                  {done ? <CheckCircle2 className="size-4" /> : index + 1}
                </span>
                <button type="button" onClick={() => move(index, -1)} disabled={index === 0 || pending} className="flex size-7 items-center justify-center rounded-md text-slate-400 transition-[background-color,color] duration-150 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30" aria-label="Naikkan" data-testid={`daily-route-up-${stop.id}`}><ArrowUp className="size-4" /></button>
                <button type="button" onClick={() => move(index, 1)} disabled={index === stops.length - 1 || pending} className="flex size-7 items-center justify-center rounded-md text-slate-400 transition-[background-color,color] duration-150 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30" aria-label="Turunkan" data-testid={`daily-route-down-${stop.id}`}><ArrowDown className="size-4" /></button>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button type="button" onClick={() => onOpen(stop.id)} className="min-w-0 text-left" data-testid={`daily-route-open-${stop.id}`}>
                    <p className="font-mono text-[11px] font-bold tracking-wider text-slate-400">{stop.request_code}{stop.is_free && <span className="ml-2 rounded bg-[#D1FAE5] px-1.5 py-0.5 font-sans text-[10px] text-[#065F46]">Gratis</span>}</p>
                    <p className="truncate font-heading text-sm font-bold text-slate-900 hover:text-[#0F52BA]">{stop.category_name} · {stop.issue}</p>
                  </button>
                  <StatusBadge status={stop.status} testId={`daily-route-status-${stop.id}`} className="text-[10px]" />
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-600"><Clock3 className="size-3.5" />{TIME_SLOT_LABELS[stop.time_slot]} · {stop.customer_name}
                  {!stop.presence_confirmed_at && day && day.date >= day.today && ["pending", "accepted", "assigned"].includes(stop.status) && <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800" data-testid={`daily-route-unconfirmed-${stop.id}`}><AlertTriangle className="size-3" />Belum konfirmasi hadir</span>}
                  {stop.presence_confirmed_at && <span className="inline-flex items-center gap-1 rounded bg-[#D1FAE5] px-1.5 py-0.5 text-[10px] font-bold text-[#065F46]" data-testid={`daily-route-presence-${stop.id}`}><Home className="size-3" />Ada di rumah</span>}
                </p>
                {leg && leg.distance_meters !== null && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-xs font-bold text-[#065F46]" data-testid={`daily-route-leg-${stop.id}`}>
                    <Car className="size-3.5" />{formatKm(leg.distance_meters)}{leg.duration_seconds !== null ? ` · ${Math.max(1, Math.round(leg.duration_seconds / 60))} menit` : ""} dari kunjungan sebelumnya
                  </p>
                )}
                <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-700" data-testid={`daily-route-address-${stop.id}`}><MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" />{stop.address}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a href={mapsRouteToUrl(visitPlace(stop))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-[#0F52BA] transition-colors hover:bg-blue-100" data-testid={`daily-route-map-link-${stop.id}`}><ExternalLink className="size-3.5" />{stop.customer_location ? "Rute (GPS)" : "Rute"}</a>
                  <a href={`tel:${stop.phone}`} className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200" data-testid={`daily-route-call-link-${stop.id}`}><Phone className="size-3.5" />{stop.phone}</a>
                  {departable && (
                    <button type="button" onClick={() => depart.mutate(stop.id)} disabled={busyId !== null} className="inline-flex items-center gap-1.5 rounded-md bg-[#0F52BA] px-2.5 py-1.5 text-xs font-bold text-white transition-[background-color,transform] duration-150 hover:bg-[#0B3C88] active:scale-95 disabled:opacity-60" data-testid={`daily-route-depart-${stop.id}`}>
                      {busyId === stop.id && depart.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Truck className="size-3.5" />}Berangkat
                    </button>
                  )}
                  {finishable && (
                    <button type="button" onClick={() => setCompleting(stop)} disabled={busyId !== null} className="inline-flex items-center gap-1.5 rounded-md bg-[#059669] px-2.5 py-1.5 text-xs font-bold text-white transition-[background-color,transform] duration-150 hover:bg-[#047857] active:scale-95 disabled:opacity-60" data-testid={`daily-route-complete-${stop.id}`}>
                      {busyId === stop.id && finish.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}{busyId === stop.id && finish.isPending ? "Mengirim..." : "Selesai + foto"}
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <Dialog open={completing !== null} onOpenChange={(open) => { if (!open && !finish.isPending) closeComplete(); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md" data-testid="quick-complete-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Selesaikan {completing?.request_code}</DialogTitle>
            <DialogDescription>Foto hasil, catatan singkat, dan tanda tangan pelanggan wajib diisi.</DialogDescription>
          </DialogHeader>
          <button type="button" onClick={() => fileRef.current?.click()} className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-sm font-semibold text-slate-500 transition-[border-color,background-color] duration-150 hover:border-[#059669] hover:bg-emerald-50" data-testid="quick-complete-photo-button">
            {previewUrl ? <img src={previewUrl} alt="Foto hasil" className="absolute inset-0 size-full object-cover" data-testid="quick-complete-photo-preview" /> : <span className="flex flex-col items-center gap-2"><ImagePlus className="size-7" />Ambil foto hasil perbaikan</span>}
          </button>
          <div>
            <label htmlFor="quick-work-note" className="text-sm font-semibold text-slate-700">Catatan pengerjaan <span className="text-red-600">*</span></label>
            <Textarea id="quick-work-note" value={workNote} onChange={(event) => setWorkNote(event.target.value.slice(0, 1000))} placeholder="Contoh: Ganti termostat, kulkas sudah dingin kembali." className="mt-2 min-h-20" data-testid="quick-complete-note-textarea" />
          </div>
          {completing && <SignaturePad key={completing.id} value={signature} onChange={setSignature} testIdPrefix="quick-complete" />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeComplete} disabled={finish.isPending} data-testid="quick-complete-cancel-button">Batal</Button>
            <Button type="button" onClick={() => completing && photoFile && finish.mutate({ id: completing.id, file: photoFile, note: workNote.trim(), sign: signature })} disabled={!photoFile || workNote.trim().length < 3 || !signatureReady(signature, !isOperator) || finish.isPending} className="bg-[#059669] hover:bg-[#047857]" data-testid="quick-complete-submit-button">
              {finish.isPending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}Tandai selesai
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {stops.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center" data-testid="daily-route-empty">
          <Route className="mx-auto size-8 text-slate-300" />
          <p className="mt-3 font-heading font-bold text-slate-800">{route.isLoading ? "Memuat rute..." : route.isError ? "Rute belum bisa dimuat" : "Tidak ada kunjungan di hari ini"}</p>
        </div>
      )}
    </div>
  );
}
