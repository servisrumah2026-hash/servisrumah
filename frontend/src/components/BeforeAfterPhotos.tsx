import { ImageIcon } from "lucide-react";

import { photoUrl } from "@/lib/servis";

function PhotoGrid({ ids, label, testId }: { ids: string[]; label: string; testId: string }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" data-testid={testId}>
      {ids.map((id, index) => (
        <a key={id} href={photoUrl(id)} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-lg border border-slate-200" data-testid={`${testId}-${index}`}>
          <img src={photoUrl(id)} alt={`${label} ${index + 1}`} className="size-full object-cover transition-transform duration-300 hover:scale-105" />
        </a>
      ))}
    </div>
  );
}

/** Read-only before/after gallery: customer damage photos next to the technician's repair-result photos. */
export function BeforeAfterPhotos({ beforeIds, afterIds, testIdPrefix }: { beforeIds: string[]; afterIds: string[]; testIdPrefix: string }) {
  if (beforeIds.length === 0 && afterIds.length === 0) return null;
  return (
    <div className="space-y-4" data-testid={`${testIdPrefix}-before-after`}>
      <div>
        <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-500"><ImageIcon className="size-3.5" />Sebelum</p>
        {beforeIds.length > 0 ? <PhotoGrid ids={beforeIds} label="Foto sebelum" testId={`${testIdPrefix}-photo`} /> : <p className="text-sm text-slate-400" data-testid={`${testIdPrefix}-no-before`}>Tidak ada foto kerusakan.</p>}
      </div>
      <div>
        <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#059669]"><ImageIcon className="size-3.5" />Sesudah perbaikan</p>
        {afterIds.length > 0 ? <PhotoGrid ids={afterIds} label="Foto sesudah" testId={`${testIdPrefix}-after-photo`} /> : <p className="text-sm text-slate-400" data-testid={`${testIdPrefix}-no-after`}>Teknisi belum mengunggah foto hasil.</p>}
      </div>
    </div>
  );
}
