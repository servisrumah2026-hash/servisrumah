import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Loader2, Mail, Phone, UserPlus, Wrench } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import type { AccountCreate, TechnicianAccount, TemporaryPassword } from "@/lib/servis";

const EMPTY: AccountCreate = { name: "", phone: "", specialty: "", email: "", password: "" };
const FIELDS: { key: keyof AccountCreate; label: string; type: string; placeholder: string }[] = [
  { key: "name", label: "Nama teknisi", type: "text", placeholder: "Dimas Prakoso" },
  { key: "phone", label: "Nomor telepon", type: "tel", placeholder: "0812xxxxxxxx" },
  { key: "specialty", label: "Keahlian", type: "text", placeholder: "AC & Kulkas" },
  { key: "email", label: "Email login", type: "email", placeholder: "dimas@servisrumah.id" },
  { key: "password", label: "Kata sandi awal (min. 8 karakter)", type: "text", placeholder: "••••••••" },
];

/** Operator-only: technician login accounts — create new ones and issue temporary passwords. */
export function AccountsPanel() {
  const queryClient = useQueryClient();
  const accounts = useQuery({ queryKey: ["operator-accounts"], queryFn: () => apiGet<TechnicianAccount[]>("/operator/accounts") });
  const list = accounts.isError ? [] : accounts.data ?? [];
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<AccountCreate>(EMPTY);
  const [confirmReset, setConfirmReset] = useState<TechnicianAccount | null>(null);
  const [temp, setTemp] = useState<TemporaryPassword | null>(null);
  const [copied, setCopied] = useState(false);

  const create = useMutation({
    mutationFn: (payload: AccountCreate) => apiPost<TechnicianAccount>("/operator/accounts", payload),
    onSuccess: (account) => {
      queryClient.invalidateQueries({ queryKey: ["operator-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["technician-roster"] });
      queryClient.invalidateQueries({ queryKey: ["technician-ratings"] });
      toast.success(`Akun ${account.name} dibuat`, { description: account.email ?? undefined });
      setCreating(false);
      setForm(EMPTY);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Akun gagal dibuat")),
  });
  const reset = useMutation({
    mutationFn: (userId: string) => apiPost<TemporaryPassword>(`/operator/accounts/${userId}/reset-password`),
    onSuccess: (result) => {
      setConfirmReset(null);
      setCopied(false);
      setTemp(result);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Kata sandi gagal direset")),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate(form);
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast.info("Salin kata sandi secara manual");
    }
  };

  return (
    <div className="space-y-4" data-testid="accounts-panel">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div>
          <p className="font-heading text-base font-bold text-slate-900">Akun teknisi</p>
          <p className="text-sm text-slate-500">Tiap teknisi hanya melihat kunjungan yang ditugaskan kepadanya.</p>
        </div>
        <Button type="button" onClick={() => setCreating(true)} className="w-fit bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="accounts-create-open-button"><UserPlus className="size-4" />Tambah teknisi</Button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="accounts-list">
        {list.map((account) => (
          <div key={account.technician_id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-[box-shadow] duration-200 hover:shadow-md" data-testid={`account-card-${account.technician_id}`}>
            <p className="font-heading font-bold text-slate-900" data-testid={`account-name-${account.technician_id}`}>{account.name}</p>
            <div className="mt-2 space-y-1 text-xs text-slate-500">
              <p className="flex items-center gap-1.5"><Wrench className="size-3.5" />{account.specialty}</p>
              <p className="flex items-center gap-1.5"><Phone className="size-3.5" />{account.phone}</p>
              <p className="flex items-center gap-1.5 font-semibold text-slate-700" data-testid={`account-email-${account.technician_id}`}><Mail className="size-3.5" />{account.email ?? "Belum punya login"}</p>
            </div>
            {account.user_id && (
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirmReset(account)} className="mt-3" data-testid={`account-reset-button-${account.technician_id}`}>
                <KeyRound className="size-3.5" />Reset kata sandi
              </Button>
            )}
          </div>
        ))}
        {list.length === 0 && <p className="text-sm text-slate-400" data-testid="accounts-empty">{accounts.isLoading ? "Memuat akun..." : "Daftar akun belum bisa dimuat."}</p>}
      </div>

      <Dialog open={creating} onOpenChange={(open) => { if (!open) setCreating(false); }}>
        <DialogContent className="sm:max-w-md" data-testid="accounts-create-dialog">
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="font-heading text-lg font-bold">Tambah teknisi & akun login</DialogTitle>
              <DialogDescription>Teknisi baru langsung bisa ditugaskan dan masuk ke panel.</DialogDescription>
            </DialogHeader>
            {FIELDS.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={`account-${field.key}`}>{field.label}</Label>
                <Input id={`account-${field.key}`} type={field.type} value={form[field.key]} placeholder={field.placeholder} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} required minLength={field.key === "password" ? 8 : 2} data-testid={`accounts-create-${field.key}-input`} />
              </div>
            ))}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreating(false)} data-testid="accounts-create-cancel-button">Batal</Button>
              <Button type="submit" disabled={create.isPending} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="accounts-create-submit-button">{create.isPending && <Loader2 className="size-4 animate-spin" />}Buat akun</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmReset !== null} onOpenChange={(open) => { if (!open) setConfirmReset(null); }}>
        <DialogContent className="sm:max-w-sm" data-testid="accounts-reset-confirm-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Reset kata sandi {confirmReset?.name}?</DialogTitle>
            <DialogDescription>Kata sandi lama langsung tidak berlaku dan teknisi akan keluar dari semua perangkat.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmReset(null)} data-testid="accounts-reset-cancel-button">Batal</Button>
            <Button type="button" variant="destructive" disabled={reset.isPending} onClick={() => confirmReset?.user_id && reset.mutate(confirmReset.user_id)} data-testid="accounts-reset-confirm-button">{reset.isPending && <Loader2 className="size-4 animate-spin" />}Reset</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={temp !== null} onOpenChange={(open) => { if (!open) setTemp(null); }}>
        <DialogContent className="sm:max-w-sm" data-testid="accounts-temp-password-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Kata sandi sementara</DialogTitle>
            <DialogDescription>Hanya ditampilkan sekali. Teruskan ke teknisi untuk login dengan {temp?.email}.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-lg bg-slate-100 p-3">
            <code className="min-w-0 flex-1 truncate font-mono text-base font-bold text-slate-900" data-testid="accounts-temp-password-value">{temp?.temporary_password}</code>
            <Button type="button" size="sm" variant="outline" onClick={() => temp && copy(temp.temporary_password)} data-testid="accounts-temp-password-copy-button">{copied ? <Check className="size-3.5 text-[#059669]" /> : <Copy className="size-3.5" />}{copied ? "Tersalin" : "Salin"}</Button>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setTemp(null)} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="accounts-temp-password-done-button">Selesai</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
