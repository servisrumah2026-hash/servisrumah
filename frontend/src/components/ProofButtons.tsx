import { Download, Printer } from "lucide-react";

import { cn } from "@/lib/utils";
import { proofPdfUrl } from "@/lib/servis";

const linkClass = "inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-[background-color,border-color] duration-150";

/** Proof-of-service PDF: direct download, or open in the browser's viewer to print / save. */
export function ProofButtons({ requestId, testIdPrefix, className }: { requestId: string; testIdPrefix: string; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)} data-testid={`${testIdPrefix}-proof`}>
      <a href={proofPdfUrl(requestId, true)} download className={cn(linkClass, "border-[#0F52BA] bg-[#0F52BA] text-white hover:bg-[#0B3C88]")} data-testid={`${testIdPrefix}-proof-download`}>
        <Download className="size-4" />Unduh bukti PDF
      </a>
      <a href={proofPdfUrl(requestId, false)} target="_blank" rel="noreferrer" className={cn(linkClass, "border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50")} data-testid={`${testIdPrefix}-proof-print`}>
        <Printer className="size-4" />Cetak
      </a>
    </div>
  );
}
