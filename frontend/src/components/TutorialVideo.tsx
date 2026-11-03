import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { ArrowRight, CheckCircle2, Play, PlayCircle, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api";
import type { TutorialEvent, TutorialEventName, TutorialVideo } from "@/lib/servis";

export const TUTORIAL_QUERY_KEY = ["tutorial-video"] as const;
const SESSION_KEY = "sr_tutorial_session";
const WATCHED_KEY = "sr_tutorial_watched_at";
const BOOKING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function useTutorialVideo() {
  return useQuery({ queryKey: TUTORIAL_QUERY_KEY, queryFn: () => apiGet<TutorialVideo>("/tutorial-video"), staleTime: 5 * 60_000 });
}

function sessionId(): string {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

function track(event: TutorialEventName, page: string) {
  try {
    const payload: TutorialEvent = { event, session_id: sessionId(), page };
    void apiPost("/tutorial-video/events", payload).catch(() => undefined);
  } catch {
    // Analytics must never break playback (e.g. storage disabled in private mode).
  }
}

/** Call after a successful booking: counts it as "booked after watching" if this browser played the video in the last 7 days. */
export function trackTutorialBooking() {
  try {
    const watchedAt = Number(localStorage.getItem(WATCHED_KEY) ?? 0);
    if (watchedAt && Date.now() - watchedAt < BOOKING_WINDOW_MS) track("booked", window.location.pathname);
  } catch {
    // ignore
  }
}

function TutorialVideoDialog({ data, open, onOpenChange, onBook }: { data: TutorialVideo; open: boolean; onOpenChange: (open: boolean) => void; onBook: () => void }) {
  const { pathname } = useLocation();
  const [ended, setEnded] = useState(false);
  const played = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const book = () => {
    onOpenChange(false);
    window.setTimeout(onBook, 150);
  };
  const replay = () => {
    setEnded(false);
    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      void video.play();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (next) setEnded(false); onOpenChange(next); }}>
      <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] overflow-y-auto p-0 sm:max-w-5xl" data-testid="tutorial-video-dialog">
        <div className="grid lg:grid-cols-[1.55fr_1fr]">
          <div className="relative bg-black lg:rounded-l-lg">
            <video
              ref={videoRef}
              src={data.video_url ?? undefined}
              poster={data.poster_url ?? undefined}
              controls
              autoPlay
              playsInline
              preload="metadata"
              onPlay={() => {
                setEnded(false);
                if (!played.current) {
                  played.current = true;
                  try { localStorage.setItem(WATCHED_KEY, String(Date.now())); } catch { /* ignore */ }
                  track("play", pathname);
                }
              }}
              onEnded={() => { setEnded(true); track("complete", pathname); }}
              className="aspect-video size-full bg-black object-contain lg:rounded-l-lg"
              data-testid="tutorial-video-player"
            />
            {ended && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#0B1B3A]/85 p-6 text-center text-white backdrop-blur-sm animate-in fade-in" data-testid="tutorial-video-end-overlay">
                <p className="font-heading text-2xl font-bold">Siap memesan teknisi?</p>
                <p className="max-w-sm text-sm text-blue-100">Isi formulir dalam 4 langkah. Biaya kunjungan dipotong dari tagihan jika perbaikan dilanjutkan.</p>
                <div className="flex flex-wrap justify-center gap-3">
                  <Button type="button" onClick={book} className="h-11 bg-white px-5 text-[#0F52BA] hover:bg-blue-50" data-testid="tutorial-video-end-book-button">Pesan sekarang <ArrowRight className="size-4" /></Button>
                  <Button type="button" variant="outline" onClick={replay} className="h-11 border-white/40 bg-transparent px-5 text-white hover:bg-white/10 hover:text-white" data-testid="tutorial-video-replay-button"><RotateCcw className="size-4" />Putar ulang</Button>
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-col p-5 sm:p-6">
            <DialogHeader className="text-left">
              <DialogTitle className="font-heading text-xl font-bold text-slate-950" data-testid="tutorial-video-title">{data.title}</DialogTitle>
              <DialogDescription className="text-sm text-slate-500" data-testid="tutorial-video-description">Ikuti langkah berikut, atau tonton videonya sampai selesai.</DialogDescription>
            </DialogHeader>
            <ol className="mt-5 flex-1 space-y-3.5" data-testid="tutorial-video-steps">
              {data.steps.map((step, index) => (
                <li key={index} className="flex gap-3" data-testid={`tutorial-video-step-${index}`}>
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0F52BA] text-xs font-bold text-white">{index + 1}</span>
                  <p className="pt-0.5 text-sm leading-6 text-slate-700">{step}</p>
                </li>
              ))}
            </ol>
            <div className="mt-6 rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-800" data-testid="tutorial-video-guarantee"><CheckCircle2 className="mr-1.5 inline size-4 align-[-3px]" />Rincian biaya selalu dikirim untuk Anda setujui sebelum perbaikan.</div>
            <Button type="button" onClick={book} className="mt-4 h-11 bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="tutorial-video-book-button">Pesan sekarang <ArrowRight className="size-4" /></Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function useTutorialOpener() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  return {
    open,
    setOpen,
    show: () => { setOpen(true); track("open", pathname); },
  };
}

/** Hero button + modal player. Renders nothing until the super admin has uploaded a video. */
export function TutorialVideoButton({ onBook }: { onBook: () => void }) {
  const { data } = useTutorialVideo();
  const opener = useTutorialOpener();
  if (!data?.available || !data.video_url) return null;
  return (
    <>
      <button type="button" onClick={opener.show} className="group flex h-11 items-center gap-2 rounded-lg border border-[#0F52BA]/40 bg-white py-1 pl-1.5 pr-4 text-sm font-bold text-[#0F52BA] transition-[border-color,background-color,box-shadow] duration-150 hover:border-[#0F52BA] hover:bg-blue-50 hover:shadow-sm" data-testid="hero-tutorial-video-button">
        <span className="relative flex size-8 items-center justify-center rounded-full bg-[#0F52BA]/10 text-[#0F52BA] transition-transform duration-200 group-hover:scale-110">
          <span className="absolute inset-0 animate-ping rounded-full bg-[#0F52BA]/15 [animation-duration:2.6s]" />
          <PlayCircle className="relative size-5" />
        </span>
        Tonton cara pesan
      </button>
      <TutorialVideoDialog data={data} open={opener.open} onOpenChange={opener.setOpen} onBook={onBook} />
    </>
  );
}

/** Inline cover card for service/area landing pages; opens the same player. */
export function TutorialVideoSection({ onBook }: { onBook: () => void }) {
  const { data } = useTutorialVideo();
  const opener = useTutorialOpener();
  if (!data?.available || !data.video_url) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8" data-testid="landing-tutorial-video-section">
      <div className="grid items-center gap-8 overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 lg:grid-cols-[1.25fr_1fr] lg:gap-12 lg:p-8">
        <button type="button" onClick={opener.show} className="group relative aspect-video w-full overflow-hidden rounded-2xl bg-[#0B1B3A] text-left" aria-label="Putar video cara memesan" data-testid="landing-tutorial-video-cover">
          {data.poster_url ? <img src={data.poster_url} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" data-testid="landing-tutorial-video-poster" /> : <div className="absolute inset-0 bg-gradient-to-br from-[#0F52BA] to-[#0B1B3A]" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
          <span className="absolute left-1/2 top-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#0F52BA] shadow-xl transition-transform duration-200 group-hover:scale-110"><Play className="ml-1 size-7 fill-current" /></span>
          <span className="absolute bottom-4 left-4 rounded-full bg-black/40 px-3 py-1 text-xs font-bold text-white backdrop-blur">Video panduan</span>
        </button>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]" data-testid="landing-tutorial-video-eyebrow">Baru pertama kali?</p>
          <h2 className="mt-2 font-heading text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl" data-testid="landing-tutorial-video-title">{data.title}</h2>
          <ol className="mt-5 space-y-2.5">
            {data.steps.slice(0, 4).map((step, index) => <li key={index} className="flex gap-3 text-sm leading-6 text-slate-600" data-testid={`landing-tutorial-video-step-${index}`}><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0F52BA]/10 text-xs font-bold text-[#0F52BA]">{index + 1}</span>{step}</li>)}
          </ol>
          <Button type="button" onClick={opener.show} variant="outline" className="mt-6 h-11 border-[#0F52BA]/30 text-[#0F52BA] hover:bg-blue-50" data-testid="landing-tutorial-video-play-button"><PlayCircle className="size-4" />Tonton cara pesan</Button>
        </div>
      </div>
      <TutorialVideoDialog data={data} open={opener.open} onOpenChange={opener.setOpen} onBook={onBook} />
    </section>
  );
}
