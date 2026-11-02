import { useRef } from "react";
import { Camera, Loader2 } from "lucide-react";

import { apiUpload } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { PhotoUpload } from "@/lib/servis";

export async function uploadPhoto(file: File): Promise<PhotoUpload> {
  const form = new FormData();
  form.append("file", file);
  return apiUpload<PhotoUpload>("/photos", form);
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
}

const SIZES = { sm: "size-8 text-xs", md: "size-11 text-sm", lg: "size-16 text-lg" } as const;

/** Staff photo, or initials when none. With onPick, a camera button lets the user choose a new photo. */
export function UserAvatar({ name, photoUrl, size = "md", onPick, busy = false, testId }: {
  name: string; photoUrl: string | null; size?: keyof typeof SIZES; onPick?: (file: File) => void; busy?: boolean; testId: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <span className={cn("relative inline-flex shrink-0", SIZES[size])} data-testid={testId}>
      {photoUrl ? (
        <img src={photoUrl} alt={`Foto ${name}`} className="size-full rounded-full object-cover ring-2 ring-white" data-testid={`${testId}-image`} />
      ) : (
        <span className="flex size-full items-center justify-center rounded-full bg-gradient-to-br from-[#0F52BA] to-[#3B82F6] font-heading font-bold text-white ring-2 ring-white" data-testid={`${testId}-initials`}>{initials(name)}</span>
      )}
      {onPick && (
        <>
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition-[background-color,color,transform] duration-150 hover:scale-105 hover:text-[#0F52BA]" aria-label={`Ganti foto ${name}`} data-testid={`${testId}-change-button`}>
            {busy ? <Loader2 className="size-3 animate-spin" /> : <Camera className="size-3" />}
          </button>
          <input ref={input} type="file" accept="image/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) onPick(file); event.target.value = ""; }} data-testid={`${testId}-file-input`} />
        </>
      )}
    </span>
  );
}
