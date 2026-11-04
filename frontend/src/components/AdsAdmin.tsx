import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BarChart3, CalendarRange, Eye, EyeOff, Images, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiDelete, apiErrorMessage, apiGet, apiPatch, apiPost, apiPut, apiUpload } from "@/lib/api";
import type { AdItem, AdReorder, AdSchedule, AdUpdate, UploadSession } from "@/lib/servis";
import { ADS_QUERY_KEY } from "@/components/AdSlider";

const ADMIN_KEY = ["superadmin-ads"] as const;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
const EXT_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime" };
/** Browsers (Safari/macOS) sometimes report an empty or non-standard type (e.g. video/x-m4v) — fall back to the extension. */
const fileType = (file: File) => {
  if (IMAGE_TYPES.includes(file.type) || VIDEO_TYPES.includes(file.type)) return file.type;
  return EXT_TYPES[file.name.split(".").pop()?.toLowerCase() ?? ""] ?? file.type;
};
const STATUS: Record<AdItem["schedule_status"], { label: string; className: string }> = {
  live: { label: "Sedang tayang", className: "bg-emerald-50 text-emerald-700" },
  scheduled: { label: "Terjadwal", className: "bg-amber-50 text-amber-700" },
  ended: { label: "Sudah berakhir", className: "bg-slate-100 text-slate-500" },
  hidden: { label: "Disembunyikan", className: "bg-slate-100 text-slate-500" },
};
const formatDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

/** Super admin: flyers & short videos for the homepage slider (under the hero image). */
export function AdsAdminCard() {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<{ label: string; percent: number } | null>(null);
  const ads = useQuery({ queryKey: ADMIN_KEY, queryFn: () => apiGet<AdItem[]>("/superadmin/ads") });
  const items = ads.data ?? [];
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
    void queryClient.invalidateQueries({ queryKey: ADS_QUERY_KEY });
  };

  const uploadOne = async (file: File, label: string) => {
    const type = fileType(file);
    const isImage = IMAGE_TYPES.includes(type);
    if (!isImage && !VIDEO_TYPES.includes(type)) throw new Error(`${file.name}: format harus JPG/PNG/WEBP atau MP4/WEBM/MOV`);
    if (file.size > (isImage ? 8 : 100) * 1024 * 1024) throw new Error(`${file.name}: gambar maks. 8 MB, video maks. 100 MB`);
    const session = await apiPost<UploadSession>("/superadmin/uploads");
    const total = Math.max(1, Math.ceil(file.size / session.chunk_size));
    for (let index = 0; index < total; index += 1) {
      const form = new FormData();
      form.append("file", file.slice(index * session.chunk_size, (index + 1) * session.chunk_size), file.name);
      await apiUpload(`/superadmin/uploads/${session.upload_id}/chunk?index=${index}`, form);
      // Chunks carry the bytes; keep the last 5% for the server-side save so 100% means "done".
      setUploading({ label, percent: Math.round(((index + 1) / total) * 95) });
    }
    setUploading({ label: `${label} · menyimpan…`, percent: 97 });
    const finish = new FormData();
    finish.append("content_type", type);
    finish.append("caption", "");
    await apiUpload<AdItem>(`/superadmin/ads/${session.upload_id}/finish`, finish);
  };

  const uploadFiles = async (files: File[]) => {
    let ok = 0;
    for (const [index, file] of files.entries()) {
      const label = `Mengunggah ${files.length > 1 ? `${index + 1}/${files.length}: ` : ""}${file.name}`;
      setUploading({ label, percent: 0 });
      try {
        await uploadOne(file, label);
        setUploading({ label, percent: 100 });
        ok += 1;
      } catch (error) {
        toast.error(error instanceof Error && !("status" in error) ? error.message : apiErrorMessage(error, `Gagal mengunggah ${file.name}`), { duration: 10000 });
      }
    }
    setUploading(null);
    if (fileRef.current) fileRef.current.value = "";
    refresh();
    if (ok > 0) toast.success(`${ok} konten ditambahkan ke slider`);
  };

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AdUpdate }) => apiPatch<AdItem>(`/superadmin/ads/${id}`, payload),
    onSuccess: refresh,
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan")),
  });
  const schedule = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AdSchedule }) => apiPut<AdItem>(`/superadmin/ads/${id}/schedule`, payload),
    onSuccess: () => { refresh(); toast.success("Jadwal tayang disimpan"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan jadwal")),
  });
  const setDate = (item: AdItem, field: keyof AdSchedule, value: string) => {
    const payload: AdSchedule = { starts_on: item.starts_on, ends_on: item.ends_on, [field]: value || null };
    if (payload.starts_on && payload.ends_on && payload.ends_on < payload.starts_on) {
      toast.error("Tanggal berakhir harus sama atau setelah tanggal mulai");
      return;
    }
    schedule.mutate({ id: item.id, payload });
  };
  const totalOpens = items.reduce((sum, item) => sum + item.opens, 0);
  const reorder = useMutation({
    mutationFn: (payload: AdReorder) => apiPost<AdItem[]>("/superadmin/ads/reorder", payload),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/superadmin/ads/${id}`),
    onSuccess: () => { refresh(); toast.success("Konten dihapus"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menghapus")),
  });
  const move = (index: number, direction: -1 | 1) => {
    const ids = items.map((item) => item.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate({ ids });
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="ads-admin-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-heading text-lg font-bold text-slate-900" data-testid="ads-admin-title"><Images className="size-5 text-[#0F52BA]" />Slider flyer & video promo</h3>
          <p className="mt-1 text-sm text-slate-500" data-testid="ads-admin-help">Tampil kecil di bawah gambar "Servis panggilan ke rumah" di beranda; diklik jadi besar. Gambar JPG/PNG/WEBP ≤ 8 MB (disarankan potret 4:5, mis. 1080×1350), video MP4/MOV ≤ 100 MB (≤ 60 detik). Maks. 12 konten.</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600" data-testid="ads-admin-count">{items.filter((item) => item.schedule_status === "live").length} tayang · {items.length} total · dibuka {totalOpens.toLocaleString("id-ID")}×</span>
      </div>
      <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mp4,.m4v,.mov,.webm" className="hidden" onChange={(event) => { const files = Array.from(event.target.files ?? []); if (files.length) void uploadFiles(files); }} data-testid="ads-admin-file-input" />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => fileRef.current?.click()} disabled={uploading !== null || items.length >= 12} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="ads-admin-upload-button"><Upload className="size-4" />Unggah flyer / video</Button>
        {uploading && (
          <div className="min-w-[220px] flex-1" data-testid="ads-admin-uploading">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate text-slate-600" data-testid="ads-admin-uploading-label">{uploading.label}</span>
              <span className="font-bold tabular-nums text-[#0F52BA]" data-testid="ads-admin-uploading-percent">{uploading.percent}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-[#0F52BA] transition-[width] duration-300 ease-out" style={{ width: `${uploading.percent}%` }} data-testid="ads-admin-uploading-bar" />
            </div>
            <p className="mt-1 text-xs text-slate-400">Jangan tutup halaman sampai selesai.</p>
          </div>
        )}
      </div>
      {items.length === 0 ? (
        <p className="mt-4 rounded-lg border-2 border-dashed border-slate-200 bg-[#F8FAFC] p-6 text-center text-sm text-slate-400" data-testid="ads-admin-empty">Belum ada konten. Slider tidak tampil di beranda sampai ada konten aktif.</p>
      ) : (
        <ul className="mt-4 space-y-3" data-testid="ads-admin-list">
          {items.map((item, index) => (
            <li key={item.id} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 transition-opacity duration-150 ${item.active ? "border-slate-200" : "border-dashed border-slate-300 opacity-60"}`} data-testid={`ads-admin-item-${index}`}>
              <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                {item.kind === "image" ? <img src={item.url} alt="" className="size-full object-cover" /> : <video src={`${item.url}#t=0.5`} muted preload="metadata" className="size-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{item.kind === "image" ? "Flyer" : "Video"} · {item.size >= 1024 * 1024 ? `${(item.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(item.size / 1024))} KB`}</p>
                <Input defaultValue={item.caption} maxLength={140} placeholder="Keterangan singkat (opsional)" onBlur={(event) => { if (event.target.value !== item.caption) update.mutate({ id: item.id, payload: { caption: event.target.value } }); }} className="mt-1 h-9" data-testid={`ads-admin-caption-input-${index}`} />
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-bold ${STATUS[item.schedule_status].className}`} data-testid={`ads-admin-status-${index}`}>{STATUS[item.schedule_status].label}</span>
                  <span className="flex items-center gap-1 font-semibold text-slate-600" data-testid={`ads-admin-stats-${index}`}><BarChart3 className="size-3.5 text-[#0F52BA]" />Dibuka {item.opens.toLocaleString("id-ID")}× · {item.unique_viewers.toLocaleString("id-ID")} pengunjung</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <CalendarRange className="size-3.5" />
                  <label className="flex items-center gap-1">Mulai<input type="date" value={item.starts_on ?? ""} max={item.ends_on ?? undefined} onChange={(event) => setDate(item, "starts_on", event.target.value)} className="h-8 rounded-md border border-slate-200 px-2 text-slate-700" data-testid={`ads-admin-start-input-${index}`} /></label>
                  <label className="flex items-center gap-1">Berakhir<input type="date" value={item.ends_on ?? ""} min={item.starts_on ?? undefined} onChange={(event) => setDate(item, "ends_on", event.target.value)} className="h-8 rounded-md border border-slate-200 px-2 text-slate-700" data-testid={`ads-admin-end-input-${index}`} /></label>
                  {(item.starts_on || item.ends_on) ? (
                    <button type="button" onClick={() => schedule.mutate({ id: item.id, payload: { starts_on: null, ends_on: null } })} className="font-semibold text-[#0F52BA] hover:underline" data-testid={`ads-admin-clear-schedule-${index}`}>Hapus jadwal</button>
                  ) : <span data-testid={`ads-admin-schedule-note-${index}`}>Tanpa jadwal = tayang terus</span>}
                  {item.ends_on && <span className="sr-only">Berakhir {formatDate(item.ends_on)}</span>}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button type="button" variant="ghost" size="icon" onClick={() => move(index, -1)} disabled={index === 0 || reorder.isPending} aria-label="Naikkan" data-testid={`ads-admin-up-${index}`}><ArrowUp className="size-4" /></Button>
                <Button type="button" variant="ghost" size="icon" onClick={() => move(index, 1)} disabled={index === items.length - 1 || reorder.isPending} aria-label="Turunkan" data-testid={`ads-admin-down-${index}`}><ArrowDown className="size-4" /></Button>
                <Button type="button" variant="outline" size="sm" onClick={() => update.mutate({ id: item.id, payload: { active: !item.active } })} data-testid={`ads-admin-toggle-${index}`}>{item.active ? <><EyeOff className="size-4" />Sembunyikan</> : <><Eye className="size-4" />Tampilkan</>}</Button>
                <Button type="button" variant="ghost" size="icon" onClick={() => { if (window.confirm("Hapus konten ini dari slider?")) remove.mutate(item.id); }} className="text-red-600 hover:text-red-700" aria-label="Hapus" data-testid={`ads-admin-delete-${index}`}><Trash2 className="size-4" /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
