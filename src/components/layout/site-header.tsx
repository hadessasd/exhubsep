import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LayoutDashboard, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCurrentUserState, clearSessionUserCache } from "@/lib/auth/use-current-user";
import { signOut } from "@/lib/auth/client";
import { getSessionInfo } from "@/lib/server/fns";
import { Logo } from "./logo";

const NAV = [
  { href: "/#pricing", label: "Pricing" },
  { href: "/#features", label: "Features" },
  { href: "/#demo", label: "Demo" },
  { href: "/#how", label: "How it works" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader() {
  const { user, isPending } = useCurrentUserState();
  const [open, setOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    getSessionInfo()
      .then((r) => !cancelled && setIsAdmin(r.isAdmin))
      .catch(() => !cancelled && setIsAdmin(false));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  async function onSignOut() {
    clearSessionUserCache();
    await signOut().catch(() => undefined);
    window.location.href = "/";
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="ml-6 hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-bg-soft hover:text-fg"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {isPending ? (
            <div className="h-9 w-24 animate-pulse rounded-xl bg-bg-soft" />
          ) : user ? (
            <>
              {isAdmin ? (
                <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                  <Link to="/admin">
                    <ShieldCheck /> Admin
                  </Link>
                </Button>
              ) : null}
              <Button asChild variant="secondary" size="sm" className="hidden sm:inline-flex">
                <Link to="/orders">
                  <LayoutDashboard /> Dashboard
                </Link>
              </Button>
              <Button variant="ghost" size="icon" onClick={onSignOut} aria-label="Sign out" className="hidden sm:inline-flex">
                <LogOut />
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link to="/pricing">Get started</Link>
              </Button>
            </>
          )}
          <button
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="Menu"
            aria-expanded={open}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open ? (
        <div className="border-t border-border bg-surface md:hidden">
          <nav className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-fg-muted hover:bg-bg-soft"
              >
                {n.label}
              </a>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2">
              {user ? (
                <>
                  <Button asChild variant="secondary">
                    <Link to="/orders">Dashboard</Link>
                  </Button>
                  {isAdmin ? (
                    <Button asChild variant="secondary">
                      <Link to="/admin">Admin</Link>
                    </Button>
                  ) : (
                    <Button variant="ghost" onClick={onSignOut}>Sign out</Button>
                  )}
                </>
              ) : (
                <>
                  <Button asChild variant="secondary">
                    <Link to="/login">Sign in</Link>
                  </Button>
                  <Button asChild>
                    <Link to="/pricing">Get started</Link>
                  </Button>
                </>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
