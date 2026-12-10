import { createFileRoute } from "@tanstack/react-router";
import {
  authErrorStatus,
  authorizeByAuthKey,
  clientAddresses,
  clientIp,
  daemonAuthCheck,
  json,
  jsonError,
  verifyMachine,
} from "@/lib/server/whitelist";

/**
 * Public verify — preferred: auth key only.
 * POST JSON { "authKey": "...", "category"?: "sat"|… }
 * Optional metadata: hostname, os, ipv4, ipv6, ip, approxLocation.
 *
 * Legacy (admin / older clients): { machineId, category? } serial path still works.
 */
export const Route = createFileRoute("/api/whitelist/verify")({
  server: {
    handlers: {
      OPTIONS: async () => json({ ok: true }),
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const authKey =
            url.searchParams.get("authKey")?.trim() ||
            url.searchParams.get("auth_key")?.trim() ||
            url.searchParams.get("authCode")?.trim() ||
            url.searchParams.get("auth_code")?.trim();
          if (authKey) {
            const seen = await clientAddresses(request);
            const ipv4 = url.searchParams.get("ipv4")?.trim() || seen.ipv4;
            const ipv6 = url.searchParams.get("ipv6")?.trim() || seen.ipv6;
            const hostname = url.searchParams.get("hostname")?.trim() || null;
            const os = url.searchParams.get("os")?.trim() || null;
            const approxLocation =
              url.searchParams.get("approxLocation")?.trim() ||
              url.searchParams.get("location")?.trim() ||
              null;
            const result = await authorizeByAuthKey({
              authKey,
              category: url.searchParams.get("category") || undefined,
              productKey:
                url.searchParams.get("productKey") ||
                url.searchParams.get("product_key") ||
                undefined,
              hostname,
              os,
              ipv4,
              ipv6,
              approxLocation,
              requestIp: await clientIp(request),
              clientFingerprint:
                request.headers.get("x-client-fingerprint")?.trim() || null,
              clientNonce:
                request.headers.get("x-client-nonce")?.trim() || null,
            });
            return json(
              {
                ...result,
                hostname,
                publicIp: seen.publicIp,
                ipv4,
                ipv6,
                approxLocation,
                os: os || "macos",
                message:
                  "Authorized by auth key. Key remains active until revoked or expired.",
              },
              200,
            );
          }
          const machineId =
            url.searchParams.get("machineId")?.trim() ||
            url.searchParams.get("machine_id")?.trim();
          if (!machineId) {
            return jsonError("authKey required (or legacy machineId)", 400);
          }
          const category =
            url.searchParams.get("category")?.trim() || undefined;
          const productKey =
            url.searchParams.get("productKey")?.trim() ||
            url.searchParams.get("product_key")?.trim() ||
            undefined;
          const exam = url.searchParams.get("exam")?.trim() || undefined;
          const tier = url.searchParams.get("tier")?.trim() || undefined;
          if (category || productKey || exam) {
            const result = await verifyMachine({
              machineId,
              category,
              productKey,
              exam,
              tier,
              hostname: url.searchParams.get("hostname") || undefined,
              os: url.searchParams.get("os") || undefined,
              lastIp: await clientIp(request),
            });
            return json(result, result.authorized ? 200 : 403);
          }
          const result = await daemonAuthCheck({
            machineId,
            hostname: url.searchParams.get("hostname") || undefined,
            os: url.searchParams.get("os") || undefined,
            lastIp: await clientIp(request),
            autoPending: true,
          });
          return json(result, result.authorized ? 200 : 403);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Verify failed";
          return jsonError(message, authErrorStatus(message));
        }
      },
      POST: async ({ request }) => {
        try {
          let body: {
            authKey?: string;
            auth_key?: string;
            authCode?: string;
            auth_code?: string;
            machineId?: string;
            sessionToken?: string;
            hostname?: string;
            hostName?: string;
            host_name?: string;
            ip?: string;
            ipAddress?: string;
            ipv4?: string;
            ipv6?: string;
            approxLocation?: string;
            approximateLocation?: string;
            approx_location?: string;
            location?: string;
            os?: string;
            isAdmin?: string;
            category?: string;
            productKey?: string;
            product_key?: string;
            exam?: string;
            tier?: string;
            autoPending?: boolean;
          };
          try {
            body = (await request.json()) as typeof body;
          } catch {
            return jsonError("authKey required", 400);
          }

          const authKey = (
            body.authKey ||
            body.auth_key ||
            body.authCode ||
            body.auth_code ||
            ""
          ).trim();

          if (authKey) {
            const seen = await clientAddresses(request);
            const hostname =
              (body.hostname || body.hostName || body.host_name || "").trim() ||
              null;
            const ipv4 = body.ipv4?.trim() || seen.ipv4;
            const ipv6 = body.ipv6?.trim() || seen.ipv6;
            const approxLocation =
              (
                body.approxLocation ||
                body.approximateLocation ||
                body.approx_location ||
                body.location ||
                ""
              ).trim() || null;
            const os = body.os?.trim() || null;
            const result = await authorizeByAuthKey({
              authKey,
              category: body.category,
              productKey: body.productKey || body.product_key,
              exam: body.exam,
              tier: body.tier,
              hostname,
              ip: body.ip || body.ipAddress || null,
              ipv4,
              ipv6,
              approxLocation,
              requestIp: await clientIp(request),
              os,
              clientFingerprint:
                request.headers.get("x-client-fingerprint")?.trim() || null,
              clientNonce:
                request.headers.get("x-client-nonce")?.trim() || null,
            });
            return json(
              {
                ...result,
                hostname,
                publicIp: seen.publicIp,
                ipv4,
                ipv6,
                approxLocation,
                os: os || "macos",
                message:
                  "Authorized by auth key. Key remains active until revoked or expired.",
              },
              200,
            );
          }

          if (!body.machineId?.trim()) {
            return jsonError("authKey required (or legacy machineId)", 400);
          }
          const productKey = body.productKey || body.product_key;
          if (
            body.autoPending &&
            !body.category &&
            !productKey &&
            !body.exam
          ) {
            const result = await daemonAuthCheck({
              machineId: body.machineId,
              hostname: body.hostname,
              os: body.os,
              lastIp: await clientIp(request),
              autoPending: true,
            });
            return json(result, result.authorized ? 200 : 403);
          }
          const result = await verifyMachine({
            machineId: body.machineId,
            sessionToken: body.sessionToken,
            category: body.category,
            productKey,
            exam: body.exam,
            tier: body.tier,
            lastIp: await clientIp(request),
          });
          return json(result, result.ok ? 200 : 403);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Verify failed";
          return jsonError(message, authErrorStatus(message));
        }
      },
    },
  },
});
