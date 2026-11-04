import { useRef, useState, type ChangeEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { apiErrorMessage, apiUpload } from "@/lib/api";
import type { PhotoUpload } from "@/lib/servis";

// Raw upload limit; the server converts HEIC → JPG and shrinks big photos (~1 MB stored).
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const isImageFile = (file: File) => file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);
export const MAX_PHOTOS = 6;

interface PhotoUploaderProps {
  photos: PhotoUpload[];
  onAdd: (photo: PhotoUpload) => void;
  onRemove: (id: string) => void;
  maxPhotos?: number;
  label?: string;
  hint?: string;
  testIdPrefix?: string;
}

export function PhotoUploader({
  photos,
  onAdd,
  onRemove,
  maxPhotos = MAX_PHOTOS,
  label = "Foto kerusakan",
  hint = "(opsional, maks. 20 MB per foto · foto iPhone/HEIC otomatis diubah ke JPG)",
  testIdPrefix = "photo",
}: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return apiUpload<PhotoUpload>("/photos", form);
    },
  });

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    const room = maxPhotos - photos.length;
    if (files.length > room) toast.warning(`Maksimal ${maxPhotos} foto`);
    for (const file of files.slice(0, Math.max(room, 0))) {
      if (!isImageFile(file)) {
        toast.error(`${file.name} bukan file gambar`);
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        toast.error(`${file.name} melebihi batas 20 MB`);
        continue;
      }
      setUploading((count) => count + 1);
      try {
        onAdd(await upload.mutateAsync(file));
      } catch (error) {
        toast.error(apiErrorMessage(error, `Gagal mengunggah ${file.name}`) + ". Anda tetap bisa mengirim tanpa foto.");
      } finally {
        setUploading((count) => count - 1);
      }
    }
  };

  return (
    <div data-testid={`${testIdPrefix}-uploader`}>
      <p className="text-sm font-semibold text-slate-700" data-testid={`${testIdPrefix}-uploader-label`}>
        {label} <span className="font-normal text-slate-400">{hint}</span>
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4" data-testid={`${testIdPrefix}-preview-grid`}>
        {photos.map((photo, index) => (
          <div key={photo.id} className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-50" data-testid={`${testIdPrefix}-preview-${index}`}>
            <img src={photo.url} alt={`${label} ${index + 1}`} className="size-full object-cover" />
            <button
              type="button"
              onClick={() => onRemove(photo.id)}
              className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-slate-900/70 text-white transition-[background-color,transform] duration-150 hover:scale-105 hover:bg-red-600"
              aria-label={`Hapus foto ${index + 1}`}
              data-testid={`${testIdPrefix}-remove-${index}-button`}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {photos.length < maxPhotos && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading > 0}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 bg-white text-xs font-semibold text-slate-500 transition-[border-color,color,background-color] duration-200 hover:border-[#0F52BA] hover:bg-blue-50 hover:text-[#0F52BA] disabled:opacity-60"
            data-testid={`${testIdPrefix}-add-button`}
          >
            {uploading > 0 ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            {uploading > 0 ? "Mengunggah..." : "Tambah foto"}
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={handleFiles}
        data-testid={`${testIdPrefix}-file-input`}
      />
    </div>
  );
}
