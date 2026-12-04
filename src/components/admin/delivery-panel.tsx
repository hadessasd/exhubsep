import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2, Plus, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { adminDeleteDeliveryFile, adminGetDeliveries, adminSaveDelivery } from "@/lib/server/fns";
import { PACKAGES } from "@/lib/data/catalog";
import { DELIVERY_MIME } from "@/lib/core/validate";
import type { Tier } from "@/lib/core/payments";
import { cn } from "@/lib/utils";
import { uploadFile } from "./upload";

type Delivery = Awaited<ReturnType<typeof adminGetDeliveries>>[number];
type Resource = Delivery["resources"][number];

export function DeliveryPanel() {
  const [all, setAll] = useState<Delivery[] | null>(null);
  const [tier, setTier] = useState<Tier>("standard");

  const load = useCallback(async () => {
    try {
      setAll(await adminGetDeliveries());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load delivery settings");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const current = all?.find((d) => d.tier === tier) ?? null;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-surface p-5">
        <h3 className="font-bold">Delivery & setup per package</h3>
        <p className="mt-1 text-sm text-fg-muted">
          Choose exactly what each package unlocks. Buyers see this on their dashboard only after their payment is
          confirmed, and only for the package they paid for.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-bg-soft p-1">
          {PACKAGES.map((p) => {
            const d = all?.find((x) => x.tier === p.tier);
            const count = d ? d.resources.length + d.files.length + (d.welcomeText ? 1 : 0) + (d.setupInstructions ? 1 : 0) : 0;
            return (
              <button
                key={p.tier}
                onClick={() => setTier(p.tier)}
                className={cn(
                  "rounded-lg px-3 py-2.5 text-sm font-semibold",
                  tier === p.tier ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
                )}
              >
                {p.shortName}
                <span className="ml-1.5 text-xs font-medium text-muted">{count ? `${count} items` : "empty"}</span>
              </button>
            );
          })}
        </div>
      </div>
      {current ? <DeliveryEditor key={`${current.tier}-${current.updatedAt}`} delivery={current} onChanged={load} /> : (
        <div className="h-64 animate-pulse rounded-2xl bg-bg-soft" />
      )}
    </div>
  );
}

function DeliveryEditor({ delivery, onChanged }: { delivery: Delivery; onChanged: () => Promise<void> }) {
  const pkg = PACKAGES.find((p) => p.tier === delivery.tier)!;
  const [welcome, setWelcome] = useState(delivery.welcomeText);
  const [setup, setSetup] = useState(delivery.setupInstructions);
  const [resources, setResources] = useState<Resource[]>(delivery.resources);
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function save() {
    setSaving(true);
    try {
      await adminSaveDelivery({
        data: { tier: delivery.tier, welcomeText: welcome, setupInstructions: setup, resources },
      });
      toast.success(`${pkg.name} delivery saved`);
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    for (const f of files) {
      try {
        setUploadPct(0);
        await uploadFile(`/api/admin/delivery-file?tier=${delivery.tier}&name=${encodeURIComponent(f.name)}`, f, setUploadPct);
        toast.success(`Uploaded ${f.name}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Could not upload ${f.name}`);
      }
    }
    setUploadPct(null);
    await onChanged();
  }

  async function removeFile(id: string, name: string) {
    if (!confirm(`Remove ${name} from ${pkg.name}?`)) return;
    try {
      await adminDeleteDeliveryFile({ data: { id } });
      toast.success("File removed");
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove file");
    }
  }

  const setRes = (i: number, patch: Partial<Resource>) =>
    setResources((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-5 rounded-2xl border border-border bg-surface p-5">
        <div className="space-y-2">
          <Label htmlFor="welcome">Welcome message</Label>
          <Textarea id="welcome" value={welcome} onChange={(e) => setWelcome(e.target.value)} maxLength={5000} placeholder={`Welcome to ${pkg.name}! Here's how to get the most out of it…`} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="setup">Setup instructions</Label>
          <Textarea id="setup" className="min-h-[180px]" value={setup} onChange={(e) => setSetup(e.target.value)} maxLength={10000} placeholder={"1. Open the ExamHub app link below and sign in with this email\n2. Take the diagnostic test\n3. Follow your weekly plan"} />
          <p className="text-xs text-muted">Plain text. Blank lines start a new paragraph.</p>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label>Links & practice resources</Label>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setResources((r) => [...r, { label: "", url: "", kind: "link" }])}
              disabled={resources.length >= 50}
            >
              <Plus /> Add
            </Button>
          </div>
          <div className="mt-3 space-y-3">
            {resources.length === 0 ? <p className="text-sm text-muted">No links yet.</p> : null}
            {resources.map((r, i) => (
              <div key={i} className="grid gap-2 rounded-xl border border-border p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
                  <Input placeholder="Label (e.g. Practice Test 1)" value={r.label} onChange={(e) => setRes(i, { label: e.target.value })} maxLength={120} />
                  <Select value={r.kind} onChange={(e) => setRes(i, { kind: e.target.value as Resource["kind"] })}>
                    <option value="link">Link</option>
                    <option value="practice">Practice</option>
                    <option value="video">Video lesson</option>
                    <option value="community">Community</option>
                  </Select>
                  <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => setResources((l) => l.filter((_, j) => j !== i))}>
                    <Trash2 />
                  </Button>
                </div>
                <Input placeholder="https://…" value={r.url} onChange={(e) => setRes(i, { url: e.target.value })} />
                <Input placeholder="Short note (optional)" value={r.note ?? ""} onChange={(e) => setRes(i, { note: e.target.value })} maxLength={300} />
              </div>
            ))}
          </div>
        </div>
        <Button onClick={save} disabled={saving} className="w-full">
          {saving ? <Loader2 className="animate-spin" /> : <Save />} Save {pkg.shortName} delivery
        </Button>
      </div>

      <div className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-bold">Study files</h4>
            <p className="text-xs text-muted">PDF, EPUB, DOCX, PPTX, XLSX, CSV, ZIP, images, MP3/MP4 · max 25 MB each</p>
          </div>
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={uploadPct !== null}>
            {uploadPct !== null ? <Loader2 className="animate-spin" /> : <Upload />}
            {uploadPct !== null ? `${uploadPct}%` : "Upload"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            accept={Object.keys(DELIVERY_MIME).map((e) => `.${e}`).join(",")}
            onChange={onPick}
          />
        </div>
        {delivery.files.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-strong p-8 text-center text-sm text-muted">
            No files uploaded for {pkg.name}.
          </div>
        ) : (
          <ul className="space-y-2">
            {delivery.files.map((f) => (
              <li key={f.id} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                <a href={`/api/delivery/file/${f.id}`} className="min-w-0 flex-1 truncate font-medium hover:text-primary">
                  {f.fileName}
                </a>
                <span className="text-xs text-muted">{(f.sizeBytes / 1024 / 1024).toFixed(2)} MB</span>
                <Button variant="ghost" size="icon" aria-label="Remove file" onClick={() => void removeFile(f.id, f.fileName)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="rounded-xl bg-primary-soft p-4 text-xs leading-relaxed text-fg">
          <strong>Access rule:</strong> files download only for signed-in buyers with a paid {pkg.shortName} order (checked on every
          download). Links are not shareable.
        </div>
      </div>
    </div>
  );
}
