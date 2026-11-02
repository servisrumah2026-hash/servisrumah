import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Home, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ServiceRequest } from "@/lib/servis";

/** Customer: "Saya ada di rumah" — idempotent; shows the confirmed state once done. */
export function PresenceButton({ requestId, confirmed, testId, size = "sm", className }: { requestId: string; confirmed: boolean; testId: string; size?: "sm" | "default"; className?: string }) {
  const queryClient = useQueryClient();
  const confirm = useMutation({
    mutationFn: () => apiPost<ServiceRequest>(`/service-requests/${requestId}/confirm-presence`),
    onSuccess: (updated) => {
      queryClient.setQueryData(["service-request", requestId], updated);
      queryClient.invalidateQueries({ queryKey: ["my-requests"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast.success("Terima kasih! Teknisi tahu Anda ada di rumah");
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Konfirmasi gagal dikirim")),
  });
  if (confirmed) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 rounded-md bg-[#D1FAE5] px-2.5 py-1.5 text-xs font-bold text-[#065F46]", className)} data-testid={`${testId}-confirmed`}>
        <CheckCircle2 className="size-3.5" />Kehadiran dikonfirmasi
      </span>
    );
  }
  return (
    <Button type="button" size={size} onClick={(event) => { event.stopPropagation(); confirm.mutate(); }} disabled={confirm.isPending} className={cn("bg-[#059669] hover:bg-[#047857]", className)} data-testid={testId}>
      {confirm.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Home className="size-3.5" />}Saya ada di rumah
    </Button>
  );
}
