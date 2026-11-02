import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatDateTime, type RatingCreate, type ServiceRating, type ServiceRequest } from "@/lib/servis";

const STAR_LABELS = ["", "Sangat kurang", "Kurang", "Cukup", "Bagus", "Luar biasa"];
const MAX_REVIEW = 1000;

export function StarRow({ value, testId, size = "size-4" }: { value: number; testId: string; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} dari 5 bintang`} data-testid={testId}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star key={star} className={cn(size, star <= value ? "fill-[#F59E0B] text-[#F59E0B]" : "text-slate-300")} />
      ))}
    </span>
  );
}

export function RatingDisplay({ rating, testIdPrefix }: { rating: ServiceRating; testIdPrefix: string }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4" data-testid={`${testIdPrefix}-rating-display-card`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StarRow value={rating.stars} testId={`${testIdPrefix}-rating-stars-value`} />
          <span className="text-sm font-bold text-slate-800" data-testid={`${testIdPrefix}-rating-label`}>{rating.stars}/5 · {STAR_LABELS[rating.stars]}</span>
        </div>
        <span className="text-xs text-slate-500" data-testid={`${testIdPrefix}-rating-date`}>{formatDateTime(rating.created_at)}</span>
      </div>
      <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-slate-700" data-testid={`${testIdPrefix}-rating-comment`}>
        {rating.review || <span className="italic text-slate-400">Tanpa ulasan tertulis.</span>}
      </p>
    </div>
  );
}

export function ServiceRatingForm({ request }: { request: ServiceRequest }) {
  const queryClient = useQueryClient();
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [review, setReview] = useState("");
  const submit = useMutation({
    mutationFn: (payload: RatingCreate) => apiPost<ServiceRequest>(`/service-requests/${request.id}/rating`, { ...payload }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["service-request", request.id], updated);
      queryClient.invalidateQueries({ queryKey: ["my-requests"] });
      toast.success("Terima kasih atas penilaian Anda!");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Penilaian gagal dikirim. Coba lagi.")),
  });
  const shown = hover || stars;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4" data-testid="rating-section">
      <p className="font-heading text-base font-bold text-slate-900" data-testid="rating-title">Beri penilaian servis</p>
      <p className="mt-0.5 text-sm text-slate-500" data-testid="rating-description">Bagaimana hasil kerja {request.technician_name ?? "teknisi kami"}?</p>
      <div className="mt-3 flex items-center gap-1" onMouseLeave={() => setHover(0)} data-testid="rating-star-group">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setStars(star)}
            onMouseEnter={() => setHover(star)}
            className="flex size-10 items-center justify-center rounded-lg transition-transform duration-150 hover:scale-110 active:scale-95"
            aria-label={`${star} bintang`}
            data-testid={`rating-star-${star}-button`}
          >
            <Star className={cn("size-7 transition-colors duration-150", star <= shown ? "fill-[#F59E0B] text-[#F59E0B]" : "text-slate-300")} />
          </button>
        ))}
        <span className="ml-2 text-sm font-semibold text-slate-600" data-testid="rating-star-label">{shown ? STAR_LABELS[shown] : "Pilih bintang"}</span>
      </div>
      <Textarea
        value={review}
        onChange={(event) => setReview(event.target.value.slice(0, MAX_REVIEW))}
        placeholder="Ceritakan pengalaman Anda (opsional)"
        className="mt-3 min-h-24"
        data-testid="rating-review-textarea"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-400" data-testid="rating-review-counter">{review.length}/{MAX_REVIEW}</span>
        <Button
          type="button"
          onClick={() => submit.mutate({ stars, review })}
          disabled={stars === 0 || submit.isPending}
          className="bg-[#0F52BA] hover:bg-[#0B3C88]"
          data-testid="rating-submit-button"
        >
          {submit.isPending && <Loader2 className="size-4 animate-spin" />}Kirim penilaian
        </Button>
      </div>
    </div>
  );
}
