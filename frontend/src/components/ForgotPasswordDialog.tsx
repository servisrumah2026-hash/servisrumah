import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, MailCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiErrorMessage, apiPost } from "@/lib/api";
import type { ForgotPasswordResult } from "@/lib/servis";

/** "Lupa kata sandi": emails a temporary password; the account must set a new one on next login. */
export function ForgotPasswordDialog({ open, onOpenChange, initialEmail }: { open: boolean; onOpenChange: (open: boolean) => void; initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const forgot = useMutation({ mutationFn: () => apiPost<ForgotPasswordResult>("/auth/forgot-password", { email }) });

  const change = (next: boolean) => onOpenChange(next);  // parent mounts this fresh each time it opens
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    forgot.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="sm:max-w-md" data-testid="forgot-password-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading">Lupa kata sandi</DialogTitle>
          <DialogDescription>Masukkan email akun tim Anda. Kami kirim kata sandi sementara, lalu Anda diminta membuat kata sandi baru setelah masuk.</DialogDescription>
        </DialogHeader>
        {forgot.isSuccess ? (
          <div className="space-y-4" data-testid="forgot-password-success">
            <div className="flex items-start gap-3 rounded-xl bg-[#D1FAE5] p-4 text-sm text-[#065F46]">
              <MailCheck className="mt-0.5 size-5 shrink-0" />
              <p data-testid="forgot-password-success-message">{forgot.data.message}</p>
            </div>
            <Button type="button" className="w-full bg-[#0F52BA] hover:bg-[#0B3C88]" onClick={() => change(false)} data-testid="forgot-password-back-button">Kembali ke login</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" data-testid="forgot-password-form">
            <label className="block text-sm font-semibold text-slate-700" htmlFor="forgot-email">Email
              <Input id="forgot-email" type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@email.com" className="mt-2 h-11" data-testid="forgot-password-email-input" />
            </label>
            {forgot.isError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700" data-testid="forgot-password-error">{apiErrorMessage(forgot.error, "Gagal mengirim. Coba lagi sebentar.")}</p>}
            <Button type="submit" disabled={forgot.isPending} className="h-11 w-full bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="forgot-password-submit-button">
              {forgot.isPending ? <><Loader2 className="size-4 animate-spin" />Mengirim...</> : "Kirim kata sandi sementara"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
