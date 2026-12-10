import { createFileRoute } from "@tanstack/react-router";
import {
  authErrorStatus,
  authorizeByAuthKey,
  clientAddresses,
  clientIp,
  json,
  jsonError,
  maskAuthKey,
} from "@/lib/server/whitelist";

/**
 * macOS / client authorize by auth key (no serial required).
 * POST /api/whitelist/activate
 *
 * Body (JSON):
 * {
 *   "authKey": "<code from /activate or admin>",
 *   "category": "sat",           // optional; HiddenMac sends "sat"
 *   "hostname": "...",           // optional metadata
 *   "os": "macos",               // optional metadata
 *   "ipv4": "...",               // optional
 *   "ipv6": "...",               // optional
 *   "ip": "...",                 // optional
 *   "approxLocation": "..."      // optional
 * }
 *
 * Auth key stays valid until revoke / expiry (not burned).
 * Same authorization as POST /api/whitelist/verify with authKey.
 */
export const Route = createFileRoute("/api/whitelist/activate")({
  server: {
    handlers: {
      OPTIONS: async () => json({ ok: true }),
      POST: async ({ request }) => {
        try {
          let body: Record<string, unknown>;
          try {
            body = (await request.json()) as Record<string, unknown>;
          } catch {
            return jsonError("authKey required", 400);
          }

          const authKey = String(
            body.authKey ??
              body.auth_key ??
              body.authCode ??
              body.auth_code ??
              body.sessionToken ??
              body.session_token ??
              "",
          ).trim();
          const hostname = String(
            body.hostname ?? body.hostName ?? body.host_name ?? "",
          ).trim();
          const ip = String(
            body.ip ?? body.ipAddress ?? body.ip_address ?? "",
          ).trim();
          const approxLocation = String(
            body.approxLocation ??
              body.approximateLocation ??
              body.approx_location ??
              body.location ??
              "",
          ).trim();
          const os = String(body.os ?? "").trim() || null;
          const ipv4 = String(body.ipv4 ?? body.ipV4 ?? "").trim() || null;
          const ipv6 = String(body.ipv6 ?? body.ipV6 ?? "").trim() || null;
          const category = String(body.category ?? "").trim() || null;
          const productKey =
            String(body.productKey ?? body.product_key ?? "").trim() || null;

          const fingerprint =
            request.headers.get("x-client-fingerprint")?.trim() || null;
          const nonce = request.headers.get("x-client-nonce")?.trim() || null;

          if (!authKey) {
            return jsonError("authKey required", 400);
          }

          const requestIp = await clientIp(request);
          const seen = await clientAddresses(request);
          console.info(
            "[whitelist/activate] authorize",
            maskAuthKey(authKey),
            "ip=",
            requestIp || ip || "n/a",
          );

          const result = await authorizeByAuthKey({
            authKey,
            category,
            productKey,
            hostname: hostname || null,
            ip: ip || null,
            approxLocation: approxLocation || null,
            requestIp: requestIp || null,
            os,
            ipv4: ipv4 || seen.ipv4,
            ipv6: ipv6 || seen.ipv6,
            clientFingerprint: fingerprint,
            clientNonce: nonce,
          });

          return json({
            ok: true,
            authorized: true,
            status: "active",
            keyId: result.keyId,
            productKey: result.productKey,
            category: result.category,
            keyName: result.keyName,
            expiresAt: result.expiresAt,
            hostname: hostname || null,
            publicIp: seen.publicIp,
            ipv4: ipv4 || seen.ipv4,
            ipv6: ipv6 || seen.ipv6,
            approxLocation: approxLocation || null,
            os: os || "macos",
            message:
              "Authorized by auth key. Key remains active until revoked or expired.",
          });
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Authorize failed";
          return jsonError(message, authErrorStatus(message));
        }
      },
    },
  },
});
