import { useCallback, useEffect, useState } from "react";
import { Copy, Download, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { TIERS, type Tier } from "@/lib/core/payments";
import { adminGenerateAccessCodesFn, adminListAccessCodesFn, adminRevokeAccessCodeFn } from "@/lib/server/fns";

type Row = Awaited<ReturnType<typeof adminListAccessCodesFn>>[number];

const STATUS_VARIANT: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  unused: "neutral",
  redeemed: "success",
  revoked: "danger",
};

export function AccessCodesPanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [genTier, setGenTier] = useState<Tier>("standard");
  const [genCount, setGenCount] = useState("10");
  const [busy, setBusy] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ batchId: string; tier: Tier; codes: string[] } | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await adminListAccessCodesFn({ data: { q, status, tier: tierFilter } }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load codes");
    }
  }, [q, status, tierFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy("gen");
    try {
      const result = await adminGenerateAccessCodesFn({ data: { tier: genTier, count: Number(genCount) } });
      setRevealed({ batchId: result.batchId, tier: genTier, codes: result.codes });
      toast.success(`Generated ${result.codes.length} ${genTier} codes`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate codes");
    } finally {
      setBusy(null);
    }
  }

  async function revoke(id: string) {
    if (!confirm("Revoke this unused code? It can no longer be redeemed.")) return;
    setBusy(id);
    try {
      await adminRevokeAccessCodeFn({ data: { id } });
      toast.success("Code revoked");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not revoke");
    } finally {
      setBusy(null);
    }
  }

  function downloadRevealed() {
    if (!revealed) return;
    const blob = new Blob([revealed.codes.join("\n") + "\n"], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `examhub-access-codes-${revealed.tier}-${revealed.batchId}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <KeyRound className="h-5 w-5 text-primary" /> Access codes
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-fg-muted">
          Website-only codes that unlock a package for the signed-in student who redeems them. Each code
          works once and is bound to that account. They are not machine licences and cannot be used by
          an external app.
        </p>
        <form onSubmit={generate} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-40">
            <Label>Package</Label>
            <Select className="mt-1.5" value={genTier} onChange={(e) => setGenTier(e.target.value as Tier)}>
              {TIERS.map((t) => (
                <option key={t} value={t}>SAT {t}</option>
              ))}
            </Select>
          </div>
          <div className="sm:w-28">
            <Label htmlFor="count">How many</Label>
            <Input id="count" className="mt-1.5" type="number" min={1} max={200} value={genCount} onChange={(e) => setGenCount(e.target.value)} />
          </div>
          <Button type="submit" disabled={busy === "gen"}>
            {busy === "gen" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Generate"}
          </Button>
        </form>
      </div>

      {revealed ? (
        <div className="rounded-2xl border border-primary/30 bg-primary-soft p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold">New {revealed.tier} codes — copy or download now</h3>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard.writeText(revealed.codes.join("\n"));
                  toast.success("Copied");
                }}
              >
                <Copy className="h-4 w-4" /> Copy
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={downloadRevealed}>
                <Download className="h-4 w-4" /> This batch
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setRevealed(null)}>
                Dismiss
              </Button>
            </div>
          </div>
          <pre className="mt-3 max-h-56 overflow-auto rounded-xl bg-surface p-4 font-mono text-sm leading-relaxed">
            {revealed.codes.join("\n")}
          </pre>
          <p className="mt-2 text-xs text-fg-muted">
            Full plaintext for every code (including this batch) is always available via “Download JSON”.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Input placeholder="Search email, id or batch" value={q} onChange={(e) => setQ(e.target.value)} className="w-full max-w-xs" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40 shrink-0">
          <option value="">All statuses</option>
          <option value="unused">Unused</option>
          <option value="redeemed">Redeemed</option>
          <option value="revoked">Revoked</option>
        </Select>
        <Select value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="w-40 shrink-0">
          <option value="">All packages</option>
          {TIERS.map((t) => (
            <option key={t} value={t}>SAT {t}</option>
          ))}
        </Select>
        <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" />
        </Button>
        <button
          type="button"
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold hover:bg-bg-soft"
          onClick={() => {
            void (async () => {
              try {
                const r = await fetch("/api/admin/access-codes.json", { credentials: "include" });
                if (!r.ok) {
                  const body = await r.json().catch(() => ({}));
                  throw new Error(body.error || "Export failed");
                }
                const blob = await r.blob();
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                const stamp = new Date().toISOString().slice(0, 10);
                a.download = `examhub-access-codes-${stamp}.json`;
                a.click();
                URL.revokeObjectURL(a.href);
                toast.success("Export downloaded");
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Export failed");
              }
            })();
          }}
        >
          <Download className="h-4 w-4" /> Download JSON
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase tracking-wider text-fg-muted">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Redeemed by</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows === null ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-fg-muted">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-fg-muted">No codes yet.</td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="px-4 py-3 font-mono text-xs">{r.mask}</td>
                  <td className="px-4 py-3 capitalize">{r.tier}</td>
                  <td className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[r.status] ?? "neutral"}>{r.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-fg-muted">
                    {r.status === "redeemed" ? (
                      <>
                        {r.redeemedEmail ?? r.redeemedBy ?? "—"}
                        {r.redeemedAt ? <div className="text-[11px]">{new Date(r.redeemedAt).toLocaleString()}</div> : null}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3 text-fg-muted">
                    {new Date(r.createdAt).toLocaleString()}
                    <div className="text-[11px] text-muted">{r.batchId}</div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.status === "unused" ? (
                      <Button type="button" size="sm" variant="secondary" disabled={busy === r.id} onClick={() => void revoke(r.id)}>
                        Revoke
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
