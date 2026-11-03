import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Film, Plus, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiDelete, apiErrorMessage, apiPost, apiPut, apiUpload } from "@/lib/api";
import type { TutorialVideo, TutorialVideoDetails, UploadSession } from "@/lib/servis";
import { TUTORIAL_QUERY_KEY, useTutorialVideo } from "@/components/TutorialVideo";

const MAX_BYTES = 200 * 1024 * 1024;
const TYPES = ["video/mp4", "video/webm", "video/quicktime"];
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Super admin: upload/replace/remove the homepage "Tonton cara pesan" video and edit its step text. */
export function TutorialVideoAdminCard() {
  const queryClient = useQueryClient();
  const { data } = useTutorialVideo();
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [steps, setSteps] = useState<string[]>([]);

  // Load the saved text once (and after each save) so background refetches never wipe unsaved edits.
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    const stamp = data ? data.updated_at ?? "initial" : null;
    if (!data || loadedFor.current === stamp) return;
    loadedFor.current = stamp;
    setTitle(data.title);
    setSteps(data.steps);
  }, [data]);

  const refresh = (next: TutorialVideo) => queryClient.setQueryData(TUTORIAL_QUERY_KEY, next);

  const upload = async (file: File) => {
    if (!TYPES.includes(file.type)) return toast.error("Format video harus MP4, WEBM, atau MOV");
    if (file.size > MAX_BYTES) return toast.error("Ukuran video maksimal 200 MB. Kompres dulu (misalnya 720p) lalu coba lagi.");
    setProgress(0);
    try {
      const session = await apiPost<UploadSession>("/superadmin/tutorial-video/uploads");
      const total = Math.max(1, Math.ceil(file.size / session.chunk_size));
      for (let index = 0; index < total; index += 1) {
        const form = new FormData();
        form.append("file", file.slice(index * session.chunk_size, (index + 1) * session.chunk_size), file.name);
        await apiUpload(`/superadmin/tutorial-video/uploads/${session.upload_id}/chunk?index=${index}`, form);
        setProgress(Math.round(((index + 1) / total) * 92));
      }
      const finish = new FormData();
      finish.append("content_type", file.type);
      finish.append("filename", file.name);
      refresh(await apiUpload<TutorialVideo>(`/superadmin/tutorial-video/uploads/${session.upload_id}/finish`, finish));
      setProgress(100);
      toast.success("Video berhasil diunggah dan tampil di beranda");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Gagal mengunggah video"));
    } finally {
      window.setTimeout(() => setProgress(null), 800);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const saveDetails = useMutation({
    mutationFn: (payload: TutorialVideoDetails) => apiPut<TutorialVideo>("/superadmin/tutorial-video/details", payload),
    onSuccess: (next) => { refresh(next); toast.success("Judul & langkah disimpan"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan")),
  });
  const remove = useMutation({
    mutationFn: () => apiDelete<TutorialVideo>("/superadmin/tutorial-video"),
    onSuccess: (next) => { refresh(next); toast.success("Video dihapus dari beranda"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menghapus video")),
  });

  const uploading = progress !== null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="tutorial-video-admin-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-heading text-lg font-bold text-slate-900" data-testid="tutorial-video-admin-title"><Film className="size-5 text-[#0F52BA]" />Video "Cara memesan servis"</h3>
          <p className="mt-1 text-sm text-slate-500" data-testid="tutorial-video-admin-help">Tampil sebagai tombol "Tonton cara pesan" di bagian atas beranda. MP4/WEBM/MOV, maks. 200 MB (disarankan MP4 720p, 1–3 menit).</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${data?.available ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`} data-testid="tutorial-video-admin-status">{data?.available ? "Tayang di beranda" : "Belum ada video"}</span>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div>
          {data?.available && data.video_url ? (
            <video src={data.video_url} controls preload="metadata" className="aspect-video w-full rounded-lg bg-black" data-testid="tutorial-video-admin-preview" />
          ) : (
            <div className="flex aspect-video w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-200 bg-[#F8FAFC] text-sm text-slate-400" data-testid="tutorial-video-admin-empty"><Film className="mb-2 size-8" />Belum ada video</div>
          )}
          {data?.available && <p className="mt-2 text-xs text-slate-500" data-testid="tutorial-video-admin-file">{data.original_filename} · {data.size ? mb(data.size) : ""}</p>}
          {uploading && <div className="mt-3" data-testid="tutorial-video-admin-progress"><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0F52BA] transition-[width] duration-300" style={{ width: `${progress}%` }} /></div><p className="mt-1 text-xs text-slate-500">Mengunggah… {progress}%</p></div>}
          <div className="mt-3 flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }} data-testid="tutorial-video-admin-file-input" />
            <Button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="tutorial-video-admin-upload-button"><Upload className="size-4" />{data?.available ? "Ganti video" : "Unggah video"}</Button>
            {data?.available && <Button type="button" variant="outline" onClick={() => { if (window.confirm("Hapus video dari beranda?")) remove.mutate(); }} disabled={uploading || remove.isPending} className="text-red-600 hover:text-red-700" data-testid="tutorial-video-admin-delete-button"><Trash2 className="size-4" />Hapus</Button>}
          </div>
        </div>

        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); saveDetails.mutate({ title, steps: steps.filter((step) => step.trim()) }); }} data-testid="tutorial-video-admin-details-form">
          <label className="block text-sm font-semibold text-slate-700">Judul<Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} className="mt-1" data-testid="tutorial-video-admin-title-input" /></label>
          <div>
            <p className="text-sm font-semibold text-slate-700">Teks langkah di samping video</p>
            <div className="mt-1 space-y-2">
              {steps.map((step, index) => (
                <div key={index} className="flex items-center gap-2">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0F52BA]/10 text-xs font-bold text-[#0F52BA]">{index + 1}</span>
                  <Input value={step} onChange={(event) => setSteps((current) => current.map((item, i) => (i === index ? event.target.value : item)))} maxLength={160} data-testid={`tutorial-video-admin-step-input-${index}`} />
                  <Button type="button" variant="ghost" size="icon" onClick={() => setSteps((current) => current.filter((_, i) => i !== index))} disabled={steps.length <= 1} aria-label="Hapus langkah" data-testid={`tutorial-video-admin-step-remove-${index}`}><X className="size-4" /></Button>
                </div>
              ))}
            </div>
            {steps.length < 8 && <Button type="button" variant="ghost" size="sm" onClick={() => setSteps((current) => [...current, ""])} className="mt-1 text-[#0F52BA]" data-testid="tutorial-video-admin-step-add-button"><Plus className="size-4" />Tambah langkah</Button>}
          </div>
          <Button type="submit" variant="outline" disabled={saveDetails.isPending} data-testid="tutorial-video-admin-save-button">Simpan judul & langkah</Button>
        </form>
      </div>
    </section>
  );
}
