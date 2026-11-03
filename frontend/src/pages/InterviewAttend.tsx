import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { BadgeCheck, CalendarCheck, CalendarSync, Loader2, MapPin, Send, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { INTERVIEW_LABELS, formatDate, type AttendRequest, type AttendResult, type RescheduleAsk } from "@/lib/servis";

const tomorrowJakarta = () => {
  const d = new Date(Date.now() + 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d);
};

/** Public landing for the "Saya akan hadir" email button. Needs a tap (not auto-confirm) so email link scanners can't confirm for them. */
export default function InterviewAttend() {
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const attend = useMutation({ mutationFn: (payload: AttendRequest) => apiPost<AttendResult>("/applications/attend", payload) });
  const result = attend.data;
  const [asking, setAsking] = useState(false);
  const [proposal, setProposal] = useState({ date: "", time: "09:00", reason: "" });
  const reschedule = useMutation({ mutationFn: (payload: RescheduleAsk) => apiPost<AttendResult>("/applications/reschedule-request", payload) });
  const submitProposal = (event: FormEvent) => {
    event.preventDefault();
    reschedule.mutate({ token, ...proposal, reason: proposal.reason.trim() });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12" data-testid="interview-attend-page">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]">
        <Link to="/" className="mx-auto flex w-fit items-center gap-2" data-testid="attend-brand-link">
          <span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span>
          <span className="font-heading text-lg font-bold">Servis<span className="text-[#0F52BA]">Rumah</span></span>
        </Link>
        {reschedule.data ? (
          <div data-testid="reschedule-success">
            <span className="mx-auto mt-6 flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><CalendarSync className="size-7" /></span>
            <h1 className="mt-4 font-heading text-2xl font-bold text-slate-950">Permintaan terkirim</h1>
            <p className="mt-2 text-slate-600">Terima kasih, {reschedule.data.name}. Usulan {formatDate(proposal.date)} pukul {proposal.time} WIB sudah kami terima. Jadwal baru akan dikirim lewat email.</p>
            <Link to="/daftar-teknisi/status" className="mt-5 inline-block text-sm font-semibold text-[#0F52BA] hover:underline" data-testid="reschedule-status-link">Cek status pendaftaran</Link>
          </div>
        ) : asking ? (
          <form onSubmit={submitProposal} className="mt-6 space-y-3 text-left" data-testid="reschedule-form">
            <h1 className="text-center font-heading text-2xl font-bold text-slate-950">Minta jadwal lain</h1>
            <p className="text-center text-sm text-slate-600">Usulkan waktu pengganti. Tim penilai akan menyesuaikan dan mengirim jadwal baru.</p>
            <div className="grid grid-cols-2 gap-3">
              <Input type="date" required min={tomorrowJakarta()} value={proposal.date} onChange={(e) => setProposal((p) => ({ ...p, date: e.target.value }))} className="h-11" data-testid="reschedule-date-input" />
              <Input type="time" required value={proposal.time} onChange={(e) => setProposal((p) => ({ ...p, time: e.target.value }))} className="h-11" data-testid="reschedule-time-input" />
            </div>
            <Textarea required minLength={5} maxLength={300} rows={3} value={proposal.reason} onChange={(e) => setProposal((p) => ({ ...p, reason: e.target.value }))} placeholder="Alasan tidak bisa hadir, mis. sedang ada pekerjaan di luar kota" data-testid="reschedule-reason-input" />
            {reschedule.isError && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" data-testid="reschedule-error">{apiErrorMessage(reschedule.error, "Permintaan gagal dikirim")}</p>}
            <Button type="submit" disabled={reschedule.isPending} className="h-12 w-full bg-[#0F52BA] text-base hover:bg-[#0B3C88]" data-testid="reschedule-submit-button">{reschedule.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Kirim usulan</Button>
            <Button type="button" variant="ghost" onClick={() => setAsking(false)} className="w-full" data-testid="reschedule-back-button">Kembali</Button>
          </form>
        ) : result ? (
          <div data-testid="attend-success">
            <span className="mx-auto mt-6 flex size-14 items-center justify-center rounded-2xl bg-[#D1FAE5] text-[#065F46]"><BadgeCheck className="size-7" /></span>
            <h1 className="mt-4 font-heading text-2xl font-bold text-slate-950">Terima kasih, {result.name}!</h1>
            <p className="mt-2 text-slate-600">Kehadiran Anda sudah kami catat. Sampai jumpa di:</p>
            <div className="mt-4 rounded-xl bg-blue-50 p-4 text-left text-sm text-slate-700" data-testid="attend-schedule">
              <p className="font-heading font-bold text-[#0F52BA]">{INTERVIEW_LABELS[result.interview.kind]} · {result.code}</p>
              <p className="mt-1 font-semibold">{formatDate(result.interview.date)}, pukul {result.interview.time} WIB</p>
              <p className="flex items-center gap-1.5"><MapPin className="size-3.5" />{result.interview.location}</p>
              {result.interview.note && <p className="mt-1 text-slate-600">Catatan: {result.interview.note}</p>}
            </div>
            <p className="mt-4 text-xs text-slate-500">Bawa KTP asli dan datang 10 menit lebih awal.</p>
          </div>
        ) : (
          <>
            <span className="mx-auto mt-6 flex size-14 items-center justify-center rounded-2xl bg-blue-50 text-[#0F52BA]"><CalendarCheck className="size-7" /></span>
            <h1 className="mt-4 font-heading text-2xl font-bold text-slate-950" data-testid="attend-title">Konfirmasi kehadiran</h1>
            <p className="mt-2 text-slate-600">Beri tahu tim penilai apakah Anda bisa datang ke wawancara / uji praktik sesuai jadwal di email.</p>
            {attend.isError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" data-testid="attend-error">{apiErrorMessage(attend.error, "Konfirmasi gagal. Coba lagi.")}</p>}
            {!token && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" data-testid="attend-missing-token">Tautan tidak lengkap. Buka lagi tombol "Saya akan hadir" dari email Anda.</p>}
            <Button type="button" disabled={!token || attend.isPending} onClick={() => attend.mutate({ token })} className="mt-6 h-12 w-full bg-[#059669] text-base hover:bg-[#047857]" data-testid="attend-confirm-button">
              {attend.isPending ? <Loader2 className="size-4 animate-spin" /> : <BadgeCheck className="size-5" />}Saya akan hadir
            </Button>
            <Button type="button" variant="outline" disabled={!token} onClick={() => setAsking(true)} className="mt-3 h-11 w-full" data-testid="attend-reschedule-button"><CalendarSync className="size-4" />Tidak bisa? Minta jadwal lain</Button>
            <Link to="/daftar-teknisi/status" className="mt-4 inline-block text-sm font-semibold text-[#0F52BA] hover:underline" data-testid="attend-status-link">Cek status pendaftaran</Link>
          </>
        )}
      </div>
    </main>
  );
}
