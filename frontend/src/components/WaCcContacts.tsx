import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Headset, Loader2, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { WaCcContact, WaCcContactInput, WaTestResult } from "@/lib/servis";

const CC_KEY = ["wa-cc-contacts"] as const;
const EMPTY: WaCcContactInput = { name: "", phone: "", note: "", active: true };

function Toggle({ checked, onChange, disabled, testId }: { checked: boolean; onChange: (next: boolean) => void; disabled?: boolean; testId: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50", checked ? "bg-emerald-500" : "bg-slate-300")}
      data-testid={testId}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform duration-200", checked ? "translate-x-5" : "translate-x-0.5")} />
    </button>
  );
}

function ContactForm({ initial, onDone, contactId }: { initial: WaCcContactInput; onDone: () => void; contactId?: string }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initial);
  const save = useMutation({
    mutationFn: (body: WaCcContactInput) => (contactId ? apiPut<WaCcContact>(`/superadmin/whatsapp/cc-contacts/${contactId}`, body) : apiPost<WaCcContact>("/superadmin/whatsapp/cc-contacts", body)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CC_KEY });
      toast.success(contactId ? "Nomor tembusan diperbarui" : "Nomor tembusan ditambahkan");
      onDone();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan nomor")),
  });
  const prefix = contactId ? `wa-cc-edit-${contactId}` : "wa-cc-new";
  return (
    <div className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]" data-testid={`${prefix}-form`}>
      <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nama (mis. Admin Bekasi)" className="h-9 bg-white" data-testid={`${prefix}-name`} />
      <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="No. WhatsApp 0812…" inputMode="tel" className="h-9 bg-white" data-testid={`${prefix}-phone`} />
      <Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Keterangan / area (opsional)" className="h-9 bg-white" data-testid={`${prefix}-note`} />
      <div className="flex gap-2">
        <Button type="button" size="sm" className="h-9 bg-[#0F52BA] hover:bg-[#0B3C88]" disabled={save.isPending || form.name.trim().length < 2 || form.phone.trim().length < 8} onClick={() => save.mutate(form)} data-testid={`${prefix}-save`}>
          {save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan
        </Button>
        <Button type="button" size="sm" variant="ghost" className="h-9 px-2" onClick={onDone} aria-label="Batal" data-testid={`${prefix}-cancel`}><X className="size-4" /></Button>
      </div>
    </div>
  );
}

function ContactRow({ contact }: { contact: WaCcContact }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const { id, created_at: _created, ...input } = contact;
  const update = useMutation({
    mutationFn: (body: WaCcContactInput) => apiPut<WaCcContact>(`/superadmin/whatsapp/cc-contacts/${id}`, body),
    onSuccess: (row) => { queryClient.invalidateQueries({ queryKey: CC_KEY }); toast.success(row.active ? `${row.name} aktif menerima tembusan` : `${row.name} dinonaktifkan`); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal mengubah status")),
  });
  const remove = useMutation({
    mutationFn: () => apiDelete<void>(`/superadmin/whatsapp/cc-contacts/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: CC_KEY }); toast.success("Nomor tembusan dihapus"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menghapus")),
  });
  const test = useMutation({
    mutationFn: () => apiPost<WaTestResult>("/superadmin/whatsapp/test", { phone: contact.phone, text: `Tes tembusan operator ServisRumah ✅ Nomor ini (${contact.name}) akan menerima salinan kabar pesanan untuk respon cepat.` }),
    onSuccess: (result) => (result.ok ? toast.success(result.detail) : toast.error(result.detail)),
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal mengirim uji")),
  });

  if (editing) return <li><ContactForm initial={input} contactId={id} onDone={() => setEditing(false)} /></li>;
  return (
    <li className={cn("flex flex-wrap items-center gap-3 px-3 py-2.5 transition-opacity duration-200", !contact.active && "opacity-60")} data-testid={`wa-cc-row-${id}`}>
      <Toggle checked={contact.active} disabled={update.isPending} onChange={(active) => update.mutate({ ...input, active })} testId={`wa-cc-toggle-${id}`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-800" data-testid={`wa-cc-name-${id}`}>{contact.name} <span className="font-mono text-xs font-normal text-slate-500">{contact.phone}</span></p>
        <p className="text-xs text-slate-500" data-testid={`wa-cc-status-${id}`}>{contact.active ? "Aktif" : "Nonaktif"}{contact.note ? ` · ${contact.note}` : ""}</p>
      </div>
      <Button type="button" size="sm" variant="outline" className="h-8" disabled={test.isPending} onClick={() => test.mutate()} data-testid={`wa-cc-test-${id}`}>
        {test.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}Uji
      </Button>
      <Button type="button" size="sm" variant="ghost" className="h-8 px-2" onClick={() => setEditing(true)} aria-label="Ubah" data-testid={`wa-cc-edit-${id}`}><Pencil className="size-3.5" /></Button>
      <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-rose-600 hover:bg-rose-50" disabled={remove.isPending} onClick={() => { if (window.confirm(`Hapus ${contact.name} dari tembusan?`)) remove.mutate(); }} aria-label="Hapus" data-testid={`wa-cc-delete-${id}`}><Trash2 className="size-3.5" /></Button>
    </li>
  );
}

/** Super admin: numbers that receive operator-level WhatsApp copies (backup operator, fast response). */
export function CcContactsEditor() {
  const contacts = useQuery({ queryKey: CC_KEY, queryFn: () => apiGet<WaCcContact[]>("/superadmin/whatsapp/cc-contacts") });
  const [adding, setAdding] = useState(false);
  const rows = contacts.data ?? [];
  const active = rows.filter((row) => row.active).length;
  return (
    <div className="mt-5" data-testid="wa-cc-contacts">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400"><Headset className="size-3.5" />Nomor tembusan operator</p>
          <p className="mt-0.5 text-xs text-slate-500" data-testid="wa-cc-summary">Menerima salinan kabar operator (pesanan baru, butuh teknisi, pembayaran, pembatalan, berangkat, selesai) · {active} dari {rows.length} aktif</p>
        </div>
        {!adding && <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => setAdding(true)} data-testid="wa-cc-add-button"><Plus className="size-3.5" />Tambah nomor</Button>}
      </div>
      {adding && <div className="mt-2"><ContactForm initial={EMPTY} onDone={() => setAdding(false)} /></div>}
      {rows.length > 0 ? (
        <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200" data-testid="wa-cc-list">
          {rows.map((contact) => <ContactRow key={contact.id} contact={contact} />)}
        </ul>
      ) : (
        !adding && !contacts.isLoading && <p className="mt-2 text-sm text-slate-400" data-testid="wa-cc-empty">Belum ada nomor tembusan. Tambahkan nomor admin atau operator cadangan.</p>
      )}
    </div>
  );
}
