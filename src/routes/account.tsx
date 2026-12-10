import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/layout/shell";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { Button } from "@/components/ui/button";
import { PROCTOR_WEEKLY_PRICE } from "@/lib/data/catalog";

type SubRow = {
  subscriptionId: string;
  productKey: string;
  amountCents: number;
  machineStatus: string | null;
  expiresAt: string | null;
};

export const Route = createFileRoute("/account")({
  component: AccountPage,
  head: () => ({ meta: [{ title: "Account settings | ExamHub" }] }),
});

function AccountPage() {
  const { isAdmin } = Route.useRouteContext();
  const { user, isPending } = useCurrentUserState();
  const [rows, setRows] = useState<SubRow[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");

  async function load() {
    const res = await fetch("/api/account/subscription");
    const data = (await res.json()) as { subscriptions?: SubRow[]; error?: string };
    if (!res.ok) {
      setError(data.error || "Could not load the plan");
      return;
    }
    setRows(data.subscriptions || []);
    setError("");
  }

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user]);

  async function cancel(subscriptionId: string) {
    setBusy(subscriptionId);
    setNote("");
    try {
      const res = await fetch("/api/account/subscription", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscriptionId }),
      });
      const data = (await res.json()) as { error?: string; expiresAt?: string | null };
      if (!res.ok) {
        setError(data.error || "Could not cancel");
        return;
      }
      setNote(
        data.expiresAt
          ? `Renewal is off. The serial stays until ${new Date(data.expiresAt).toLocaleString()}, then it is removed.`
          : "Renewal is off. The serial stays until the paid week ends, then it is removed.",
      );
      await load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Shell isAdmin={isAdmin}>
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Settings</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-fg">Account</h1>
        <p className="mt-2 text-sm leading-relaxed text-fg-muted">
          The proctor plan is ${PROCTOR_WEEKLY_PRICE.toFixed(2)} a week. A confirmed
          payment puts the auth code on the serial list. Cancel here and it stays
          until that week ends. If a renewal is not paid, the serial is removed
          immediately.
        </p>

        {isPending ? <p className="mt-6 text-sm text-fg-muted">Loading…</p> : null}
        {!isPending && !user ? <RedirectToSignIn /> : null}

        {user ? (
          <div className="mt-6 space-y-3">
            <p className="text-sm text-fg">Signed in as {user.primaryEmail || user.displayName}</p>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            {note ? <p className="text-sm text-fg">{note}</p> : null}
            {rows.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-5 text-sm text-fg-muted">
                No weekly plan on this email yet. Pay with the same email, then open{" "}
                <Link to="/activate" className="font-semibold text-primary">
                  activate
                </Link>{" "}
                to get the auth code.
              </div>
            ) : (
              rows.map((row) => {
                const ends = row.expiresAt ? new Date(row.expiresAt) : null;
                const live = row.machineStatus === "active" && (!ends || ends.getTime() > Date.now());
                return (
                  <div key={row.subscriptionId} className="rounded-2xl border border-border bg-surface p-5">
                    <p className="text-sm font-semibold text-fg">
                      {row.productKey || "Proctor plan"} · ${(row.amountCents / 100).toFixed(2)} / week
                    </p>
                    <p className="mt-1 text-sm text-fg-muted">
                      Serial: {live ? "active" : row.machineStatus || "waiting for activate"}
                      {ends ? ` · through ${ends.toLocaleString()}` : ""}
                    </p>
                    <Button
                      className="mt-4"
                      variant="outline"
                      disabled={busy === row.subscriptionId}
                      onClick={() => void cancel(row.subscriptionId)}
                    >
                      {busy === row.subscriptionId ? "Canceling…" : "Cancel at end of this week"}
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
