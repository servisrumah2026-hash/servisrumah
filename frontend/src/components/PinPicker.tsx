import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiErrorMessage, apiGet } from "@/lib/api";
import type { GeoPoint, PlaceResult } from "@/lib/servis";

const JAKARTA: [number, number] = [-6.2, 106.8167];
// Inline div icon: Leaflet's default PNG marker paths break under Vite bundling.
const pinIcon = L.divIcon({
  className: "",
  html: `<div style="width:30px;height:30px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#0F52BA;border:3px solid #fff;box-shadow:0 6px 14px -4px rgba(15,23,42,.55)"></div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 30],
});

function MapEvents({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (event) => onPick(event.latlng.lat, event.latlng.lng) });
  return null;
}

function FlyTo({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.setView(target, 17);
  }, [target, map]);
  return null;
}

/** Search an address, then tap or drag the pin onto the exact house — for bookings made away from the appliance. */
export default function PinPicker({ value, onChange, address }: { value: GeoPoint | null; onChange: (point: GeoPoint) => void; address: string }) {
  const [query, setQuery] = useState(address);
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);
  const position: [number, number] | null = value ? [value.lat, value.lng] : null;

  const pick = (lat: number, lng: number) => onChange({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), accuracy: null, source: "pin" });

  const search = useMutation({
    mutationFn: (q: string) => apiGet<PlaceResult[]>(`/location/search?q=${encodeURIComponent(q)}`),
    onSuccess: (rows) => {
      setResults(rows);
      if (rows.length === 0) toast.warning("Alamat tidak ditemukan. Coba nama jalan atau kelurahan saja, lalu geser pin");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Pencarian alamat gagal")),
  });

  const runSearch = () => {
    if (query.trim().length >= 3) search.mutate(query.trim());
  };

  const choose = (row: PlaceResult) => {
    pick(row.lat, row.lng);
    setFlyTarget([row.lat, row.lng]);
    setResults([]);
  };

  return (
    <div className="space-y-2" data-testid="pin-picker">
      {/* Not a <form>: this sits inside the booking form, and nested forms would submit the wizard. */}
      <div className="flex gap-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); runSearch(); } }}
          placeholder="Cari jalan, perumahan, atau kelurahan"
          className="h-9 bg-white"
          data-testid="pin-picker-search-input"
        />
        <Button type="button" onClick={runSearch} variant="outline" className="h-9" disabled={search.isPending || query.trim().length < 3} data-testid="pin-picker-search-button">
          {search.isPending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}Cari
        </Button>
      </div>
      {results.length > 0 && (
        <ul className="max-h-40 overflow-auto rounded-lg border border-slate-200 bg-white text-xs" data-testid="pin-picker-results">
          {results.map((row, index) => (
            <li key={`${row.lat}-${row.lng}`}>
              <button type="button" onClick={() => choose(row)} className="w-full px-3 py-2 text-left transition-colors duration-150 hover:bg-blue-50" data-testid={`pin-picker-result-${index}`}>{row.label}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative isolate h-60 overflow-hidden rounded-lg border border-slate-200" data-testid="pin-picker-map">
        <MapContainer center={position ?? JAKARTA} zoom={position ? 17 : 11} scrollWheelZoom={false} className="size-full">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <MapEvents onPick={pick} />
          <FlyTo target={flyTarget} />
          {position && (
            <Marker
              position={position}
              icon={pinIcon}
              draggable
              eventHandlers={{ dragend: (event) => { const point = (event.target as L.Marker).getLatLng(); pick(point.lat, point.lng); } }}
            />
          )}
        </MapContainer>
      </div>
      <p className="text-xs text-slate-500" data-testid="pin-picker-hint">
        {position ? <>Pin terpasang di <span className="font-mono">{value?.lat}, {value?.lng}</span> · geser pin bila belum tepat di rumah tujuan</> : "Cari alamat atau ketuk peta tepat di rumah tempat alat berada."}
      </p>
    </div>
  );
}
