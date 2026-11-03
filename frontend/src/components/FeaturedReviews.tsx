import { useQuery } from "@tanstack/react-query";
import { Quote, Star } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { FeaturedReview } from "@/lib/servis";

interface FeaturedReviewsProps {
  categoryId?: string;
  title?: string;
  limit?: number;
}

const dateLabel = (value: string) => new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

/** Latest 5-star customer reviews; renders nothing until at least one exists. */
export function FeaturedReviews({ categoryId, title = "Kata pelanggan kami", limit = 6 }: FeaturedReviewsProps) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (categoryId) params.set("category_id", categoryId);
  const reviewsQuery = useQuery({
    queryKey: ["featured-reviews", categoryId ?? "all", limit],
    queryFn: () => apiGet<FeaturedReview[]>(`/services/featured-reviews?${params.toString()}`),
    staleTime: 5 * 60_000,
  });
  const reviews = reviewsQuery.data ?? [];
  if (reviews.length === 0) return null;
  const [lead, ...rest] = reviews;

  return (
    <section className="border-t border-slate-200 bg-white" data-testid="featured-reviews-section">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="featured-reviews-eyebrow">Ulasan bintang 5</p>
        <h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="featured-reviews-title">{title}</h2>
        <div className="mt-8 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <ReviewCard review={lead} index={0} featured />
          {rest.length > 0 && (
            <div className={`grid gap-5 ${rest.length > 1 ? "sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" : ""}`}>
              {rest.map((review, index) => <ReviewCard key={`${review.created_at}-${index}`} review={review} index={index + 1} />)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ReviewCard({ review, index, featured = false }: { review: FeaturedReview; index: number; featured?: boolean }) {
  return (
    <figure
      className={`relative flex flex-col rounded-2xl border p-6 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-lg ${featured ? "border-[#0F52BA]/20 bg-gradient-to-br from-blue-50 to-white lg:p-8" : "border-slate-200 bg-[#F8FAFC]"}`}
      data-testid={`featured-review-${index}`}
    >
      <Quote className={`absolute right-5 top-5 text-[#0F52BA]/15 ${featured ? "size-14" : "size-9"}`} />
      <div className="flex gap-0.5" aria-label={`${review.stars} dari 5 bintang`} data-testid={`featured-review-${index}-stars`}>
        {Array.from({ length: review.stars }).map((_, star) => <Star key={star} className="size-4 fill-amber-400 text-amber-400" />)}
      </div>
      <blockquote className={`mt-4 flex-1 text-slate-700 ${featured ? "text-lg leading-8" : "text-sm leading-6"}`} data-testid={`featured-review-${index}-text`}>“{review.review}”</blockquote>
      <figcaption className="mt-5 text-sm" data-testid={`featured-review-${index}-author`}>
        <span className="font-heading font-bold text-slate-900">{review.customer_first_name}</span>
        <span className="text-slate-500"> · Servis {review.category_name} · {review.issue}</span>
        <span className="mt-1 block text-xs text-slate-400">{review.technician_name ? `Teknisi ${review.technician_name} · ` : ""}{dateLabel(review.created_at)}</span>
      </figcaption>
      {review.reply && featured && <p className="mt-4 rounded-xl border border-blue-100 bg-white/80 px-4 py-3 text-xs leading-5 text-slate-600" data-testid={`featured-review-${index}-reply`}><span className="font-bold text-[#0F52BA]">Balasan ServisRumah:</span> {review.reply}</p>}
    </figure>
  );
}
