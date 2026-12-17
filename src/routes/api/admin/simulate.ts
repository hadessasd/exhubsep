import { createFileRoute } from "@tanstack/react-router";
import {
  attachServiceToken,
  classifyProductKey,
  markSerialConsumed,
  productKeyFromAmount,
  publicSiteOrigin,
  upsertPaidSession,
} from "@/lib/server/stripe-payments";
import {
  createServiceProject,
  resolveDeliveryAssets,
  resolveDeliveryAssetsBothOs,
} from "@/lib/server/delivery";
import {
  clientIp,
  json,
  jsonError,
  requireAdminFromRequest,
  issuePurchaseAuthKey,
  whitelistCategoryFromProductKey,
} from "@/lib/server/whitelist";
import {
  attachSalePayment,
  markSaleDelivered,
  recordAcceptance,
} from "@/lib/server/sale-records";
import { buyerFileUrl } from "@/lib/server/delivery-grant";
import { randomBytes } from "node:crypto";

type SimPreset = {
  amountCents: number;
  productKey: string;
  label: string;
  kind: "software" | "bare_tier" | "proctor_weekly" | "progress";
  billingMode?: "one_time" | "recurring";
};

const PRODUCT_PRESETS: Record<string, SimPreset> = {
  "sat-pro": {
    amountCents: 45000,
    productKey: "sat-pro",
    label: "SAT Pro",
    kind: "software",
    billingMode: "one_time",
  },
  "sat-premium": {
    amountCents: 89000,
    productKey: "sat-premium",
    label: "SAT Premium",
    kind: "software",
    billingMode: "one_time",
  },
  "act-pro": {
    amountCents: 45000,
    productKey: "act-pro",
    label: "ACT Pro",
    kind: "software",
    billingMode: "one_time",
  },
  "gre-pro": {
    amountCents: 45000,
    productKey: "gre-pro",
    label: "GRE Pro",
    kind: "software",
    billingMode: "one_time",
  },
  "gmat-pro": {
    amountCents: 45000,
    productKey: "gmat-pro",
    label: "GMAT Pro",
    kind: "software",
    billingMode: "one_time",
  },
  "proctor-weekly": {
    amountCents: 1799,
    productKey: "proctor-universal-proctor-bypass",
    label: "Universal Proctor Weekly",
    kind: "proctor_weekly",
    billingMode: "recurring",
  },
  standard: {
    amountCents: 19000,
    productKey: "standard",
    label: "Bare Standard (exam pick)",
    kind: "bare_tier",
    billingMode: "one_time",
  },
  pro: {
    amountCents: 45000,
    productKey: "pro",
    label: "Bare Pro (exam pick)",
    kind: "bare_tier",
    billingMode: "one_time",
  },
  premium: {
    amountCents: 89000,
    productKey: "premium",
    label: "Bare Premium (exam pick)",
    kind: "bare_tier",
    billingMode: "one_time",
  },
  research: {
    amountCents: 80000,
    productKey: "research",
    label: "Research paper",
    kind: "progress",
    billingMode: "one_time",
  },
  internship: {
    amountCents: 75000,
    productKey: "internship",
    label: "Internship placement",
    kind: "progress",
    billingMode: "one_time",
  },
};

function mapAssets(assets: Awaited<ReturnType<typeof resolveDeliveryAssets>>) {
  return assets.map((a) => ({
    label: a.label,
    fileUrl: buyerFileUrl(a),
    message: a.message,
    steps: a.steps,
    fileName: a.fileName,
    os: a.os,
  }));
}

export const Route = createFileRoute("/api/admin/simulate")({
  server: {
    handlers: {
      /** List presets for the sim UI */
      GET: async ({ request }) => {
        try {
          await requireAdminFromRequest(request);
          return json({
            presets: Object.entries(PRODUCT_PRESETS).map(([id, p]) => ({
              id,
              ...p,
            })),
          });
        } catch (err) {
          return jsonError(err, 403);
        }
      },

      /**
       * Create a simulated paid Stripe session + linked invoice record (no real charge).
       * Supports:
       * - payment_only: creates paid session + invoice; buyer opens /activate
       * - whitelist: creates paid session + invoice + immediately issues active 48-hex auth code
       * - progress: creates paid session + invoice + service progress link
       */
      POST: async ({ request }) => {
        try {
          await requireAdminFromRequest(request);
          const body = (await request.json()) as {
            product?: string;
            email?: string;
            /** payment_only | whitelist | progress */
            action?: "payment_only" | "whitelist" | "progress";
            os?: "macos" | "windows";
            serial?: string;
            exam?: "sat" | "act" | "gre" | "gmat";
            contactMethod?: string;
            contactValue?: string;
            notes?: string;
            keyName?: string;
          };

          const productId = (body.product || "sat-pro").toLowerCase();
          const preset =
            PRODUCT_PRESETS[productId] ||
            (productId === "proctor" ? PRODUCT_PRESETS["proctor-weekly"] : undefined) ||
            PRODUCT_PRESETS[
              productKeyFromAmount(
                Number(
                  (body as { amountCents?: number }).amountCents || 45000,
                ),
              )
            ] ||
            PRODUCT_PRESETS["sat-pro"]!;

          const sessionId = `cs_sim_${Date.now()}_${randomBytes(4).toString("hex")}`;
          const paymentIntent = `pi_sim_${randomBytes(6).toString("hex")}`;
          const subscriptionId =
            preset.billingMode === "recurring"
              ? `sub_sim_${randomBytes(6).toString("hex")}`
              : null;
          const email = body.email?.trim() || "sim-buyer@examhub.local";
          const action =
            body.action ||
            (preset.kind === "progress" ? "progress" : "whitelist");

          let effectiveProductKey = preset.productKey;
          if (
            preset.kind === "bare_tier" &&
            action === "whitelist" &&
            body.exam
          ) {
            const examChoice = ["sat", "act", "gre", "gmat"].includes(body.exam)
              ? body.exam
              : "sat";
            effectiveProductKey = `${examChoice}-${preset.productKey}`;
          }

          const periodEnd =
            preset.billingMode === "recurring"
              ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
              : null;

          const payment = await upsertPaidSession({
            sessionId,
            paymentIntent,
            subscriptionId,
            subscriptionStatus: subscriptionId ? "active" : null,
            cancelAtPeriodEnd: false,
            currentPeriodEnd: periodEnd,
            billingInterval: subscriptionId ? "week" : null,
            amountCents: preset.amountCents,
            currency: "usd",
            productKey: effectiveProductKey,
            productLabel: `[SIM] ${preset.label}`,
            customerEmail: email,
            meta: {
              simulated: true,
              productPreset: productId,
              billingMode: preset.billingMode || "one_time",
              createdBy: "admin-sim",
            },
          });

          // Create matching simulated sale / invoice record so InvoiceDesk & Admin → Payments work seamlessly
          let invoiceNumber: string | null = null;
          let saleId: string | null = null;
          try {
            const sale = await recordAcceptance({
              productKey: effectiveProductKey,
              productName: preset.label,
              amountCents: preset.amountCents,
              ip: await clientIp(request),
              userAgent: "admin-payment-simulator",
              simulated: true,
            });
            saleId = sale.id;
            invoiceNumber = sale.invoiceNumber;
            await attachSalePayment({
              saleId: sale.id,
              sessionId,
              paymentIntent,
              subscriptionId,
              customerEmail: email,
              amountCents: preset.amountCents,
            });
          } catch {
            /* best-effort invoice linkage */
          }

          const origin = publicSiteOrigin(request);
          const activateUrl = `${origin}/activate?session_id=${encodeURIComponent(sessionId)}`;

          // --- Full whitelist (SAT/ACT/GRE/GMAT/Proctor) ---
          if (action === "whitelist") {
            const os =
              body.os === "windows"
                ? "windows"
                : body.os === "macos"
                  ? "macos"
                  : "macos";
            const cls = classifyProductKey(effectiveProductKey);
            const exam =
              cls.exam ||
              (body.exam && ["sat", "act", "gre", "gmat"].includes(body.exam)
                ? body.exam
                : null);
            const tier =
              cls.tier ||
              (effectiveProductKey.includes("premium")
                ? "premium"
                : effectiveProductKey.includes("pro") &&
                    !effectiveProductKey.includes("proctor")
                  ? "pro"
                  : "standard");
            const category = whitelistCategoryFromProductKey(effectiveProductKey);
            const expiresAt =
              preset.billingMode === "recurring"
                ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
                : null;
            const keyName =
              body.keyName?.trim() ||
              `[SIM] ${category.toUpperCase()}${preset.kind === "proctor_weekly" ? " Weekly" : ` ${tier}`} · auth code`;

            const issued = await issuePurchaseAuthKey({
              productKey: category,
              stripeSessionId: sessionId,
              os,
              keyName,
              note: `Simulated Stripe purchase · ${effectiveProductKey} · ${preset.billingMode || "one_time"}`,
              expiresAt,
              billingMode: preset.billingMode || "one_time",
              stripeSubscriptionId: subscriptionId,
            });

            if (issued.created) {
              try {
                await markSerialConsumed(sessionId);
              } catch {
                /* ignore */
              }
            }

            const [assets, both] = await Promise.all([
              resolveDeliveryAssets({
                productKey: effectiveProductKey,
                exam: cls.kind === "proctor" ? null : exam,
                tier,
                os,
                kind: cls.kind === "proctor" ? "proctor" : cls.kind,
              }),
              resolveDeliveryAssetsBothOs({
                productKey: effectiveProductKey,
                exam: cls.kind === "proctor" ? null : exam,
                tier,
                kind: cls.kind === "proctor" ? "proctor" : cls.kind,
              }),
            ]);

            if (saleId) {
              try {
                await markSaleDelivered({
                  saleId,
                  sessionId,
                  summary: `Simulated purchase delivered. Active 48-hex auth code issued for category ${category}.`,
                });
              } catch {
                /* ignore */
              }
            }

            return json({
              ok: true,
              simulated: true,
              action: "whitelist",
              invoiceNumber,
              payment: {
                sessionId: payment.sessionId,
                productKey: payment.productKey,
                amountCents: payment.amountCents,
                email: payment.customerEmail,
                subscriptionId: payment.subscriptionId,
              },
              activateUrl,
              machine: {
                id: issued.row.id,
                keyName: issued.row.keyName,
                status: issued.row.status,
                os: issued.row.os || os,
                productKey: category,
                expiresAt: issued.row.expiresAt,
                billingMode: preset.billingMode || "one_time",
                source: issued.row.source || "stripe",
              },
              authCode: issued.authCode,
              delivery: mapAssets(assets),
              deliveryByOs: {
                macos: mapAssets(both.macos),
                windows: mapAssets(both.windows),
              },
              hint:
                "Auth code is active immediately. Click 'Test Verify Key' below or paste it directly into HiddenMac.",
            });
          }

          if (action === "progress") {
            const kind =
              preset.productKey === "internship" ? "internship" : "research";
            const project = await createServiceProject({
              kind,
              stripeSessionId: sessionId,
              contactMethod: body.contactMethod?.trim() || "email",
              contactValue: body.contactValue?.trim() || email,
              title: `[SIM] ${kind} · ${email}`,
              notes: body.notes?.trim() || "Admin simulation",
            });
            await attachServiceToken(sessionId, project.publicToken);
            const progressUrl = `${origin}/progress/${project.publicToken}`;
            if (saleId) {
              try {
                await markSaleDelivered({
                  saleId,
                  sessionId,
                  summary: `Simulated ${kind} progress portal created (${project.publicToken}).`,
                });
              } catch {
                /* ignore */
              }
            }
            return json({
              ok: true,
              simulated: true,
              action: "progress",
              invoiceNumber,
              payment: {
                sessionId: payment.sessionId,
                productKey: payment.productKey,
                amountCents: payment.amountCents,
                email: payment.customerEmail,
              },
              activateUrl,
              project: {
                id: project.id,
                token: project.publicToken,
                kind: project.kind,
                progress: project.progress,
                status: project.status,
              },
              progressUrl,
            });
          }

          // --- Payment only: open /activate as buyer would after Stripe ---
          return json({
            ok: true,
            simulated: true,
            action: "payment_only",
            invoiceNumber,
            payment: {
              sessionId: payment.sessionId,
              productKey: payment.productKey,
              amountCents: payment.amountCents,
              email: payment.customerEmail,
              subscriptionId: payment.subscriptionId,
            },
            activateUrl,
            hint:
              "Open Activate as a buyer. Simulated sessions now verify cleanly without Stripe API — software purchases auto-issue an auth code, bare tiers prompt for exam choice, and research/internship prompt for contact.",
          });
        } catch (err) {
          return jsonError(err, 400);
        }
      },
    },
  },
});
