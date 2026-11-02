import { useState } from "react";
import { Download, Share, SquarePlus, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useStaffPwa } from "@/lib/staffPwa";

/** "Pasang di layar utama" for the staff app. Android/desktop Chrome: native prompt; iPhone/other: step-by-step guide. */
export function InstallStaffApp({ variant = "button" }: { variant?: "button" | "banner" }) {
  const pwa = useStaffPwa();
  const [guide, setGuide] = useState(false);
  if (pwa.installed) return null;
  const onClick = async () => {
    if (pwa.canPrompt) {
      if (await pwa.install()) toast.success("ServisRumah Tim dipasang", { description: "Buka dari ikon di layar utama HP Anda." });
      return;
    }
    setGuide(true);
  };
  const trigger = variant === "banner" ? (
    <button type="button" onClick={() => void onClick()} className="flex w-full items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-left transition-[background-color,border-color] duration-150 hover:border-[#0F52BA]/40 hover:bg-blue-50" data-testid="install-staff-app-banner">
      <img src="/tim-icon-192.png" alt="" className="size-10 rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-slate-900">Pasang aplikasi ServisRumah Tim</span>
        <span className="block text-xs text-slate-500">Buka langsung dari layar utama HP, tanpa mengetik alamat.</span>
      </span>
      <Download className="size-4 shrink-0 text-[#0F52BA]" />
    </button>
  ) : (
    <Button type="button" variant="outline" size="lg" aria-label="Pasang aplikasi tim di HP" onClick={() => void onClick()} data-testid="install-staff-app-button"><Smartphone className="size-4" /><span className="hidden sm:inline">Pasang di HP</span></Button>
  );
  return (
    <>
      {trigger}
      <Dialog open={guide} onOpenChange={setGuide}>
        <DialogContent className="sm:max-w-sm" data-testid="install-staff-app-guide">
          <DialogHeader>
            <DialogTitle>Pasang ServisRumah Tim</DialogTitle>
            <DialogDescription>{pwa.ios ? "Di iPhone/iPad, gunakan Safari:" : "Di browser HP Anda:"}</DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm text-slate-700" data-testid="install-staff-app-steps">
            {pwa.ios ? (
              <>
                <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-xs font-bold text-white">1</span><span>Ketuk tombol <Share className="inline size-4 align-text-bottom" /> <strong>Bagikan</strong> di bawah layar.</span></li>
                <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-xs font-bold text-white">2</span><span>Pilih <SquarePlus className="inline size-4 align-text-bottom" /> <strong>Tambah ke Layar Utama</strong>.</span></li>
                <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-xs font-bold text-white">3</span><span>Ketuk <strong>Tambah</strong>. Ikon "SR Tim" muncul di layar utama.</span></li>
              </>
            ) : (
              <>
                <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-xs font-bold text-white">1</span><span>Buka halaman ini di <strong>Chrome</strong>, lalu ketuk menu <strong>⋮</strong> di kanan atas.</span></li>
                <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-xs font-bold text-white">2</span><span>Pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</span></li>
                <li className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-xs font-bold text-white">3</span><span>Konfirmasi. Ikon "SR Tim" muncul di layar utama.</span></li>
              </>
            )}
          </ol>
          <p className="text-xs text-slate-500">Masuk sekali di aplikasi; berikutnya langsung terbuka di panel.</p>
        </DialogContent>
      </Dialog>
    </>
  );
}
