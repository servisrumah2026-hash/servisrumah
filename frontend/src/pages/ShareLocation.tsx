import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Crosshair, Home, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";

import { useGpsDetect } from "@/components/LocationShare";
import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiGet, apiPut } from "@/lib/api";
import type { GeoPoint, LocationRequestInfo } from "@/lib/servis";

/** Opened by the person at the house: one tap shares this phone's GPS into the booker's form. */
export default function ShareLocationPage() {
  const { token = "" } = useParams();
  const queryClient = useQueryClient();
  const key = ["location-request", token];
  const info = useQuery({ queryKey: key, queryFn: () => apiGet<LocationRequestInfo>(`/location-requests/${token}`), retry: false });
  const share = useMutation({
    mutationFn: (point: GeoPoint) => apiPut<LocationRequestInfo>(`/location-requests/${token}`, { ...point }),
    onSuccess: (data) => { queryClient.setQueryData(key, data); toast.success("Lokasi terkirim ke pemesan"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Lokasi belum terkirim, coba lagi")),
  });
  const { detect, locating } = useGpsDetect((point) => share.mutate(point));
  const busy = locating || share.isPending;
  const data = info.data;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-5 py-10" data-testid="share-location-page">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]"><Home className="size-4" />ServisRumah</p>
        <h1 className="mt-3 font-heading text-2xl font-bold text-slate-950" data-testid="share-location-title">Bagikan lokasi rumah ini</h1>
        <p className="mt-2 text-sm text-slate-500">Seseorang memesan teknisi ke rumah tempat Anda berada. Bagikan lokasinya agar teknisi datang ke titik yang tepat.</p>

        {info.isLoading && <div className="mt-6 flex justify-center"><Loader2 className="size-5 animate-spin text-slate-400" /></div>}
        {info.isError && <p className="mt-6 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" data-testid="share-location-error">{apiErrorMessage(info.error, "Link lokasi tidak ditemukan")}</p>}
        {data && (
          <div className="mt-5 space-y-4">
            {data.address && <p className="flex gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700" data-testid="share-location-address"><MapPin className="mt-0.5 size-4 shrink-0 text-[#0F52BA]" />{data.address}</p>}
            {data.status === "expired" && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800" data-testid="share-location-expired">Link ini sudah kedaluwarsa. Minta pemesan membuat link baru.</p>}
            {data.status === "shared" && (
              <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-700" data-testid="share-location-done"><CheckCircle2 className="size-4" />Terima kasih! Lokasi sudah diterima pemesan.</p>
            )}
            {data.status !== "expired" && (
              <Button type="button" onClick={detect} disabled={busy} className="h-11 w-full bg-[#0F52BA] text-base hover:bg-[#0B3C88]" data-testid="share-location-button">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}{data.status === "shared" ? "Kirim ulang lokasi" : "Bagikan lokasi rumah ini"}
              </Button>
            )}
            <p className="text-xs text-slate-400">Pastikan Anda sedang berada di rumah tersebut dan GPS HP aktif. Lokasi hanya dipakai untuk kunjungan teknisi.</p>
          </div>
        )}
      </div>
    </main>
  );
}
