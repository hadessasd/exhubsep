import { useEffect, useState } from "react";
import { AlertTriangle, Eye, EyeOff, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatUsd, TIERS, type Tier } from "@/lib/core/payments";
import { adminGetPackages, adminSavePackageFn, adminSetPackageActiveFn } from "@/lib/server/fns";

type Pkg = Awaited<ReturnType<typeof adminGetPackages>>[number];

export function PackagesPanel() {
  const [list, setList] = useState<Pkg[] | null>(null);
  const [tab, setTab] = useState<Tier>("pro");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminGetPackages()
      .then(setList)
      .catch((e) => toast.error(e instanceof Error ? e.message : "Failed to load packages"));
  }, []);

  if (!list) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }
  const current = list.find((p) => p.tier === tab) ?? list[0]!;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-bold">Packages & prices</h2>
        <p className="mt-1 text-sm text-fg-muted">
          These names, prices and features are what visitors see. The amount a buyer actually pays is
          what unlocks a package — keep the Stripe Payment Link at the same price.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-bg-soft p-1">
          {TIERS.map((t) => {
            const p = list.find((x) => x.tier === t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${tab === t ? "bg-surface shadow text-fg" : "text-fg-muted"}`}
              >
                {p?.shortName ?? t}
                <span className="ml-2 text-xs font-medium text-muted">{p ? formatUsd(p.priceCents) : ""}</span>
                {p && !p.active ? <span className="ml-2 rounded-full bg-bg-soft px-1.5 text-[10px] font-bold uppercase text-muted">Hidden</span> : null}
              </button>
            );
          })}
        </div>
      </div>
      <PackageForm
        key={current.tier + (current.updatedAt ?? "") + String(current.active)}
        pkg={current}
        busy={busy}
        canHide={(list.filter((p) => p.active && p.tier !== current.tier).length > 0)}
        onSave={async (body) => {
          setBusy(true);
          try {
            const saved = await adminSavePackageFn({ data: body });
            setList((prev) => (prev ?? []).map((p) => (p.tier === saved.tier ? saved : { ...p, highlighted: saved.highlighted ? false : p.highlighted })));
            toast.success(`${saved.name} saved`);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Could not save");
          } finally {
            setBusy(false);
          }
        }}
        onToggleActive={async (active) => {
          const action = active ? "restore this package to the site" : "hide this package from the site (existing orders stay in place; you can restore it later)";
          if (!confirm(`Are you sure you want to ${action}?`)) return;
          setBusy(true);
          try {
            const saved = await adminSetPackageActiveFn({ data: { tier: current.tier, active } });
            setList((prev) => (prev ?? []).map((p) => (p.tier === saved.tier ? { ...p, ...saved } : p)));
            toast.success(active ? `${saved.name} is visible again` : `${saved.name} is hidden from the site`);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Could not update visibility");
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function PackageForm({ pkg, busy, canHide, onSave, onToggleActive }: { pkg: Pkg; busy: boolean; canHide: boolean; onSave: (b: Record<string, unknown>) => Promise<void>; onToggleActive: (active: boolean) => Promise<void> }) {
  const [name, setName] = useState(pkg.name);
  const [shortName, setShortName] = useState(pkg.shortName);
  const [price, setPrice] = useState(String(pkg.priceCents / 100));
  const [tagline, setTagline] = useState(pkg.tagline);
  const [bestFor, setBestFor] = useState(pkg.bestFor);
  const [description, setDescription] = useState(pkg.description);
  const [features, setFeatures] = useState(pkg.features.join("\n"));
  const [highlighted, setHighlighted] = useState(!!pkg.highlighted);
  const [link, setLink] = useState(pkg.stripePaymentLink);

  const cents = Math.round(Number(price) * 100);

  return (
    <form
      className="grid gap-6 rounded-2xl border border-border bg-surface p-6 lg:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave({
          tier: pkg.tier,
          name,
          shortName,
          priceCents: cents,
          tagline,
          bestFor,
          description,
          features: features.split("\n").map((l) => l.trim()).filter(Boolean),
          highlighted,
          stripePaymentLink: link,
        });
      }}
    >
      <div className="space-y-4">
        <Field label="Package name" value={name} onChange={setName} required />
        <Field label="Short name" value={shortName} onChange={setShortName} required />
        <div>
          <Label htmlFor="price">Price (USD)</Label>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">$</span>
            <Input id="price" type="number" min={1} step="0.01" className="pl-8" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </div>
        </div>
        <Field label="Tagline" value={tagline} onChange={setTagline} />
        <Field label="Best for" value={bestFor} onChange={setBestFor} />
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={highlighted} onChange={(e) => setHighlighted(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
          Mark as most popular
        </label>
      </div>
      <div className="space-y-4">
        <div>
          <Label htmlFor="desc">Description</Label>
          <Textarea id="desc" className="mt-1.5 min-h-24" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="features">Features (one per line)</Label>
          <Textarea id="features" className="mt-1.5 min-h-36 font-mono text-xs" value={features} onChange={(e) => setFeatures(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="link">Stripe Payment Link</Label>
          <Input id="link" className="mt-1.5 font-mono text-xs" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://buy.stripe.com/…" required />
          <p className="mt-2 flex gap-2 rounded-xl bg-warning/10 p-3 text-xs text-fg">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            The Payment Link must charge exactly {Number.isFinite(cents) ? formatUsd(cents) : "this price"} in USD.
            The package a buyer receives is decided from the amount paid, so a mismatch will send the order to
            Needs review (or unlock a different package if the amount matches another tier).
          </p>
        </div>
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save {shortName || "package"}
        </Button>
        {pkg.active ? (
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            disabled={busy || !canHide}
            onClick={() => void onToggleActive(false)}
          >
            <EyeOff className="h-4 w-4" />
            Remove from site
          </Button>
        ) : (
          <Button type="button" variant="secondary" className="w-full" disabled={busy} onClick={() => void onToggleActive(true)}>
            <Eye className="h-4 w-4" />
            Restore to site
          </Button>
        )}
        {pkg.active && !canHide ? (
          <p className="text-xs text-muted">Keep at least one package visible on the site.</p>
        ) : null}
        {!pkg.active ? (
          <p className="text-xs text-muted">This package is hidden from the homepage, pricing and checkout. Paid orders are unchanged.</p>
        ) : null}
      </div>
    </form>
  );
}

function Field({ label, value, onChange, required }: { label: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  const id = label.toLowerCase().replace(/\s+/g, "-");
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} className="mt-1.5" value={value} onChange={(e) => onChange(e.target.value)} required={required} />
    </div>
  );
}
