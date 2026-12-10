import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";

type Pkg = {
  id: string;
  sectionId: string;
  name: string;
  tier: string | null;
  priceUsd: number;
  shortDescription: string;
  longDescription: string;
  featuresText: string;
  billingMode: "one_time" | "recurring";
  billingInterval: "week" | "month" | "year";
  paymentLinkUrl: string;
};

type Section = {
  id: string;
  title: string;
  subtitle: string | null;
  eyebrow: string | null;
  packages: Pkg[];
};

async function post(body: unknown) {
  const res = await fetch("/api/admin/payment-links", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Save failed");
  return data;
}

export function CatalogSectionsPanel() {
  const [sections, setSections] = useState<Section[]>([]);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/payment-links", { credentials: "include" });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || "Failed to load sections");
    setSections(data.sections || []);
  }, []);

  useEffect(() => {
    void load().catch((err) => toast.error(err instanceof Error ? err.message : "Load failed"));
  }, [load]);

  async function addSection(e: React.FormEvent) {
    e.preventDefault();
    setBusy("new-section");
    try {
      await post({
        action: "save-section",
        section: { title, subtitle, eyebrow: "Exam pathway" },
      });
      setTitle("");
      setSubtitle("");
      toast.success("Section added");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  async function addPackage(sectionId: string, tier: "pro" | "premium") {
    setBusy(`${sectionId}-${tier}`);
    try {
      const section = sections.find((s) => s.id === sectionId);
      await post({
        action: "save-package",
        package: {
          sectionId,
          name: `${section?.title || sectionId} ${tier === "pro" ? "Pro" : "Premium"}`,
          tier,
          priceUsd: tier === "pro" ? 450 : 890,
          shortDescription: "",
          longDescription: "",
          featuresText: "",
          billingMode: "one_time",
          billingInterval: "month",
          paymentLinkUrl: "",
        },
      });
      toast.success("Package added");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  function patchPackage(sectionId: string, id: string, patch: Partial<Pkg>) {
    setSections((prev) =>
      prev.map((s) =>
        s.id !== sectionId
          ? s
          : {
              ...s,
              packages: s.packages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
            },
      ),
    );
  }

  async function savePackage(pkg: Pkg) {
    setBusy(pkg.id);
    try {
      await post({ action: "save-package", package: pkg });
      toast.success(`Saved ${pkg.name}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Catalog sections</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-fg-muted">
          SAT, ACT, GRE, and GMAT are built in. Add another section (MCAT, LSAT, …)
          and give it Pro and Premium packages. Each package has its own description,
          one-time or recurring billing, and Stripe link. Whitelist access uses the
          section name, and delivery files use{" "}
          <code className="font-mono">section-pro-macos</code> /{" "}
          <code className="font-mono">section-premium-windows</code>.
        </p>
        <form onSubmit={addSection} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Section name, e.g. MCAT"
            required
          />
          <Input
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Subtitle shown under the heading"
          />
          <Button type="submit" disabled={busy === "new-section"}>
            <Plus className="h-3.5 w-3.5" />
            Add section
          </Button>
        </form>

        {sections.length === 0 ? (
          <p className="text-sm text-muted">No extra sections yet.</p>
        ) : null}

        {sections.map((section) => (
          <div key={section.id} className="space-y-3 rounded-2xl border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-fg">{section.title}</p>
                <p className="text-[11px] text-muted">
                  Homepage id <span className="font-mono">section-{section.id}</span>
                  {section.subtitle ? ` · ${section.subtitle}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy === `${section.id}-pro` || section.packages.some((p) => p.tier === "pro")}
                  onClick={() => void addPackage(section.id, "pro")}
                >
                  Add Pro
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    busy === `${section.id}-premium` ||
                    section.packages.some((p) => p.tier === "premium")
                  }
                  onClick={() => void addPackage(section.id, "premium")}
                >
                  Add Premium
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void post({ action: "delete-section", sectionId: section.id })
                      .then(() => {
                        toast.success("Section removed");
                        return load();
                      })
                      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed"))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>
            </div>

            {section.packages.map((pkg) => (
              <div key={pkg.id} className="space-y-2 rounded-xl bg-bg-soft/50 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {pkg.id}
                  </Badge>
                  <span className="text-xs capitalize text-muted">{pkg.tier || "package"}</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_120px_140px_140px]">
                  <Input
                    value={pkg.name}
                    onChange={(e) => patchPackage(section.id, pkg.id, { name: e.target.value })}
                  />
                  <Input
                    type="number"
                    min={0}
                    value={pkg.priceUsd}
                    onChange={(e) =>
                      patchPackage(section.id, pkg.id, { priceUsd: Number(e.target.value) || 0 })
                    }
                  />
                  <select
                    className="h-10 rounded-xl border border-border bg-surface px-2 text-sm"
                    value={pkg.billingMode}
                    onChange={(e) =>
                      patchPackage(section.id, pkg.id, {
                        billingMode: e.target.value === "recurring" ? "recurring" : "one_time",
                      })
                    }
                  >
                    <option value="one_time">One-time</option>
                    <option value="recurring">Recurring</option>
                  </select>
                  <select
                    className="h-10 rounded-xl border border-border bg-surface px-2 text-sm"
                    value={pkg.billingInterval}
                    disabled={pkg.billingMode !== "recurring"}
                    onChange={(e) =>
                      patchPackage(section.id, pkg.id, {
                        billingInterval:
                          e.target.value === "week" || e.target.value === "year"
                            ? e.target.value
                            : "month",
                      })
                    }
                  >
                    <option value="week">Weekly</option>
                    <option value="month">Monthly</option>
                    <option value="year">Yearly</option>
                  </select>
                </div>
                <Input
                  value={pkg.shortDescription}
                  placeholder="Short description"
                  onChange={(e) =>
                    patchPackage(section.id, pkg.id, { shortDescription: e.target.value })
                  }
                />
                <Textarea
                  value={pkg.longDescription}
                  placeholder="Full description"
                  onChange={(e) =>
                    patchPackage(section.id, pkg.id, { longDescription: e.target.value })
                  }
                />
                <div className="space-y-1">
                  <Label>Features, one per line</Label>
                  <Textarea
                    value={pkg.featuresText}
                    onChange={(e) =>
                      patchPackage(section.id, pkg.id, { featuresText: e.target.value })
                    }
                  />
                </div>
                <Input
                  value={pkg.paymentLinkUrl}
                  placeholder="https://buy.stripe.com/…  (recurring Price if billing is recurring)"
                  className="font-mono text-xs"
                  onChange={(e) =>
                    patchPackage(section.id, pkg.id, { paymentLinkUrl: e.target.value })
                  }
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy === pkg.id}
                    onClick={() => void savePackage(pkg)}
                  >
                    {busy === pkg.id ? "Saving…" : "Save package"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void post({ action: "delete-package", packageId: pkg.id })
                        .then(() => load())
                        .catch((err) => toast.error(err instanceof Error ? err.message : "Failed"))
                    }
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
