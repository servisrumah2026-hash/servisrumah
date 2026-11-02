import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Link2, Loader2, LockKeyhole } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import { formatDateTime } from "@/lib/servis";
import { rememberStaffLoginPath } from "@/lib/staffLogin";
import type { StaffAccess, StaffAccessView } from "@/lib/servis";

const VALID = /^[a-z0-9][a-z0-9-]{4,39}$/;
const HOST = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

/** Super admin: secret staff login address and the standard initial password for new accounts. */
export function StaffAccessCard() {
  const queryClient = useQueryClient();
  const access = useQuery({ queryKey: ["staff-access"], queryFn: () => apiGet<StaffAccessView>("/superadmin/staff-access") });
  const [path, setPath] = useState("");
  const [password, setPassword] = useState("");
  const [host, setHost] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (access.data) {
      setPath(access.data.login_path ?? "");
      setPassword(access.data.default_password);
      setHost(access.data.staff_host ?? "");
    }
  }, [access.data]);
  const save = useMutation({
    mutationFn: (payload: StaffAccess) => apiPut<StaffAccessView>("/superadmin/staff-access", payload),
    onSuccess: (view) => {
      queryClient.setQueryData(["staff-access"], view);
      rememberStaffLoginPath(new URL(view.login_url).pathname);
      toast.success("Akses staf disimpan", { description: `Alamat login: ${view.login_url}` });
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Akses staf gagal disimpan")),
  });
  const reopen = useMutation({
    mutationFn: () => apiPost<StaffAccessView>("/superadmin/staff-access/reopen-secret"),
    onSuccess: (view) => { queryClient.setQueryData(["staff-access"], view); toast.success("Alamat rahasia dibuka lagi", { description: "Tertutup otomatis lagi begitu subdomain staf dikunjungi." }); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal membuka alamat rahasia")),
  });
  const cleaned = path.trim().toLowerCase();
  const cleanedHost = host.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const hostOk = cleanedHost === "" || HOST.test(cleanedHost);
  const pathOk = cleaned === "" || VALID.test(cleaned);
  const copy = async () => {
    if (!access.data) return;
    await navigator.clipboard.writeText(access.data.login_url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="staff-access-card">
      <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><LockKeyhole className="size-4 text-[#0F52BA]" />Alamat login staf & sandi awal</p>
      <p className="text-sm text-slate-500">Halaman login hanya terbuka di alamat ini. Alamat lain (termasuk /teknisi/login setelah diganti) menampilkan halaman utama biasa.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm">
        <Link2 className="size-4 text-slate-400" />
        <code className="min-w-0 flex-1 truncate font-mono font-semibold text-slate-800" data-testid="staff-access-login-url">{access.data?.login_url ?? "Memuat…"}</code>
        <Button type="button" size="sm" variant="outline" onClick={() => void copy()} data-testid="staff-access-copy-button">{copied ? <Check className="size-3.5 text-[#059669]" /> : <Copy className="size-3.5" />}{copied ? "Tersalin" : "Salin"}</Button>
      </div>
      <div className="mt-4 space-y-1.5 rounded-lg border border-blue-100 bg-blue-50/50 p-3">
        <Label htmlFor="staff-host">Subdomain khusus staf</Label>
        <Input id="staff-host" value={host} onChange={(event) => setHost(event.target.value)} placeholder="contoh: tim.servisrumah.com" className="bg-white" data-testid="staff-access-host-input" />
        <p className={hostOk ? "text-xs text-slate-500" : "text-xs text-red-700"} data-testid="staff-access-host-hint">
          {access.data?.staff_host && (access.data.staff_host_live_at ? (
            <span className="mb-1 flex flex-wrap items-center gap-2 font-semibold text-emerald-700" data-testid="staff-access-host-live">
              Subdomain aktif sejak {formatDateTime(access.data.staff_host_live_at)} — login lewat alamat rahasia sudah ditutup di semua alamat.
              <button type="button" onClick={() => reopen.mutate()} disabled={reopen.isPending} className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-bold text-amber-800 transition-[background-color] duration-150 hover:bg-amber-50" data-testid="staff-access-reopen-button">Buka lagi alamat rahasia (darurat)</button>
            </span>
          ) : (
            <span className="mb-1 block font-semibold text-amber-700" data-testid="staff-access-host-pending">Menunggu kunjungan pertama ke {access.data.staff_host}. Begitu subdomain bisa dibuka, alamat rahasia otomatis ditutup.</span>
          ))}
          {hostOk ? "Bila diisi: login staf hanya terbuka di subdomain ini (langsung di halaman depannya). Di domain utama dan subdomain lain, halaman login tidak pernah tampil. Alamat pratinjau tetap memakai alamat rahasia di bawah sampai domain aktif." : "Tulis nama domain saja, misal tim.servisrumah.com"}
        </p>
      </div>
      <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(event) => { event.preventDefault(); if (pathOk && hostOk && password.length >= 8) save.mutate({ login_path: cleaned || null, default_password: password, staff_host: cleanedHost || null }); }} data-testid="staff-access-form">
        <div className="space-y-1.5">
          <Label htmlFor="staff-login-path">Alamat login rahasia</Label>
          <div className="flex items-center rounded-md border border-slate-200 bg-white pl-3 text-sm text-slate-400 focus-within:border-[#0F52BA]">/
            <input id="staff-login-path" value={path} onChange={(event) => setPath(event.target.value)} placeholder="contoh: masuk-tim-sr26" className="h-9 min-w-0 flex-1 bg-transparent px-1 text-slate-900 outline-none" data-testid="staff-access-path-input" />
          </div>
          <p className={pathOk ? "text-xs text-slate-400" : "text-xs text-red-700"} data-testid="staff-access-path-hint">{pathOk ? "5–40 huruf kecil, angka, atau tanda hubung. Kosongkan untuk /teknisi/login." : "Hanya huruf kecil, angka, tanda hubung; 5–40 karakter"}</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="staff-default-password">Kata sandi awal standar</Label>
          <Input id="staff-default-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} data-testid="staff-access-password-input" />
          <p className="text-xs text-slate-400">Dipakai akun baru bila kolom sandi dikosongkan; wajib diganti saat masuk pertama.</p>
        </div>
        <Button type="submit" disabled={!pathOk || !hostOk || password.length < 8 || save.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88] sm:mb-5" data-testid="staff-access-save-button">{save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan</Button>
      </form>
    </section>
  );
}
