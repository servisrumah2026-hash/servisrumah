import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ExternalLink, Loader2, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { whatsappUrl } from "@/content/business";
import { ApiError, apiErrorMessage, apiPost } from "@/lib/api";
import { formatDate, TIME_SLOT_LABELS, type ManualWaMessage, type ManualWaResult, type ServiceRequest } from "@/lib/servis";

function presets(request: ServiceRequest): { label: string; text: string }[] {
  const name = request.customer_name.split(" ")[0] || "Bapak/Ibu";
  const when = `${formatDate(request.preferred_date)}, ${TIME_SLOT_LABELS[request.time_slot] ?? request.time_slot}`;
  return [
    { label: "Sedikit terlambat", text: `Halo ${name}, mohon maaf teknisi kami sedikit terlambat sekitar 15–20 menit untuk pesanan ${request.request_code}. Terima kasih atas kesabarannya 🙏` },
    { label: "Konfirmasi jadwal", text: `Halo ${name}, kami ingin mengonfirmasi jadwal servis ${request.category_name} (${request.request_code}) pada ${when}. Apakah Bapak/Ibu ada di rumah? Mohon balas Ya/Tidak.` },
    { label: "Minta lokasi/foto", text: `Halo ${name}, agar teknisi mudah menemukan rumah, boleh kirim lokasi (share location) dan foto depan rumah? Terima kasih.` },
    { label: "Suku cadang dipesan", text: `Halo ${name}, suku cadang untuk pesanan ${request.request_code} sedang kami pesan. Kami kabari lagi begitu tersedia beserta jadwal pemasangannya.` },
    { label: "Terima kasih", text: `Halo ${name}, terima kasih sudah menggunakan ServisRumah untuk pesanan ${request.request_code}. Bila ada kendala setelah servis, langsung hubungi kami di nomor ini ya 🙏` },
  ];
}

/** Order detail → quick custom WhatsApp to the customer (provider gateway), with a wa.me fallback. */
export function ManualWhatsAppButton({ request, onSent }: { request: ServiceRequest; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [gatewayOff, setGatewayOff] = useState(false);
  const send = useMutation({
    mutationFn: (payload: ManualWaMessage) => apiPost<ManualWaResult>(`/technician/requests/${request.id}/whatsapp`, payload),
    onSuccess: (result) => {
      onSent();
      if (result.ok) {
        toast.success(result.detail);
        setOpen(false);
        setText("");
      } else toast.error(result.detail, { duration: 8000 });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 400) setGatewayOff(true);
      toast.error(apiErrorMessage(error, "Gagal mengirim WhatsApp"), { duration: 8000 });
    },
  });
  const digits = request.phone.replace(/\D/g, "");
  const waNumber = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => { setOpen(true); setText((value) => value || `Halo ${request.customer_name.split(" ")[0]}, `); }} className="border-[#25D366]/50 text-[#128C4A] hover:bg-[#25D366]/10" data-testid="manual-wa-open-button">
        <MessageCircle className="size-4" />Kirim WhatsApp
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg" data-testid="manual-wa-dialog">
          <DialogHeader>
            <DialogTitle>WhatsApp ke {request.customer_name}</DialogTitle>
            <DialogDescription data-testid="manual-wa-recipient">{request.phone} · {request.request_code}</DialogDescription>
          </DialogHeader>
          {!request.whatsapp_opt_in && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800" data-testid="manual-wa-optout-note">Pelanggan tidak memilih kabar WhatsApp otomatis. Kirim hanya bila memang perlu untuk pesanan ini.</p>}
          <div className="flex flex-wrap gap-1.5" data-testid="manual-wa-presets">
            {presets(request).map((preset, index) => (
              <button key={preset.label} type="button" onClick={() => setText(preset.text)} className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 transition-colors duration-150 hover:border-[#25D366] hover:text-[#128C4A]" data-testid={`manual-wa-preset-${index}`}>{preset.label}</button>
            ))}
          </div>
          <Textarea rows={6} value={text} maxLength={1000} onChange={(event) => setText(event.target.value)} placeholder="Tulis pesan untuk pelanggan…" data-testid="manual-wa-text" />
          <div className="flex items-center justify-between text-xs text-slate-400"><span>*teks* = tebal di WhatsApp</span><span data-testid="manual-wa-count">{text.length}/1000</span></div>
          <div className="flex flex-wrap justify-end gap-2">
            <a href={whatsappUrl(text, waNumber)} target="_blank" rel="noopener noreferrer" className={gatewayOff ? "inline-flex items-center gap-1.5 rounded-md bg-[#25D366] px-3 py-2 text-sm font-semibold text-white hover:bg-[#1EBE5A]" : "inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold text-slate-500 hover:text-slate-800"} data-testid="manual-wa-open-app-link">
              <ExternalLink className="size-4" />Buka di WhatsApp
            </a>
            <Button type="button" onClick={() => send.mutate({ text })} disabled={send.isPending || text.trim().length < 2} className="bg-[#128C4A] hover:bg-[#0E7a3f]" data-testid="manual-wa-send-button">
              {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Kirim otomatis
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
