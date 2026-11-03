import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BellRing, Camera, CheckCircle2, ClipboardList, MapPin, Smartphone } from "lucide-react";

import { InstallStaffApp } from "@/components/InstallStaffApp";
import { PushNotificationsCard } from "@/components/PushNotificationsCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { TechnicianUser } from "@/lib/servis";

const FLOW = ["Terima pekerjaan", "Berangkat", "Mulai kerja", "Isi biaya & foto", "Selesai + tanda tangan"];

const STEPS = [
  { icon: Smartphone, title: "Pasang aplikasi di HP", text: "Buka panel dari ikon di layar utama — tidak perlu mengetik alamat lagi." },
  { icon: BellRing, title: "Nyalakan notifikasi", text: "HP berbunyi saat ada pekerjaan baru, jadwal berubah, dan 30 menit sebelum berangkat." },
  { icon: ClipboardList, title: "Cara mengerjakan pesanan", text: "Setiap kunjungan melewati langkah berikut. Ketuk tombolnya di kartu pekerjaan." },
  { icon: Camera, title: "Lengkapi profil & lokasi", text: "Pelanggan melihat foto dan nama Anda di halaman lacak, jadi pasang foto yang jelas." },
] as const;

/** First-login guide for a new technician; shown once, after the forced password change. */
export function TechnicianWelcome({ user }: { user: TechnicianUser }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const done = useMutation({
    mutationFn: () => apiPost<TechnicianUser>("/auth/me/welcomed"),
    onSuccess: (updated) => queryClient.setQueryData(["auth", "me"], updated),
  });
  const current = STEPS[step];
  const Icon = current.icon;
  const last = step === STEPS.length - 1;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) done.mutate(); }}>
      <DialogContent className="sm:max-w-lg" data-testid="technician-welcome-dialog">
        <DialogHeader>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]">Selamat bergabung, {user.name.split(" ")[0]}!</p>
          <DialogTitle className="flex items-center gap-2.5 font-heading text-xl" data-testid="technician-welcome-title">
            <span className="flex size-9 items-center justify-center rounded-xl bg-blue-50 text-[#0F52BA]"><Icon className="size-5" /></span>
            {step + 1}. {current.title}
          </DialogTitle>
          <DialogDescription>{current.text}</DialogDescription>
        </DialogHeader>

        <div className="min-h-32" data-testid={`technician-welcome-step-${step + 1}`}>
          {step === 0 && <InstallStaffApp variant="banner" />}
          {step === 1 && <div className="-mt-5"><PushNotificationsCard /></div>}
          {step === 2 && (
            <ol className="space-y-2">
              {FLOW.map((label, index) => (
                <li key={label} className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
                  <span className="flex size-6 items-center justify-center rounded-full bg-[#0F52BA] text-xs text-white">{index + 1}</span>{label}
                </li>
              ))}
            </ol>
          )}
          {step === 3 && (
            <ul className="space-y-2 text-sm text-slate-700">
              <li className="flex items-start gap-3 rounded-lg bg-slate-50 px-3 py-2.5"><Camera className="mt-0.5 size-4 text-[#0F52BA]" />Ketuk foto/inisial di kanan atas → <b>Ganti foto</b>.</li>
              <li className="flex items-start gap-3 rounded-lg bg-slate-50 px-3 py-2.5"><MapPin className="mt-0.5 size-4 text-[#0F52BA]" />Saat berangkat, izinkan <b>berbagi lokasi</b> agar pelanggan tahu perkiraan tiba.</li>
              <li className="flex items-start gap-3 rounded-lg bg-slate-50 px-3 py-2.5"><CheckCircle2 className="mt-0.5 size-4 text-[#059669]" />Libur atau berhalangan? Ajukan lewat tab <b>Kalender → Libur</b> supaya pekerjaan dipindah otomatis.</li>
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <div className="flex gap-1.5" aria-hidden>
            {STEPS.map((_, index) => <span key={index} className={cn("h-1.5 rounded-full transition-[width,background-color] duration-200", index === step ? "w-6 bg-[#0F52BA]" : "w-1.5 bg-slate-200")} />)}
          </div>
          <div className="flex gap-2">
            {!last && <Button type="button" variant="ghost" onClick={() => done.mutate()} className="text-slate-500" data-testid="technician-welcome-skip-button">Lewati</Button>}
            <Button type="button" disabled={done.isPending} onClick={() => (last ? done.mutate() : setStep((s) => s + 1))} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="technician-welcome-next-button">
              {last ? "Mulai bekerja" : "Lanjut"}<ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
