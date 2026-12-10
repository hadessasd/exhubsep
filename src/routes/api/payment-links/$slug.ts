import { createFileRoute } from "@tanstack/react-router";
import {
  getProductBilling,
  listPublicCatalogSettings,
  resolvePaymentLinkForProduct,
} from "@/lib/server/payment-links";
import { getProductBySlug } from "@/lib/data/catalog";
import { withStripeClientReference } from "@/lib/data/stripe";
import { getCatalogPackage, listCatalogSections } from "@/lib/server/catalog-sections";
import {
  confirmInvoiceEmail,
  getSale,
  getSaleBySession,
  recordAcceptance,
  renderInvoiceHtml,
  sendInvoiceOtp,
} from "@/lib/server/sale-records";
import { clientIp, json, jsonError } from "@/lib/server/whitelist";

export const Route = createFileRoute("/api/payment-links/$slug")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          if (params.slug === "invoice") {
            const saleId = new URL(request.url).searchParams.get("sale")?.trim();
            if (!saleId) return jsonError("sale required", 400);
            const sale = await getSale(saleId);
            if (!sale) return jsonError("Invoice not found", 404);
            return new Response(renderInvoiceHtml(sale, "customer"), {
              headers: { "content-type": "text/html; charset=utf-8" },
            });
          }
          if (params.slug === "sale") {
            const sessionId = new URL(request.url).searchParams.get("session_id")?.trim();
            if (!sessionId) return jsonError("session_id required", 400);
            const sale = await getSaleBySession(sessionId);
            if (!sale) return json({ sale: null });
            return json({
              sale: {
                id: sale.id,
                invoiceNumber: sale.invoiceNumber,
                acceptedAt: sale.acceptedAt,
                paidAt: sale.paidAt,
                deliveredAt: sale.deliveredAt,
                status: sale.status,
                productName: sale.productName,
                amountCents: sale.amountCents,
                currency: sale.currency,
                customerEmail: sale.customerEmail,
                emailVerifiedAt: sale.emailVerifiedAt,
              },
            });
          }
          if (params.slug === "catalog") {
            const [items, sections] = await Promise.all([
              listPublicCatalogSettings(),
              listCatalogSections({ visibleOnly: true }),
            ]);
            return json({
              items,
              sections: sections.map((s) => ({
                id: s.id,
                title: s.title,
                subtitle: s.subtitle,
                eyebrow: s.eyebrow,
                packages: s.packages.map((p) => ({
                  id: p.id,
                  sectionId: p.sectionId,
                  name: p.name,
                  tier: p.tier,
                  priceUsd: p.priceUsd,
                  shortDescription: p.shortDescription,
                  longDescription: p.longDescription,
                  features: p.features,
                  billingMode: p.billingMode,
                  billingInterval: p.billingInterval,
                  configured: Boolean(p.paymentLinkUrl),
                })),
              })),
            });
          }
          const product = getProductBySlug(params.slug);
          if (product) {
            const [resolved, billing] = await Promise.all([
              resolvePaymentLinkForProduct(product.id),
              getProductBilling(product.id),
            ]);
            return json({
              productKey: product.id,
              url: resolved.url,
              checkoutUrl: resolved.checkoutUrl,
              source: resolved.source,
              configured: Boolean(resolved.url),
              stripeBuyButtonId: product.stripeBuyButtonId ?? null,
              billingMode: billing.billingMode,
              billingInterval: billing.billingInterval,
            });
          }
          const custom = await getCatalogPackage(params.slug);
          if (!custom) return jsonError("Product not found", 404);
          const checkoutUrl = custom.paymentLinkUrl
            ? withStripeClientReference(custom.paymentLinkUrl, custom.id)
            : "";
          return json({
            productKey: custom.id,
            url: custom.paymentLinkUrl,
            checkoutUrl,
            source: custom.paymentLinkUrl ? "admin" : "empty",
            configured: Boolean(custom.paymentLinkUrl),
            stripeBuyButtonId: null,
            billingMode: custom.billingMode,
            billingInterval: custom.billingInterval,
          });
        } catch (err) {
          return jsonError(err, 400);
        }
      },
      POST: async ({ params, request }) => {
        try {
          const body = (await request.json()) as {
            accepted?: boolean;
            productKey?: string;
            productName?: string;
            amountCents?: number;
            saleId?: string;
            email?: string;
            code?: string;
          };
          if (params.slug === "agree") {
            if (body.accepted !== true) return jsonError("Accept the terms to continue", 400);
            const sale = await recordAcceptance({
              productKey: body.productKey || "",
              productName: body.productName || "",
              amountCents: body.amountCents || 0,
              ip: await clientIp(request),
              userAgent: request.headers.get("user-agent"),
            });
            return json({
              saleId: sale.id,
              invoiceNumber: sale.invoiceNumber,
              acceptedAt: sale.acceptedAt,
            });
          }
          if (params.slug === "invoice-otp") {
            if (!body.saleId || !body.email) return jsonError("Email required", 400);
            if (body.code) {
              await confirmInvoiceEmail(body.saleId, body.email, body.code);
              return json({ ok: true, sent: "invoice" });
            }
            await sendInvoiceOtp(body.saleId, body.email);
            return json({ ok: true, sent: "code" });
          }
          return jsonError("Not found", 404);
        } catch (err) {
          return jsonError(err, 400);
        }
      },
    },
  },
});