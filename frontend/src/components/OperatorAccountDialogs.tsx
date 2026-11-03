import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiDelete, apiErrorMessage, apiPut } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { OperatorAccount, OperatorUpdate } from "@/lib/servis";

const ROLES = [["operator", "Operator", "Antrean, jadwal, teknisi"], ["assessor", "Asesor", "Menilai pendaftar teknisi"]] as const;

/** Super admin edits an operator / assessor: name, login email and role. */
export function EditOperatorDialog({ account, onClose }: { account: OperatorAccount; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<OperatorUpdate>({ name: account.name, email: account.email, role: account.role === "assessor" ? "assessor" : "operator" });
  const save = useMutation({
    mutationFn: (payload: OperatorUpdate) => apiPut<OperatorAccount>(`/superadmin/operators/${account.id}`, payload),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["superadmin-operators"] });
      toast.success(`Data ${updated.name} disimpan`, { description: updated.role !== account.role || updated.email !== account.email ? "Akun diminta masuk ulang agar perubahan berlaku." : undefined });
      onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ name: form.name.trim(), email: form.email.trim(), role: form.role });
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md" data-testid="edit-operator-dialog">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Edit {account.name}</DialogTitle>
            <DialogDescription>Kata sandi tidak berubah. Jika email atau peran diganti, akun ini keluar dan perlu masuk lagi.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="edit-operator-name">Nama</Label>
            <Input id="edit-operator-name" required minLength={2} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} data-testid="edit-operator-name-input" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-operator-email">Email login</Label>
            <Input id="edit-operator-email" type="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} data-testid="edit-operator-email-input" />
          </div>
          <div className="space-y-1.5">
            <Label>Peran</Label>
            <div className="grid grid-cols-2 gap-2">
              {ROLES.map(([value, label, hint]) => (
                <button key={value} type="button" onClick={() => setForm((f) => ({ ...f, role: value }))} aria-pressed={form.role === value} className={cn("rounded-lg border p-2.5 text-left transition-colors duration-150", form.role === value ? "border-[#0F52BA] bg-blue-50" : "border-slate-200 hover:border-slate-300")} data-testid={`edit-operator-role-${value}`}>
                  <span className="block text-sm font-bold text-slate-900">{label}</span><span className="block text-xs text-slate-500">{hint}</span>
                </button>
              ))}
            </div>
          </div>
          {save.isError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700" data-testid="edit-operator-error">{apiErrorMessage(save.error, "Data gagal disimpan")}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} data-testid="edit-operator-cancel-button">Batal</Button>
            <Button type="submit" disabled={save.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="edit-operator-save-button">{save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Permanent removal of an operator / assessor login (super admin accounts can't be deleted). */
export function DeleteOperatorDialog({ account, onClose }: { account: OperatorAccount; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const firstName = account.name.split(" ")[0];
  const remove = useMutation({
    mutationFn: () => apiDelete<OperatorAccount>(`/superadmin/operators/${account.id}`),
    onSuccess: (gone) => {
      void queryClient.invalidateQueries({ queryKey: ["superadmin-operators"] });
      toast.success(`Akun ${gone.name} dihapus`);
      onClose();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Akun gagal dihapus")),
  });
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-sm" data-testid="delete-operator-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-bold text-red-700">Hapus {account.name}?</DialogTitle>
          <DialogDescription>Akun login {account.email} dihapus permanen dan langsung keluar dari semua perangkat. Penilaian dan catatan yang pernah dibuat tetap tersimpan. Jika hanya ingin menghentikan sementara, pilih <b>Nonaktifkan</b>.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="delete-operator-confirm">Ketik <b>{firstName}</b> untuk konfirmasi</Label>
          <Input id="delete-operator-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-testid="delete-operator-confirm-input" />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} data-testid="delete-operator-cancel-button">Batal</Button>
          <Button type="button" variant="destructive" disabled={remove.isPending || typed.trim().toLowerCase() !== firstName.toLowerCase()} onClick={() => remove.mutate()} data-testid="delete-operator-confirm-button">
            {remove.isPending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}Hapus permanen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
