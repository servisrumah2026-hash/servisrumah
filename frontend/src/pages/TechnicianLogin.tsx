import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, LockKeyhole, Wrench } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { beginSession } from "@/lib/session";
import { rememberStaffLoginPath } from "@/lib/staffLogin";
import type { TechnicianUser } from "@/lib/servis";

export default function TechnicianLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const login = useMutation({
    mutationFn: () => apiPost<TechnicianUser>("/auth/login", { email, password }),
    onSuccess: (user) => {
      beginSession();
      rememberStaffLoginPath(window.location.pathname);
      toast.success(`Selamat datang, ${user.name}`);
      navigate("/teknisi", { replace: true });
    },
    onError: (error) => setErrorMessage(apiErrorMessage(error, "Gagal masuk. Coba lagi sebentar.")),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    login.mutate();
  };

  return (
    <main className="grid min-h-screen bg-[#F8FAFC] lg:grid-cols-[1fr_1.1fr]">
      <section className="relative hidden overflow-hidden bg-[#0F52BA] p-12 text-white lg:flex lg:flex-col lg:justify-between" data-testid="technician-login-aside">
        <div className="pointer-events-none absolute -bottom-32 -left-24 size-96 rounded-full bg-white/10 blur-3xl" />
        <Link to="/" className="flex items-center gap-2.5" data-testid="technician-login-brand-link">
          <span className="flex size-9 items-center justify-center rounded-xl bg-white text-[#0F52BA]"><Wrench className="size-5" /></span>
          <span className="font-heading text-lg font-bold">ServisRumah</span>
        </Link>
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-200">Panel teknisi</p>
          <h1 className="mt-4 max-w-md font-heading text-4xl font-bold leading-tight">Semua pekerjaan lapangan dalam satu antrean.</h1>
          <p className="mt-4 max-w-sm text-blue-100">Terima permintaan, tetapkan teknisi, dan kabari pelanggan setiap kali progres berubah.</p>
        </div>
        <p className="relative text-sm text-blue-200">Akses khusus teknisi dan operator.</p>
      </section>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition-colors hover:text-[#0F52BA]" data-testid="technician-login-back-link">
            <ArrowLeft className="size-4" /> Kembali ke beranda
          </Link>
          <Card className="border-slate-200 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]" data-testid="technician-login-card">
            <CardContent className="p-6 sm:p-7">
              <span className="flex size-11 items-center justify-center rounded-xl bg-blue-50 text-[#0F52BA]"><LockKeyhole className="size-5" /></span>
              <h2 className="mt-5 font-heading text-2xl font-bold text-slate-950" data-testid="technician-login-title">Masuk panel teknisi</h2>
              <p className="mt-1.5 text-sm text-slate-500" data-testid="technician-login-description">Gunakan akun teknisi yang diberikan operator.</p>
              <form onSubmit={submit} className="mt-6 space-y-4" data-testid="technician-login-form">
                <label className="block text-sm font-semibold text-slate-700" htmlFor="technician-email">Email
                  <Input id="technician-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@servisrumah.id" className="mt-2 h-11" data-testid="technician-login-email-input" />
                </label>
                <label className="block text-sm font-semibold text-slate-700" htmlFor="technician-password">Kata sandi
                  <Input id="technician-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-11" data-testid="technician-login-password-input" />
                </label>
                {errorMessage && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700" data-testid="technician-login-error">{errorMessage}</p>}
                <Button type="submit" disabled={login.isPending} className="h-11 w-full bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="technician-login-submit-button">
                  {login.isPending ? "Memeriksa..." : "Masuk"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
