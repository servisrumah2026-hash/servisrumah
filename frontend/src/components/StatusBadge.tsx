import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { STATUS_LABELS, STATUS_STYLES, type RequestStatus } from "@/lib/servis";

export function StatusBadge({ status, testId, className }: { status: RequestStatus; testId: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn("border font-semibold", STATUS_STYLES[status], className)} data-testid={testId}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}
