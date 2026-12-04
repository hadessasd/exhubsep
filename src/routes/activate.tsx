import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Shell } from "@/components/layout/shell";
import { Button } from "@/components/ui/button";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { claimCheckout, getCheckoutStatus } from "@/lib/server/fns";
import { getPackage } from "@/lib/data/catalog";
import type { Tier } from "@/lib/core/payments";

/** Stripe success URL: /activate?session_id={CHECKOUT_SESSION_ID} */
export const Route = createFileRoute("/activate")({
  validateSearch: (s: Record<string, unknown>): { session_id?: string } => ({
    session_id: typeof s.session_id === "string" ? s.session_id.slice(0, 260) : undefined,
  }),
  head: () => ({ meta: [{ title: "Payment received | ExamHub" }, { name: "robots", content: "noindex" }] }),
  component: ActivatePage,
});

type Status =
  | { state: "loading" }
  | { state: "missing" }
  | { state: "error"; message: string }
  | { state: "found"; tier: Tier | null; status: string };

function ActivatePage() {
  const { session_id } = Route.useSearch();
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>({ state: "loading" });
  const claimed = useRef(false);

  useEffect(() => {
    if (!session_id) {
      setStatus({ state: "missing" });
      return;
    }
    let cancelled = false;
    let tries = 0;
    const poll = async () => {
      try {
        const r = await getCheckoutStatus({ data: { sessionId: session_id } });
        if (cancelled) return;
        if (!r.found) {
          // the webhook may land a few seconds after the redirect
          if (tries++ < 6) setTimeout(poll, 2500);
          else setStatus({ state: "missing" });
          return;
        }
        setStatus({ state: "found", tier: r.tier, status: r.status });
        if (r.status === "pending" && tries++ < 12) setTimeout(poll, 5000);
      } catch (e) {
        if (!cancelled) setStatus({ state: "error", message: e instanceof Error ? e.message : "Error" });
      }
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, [session_id]);

  useEffect(() => {
    if (!session_id || isPending || !user || claimed.current) return;
    if (status.state !== "found") return;
    claimed.current = true;
    claimCheckout({ data: { sessionId: session_id } })
      .then(() => navigate({ to: "/orders" }))
      .catch((e) => setStatus({ state: "error", message: e instanceof Error ? e.message : "Error" }));
  }, [session_id, user, isPending, status, navigate]);

  const back = `/activate?session_id=${encodeURIComponent(session_id ?? "")}`;

  return (
    <Shell>
      <div className="hero-bg">
        <div className="mx-auto max-w-lg px-4 py-20">
          <div className="rounded-3xl border border-border bg-surface p-8 text-center shadow-[var(--shadow-card)]">
            {status.state === "loading" ? (
              <>
                <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
                <h1 className="mt-4 text-2xl font-extrabold">Confirming your payment…</h1>
                <p className="mt-2 text-sm text-fg-muted">This usually takes a few seconds.</p>
              </>
            ) : status.state === "missing" ? (
              <>
                <Clock className="mx-auto h-10 w-10 text-warning" />
                <h1 className="mt-4 text-2xl font-extrabold">We're still waiting on Stripe</h1>
                <p className="mt-2 text-sm text-fg-muted">
                  If you just paid, your package will appear on your dashboard shortly. Sign in with the email you used at checkout.
                </p>
                <Button asChild className="mt-6">
                  <Link to="/orders">Go to dashboard</Link>
                </Button>
              </>
            ) : status.state === "error" ? (
              <>
                <XCircle className="mx-auto h-10 w-10 text-danger" />
                <h1 className="mt-4 text-2xl font-extrabold">We couldn't link this purchase</h1>
                <p className="mt-2 text-sm text-fg-muted">{status.message}</p>
                <p className="mt-2 text-xs text-muted">Contact support with your Stripe receipt and we'll sort it out.</p>
              </>
            ) : (
              <>
                {status.status === "paid" ? (
                  <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
                ) : (
                  <Clock className="mx-auto h-12 w-12 text-warning" />
                )}
                <h1 className="mt-4 text-2xl font-extrabold">
                  {status.status === "paid"
                    ? `Payment received${status.tier ? ` — ${getPackage(status.tier).name}` : ""}`
                    : status.status === "pending"
                      ? "Payment processing"
                      : "Payment received — under review"}
                </h1>
                <p className="mt-2 text-sm text-fg-muted">
                  {status.status === "paid"
                    ? "Sign in or create an account to open your package."
                    : status.status === "pending"
                      ? "Your bank is still confirming the payment. Access unlocks automatically once it clears."
                      : "We'll confirm your package shortly. It will appear on your dashboard."}
                </p>
                {!user && !isPending ? (
                  <div className="mt-6 grid gap-2 sm:grid-cols-2">
                    <Button asChild>
                      <Link to="/login" search={{ redirect: back, mode: "signup" }}>Create account</Link>
                    </Button>
                    <Button asChild variant="secondary">
                      <Link to="/login" search={{ redirect: back, mode: "signin" }}>Sign in</Link>
                    </Button>
                  </div>
                ) : (
                  <p className="mt-6 flex items-center justify-center gap-2 text-sm text-fg-muted">
                    <Loader2 className="h-4 w-4 animate-spin" /> Opening your dashboard…
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}
