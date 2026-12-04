import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { adminCreateOrderFn, adminListOrdersFn, adminUpdateOrderFn } from "@/lib/server/fns";
import { PACKAGES } from "@/lib/data/catalog";
import type { Tier } from "@/lib/core/payments";

type Order = Awaited<ReturnType<typeof adminListOrdersFn>>[number];

const STATUS_VARIANT: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  paid: "success",
  pending: "warning",
  needs_review: "warning",
  refunded: "neutral",
  revoked: "danger",
  failed: "danger",
};

export function OrdersPanel() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [newTier, setNewTier] = useState<Tier>("standard");
  const [newNote, setNewNote] = useState("");

  const load = useCallback(async () => {
    try {
      setOrders(await adminListOrdersFn({ data: { q, status } }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load orders");
    }
  }, [q, status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function update(o: Order, patch: { status?: Order["status"]; tier?: Tier; linkEmail?: string }) {
    setBusy(o.id);
    try {
      const after = await adminUpdateOrderFn({ data: { id: o.id, ...patch } });
      setOrders((list) => list?.map((x) => (x.id === o.id ? after : x)) ?? null);
      toast.success("Order updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("new");
    try {
      await adminCreateOrderFn({ data: { email: newEmail, tier: newTier, note: newNote } });
      toast.success("Access granted");
      setNewEmail("");
      setNewNote("");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create order");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="rounded-2xl border border-border bg-surface p-5">
        <h3 className="font-bold">Grant a package manually</h3>
        <p className="mt-1 text-xs text-fg-muted">
          For bank transfers, legacy buyers or support cases. Links to the account with that email (now or when they sign up via a verified email).
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1.4fr_1fr_1.4fr_auto]">
          <Input type="email" required placeholder="buyer@email.com" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
          <Select value={newTier} onChange={(e) => setNewTier(e.target.value as Tier)}>
            {PACKAGES.map((p) => (
              <option key={p.tier} value={p.tier}>{p.name}</option>
            ))}
          </Select>
          <Input placeholder="Note (optional)" value={newNote} onChange={(e) => setNewNote(e.target.value)} maxLength={500} />
          <Button type="submit" disabled={busy === "new"}>
            {busy === "new" ? <Loader2 className="animate-spin" /> : <Plus />} Add order
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input className="pl-9" placeholder="Search email, order or session id" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="w-48" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {Object.keys(STATUS_VARIANT).map((s) => (
            <option key={s} value={s}>{s.replace("_", " ")}</option>
          ))}
        </Select>
        <Button variant="secondary" size="icon" onClick={() => void load()} aria-label="Refresh">
          <RefreshCw />
        </Button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[920px] text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Buyer</th>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders === null ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-fg-muted">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-fg-muted">No orders yet.</td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="border-t border-border align-top">
                  <td className="px-4 py-3 text-xs text-fg-muted">
                    {new Date(o.createdAt).toLocaleString()}
                    <div className="mt-1 font-mono text-[10px] text-muted">{o.id}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{o.customerEmail ?? "—"}</div>
                    <div className="text-xs text-fg-muted">
                      {o.userEmail ? `Account: ${o.userEmail}` : <span className="text-warning">Not linked to an account</span>}
                    </div>
                    {o.adminNote ? <div className="mt-1 text-xs text-muted">{o.adminNote}</div> : null}
                  </td>
                  <td className="px-4 py-3">
                    <Select
                      className="h-9 w-36"
                      value={o.tier ?? ""}
                      disabled={busy === o.id}
                      onChange={(e) => void update(o, { tier: e.target.value as Tier })}
                    >
                      {!o.tier ? <option value="">Choose…</option> : null}
                      {PACKAGES.map((p) => (
                        <option key={p.tier} value={p.tier}>{p.shortName}</option>
                      ))}
                    </Select>
                    <div className="mt-1 text-[11px] text-muted">{o.source === "stripe" ? "Stripe" : o.source === "code" ? "Access code" : "Manual"}</div>
                  </td>
                  <td className="px-4 py-3 text-fg-muted">
                    {o.amountCents ? `$${(o.amountCents / 100).toFixed(2)} ${o.currency.toUpperCase()}` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[o.status] ?? "neutral"}>{o.status.replace("_", " ")}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {o.status !== "paid" ? (
                        <Button size="sm" variant="success" disabled={busy === o.id} onClick={() => void update(o, { status: "paid" })}>
                          Mark paid
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" disabled={busy === o.id} onClick={() => confirm("Revoke access for this order?") && void update(o, { status: "revoked" })}>
                          Revoke
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy === o.id}
                        onClick={() => {
                          const email = prompt("Link to account email (blank to unlink):", o.userEmail ?? o.customerEmail ?? "");
                          if (email !== null) void update(o, { linkEmail: email.trim() });
                        }}
                      >
                        Link account
                      </Button>
                    </div>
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
