import { useQuery } from "@tanstack/react-query";
import { Copy, Ticket } from "lucide-react";
import { toast } from "sonner";

import { apiGet } from "@/lib/api";
import { formatDate, promoLabel, type PublicPromo } from "@/lib/servis";

/** Home-page strip of public seasonal codes; "Pakai" pre-fills the booking form. */
export function PromoBanner({ onUse }: { onUse: (code: string) => void }) {
  const promos = useQuery({ queryKey: ["public-promos"], queryFn: () => apiGet<PublicPromo[]>("/payments/promos/active"), staleTime: 60000 });
  const list = promos.data ?? [];
  if (list.length === 0) return null;
  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Kode ${code} disalin`);
    } catch {
      toast.error("Kode belum bisa disalin");
    }
  };
  return (
    <section className="border-b border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-amber-50" data-testid="promo-banner">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
        <p className="flex shrink-0 items-center gap-2 text-sm font-bold text-emerald-900"><Ticket className="size-4" />Promo berlaku</p>
        <div className="flex gap-3 overflow-x-auto pb-1 lg:pb-0">
          {list.map((promo) => (
            <div key={promo.code} className="flex shrink-0 items-center gap-3 rounded-xl border border-dashed border-emerald-300 bg-white/90 px-3 py-2 shadow-sm animate-reveal-up" data-testid={`promo-banner-item-${promo.code}`}>
              <div className="min-w-0">
                <p className="text-sm text-slate-800"><b className="font-mono tracking-wide">{promo.code}</b> · diskon <b>{promoLabel(promo)}</b>{promo.description && <span className="text-slate-500"> · {promo.description}</span>}</p>
                <p className="text-[11px] text-slate-500" data-testid={`promo-banner-until-${promo.code}`}>s/d {formatDate(promo.ends_on)}{promo.remaining !== null ? ` · sisa ${promo.remaining} kuota` : ""}</p>
              </div>
              <button type="button" onClick={() => copy(promo.code)} className="rounded-md p-1.5 text-slate-400 transition-[color,background-color] duration-150 hover:bg-slate-100 hover:text-slate-700" aria-label={`Salin kode ${promo.code}`} data-testid={`promo-banner-copy-${promo.code}`}><Copy className="size-3.5" /></button>
              <button type="button" onClick={() => onUse(promo.code)} className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-bold text-white transition-[background-color,transform] duration-150 hover:bg-[#047857] active:scale-95" data-testid={`promo-banner-use-${promo.code}`}>Pakai</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
