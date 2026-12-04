import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { adminAuditLog } from "@/lib/server/fns";

type Entry = Awaited<ReturnType<typeof adminAuditLog>>[number];

export function AuditPanel() {
  const [list, setList] = useState<Entry[] | null>(null);
  useEffect(() => {
    adminAuditLog().then(setList).catch(() => setList([]));
  }, []);
  if (!list) return <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted" />;
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-surface-2 text-left text-xs uppercase tracking-wider text-muted">
          <tr>
            <th className="px-4 py-3">When</th>
            <th className="px-4 py-3">Admin</th>
            <th className="px-4 py-3">Action</th>
            <th className="px-4 py-3">Target</th>
            <th className="px-4 py-3">Details</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 ? (
            <tr><td colSpan={5} className="px-4 py-10 text-center text-fg-muted">No admin changes recorded yet.</td></tr>
          ) : (
            list.map((e) => (
              <tr key={e.id} className="border-t border-border align-top">
                <td className="px-4 py-2.5 text-xs text-fg-muted">{new Date(e.createdAt).toLocaleString()}</td>
                <td className="px-4 py-2.5 text-xs">{e.actorEmail}<div className="text-muted">{e.ip}</div></td>
                <td className="px-4 py-2.5 font-mono text-xs">{e.action}</td>
                <td className="px-4 py-2.5 font-mono text-xs">{e.target}</td>
                <td className="max-w-[320px] break-all px-4 py-2.5 font-mono text-[11px] text-fg-muted">{e.details}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
