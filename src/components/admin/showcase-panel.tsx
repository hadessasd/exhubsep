import { useCallback, useEffect, useRef, useState } from "react";
import { Film, Loader2, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShowcaseVideo } from "@/components/marketing/showcase-video";
import { DEFAULT_SLOT_HEADING, SHOWCASE_SLOTS, type ShowcaseSlot } from "@/lib/core/showcase-slot";
import { adminClearShowcaseFile, adminGetShowcase, adminSaveShowcaseMeta } from "@/lib/server/fns";
import { uploadFile } from "./upload";

type Showcases = Awaited<ReturnType<typeof adminGetShowcase>>;
type SlotInfo = Showcases["top"];

export function ShowcasePanel({ persistentDb }: { persistentDb: boolean }) {
  const [data, setData] = useState<Showcases | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await adminGetShowcase());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold">Homepage videos</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Two independent slots: one appears just under the pricing cards, the other near the bottom of the
          homepage. Upload a screen recording of the prep app, or paste a YouTube, Vimeo or direct .mp4 link.
          An uploaded file is used first. Visitors see a placeholder when a slot is empty.
        </p>
      </div>
      {!persistentDb ? (
        <div className="rounded-xl bg-warning-soft p-3 text-xs text-warning">
          This server is running on the temporary built-in database, so uploads disappear when it restarts. Set{" "}
          <code>DATABASE_URL</code> (Neon/Postgres) on Render to keep the videos.
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {SHOWCASE_SLOTS.map((slot) => (
          <SlotEditor key={slot} slot={slot} info={data?.[slot] ?? null} onChanged={load} />
        ))}
      </div>
    </div>
  );
}

function SlotEditor({
  slot,
  info,
  onChanged,
}: {
  slot: ShowcaseSlot;
  info: SlotInfo | null;
  onChanged: () => Promise<void>;
}) {
  const [heading, setHeading] = useState("");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setHeading(info?.heading ?? DEFAULT_SLOT_HEADING[slot]);
    setLabel(info?.label ?? "");
    setUrl(info?.externalUrl ?? "");
  }, [info, slot]);

  async function saveMeta() {
    setSaving(true);
    try {
      await adminSaveShowcaseMeta({ data: { slot, heading, label, externalUrl: url } });
      toast.success(`${slot === "top" ? "Top" : "Bottom"} slot saved`);
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      setPct(0);
      await uploadFile(
        `/api/admin/showcase-video?slot=${slot}&name=${encodeURIComponent(f.name)}`,
        f,
        setPct,
      );
      toast.success("Video uploaded. It's live on the homepage.");
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setPct(null);
    }
  }

  async function clearFile() {
    if (!confirm("Remove the uploaded video from this slot?")) return;
    await adminClearShowcaseFile({ data: { slot } });
    toast.success("Uploaded video removed");
    await onChanged();
  }

  const title = slot === "top" ? "Top video (under pricing)" : "Bottom video (near the footer)";

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-surface p-5">
      <div>
        <h3 className="flex items-center gap-2 font-bold">
          <Film className="h-4 w-4 text-primary" /> {title}
        </h3>
        <p className="mt-1 text-xs text-fg-muted">
          {slot === "top"
            ? "Shown as the second section on the homepage, titled “Product working in real time” unless you change the heading."
            : "Shown near the bottom of the homepage, after reviews and before the FAQ."}
        </p>
      </div>
      <div className="rounded-xl border border-dashed border-border-strong p-4">
        {info?.fileUrl ? (
          <div className="flex items-center gap-3 text-sm">
            <Film className="h-4 w-4 text-primary" />
            <span className="min-w-0 flex-1 truncate font-medium">{info.fileName}</span>
            <span className="text-xs text-muted">{((info.fileSize ?? 0) / 1024 / 1024).toFixed(1)} MB</span>
            <Button size="icon" variant="ghost" onClick={() => void clearFile()} aria-label={`Remove ${slot} video`}>
              <Trash2 />
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted">No uploaded video.</p>
        )}
        <Button className="mt-3 w-full" variant="secondary" onClick={() => fileRef.current?.click()} disabled={pct !== null}>
          {pct !== null ? <Loader2 className="animate-spin" /> : <Upload />}
          {pct !== null ? `Uploading ${pct}%` : info?.fileUrl ? "Replace video" : "Upload video (mp4/webm/mov, max 60 MB)"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".mp4,.m4v,.webm,.mov,video/mp4,video/webm,video/quicktime"
          className="hidden"
          onChange={onPick}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`sv-heading-${slot}`}>Section heading</Label>
        <Input id={`sv-heading-${slot}`} value={heading} onChange={(e) => setHeading(e.target.value)} maxLength={120} />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`sv-url-${slot}`}>Or video link</Label>
        <Input id={`sv-url-${slot}`} placeholder="https://youtu.be/…" value={url} onChange={(e) => setUrl(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`sv-label-${slot}`}>Caption (optional)</Label>
        <Input
          id={`sv-label-${slot}`}
          placeholder="A full practice session in under 2 minutes"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={140}
        />
      </div>
      <Button onClick={() => void saveMeta()} disabled={saving}>
        {saving ? <Loader2 className="animate-spin" /> : <Save />} Save heading, link & caption
      </Button>
      <div>
        <p className="mb-3 text-sm font-semibold text-fg-muted">Preview</p>
        <ShowcaseVideo data={info} />
      </div>
    </div>
  );
}
