import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { signInWithEmail, signUpWithEmail } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Only same-site relative paths — blocks open redirects like //evil.com. */
function safeRedirect(v: unknown): string {
  if (typeof v !== "string" || !v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return "/orders";
  return v.slice(0, 500);
}

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>): { redirect?: string; mode?: "signup" | "signin" } => ({
    redirect: typeof s.redirect === "string" ? s.redirect : undefined,
    mode: s.mode === "signup" ? "signup" : s.mode === "signin" ? "signin" : undefined,
  }),
  head: () => ({ meta: [{ title: "Sign in | ExamHub" }] }),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const target = safeRedirect(search.redirect);
  const { user, isPending } = useCurrentUserState();
  const [mode, setMode] = useState<"signin" | "signup">(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const redirected = useRef(false);

  useEffect(() => {
    if (isPending || !user || redirected.current) return;
    redirected.current = true;
    window.location.href = target;
  }, [user, isPending, target]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (mode === "signup" && password.length < 8) {
      toast.error("Use at least 8 characters for your password");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        await signUpWithEmail({ email, password, name: name || email.split("@")[0] || "Student" });
        toast.success("Account created");
      } else {
        await signInWithEmail({ email, password });
        toast.success("Welcome back");
      }
      redirected.current = true;
      window.location.href = target;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  }

  return (
    <div className="hero-bg flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-3xl border border-border bg-surface p-8 shadow-[var(--shadow-card)]">
          <h1 className="text-2xl font-extrabold">{mode === "signin" ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-fg-muted">
            {mode === "signin"
              ? "Sign in to open your SAT prep dashboard."
              : "Use the same email you used at checkout so your package unlocks automatically."}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-bg-soft p-1 text-sm font-semibold">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={mode === m ? "rounded-lg bg-surface py-2 text-fg shadow-sm" : "rounded-lg py-2 text-fg-muted"}
              >
                {m === "signin" ? "Sign in" : "Sign up"}
              </button>
            ))}
          </div>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {mode === "signup" ? (
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={60} />
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading || isPending}>
              {loading ? <Loader2 className="animate-spin" /> : null}
              {mode === "signin" ? "Sign in" : "Create account"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
