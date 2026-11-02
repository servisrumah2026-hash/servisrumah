import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LocateFixed, LocateOff } from "lucide-react";

import { apiGet, apiPost } from "@/lib/api";
import type { LocationUpdate, ServiceRequest } from "@/lib/servis";

const SEND_EVERY_MS = 30000;

/**
 * Technician only: while any of their visits is "on the way", watch the phone's GPS and post it
 * every ~30 s so the customer sees an ETA. Stops by itself once the visit moves on.
 * Only runs while this page is open (browser limitation).
 */
export function LocationSharer() {
  const onTheWay = useQuery({
    queryKey: ["technician-requests", "on_the_way", "", false],
    queryFn: () => apiGet<ServiceRequest[]>("/technician/requests?status=on_the_way"),
    refetchInterval: 30000,
  });
  const targets = onTheWay.isError ? [] : onTheWay.data ?? [];
  const ids = targets.map((request) => request.id).join(",");
  const [state, setState] = useState<"idle" | "sharing" | "denied" | "unsupported">("idle");
  const lastSent = useRef(0);

  useEffect(() => {
    if (!ids) return;
    if (!("geolocation" in navigator)) {
      setState("unsupported");
      return;
    }
    lastSent.current = 0;
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        setState("sharing");
        if (Date.now() - lastSent.current < SEND_EVERY_MS) return;
        lastSent.current = Date.now();
        const payload: LocationUpdate = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy ?? null };
        for (const id of ids.split(",")) void apiPost(`/technician/requests/${id}/location`, payload).catch(() => undefined);
      },
      (error) => setState(error.code === error.PERMISSION_DENIED ? "denied" : "idle"),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [ids]);

  if (!ids) return null;
  const codes = targets.map((request) => request.request_code).join(", ");
  if (state === "denied" || state === "unsupported") {
    return (
      <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="location-sharer-denied">
        <LocateOff className="mt-0.5 size-4 shrink-0" />
        <span>Lokasi tidak bisa dibagikan untuk {codes}. Izinkan akses lokasi di browser agar pelanggan melihat estimasi tiba.</span>
      </div>
    );
  }
  return (
    <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-[#0B3C88]" data-testid="location-sharer-active">
      <LocateFixed className="mt-0.5 size-4 shrink-0 animate-pulse" />
      <span>{state === "sharing" ? "Membagikan lokasi ke pelanggan" : "Menyiapkan lokasi untuk"} {codes}. Biarkan halaman ini terbuka selama perjalanan.</span>
    </div>
  );
}
