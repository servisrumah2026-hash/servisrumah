import { useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, FileSpreadsheet, ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { MAX_PHOTO_BYTES } from "@/components/PhotoUploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage, apiGet, apiPut, apiUpload } from "@/lib/api";
import { photoUrl, type BusinessProfile, type PhotoUpload } from "@/lib/servis";

/** Operator: business name/address/phone/logo printed at the top of every proof PDF. */
export function BusinessProfileCard() {
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ["operator-business"], queryFn: () => apiGet<BusinessProfile>("/operator/business") });
  const [draft, setDraft] = useState<BusinessProfile | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const current = draft ?? profile.data ?? null;

  const save = useMutation({
    mutationFn: (payload: BusinessProfile) => apiPut<BusinessProfile>("/operator/business", payload),
    onSuccess: (saved) => {
      queryClient.setQueryData(["operator-business"], saved);
      setDraft(null);
      toast.success("Profil usaha disimpan · tampil di bukti PDF berikutnya");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Profil usaha gagal disimpan")),
  });
  const onLogo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !current) return;
    if (!file.type.startsWith("image/")) return void toast.error("Logo harus berupa gambar");
    if (file.size > MAX_PHOTO_BYTES) return void toast.error("Ukuran logo maksimal 5 MB");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const photo = await apiUpload<PhotoUpload>("/photos", form);
      setDraft({ ...current, logo_photo_id: photo.id });
    } catch (error) {
      toast.error(apiErrorMessage(error, "Logo gagal diunggah"));
    } finally {
      setUploading(false);
    }
  };

  if (!current) return <p className="text-sm text-slate-400" data-testid="business-profile-loading">{profile.isError ? "Profil usaha belum bisa dimuat." : "Memuat profil usaha..."}</p>;
  const field = (key: "name" | "address" | "phone", label: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`business-${key}`}>{label}</Label>
      <Input id={`business-${key}`} value={current[key]} onChange={(event) => setDraft({ ...current, [key]: event.target.value })} data-testid={`business-${key}-input`} />
    </div>
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="business-profile">
      <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><Building2 className="size-4 text-slate-400" />Profil usaha di bukti servis</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-[112px_minmax(0,1fr)]">
        <div>
          <button type="button" onClick={() => fileRef.current?.click()} className="relative flex size-28 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-xs font-semibold text-slate-500 transition-[border-color] duration-150 hover:border-[#0F52BA]" data-testid="business-logo-button">
            {uploading ? <Loader2 className="size-5 animate-spin" /> : current.logo_photo_id ? <img src={photoUrl(current.logo_photo_id)} alt="Logo usaha" className="size-full object-contain p-1.5" data-testid="business-logo-preview" /> : <span className="flex flex-col items-center gap-1"><ImagePlus className="size-5" />Unggah logo</span>}
          </button>
          {current.logo_photo_id && <button type="button" onClick={() => setDraft({ ...current, logo_photo_id: null })} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-red-700" data-testid="business-logo-remove"><X className="size-3" />Hapus logo</button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onLogo} data-testid="business-logo-input" />
        </div>
        <div className="space-y-3">
          {field("name", "Nama usaha")}
          {field("address", "Alamat")}
          {field("phone", "Telepon")}
          <Button type="button" onClick={() => save.mutate(current)} disabled={!draft || save.isPending || uploading} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="business-save-button">
            {save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan profil
          </Button>
        </div>
      </div>
    </section>
  );
}

/** Operator: download one month's completed visits, ratings and warranty claims as .xlsx. */
export function MonthlyReportCard() {
  const thisMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).format(new Date());
  const [month, setMonth] = useState(thisMonth);
  return (
    <section className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5" data-testid="monthly-report">
      <div>
        <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><FileSpreadsheet className="size-4 text-[#059669]" />Laporan bulanan</p>
        <p className="text-sm text-slate-500">Kunjungan selesai, penilaian, klaim garansi, dan ringkasan per teknisi dalam satu file Excel.</p>
      </div>
      <div className="flex items-center gap-2">
        <input type="month" value={month} max={thisMonth} onChange={(event) => event.target.value && setMonth(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[#0F52BA] focus:ring-4 focus:ring-blue-100" data-testid="monthly-report-month-input" />
        <a href={`/api/operator/reports/monthly.xlsx?month=${month}`} download className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#059669] px-3 text-sm font-semibold text-white transition-[background-color] duration-150 hover:bg-[#047857]" data-testid="monthly-report-download">
          <FileSpreadsheet className="size-4" />Unduh .xlsx
        </a>
      </div>
    </section>
  );
}
