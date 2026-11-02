import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import { AlertTriangle, Car, MapPinned } from "lucide-react";

import { apiGet } from "@/lib/api";
import { TIME_SLOT_LABELS, formatTime, type LiveTechnician, type MapStop, type MapStops } from "@/lib/servis";

const PALETTE = ["#0F52BA", "#059669", "#D97706", "#9333EA", "#DC2626", "#0891B2"];
const UNASSIGNED_COLOR = "#64748B";
const colorFor = (techId: string | null, techIds: string[]) => (techId ? PALETTE[techIds.indexOf(techId) % PALETTE.length] : UNASSIGNED_COLOR);
// Numbered pin for a visit address; done visits are faded.
const stopIcon = (label: string, color: string, done: boolean) =>
  L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:6px;background:#fff;color:${color};font:800 11px/1 system-ui;border:2px solid ${color};opacity:${done ? 0.5 : 1};box-shadow:0 3px 8px -2px rgba(15,23,42,.35)">${label}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });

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

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((point) => point.join(":")).join(",");
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) map.setView(points[0], 14);
    else map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
    // Refit only when the set of technicians changes, not on every position tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/** Operator: technicians currently on the way, from the positions their phones share. */
export function LiveMap() {
  const live = useQuery({ queryKey: ["technician-live-map"], queryFn: () => apiGet<LiveTechnician[]>("/technician/live-map"), refetchInterval: 15000 });
  const items = live.isError ? [] : live.data ?? [];
  const [date, setDate] = useState<string | null>(null);
  const stopsQuery = useQuery({
    queryKey: ["technician-map-stops", date],
    queryFn: () => apiGet<MapStops>(`/technician/map-stops${date ? `?date=${date}` : ""}`),
    refetchInterval: 60000,
  });
  const stopsData = stopsQuery.isError ? undefined : stopsQuery.data;
  const stops = stopsData?.stops ?? [];
  const placed = stops.filter((stop): stop is MapStop & { lat: number; lng: number } => stop.lat !== null && stop.lng !== null);
  const techIds = [...new Set(stops.map((stop) => stop.technician_id).filter((id): id is string => Boolean(id)))].sort();
  const routes = techIds.map((techId) => ({
    techId,
    points: placed.filter((stop) => stop.technician_id === techId).map((stop) => [stop.lat, stop.lng] as [number, number]),
  }));
  const fitPoints: [number, number][] = [...items.map((item) => [item.lat, item.lng] as [number, number]), ...placed.map((stop) => [stop.lat, stop.lng] as [number, number])];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]" data-testid="live-map">
      <div className="relative isolate h-[420px] overflow-hidden rounded-xl border border-slate-200 shadow-sm lg:h-[560px]" data-testid="live-map-canvas">
        <MapContainer center={JAKARTA} zoom={11} scrollWheelZoom className="size-full">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {routes.map((route) => route.points.length > 1 && (
            <Polyline key={route.techId} positions={route.points} pathOptions={{ color: colorFor(route.techId, techIds), weight: 3, opacity: 0.7, dashArray: "6 6" }} />
          ))}
          {placed.map((stop) => (
            <Marker key={`stop-${stop.request_id}`} position={[stop.lat, stop.lng]} icon={stopIcon(stop.order ? String(stop.order) : "?", colorFor(stop.technician_id, techIds), stop.status === "completed")}>
              <Popup>
                <strong>{stop.order ? `#${stop.order} ` : ""}{stop.customer_name}</strong> · {stop.request_code}
                <br />{stop.address}
                <br />{TIME_SLOT_LABELS[stop.time_slot]} · {stop.technician_name ?? "Belum ditugaskan"}
              </Popup>
            </Marker>
          ))}
          {items.map((item) => (
            <Marker key={item.request_id} position={[item.lat, item.lng]} icon={techIcon(item.technician_name)}>
              <Popup>
                <strong>{item.technician_name}</strong> → {item.customer_name}
                <br />{item.request_code} · {item.address}
                <br />{item.arrival_at ? `Tiba ± ${formatTime(item.arrival_at)}` : "Estimasi belum tersedia"} · lokasi {minutesAgo(item.updated_at)}
              </Popup>
            </Marker>
          ))}
          <FitBounds points={fitPoints} />
        </MapContainer>
        {items.length === 0 && placed.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center">
            <p className="rounded-xl bg-white/90 px-4 py-3 text-sm font-semibold text-slate-600 shadow-sm backdrop-blur" data-testid="live-map-empty">
              {live.isLoading ? "Memuat lokasi..." : live.isError ? "Lokasi belum bisa dimuat" : "Belum ada teknisi dalam perjalanan atau alamat yang bisa dipetakan"}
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

        <div className="flex items-center justify-between gap-2 pt-3">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Kunjungan · {stops.length}</p>
          <input type="date" value={date ?? stopsData?.date ?? ""} onChange={(event) => setDate(event.target.value || null)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs outline-none focus:border-[#0F52BA]" data-testid="live-map-date-input" />
        </div>
        {stopsData?.geocoding_message && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid="live-map-geocoding-message">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{stopsData.geocoding_message}
          </p>
        )}
        {techIds.map((techId) => {
          const mine = stops.filter((stop) => stop.technician_id === techId);
          return (
            <div key={techId} className="rounded-xl border border-slate-200 bg-white p-3" data-testid={`live-map-route-${techId}`}>
              <p className="flex items-center gap-2 text-sm font-bold text-slate-900"><span className="size-2.5 rounded-full" style={{ background: colorFor(techId, techIds) }} />{mine[0]?.technician_name}</p>
              <ol className="mt-1.5 space-y-1">
                {mine.map((stop) => (
                  <li key={stop.request_id} className={stop.status === "completed" ? "text-xs text-slate-400 line-through" : "text-xs text-slate-600"} data-testid={`live-map-stop-${stop.request_id}`}>
                    {stop.order}. {stop.customer_name} · <span className="text-slate-400">{stop.address}</span>{stop.lat === null && <span className="ml-1 text-amber-700">(belum di peta)</span>}
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
        {stops.some((stop) => !stop.technician_id) && (
          <p className="text-xs text-slate-500" data-testid="live-map-unassigned">{stops.filter((stop) => !stop.technician_id).length} kunjungan belum ditugaskan (pin abu-abu).</p>
        )}
      </div>
    </div>
  );
}
