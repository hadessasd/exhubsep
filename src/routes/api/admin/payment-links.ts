import { createFileRoute } from "@tanstack/react-router";
import {
  listPaymentLinks,
  upsertPaymentLink,
} from "@/lib/server/payment-links";
import {
  deleteCatalogPackage,
  deleteCatalogSection,
  listCatalogSections,
  saveCatalogPackage,
  saveCatalogSection,
} from "@/lib/server/catalog-sections";
import {
  classifyProductKey,
  listStripePurchases,
  publicSiteOrigin,
  upsertPaidSession,
} from "@/lib/server/stripe-payments";
import {
  HIDDENMAC_DRIVE_URL,
  createServiceProject,
} from "@/lib/server/delivery";
import {
  getSale,
  listSales,
  recordAcceptance,
  attachSalePayment,
  markSaleDelivered,
  renderInvoiceHtml,
} from "@/lib/server/sale-records";
import {
  clientIp,
  issuePurchaseAuthKey,
  json,
  jsonError,
  requireAdminFromRequest,
  whitelistCategoryFromProductKey,
} from "@/lib/server/whitelist";

export const Route = createFileRoute("/api/admin/payment-links")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireAdminFromRequest(request);
          const url = new URL(request.url);
          if (url.searchParams.get("evidence")) {
            const sale = await getSale(url.searchParams.get("evidence") || "");
            if (!sale) return jsonError("Record not found", 404);
            return new Response(renderInvoiceHtml(sale, "evidence"), {
              headers: {
                "content-type": "text/html; charset=utf-8",
                "content-disposition": `attachment; filename="${sale.invoiceNumber}-evidence.html"`,
              },
            });
          }
          if (url.searchParams.get("sales") === "1") {
            const q = url.searchParams.get("q")?.trim() || "";
            const sales = await listSales(q, 300);
            return json({
              sales: sales.map((s) => ({
                ...s,
                termsText: undefined,
              })),
            });
          }
          if (url.searchParams.get("payments") === "1") {
            const q = url.searchParams.get("q")?.trim().toLowerCase() || "";
            const purchases = await listStripePurchases(400);
            const filtered = q
              ? purchases.filter((p) =>
                  [
                    p.stripeRef,
                    p.sessionId,
                    p.paymentIntent,
                    p.chargeId,
                    p.invoiceId,
                    p.subscriptionId,
                    p.customerId,
                    p.customerEmail,
                    p.productKey,
                    p.productLabel,
                    p.status,
                    p.kind,
                  ]
                    .join(" ")
                    .toLowerCase()
                    .includes(q),
                )
              : purchases;
            return json({ purchases: filtered });
          }
          const [links, sections] = await Promise.all([
            listPaymentLinks(),
            listCatalogSections(),
          ]);
          return json({ links, sections });
        } catch (err) {
          return jsonError(err, 403);
        }
      },
      POST: async ({ request }) => {
        try {
          await requireAdminFromRequest(request);
          const body = (await request.json()) as {
            action?: string;
            productKey?: string;
            label?: string | null;
            examFamily?: string | null;
            tier?: string | null;
            paymentLinkUrl?: string;
            buyButtonId?: string | null;
            notes?: string | null;
            billingMode?: "one_time" | "recurring" | null;
            billingInterval?: "week" | "month" | "year" | null;
            shortDescription?: string | null;
            longDescription?: string | null;
            featuresText?: string | null;
            section?: {
              id?: string | null;
              title?: string;
              subtitle?: string | null;
              eyebrow?: string | null;
              visible?: boolean;
            };
            sectionId?: string;
            package?: {
              id?: string | null;
              sectionId?: string;
              name?: string;
              tier?: string | null;
              priceUsd?: number | null;
              shortDescription?: string | null;
              longDescription?: string | null;
              featuresText?: string | null;
              billingMode?: "one_time" | "recurring" | null;
              billingInterval?: "week" | "month" | "year" | null;
              paymentLinkUrl?: string | null;
              visible?: boolean;
            };
            packageId?: string;
          };

          if (body.action === "simulate-sale") {
            const sim = body as {
              productKey?: string;
              productName?: string;
              amountCents?: number;
              email?: string;
              deliver?: boolean;
            };
            const pk = (sim.productKey || "sat-pro").trim().toLowerCase();
            const pname = (sim.productName || pk || "Test package").trim();
            const cents = Math.max(0, Math.round(Number(sim.amountCents) || 0));
            const customerEmail = sim.email?.trim() || "sim-buyer@examhub.local";

            const sale = await recordAcceptance({
              productKey: pk,
              productName: pname,
              amountCents: cents,
              ip: await clientIp(request),
              userAgent: "admin-payment-simulator",
              simulated: true,
            });
            const sessionId = `cs_sim_${sale.id.slice(5, 17)}`;
            const paymentIntent = `pi_sim_${sale.id.slice(5, 17)}`;

            const isSimRecurring = pk.includes("proctor");
            const simSubId = isSimRecurring
              ? `sub_sim_${sale.id.slice(5, 17)}`
              : null;
            const simPeriodEnd = isSimRecurring
              ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
              : null;

            await upsertPaidSession({
              sessionId,
              paymentIntent,
              subscriptionId: simSubId,
              subscriptionStatus: simSubId ? "active" : null,
              cancelAtPeriodEnd: false,
              currentPeriodEnd: simPeriodEnd,
              billingInterval: simSubId ? "week" : null,
              amountCents: cents,
              currency: "usd",
              productKey: pk,
              productLabel: `[SIM] ${pname}`,
              customerEmail,
              meta: { simulated: true, saleId: sale.id },
            });

            await attachSalePayment({
              saleId: sale.id,
              sessionId,
              paymentIntent,
              subscriptionId: simSubId,
              customerEmail,
              amountCents: cents,
            });

            let authCode: string | null = null;
            let issuedKeyId: string | null = null;
            let trackingToken: string | null = null;
            const cls = classifyProductKey(pk);
            if (sim.deliver !== false && cls.flow !== "progress") {
              try {
                const category = whitelistCategoryFromProductKey(pk);
                const issued = await issuePurchaseAuthKey({
                  productKey: category,
                  stripeSessionId: sessionId,
                  keyName: `[SIM] ${pname} · auth code`,
                  note: `Simulated payment from Payments tab (${sale.invoiceNumber})`,
                  billingMode: isSimRecurring ? "recurring" : "one_time",
                  expiresAt: simPeriodEnd,
                  stripeSubscriptionId: simSubId,
                });
                authCode = issued.authCode;
                issuedKeyId = issued.row.id;
              } catch {
                /* best-effort */
              }
            } else if (sim.deliver !== false && cls.flow === "progress") {
              try {
                const proj = await createServiceProject({
                  kind: cls.kind === "internship" ? "internship" : "research",
                  stripeSessionId: sessionId,
                  contactMethod: "email",
                  contactValue: customerEmail,
                  title: `[SIM] ${pname} · ${customerEmail}`,
                });
                trackingToken = proj.publicToken;
              } catch {
                /* best-effort */
              }
            }

            if (sim.deliver !== false) {
              await markSaleDelivered({
                saleId: sale.id,
                sessionId,
                summary: authCode
                  ? "Simulated delivery. Active auth code issued and HiddenMac download ready. Not a live Stripe charge."
                  : trackingToken
                    ? "Simulated delivery. Live tracking portal issued. Not a live Stripe charge."
                    : "Simulated delivery recorded. Not a live Stripe charge.",
                deliveredUrl:
                  cls.flow === "progress"
                    ? trackingToken
                      ? `/progress/${trackingToken}`
                      : null
                    : HIDDENMAC_DRIVE_URL,
                issuedKeyId,
                trackingToken,
              });
            }
            const activateUrl = `${publicSiteOrigin(request)}/activate?session_id=${encodeURIComponent(sessionId)}`;
            return json({
              ok: true,
              saleId: sale.id,
              invoiceNumber: sale.invoiceNumber,
              sessionId,
              authCode,
              activateUrl,
              simulated: true,
            });
          }

          if (body.action === "save-section") {
            const section = await saveCatalogSection({
              id: body.section?.id,
              title: body.section?.title || "",
              subtitle: body.section?.subtitle,
              eyebrow: body.section?.eyebrow,
              visible: body.section?.visible,
            });
            return json({ section });
          }
          if (body.action === "delete-section") {
            if (!body.sectionId?.trim()) return jsonError("sectionId required", 400);
            await deleteCatalogSection(body.sectionId);
            return json({ ok: true });
          }
          if (body.action === "save-package") {
            const pkg = body.package;
            const saved = await saveCatalogPackage({
              id: pkg?.id,
              sectionId: pkg?.sectionId || body.sectionId || "",
              name: pkg?.name || "",
              tier: pkg?.tier,
              priceUsd: pkg?.priceUsd,
              shortDescription: pkg?.shortDescription,
              longDescription: pkg?.longDescription,
              featuresText: pkg?.featuresText,
              billingMode: pkg?.billingMode,
              billingInterval: pkg?.billingInterval,
              paymentLinkUrl: pkg?.paymentLinkUrl,
              visible: pkg?.visible,
            });
            return json({ package: saved });
          }
          if (body.action === "delete-package") {
            if (!body.packageId?.trim()) return jsonError("packageId required", 400);
            await deleteCatalogPackage(body.packageId);
            return json({ ok: true });
          }

          if (!body.productKey?.trim()) {
            return jsonError("productKey required", 400);
          }
          const link = await upsertPaymentLink({
            productKey: body.productKey,
            label: body.label,
            examFamily: body.examFamily,
            tier: body.tier,
            paymentLinkUrl: body.paymentLinkUrl ?? "",
            buyButtonId: body.buyButtonId,
            notes: body.notes,
            billingMode: body.billingMode,
            billingInterval: body.billingInterval,
            shortDescription: body.shortDescription,
            longDescription: body.longDescription,
            featuresText: body.featuresText,
          });
          return json(link);
        } catch (err) {
          return jsonError(err, 400);
        }
      },
    },
  },
});
