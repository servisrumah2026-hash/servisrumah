import { Car, MapPin } from "lucide-react";

import { formatKm, formatTime, mapsSearchUrl, type ServiceRequest } from "@/lib/servis";

function minutesAgo(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return minutes === 0 ? "baru saja" : `${minutes} menit lalu`;
}

/** Customer view while the technician is on the way: Google ETA when available, else last shared position. */
export function EtaCard({ request }: { request: ServiceRequest }) {
  if (request.status !== "on_the_way") return null;
  const live = request.live_eta;
  return (
    <div className="overflow-hidden rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-4" data-testid="eta-card">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#0F52BA]">
        <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#0F52BA] opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-[#0F52BA]" /></span>
        {request.technician_name ?? "Teknisi"} dalam perjalanan
      </p>
      {live?.arrival_at && live.eta_seconds !== null ? (
        <div className="mt-2">
          <p className="font-heading text-2xl font-bold text-slate-950" data-testid="eta-arrival">Tiba ± {formatTime(live.arrival_at)}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-600" data-testid="eta-detail">
            <Car className="size-4" />{Math.max(1, Math.round(live.eta_seconds / 60))} menit lagi{live.distance_meters ? ` · ${formatKm(live.distance_meters)}` : ""}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-600" data-testid="eta-unavailable">
          {live ? "Perkiraan jam tiba belum tersedia, tetapi lokasi teknisi sedang dibagikan." : "Menunggu lokasi teknisi dibagikan..."}
        </p>
      )}
      {live && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span data-testid="eta-updated">Lokasi diperbarui {minutesAgo(live.updated_at)}</span>
          <a href={mapsSearchUrl(`${live.lat},${live.lng}`)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-[#0F52BA] hover:underline" data-testid="eta-map-link"><MapPin className="size-3.5" />Lihat posisi teknisi</a>
        </p>
      )}
    </div>
  );
}
