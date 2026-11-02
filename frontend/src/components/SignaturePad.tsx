import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Eraser, PenLine } from "lucide-react";

import { Textarea } from "@/components/ui/textarea";
import { apiUpload } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { PhotoUpload } from "@/lib/servis";

export interface SignatureValue {
  dataUrl: string | null;
  skipping: boolean;
  skipReason: string;
}

export const EMPTY_SIGNATURE: SignatureValue = { dataUrl: null, skipping: false, skipReason: "" };

export const signatureReady = (value: SignatureValue, required: boolean) =>
  value.dataUrl !== null || (value.skipping && value.skipReason.trim().length >= 3) || !required;

/** Uploads the drawn signature as a PNG photo; returns the ids the completion endpoints expect. */
export async function resolveSignature(value: SignatureValue) {
  if (value.dataUrl && !value.skipping) {
    const blob = await (await fetch(value.dataUrl)).blob();
    const form = new FormData();
    form.append("file", new File([blob], "tanda-tangan.png", { type: "image/png" }));
    const photo = await apiUpload<PhotoUpload>("/photos", form);
    return { signature_photo_id: photo.id, signature_skip_reason: "" };
  }
  return { signature_photo_id: null, signature_skip_reason: value.skipping ? value.skipReason.trim() : "" };
}

/** Finger/stylus signature pad for the customer, with a "can't sign" escape that needs a reason. */
export function SignaturePad({ value, onChange, testIdPrefix }: { value: SignatureValue; onChange: (value: SignatureValue) => void; testIdPrefix: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(value.dataUrl !== null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0F172A";
  }, [value.skipping]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const { x, y } = point(event);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
  };
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx) return;
    const { x, y } = point(event);
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setHasInk(true);
    onChange({ ...value, dataUrl: canvasRef.current?.toDataURL("image/png") ?? null });
  };
  const clear = () => {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
    onChange({ ...value, dataUrl: null });
  };

  return (
    <div data-testid={`${testIdPrefix}-signature`}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700"><PenLine className="size-4 text-slate-400" />Tanda tangan pelanggan <span className="text-red-600">*</span></p>
        {!value.skipping && hasInk && (
          <button type="button" onClick={clear} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800" data-testid={`${testIdPrefix}-signature-clear`}><Eraser className="size-3.5" />Hapus</button>
        )}
      </div>
      {!value.skipping ? (
        <div className="relative mt-2">
          <canvas
            ref={canvasRef}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerLeave={end}
            className={cn("h-32 w-full touch-none rounded-xl border-2 bg-white", hasInk ? "border-slate-300" : "border-dashed border-slate-300")}
            data-testid={`${testIdPrefix}-signature-canvas`}
          />
          {!hasInk && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">Minta pelanggan tanda tangan di sini</span>}
          <span className="pointer-events-none absolute inset-x-6 bottom-6 border-b border-slate-200" />
        </div>
      ) : (
        <Textarea
          value={value.skipReason}
          onChange={(event) => onChange({ ...value, skipReason: event.target.value.slice(0, 300) })}
          placeholder="Alasan tanpa tanda tangan, mis. pelanggan sedang tidak di rumah, unit diterima keluarga."
          className="mt-2 min-h-20"
          data-testid={`${testIdPrefix}-signature-skip-reason`}
        />
      )}
      <button
        type="button"
        onClick={() => { setHasInk(false); onChange({ dataUrl: null, skipping: !value.skipping, skipReason: "" }); }}
        className="mt-1.5 text-xs font-semibold text-[#0F52BA] hover:underline"
        data-testid={`${testIdPrefix}-signature-skip-toggle`}
      >
        {value.skipping ? "Kembali ke tanda tangan" : "Pelanggan tidak bisa tanda tangan?"}
      </button>
    </div>
  );
}
