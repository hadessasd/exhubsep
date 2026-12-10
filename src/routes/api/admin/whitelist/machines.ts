import { createFileRoute } from "@tanstack/react-router";
import { listCatalogSections } from "@/lib/server/catalog-sections";
import {
  clientIp,
  json,
  jsonError,
  listMachines,
  listMachinesByProductKey,
  listSerialRecords,
  listWhitelistPackages,
  requireAdminFromRequest,
  upsertMachine,
  clearPendingSerials,
  approvePendingSerials,
  setMachineStatus,
  GENERAL_WHITELIST_KEY,
} from "@/lib/server/whitelist";

export const Route = createFileRoute("/api/admin/whitelist/machines")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireAdminFromRequest(request);
          const url = new URL(request.url);
          if (url.searchParams.get("serials") === "1") {
            const serials = await listSerialRecords();
            return json({
              serials: serials.map((m) => ({
                id: m.id,
                keyName: m.keyName,
                serialHash: m.serialNumber,
                hostname: m.hostname,
                note: m.note,
                status: m.status,
                expiresAt: m.expiresAt,
                lastSeenAt: m.lastSeenAt,
                lastIp: m.lastIp,
                ipv4: m.ipv4,
                ipv6: m.ipv6,
                os: m.os,
                productKey: m.productKey,
                source: m.source,
                rawSerialNote: m.rawSerialNote,
                city: m.city,
                country: m.country,
                createdAt: m.createdAt ?? null,
              })),
            });
          }
          const productKey = url.searchParams.get("productKey")?.trim();
          const includePackages =
            url.searchParams.get("packages") === "1" ||
            url.searchParams.get("includePackages") === "1";

          const machines = productKey
            ? await listMachinesByProductKey(productKey)
            : await listMachines();
          const custom = await listCatalogSections();
          const packages = [
            ...listWhitelistPackages(),
            ...custom.map((s) => ({
              id: s.id,
              label: `${s.title} software`,
              category: s.id,
            })),
          ];

          if (includePackages) {
            return json({
              machines,
              packages,
              generalKey: GENERAL_WHITELIST_KEY,
            });
          }
          // Backward compatible: bare array when not requesting packages
          if (productKey) {
            return json({
              machines,
              productKey,
              packages,
              generalKey: GENERAL_WHITELIST_KEY,
            });
          }
          return json(machines);
        } catch (err) {
          return jsonError(err, 403);
        }
      },
      POST: async ({ request }) => {
        try {
          await requireAdminFromRequest(request);
          const body = (await request.json()) as {
            action?: string;
            id?: string;
            status?: string;
            keyName?: string;
            machineInput?: string;
            hostname?: string;
            note?: string;
            forever?: boolean;
            expiresAt?: string | null;
            productKey?: string | null;
            os?: string | null;
          };
          if (body.action === "clear-pending-serials") {
            const removed = await clearPendingSerials();
            return json({ ok: true, removed });
          }
          if (body.action === "approve-pending-serials") {
            const approved = await approvePendingSerials();
            return json({ ok: true, approved });
          }
          if (body.action === "set-serial-status") {
            if (!body.id) return jsonError("id required", 400);
            const row = await setMachineStatus(body.id, body.status || "");
            return json({ ok: true, id: row.id, status: row.status });
          }
          if (!body.keyName?.trim()) {
            return jsonError("Enter a key name", 400);
          }
          const machine = await upsertMachine({
            id: body.id || undefined,
            keyName: body.keyName,
            machineInput: body.machineInput,
            hostname: body.hostname,
            note: body.note,
            status: body.status || "active",
            forever: body.forever !== false && !body.expiresAt,
            expiresAt: body.expiresAt ?? null,
            lastIp: await clientIp(request),
            productKey: body.productKey ?? GENERAL_WHITELIST_KEY,
            os: body.os ?? undefined,
            source: "manual",
          });
          return json(machine);
        } catch (err) {
          return jsonError(err, 400);
        }
      },
    },
  },
});
