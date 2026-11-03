import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, PlayCircle, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api";
import type { TutorialVideo } from "@/lib/servis";

export const TUTORIAL_QUERY_KEY = ["tutorial-video"] as const;

export function useTutorialVideo() {
  return useQuery({ queryKey: TUTORIAL_QUERY_KEY, queryFn: () => apiGet<TutorialVideo>("/tutorial-video"), staleTime: 5 * 60_000 });
}

/** Hero button + modal player. Renders nothing until the super admin has uploaded a video. */
export function TutorialVideoButton({ onBook }: { onBook: () => void }) {
  const { data } = useTutorialVideo();
  const [open, setOpen] = useState(false);
  const [ended, setEnded] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  if (!data?.available || !data.video_url) return null;

  const book = () => {
    setOpen(false);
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
    <>
      <button
        type="button"
        onClick={() => { setEnded(false); setOpen(true); }}
        className="group flex items-center gap-2 text-sm font-bold text-slate-600 transition-colors duration-150 hover:text-[#0F52BA]"
        data-testid="hero-tutorial-video-button"
      >
        <span className="relative flex size-8 items-center justify-center rounded-full bg-[#0F52BA]/10 text-[#0F52BA] transition-transform duration-200 group-hover:scale-110">
          <span className="absolute inset-0 animate-ping rounded-full bg-[#0F52BA]/15 [animation-duration:2.6s]" />
          <PlayCircle className="relative size-5" />
        </span>
        Tonton cara pesan
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] overflow-y-auto p-0 sm:max-w-5xl" data-testid="tutorial-video-dialog">
          <div className="grid lg:grid-cols-[1.55fr_1fr]">
            <div className="relative bg-black lg:rounded-l-lg">
              <video
                ref={videoRef}
                src={data.video_url}
                controls
                autoPlay
                playsInline
                preload="metadata"
                onEnded={() => setEnded(true)}
                onPlay={() => setEnded(false)}
                className="aspect-video size-full bg-black lg:rounded-l-lg"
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
    </>
  );
}
