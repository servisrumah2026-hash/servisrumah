import { useState } from "react";
import { Crosshair, ExternalLink, Loader2, MapPin, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { googleMapEmbedUrl, mapsSearchUrl, type GeoPoint } from "@/lib/servis";

const GEO_ERRORS: Record<number, string> = {
  1: "Izin lokasi ditolak. Aktifkan izin lokasi di browser, lalu coba lagi.",
  2: "Lokasi belum terdeteksi. Pastikan GPS aktif dan coba lagi.",
  3: "Deteksi lokasi terlalu lama. Coba lagi di tempat terbuka.",
};

/** Customer shares their GPS pin while booking; shown on Google Maps so they can confirm it. */
export function LocationShare({ value, onChange }: { value: GeoPoint | null; onChange: (point: GeoPoint | null) => void }) {
  const [locating, setLocating] = useState(false);

  const detect = () => {
    if (!("geolocation" in navigator)) return void toast.error("Perangkat ini tidak mendukung deteksi lokasi");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onChange({ lat: Number(position.coords.latitude.toFixed(6)), lng: Number(position.coords.longitude.toFixed(6)), accuracy: Math.round(position.coords.accuracy) });
        toast.success("Lokasi terdeteksi");
      },
      (error) => {
        setLocating(false);
        toast.error(GEO_ERRORS[error.code] ?? "Lokasi belum bisa dideteksi");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3" data-testid="location-share">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><MapPin className="size-4 text-[#0F52BA]" />Lokasi di peta <span className="font-normal text-slate-400">(disarankan)</span></p>
          <p className="text-xs text-slate-500" data-testid="location-share-hint">{value ? `Akurasi sekitar ${value.accuracy ?? "?"} m · teknisi memakai titik ini untuk rute` : "Bagikan lokasi agar teknisi bisa langsung membuat rute ke rumah Anda."}</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" onClick={detect} disabled={locating} variant={value ? "outline" : "default"} className={value ? "h-9" : "h-9 bg-[#0F52BA] hover:bg-[#0B3C88]"} data-testid="location-share-button">
            {locating ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}{value ? "Perbarui" : "Bagikan lokasi"}
          </Button>
          {value && <Button type="button" variant="ghost" onClick={() => onChange(null)} className="h-9 px-2 text-slate-500" aria-label="Hapus lokasi" data-testid="location-share-remove"><X className="size-4" /></Button>}
        </div>
      </div>
      {value && (
        <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-white animate-reveal-up">
          <iframe title="Lokasi Anda di Google Maps" src={googleMapEmbedUrl(value.lat, value.lng)} className="h-48 w-full" loading="lazy" referrerPolicy="no-referrer-when-downgrade" data-testid="location-share-map" />
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
            <span className="font-mono text-slate-500" data-testid="location-share-coords">{value.lat}, {value.lng}</span>
            <a href={mapsSearchUrl(`${value.lat},${value.lng}`)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-[#0F52BA] hover:underline" data-testid="location-share-open-maps">Buka di Google Maps <ExternalLink className="size-3" /></a>
          </div>
        </div>
      )}
    </div>
  );
}
