import { createFileRoute } from "@tanstack/react-router";
import {
  clientAddresses,
  json,
  jsonError,
  requestVerification,
} from "@/lib/server/whitelist";

/** Public: machine asks to be verified (shows as pending for admin). */
export const Route = createFileRoute("/api/whitelist/request")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as {
            machineId?: string;
            keyName?: string;
            hostname?: string;
            note?: string;
            city?: string;
            country?: string;
            os?: string;
            ipv4?: string;
            ipv6?: string;
          };
          if (!body.machineId?.trim()) {
            return jsonError("machineId required", 400);
          }
          const seen = await clientAddresses(request);
          const machine = await requestVerification({
            machineId: body.machineId,
            keyName: body.keyName,
            hostname: body.hostname,
            note: body.note,
            lastIp: seen.publicIp || undefined,
            ipv4: body.ipv4 || seen.ipv4 || undefined,
            ipv6: body.ipv6 || seen.ipv6 || undefined,
            city: body.city,
            country: body.country,
            os: body.os,
          });
          return json({
            ok: true,
            status: machine.status,
            id: machine.id,
            keyName: machine.keyName,
            hostname: machine.hostname,
            publicIp: machine.lastIp,
            ipv4: machine.ipv4,
            ipv6: machine.ipv6,
            message:
              machine.status === "active"
                ? "Already active"
                : "Request submitted — wait for admin approval",
          });
        } catch (err) {
          return jsonError(err, 400);
        }
      },
    },
  },
});
