import { useQuery } from "@tanstack/react-query";
import { Gift, Sparkles } from "lucide-react";

import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { LoyaltyStatus, ServiceRequest } from "@/lib/servis";

/** Stamp-card style progress towards the loyal-customer reward, keyed on this device's latest phone number. */
export function LoyaltyCard({ requests }: { requests: ServiceRequest[] }) {
  const latest = [...requests].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const phone = latest?.phone ?? "";
  const loyalty = useQuery({
    queryKey: ["loyalty", phone.replace(/\D/g, "")],
    queryFn: () => apiGet<LoyaltyStatus>(`/payments/loyalty?phone=${encodeURIComponent(phone)}`),
    enabled: phone.replace(/\D/g, "").length >= 8,
    staleTime: 60000,
  });
  const data = loyalty.data;
  if (!data || (!data.free_visit && data.percent === 0)) return null;
  const reward = [data.free_visit && "gratis biaya kunjungan", data.percent > 0 && `diskon ${data.percent}%`].filter(Boolean).join(" + ");
  const done = Math.min(data.completed, data.threshold);
  const remaining = data.threshold - done;

  return (
    <div className="mt-6 overflow-hidden rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-white p-4 sm:p-5" data-testid="loyalty-card">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm">{data.eligible ? <Sparkles className="size-5" /> : <Gift className="size-5" />}</span>
          <div className="min-w-0">
            <p className="font-heading text-base font-bold text-slate-900" data-testid="loyalty-card-title">
              {data.eligible ? "Anda pelanggan setia!" : `${done} dari ${data.threshold} servis menuju diskon`}
            </p>
            <p className="text-sm text-slate-600" data-testid="loyalty-card-message">
              {data.eligible ? `Pesanan berikutnya otomatis dapat ${reward}.` : `${remaining} servis lagi untuk mendapat ${reward} di setiap pesanan.`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5" data-testid="loyalty-card-stamps" aria-label={`${done} dari ${data.threshold} servis`}>
          {Array.from({ length: data.threshold }, (_, index) => (
            <span
              key={index}
              className={cn(
                "flex size-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-[background-color,border-color,transform] duration-300",
                index < done ? "scale-100 border-violet-600 bg-violet-600 text-white" : "border-dashed border-violet-300 bg-white text-violet-300",
              )}
              style={{ transitionDelay: `${index * 80}ms` }}
              data-testid={`loyalty-stamp-${index}`}
            >
              {index < done ? "✓" : index + 1}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
