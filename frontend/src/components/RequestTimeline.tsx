import { Check, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { STATUS_FLOW, STATUS_LABELS, formatDateTime, type ServiceRequest } from "@/lib/servis";

export function RequestTimeline({ request, testIdPrefix }: { request: ServiceRequest; testIdPrefix: string }) {
  const cancelled = request.status === "cancelled";
  const lastFlowStatus = cancelled
    ? [...request.status_history].reverse().find((event) => event.status !== "cancelled")?.status ?? "pending"
    : request.status;
  const reachedIndex = STATUS_FLOW.indexOf(lastFlowStatus);
  const latestAt = (status: string) =>
    [...request.status_history].reverse().find((event) => event.status === status)?.at;
  const cancelledAt = latestAt("cancelled");

  return (
    <ol className="relative space-y-0" data-testid={`${testIdPrefix}-timeline`}>
      {STATUS_FLOW.map((status, index) => {
        const done = index < reachedIndex || (index === reachedIndex && (request.status === "completed" || cancelled));
        const current = index === reachedIndex && !done;
        const at = index <= reachedIndex ? latestAt(status) : undefined;
        const isLast = index === STATUS_FLOW.length - 1 && !cancelled;
        return (
          <li key={status} className="relative flex gap-3 pb-4" data-testid={`${testIdPrefix}-timeline-${status}`}>
            {!isLast && (
              <span
                className={cn(
                  "absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-0.5",
                  index < reachedIndex ? "bg-[#059669]" : "bg-slate-200",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-300",
                done && "border-[#059669] bg-[#059669] text-white",
                current && "border-[#0F52BA] bg-white",
                !done && !current && "border-slate-200 bg-white",
              )}
            >
              {done && <Check className="size-3.5" />}
              {current && <span className="size-2 animate-pulse rounded-full bg-[#0F52BA]" />}
            </span>
            <div className="-mt-0.5">
              <p className={cn("text-sm font-semibold", index <= reachedIndex ? "text-slate-900" : "text-slate-400")}>
                {STATUS_LABELS[status]}
              </p>
              {at && <p className="text-xs text-slate-500">{formatDateTime(at)}</p>}
            </div>
          </li>
        );
      })}
      {cancelled && (
        <li className="relative flex gap-3" data-testid={`${testIdPrefix}-timeline-cancelled`}>
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-red-600 text-white">
            <X className="size-3.5" />
          </span>
          <div className="-mt-0.5">
            <p className="text-sm font-semibold text-red-700">Dibatalkan</p>
            {cancelledAt && <p className="text-xs text-slate-500">{formatDateTime(cancelledAt)}</p>}
          </div>
        </li>
      )}
    </ol>
  );
}
