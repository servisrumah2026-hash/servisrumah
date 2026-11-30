import { lazy, Suspense, useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Copy, Crosshair, ExternalLink, Link2, Loader2, MapPin, MapPinned, Send, Users, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { LOCATION_SOURCE_LABELS, googleMapEmbedUrl, mapsSearchUrl, type GeoPoint, type LocationRequestCreated, type LocationRequestInfo } from "@/lib/servis";

const PinPicker = lazy(() => import("@/components/PinPicker"));

const GEO_ERRORS: Record<number, string> = {
  1: "Izin lokasi ditolak. Aktifkan izin lokasi di browser, lalu coba lagi.",
  2: "Lokasi belum terdeteksi. Pastikan GPS aktif dan coba lagi.",
  3: "Deteksi lokasi terlalu lama. Coba lagi di tempat terbuka.",
};

type Mode = "gps" | "pin" | "link" | "occupant";

/** Detect the current phone's GPS position (shared by the booking form and the occupant page). */
export function useGpsDetect(onPoint: (point: GeoPoint) => void) {
  const [locating, setLocating] = useState(false);
  const detect = () => {
    if (!("geolocation" in navigator)) return void toast.error("Perangkat ini tidak mendukung deteksi lokasi");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onPoint({ lat: Number(position.coords.latitude.toFixed(6)), lng: Number(position.coords.longitude.toFixed(6)), accuracy: Math.round(position.coords.accuracy), source: "gps" });
      },
      (error) => {
        setLocating(false);
        toast.error(GEO_ERRORS[error.code] ?? "Lokasi belum bisa dideteksi");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };
  return { detect, locating };
}

function GpsMode({ onChange }: { onChange: (point: GeoPoint) => void }) {
  const { detect, locating } = useGpsDetect((point) => { onChange(point); toast.success("Lokasi terdeteksi"); });
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Pilih ini bila Anda sedang berada di rumah tempat alat berada.</p>
      <Button type="button" onClick={detect} disabled={locating} className="h-9 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="location-share-button">
        {locating ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}Pakai lokasi saya sekarang
      </Button>
    </div>
  );
}

function LinkMode({ onChange }: { onChange: (point: GeoPoint) => void }) {
  const [url, setUrl] = useState("");
  const resolve = useMutation({
    mutationFn: (link: string) => apiPost<GeoPoint>("/location/resolve-link", { url: link }),
    onSuccess: (point) => { onChange(point); toast.success("Titik dari link Google Maps terbaca"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Link belum bisa dibaca")),
  });
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Minta penghuni rumah membuka Google Maps → ketuk titik biru → <b>Bagikan</b>, lalu tempel link-nya di sini.</p>
      <div className="flex gap-2">
        <Input value={url} onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (url.trim().length >= 3) resolve.mutate(url.trim()); } }} placeholder="https://maps.app.goo.gl/…" className="h-9 bg-white" data-testid="location-link-input" />
        <Button type="button" onClick={() => resolve.mutate(url.trim())} disabled={resolve.isPending || url.trim().length < 3} className="h-9 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="location-link-submit">
          {resolve.isPending ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}Pakai link
        </Button>
      </div>
    </div>
  );
}

function OccupantMode({ onChange, address }: { onChange: (point: GeoPoint) => void; address: string }) {
  const [token, setToken] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => apiPost<LocationRequestCreated>("/location-requests", { address }),
    onSuccess: (data) => setToken(data.token),
    onError: (error) => toast.error(apiErrorMessage(error, "Link belum bisa dibuat")),
  });
  const info = useQuery({
    queryKey: ["location-request", token],
    queryFn: () => apiGet<LocationRequestInfo>(`/location-requests/${token}`),
    enabled: Boolean(token),
    refetchInterval: (query) => (query.state.data?.status === "waiting" ? 4000 : false),
  });
  const shared = info.data?.location ?? null;
  useEffect(() => {
    if (shared) { onChange(shared); toast.success("Penghuni rumah sudah membagikan lokasi"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared?.lat, shared?.lng]);

  const link = token ? `${window.location.origin}/bagikan-lokasi/${token}` : "";
  const message = `Halo, saya memesan teknisi ServisRumah ke rumah ini. Mohon buka link berikut saat berada di rumah, lalu ketuk "Bagikan lokasi rumah ini" agar teknisi tidak salah alamat:\n${link}`;

  if (!token) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-slate-500">Kami buatkan link khusus. Kirim ke orang yang ada di rumah; begitu dia membukanya dan membagikan lokasi, titik langsung masuk ke form ini.</p>
        <Button type="button" onClick={() => create.mutate()} disabled={create.isPending} className="h-9 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="location-occupant-create">
          {create.isPending ? <Loader2 className="size-4 animate-spin" /> : <Users className="size-4" />}Buat link untuk penghuni
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-2" data-testid="location-occupant-panel">
      <div className="flex flex-wrap gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#059669] px-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#047857]" data-testid="location-occupant-whatsapp">
          <Send className="size-4" />Kirim lewat WhatsApp
        </a>
        <Button type="button" variant="outline" className="h-9" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Link disalin"), () => toast.error("Gagal menyalin"))} data-testid="location-occupant-copy">
          <Copy className="size-4" />Salin link
        </Button>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-slate-500" data-testid="location-occupant-status">
        {info.data?.status === "shared" ? <><CheckCircle2 className="size-3.5 text-emerald-600" />Lokasi sudah diterima dari penghuni rumah</>
          : info.data?.status === "expired" ? "Link kedaluwarsa, buat link baru"
          : <><Loader2 className="size-3.5 animate-spin" />Menunggu penghuni rumah membagikan lokasi… biarkan halaman ini terbuka</>}
      </p>
    </div>
  );
}

/** Booking: the visit point is required — set by own GPS, a map pin, a Google Maps link, or the person at the house. */
export function LocationShare({ value, onChange, address }: { value: GeoPoint | null; onChange: (point: GeoPoint | null) => void; address: string }) {
  const [mode, setMode] = useState<Mode>("gps");

  return (
    <div className={`rounded-xl border p-3 transition-colors duration-200 ${value ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-slate-50/70"}`} data-testid="location-share">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><MapPin className="size-4 text-[#0F52BA]" />Titik lokasi alat <span className="font-normal text-rose-500" data-testid="location-share-required">(wajib)</span></p>
          <p className="text-xs text-slate-500" data-testid="location-share-hint">
            {value ? `${LOCATION_SOURCE_LABELS[value.source ?? ""]}${value.accuracy ? ` · akurasi sekitar ${value.accuracy} m` : ""} · teknisi memakai titik ini untuk rute` : "Tentukan titik rumah tempat alat berada — tidak harus lokasi Anda sekarang."}
          </p>
        </div>
        {value && <Button type="button" variant="ghost" onClick={() => onChange(null)} className="h-8 px-2 text-slate-500" aria-label="Hapus lokasi" data-testid="location-share-remove"><X className="size-4" /></Button>}
      </div>

      <Tabs value={mode} onValueChange={(next) => setMode(next as Mode)} className="mt-3">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-4" data-testid="location-mode-tabs">
          <TabsTrigger value="gps" className="text-xs" data-testid="location-mode-gps"><Crosshair className="size-3.5" />Saya di lokasi</TabsTrigger>
          <TabsTrigger value="pin" className="text-xs" data-testid="location-mode-pin"><MapPinned className="size-3.5" />Geser pin</TabsTrigger>
          <TabsTrigger value="link" className="text-xs" data-testid="location-mode-link"><Link2 className="size-3.5" />Link Maps</TabsTrigger>
          <TabsTrigger value="occupant" className="text-xs" data-testid="location-mode-occupant"><Users className="size-3.5" />Minta penghuni</TabsTrigger>
        </TabsList>
        <TabsContent value="gps" className="mt-3"><GpsMode onChange={onChange} /></TabsContent>
        <TabsContent value="pin" className="mt-3">
          <Suspense fallback={<div className="flex h-60 items-center justify-center text-xs text-slate-400"><Loader2 className="size-4 animate-spin" /></div>}>
            <PinPicker value={value} onChange={onChange} address={address} />
          </Suspense>
        </TabsContent>
        <TabsContent value="link" className="mt-3"><LinkMode onChange={onChange} /></TabsContent>
        <TabsContent value="occupant" className="mt-3"><OccupantMode onChange={onChange} address={address} /></TabsContent>
      </Tabs>

      {value && mode !== "pin" && (
        <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-white animate-reveal-up">
          <iframe title="Titik lokasi di Google Maps" src={googleMapEmbedUrl(value.lat, value.lng)} className="h-44 w-full" loading="lazy" referrerPolicy="no-referrer-when-downgrade" data-testid="location-share-map" />
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
            <span className="font-mono text-slate-500" data-testid="location-share-coords">{value.lat}, {value.lng}</span>
            <a href={mapsSearchUrl(`${value.lat},${value.lng}`)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-[#0F52BA] hover:underline" data-testid="location-share-open-maps">Buka di Google Maps <ExternalLink className="size-3" /></a>
          </div>
        </div>
      )}
    </div>
  );
}
