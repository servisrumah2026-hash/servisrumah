import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarOff, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiDelete, apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { formatDate, type LeaveCreate, type LeaveResult, type Technician, type TechnicianLeave } from "@/lib/servis";

const field = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm transition-[border-color,box-shadow] duration-150 focus:border-[#0F52BA] focus:outline-none focus:ring-2 focus:ring-blue-100";

/** Days off. Saving one moves that technician's visits on those dates to someone else automatically. */
export function LeavePanel({ isOperator, technicians }: { isOperator: boolean; technicians: Technician[] }) {
  const queryClient = useQueryClient();
  const [technicianId, setTechnicianId] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [reason, setReason] = useState("Libur");
  const leaves = useQuery({ queryKey: ["leaves"], queryFn: () => apiGet<TechnicianLeave[]>("/technician/leaves") });
  const create = useMutation({
    mutationFn: (payload: LeaveCreate) => apiPost<LeaveResult>("/technician/leaves", payload),
    onSuccess: (result) => {
      void queryClient.invalidateQueries();
      setStart("");
      setEnd("");
      toast.success(`Libur ${result.leave.technician_name} disimpan`, {
        description: result.moved + result.flagged === 0 ? "Tidak ada kunjungan di tanggal itu" : `${result.moved} kunjungan dipindah otomatis${result.flagged ? `, ${result.flagged} kembali ke antrean (perlu teknisi baru)` : ""}`,
      });
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Libur gagal disimpan")),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete<TechnicianLeave>(`/technician/leaves/${id}`),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["leaves"] }); toast.success("Jadwal libur dihapus"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Libur gagal dihapus")),
  });
  const ready = start && end && (!isOperator || technicianId);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="leave-panel">
      <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><CalendarOff className="size-4 text-[#0F52BA]" />Jadwal libur teknisi</p>
      <p className="text-sm text-slate-500">Kunjungan di tanggal libur langsung dipindah ke teknisi lain dengan skor tertinggi.</p>
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); if (ready) create.mutate({ technician_id: isOperator ? technicianId : null, start_date: start, end_date: end, reason }); }} data-testid="leave-form">
        {isOperator && (
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">Teknisi
            <select value={technicianId} onChange={(event) => setTechnicianId(event.target.value)} className={field} data-testid="leave-technician-select">
              <option value="">Pilih teknisi</option>
              {technicians.filter((tech) => tech.active).map((tech) => <option key={tech.id} value={tech.id}>{tech.name}</option>)}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">Mulai<input type="date" value={start} onChange={(event) => { setStart(event.target.value); if (!end || end < event.target.value) setEnd(event.target.value); }} className={field} data-testid="leave-start-input" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">Sampai<input type="date" value={end} min={start} onChange={(event) => setEnd(event.target.value)} className={field} data-testid="leave-end-input" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">Keterangan<input value={reason} maxLength={120} onChange={(event) => setReason(event.target.value)} className={field} data-testid="leave-reason-input" /></label>
        <Button type="submit" disabled={!ready || create.isPending} data-testid="leave-submit-button">{create.isPending && <Loader2 className="size-4 animate-spin" />}Simpan libur</Button>
      </form>
      <ul className="mt-4 divide-y divide-slate-100" data-testid="leave-list">
        {leaves.data?.map((leave) => (
          <li key={leave.id} className="flex items-center gap-3 py-2 text-sm" data-testid={`leave-item-${leave.id}`}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-900">{leave.technician_name} · <span className="font-normal">{leave.reason}</span></p>
              <p className="text-xs text-slate-500">{formatDate(leave.start_date)}{leave.end_date !== leave.start_date && ` – ${formatDate(leave.end_date)}`} · dicatat {leave.created_by_name}</p>
            </div>
            <button type="button" onClick={() => remove.mutate(leave.id)} disabled={remove.isPending} className="rounded-md p-1.5 text-slate-400 transition-[background-color,color] duration-150 hover:bg-red-50 hover:text-red-700" aria-label="Hapus libur" data-testid={`leave-delete-${leave.id}`}><Trash2 className="size-4" /></button>
          </li>
        ))}
        {leaves.data?.length === 0 && <li className="py-2 text-sm text-slate-400" data-testid="leave-empty">Belum ada jadwal libur.</li>}
      </ul>
    </section>
  );
}
