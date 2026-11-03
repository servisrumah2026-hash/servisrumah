import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiErrorMessage, apiPut } from "@/lib/api";
import type { EmailUpdate, TechnicianAccount } from "@/lib/servis";

/** Sample/generated logins use the internal domain, which has no real inbox. */
export function isPlaceholderEmail(email: string): boolean {
  return email.toLowerCase().endsWith("@servisrumah.id");
}

/** Operator replaces a technician's login email with their real inbox. */
export function EditEmailDialog({ account, onClose }: { account: TechnicianAccount; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState(account.email && !isPlaceholderEmail(account.email) ? account.email : "");
  const save = useMutation({
    mutationFn: (payload: EmailUpdate) => apiPut<TechnicianAccount>(`/operator/accounts/${account.user_id}/email`, payload),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["operator-accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["operator-account-events"] });
      toast.success(`Email ${updated.name} diubah`, { description: `Login sekarang memakai ${updated.email}` });
      onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ email: email.trim() });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md" data-testid="edit-email-dialog">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-heading">Ubah email {account.name}</DialogTitle>
            <DialogDescription>Isi email asli teknisi. Email ini dipakai untuk login dan menerima kata sandi sementara saat lupa kata sandi. Kata sandinya tidak berubah.</DialogDescription>
          </DialogHeader>
          <p className="text-xs text-slate-500" data-testid="edit-email-current">Sekarang: <span className="font-semibold text-slate-700">{account.email}</span></p>
          <Input type="email" required autoFocus value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nama@gmail.com" className="h-11" data-testid="edit-email-input" />
          {save.isError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700" data-testid="edit-email-error">{apiErrorMessage(save.error, "Email gagal diubah")}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} data-testid="edit-email-cancel-button">Batal</Button>
            <Button type="submit" disabled={save.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="edit-email-save-button">
              {save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan email
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
