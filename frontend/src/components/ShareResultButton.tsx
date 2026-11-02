import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Copy, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { shareUrl, type ServiceRequest, type ShareLink } from "@/lib/servis";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ShareResultButton({ request }: { request: ServiceRequest }) {
  const [token, setToken] = useState(request.share_token);
  const [copied, setCopied] = useState(false);
  const link = token ? shareUrl(token) : null;

  const share = async (url: string) => {
    if (await copyText(url)) {
      setCopied(true);
      toast.success("Tautan hasil servis disalin");
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast.info("Salin tautan di bawah secara manual");
    }
  };
  const create = useMutation({
    mutationFn: () => apiPost<ShareLink>(`/service-requests/${request.id}/share`),
    onSuccess: (result) => {
      setToken(result.share_token);
      void share(shareUrl(result.share_token));
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Tautan belum bisa dibuat")),
  });

  return (
    <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4" data-testid="share-result-section">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-800">Bagikan hasil servis</p>
          <p className="text-xs text-slate-500">Foto, ulasan, dan nama depan Anda. Alamat & nomor telepon tidak ikut.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => (link ? share(link) : create.mutate())} disabled={create.isPending} data-testid="share-result-button">
          {create.isPending ? <Loader2 className="size-4 animate-spin" /> : copied ? <Check className="size-4 text-[#059669]" /> : link ? <Copy className="size-4" /> : <Share2 className="size-4" />}
          {link ? (copied ? "Tersalin" : "Salin tautan") : "Buat tautan"}
        </Button>
      </div>
      {link && (
        <a href={link} target="_blank" rel="noreferrer" className="mt-3 block truncate rounded-lg bg-white px-3 py-2 font-mono text-xs text-[#0F52BA] ring-1 ring-blue-100 hover:underline" data-testid="share-result-link">
          {link}
        </a>
      )}
    </div>
  );
}
