import { Link, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { BadgeCheck, CalendarCheck, Loader2, MapPin, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { INTERVIEW_LABELS, formatDate, type AttendRequest, type AttendResult } from "@/lib/servis";

/** Public landing for the "Saya akan hadir" email button. Needs a tap (not auto-confirm) so email link scanners can't confirm for them. */
export default function InterviewAttend() {
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const attend = useMutation({ mutationFn: (payload: AttendRequest) => apiPost<AttendResult>("/applications/attend", payload) });
  const result = attend.data;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12" data-testid="interview-attend-page">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]">
        <Link to="/" className="mx-auto flex w-fit items-center gap-2" data-testid="attend-brand-link">
          <span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span>
          <span className="font-heading text-lg font-bold">Servis<span className="text-[#0F52BA]">Rumah</span></span>
        </Link>
        {result ? (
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
            <p className="mt-2 text-slate-600">Tekan tombol di bawah untuk memberi tahu tim penilai bahwa Anda akan datang ke wawancara / uji praktik.</p>
            {attend.isError && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" data-testid="attend-error">{apiErrorMessage(attend.error, "Konfirmasi gagal. Coba lagi.")}</p>}
            {!token && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" data-testid="attend-missing-token">Tautan tidak lengkap. Buka lagi tombol "Saya akan hadir" dari email Anda.</p>}
            <Button type="button" disabled={!token || attend.isPending} onClick={() => attend.mutate({ token })} className="mt-6 h-12 w-full bg-[#059669] text-base hover:bg-[#047857]" data-testid="attend-confirm-button">
              {attend.isPending ? <Loader2 className="size-4 animate-spin" /> : <BadgeCheck className="size-5" />}Saya akan hadir
            </Button>
            <Link to="/daftar-teknisi/status" className="mt-4 inline-block text-sm font-semibold text-[#0F52BA] hover:underline" data-testid="attend-status-link">Cek status pendaftaran</Link>
          </>
        )}
      </div>
    </main>
  );
}
