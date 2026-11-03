import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FileSpreadsheet, KeyRound, LayoutGrid, Lock, LockOpen, Loader2, Mail, Pencil, Phone, Table2, Trash2, UserCheck, UserPlus, UserX, Wrench } from "lucide-react";
import { toast } from "sonner";

import { AccountHistory } from "@/components/AccountHistory";
import { isPlaceholderEmail } from "@/components/EditEmailDialog";
import { BulkDeleteDialog, DeleteTechnicianDialog, EditTechnicianDialog, isSampleAccount } from "@/components/TechnicianEditDialogs";
import { UserAvatar, uploadPhoto } from "@/components/UserAvatar";
import { BusinessProfileCard } from "@/components/OperatorSettings";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { AccountCreated, PhotoUpdate, CapacityUpdate, AccountCreate, DeactivateAccount, DeactivateResult, TechnicianAccount, TemporaryPassword } from "@/lib/servis";

const EMPTY: AccountCreate = { name: "", phone: "", specialty: "", email: "", password: "" };
const FIELDS: { key: keyof AccountCreate; label: string; type: string; placeholder: string }[] = [
  { key: "name", label: "Nama teknisi", type: "text", placeholder: "Dimas Prakoso" },
  { key: "phone", label: "Nomor telepon", type: "tel", placeholder: "0812xxxxxxxx" },
  { key: "specialty", label: "Keahlian", type: "text", placeholder: "AC & Kulkas" },
  { key: "email", label: "Email asli teknisi (untuk login & lupa kata sandi)", type: "email", placeholder: "nama@gmail.com" },
  { key: "password", label: "Kata sandi awal (kosongkan = sandi standar)", type: "text", placeholder: "Sandi standar" },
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
  const [created, setCreated] = useState<AccountCreated | null>(null);
  const [copied, setCopied] = useState(false);
  const [deactivating, setDeactivating] = useState<TechnicianAccount | null>(null);
  const [release, setRelease] = useState(true);
  const [editing, setEditing] = useState<TechnicianAccount | null>(null);
  const [deleting, setDeleting] = useState<TechnicianAccount | null>(null);
  const [layout, setLayout] = useState<"cards" | "table">(() => (localStorage.getItem("sr-accounts-layout") === "table" ? "table" : "cards"));
  const chooseLayout = (next: "cards" | "table") => {
    setLayout(next);
    localStorage.setItem("sr-accounts-layout", next);
  };
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const toggleSelected = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const selectSamples = () => { chooseLayout("table"); setSelected(new Set(list.filter(isSampleAccount).map((a) => a.technician_id))); };
  const isLocked = (account: TechnicianAccount) => Boolean(account.locked_until && new Date(account.locked_until) > new Date());
  const refreshAll = () => {
    for (const key of ["operator-accounts", "operator-account-events", "technician-roster", "technician-requests", "technician-calendar", "technician-summary", "technician-request", "technician-route"]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };
  const deactivate = useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: DeactivateAccount }) => apiPost<DeactivateResult>(`/operator/accounts/${userId}/deactivate`, payload),
    onSuccess: (result) => {
      refreshAll();
      setDeactivating(null);
      toast.success(`${result.account.name} dinonaktifkan`, {
        description: result.released_visits > 0 ? `${result.reassigned_visits} kunjungan dipindah otomatis ke teknisi lain${result.released_visits > result.reassigned_visits ? `, ${result.released_visits - result.reassigned_visits} kembali ke antrean (perlu teknisi baru)` : ""}` : "Tidak ada kunjungan yang dilepas",
      });
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Akun gagal dinonaktifkan")),
  });
  const capacity = useMutation({
    mutationFn: ({ technicianId, payload }: { technicianId: string; payload: CapacityUpdate }) => apiPut<TechnicianAccount>(`/operator/accounts/technicians/${technicianId}/capacity`, payload),
    onSuccess: (account) => {
      refreshAll();
      toast.success(`Batas ${account.name}: ${account.max_per_slot} kunjungan per slot`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Batas gagal disimpan")),
  });
  const activate = useMutation({
    mutationFn: (userId: string) => apiPost<TechnicianAccount>(`/operator/accounts/${userId}/activate`),
    onSuccess: (account) => {
      refreshAll();
      toast.success(`${account.name} aktif kembali`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Akun gagal diaktifkan")),
  });

  const unlock = useMutation({
    mutationFn: (technicianId: string) => apiPost<TechnicianAccount>(`/operator/accounts/technicians/${technicianId}/unlock`),
    onSuccess: (account) => {
      void queryClient.invalidateQueries({ queryKey: ["operator-accounts"] });
      void queryClient.invalidateQueries({ queryKey: ["operator-account-events"] });
      toast.success(`Kunci login ${account.name} dibuka`, { description: "Teknisi bisa langsung masuk lagi." });
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Kunci gagal dibuka")),
  });
  const photo = useMutation({
    mutationFn: async ({ technicianId, file }: { technicianId: string; file: File }) =>
      apiPut<TechnicianAccount>(`/operator/accounts/technicians/${technicianId}/photo`, { photo_id: (await uploadPhoto(file)).id } satisfies PhotoUpdate),
    onSuccess: (account) => { void queryClient.invalidateQueries({ queryKey: ["operator-accounts"] }); toast.success(`Foto ${account.name} diperbarui`); },
    onError: (error) => toast.error(apiErrorMessage(error, "Foto gagal disimpan")),
  });
  const create = useMutation({
    mutationFn: (payload: AccountCreate) => apiPost<AccountCreated>("/operator/accounts", payload),
    onSuccess: (result) => {
      const account = result.account;
      setCreated(result);
      queryClient.invalidateQueries({ queryKey: ["operator-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["operator-account-events"] });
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
      queryClient.invalidateQueries({ queryKey: ["operator-account-events"] });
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
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg bg-slate-100 p-1" data-testid="accounts-layout-toggle">
            {([["cards", "Kartu", LayoutGrid], ["table", "Tabel", Table2]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" onClick={() => chooseLayout(value)} aria-pressed={layout === value} className={cn("flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-bold transition-colors duration-150", layout === value ? "bg-white text-[#0F52BA] shadow-sm" : "text-slate-500 hover:text-slate-800")} data-testid={`accounts-layout-${value}`}><Icon className="size-4" />{label}</button>
            ))}
          </div>
          <a href="/api/operator/accounts/export.xlsx" download className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#059669] px-3 text-sm font-semibold text-white transition-[background-color] duration-150 hover:bg-[#047857]" data-testid="accounts-export-button"><FileSpreadsheet className="size-4" />Unduh Excel</a>
          <Button type="button" onClick={() => setCreating(true)} className="w-fit bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="accounts-create-open-button"><UserPlus className="size-4" />Tambah teknisi</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-2.5 text-sm" data-testid="accounts-bulk-bar">
        <span className="text-slate-600">{selected.size > 0 ? <b data-testid="accounts-selected-count">{selected.size} akun dipilih</b> : "Bersihkan akun contoh & uji:"}</span>
        <Button type="button" variant="outline" size="sm" onClick={selectSamples} data-testid="accounts-select-samples-button">Pilih akun contoh & uji</Button>
        {selected.size > 0 && <>
          <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(new Set())} data-testid="accounts-clear-selection-button">Batal pilih</Button>
          <Button type="button" size="sm" variant="destructive" onClick={() => setBulkDeleting(true)} data-testid="accounts-bulk-delete-button"><Trash2 className="size-3.5" />Hapus terpilih ({selected.size})</Button>
        </>}
        {selected.size > 0 && <span className="text-xs text-slate-500">Hapus centang pada akun yang ingin disisakan.</span>}
      </div>

      {layout === "table" ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm" data-testid="accounts-table">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
              <tr><th className="w-10 px-3 py-3"><Checkbox checked={list.length > 0 && selected.size === list.length} onCheckedChange={(v) => setSelected(v === true ? new Set(list.map((a) => a.technician_id)) : new Set())} aria-label="Pilih semua" data-testid="accounts-select-all-checkbox" /></th><th className="px-4 py-3">Teknisi</th><th className="px-3 py-3">Keahlian</th><th className="px-3 py-3">Telepon</th><th className="px-3 py-3">Email login</th><th className="px-3 py-3">Maks/slot</th><th className="px-3 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((account) => (
                <tr key={account.technician_id} className={cn("transition-colors duration-150 hover:bg-slate-50/70", !account.active && "text-slate-400", selected.has(account.technician_id) && "bg-red-50/60")} data-testid={`account-row-${account.technician_id}`}>
                  <td className="px-3 py-2.5"><Checkbox checked={selected.has(account.technician_id)} onCheckedChange={() => toggleSelected(account.technician_id)} aria-label={`Pilih ${account.name}`} data-testid={`account-row-select-${account.technician_id}`} /></td>
                  <td className="px-4 py-2.5"><div className="flex items-center gap-2.5"><UserAvatar name={account.name} photoUrl={account.photo_url} size="sm" testId={`account-row-avatar-${account.technician_id}`} /><span className="font-semibold text-slate-900" data-testid={`account-row-name-${account.technician_id}`}>{account.name}</span></div></td>
                  <td className="px-3 py-2.5">{account.specialty}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{account.phone}</td>
                  <td className="px-3 py-2.5"><span className="break-all" data-testid={`account-row-email-${account.technician_id}`}>{account.email ?? "—"}</span>{account.email && isPlaceholderEmail(account.email) && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">contoh</span>}</td>
                  <td className="px-3 py-2.5">{account.max_per_slot}</td>
                  <td className="px-3 py-2.5">
                    <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-bold", account.active ? "bg-[#D1FAE5] text-[#065F46]" : "bg-slate-200 text-slate-600")} data-testid={`account-row-status-${account.technician_id}`}>{account.active ? "Aktif" : "Nonaktif"}</span>
                    {isLocked(account) && <span className="ml-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Terkunci</span>}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(account)} data-testid={`account-row-edit-${account.technician_id}`}><Pencil className="size-3.5" />Edit</Button>
                      {account.user_id && account.active && <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmReset(account)} aria-label="Reset kata sandi" title="Reset kata sandi" data-testid={`account-row-reset-${account.technician_id}`}><KeyRound className="size-3.5" /></Button>}
                      {account.user_id && isLocked(account) && <Button type="button" variant="ghost" size="sm" onClick={() => unlock.mutate(account.technician_id)} aria-label="Buka kunci" title="Buka kunci" className="text-amber-700" data-testid={`account-row-unlock-${account.technician_id}`}><LockOpen className="size-3.5" /></Button>}
                      {account.user_id && (account.active
                        ? <Button type="button" variant="ghost" size="sm" onClick={() => { setRelease(true); setDeactivating(account); }} aria-label="Nonaktifkan" title="Nonaktifkan" className="text-slate-600" data-testid={`account-row-deactivate-${account.technician_id}`}><UserX className="size-3.5" /></Button>
                        : <Button type="button" variant="ghost" size="sm" onClick={() => account.user_id && activate.mutate(account.user_id)} aria-label="Aktifkan kembali" title="Aktifkan kembali" data-testid={`account-row-activate-${account.technician_id}`}><UserCheck className="size-3.5" /></Button>)}
                      <Button type="button" variant="ghost" size="sm" onClick={() => setDeleting(account)} className="text-red-700 hover:bg-red-50 hover:text-red-800" data-testid={`account-row-delete-${account.technician_id}`}><Trash2 className="size-3.5" />Hapus</Button>
                    </div>
                  </td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-center text-slate-400" data-testid="accounts-table-empty">{accounts.isLoading ? "Memuat akun..." : "Belum ada akun teknisi."}</td></tr>}
            </tbody>
          </table>
        </div>
      ) : (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="accounts-list">
        {list.map((account) => (
          <div key={account.technician_id} className={cn("rounded-xl border p-4 shadow-sm transition-[box-shadow,opacity] duration-200 hover:shadow-md", account.active ? "border-slate-200 bg-white" : "border-dashed border-slate-300 bg-slate-50")} data-testid={`account-card-${account.technician_id}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar name={account.name} photoUrl={account.photo_url} testId={`account-avatar-${account.technician_id}`} busy={photo.isPending && photo.variables?.technicianId === account.technician_id} onPick={account.user_id ? (file) => photo.mutate({ technicianId: account.technician_id, file }) : undefined} />
                <p className={cn("truncate font-heading font-bold", account.active ? "text-slate-900" : "text-slate-500")} data-testid={`account-name-${account.technician_id}`}>{account.name}</p>
              </div>
              <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-bold", account.active ? "bg-[#D1FAE5] text-[#065F46]" : "bg-slate-200 text-slate-600")} data-testid={`account-status-${account.technician_id}`}>{account.active ? "Aktif" : "Nonaktif"}</span>
            </div>
            <div className="mt-2 space-y-1 text-xs text-slate-500">
              <p className="flex items-center gap-1.5"><Wrench className="size-3.5" />{account.specialty}</p>
              <p className="flex items-center gap-1.5"><Phone className="size-3.5" />{account.phone}</p>
              <label className="flex items-center gap-1.5 pt-1 text-slate-600">
                Maks. per slot
                <select value={account.max_per_slot} onChange={(event) => capacity.mutate({ technicianId: account.technician_id, payload: { max_per_slot: Number(event.target.value) } })} disabled={capacity.isPending} className="h-7 rounded-md border border-slate-200 bg-white px-1.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0F52BA]" data-testid={`account-capacity-select-${account.technician_id}`}>
                  {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
                kunjungan
              </label>
              <p className="flex items-center gap-1.5 font-semibold text-slate-700" data-testid={`account-email-${account.technician_id}`}><Mail className="size-3.5" />{account.email ?? "Belum punya login"}</p>
              {account.email && isPlaceholderEmail(account.email) && <p className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800" data-testid={`account-email-placeholder-${account.technician_id}`}>Email contoh — ganti dengan email asli agar "Lupa kata sandi" sampai ke teknisi.</p>}
            </div>
            {account.locked_until && new Date(account.locked_until) > new Date() && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2" data-testid={`account-locked-${account.technician_id}`}>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800"><Lock className="size-3.5" />Login terkunci sampai {new Date(account.locked_until).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} (5x salah sandi)</p>
                <Button type="button" size="sm" disabled={unlock.isPending} onClick={() => unlock.mutate(account.technician_id)} className="h-7 bg-amber-600 text-white hover:bg-amber-700" data-testid={`account-unlock-button-${account.technician_id}`}>
                  {unlock.isPending && unlock.variables === account.technician_id ? <Loader2 className="size-3.5 animate-spin" /> : <LockOpen className="size-3.5" />}Buka kunci
                </Button>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(account)} data-testid={`account-edit-button-${account.technician_id}`}><Pencil className="size-3.5" />Edit</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setDeleting(account)} className="text-red-700 hover:bg-red-50 hover:text-red-800" data-testid={`account-delete-button-${account.technician_id}`}><Trash2 className="size-3.5" />Hapus</Button>
            </div>
            {account.user_id && (
              <div className="mt-2 flex flex-wrap gap-2">
                {account.active ? (
                  <>
                    <Button type="button" variant="outline" size="sm" onClick={() => setConfirmReset(account)} data-testid={`account-reset-button-${account.technician_id}`}>
                      <KeyRound className="size-3.5" />Reset kata sandi
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => { setRelease(true); setDeactivating(account); }} className="text-red-700 hover:bg-red-50 hover:text-red-800" data-testid={`account-deactivate-button-${account.technician_id}`}>
                      <UserX className="size-3.5" />Nonaktifkan
                    </Button>
                  </>
                ) : (
                  <Button type="button" variant="outline" size="sm" onClick={() => account.user_id && activate.mutate(account.user_id)} disabled={activate.isPending} data-testid={`account-activate-button-${account.technician_id}`}>
                    <UserCheck className="size-3.5" />Aktifkan kembali
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
        {list.length === 0 && <p className="text-sm text-slate-400" data-testid="accounts-empty">{accounts.isLoading ? "Memuat akun..." : "Daftar akun belum bisa dimuat."}</p>}
      </div>
      )}

      {editing && <EditTechnicianDialog key={editing.technician_id} account={editing} onClose={() => setEditing(null)} />}
      {bulkDeleting && <BulkDeleteDialog accounts={list.filter((a) => selected.has(a.technician_id))} onClose={() => setBulkDeleting(false)} onDone={() => { setBulkDeleting(false); setSelected(new Set()); }} />}
      {deleting && <DeleteTechnicianDialog key={deleting.technician_id} account={deleting} onClose={() => setDeleting(null)} />}
      <AccountHistory accounts={list} />
      <BusinessProfileCard />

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
                <Input id={`account-${field.key}`} type={field.type} value={form[field.key]} placeholder={field.placeholder} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} required={field.key !== "password"} minLength={field.key === "password" ? 8 : 2} data-testid={`accounts-create-${field.key}-input`} />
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

      <Dialog open={deactivating !== null} onOpenChange={(open) => { if (!open) setDeactivating(null); }}>
        <DialogContent className="sm:max-w-sm" data-testid="accounts-deactivate-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Nonaktifkan {deactivating?.name}?</DialogTitle>
            <DialogDescription>Teknisi langsung keluar dan tidak bisa login lagi. Riwayat & rating tetap tersimpan, dan akun bisa diaktifkan kembali kapan saja.</DialogDescription>
          </DialogHeader>
          <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm" data-testid="accounts-deactivate-release-option">
            <Checkbox checked={release} onCheckedChange={(value) => setRelease(Boolean(value))} className="mt-0.5" data-testid="accounts-deactivate-release-checkbox" />
            <span>
              <span className="font-semibold text-slate-800">Lepas kunjungan aktifnya</span>
              <span className="mt-0.5 block text-xs text-slate-500">{release ? "Kunjungan jadi “belum ditugaskan” agar bisa ditugaskan ulang; pelanggan diberi tahu." : "Kunjungan tetap tercatat atas namanya; Anda memindahkannya sendiri."}</span>
            </span>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeactivating(null)} data-testid="accounts-deactivate-cancel-button">Batal</Button>
            <Button type="button" variant="destructive" disabled={deactivate.isPending} onClick={() => deactivating?.user_id && deactivate.mutate({ userId: deactivating.user_id, payload: { release_active_visits: release } })} data-testid="accounts-deactivate-confirm-button">
              {deactivate.isPending && <Loader2 className="size-4 animate-spin" />}Nonaktifkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={created !== null} onOpenChange={(open) => { if (!open) setCreated(null); }}>
        <DialogContent className="sm:max-w-md" data-testid="accounts-created-dialog">
          <DialogHeader>
            <DialogTitle>Akun {created?.account.name} siap</DialogTitle>
            <DialogDescription data-testid="accounts-created-whatsapp">
              {created?.whatsapp === "sent" ? `Tautan login, email, dan kata sandi awal sudah dikirim ke WhatsApp ${created.account.phone}.` : created?.whatsapp === "skipped" ? "WhatsApp belum dihubungkan — teruskan data di bawah ke teknisi secara manual." : `WhatsApp gagal terkirim (${created?.whatsapp}). Teruskan data di bawah secara manual.`}
            </DialogDescription>
          </DialogHeader>
          <dl className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
            <div><dt className="text-xs text-slate-500">Tautan login</dt><dd className="break-all font-mono font-semibold" data-testid="accounts-created-login-url">{created?.login_url}</dd></div>
            <div><dt className="text-xs text-slate-500">Email</dt><dd className="font-semibold" data-testid="accounts-created-email">{created?.account.email}</dd></div>
            <div><dt className="text-xs text-slate-500">Kata sandi awal</dt><dd className="font-mono font-semibold" data-testid="accounts-created-password">{created?.initial_password}</dd></div>
          </dl>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => created && copy(`Login ServisRumah\n${created.login_url}\nEmail: ${created.account.email}\nKata sandi awal: ${created.initial_password}`)} data-testid="accounts-created-copy-button">{copied ? <Check className="size-3.5 text-[#059669]" /> : <Copy className="size-3.5" />}Salin semua</Button>
            <Button type="button" onClick={() => setCreated(null)} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="accounts-created-done-button">Selesai</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={temp !== null} onOpenChange={(open) => { if (!open) setTemp(null); }}>
        <DialogContent className="sm:max-w-sm" data-testid="accounts-temp-password-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">Kata sandi sementara</DialogTitle>
            <DialogDescription>Hanya ditampilkan sekali. Teruskan ke teknisi untuk login dengan {temp?.email}. Teknisi akan diminta membuat kata sandi baru saat login.</DialogDescription>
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
