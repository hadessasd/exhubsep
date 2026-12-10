import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Apple, Link2, Monitor, RefreshCw, Shield, Trash2, Upload } from "lucide-react";
import { BuyerPreviewCard } from "@/components/admin/buyer-preview-modal";
import { ShowcaseVideosPanel } from "@/components/admin/showcase-videos-panel";
import { CatalogSectionsPanel } from "@/components/admin/catalog-sections-panel";
import { getProductBySlug } from "@/lib/data/catalog";

type Asset = {
  id: string;
  scopeKey: string;
  label: string;
  category: string | null;
  tier: string | null;
  os: string | null;
  fileUrl: string | null;
  externalUrl: string | null;
  message: string | null;
  steps: string | null;
  instructions: string | null;
  fileName: string | null;
  hasFileBlob?: boolean;
  downloadPath?: string | null;
};

type Preset = { scopeKey: string; label: string };

type PayLink = {
  productKey: string;
  label: string | null;
  examFamily: string | null;
  tier: string | null;
  paymentLinkUrl: string;
  resolvedUrl: string;
  source: "admin" | "catalog" | "empty";
  notes: string | null;
  billingMode?: "one_time" | "recurring";
  billingInterval?: "week" | "month" | "year";
  shortDescription?: string | null;
  longDescription?: string | null;
  featuresText?: string | null;
};

type LinkDraft = {
  url: string;
  billingMode: "one_time" | "recurring";
  billingInterval: "week" | "month" | "year";
  shortDescription: string;
  longDescription: string;
  featuresText: string;
};

export function DeliveryPanel() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [links, setLinks] = useState<PayLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [scopeKey, setScopeKey] = useState("sat-all-macos");
  const [label, setLabel] = useState("All SAT · macOS");
  const [fileUrl, setFileUrl] = useState("");
  const [message, setMessage] = useState("");
  const [steps, setSteps] = useState("");
  const [instructions, setInstructions] = useState("");
  const [os, setOs] = useState("macos");
  const [tier, setTier] = useState("all");
  const [category, setCategory] = useState("sat");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileMime, setFileMime] = useState<string | null>(null);
  const [fileData, setFileData] = useState<string | null>(null);
  const [clearFileBlob, setClearFileBlob] = useState(false);
  const [hasExistingBlob, setHasExistingBlob] = useState(false);
  const [savingLinkKey, setSavingLinkKey] = useState<string | null>(null);
  const [linkDrafts, setLinkDrafts] = useState<Record<string, LinkDraft>>({});
  const [extraCategories, setExtraCategories] = useState<Array<{ id: string; title: string }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [delRes, linkRes] = await Promise.all([
        fetch("/api/admin/delivery", { credentials: "include" }),
        fetch("/api/admin/payment-links", { credentials: "include" }),
      ]);
      const delData = await delRes.json();
      if (!delRes.ok) throw new Error(delData?.error || "Failed");
      setAssets(delData.assets || []);
      setPresets(delData.presets || []);
      setExtraCategories(delData.sections || []);

      if (linkRes.ok) {
        const linkData = await linkRes.json();
        const list = (linkData.links || []) as PayLink[];
        setLinks(list);
        const drafts: Record<string, LinkDraft> = {};
        for (const l of list) {
          const catalog = getProductBySlug(l.productKey);
          drafts[l.productKey] = {
            url: l.source === "admin" ? l.paymentLinkUrl : l.paymentLinkUrl || "",
            billingMode: l.billingMode === "recurring" ? "recurring" : "one_time",
            billingInterval:
              l.billingInterval === "week" || l.billingInterval === "year"
                ? l.billingInterval
                : "month",
            shortDescription: l.shortDescription ?? catalog?.shortDescription ?? "",
            longDescription: l.longDescription ?? catalog?.longDescription ?? "",
            featuresText: l.featuresText ?? (catalog?.features || []).join("\n"),
          };
        }
        setLinkDrafts(drafts);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/delivery", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scopeKey,
          label,
          category,
          tier,
          os,
          fileUrl: fileUrl || null,
          externalUrl: fileUrl || null,
          message: message || null,
          steps: steps || null,
          instructions: instructions || null,
          fileName: fileData ? fileName : undefined,
          fileMime: fileData ? fileMime : undefined,
          fileData: fileData || undefined,
          clearFileBlob: clearFileBlob || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Save failed");
      toast.success("Delivery asset saved");
      setFileData(null);
      setClearFileBlob(false);
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this delivery asset?")) return;
    try {
      const res = await fetch("/api/admin/delivery", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deleteId: id }),
      });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Deleted");
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  }

  function applyPreset(p: Preset) {
    setScopeKey(p.scopeKey);
    setLabel(p.label);
    const parts = p.scopeKey.split("-");
    if (parts[0] === "proctor") {
      setCategory("proctor");
      setOs("all");
      setTier("all");
    } else {
      setCategory(parts[0] || "sat");
      setTier(parts[1] || "all");
      setOs(parts[2] || "macos");
    }
    const existing = assets.find(
      (a) => a.scopeKey.toLowerCase() === p.scopeKey.toLowerCase(),
    );
    if (existing) {
      setFileUrl(existing.externalUrl || existing.fileUrl || "");
      setMessage(existing.message || "");
      setSteps(existing.steps || "");
      setInstructions(existing.instructions || "");
      setFileName(existing.fileName);
      setHasExistingBlob(Boolean(existing.hasFileBlob));
    } else {
      setFileUrl("");
      setMessage("");
      setSteps("");
      setInstructions("");
      setFileName(null);
      setHasExistingBlob(false);
    }
    setFileData(null);
    setClearFileBlob(false);
  }

  /** Keep scope_key + label in sync with Category × Tier × OS. */
  function syncScope(nextCat: string, nextTier: string, nextOs: string) {
    const cat = nextCat.trim().toLowerCase() || "sat";
    const t = nextTier.trim().toLowerCase() || "all";
    const o = nextOs.trim().toLowerCase() || "macos";
    setCategory(cat);
    setTier(t);
    setOs(o);

    if (cat === "proctor") {
      const sk =
        o === "all" ? "proctor-universal" : `proctor-universal-${o}`;
      setScopeKey(sk);
      setLabel(
        o === "all"
          ? "Proctor · Universal (all lockdown tools)"
          : `Proctor · Universal · ${o === "macos" ? "macOS" : "Windows"} build`,
      );
      return;
    }

    const osPart = o === "all" ? "all" : o;
    const sk = `${cat}-${t}-${osPart}`;
    setScopeKey(sk);
    const catLabel = cat.toUpperCase();
    const tierLabel =
      t === "all" ? "All" : t.charAt(0).toUpperCase() + t.slice(1);
    const osLabel =
      o === "macos" ? "macOS" : o === "windows" ? "Windows" : "All OS";
    setLabel(
      t === "all"
        ? `All ${catLabel} · ${osLabel}`
        : `${catLabel} ${tierLabel} · ${osLabel}`,
    );
  }

  async function onFilePick(file: File | null) {
    if (!file) return;
    if (file.size > 40 * 1024 * 1024) {
      toast.error("Max upload ~40MB — use an external link for larger builds");
      return;
    }
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    const b64 = btoa(binary);
    setFileData(b64);
    setFileName(file.name);
    setFileMime(file.type || "application/octet-stream");
    setClearFileBlob(false);
    setHasExistingBlob(false);
    toast.success(`Ready to upload: ${file.name}`);
  }

  async function saveLink(productKey: string) {
    setSavingLinkKey(productKey);
    try {
      const row = links.find((l) => l.productKey === productKey);
      const draft = linkDrafts[productKey];
      const res = await fetch("/api/admin/payment-links", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productKey,
          label: row?.label,
          examFamily: row?.examFamily,
          tier: row?.tier,
          paymentLinkUrl: (draft?.url ?? "").trim(),
          notes: row?.notes,
          billingMode: draft?.billingMode ?? "one_time",
          billingInterval: draft?.billingInterval ?? "month",
          shortDescription: draft?.shortDescription ?? "",
          longDescription: draft?.longDescription ?? "",
          featuresText: draft?.featuresText ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Save failed");
      toast.success(`Saved Payment Link for ${productKey}`);
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSavingLinkKey(null);
    }
  }

  function patchDraft(productKey: string, patch: Partial<LinkDraft>) {
    setLinkDrafts((prev) => ({
      ...prev,
      [productKey]: {
        url: "",
        billingMode: "one_time",
        billingInterval: "month",
        shortDescription: "",
        longDescription: "",
        featuresText: "",
        ...prev[productKey],
        ...patch,
      },
    }));
  }

  const examLinks = [...links].sort((a, b) => a.productKey.localeCompare(b.productKey));

  return (
    <div className="space-y-6">
      <ShowcaseVideosPanel />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-fg">
            Delivery & Payment Links
          </h2>
          <p className="text-sm text-fg-muted">
            SAT, ACT, and every proctor purchase share one macOS delivery. Paste a link or upload a file on the matching row. The public site never shows that link — only a paid activate page can open it.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Replace the SAT, ACT, and proctor file</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-fg-muted">
            Upload a zip to replace the shared file, or leave it and edit the link on each Delivery row. Buyers only receive a short-lived download after they pay.
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-primary">
            <input
              type="file"
              accept=".zip,application/zip"
              className="max-w-full text-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                void (async () => {
                  if (file.size > 180 * 1024 * 1024) {
                    toast.error("Max 180MB");
                    return;
                  }
                  const res = await fetch("/api/admin/delivery?disk=1", {
                    method: "POST",
                    credentials: "include",
                    headers: { "content-type": "application/octet-stream" },
                    body: file,
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    toast.error(data?.error || "Could not replace the zip");
                    return;
                  }
                  toast.success("HiddenMac.zip replaced");
                  await load();
                })();
              }}
            />
            Replace zip
          </label>
        </CardContent>
      </Card>

      <BuyerPreviewCard />
      <CatalogSectionsPanel />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4 text-primary" />
            Package copy & billing
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-fg-muted">
            Edit the short description, full description, and feature list for each
            SAT, ACT, GRE, and GMAT package. One-time keeps the whitelist active
            until you revoke it. Recurring expires at the end of the billing period
            and renews when Stripe sends <code className="font-mono">invoice.paid</code>.
            The Stripe Payment Link must use a matching one-time or recurring Price.
          </p>
          {examLinks.map((l) => {
            const draft = linkDrafts[l.productKey];
            return (
              <div key={l.productKey} className="space-y-2 rounded-xl border border-border bg-bg-soft/40 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-fg">{l.label || l.productKey}</p>
                  <Badge variant="outline" className="font-mono text-[10px]">{l.productKey}</Badge>
                  <span className="text-[10px] text-muted">
                    {l.source === "empty" ? "Link not set" : l.source === "admin" ? "Admin link" : "Catalog link"}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_140px_140px]">
                  <Input
                    value={draft?.url ?? ""}
                    onChange={(e) => patchDraft(l.productKey, { url: e.target.value })}
                    placeholder="https://buy.stripe.com/…"
                    className="font-mono text-xs"
                  />
                  <select
                    className="h-10 rounded-xl border border-border bg-surface px-2 text-sm"
                    value={draft?.billingMode ?? "one_time"}
                    onChange={(e) =>
                      patchDraft(l.productKey, {
                        billingMode: e.target.value === "recurring" ? "recurring" : "one_time",
                      })
                    }
                  >
                    <option value="one_time">One-time</option>
                    <option value="recurring">Recurring</option>
                  </select>
                  <select
                    className="h-10 rounded-xl border border-border bg-surface px-2 text-sm"
                    value={draft?.billingInterval ?? "month"}
                    disabled={(draft?.billingMode ?? "one_time") !== "recurring"}
                    onChange={(e) =>
                      patchDraft(l.productKey, {
                        billingInterval:
                          e.target.value === "week" || e.target.value === "year" ? e.target.value : "month",
                      })
                    }
                  >
                    <option value="week">Weekly</option>
                    <option value="month">Monthly</option>
                    <option value="year">Yearly</option>
                  </select>
                </div>
                <Input
                  value={draft?.shortDescription ?? ""}
                  placeholder="Short description"
                  onChange={(e) => patchDraft(l.productKey, { shortDescription: e.target.value })}
                />
                <Textarea
                  value={draft?.longDescription ?? ""}
                  placeholder="Full description"
                  onChange={(e) => patchDraft(l.productKey, { longDescription: e.target.value })}
                />
                <Textarea
                  value={draft?.featuresText ?? ""}
                  placeholder="Features, one per line"
                  onChange={(e) => patchDraft(l.productKey, { featuresText: e.target.value })}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={savingLinkKey === l.productKey}
                  onClick={() => void saveLink(l.productKey)}
                >
                  {savingLinkKey === l.productKey ? "Saving…" : "Save package"}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card className="border-primary/20 bg-primary-soft/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-4 w-4 text-primary" />
            Proctor · universal delivery
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-fg-muted">
          <p>
            All LockDown / Honorlock / Proctorio (and other proctor) purchases
            resolve to the shared <code className="font-mono text-xs">proctor-universal</code>{" "}
            pack — not per-exam silos. Optionally add OS-specific builds with{" "}
            <code className="font-mono text-xs">proctor-universal-macos</code> /{" "}
            <code className="font-mono text-xs">proctor-universal-windows</code>.
          </p>
          <div className="flex flex-wrap gap-2">
            {presets
              .filter((p) => p.scopeKey.startsWith("proctor-universal"))
              .map((p) => (
                <Button
                  key={p.scopeKey}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => applyPreset(p)}
                >
                  {p.label}
                </Button>
              ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Category-wide delivery (All SAT / ACT / …)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-xs text-fg-muted">
            Assign one build for <strong>all tiers</strong> in a category
            (<code className="font-mono">sat-all-macos</code>, etc.). Green =
            assigned. Tier-specific overrides (SAT Pro only) still win when set.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-2 pr-3 font-semibold">Product</th>
                  <th className="py-2 pr-3 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <Apple className="h-3.5 w-3.5" /> macOS
                    </span>
                  </th>
                  <th className="py-2 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <Monitor className="h-3.5 w-3.5" /> Windows
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["sat", "all"],
                    ["act", "all"],
                    ["gmat", "all"],
                    ["gre", "all"],
                    ["proctor", "universal"],
                    ...extraCategories.map((s) => [s.id, "all"] as [string, string]),
                  ] as Array<[string, string]>
                ).map(([exam, tier]) => {
                  const macKey =
                    exam === "proctor"
                      ? "proctor-universal-macos"
                      : `${exam}-${tier}-macos`;
                  const winKey =
                    exam === "proctor"
                      ? "proctor-universal-windows"
                      : `${exam}-${tier}-windows`;
                  const uniKey =
                    exam === "proctor" ? "proctor-universal" : null;
                  const hasMac = assets.some(
                    (a) =>
                      a.scopeKey === macKey ||
                      (uniKey && a.scopeKey === uniKey),
                  );
                  const hasWin = assets.some(
                    (a) =>
                      a.scopeKey === winKey ||
                      (uniKey && a.scopeKey === uniKey),
                  );
                  const macPreset = presets.find((p) => p.scopeKey === macKey) || {
                    scopeKey: macKey,
                    label: macKey,
                  };
                  const winPreset = presets.find((p) => p.scopeKey === winKey) || {
                    scopeKey: winKey,
                    label: winKey,
                  };
                  return (
                    <tr key={exam} className="border-b border-border/70">
                      <td className="py-2 pr-3 font-semibold uppercase text-fg">
                        {exam === "proctor" ? "Proctor (universal)" : exam}
                      </td>
                      <td className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => applyPreset(macPreset)}
                          className={`rounded-lg px-2 py-1 font-semibold ${
                            hasMac
                              ? "bg-green-100 text-green-800"
                              : "bg-bg-soft text-muted hover:bg-primary-soft"
                          }`}
                        >
                          {hasMac ? "Assigned" : "Assign macOS"}
                        </button>
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => applyPreset(winPreset)}
                          className={`rounded-lg px-2 py-1 font-semibold ${
                            hasWin
                              ? "bg-green-100 text-green-800"
                              : "bg-bg-soft text-muted hover:bg-primary-soft"
                          }`}
                        >
                          {hasWin ? "Assigned" : "Assign Windows"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Save delivery asset · category or tier</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Quick presets</Label>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-border bg-bg-soft/40 p-2">
                {presets.map((p) => (
                  <button
                    key={p.scopeKey}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                      scopeKey === p.scopeKey
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-surface hover:border-primary/40"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Category</Label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["sat", "SAT"],
                    ["act", "ACT"],
                    ["gre", "GRE"],
                    ["gmat", "GMAT"],
                    ["proctor", "Proctor"],
                    ...extraCategories.map((s) => [s.id, s.title] as [string, string]),
                  ] as Array<[string, string]>
                ).map(([value, labelText]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      syncScope(value, value === "proctor" ? "all" : tier === "universal" ? "all" : tier, os)
                    }
                    className={`rounded-xl border-2 px-3 py-2 text-sm font-bold ${
                      category === value
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-surface text-fg-muted hover:border-primary/40"
                    }`}
                  >
                    {labelText}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label>Scope · tier</Label>
              <p className="text-[11px] text-fg-muted">
                <strong>All category</strong> covers every tier for this exam.
                SAT and ACT no longer have a Standard package. Buyer of e.g. SAT Pro
                uses tier-specific delivery if set, otherwise falls back to All SAT.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  category === "proctor"
                    ? ([["all", "All proctor (universal)"]] as const)
                    : ([
                        ["all", `All ${category.toUpperCase()}`],
                        ...(category === "sat" || category === "act"
                          ? []
                          : [["standard", `${category.toUpperCase()} Standard only`] as [string, string]]),
                        ["pro", `${category.toUpperCase()} Pro only`],
                        ["premium", `${category.toUpperCase()} Premium only`],
                      ] as Array<[string, string]>)
                ).map(([value, labelText]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => syncScope(category, value, os)}
                    className={`rounded-xl border-2 px-3 py-2 text-xs font-bold sm:text-sm ${
                      (category === "proctor" ? "all" : tier) === value
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-surface text-fg-muted hover:border-primary/40"
                    }`}
                  >
                    {labelText}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label>Target OS</Label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["macos", "macOS", Apple],
                    ["windows", "Windows", Monitor],
                    ["all", "All / Universal", Shield],
                  ] as const
                ).map(([value, labelText, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => syncScope(category, tier, value)}
                    className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-bold transition ${
                      os === value
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-surface text-fg-muted hover:border-primary/40"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {labelText}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Scope key</Label>
              <Input
                required
                value={scopeKey}
                onChange={(e) => setScopeKey(e.target.value)}
                className="font-mono text-xs"
                placeholder="sat-all-macos"
              />
              <p className="text-[10px] text-muted">
                Auto-built from Category × Tier × OS (editable). Examples:{" "}
                <code>sat-all-macos</code>, <code>act-pro-windows</code>,{" "}
                <code>proctor-universal</code>.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>Label</Label>
              <Input
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>External download link</Label>
              <Input
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://… (Drive, Dropbox, CDN)"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="flex items-center gap-2">
                <Upload className="h-3.5 w-3.5" />
                Upload app file (optional — stored server-side)
              </Label>
              <Input
                type="file"
                onChange={(e) => void onFilePick(e.target.files?.[0] ?? null)}
              />
              <p className="text-[10px] text-muted">
                {fileData
                  ? `New upload ready: ${fileName}`
                  : hasExistingBlob
                    ? `Existing upload on file${fileName ? `: ${fileName}` : ""}`
                    : "No file uploaded — external link alone is fine."}
              </p>
              {hasExistingBlob || fileData ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-red-600 hover:underline"
                  onClick={() => {
                    setFileData(null);
                    setFileName(null);
                    setFileMime(null);
                    setClearFileBlob(true);
                    setHasExistingBlob(false);
                  }}
                >
                  Clear uploaded file
                </button>
              ) : null}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Short message</Label>
              <Input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Shown after whitelist"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Buyer instructions / notes</Label>
              <Textarea
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="min-h-[80px] text-sm"
                placeholder="Install notes, license steps, support contact…"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Steps (proctor / runbook)</Label>
              <Textarea
                value={steps}
                onChange={(e) => setSteps(e.target.value)}
                className="min-h-[100px] font-mono text-xs"
                placeholder={"1. Download…\n2. Run…\n3. …"}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Save delivery</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <h3 className="text-sm font-bold text-fg">Saved deliveries by product</h3>
        {loading ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : assets.length === 0 ? (
          <p className="text-sm text-muted">
            None yet. Prefer “All SAT · macOS” (category-wide) for one file
            across Standard/Pro/Premium, or pick a tier-only scope when needed.
          </p>
        ) : (
          (() => {
            const exams = ["sat", "act", "gre", "gmat", "proctor"] as const;
            const used = new Set<string>();
            const sections = exams.map((exam) => {
              const group = assets.filter((a) => {
                const key = a.scopeKey.toLowerCase();
                const cat = (a.category || "").toLowerCase();
                const hit = key.startsWith(`${exam}-`) || cat === exam;
                if (hit) used.add(a.id);
                return hit;
              });
              return { exam, group };
            });
            const other = assets.filter((a) => !used.has(a.id));
            const blocks = [
              ...sections.filter((s) => s.group.length),
              ...(other.length
                ? [{ exam: "other" as const, group: other }]
                : []),
            ];
            return (
              <>
                {blocks.map(({ exam, group }) => (
                  <section key={exam} className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-primary">
                      {exam === "proctor"
                        ? "Proctor"
                        : exam === "other"
                          ? "Other"
                          : exam.toUpperCase()}
                    </h4>
                    {group.map((a) => (
                      <Card key={a.id}>
                        <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-fg">{a.label}</span>
                              <Badge variant="outline" className="font-mono text-[10px]">
                                {a.scopeKey}
                              </Badge>
                              {a.os ? (
                                <Badge variant="outline" className="text-[10px]">
                                  {a.os}
                                </Badge>
                              ) : null}
                              {a.hasFileBlob ? (
                                <Badge className="bg-green-100 text-green-800">
                                  Uploaded file
                                </Badge>
                              ) : null}
                            </div>
                            {a.fileUrl ? (
                              <a
                                href={a.downloadPath || a.fileUrl}
                                className="block truncate text-xs text-primary hover:underline"
                                target="_blank"
                                rel="noreferrer"
                              >
                                {a.downloadPath || a.fileUrl}
                              </a>
                            ) : null}
                            {a.message ? (
                              <p className="text-xs text-fg-muted">{a.message}</p>
                            ) : null}
                            {a.instructions ? (
                              <p className="text-xs text-fg">{a.instructions}</p>
                            ) : null}
                          </div>
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                applyPreset({ scopeKey: a.scopeKey, label: a.label })
                              }
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-red-600"
                              onClick={() => void remove(a.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </section>
                ))}
              </>
            );
          })()
        )}
      </div>
    </div>
  );
}
