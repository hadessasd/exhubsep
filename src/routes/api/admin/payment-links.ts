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
import { listStripePurchases } from "@/lib/server/stripe-payments";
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
  json,
  jsonError,
  requireAdminFromRequest,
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
            const sale = await recordAcceptance({
              productKey: sim.productKey || "sat-pro",
              productName: sim.productName || sim.productKey || "Test package",
              amountCents: sim.amountCents || 0,
              ip: await clientIp(request),
              userAgent: "admin-payment-simulator",
              simulated: true,
            });
            const sessionId = `cs_sim_${sale.id.slice(5, 17)}`;
            await attachSalePayment({
              saleId: sale.id,
              sessionId,
              paymentIntent: `pi_sim_${sale.id.slice(5, 17)}`,
              customerEmail: sim.email || null,
              amountCents: sim.amountCents || sale.amountCents,
            });
            if (sim.deliver !== false) {
              await markSaleDelivered({
                saleId: sale.id,
                summary:
                  "Simulated delivery. Auth code issued and download made available in the test record. Not a live Stripe charge.",
              });
            }
            return json({ ok: true, saleId: sale.id, sessionId, simulated: true });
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
