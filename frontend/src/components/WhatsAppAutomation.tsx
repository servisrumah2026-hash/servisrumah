import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, Loader2, MessageCircle, MessageSquareText, Plus, RotateCcw, Send, Settings2, Trash2, Wrench, User, Headset, Search } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import { QUICK_MESSAGES_KEY } from "@/components/ManualWhatsApp";
import { CcContactsEditor } from "@/components/WaCcContacts";
import { cn } from "@/lib/utils";
import {
  formatDateTime,
  type WaGatewayConfig,
  type WaGatewayStatus,
  type WaOutboxEntry,
  type WaTemplate,
  type WaTemplateUpdate,
  type WaTest,
  type WaTestResult,
  type WaQuickMessage,
  type WaQuickMessageSet,
} from "@/lib/servis";

const GATEWAY_KEY = ["wa-gateway"] as const;

/** Verified provider settings (BiZETO: checked against its live API on 30 Nov 2026). */
const GATEWAY_PRESETS: (Partial<WaGatewayConfig> & { provider_name: string })[] = [
  { provider_name: "BiZETO", send_url: "https://bizeto.samkarsa.com/api/v1/gateway/send/text", auth_header: "X-API-Key", auth_scheme: "", phone_field: "phone", message_field: "message", phone_format: "62", body_format: "json", extra_fields: "" },
];
const TEMPLATES_KEY = ["wa-templates"] as const;
const OUTBOX_KEY = ["wa-outbox"] as const;

/** Super admin: connect any WhatsApp provider API (Bizeto, Fonnte, …) + edit the automatic messages. */
export function WhatsAppAutomationCard() {
  const gateway = useQuery({ queryKey: GATEWAY_KEY, queryFn: () => apiGet<WaGatewayStatus>("/superadmin/whatsapp/gateway") });
  const status = gateway.data;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="wa-automation-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-bold text-slate-900"><MessageCircle className="size-4 text-[#25D366]" />WhatsApp otomatis</p>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Pesan otomatis ke pelanggan, teknisi &amp; nomor tembusan operator lewat penyedia WhatsApp Anda (mis. {status?.provider_name || "Bizeto"}). Pelanggan yang tidak mencentang kabar WhatsApp saat memesan tidak dikirimi.</p>
        </div>
        {status && (
          <span className={cn("rounded-full px-3 py-1 text-xs font-bold", status.ready ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")} data-testid="wa-gateway-status">
            {status.ready ? "Aktif · pesan terkirim otomatis" : !status.send_url ? "Belum diatur" : !status.token_set ? "Token belum diisi" : "Nonaktif"}
          </span>
        )}
      </div>
      {gateway.isLoading && <p className="mt-4 text-sm text-slate-500">Memuat…</p>}
      {status && <GatewaySettings status={status} />}
      <CcContactsEditor />
      <TemplatesEditor />
      <QuickMessagesEditor />
      <Outbox />
    </section>
  );
}

function GatewaySettings({ status }: { status: WaGatewayStatus }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(!status.send_url);
  const [draft, setDraft] = useState<WaGatewayConfig | null>(null);
  const current: WaGatewayConfig = draft ?? status;
  const [testPhone, setTestPhone] = useState("");
  const set = (patch: Partial<WaGatewayConfig>) => setDraft({ ...current, ...patch });

  const save = useMutation({
    mutationFn: (payload: WaGatewayConfig) => apiPut<WaGatewayStatus>("/superadmin/whatsapp/gateway", payload),
    onSuccess: (saved) => { queryClient.setQueryData(GATEWAY_KEY, saved); setDraft(null); toast.success(saved.ready ? "Tersimpan · WhatsApp otomatis aktif" : "Pengaturan disimpan"); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan")),
  });
  const test = useMutation({
    mutationFn: (payload: WaTest) => apiPost<WaTestResult>("/superadmin/whatsapp/test", payload),
    onSuccess: (result) => { (result.ok ? toast.success : toast.error)(result.detail, { duration: 8000 }); void queryClient.invalidateQueries({ queryKey: OUTBOX_KEY }); },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal mengirim pesan uji")),
  });
  const field = (key: "provider_name" | "send_url" | "auth_header" | "auth_scheme" | "phone_field" | "message_field", label: string, placeholder: string, hint?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`wa-${key}`}>{label}</Label>
      <Input id={`wa-${key}`} value={current[key]} placeholder={placeholder} onChange={(event) => set({ [key]: event.target.value })} data-testid={`wa-gateway-${key.replace(/_/g, "-")}-input`} />
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold text-slate-700" aria-expanded={open} data-testid="wa-gateway-toggle">
        <span className="flex items-center gap-2"><Settings2 className="size-4 text-slate-400" />Koneksi penyedia ({current.provider_name || "—"})</span>
        <ChevronDown className={cn("size-4 transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-slate-200 px-4 py-4">
          <p className="rounded-lg bg-white px-3 py-2 text-xs leading-relaxed text-slate-500" data-testid="wa-gateway-help">
            Salin isian di bawah dari <b>dokumentasi API</b> penyedia Anda (menu API / Developer di dashboard {current.provider_name || "penyedia"}). <b>Token/API key tidak diisi di sini</b>: token disimpan aman lewat kartu kunci <code>WA_GATEWAY_TOKEN</code>{status.token_set ? " (sudah terisi ✓)" : " (belum terisi)"}.
          </p>
          <div className="flex flex-wrap items-center gap-2" data-testid="wa-gateway-presets">
            <span className="text-xs font-semibold text-slate-500">Isi otomatis:</span>
            {GATEWAY_PRESETS.map((preset) => (
              <Button key={preset.provider_name} type="button" size="sm" variant="outline" onClick={() => set(preset)} data-testid={`wa-gateway-preset-${preset.provider_name.toLowerCase()}`}>
                {preset.provider_name}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {field("provider_name", "Nama penyedia", "Bizeto")}
            {field("send_url", "Alamat API kirim pesan", "https://…/send-message", "Endpoint untuk mengirim pesan teks")}
            {field("auth_header", "Nama header token", "Authorization", "Contoh: Authorization, X-API-Key, token")}
            {field("auth_scheme", "Awalan token", "Bearer", "Kosongkan bila token dikirim tanpa awalan")}
            {field("phone_field", "Nama kolom nomor tujuan", "phone", "Contoh: phone, to, target, number")}
            {field("message_field", "Nama kolom isi pesan", "message", "Contoh: message, text, body")}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wa-phone-format">Format nomor</Label>
              <select id="wa-phone-format" value={current.phone_format} onChange={(event) => set({ phone_format: event.target.value as WaGatewayConfig["phone_format"] })} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm" data-testid="wa-gateway-phone-format-select">
                <option value="62">628123456789</option><option value="+62">+628123456789</option><option value="0">08123456789</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-body-format">Format kiriman</Label>
              <select id="wa-body-format" value={current.body_format} onChange={(event) => set({ body_format: event.target.value as WaGatewayConfig["body_format"] })} className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm" data-testid="wa-gateway-body-format-select">
                <option value="json">JSON</option><option value="form">Form (x-www-form-urlencoded)</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wa-extra">Kolom tambahan (opsional, JSON)</Label>
            <Textarea id="wa-extra" rows={2} value={current.extra_fields} placeholder='{"device_id": "…"}' onChange={(event) => set({ extra_fields: event.target.value })} className="font-mono text-xs" data-testid="wa-gateway-extra-fields-input" />
            <p className="text-xs text-slate-400">Isian tetap yang diminta penyedia di setiap kiriman, misalnya ID perangkat/sesi.</p>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
            <Checkbox checked={current.enabled} onCheckedChange={(value) => set({ enabled: value === true })} data-testid="wa-gateway-enabled-checkbox" />
            Aktifkan pengiriman otomatis
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <Button type="button" onClick={() => save.mutate(current)} disabled={save.isPending || draft === null} className="bg-[#0F52BA] hover:bg-[#0B3F91]" data-testid="wa-gateway-save-button">
              {save.isPending && <Loader2 className="size-4 animate-spin" />}Simpan koneksi
            </Button>
            <div className="ml-auto flex flex-wrap items-end gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="wa-test-phone">Kirim pesan uji ke</Label>
                <Input id="wa-test-phone" value={testPhone} onChange={(event) => setTestPhone(event.target.value)} placeholder="0812…" className="w-44" data-testid="wa-test-phone-input" />
              </div>
              <Button type="button" variant="outline" onClick={() => test.mutate({ phone: testPhone, text: "" })} disabled={test.isPending || testPhone.trim().length < 8 || draft !== null} title={draft !== null ? "Simpan koneksi dulu" : undefined} data-testid="wa-test-send-button">
                {test.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Kirim uji
              </Button>
            </div>
          </div>
          {status.meta_fallback && !status.ready && <p className="text-xs text-slate-500" data-testid="wa-meta-fallback-note">Sementara memakai WhatsApp Cloud API (Meta) yang sudah terhubung.</p>}
        </div>
      )}
    </div>
  );
}

function TemplatesEditor() {
  const templates = useQuery({ queryKey: TEMPLATES_KEY, queryFn: () => apiGet<WaTemplate[]>("/superadmin/whatsapp/templates") });
  const groups: { audience: WaTemplate["audience"]; title: string; icon: typeof User }[] = [
    { audience: "customer", title: "Ke pelanggan", icon: User },
    { audience: "technician", title: "Ke teknisi", icon: Wrench },
    { audience: "staff", title: "Ke operator / nomor tembusan", icon: Headset },
  ];
  return (
    <div className="mt-5 space-y-4" data-testid="wa-templates">
      {groups.map(({ audience, title, icon: Icon }) => (
        <div key={audience}>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400"><Icon className="size-3.5" />{title}</p>
          <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(templates.data ?? []).filter((t) => t.audience === audience).map((template) => <TemplateRow key={template.event} template={template} />)}
          </ul>
        </div>
      ))}
    </div>
  );
}

function TemplateRow({ template }: { template: WaTemplate }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(template.text);
  const save = useMutation({
    mutationFn: (payload: WaTemplateUpdate) => apiPut<WaTemplate>(`/superadmin/whatsapp/templates/${template.event}`, payload),
    onSuccess: (saved) => {
      queryClient.setQueryData<WaTemplate[]>(TEMPLATES_KEY, (rows) => rows?.map((row) => (row.event === saved.event ? saved : row)));
      setText(saved.text);
      toast.success(`Pesan "${saved.label}" disimpan`);
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan pesan")),
  });
  const id = template.event.replace(/_/g, "-");
  return (
    <li className="px-4 py-3" data-testid={`wa-template-${id}`}>
      <div className="flex items-center gap-3">
        <Checkbox checked={template.enabled} onCheckedChange={(value) => save.mutate({ enabled: value === true, text: template.text })} aria-label={`Aktifkan ${template.label}`} data-testid={`wa-template-${id}-enabled`} />
        <button type="button" onClick={() => setOpen((value) => !value)} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left" aria-expanded={open} data-testid={`wa-template-${id}-toggle`}>
          <span className="min-w-0">
            <span className={cn("block text-sm font-semibold", template.enabled ? "text-slate-800" : "text-slate-400 line-through")}>{template.label}</span>
            <span className="block truncate text-xs text-slate-400">{template.when}</span>
          </span>
          <ChevronDown className={cn("size-4 shrink-0 text-slate-400 transition-transform duration-200", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <div className="mt-3 space-y-2 pl-7">
          <Textarea rows={6} value={text} onChange={(event) => setText(event.target.value)} className="text-sm" data-testid={`wa-template-${id}-text`} />
          <div className="flex flex-wrap gap-1" data-testid={`wa-template-${id}-placeholders`}>
            {template.placeholders.map((key) => (
              <button key={key} type="button" onClick={() => setText((value) => `${value}{${key}}`)} className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 transition-colors duration-150 hover:bg-[#0F52BA]/10 hover:text-[#0F52BA]" data-testid={`wa-template-${id}-placeholder-${key}`}>{`{${key}}`}</button>
            ))}
          </div>
          <p className="text-xs text-slate-400">Klik isian untuk menambahkannya. *teks* = tebal di WhatsApp.</p>
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={() => save.mutate({ enabled: template.enabled, text })} disabled={save.isPending || text === template.text || text.trim().length < 5} className="bg-[#0F52BA] hover:bg-[#0B3F91]" data-testid={`wa-template-${id}-save`}>
              {save.isPending && <Loader2 className="size-3.5 animate-spin" />}Simpan
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setText(template.default_text)} disabled={text === template.default_text} data-testid={`wa-template-${id}-reset`}>
              <RotateCcw className="size-3.5" />Teks awal
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

const AUDIENCE_LABEL: Record<WaOutboxEntry["audience"], string> = { customer: "pelanggan", technician: "teknisi", staff: "tembusan" };

function Outbox() {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [technician, setTechnician] = useState("");
  const [debouncedTech, setDebouncedTech] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebouncedQ(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => { const t = setTimeout(() => setDebouncedTech(technician.trim()), 350); return () => clearTimeout(t); }, [technician]);
  const params = new URLSearchParams(Object.entries({ q: debouncedQ, status, technician: debouncedTech, date_from: dateFrom, date_to: dateTo }).filter(([, v]) => v));
  const filtered = params.toString() !== "";
  const outbox = useQuery({
    queryKey: [...OUTBOX_KEY, params.toString()],
    queryFn: () => apiGet<WaOutboxEntry[]>(`/superadmin/whatsapp/outbox${filtered ? `?${params}` : ""}`),
    refetchInterval: 30_000,
    placeholderData: (previous) => previous,
  });
  const rows = outbox.data ?? [];
  const reset = () => { setQ(""); setDebouncedQ(""); setTechnician(""); setDebouncedTech(""); setStatus(""); setDateFrom(""); setDateTo(""); };
  return (
    <div className="mt-5" data-testid="wa-outbox">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Riwayat kiriman {filtered ? `· ${rows.length} hasil` : "terakhir"}</p>
        {filtered && <button type="button" onClick={reset} className="text-xs font-semibold text-[#0F52BA] hover:underline" data-testid="wa-outbox-reset">Hapus filter</button>}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_0.9fr_0.8fr_0.8fr]" data-testid="wa-outbox-filters">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nama pelanggan, no. HP, kode" className="h-9 bg-white pl-8 text-sm" data-testid="wa-outbox-search" />
        </div>
        <Input value={technician} onChange={(e) => setTechnician(e.target.value)} placeholder="Nama teknisi" className="h-9 bg-white text-sm" data-testid="wa-outbox-technician" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-md border border-input bg-white px-2 text-sm" data-testid="wa-outbox-status">
          <option value="">Semua status</option>
          <option value="sent">Terkirim</option>
          <option value="failed">Gagal</option>
          <option value="skipped">Dilewati</option>
        </select>
        <Input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} aria-label="Dari tanggal" className="h-9 bg-white text-sm" data-testid="wa-outbox-date-from" />
        <Input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} aria-label="Sampai tanggal" className="h-9 bg-white text-sm" data-testid="wa-outbox-date-to" />
      </div>
      {outbox.isFetching && <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400"><Loader2 className="size-3 animate-spin" />Mencari…</p>}
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-400" data-testid="wa-outbox-empty">{filtered ? "Tidak ada kiriman yang cocok dengan filter." : "Belum ada pesan WhatsApp otomatis."}</p>
      ) : (
        <ul className="mt-2 max-h-96 space-y-1 overflow-y-auto text-xs" data-testid="wa-outbox-list">
          {rows.map((row, index) => (
            <li key={`${row.at}-${index}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-slate-50 px-3 py-1.5" data-testid={`wa-outbox-row-${index}`}>
              {row.status === "sent" ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : <span className={cn("size-2 rounded-full", row.status === "failed" ? "bg-red-500" : "bg-slate-300")} />}
              <span className="font-semibold text-slate-700">{row.label}</span>
              {row.request_code && <span className="font-mono text-slate-500">{row.request_code}</span>}
              {row.customer_name && <span className="text-slate-700" data-testid={`wa-outbox-customer-${index}`}>{row.customer_name}{row.customer_phone ? ` · ${row.customer_phone}` : ""}</span>}
              {row.technician_name && <span className="rounded bg-blue-50 px-1.5 text-[#0F52BA]" data-testid={`wa-outbox-technician-${index}`}>Teknisi: {row.technician_name}</span>}
              <span className="text-slate-500">→ {AUDIENCE_LABEL[row.audience]} {row.to}</span>
              <span className={cn(row.status === "failed" ? "text-red-600" : "text-slate-400")}>{row.status === "sent" ? "terkirim" : row.status === "failed" ? `gagal${row.detail ? `: ${row.detail}` : ""}` : `dilewati${row.detail ? `: ${row.detail}` : ""}`}</span>
              <span className="ml-auto text-slate-400">{formatDateTime(row.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Presets shown as chips in the order-detail "Kirim WhatsApp" dialog. */
function QuickMessagesEditor() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: QUICK_MESSAGES_KEY, queryFn: () => apiGet<WaQuickMessageSet>("/superadmin/whatsapp/quick-messages") });
  const [draft, setDraft] = useState<WaQuickMessage[] | null>(null);
  const [open, setOpen] = useState(false);
  const items = draft ?? query.data?.items ?? [];
  const onSaved = (saved: WaQuickMessageSet, message: string) => { queryClient.setQueryData(QUICK_MESSAGES_KEY, saved); setDraft(null); toast.success(message); };
  const save = useMutation({
    mutationFn: (payload: WaQuickMessageSet) => apiPut<WaQuickMessageSet>("/superadmin/whatsapp/quick-messages", payload),
    onSuccess: (saved) => onSaved(saved, "Pesan siap pakai disimpan"),
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal menyimpan. Label minimal 2 huruf, pesan minimal 5 huruf")),
  });
  const reset = useMutation({
    mutationFn: () => apiDelete<WaQuickMessageSet>("/superadmin/whatsapp/quick-messages"),
    onSuccess: (saved) => onSaved(saved, "Dikembalikan ke pesan awal"),
    onError: (error) => toast.error(apiErrorMessage(error, "Gagal mengembalikan")),
  });
  const update = (index: number, patch: Partial<WaQuickMessage>) => setDraft(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <div className="mt-5 rounded-xl border border-slate-200" data-testid="wa-quick-messages">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left" aria-expanded={open} data-testid="wa-quick-messages-toggle">
        <span>
          <span className="flex items-center gap-2 text-sm font-bold text-slate-700"><MessageSquareText className="size-4 text-[#128C4A]" />Pesan siap pakai ({items.length})</span>
          <span className="block text-xs text-slate-400">Pilihan cepat di tombol "Kirim WhatsApp" pada detail pesanan</span>
        </span>
        <ChevronDown className={cn("size-4 text-slate-400 transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-slate-200 px-4 py-4">
          <p className="text-xs text-slate-500">Isian otomatis: <code>{"{nama}"}</code> <code>{"{kode}"}</code> <code>{"{layanan}"}</code> <code>{"{jadwal}"}</code> <code>{"{teknisi}"}</code>. Maksimal 12 pesan.</p>
          {items.map((item, index) => (
            <div key={index} className="space-y-2 rounded-lg bg-slate-50 p-3" data-testid={`wa-quick-message-${index}`}>
              <div className="flex items-center gap-2">
                <Input value={item.label} maxLength={30} onChange={(event) => update(index, { label: event.target.value })} placeholder="Label tombol" className="h-8 max-w-[220px] bg-white text-sm font-semibold" data-testid={`wa-quick-message-${index}-label`} />
                <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(items.filter((_, i) => i !== index))} className="ml-auto text-red-600 hover:bg-red-50 hover:text-red-700" aria-label={`Hapus ${item.label}`} data-testid={`wa-quick-message-${index}-delete`}><Trash2 className="size-4" /></Button>
              </div>
              <Textarea rows={3} value={item.text} maxLength={1000} onChange={(event) => update(index, { text: event.target.value })} className="bg-white text-sm" data-testid={`wa-quick-message-${index}-text`} />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setDraft([...items, { label: "Pesan baru", text: "Halo {nama}, " }])} disabled={items.length >= 12} data-testid="wa-quick-messages-add"><Plus className="size-4" />Tambah pesan</Button>
            <Button type="button" size="sm" onClick={() => save.mutate({ items })} disabled={save.isPending || draft === null} className="bg-[#0F52BA] hover:bg-[#0B3F91]" data-testid="wa-quick-messages-save">{save.isPending && <Loader2 className="size-3.5 animate-spin" />}Simpan</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => reset.mutate()} disabled={reset.isPending} className="ml-auto" data-testid="wa-quick-messages-reset"><RotateCcw className="size-3.5" />Pesan awal</Button>
          </div>
        </div>
      )}
    </div>
  );
}
