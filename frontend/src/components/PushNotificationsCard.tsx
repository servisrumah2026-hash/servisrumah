import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, BellRing, Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import type { PushConfig, PushTestResult } from "@/lib/servis";
import { isIos, isStandalone } from "@/lib/staffPwa";

function toKey(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

const supported = typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!supported) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration ? registration.pushManager.getSubscription() : null;
}

/** Technician turns on phone notifications for new jobs and schedule changes. */
export function PushNotificationsCard({ operator = false, hint }: { operator?: boolean; hint?: string }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const config = useQuery({ queryKey: ["push-config"], queryFn: () => apiGet<PushConfig>("/push/config") });
  const subscribed = useQuery({ queryKey: ["push-local"], queryFn: async () => (await currentSubscription()) !== null && Notification.permission === "granted" });
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["push-config"] }), queryClient.invalidateQueries({ queryKey: ["push-local"] })]);

  const test = useMutation({
    mutationFn: () => apiPost<PushTestResult>("/push/test"),
    onSuccess: (result) => (result.sent > 0 ? toast.success("Notifikasi uji dikirim ke HP ini") : toast.error("Belum ada HP yang terhubung, aktifkan ulang notifikasi")),
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal mengirim notifikasi uji")),
  });

  async function enable() {
    if (!config.data) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Izin notifikasi ditolak. Buka pengaturan browser untuk mengizinkannya.");
      const registration = await navigator.serviceWorker.register("/sw-tim.js");
      await navigator.serviceWorker.ready;
      const subscription = (await registration.pushManager.getSubscription())
        ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(config.data.public_key) }));
      const json = subscription.toJSON();
      await apiPost<PushConfig>("/push/subscribe", { endpoint: json.endpoint ?? "", keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" } });
      await refresh();
      toast.success("Notifikasi HP aktif");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Notifikasi tidak bisa diaktifkan di perangkat ini");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const subscription = await currentSubscription();
      if (subscription) {
        await apiPost<PushConfig>("/push/unsubscribe", { endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      await refresh();
      toast.success("Notifikasi HP dimatikan");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Gagal mematikan notifikasi"));
    } finally {
      setBusy(false);
    }
  }

  const needsInstall = isIos() && !isStandalone();
  const on = subscribed.data === true;

  return (
    <section className="mt-5 flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between" data-testid="push-card">
      <div className="flex items-start gap-3">
        <span className={on ? "flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#D1FAE5] text-[#065F46]" : "flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0F52BA]"}>
          {on ? <BellRing className="size-5" /> : <BellOff className="size-5" />}
        </span>
        <div>
          <p className="font-heading font-bold text-slate-950" data-testid="push-card-title">{on ? "Notifikasi HP aktif" : "Nyalakan notifikasi HP"}</p>
          <p className="text-sm text-slate-600" data-testid="push-card-status">
            {!supported
              ? "Browser ini belum mendukung notifikasi. Pakai Chrome di Android atau aplikasi ServisRumah Tim di iPhone."
              : needsInstall
                ? "Di iPhone, pasang dulu aplikasi ServisRumah Tim ke layar utama lalu buka dari ikonnya."
                : hint
                  ? hint
                  : on
                  ? operator ? "HP ini akan berbunyi saat ada pesanan baru yang butuh teknisi." : "HP ini akan berbunyi saat ada pekerjaan baru, jadwal berubah, dan 30 menit sebelum waktunya berangkat."
                  : operator ? "Dapat kabar langsung saat ada pesanan baru yang perlu dipilihkan teknisi, meski aplikasi tertutup." : "Dapat kabar saat ada pekerjaan baru, jadwal berubah, dan pengingat 30 menit sebelum berangkat."}
          </p>
        </div>
      </div>
      {supported && !needsInstall && (
        <div className="flex shrink-0 gap-2">
          {on ? (
            <>
              <Button type="button" variant="outline" onClick={() => test.mutate()} disabled={test.isPending} data-testid="push-test-button">
                {test.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Coba
              </Button>
              <Button type="button" variant="ghost" onClick={() => void disable()} disabled={busy} className="text-slate-600" data-testid="push-disable-button">Matikan</Button>
            </>
          ) : (
            <Button type="button" onClick={() => void enable()} disabled={busy || !config.data} className="bg-[#0F52BA] hover:bg-[#0B3F91]" data-testid="push-enable-button">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <BellRing className="size-4" />}Aktifkan notifikasi
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
