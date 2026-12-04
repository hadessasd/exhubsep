import { useCallback, useEffect, useRef, useState } from "react";
import { Film, Loader2, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShowcaseVideo } from "@/components/marketing/showcase-video";
import { adminClearShowcaseFile, adminGetShowcase, adminSaveShowcaseMeta } from "@/lib/server/fns";
import { uploadFile } from "./upload";

type Showcase = Awaited<ReturnType<typeof adminGetShowcase>>;

export function ShowcasePanel({ persistentDb }: { persistentDb: boolean }) {
  const [data, setData] = useState<Showcase | null>(null);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await adminGetShowcase();
      setData(d);
      setLabel(d.label ?? "");
      setUrl(d.externalUrl ?? "");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveMeta() {
    setSaving(true);
    try {
      await adminSaveShowcaseMeta({ data: { label, externalUrl: url } });
      toast.success("Saved");
      await load();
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
      await uploadFile(`/api/admin/showcase-video?name=${encodeURIComponent(f.name)}`, f, setPct);
      toast.success("Video uploaded. It's live on the homepage.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setPct(null);
    }
  }

  async function clearFile() {
    if (!confirm("Remove the uploaded video?")) return;
    await adminClearShowcaseFile();
    toast.success("Uploaded video removed");
    await load();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div className="space-y-5 rounded-2xl border border-border bg-surface p-5">
        <div>
          <h3 className="flex items-center gap-2 font-bold"><Film className="h-4 w-4 text-primary" /> "Product working in real time"</h3>
          <p className="mt-1 text-sm text-fg-muted">
            Upload a screen recording of the ExamHub prep app, or paste a YouTube, Vimeo or direct .mp4 link. An uploaded file is used first.
          </p>
        </div>
        {!persistentDb ? (
          <div className="rounded-xl bg-warning-soft p-3 text-xs text-warning">
            This server is running on the temporary built-in database, so uploads disappear when it restarts. Set{" "}
            <code>DATABASE_URL</code> (Neon/Postgres) on Render to keep the video.
          </div>
        ) : null}
        <div className="rounded-xl border border-dashed border-border-strong p-4">
          {data?.fileUrl ? (
            <div className="flex items-center gap-3 text-sm">
              <Film className="h-4 w-4 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium">{data.fileName}</span>
              <span className="text-xs text-muted">{((data.fileSize ?? 0) / 1024 / 1024).toFixed(1)} MB</span>
              <Button size="icon" variant="ghost" onClick={() => void clearFile()} aria-label="Remove video"><Trash2 /></Button>
            </div>
          ) : (
            <p className="text-sm text-muted">No uploaded video.</p>
          )}
          <Button className="mt-3 w-full" variant="secondary" onClick={() => fileRef.current?.click()} disabled={pct !== null}>
            {pct !== null ? <Loader2 className="animate-spin" /> : <Upload />}
            {pct !== null ? `Uploading ${pct}%` : data?.fileUrl ? "Replace video" : "Upload video (mp4/webm/mov, max 60 MB)"}
          </Button>
          <input ref={fileRef} type="file" accept=".mp4,.m4v,.webm,.mov,video/mp4,video/webm,video/quicktime" className="hidden" onChange={onPick} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-url">Or video link</Label>
          <Input id="sv-url" placeholder="https://youtu.be/…" value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-label">Caption (optional)</Label>
          <Input id="sv-label" placeholder="A full practice session in under 2 minutes" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={140} />
        </div>
        <Button onClick={saveMeta} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />} Save link & caption
        </Button>
      </div>
      <div>
        <p className="mb-3 text-sm font-semibold text-fg-muted">Homepage preview</p>
        <ShowcaseVideo data={data} />
      </div>
    </div>
  );
}
