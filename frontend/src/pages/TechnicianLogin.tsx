import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, LockKeyhole, Wrench } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { apiErrorMessage, apiPost } from "@/lib/api";
import { beginSession } from "@/lib/session";
import { rememberStaffLoginPath } from "@/lib/staffLogin";
import { InstallStaffApp } from "@/components/InstallStaffApp";
import { ForgotPasswordDialog } from "@/components/ForgotPasswordDialog";
import type { LoginGate, TechnicianUser } from "@/lib/servis";

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Jakarta" }).format(new Date()));
  return hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam";
}

/** `team` = opened on the staff subdomain: team-branded page (logo, greeting), no link back to the customer site. */
export default function TechnicianLogin({ team }: { team?: LoginGate }) {
  const brand = team?.brand_name || "ServisRumah";
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [forgotOpen, setForgotOpen] = useState(false);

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
      <meta name="robots" content="noindex, nofollow" />
      <section className="relative hidden overflow-hidden bg-[#0F52BA] p-12 text-white lg:flex lg:flex-col lg:justify-between" data-testid="technician-login-aside">
        <div className="pointer-events-none absolute -bottom-32 -left-24 size-96 rounded-full bg-white/10 blur-3xl" />
        {team ? (
          <span className="relative flex items-center gap-3" data-testid="technician-login-brand-link">
            {team.logo_url ? <img src={team.logo_url} alt={`Logo ${brand}`} className="size-12 rounded-xl object-cover shadow-md ring-2 ring-white/30" data-testid="team-login-logo" /> : <span className="flex size-12 items-center justify-center rounded-xl bg-white text-[#0F52BA]" data-testid="team-login-logo"><Wrench className="size-6" /></span>}
            <span><span className="block font-heading text-xl font-bold">{brand}</span><span className="block text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">Ruang kerja tim</span></span>
          </span>
        ) : (
          <Link to="/" className="flex items-center gap-2.5" data-testid="technician-login-brand-link">
            <span className="flex size-9 items-center justify-center rounded-xl bg-white text-[#0F52BA]"><Wrench className="size-5" /></span>
            <span className="font-heading text-lg font-bold">ServisRumah</span>
          </Link>
        )}
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-200">{team ? "Tim lapangan & operator" : "Panel teknisi"}</p>
          <h1 className="mt-4 max-w-md font-heading text-4xl font-bold leading-tight" data-testid="team-login-greeting">{team ? `${greeting()}, Tim ${brand}!` : "Semua pekerjaan lapangan dalam satu antrean."}</h1>
          <p className="mt-4 max-w-sm text-blue-100">{team ? "Semangat bertugas hari ini. Cek antrean, rute kunjungan, dan kabari pelanggan dari satu tempat." : "Terima permintaan, tetapkan teknisi, dan kabari pelanggan setiap kali progres berubah."}</p>
        </div>
        <p className="relative text-sm text-blue-200">Akses khusus teknisi, operator, dan super admin.</p>
      </section>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          {team ? (
            <div className="mb-8 flex items-center gap-3 lg:hidden" data-testid="team-login-mobile-brand">
              {team.logo_url ? <img src={team.logo_url} alt={`Logo ${brand}`} className="size-10 rounded-xl object-contain" /> : <span className="flex size-10 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span>}
              <span><span className="block font-heading font-bold text-slate-900">{greeting()}, Tim {brand}!</span><span className="block text-xs text-slate-500">Ruang kerja tim</span></span>
            </div>
          ) : (
            <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition-colors hover:text-[#0F52BA]" data-testid="technician-login-back-link">
              <ArrowLeft className="size-4" /> Kembali ke beranda
            </Link>
          )}
          <Card className="border-slate-200 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.35)]" data-testid="technician-login-card">
            <CardContent className="p-6 sm:p-7">
              <span className="flex size-11 items-center justify-center rounded-xl bg-blue-50 text-[#0F52BA]"><LockKeyhole className="size-5" /></span>
              <h2 className="mt-5 font-heading text-2xl font-bold text-slate-950" data-testid="technician-login-title">{team ? "Masuk ruang kerja" : "Masuk panel teknisi"}</h2>
              <p className="mt-1.5 text-sm text-slate-500" data-testid="technician-login-description">{team ? "Gunakan email dan kata sandi akun tim Anda." : "Gunakan akun teknisi yang diberikan operator."}</p>
              <form onSubmit={submit} className="mt-6 space-y-4" data-testid="technician-login-form">
                <label className="block text-sm font-semibold text-slate-700" htmlFor="technician-email">Email
                  <Input id="technician-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@servisrumah.id" className="mt-2 h-11" data-testid="technician-login-email-input" />
                </label>
                <div>
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-700" htmlFor="technician-password">Kata sandi</label>
                  <button type="button" onClick={() => setForgotOpen(true)} className="text-sm font-semibold text-[#0F52BA] transition-colors duration-150 hover:text-[#0B3C88] hover:underline" data-testid="technician-login-forgot-link">Lupa kata sandi?</button>
                </div>
                  <div className="mt-2"><PasswordInput id="technician-password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="h-11" data-testid="technician-login-password-input" /></div>
                </div>
                {errorMessage && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700" data-testid="technician-login-error">{errorMessage}</p>}
                <Button type="submit" disabled={login.isPending} className="h-11 w-full bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="technician-login-submit-button">
                  {login.isPending ? "Memeriksa..." : "Masuk"}
                </Button>
              </form>
              <div className="mt-5"><InstallStaffApp variant="banner" /></div>
              {forgotOpen && <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} initialEmail={email} />}
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
