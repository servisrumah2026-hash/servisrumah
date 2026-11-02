import { useEffect, useRef } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock3, FlaskConical, Loader2, Wrench } from "lucide-react";
import { toast } from "sonner";

import { PayButton } from "@/components/PaymentPanel";
import { Button } from "@/components/ui/button";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { addMyRequestId, formatRupiah, type PaymentKind, type ServiceRequest, type SimulatedPayment } from "@/lib/servis";

function Shell({ children, testId }: { children: React.ReactNode; testId: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F1F5F9] px-4 py-10" data-testid={testId}>
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)] sm:p-8">
        <Link to="/" className="mb-6 flex items-center gap-2.5" data-testid="payment-brand-link"><span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span><span className="font-heading text-lg font-bold">Servis<span className="text-[#0F52BA]">Rumah</span></span></Link>
        {children}
      </div>
    </main>
  );
}

const isKind = (value: string | null | undefined): value is PaymentKind => value === "visit" || value === "balance";

/** Return page after checkout: polls the server (which asks Xendit) — the redirect itself is never trusted. */
export function PaymentResult() {
  const [params] = useSearchParams();
  const requestId = params.get("request_id") ?? "";
  const kind = params.get("kind");
  useEffect(() => { if (requestId) addMyRequestId(requestId); }, [requestId]);
  const status = useQuery({
    queryKey: ["payment-refresh", requestId, kind],
    queryFn: () => apiPost<ServiceRequest>(`/service-requests/${requestId}/payments/${kind}/refresh`, {}),
    enabled: Boolean(requestId) && isKind(kind),
    refetchInterval: (query) => {
      const invoice = isKind(kind) ? query.state.data?.payment?.[kind] : null;
      return invoice && invoice.status !== "pending" ? false : 3000;
    },
    retry: false,
  });
  const invoice = isKind(kind) ? status.data?.payment?.[kind] ?? null : null;
  const label = kind === "visit" ? "biaya kunjungan" : "sisa tagihan";

  return (
    <Shell testId="payment-result-page">
      {!isKind(kind) || !requestId || status.isError ? (
        <div data-testid="payment-result-error"><AlertTriangle className="size-8 text-amber-600" /><h1 className="mt-3 font-heading text-xl font-bold">Pembayaran tidak ditemukan</h1><p className="mt-2 text-sm text-slate-500">Buka pesanan Anda dari halaman utama untuk melihat status pembayaran.</p></div>
      ) : invoice?.status === "paid" ? (
        <div data-testid="payment-result-paid"><CheckCircle2 className="size-10 text-[#059669]" /><h1 className="mt-3 font-heading text-2xl font-bold">Pembayaran berhasil</h1><p className="mt-2 text-sm text-slate-600">{formatRupiah(invoice.amount)} untuk {label} {status.data?.request_code} sudah kami terima{invoice.method ? ` via ${invoice.method}` : ""}. {kind === "visit" ? "Pesanan Anda kini masuk antrean." : "Tagihan Anda lunas."}</p></div>
      ) : invoice?.status === "expired" ? (
        <div data-testid="payment-result-expired"><Clock3 className="size-8 text-amber-600" /><h1 className="mt-3 font-heading text-xl font-bold">Tagihan kedaluwarsa</h1><p className="mt-2 mb-4 text-sm text-slate-500">Buat tagihan baru untuk melanjutkan.</p><PayButton requestId={requestId} kind={kind} amount={invoice.amount} testId="payment-result-retry-button" /></div>
      ) : (
        <div data-testid="payment-result-pending"><Loader2 className="size-8 animate-spin text-[#0F52BA]" /><h1 className="mt-3 font-heading text-xl font-bold">Memeriksa pembayaran…</h1><p className="mt-2 text-sm text-slate-500">Halaman ini diperbarui otomatis. Jika sudah membayar, konfirmasi biasanya masuk dalam beberapa detik.</p></div>
      )}
      <Link to="/#tracking-section" className="mt-6 inline-flex text-sm font-bold text-[#0F52BA] hover:underline" data-testid="payment-result-home-link">Kembali ke pesanan saya</Link>
    </Shell>
  );
}

const METHODS = ["QRIS", "GoPay", "OVO", "BCA Virtual Account", "Kartu kredit"];

/** MOCKED checkout used only while no Xendit key is configured. */
export function PaymentSimulation() {
  const { requestId = "", kind } = useParams();
  const navigate = useNavigate();
  const method = useRef(METHODS[0]);
  const detail = useQuery({ queryKey: ["service-request", requestId], queryFn: () => apiGet<ServiceRequest>(`/service-requests/${requestId}`), enabled: Boolean(requestId), retry: false });
  const pay = useMutation({
    mutationFn: (payload: SimulatedPayment) => apiPost<ServiceRequest>(`/payments/simulate/${requestId}/${kind}`, payload),
    onSuccess: () => navigate(`/pembayaran?request_id=${requestId}&kind=${kind}`, { replace: true }),
    onError: (error) => toast.error(apiErrorMessage(error, "Simulasi pembayaran gagal")),
  });
  const invoice = isKind(kind) ? detail.data?.payment?.[kind] ?? null : null;

  return (
    <Shell testId="payment-simulation-page">
      <p className="inline-flex items-center gap-1.5 rounded-md bg-amber-100 px-2 py-1 text-xs font-bold text-amber-900" data-testid="payment-simulation-badge"><FlaskConical className="size-3.5" />MODE SIMULASI · tidak ada uang yang ditarik</p>
      <h1 className="mt-4 font-heading text-2xl font-bold">Pembayaran {kind === "visit" ? "biaya kunjungan" : "sisa tagihan"}</h1>
      {detail.isError || !isKind(kind) ? (
        <p className="mt-2 text-sm text-red-700" data-testid="payment-simulation-error">Tagihan tidak ditemukan.</p>
      ) : !invoice ? (
        <p className="mt-2 text-sm text-slate-500">Memuat tagihan…</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-500" data-testid="payment-simulation-code">{detail.data?.request_code} · {detail.data?.category_name}</p>
          <p className="mt-5 font-heading text-4xl font-bold text-slate-950" data-testid="payment-simulation-amount">{formatRupiah(invoice.amount)}</p>
          <fieldset className="mt-5 grid gap-2" data-testid="payment-simulation-methods">
            {METHODS.map((name) => (
              <label key={name} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold transition-[border-color,background-color] duration-150 has-[:checked]:border-[#0F52BA] has-[:checked]:bg-blue-50">
                <input type="radio" name="method" defaultChecked={name === METHODS[0]} onChange={() => { method.current = name; }} data-testid={`payment-simulation-method-${name.toLowerCase().replace(/\s+/g, "-")}`} />{name}
              </label>
            ))}
          </fieldset>
          {invoice.status === "paid" ? (
            <p className="mt-5 text-sm font-semibold text-[#065F46]" data-testid="payment-simulation-paid">Tagihan ini sudah lunas.</p>
          ) : (
            <Button type="button" onClick={() => pay.mutate({ method: method.current })} disabled={pay.isPending} className="mt-5 h-11 w-full bg-[#059669] hover:bg-[#047857]" data-testid="payment-simulation-pay-button">
              {pay.isPending && <Loader2 className="size-4 animate-spin" />}Bayar {formatRupiah(invoice.amount)} (simulasi)
            </Button>
          )}
          <p className="mt-3 text-xs text-slate-500">Halaman ini menggantikan halaman pembayaran Xendit sampai kunci Xendit dipasang.</p>
        </>
      )}
    </Shell>
  );
}
