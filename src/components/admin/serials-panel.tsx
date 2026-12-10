import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";

type SerialRow = {
  id: string;
  keyName: string;
  serialHash: string;
  hostname: string | null;
  note: string | null;
  status: string;
  expiresAt: string | null;
  lastSeenAt: string | null;
  lastIp: string | null;
  ipv4: string | null;
  ipv6: string | null;
  os: string | null;
  productKey: string | null;
  source: string | null;
  rawSerialNote: string | null;
  city: string | null;
  country: string | null;
  createdAt: string | null;
};

type Filter = "active" | "pending" | "blocked" | "expired" | "all";

function shownStatus(row: SerialRow) {
  if (row.expiresAt && new Date(row.expiresAt).getTime() < Date.now() && row.status === "active") {
    return "expired";
  }
  return row.status || "unknown";
}

function when(value: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

export function SerialsPanel() {
  const [rows, setRows] = useState<SerialRow[]>([]);
  const [filter, setFilter] = useState<Filter>("active");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/whitelist/machines?serials=1", {
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to load serials");
      setRows(data.serials || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load serials");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const base = { active: 0, pending: 0, blocked: 0, expired: 0, all: rows.length };
    for (const row of rows) {
      const status = shownStatus(row);
      if (status === "active" || status === "pending" || status === "blocked" || status === "expired") {
        base[status] += 1;
      }
    }
    return base;
  }, [rows]);

  const visible = useMemo(() => {
    const query = q.trim().toLowerCase();
    return rows.filter((row) => {
      const status = shownStatus(row);
      if (filter !== "all" && status !== filter) return false;
      if (!query) return true;
      return [
        row.keyName,
        row.serialHash,
        row.hostname,
        row.note,
        row.rawSerialNote,
        row.lastIp,
        row.ipv4,
        row.ipv6,
        row.os,
        row.productKey,
        row.source,
        row.city,
        row.country,
        status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [rows, filter, q]);

  async function post(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/whitelist/machines", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Request failed");
      toast.success(ok);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function removeOne(id: string) {
    if (!confirm("Delete this serial?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/whitelist/machines/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Delete failed");
      toast.success("Serial deleted");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  const filters: Filter[] = ["active", "pending", "blocked", "expired", "all"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-fg">Serials</h2>
          <p className="max-w-2xl text-sm text-fg-muted">
            Serial registrations only. Auth codes stay on the Machines tab. Pending rows are requests waiting for you.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {filters.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
              filter === id
                ? "border-primary bg-primary text-primary-fg"
                : "border-border bg-surface text-fg-muted"
            }`}
          >
            {id} · {counts[id]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, hash, host, IP, product"
          className="max-w-md"
        />
        <Button
          type="button"
          variant="outline"
          disabled={busy || counts.pending === 0}
          onClick={() => {
            if (!confirm(`Approve all ${counts.pending} pending serials?`)) return;
            void post({ action: "approve-pending-serials" }, "Pending serials approved");
          }}
        >
          Approve pending
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy || counts.pending === 0}
          onClick={() => {
            if (!confirm(`Delete all ${counts.pending} pending serials? Active serials stay.`)) return;
            void post({ action: "clear-pending-serials" }, "Pending serials cleared");
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear pending
        </Button>
      </div>

      {loading ? <p className="text-sm text-muted">Loading…</p> : null}
      {!loading && visible.length === 0 ? (
        <p className="text-sm text-muted">No serials in this view.</p>
      ) : null}

      <div className="space-y-3">
        {visible.map((row) => {
          const status = shownStatus(row);
          return (
            <Card key={row.id}>
              <CardContent className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-fg">{row.keyName}</p>
                    <p className="truncate font-mono text-[11px] text-muted" title={row.serialHash}>
                      {row.serialHash || "no hash"}
                    </p>
                  </div>
                  <Badge variant="outline">{status}</Badge>
                </div>
                <dl className="grid gap-1 text-xs text-fg-muted sm:grid-cols-2">
                  <div>Product · {row.productKey || "—"}</div>
                  <div>Source · {row.source || "—"}</div>
                  <div>Host · {row.hostname || "—"}</div>
                  <div>OS · {row.os || "—"}</div>
                  <div>IP · {row.lastIp || "—"}</div>
                  <div>IPv4 · {row.ipv4 || "—"}</div>
                  <div className="truncate">IPv6 · {row.ipv6 || "—"}</div>
                  <div>Seen · {when(row.lastSeenAt)}</div>
                  <div>Added · {when(row.createdAt)}</div>
                  <div>
                    Place · {[row.city, row.country].filter(Boolean).join(", ") || "—"}
                  </div>
                </dl>
                {row.rawSerialNote || row.note ? (
                  <p className="text-xs text-fg">{row.rawSerialNote || row.note}</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {status !== "active" ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void post(
                          { action: "set-serial-status", id: row.id, status: "active" },
                          "Serial activated",
                        )
                      }
                    >
                      Activate
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void post(
                          { action: "set-serial-status", id: row.id, status: "blocked" },
                          "Serial blocked",
                        )
                      }
                    >
                      Block
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void removeOne(row.id)}
                  >
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
