import { useCallback, useEffect, useState } from "react";
import { Check, EyeOff, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Stars } from "@/components/marketing/sections";
import { adminListReviewsFn, adminModerateReview } from "@/lib/server/fns";

type Review = Awaited<ReturnType<typeof adminListReviewsFn>>[number];

export function ReviewsPanel() {
  const [list, setList] = useState<Review[] | null>(null);
  const load = useCallback(async () => {
    try {
      setList(await adminListReviewsFn());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(id: string, action: "approved" | "hidden" | "delete") {
    if (action === "delete" && !confirm("Delete this review permanently?")) return;
    try {
      await adminModerateReview({ data: { id, action } });
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  if (!list) return <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted" />;
  if (!list.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-10 text-center text-sm text-fg-muted">
        No reviews yet. Only buyers with a paid package can submit one from their dashboard.
      </div>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list.map((r) => (
        <div key={r.id} className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center gap-2">
            <Stars value={r.rating} />
            <Badge variant={r.status === "approved" ? "success" : r.status === "pending" ? "warning" : "neutral"} className="ml-auto">
              {r.status}
            </Badge>
          </div>
          <p className="mt-3 text-sm text-fg">“{r.body}”</p>
          <p className="mt-3 text-xs text-fg-muted">
            {r.displayName} · {r.tier} · {r.userEmail} · {new Date(r.createdAt).toLocaleDateString()}
          </p>
          <div className="mt-4 flex gap-2">
            {r.status !== "approved" ? (
              <Button size="sm" variant="success" onClick={() => void act(r.id, "approved")}><Check /> Approve</Button>
            ) : null}
            {r.status !== "hidden" ? (
              <Button size="sm" variant="secondary" onClick={() => void act(r.id, "hidden")}><EyeOff /> Hide</Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={() => void act(r.id, "delete")}><Trash2 /> Delete</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
