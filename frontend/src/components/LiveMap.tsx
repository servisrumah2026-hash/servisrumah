import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Car, MapPinned } from "lucide-react";

import { apiGet } from "@/lib/api";
import { formatTime, type LiveTechnician } from "@/lib/servis";

const JAKARTA: [number, number] = [-6.2, 106.8167];

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
// Inline div icon: avoids Leaflet's default PNG marker paths, which break under Vite bundling.
const techIcon = (name: string) =>
  L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#0F52BA;color:#fff;font:700 12px/1 system-ui;border:3px solid #fff;box-shadow:0 6px 16px -4px rgba(15,23,42,.5)">${initials(name)}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });

function minutesAgo(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return minutes === 0 ? "baru saja" : `${minutes} menit lalu`;
}

function FitBounds({ items }: { items: LiveTechnician[] }) {
  const map = useMap();
  const key = items.map((item) => item.request_id).join(",");
  useEffect(() => {
    if (items.length === 0) return;
    if (items.length === 1) map.setView([items[0].lat, items[0].lng], 14);
    else map.fitBounds(L.latLngBounds(items.map((item) => [item.lat, item.lng] as [number, number])), { padding: [40, 40] });
    // Refit only when the set of technicians changes, not on every position tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/** Operator: technicians currently on the way, from the positions their phones share. */
export function LiveMap() {
  const live = useQuery({ queryKey: ["technician-live-map"], queryFn: () => apiGet<LiveTechnician[]>("/technician/live-map"), refetchInterval: 15000 });
  const items = live.isError ? [] : live.data ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]" data-testid="live-map">
      <div className="relative isolate h-[420px] overflow-hidden rounded-xl border border-slate-200 shadow-sm lg:h-[560px]" data-testid="live-map-canvas">
        <MapContainer center={JAKARTA} zoom={11} scrollWheelZoom className="size-full">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {items.map((item) => (
            <Marker key={item.request_id} position={[item.lat, item.lng]} icon={techIcon(item.technician_name)}>
              <Popup>
                <strong>{item.technician_name}</strong> → {item.customer_name}
                <br />{item.request_code} · {item.address}
                <br />{item.arrival_at ? `Tiba ± ${formatTime(item.arrival_at)}` : "Estimasi belum tersedia"} · lokasi {minutesAgo(item.updated_at)}
              </Popup>
            </Marker>
          ))}
          <FitBounds items={items} />
        </MapContainer>
        {items.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center">
            <p className="rounded-xl bg-white/90 px-4 py-3 text-sm font-semibold text-slate-600 shadow-sm backdrop-blur" data-testid="live-map-empty">
              {live.isLoading ? "Memuat lokasi..." : live.isError ? "Lokasi belum bisa dimuat" : "Tidak ada teknisi yang sedang dalam perjalanan"}
            </p>
          </div>
        )}
      </div>
      <div className="space-y-2.5" data-testid="live-map-list">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500"><MapPinned className="size-3.5" />Dalam perjalanan · {items.length}</p>
        {items.map((item) => (
          <div key={item.request_id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm" data-testid={`live-map-item-${item.request_id}`}>
            <p className="font-heading text-sm font-bold text-slate-900">{item.technician_name}</p>
            <p className="mt-0.5 text-xs text-slate-600">→ {item.customer_name} · <span className="font-mono">{item.request_code}</span></p>
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.address}</p>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#0F52BA]" data-testid={`live-map-eta-${item.request_id}`}>
              <Car className="size-3.5" />{item.arrival_at ? `Tiba ± ${formatTime(item.arrival_at)}` : "Estimasi belum tersedia"}
              <span className="font-normal text-slate-400">· {minutesAgo(item.updated_at)}</span>
            </p>
          </div>
        ))}
        <p className="text-xs text-slate-400">Posisi diperbarui saat aplikasi teknisi terbuka (±30 detik).</p>
      </div>
    </div>
  );
}
