import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, UserRound, Wrench } from "lucide-react";

import { BeforeAfterPhotos } from "@/components/BeforeAfterPhotos";
import { RatingDisplay } from "@/components/ServiceRating";
import { buttonVariants } from "@/components/ui/button";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatDateTime, type SharedResult as SharedResultData } from "@/lib/servis";

export default function SharedResult() {
  const { token = "" } = useParams();
  const result = useQuery({
    queryKey: ["shared-result", token],
    queryFn: () => apiGet<SharedResultData>(`/shared-results/${token}`),
    retry: false,
  });
  const data = result.isError ? undefined : result.data;

  return (
    <main className="min-h-screen bg-[#F1F5F9] text-slate-900">
      <header className="border-b border-slate-200 bg-white" data-testid="shared-header">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5" data-testid="shared-brand-link">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span>
            <span className="font-heading text-lg font-bold">Servis<span className="text-[#0F52BA]">Rumah</span></span>
          </Link>
          <Link to="/" className={cn(buttonVariants({ size: "sm" }), "bg-[#0F52BA] hover:bg-[#0B3C88]")} data-testid="shared-book-link">Pesan servis <ArrowRight className="size-3.5" /></Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#059669]" data-testid="shared-eyebrow"><CheckCircle2 className="size-4" />Hasil servis</p>
        {data ? (
          <div className="mt-3 animate-reveal-up space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_24px_60px_-36px_rgba(15,23,42,0.4)] sm:p-7" data-testid="shared-result-card">
            <div>
              <p className="font-mono text-xs font-bold tracking-wider text-slate-400" data-testid="shared-code">{data.request_code}</p>
              <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl" data-testid="shared-title">{data.category_name} · {data.issue}</h1>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                <span className="flex items-center gap-1.5" data-testid="shared-customer"><UserRound className="size-4 text-slate-400" />Pelanggan: {data.customer_first_name}</span>
                {data.technician_name && <span className="flex items-center gap-1.5" data-testid="shared-technician"><Wrench className="size-4 text-slate-400" />Teknisi: {data.technician_name}</span>}
                {data.completed_at && <span className="text-slate-500" data-testid="shared-completed-at">Selesai {formatDateTime(data.completed_at)}</span>}
              </div>
            </div>
            {data.rating ? <RatingDisplay rating={data.rating} testIdPrefix="shared" /> : <p className="text-sm text-slate-400" data-testid="shared-no-rating">Pelanggan belum menulis ulasan.</p>}
            <BeforeAfterPhotos beforeIds={data.before_photo_ids} afterIds={data.after_photo_ids} testIdPrefix="shared" />
            {data.before_photo_ids.length === 0 && data.after_photo_ids.length === 0 && <p className="text-sm text-slate-400" data-testid="shared-no-photos">Tidak ada foto untuk servis ini.</p>}
          </div>
        ) : (
          <div className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center" data-testid="shared-result-empty">
            <p className="font-heading text-lg font-bold text-slate-800">{result.isLoading ? "Memuat hasil servis..." : "Tautan hasil servis tidak ditemukan"}</p>
            <p className="mt-1 text-sm text-slate-500">Pastikan tautan yang Anda buka sudah benar.</p>
          </div>
        )}
      </div>
    </main>
  );
}
