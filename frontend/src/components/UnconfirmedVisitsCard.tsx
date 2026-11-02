import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Mail, MessageCircle, Phone } from "lucide-react";

import { apiGet } from "@/lib/api";
import { formatDate, TIME_SLOT_LABELS, type UnconfirmedVisits } from "@/lib/servis";

function waLink(phone: string, name: string, code: string) {
  const digits = phone.replace(/\D/g, "").replace(/^0/, "62");
  const text = `Halo ${name.split(" ")[0]}, kami dari ServisRumah ingin memastikan jadwal kunjungan ${code} besok. Apakah Anda ada di rumah? Balas HADIR bila ya.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Operator: tomorrow's visits whose customer hasn't confirmed being home — call or message them before the technician sets off. */
export function UnconfirmedVisitsCard({ onOpen }: { onOpen: (id: string) => void }) {
  const data = useQuery({ queryKey: ["unconfirmed-visits"], queryFn: () => apiGet<UnconfirmedVisits>("/operator/unconfirmed-visits"), refetchInterval: 60000 });
  const day = data.data;
  if (!day || day.total_visits === 0) return null;
  const all = day.visits.length === 0;
  return (
    <section className={`rounded-xl border p-4 shadow-sm sm:p-5 ${all ? "border-emerald-200 bg-emerald-50/50" : "border-amber-200 bg-amber-50/60"}`} data-testid="unconfirmed-visits-card">
      <p className={`flex items-center gap-2 font-heading text-base font-bold ${all ? "text-emerald-800" : "text-amber-900"}`}>
        {all ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
        {all ? `Semua ${day.total_visits} pelanggan besok sudah konfirmasi hadir` : `${day.visits.length} dari ${day.total_visits} pelanggan besok belum konfirmasi hadir`}
      </p>
      <p className="text-sm text-slate-600">Kunjungan {formatDate(day.date)}. Hubungi dulu agar teknisi tidak datang sia-sia; konfirmasi masuk otomatis dari tombol email, balasan HADIR di WhatsApp, atau aplikasi.</p>
      {!all && (
        <ul className="mt-3 divide-y divide-amber-100 overflow-hidden rounded-lg border border-amber-100 bg-white" data-testid="unconfirmed-visits-list">
          {day.visits.map((visit) => (
            <li key={visit.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-sm" data-testid={`unconfirmed-visit-${visit.id}`}>
              <button type="button" onClick={() => onOpen(visit.id)} className="min-w-0 flex-1 text-left" data-testid={`unconfirmed-visit-open-${visit.id}`}>
                <span className="font-mono text-[11px] font-bold text-slate-400">{visit.request_code}</span>
                <span className="block truncate font-semibold text-slate-900 hover:text-[#0F52BA]">{visit.customer_name} · {TIME_SLOT_LABELS[visit.time_slot]}</span>
                <span className="block truncate text-xs text-slate-500">{visit.technician_name ?? "Belum ada teknisi"}</span>
              </button>
              <span className="flex items-center gap-1 text-[11px] text-slate-400" data-testid={`unconfirmed-visit-reminded-${visit.id}`}>
                <Mail className={`size-3.5 ${visit.email_reminded ? "text-emerald-600" : ""}`} aria-label={visit.email_reminded ? "Email H-1 terkirim" : "Email H-1 belum terkirim"} />
                <MessageCircle className={`size-3.5 ${visit.whatsapp_reminded ? "text-emerald-600" : ""}`} aria-label={visit.whatsapp_reminded ? "WhatsApp H-1 terkirim" : "WhatsApp H-1 belum terkirim"} />
              </span>
              <a href={`tel:${visit.phone}`} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-[background-color] duration-150 hover:bg-slate-200" data-testid={`unconfirmed-visit-call-${visit.id}`}><Phone className="size-3.5" />Telepon</a>
              <a href={waLink(visit.phone, visit.customer_name, visit.request_code)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-[#D1FAE5] px-2.5 py-1.5 text-xs font-bold text-[#065F46] transition-[background-color] duration-150 hover:bg-emerald-200" data-testid={`unconfirmed-visit-wa-${visit.id}`}><MessageCircle className="size-3.5" />WhatsApp</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
