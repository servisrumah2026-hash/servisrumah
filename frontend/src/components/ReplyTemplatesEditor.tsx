import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageSquareQuote, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiErrorMessage, apiGet, apiPut } from "@/lib/api";
import type { ReplyTemplate, ReplyTemplateSet, ReplyTone } from "@/lib/servis";

const TONES: { tone: ReplyTone; title: string; hint: string; tint: string }[] = [
  { tone: "positive", title: "Ulasan 4–5★", hint: "Terima kasih & ajakan kembali", tint: "border-emerald-200 bg-emerald-50/40" },
  { tone: "neutral", title: "Ulasan 3★", hint: "Menerima masukan", tint: "border-amber-200 bg-amber-50/40" },
  { tone: "negative", title: "Ulasan 1–2★", hint: "Permintaan maaf & solusi", tint: "border-red-200 bg-red-50/40" },
];

/** Super admin: quick reply sentences operators pick from when answering reviews. */
export function ReplyTemplatesEditor() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["reply-templates"], queryFn: () => apiGet<ReplyTemplateSet>("/technician/reply-templates") });
  const [items, setItems] = useState<ReplyTemplate[]>([]);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (query.data) { setItems(query.data.templates); setDirty(false); } }, [query.data]);
  const onSaved = (data: ReplyTemplateSet, message: string) => { queryClient.setQueryData(["reply-templates"], data); toast.success(message); };
  const save = useMutation({
    mutationFn: () => apiPut<ReplyTemplateSet>("/superadmin/reply-templates", { templates: items.map((t) => ({ ...t, label: t.label.trim(), text: t.text.trim() })) } satisfies ReplyTemplateSet),
    onSuccess: (data) => onSaved(data, "Template balasan disimpan"),
    onError: (error) => toast.error(apiErrorMessage(error, "Template gagal disimpan")),
  });
  const reset = useMutation({
    mutationFn: () => apiDelete<ReplyTemplateSet>("/superadmin/reply-templates"),
    onSuccess: (data) => onSaved(data, "Template dikembalikan ke bawaan"),
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal mengembalikan template")),
  });
  const update = (index: number, patch: Partial<ReplyTemplate>) => { setItems((list) => list.map((t, i) => (i === index ? { ...t, ...patch } : t))); setDirty(true); };
  const remove = (index: number) => { setItems((list) => list.filter((_, i) => i !== index)); setDirty(true); };
  const add = (tone: ReplyTone) => { setItems((list) => [...list, { tone, label: "", text: "" }]); setDirty(true); };
  const invalid = items.some((t) => t.label.trim().length < 2 || t.text.trim().length < 5);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" data-testid="reply-templates-editor">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-heading text-base font-bold text-slate-900"><MessageSquareQuote className="size-4 text-[#0F52BA]" />Template balasan ulasan</p>
          <p className="text-sm text-slate-500">Operator memilih kalimat ini dengan sekali klik. Gunakan <code className="rounded bg-slate-100 px-1">{"{nama}"}</code>, <code className="rounded bg-slate-100 px-1">{"{teknisi}"}</code>, <code className="rounded bg-slate-100 px-1">{"{alat}"}</code> untuk diisi otomatis.</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={reset.isPending} onClick={() => reset.mutate()} data-testid="reply-templates-reset-button"><RotateCcw className="size-3.5" />Bawaan</Button>
          <Button type="button" size="sm" disabled={!dirty || invalid || save.isPending} onClick={() => save.mutate()} className="bg-[#0F52BA] hover:bg-[#0B3C88]" data-testid="reply-templates-save-button">{save.isPending && <Loader2 className="size-3.5 animate-spin" />}Simpan</Button>
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {TONES.map((group) => (
          <div key={group.tone} className={`rounded-lg border p-3 ${group.tint}`} data-testid={`reply-templates-group-${group.tone}`}>
            <p className="text-sm font-bold text-slate-900">{group.title}</p>
            <p className="mb-3 text-xs text-slate-500">{group.hint}</p>
            <div className="space-y-3">
              {items.map((template, index) => template.tone !== group.tone ? null : (
                <div key={index} className="space-y-1.5 rounded-md bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)]" data-testid={`reply-template-item-${index}`}>
                  <div className="flex gap-1.5">
                    <Input value={template.label} maxLength={40} onChange={(event) => update(index, { label: event.target.value })} placeholder="Nama tombol" className="h-8 text-sm font-semibold" data-testid={`reply-template-label-${index}`} />
                    <button type="button" onClick={() => remove(index)} className="rounded-md px-2 text-slate-400 transition-[background-color,color] duration-150 hover:bg-red-50 hover:text-red-700" aria-label="Hapus template" data-testid={`reply-template-delete-${index}`}><Trash2 className="size-4" /></button>
                  </div>
                  <Textarea value={template.text} maxLength={1000} rows={3} onChange={(event) => update(index, { text: event.target.value })} placeholder="Kalimat balasan" className="text-sm" data-testid={`reply-template-text-${index}`} />
                </div>
              ))}
              <Button type="button" variant="ghost" size="sm" onClick={() => add(group.tone)} className="w-full border border-dashed border-slate-300 text-slate-600" data-testid={`reply-templates-add-${group.tone}`}><Plus className="size-3.5" />Tambah kalimat</Button>
            </div>
          </div>
        ))}
      </div>
      {invalid && <p className="mt-2 text-xs text-red-700" data-testid="reply-templates-invalid">Isi nama tombol (min. 2 huruf) dan kalimat (min. 5 huruf) untuk setiap template.</p>}
    </section>
  );
}
