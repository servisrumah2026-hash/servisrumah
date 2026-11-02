import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageSquareReply, Pencil, Star } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatDateTime, type RatingCreate, type RatingReply, type ReplyTemplate, type ReplyTemplateSet, type ReplyTone, type ServiceRating, type ServiceRequest } from "@/lib/servis";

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
      {rating.reply && <ReplyBubble text={rating.reply} at={rating.replied_at} testId={`${testIdPrefix}-rating-reply`} />}
    </div>
  );
}

export function ReplyBubble({ text, at, testId }: { text: string; at: string | null; testId: string }) {
  return (
    <div className="mt-3 rounded-lg border-l-2 border-[#0F52BA] bg-white/80 px-3 py-2" data-testid={testId}>
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0F52BA]"><MessageSquareReply className="size-3.5" />Balasan ServisRumah{at && <span className="font-normal normal-case tracking-normal text-slate-400">· {formatDateTime(at)}</span>}</p>
      <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{text}</p>
    </div>
  );
}

/** Fill the super admin's reply templates for this review: {nama}, {teknisi}, {alat}; picked by star rating. */
export function fillTemplates(templates: ReplyTemplate[], request: ServiceRequest): { label: string; text: string }[] {
  const stars = request.rating?.stars ?? 5;
  const tone: ReplyTone = stars >= 4 ? "positive" : stars === 3 ? "neutral" : "negative";
  const values: Record<string, string> = {
    nama: request.customer_name.trim().split(/\s+/)[0] || "Kak",
    teknisi: request.technician_name ?? "teknisi kami",
    alat: request.category_name,
  };
  return templates.filter((template) => template.tone === tone).map((template) => ({ label: template.label, text: template.text.replace(/\{(nama|teknisi|alat)\}/g, (_, key: string) => values[key]) }));
}

/** Operator: write, edit or remove the public reply to a customer's review. */
export function RatingReplyForm({ request }: { request: ServiceRequest }) {
  const queryClient = useQueryClient();
  const current = request.rating?.reply ?? "";
  const [editing, setEditing] = useState(false);
  const templates = useQuery({ queryKey: ["reply-templates"], queryFn: () => apiGet<ReplyTemplateSet>("/technician/reply-templates"), staleTime: 60000 });
  const [text, setText] = useState(current);
  const save = useMutation({
    mutationFn: (reply: string) => apiPut<ServiceRequest>(`/technician/requests/${request.id}/rating-reply`, { reply } satisfies RatingReply),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries();
      setEditing(false);
      toast.success(updated.rating?.reply ? "Balasan disimpan — pelanggan mendapat notifikasi" : "Balasan dihapus");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Balasan gagal disimpan")),
  });
  if (!request.rating) return null;
  if (!editing) {
    return (
      <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => { setText(current); setEditing(true); }} data-testid="rating-reply-open-button">
        {current ? <Pencil className="size-3.5" /> : <MessageSquareReply className="size-3.5" />}{current ? "Ubah balasan" : "Balas ulasan"}
      </Button>
    );
  }
  return (
    <form className="mt-2 space-y-2" onSubmit={(event) => { event.preventDefault(); save.mutate(text.trim()); }} data-testid="rating-reply-form">
      <div className="flex flex-wrap gap-1.5" data-testid="rating-reply-templates">
        {fillTemplates(templates.data?.templates ?? [], request).map((template, index) => (
          <button key={template.label} type="button" onClick={() => setText(template.text)} className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold transition-[background-color,border-color,color] duration-150", text === template.text ? "border-[#0F52BA] bg-[#0F52BA] text-white" : "border-slate-200 bg-white text-slate-600 hover:border-[#0F52BA]/50 hover:text-[#0F52BA]")} title={template.text} data-testid={`rating-reply-template-${index}`}>
            {template.label}
          </button>
        ))}
      </div>
      <Textarea value={text} onChange={(event) => setText(event.target.value.slice(0, MAX_REVIEW))} rows={3} placeholder="Tulis balasan yang sopan; tampil untuk pelanggan dan di kartu teknisi." data-testid="rating-reply-input" />
      <div className="flex flex-wrap justify-end gap-2">
        {current && <Button type="button" variant="ghost" size="sm" className="mr-auto text-red-700" disabled={save.isPending} onClick={() => save.mutate("")} data-testid="rating-reply-delete-button">Hapus balasan</Button>}
        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)} data-testid="rating-reply-cancel-button">Batal</Button>
        <Button type="submit" size="sm" disabled={save.isPending || text.trim().length < 2} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="rating-reply-submit-button">{save.isPending && <Loader2 className="size-3.5 animate-spin" />}Kirim balasan</Button>
      </div>
    </form>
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
