import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { apiGet, apiPost } from "@/lib/api";
import type { AdItem, AdView } from "@/lib/servis";

export const ADS_QUERY_KEY = ["ads"] as const;
const AUTOPLAY_MS = 4000;

function viewerSession(): string {
  const key = "sr_ad_session";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

function recordView(id: string) {
  try {
    void apiPost<null>(`/ads/${id}/view`, { session_id: viewerSession() } satisfies AdView).catch(() => undefined);
  } catch {
    /* tracking must never break viewing */
  }
}

/**
 * Silent looping preview. React only sets `muted` as a property (not the HTML attribute), and Safari/iOS
 * refuse autoplay without the attribute — so set both on the element and call play() ourselves.
 */
function AutoplayThumb({ src, testId }: { src: string; testId: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    void video.play().catch(() => undefined);
  }, [src]);
  return <video ref={ref} src={src} autoPlay muted loop playsInline preload="auto" className="pointer-events-none size-full object-cover" data-testid={testId} />;
}

/** Small thumbnail strip under the hero image; click opens the flyer/video large. Hidden when empty. */
export function AdSlider() {
  const { data } = useQuery({ queryKey: ADS_QUERY_KEY, queryFn: () => apiGet<AdItem[]>("/ads"), staleTime: 5 * 60_000 });
  const items = data ?? [];
  const stripRef = useRef<HTMLDivElement>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  const [paused, setPaused] = useState(false);

  const updateArrows = () => {
    const el = stripRef.current;
    if (!el) return;
    setCanScroll({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    updateArrows();
    window.addEventListener("resize", updateArrows);
    return () => window.removeEventListener("resize", updateArrows);
  }, [items.length]);

  // Auto-advance one thumbnail every few seconds; loops back to the start. Pauses on hover/touch/open viewer.
  useEffect(() => {
    if (paused || openIndex !== null || items.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      const el = stripRef.current;
      if (!el || el.scrollWidth <= el.clientWidth + 4) return;
      const thumb = el.firstElementChild as HTMLElement | null;
      const stepPx = (thumb?.offsetWidth ?? el.clientWidth / 3) + 12;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + stepPx, behavior: "smooth" });
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [paused, openIndex, items.length]);

  if (items.length === 0) return null;
  const scrollBy = (direction: 1 | -1) => stripRef.current?.scrollBy({ left: direction * stripRef.current.clientWidth * 0.8, behavior: "smooth" });
  const current = openIndex !== null ? items[openIndex] : null;
  const open = (index: number) => {
    setOpenIndex(index);
    recordView(items[index].id);
  };
  const step = (direction: 1 | -1) => {
    if (openIndex === null) return;
    open((openIndex + direction + items.length) % items.length);
  };

  return (
    <div
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => window.setTimeout(() => setPaused(false), AUTOPLAY_MS)}
      data-testid="ad-slider"
      data-autoplay={paused ? "paused" : "running"}
    >
      <div ref={stripRef} onScroll={updateArrows} className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="ad-slider-strip">
        {items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => open(index)}
            className="group relative aspect-[4/5] w-[calc((100%-1.5rem)/3)] shrink-0 snap-start overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#0F52BA]/40 hover:shadow-md sm:w-[calc((100%-2.25rem)/4)]"
            aria-label={item.caption || (item.kind === "video" ? "Putar video promo" : "Lihat flyer promo")}
            data-testid={`ad-slider-thumb-${index}`}
          >
            {item.kind === "image" ? (
              <img src={item.url} alt={item.caption} loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
            ) : (
              <>
                <AutoplayThumb src={item.url} testId={`ad-slider-thumb-video-${index}`} />
                <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-white/90 text-[#0F52BA] shadow-md transition-transform duration-200 group-hover:scale-110" aria-hidden="true"><Play className="ml-0.5 size-3 fill-current" /></span>
              </>
            )}
            {item.caption && <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-6 text-left text-[11px] font-bold text-white">{item.caption}</span>}
          </button>
        ))}
      </div>
      {canScroll.left && <button type="button" onClick={() => scrollBy(-1)} className="absolute -left-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md transition-colors duration-150 hover:text-[#0F52BA]" aria-label="Geser ke kiri" data-testid="ad-slider-prev-button"><ChevronLeft className="size-4" /></button>}
      {canScroll.right && <button type="button" onClick={() => scrollBy(1)} className="absolute -right-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md transition-colors duration-150 hover:text-[#0F52BA]" aria-label="Geser ke kanan" data-testid="ad-slider-next-button"><ChevronRight className="size-4" /></button>}

      <Dialog open={current !== null} onOpenChange={(open) => { if (!open) setOpenIndex(null); }}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-3xl border-0 bg-black p-0 sm:max-w-3xl [&_[data-slot=dialog-close]]:z-10 [&_[data-slot=dialog-close]]:rounded-full [&_[data-slot=dialog-close]]:bg-white/90 [&_[data-slot=dialog-close]]:text-slate-900 [&_[data-slot=dialog-close]:hover]:bg-white" data-testid="ad-viewer-dialog">
          <DialogTitle className="sr-only">{current?.caption || "Promo ServisRumah"}</DialogTitle>
          <DialogDescription className="sr-only">Tampilan besar flyer atau video promo</DialogDescription>
          {current && (
            <div className="relative">
              {current.kind === "image" ? (
                <img key={current.id} src={current.url} alt={current.caption} className="max-h-[85vh] w-full rounded-lg object-contain animate-in fade-in" data-testid="ad-viewer-image" />
              ) : (
                <video key={current.id} src={current.url} controls autoPlay playsInline className="max-h-[85vh] w-full rounded-lg bg-black" data-testid="ad-viewer-video" />
              )}
              {current.caption && <p className="pointer-events-none absolute inset-x-0 top-0 rounded-t-lg bg-gradient-to-b from-black/70 to-transparent px-4 pb-8 pt-3 pr-12 text-sm font-bold text-white" data-testid="ad-viewer-caption">{current.caption}</p>}
              {items.length > 1 && (
                <>
                  <button type="button" onClick={() => step(-1)} className="absolute left-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-lg transition-colors duration-150 hover:bg-white" aria-label="Sebelumnya" data-testid="ad-viewer-prev-button"><ChevronLeft className="size-5" /></button>
                  <button type="button" onClick={() => step(1)} className="absolute right-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-lg transition-colors duration-150 hover:bg-white" aria-label="Berikutnya" data-testid="ad-viewer-next-button"><ChevronRight className="size-5" /></button>
                  <p className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-xs font-bold text-white" data-testid="ad-viewer-counter">{(openIndex ?? 0) + 1} / {items.length}</p>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
