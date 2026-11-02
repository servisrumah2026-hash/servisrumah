import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage, apiPost } from "@/lib/api";
import type { ChangePassword, TechnicianUser } from "@/lib/servis";

/** `forced` = signed in with a temporary password: the dialog can't be dismissed until it's changed. */
export function ChangePasswordDialog({ open, forced, onClose }: { open: boolean; forced: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = confirm.length > 0 && confirm !== next;

  const save = useMutation({
    mutationFn: (payload: ChangePassword) => apiPost<TechnicianUser>("/auth/change-password", payload),
    onSuccess: (user) => {
      queryClient.setQueryData(["auth", "me"], user);
      toast.success("Kata sandi berhasil diganti");
      setCurrent("");
      setNext("");
      setConfirm("");
      onClose();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Kata sandi gagal diganti")),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (next !== confirm) return;
    save.mutate({ current_password: current, new_password: next });
  };

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value && !forced) onClose(); }}>
      <DialogContent className="sm:max-w-sm" showCloseButton={!forced} data-testid="change-password-dialog">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <span className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-[#0F52BA]"><KeyRound className="size-5" /></span>
            <DialogTitle className="font-heading text-lg font-bold" data-testid="change-password-title">{forced ? "Buat kata sandi baru" : "Ganti kata sandi"}</DialogTitle>
            <DialogDescription data-testid="change-password-description">
              {forced ? "Anda masuk dengan kata sandi sementara. Ganti dulu sebelum melanjutkan." : "Perangkat lain yang masih masuk akan otomatis keluar."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="cp-current">{forced ? "Kata sandi sementara" : "Kata sandi saat ini"}</Label>
            <Input id="cp-current" type="password" value={current} onChange={(event) => setCurrent(event.target.value)} required autoComplete="current-password" data-testid="change-password-current-input" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-new">Kata sandi baru (min. 8 karakter)</Label>
            <Input id="cp-new" type="password" value={next} onChange={(event) => setNext(event.target.value)} required minLength={8} autoComplete="new-password" data-testid="change-password-new-input" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-confirm">Ulangi kata sandi baru</Label>
            <Input id="cp-confirm" type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required minLength={8} autoComplete="new-password" aria-invalid={mismatch} data-testid="change-password-confirm-input" />
            {mismatch && <p className="text-xs font-semibold text-red-600" data-testid="change-password-mismatch">Kata sandi baru tidak sama.</p>}
          </div>
          <DialogFooter>
            {!forced && <Button type="button" variant="outline" onClick={onClose} data-testid="change-password-cancel-button">Batal</Button>}
            <Button type="submit" disabled={save.isPending || mismatch || next.length < 8} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="change-password-submit-button">
              {save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan kata sandi
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
