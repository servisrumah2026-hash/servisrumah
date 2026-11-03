import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { isPlaceholderEmail } from "@/components/EditEmailDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiDelete, apiErrorMessage, apiPost, apiPut } from "@/lib/api";
import type { BulkDelete, DeleteResult, EmailUpdate, TechnicianAccount, TechnicianProfileUpdate } from "@/lib/servis";

const REFRESH = ["operator-accounts", "operator-account-events", "technician-roster", "technician-requests", "technician-calendar", "technician-summary", "technician-route", "technician-ratings"];

function useRefresh() {
  const queryClient = useQueryClient();
  return () => REFRESH.forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] }));
}

/** Edit name, phone, specialty and (if the technician has a login) email in one place. */
export function EditTechnicianDialog({ account, onClose }: { account: TechnicianAccount; onClose: () => void }) {
  const refresh = useRefresh();
  const [form, setForm] = useState<TechnicianProfileUpdate>({ name: account.name, phone: account.phone, specialty: account.specialty });
  const [email, setEmail] = useState(account.email ?? "");
  const save = useMutation({
    mutationFn: async () => {
      let updated = await apiPut<TechnicianAccount>(`/operator/accounts/technicians/${account.technician_id}`, { name: form.name.trim(), phone: form.phone.trim(), specialty: form.specialty.trim() } satisfies TechnicianProfileUpdate);
      const nextEmail = email.trim().toLowerCase();
      if (account.user_id && nextEmail && nextEmail !== (account.email ?? "").toLowerCase()) {
        updated = await apiPut<TechnicianAccount>(`/operator/accounts/${account.user_id}/email`, { email: nextEmail } satisfies EmailUpdate);
      }
      return updated;
    },
    onSuccess: (updated) => {
      refresh();
      toast.success(`Data ${updated.name} disimpan`);
      onClose();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };
  const field = (key: keyof TechnicianProfileUpdate, label: string, type = "text") => (
    <div className="space-y-1.5">
      <Label htmlFor={`edit-${key}`}>{label}</Label>
      <Input id={`edit-${key}`} type={type} required minLength={key === "phone" ? 8 : 2} value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} data-testid={`edit-technician-${key}-input`} />
    </div>
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md" data-testid="edit-technician-dialog">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Edit {account.name}</DialogTitle>
            <DialogDescription>Perubahan langsung tampil di antrean, rute, dan halaman lacak pelanggan. Kata sandi tidak berubah.</DialogDescription>
          </DialogHeader>
          {field("name", "Nama teknisi")}
          {field("phone", "Nomor telepon / WA", "tel")}
          {field("specialty", "Keahlian")}
          {account.user_id && (
            <div className="space-y-1.5">
              <Label htmlFor="edit-email">Email login</Label>
              <Input id="edit-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="edit-technician-email-input" />
              {isPlaceholderEmail(email) && <p className="text-[11px] font-semibold text-amber-700">Email contoh — ganti dengan email asli agar "Lupa kata sandi" sampai ke teknisi.</p>}
            </div>
          )}
          {save.isError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700" data-testid="edit-technician-error">{apiErrorMessage(save.error, "Data gagal disimpan")}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} data-testid="edit-technician-cancel-button">Batal</Button>
            <Button type="submit" disabled={save.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="edit-technician-save-button">{save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Permanent removal — confirm by typing the technician's first name. */
export function DeleteTechnicianDialog({ account, onClose }: { account: TechnicianAccount; onClose: () => void }) {
  const refresh = useRefresh();
  const [typed, setTyped] = useState("");
  const firstName = account.name.split(" ")[0];
  const remove = useMutation({
    mutationFn: () => apiDelete<DeleteResult>(`/operator/accounts/technicians/${account.technician_id}`),
    onSuccess: (result) => {
      refresh();
      toast.success(`Akun ${result.name} dihapus`, {
        description: result.released_visits > 0 ? `${result.reassigned_visits} kunjungan dipindah ke teknisi lain${result.released_visits > result.reassigned_visits ? `, ${result.released_visits - result.reassigned_visits} kembali ke antrean` : ""}` : "Tidak ada kunjungan aktif",
      });
      onClose();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Akun gagal dihapus")),
  });

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-sm" data-testid="delete-technician-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-bold text-red-700">Hapus {account.name}?</DialogTitle>
          <DialogDescription>
            Akun login dihapus permanen dan teknisi hilang dari semua daftar. Kunjungan yang belum selesai dipindah otomatis ke teknisi lain atau kembali ke antrean.
            Riwayat servis, rating, dan pembayaran lama tetap tersimpan. Jika hanya ingin menghentikan sementara, pilih <b>Nonaktifkan</b>.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="delete-confirm">Ketik <b>{firstName}</b> untuk konfirmasi</Label>
          <Input id="delete-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-testid="delete-technician-confirm-input" />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} data-testid="delete-technician-cancel-button">Batal</Button>
          <Button type="button" variant="destructive" disabled={remove.isPending || typed.trim().toLowerCase() !== firstName.toLowerCase()} onClick={() => remove.mutate()} data-testid="delete-technician-confirm-button">
            {remove.isPending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}Hapus permanen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Sample/test logins: placeholder domains used during setup and testing (never a real team inbox). */
export const isSampleAccount = (account: TechnicianAccount) => !account.email || /@(servisrumah\.id|example\.com|resend\.dev)$/i.test(account.email);

/** Delete several technicians at once — confirm by typing HAPUS. */
export function BulkDeleteDialog({ accounts, onClose, onDone }: { accounts: TechnicianAccount[]; onClose: () => void; onDone: () => void }) {
  const refresh = useRefresh();
  const [typed, setTyped] = useState("");
  const remove = useMutation({
    mutationFn: () => apiPost<DeleteResult[]>("/operator/accounts/technicians/bulk-delete", { technician_ids: accounts.map((a) => a.technician_id) } satisfies BulkDelete),
    onSuccess: (results) => {
      refresh();
      const released = results.reduce((sum, r) => sum + r.released_visits, 0);
      toast.success(`${results.length} akun dihapus`, { description: released ? `${released} kunjungan dilepas ke teknisi lain / antrean` : undefined });
      onDone();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Akun gagal dihapus")),
  });
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md" data-testid="bulk-delete-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-bold text-red-700">Hapus {accounts.length} akun teknisi?</DialogTitle>
          <DialogDescription>Akun login dihapus permanen. Kunjungan yang belum selesai dipindah ke teknisi lain atau kembali ke antrean; riwayat servis & rating tetap tersimpan.</DialogDescription>
        </DialogHeader>
        <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-3 text-sm" data-testid="bulk-delete-list">
          {accounts.map((a) => <li key={a.technician_id} className="flex justify-between gap-2"><span className="font-semibold text-slate-800">{a.name}</span><span className="truncate text-xs text-slate-500">{a.email ?? "tanpa login"}</span></li>)}
        </ul>
        <div className="space-y-1.5">
          <Label htmlFor="bulk-delete-confirm">Ketik <b>HAPUS</b> untuk konfirmasi</Label>
          <Input id="bulk-delete-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-testid="bulk-delete-confirm-input" />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} data-testid="bulk-delete-cancel-button">Batal</Button>
          <Button type="button" variant="destructive" disabled={remove.isPending || typed.trim().toUpperCase() !== "HAPUS"} onClick={() => remove.mutate()} data-testid="bulk-delete-confirm-button">
            {remove.isPending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}Hapus {accounts.length} akun
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
