import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PhotoUploader } from "@/components/PhotoUploader";
import { apiErrorMessage, apiPut } from "@/lib/api";
import { AFTER_PHOTO_STATUSES, MAX_AFTER_PHOTOS, photoUrl, type PhotoUpload, type ServiceRequest } from "@/lib/servis";

const toUpload = (id: string): PhotoUpload => ({ id, url: photoUrl(id), content_type: "", size: 0 });

/** Technician side: upload up to 5 repair-result photos; each change is saved immediately. */
export function AfterPhotosManager({ request }: { request: ServiceRequest }) {
  const queryClient = useQueryClient();
  const [ids, setIds] = useState<string[]>(request.after_photo_ids);
  const idsRef = useRef(ids);
  const save = useMutation({
    mutationFn: (photoIds: string[]) => apiPut<ServiceRequest>(`/technician/requests/${request.id}/after-photos`, { photo_ids: photoIds }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["technician-request", request.id], updated);
      queryClient.invalidateQueries({ queryKey: ["technician-requests"] });
    },
    onError: (error) => {
      toast.error(apiErrorMessage(error, "Foto sesudah gagal disimpan"));
      idsRef.current = request.after_photo_ids;
      setIds(request.after_photo_ids);
    },
  });
  const update = (next: string[], message: string) => {
    idsRef.current = next;
    setIds(next);
    save.mutate(next, { onSuccess: () => toast.success(message) });
  };

  const allowed = AFTER_PHOTO_STATUSES.includes(request.status);

  return (
    <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4" data-testid="after-photo-section">
      {allowed ? (
        <PhotoUploader
          photos={ids.map(toUpload)}
          onAdd={(photo) => update([...idsRef.current, photo.id], "Foto sesudah tersimpan · pelanggan dapat melihatnya")}
          onRemove={(id) => update(idsRef.current.filter((value) => value !== id), "Foto sesudah dihapus")}
          maxPhotos={MAX_AFTER_PHOTOS}
          label="Foto sesudah perbaikan"
          hint={`(maks. ${MAX_AFTER_PHOTOS} foto, 20 MB per foto)`}
          testIdPrefix="after-photo"
        />
      ) : (
        <>
          <p className="text-sm font-semibold text-slate-700">Foto sesudah perbaikan</p>
          <p className="mt-1 text-sm text-slate-500" data-testid="after-photo-locked">Bisa diunggah setelah status “Sedang dikerjakan”.</p>
        </>
      )}
    </div>
  );
}
