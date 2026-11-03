import { useState } from "react";
import { LogOut, Wrench } from "lucide-react";

import { AccountMenu } from "@/components/AccountMenu";
import { ApplicationsPanel } from "@/components/ApplicationsPanel";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";
import { InstallStaffApp } from "@/components/InstallStaffApp";
import { PushNotificationsCard } from "@/components/PushNotificationsCard";
import { Button } from "@/components/ui/button";
import { endSession } from "@/lib/session";
import type { TechnicianUser } from "@/lib/servis";
import { staffLoginPath } from "@/lib/staffLogin";

/** Assessors only review technician applications, so they get a focused workspace instead of the ops dashboard. */
export function AssessorWorkspace({ user }: { user: TechnicianUser }) {
  const [changingPassword, setChangingPassword] = useState(false);
  return (
    <main className="min-h-screen bg-[#F1F5F9]" data-testid="assessor-workspace">
      <meta name="robots" content="noindex, nofollow" />
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[#0F52BA] text-white"><Wrench className="size-5" /></span>
            <span className="hidden font-heading text-lg font-bold sm:inline">Servis<span className="text-[#0F52BA]">Rumah</span></span>
            <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800" data-testid="assessor-role-label">Asesor</span>
          </div>
          <div className="flex items-center gap-3">
            <InstallStaffApp />
            <AccountMenu user={user} onChangePassword={() => setChangingPassword(true)} />
            <Button type="button" variant="outline" size="lg" onClick={() => void endSession(staffLoginPath())} className="text-red-700 hover:bg-red-50 hover:text-red-800" data-testid="assessor-logout-button"><LogOut className="size-4" /><span className="hidden sm:inline">Keluar</span></Button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0F52BA]">Halo, {user.name}</p>
        <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight text-slate-950" data-testid="assessor-title">Penilaian calon teknisi</h1>
        <PushNotificationsCard hint="HP ini berbunyi setiap ada pendaftar teknisi baru yang perlu dinilai." />
        <div className="mt-5"><ApplicationsPanel /></div>
      </div>
      <ChangePasswordDialog open={user.must_change_password || changingPassword} forced={user.must_change_password} onClose={() => setChangingPassword(false)} />
    </main>
  );
}
