/**
 * Server functions used by the UI. Every handler resolves identity on the
 * server (authMiddleware → Better Auth session); admin handlers additionally
 * call requireFnAdmin. Server-only modules are imported lazily inside handlers
 * so nothing server-side ships in the client bundle.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware, optionalBearerMiddleware } from "@/lib/auth/middleware";
import { TIERS } from "@/lib/core/payments";

const tierSchema = z.enum(TIERS);

/** Re-throw only safe messages; log everything else server-side. */
async function safe<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const { HttpError } = await import("./http");
    if (err instanceof HttpError) throw new Error(err.message);
    if (err instanceof Error && (err.name === "UnauthorizedError" || err.name === "CrossSiteRequestError")) {
      throw err;
    }
    console.error("[examhub fn]", err);
    throw new Error("Something went wrong — please try again");
  }
}

async function ipKey(): Promise<string> {
  const { getRequest } = await import("@tanstack/react-start/server");
  const { clientIp } = await import("./http");
  const req = getRequest();
  return req ? clientIp(req) : "unknown";
}

async function adminIp(): Promise<string | null> {
  const ip = await ipKey();
  return ip === "unknown" ? null : ip;
}

// ── public ────────────────────────────────────────────────────────────────

export const getPublicCatalog = createServerFn({ method: "GET" }).handler(() =>
  safe(async () => {
    const { listPublicPackages } = await import("./packages");
    return listPublicPackages();
  }),
);

export const getHomeData = createServerFn({ method: "GET" }).handler(() =>
  safe(async () => {
    const { getShowcases } = await import("./showcase");
    const { listPublicReviews } = await import("./reviews");
    const { listPublicPackages } = await import("./packages");
    const [videos, reviews, packages] = await Promise.all([
      getShowcases(),
      listPublicReviews(),
      listPublicPackages(),
    ]);
    return { videos, showcase: videos.top, reviews, packages };
  }),
);

export const getSessionInfo = createServerFn({ method: "GET" })
  .middleware([optionalBearerMiddleware])
  .handler(({ context }) =>
    safe(async () => {
      const { getFnUser, isAdminEmail } = await import("./guard");
      const u = await getFnUser(context?.bearerToken);
      return { signedIn: !!u, isAdmin: !!u && isAdminEmail(u.email) };
    }),
  );

/** Success page: what did this checkout buy? (rate-limited, no personal data) */
export const getCheckoutStatus = createServerFn({ method: "GET" })
  .validator(z.object({ sessionId: z.string().max(260) }))
  .handler(({ data }) =>
    safe(async () => {
      const { isCheckoutSessionId } = await import("@/lib/core/payments");
      const { rateLimit, HttpError } = await import("./http");
      rateLimit("checkout-status", await ipKey(), 30);
      if (!isCheckoutSessionId(data.sessionId)) throw new HttpError(400, "Invalid checkout reference");
      const { getOrderBySession, verifySessionWithStripe } = await import("./orders");
      let order = await getOrderBySession(data.sessionId);
      if (!order || order.status === "pending") order = await verifySessionWithStripe(data.sessionId);
      if (!order) return { found: false as const };
      return { found: true as const, tier: order.tier, status: order.status, linked: !!order.userId };
    }),
  );

// ── signed-in buyer ───────────────────────────────────────────────────────

export const claimCheckout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ sessionId: z.string().max(260) }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { isCheckoutSessionId } = await import("@/lib/core/payments");
      const { rateLimit, HttpError } = await import("./http");
      const { requireFnUser } = await import("./guard");
      const user = await requireFnUser(context.bearerToken);
      rateLimit("claim", user.id, 10);
      if (!isCheckoutSessionId(data.sessionId)) throw new HttpError(400, "Invalid checkout reference");
      const { claimOrderBySession } = await import("./orders");
      const order = await claimOrderBySession(data.sessionId, user.id);
      return { tier: order.tier, status: order.status };
    }),
  );

export const getMyDashboard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(({ context }) =>
    safe(async () => {
      const { requireFnUser, isAdminEmail } = await import("./guard");
      const user = await requireFnUser(context.bearerToken);
      const { linkOrdersByVerifiedEmail, listOrdersForUser, paidTiersForUser } = await import("./orders");
      await linkOrdersByVerifiedEmail(user);
      const [orders, tiers] = await Promise.all([listOrdersForUser(user.id), paidTiersForUser(user.id)]);
      const { getDeliveries } = await import("./delivery");
      const { getMyReview } = await import("./reviews");
      const { listPublicPackages } = await import("./packages");
      const [deliveries, review, packages] = await Promise.all([
        getDeliveries(tiers),
        getMyReview(user.id),
        listPublicPackages(),
      ]);
      const { signFileToken } = await import("@/lib/core/file-token");
      const { fileTokenSecret } = await import("./secrets");
      const secret = fileTokenSecret();
      const signed = deliveries.map((d) => ({
        ...d,
        files: d.files.map((f) => ({
          ...f,
          downloadUrl: secret
            ? `/api/delivery/file/${f.id}?t=${signFileToken({ fileId: f.id, userId: user.id }, secret)}`
            : `/api/delivery/file/${f.id}`,
        })),
      }));
      return {
        email: user.email,
        isAdmin: isAdminEmail(user.email),
        orders: orders.map((o) => ({
          id: o.id,
          tier: o.tier,
          status: o.status,
          source: o.source,
          amountCents: o.amountCents,
          currency: o.currency,
          paidAt: o.paidAt,
          createdAt: o.createdAt,
        })),
        deliveries: signed,
        packages,
        review,
      };
    }),
  );

export const submitReview = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      rating: z.number().int().min(1).max(5),
      displayName: z.string().trim().min(2).max(40),
      body: z.string().trim().min(20).max(1200),
    }),
  )
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnUser } = await import("./guard");
      const { rateLimit } = await import("./http");
      const { cleanText } = await import("@/lib/core/validate");
      const user = await requireFnUser(context.bearerToken);
      rateLimit("review", user.id, 5, 10 * 60_000);
      const { upsertMyReview } = await import("./reviews");
      return upsertMyReview({
        userId: user.id,
        rating: data.rating,
        displayName: cleanText(data.displayName, 40),
        body: cleanText(data.body, 1200),
      });
    }),
  );

// ── admin ─────────────────────────────────────────────────────────────────

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(({ context }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      await requireFnAdmin(context.bearerToken);
      const { adminStats } = await import("./orders");
      const { dbSource } = await import("@/lib/db");
      return {
        stats: await adminStats(),
        persistentDb: dbSource !== "pglite",
        stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
        stripeApiConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
      };
    }),
  );

export const adminListOrdersFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ q: z.string().max(120).optional(), status: z.string().max(20).optional() }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      await requireFnAdmin(context.bearerToken);
      const { adminListOrders } = await import("./orders");
      return adminListOrders({ q: data.q?.trim() || undefined, status: data.status || undefined });
    }),
  );

export const adminCreateOrderFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ email: z.string().trim().email().max(254), tier: tierSchema, note: z.string().max(500) }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { adminCreateOrder } = await import("./orders");
      const { audit } = await import("./audit");
      const order = await adminCreateOrder(data);
      await audit(admin, "order.create", order.id, { email: data.email, tier: data.tier }, await adminIp());
      return order;
    }),
  );

export const adminUpdateOrderFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      id: z.string().regex(/^ord_[a-f0-9]{20}$/),
      status: z.enum(["pending", "paid", "needs_review", "refunded", "revoked", "failed"]).optional(),
      tier: tierSchema.optional(),
      linkEmail: z.union([z.literal(""), z.string().trim().email().max(254)]).optional(),
      note: z.string().max(500).optional(),
    }),
  )
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { adminUpdateOrder } = await import("./orders");
      const { audit } = await import("./audit");
      const { before, after } = await adminUpdateOrder(data);
      await audit(
        admin,
        "order.update",
        data.id,
        {
          from: { status: before.status, tier: before.tier, user: before.userEmail },
          to: { status: after.status, tier: after.tier, user: after.userEmail },
        },
        await adminIp(),
      );
      return after;
    }),
  );

export const adminGetDeliveries = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(({ context }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      await requireFnAdmin(context.bearerToken);
      const { getDeliveries } = await import("./delivery");
      return getDeliveries();
    }),
  );

export const adminSaveDelivery = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      tier: tierSchema,
      welcomeText: z.string().max(5000),
      setupInstructions: z.string().max(10000),
      resources: z.array(z.unknown()).max(50),
    }),
  )
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { saveDelivery, sanitizeResources } = await import("./delivery");
      const { cleanText } = await import("@/lib/core/validate");
      const { audit } = await import("./audit");
      const resources = sanitizeResources(data.resources);
      await saveDelivery({
        tier: data.tier,
        welcomeText: cleanText(data.welcomeText, 5000),
        setupInstructions: cleanText(data.setupInstructions, 10000),
        resources,
        updatedBy: admin.email ?? admin.id,
      });
      await audit(admin, "delivery.save", data.tier, { resources: resources.length }, await adminIp());
      return { ok: true };
    }),
  );

export const adminDeleteDeliveryFile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().max(40) }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { deleteDeliveryFile } = await import("./delivery");
      const { audit } = await import("./audit");
      const meta = await deleteDeliveryFile(data.id);
      if (meta) await audit(admin, "delivery.file.delete", meta.tier, { file: meta.fileName }, await adminIp());
      return { ok: !!meta };
    }),
  );

export const adminGetShowcase = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(({ context }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      await requireFnAdmin(context.bearerToken);
      const { getShowcases } = await import("./showcase");
      return getShowcases();
    }),
  );

export const adminSaveShowcaseMeta = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      slot: z.enum(["top", "bottom"]),
      heading: z.string().max(120).optional(),
      label: z.string().max(140),
      externalUrl: z.string().max(2000),
    }),
  )
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { safeHttpUrl, cleanText } = await import("@/lib/core/validate");
      const { HttpError } = await import("./http");
      const url = data.externalUrl.trim() ? safeHttpUrl(data.externalUrl) : null;
      if (data.externalUrl.trim() && !url) throw new HttpError(400, "Enter a full https:// video link");
      const { saveShowcaseMeta } = await import("./showcase");
      const { audit } = await import("./audit");
      await saveShowcaseMeta(data.slot, {
        heading: data.heading ? cleanText(data.heading, 120) : null,
        label: cleanText(data.label, 140) || null,
        externalUrl: url,
      });
      await audit(admin, "showcase.meta", data.slot, { url }, await adminIp());
      return { ok: true };
    }),
  );

export const adminClearShowcaseFile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ slot: z.enum(["top", "bottom"]) }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { clearShowcaseFile } = await import("./showcase");
      const { audit } = await import("./audit");
      await clearShowcaseFile(data.slot);
      await audit(admin, "showcase.file.clear", data.slot, undefined, await adminIp());
      return { ok: true };
    }),
  );

export const adminSetPackageActiveFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ tier: tierSchema, active: z.boolean() }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { setPackageActive } = await import("./packages");
      const { audit } = await import("./audit");
      const pkg = await setPackageActive(data.tier, data.active, admin.email ?? admin.id);
      await audit(admin, data.active ? "package.restore" : "package.hide", pkg.tier, { active: pkg.active }, await adminIp());
      return pkg;
    }),
  );

export const adminListReviewsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(({ context }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      await requireFnAdmin(context.bearerToken);
      const { adminListReviews } = await import("./reviews");
      return adminListReviews();
    }),
  );

export const adminModerateReview = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({ id: z.string().regex(/^rv_[a-f0-9]{20}$/), action: z.enum(["approved", "hidden", "pending", "delete"]) }),
  )
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { adminSetReviewStatus, adminDeleteReview } = await import("./reviews");
      const { audit } = await import("./audit");
      if (data.action === "delete") await adminDeleteReview(data.id);
      else await adminSetReviewStatus(data.id, data.action);
      await audit(admin, `review.${data.action}`, data.id, undefined, await adminIp());
      return { ok: true };
    }),
  );

export const adminAuditLog = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(({ context }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      await requireFnAdmin(context.bearerToken);
      const { listAudit } = await import("./audit");
      return listAudit(150);
    }),
  );

export const adminGetPackages = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(({ context }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      await requireFnAdmin(context.bearerToken);
      const { listAdminPackages } = await import("./packages");
      return listAdminPackages();
    }),
  );

export const adminSavePackageFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.unknown())
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { savePackage } = await import("./packages");
      const { audit } = await import("./audit");
      const pkg = await savePackage(data, admin.email ?? admin.id);
      await audit(admin, "package.save", pkg.tier, { priceCents: pkg.priceCents, name: pkg.name }, await adminIp());
      return pkg;
    }),
  );

export const adminListAccessCodesFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ q: z.string().max(120).optional(), status: z.string().max(20).optional(), tier: z.string().max(20).optional() }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      await requireFnAdmin(context.bearerToken);
      const { listAccessCodes } = await import("./access-codes");
      return listAccessCodes(data);
    }),
  );

export const adminGenerateAccessCodesFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ tier: tierSchema, count: z.number().int().min(1).max(200) }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { rateLimit } = await import("./http");
      rateLimit("admin-codes-gen-fn", admin.id, 10, 10 * 60_000);
      const { generateBatch } = await import("./access-codes");
      const { audit } = await import("./audit");
      const result = await generateBatch(data.tier, data.count, admin.email ?? admin.id);
      await audit(admin, "access-code.generate", data.tier, { count: result.codes.length, batchId: result.batchId }, await adminIp());
      return result;
    }),
  );

export const adminRevokeAccessCodeFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().regex(/^ac_[a-f0-9]{20}$/) }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnAdmin } = await import("./guard");
      const admin = await requireFnAdmin(context.bearerToken);
      const { revokeAccessCode } = await import("./access-codes");
      const { audit } = await import("./audit");
      const row = await revokeAccessCode(data.id, admin.email ?? admin.id);
      if (row) await audit(admin, "access-code.revoke", row.id, { tier: row.tier, mask: row.mask }, await adminIp());
      return row;
    }),
  );

export const redeemAccessCodeFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ code: z.string().min(1).max(40) }))
  .handler(({ context, data }) =>
    safe(async () => {
      const { requireFnUser } = await import("./guard");
      const { rateLimit } = await import("./http");
      const user = await requireFnUser(context.bearerToken);
      rateLimit("redeem-fn", user.id, 5, 10 * 60_000);
      const { redeemAccessCode } = await import("./access-codes");
      return redeemAccessCode(data.code, { id: user.id, email: user.email });
    }),
  );
