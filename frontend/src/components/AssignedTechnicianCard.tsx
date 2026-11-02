import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Star } from "lucide-react";

import { UserAvatar } from "@/components/UserAvatar";
import { apiGet } from "@/lib/api";
import type { ServiceRequest, TechnicianProfile } from "@/lib/servis";

/** Customer tracking: who is coming — photo, name, specialty and rating. Phone stays private. */
export function AssignedTechnicianCard({ request }: { request: ServiceRequest }) {
  const enabled = Boolean(request.technician_id) && request.status !== "cancelled";
  const profile = useQuery({
    queryKey: ["request-technician", request.id, request.technician_id],
    queryFn: () => apiGet<TechnicianProfile | null>(`/service-requests/${request.id}/technician`),
    enabled,
  });
  if (!enabled || !profile.data) return null;
  const tech = profile.data;
  const heading = request.status === "completed" ? "Dikerjakan oleh" : request.status === "on_the_way" ? "Teknisi menuju lokasi Anda" : "Teknisi Anda";
  return (
    <div className="flex items-center gap-4 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50/80 to-white p-4" data-testid="assigned-technician-card">
      <UserAvatar name={tech.name} photoUrl={tech.photo_url} size="lg" testId="assigned-technician-avatar" />
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#0F52BA]">{heading}</p>
        <p className="flex items-center gap-1.5 truncate font-heading text-lg font-bold text-slate-900" data-testid="assigned-technician-name">{tech.name}<BadgeCheck className="size-4 shrink-0 text-[#0F52BA]" aria-label="Teknisi terverifikasi" /></p>
        <p className="truncate text-sm text-slate-600" data-testid="assigned-technician-specialty">Ahli {tech.specialty}</p>
        <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-600" data-testid="assigned-technician-rating">
          {tech.avg_rating !== null ? <><Star className="size-4 fill-amber-400 text-amber-400" /><span className="font-bold text-slate-900">{tech.avg_rating.toLocaleString("id-ID")}</span><span className="text-slate-400">({tech.rating_count} ulasan)</span></> : <span className="text-slate-400">Belum ada ulasan</span>}
        </p>
      </div>
    </div>
  );
}
