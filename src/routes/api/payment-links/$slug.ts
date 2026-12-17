import { createFileRoute } from "@tanstack/react-router";
import {
  getProductBilling,
  listPublicCatalogSettings,
  resolvePaymentLinkForProduct,
} from "@/lib/server/payment-links";
import {
  INTERNSHIP_EXTRAS,
  INTERNSHIP_FLAT_USD,
  PROCTOR_WEEKLY_ID,
  PROCTOR_WEEKLY_PRICE,
  RESEARCH_BASE_USD,
  RESEARCH_OPTIONS,
  getProductBySlug,
} from "@/lib/data/catalog";
import { encodeStripeClientRef, withStripeClientReference } from "@/lib/data/stripe";
import { getCatalogPackage, listCatalogSections } from "@/lib/server/catalog-sections";
import {
  confirmInvoiceEmail,
  getSale,
  getSaleBySession,
  isSalePaid,
  recordAcceptance,
  renderInvoiceHtml,
  sendInvoiceOtp,
  type SaleAddonItem,
} from "@/lib/server/sale-records";
import { publicSiteOrigin } from "@/lib/server/stripe-payments";
import { clientIp, json, jsonError } from "@/lib/server/whitelist";
import { auth } from "@/lib/auth/server";

async function resolveRequestUser(
  request: Request,
): Promise<{ id: string; email: string | null; name: string | null } | null> {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session?.user) return null;
    return {
      id: session.user.id,
      email: session.user.email ?? null,
      name: session.user.name ?? null,
    };
  } catch {
    return null;
  }
}

function headerVal(request: Request, keys: string[]): string | null {
  for (const k of keys) {
    const v = request.headers.get(k)?.trim();
    if (v) return v;
  }
  return null;
}

function serverValidatedServicePricing(
  productKey: string,
  addonIds: string[],
): { baseUsd: number; addons: SaleAddonItem[]; totalUsd: number } | null {
  const key = productKey.trim().toLowerCase();
  if (key === "internship") {
    const picked = INTERNSHIP_EXTRAS.filter((e) => addonIds.includes(e.id));
    const addons: SaleAddonItem[] = picked.map((e) => ({
      id: e.id,
      label: e.label,
      priceUsd: e.priceUsd,
    }));
    const totalUsd =
      INTERNSHIP_FLAT_USD + addons.reduce((s, a) => s + a.priceUsd, 0);
    return { baseUsd: INTERNSHIP_FLAT_USD, addons, totalUsd };
  }
  if (key === "research") {
    const picked = RESEARCH_OPTIONS.filter((o) => addonIds.includes(o.id));
    const addons: SaleAddonItem[] = picked.map((o) => ({
      id: o.id,
      label: o.label,
      priceUsd: o.priceUsd,
    }));
    const totalUsd =
      RESEARCH_BASE_USD + addons.reduce((s, a) => s + a.priceUsd, 0);
    return { baseUsd: RESEARCH_BASE_USD, addons, totalUsd };
  }
  return null;
}

export const Route = createFileRoute("/api/payment-links/$slug")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          if (params.slug === "invoice") {
            const saleId = new URL(request.url).searchParams.get("sale")?.trim();
            if (!saleId) return jsonError("sale required", 400);
            const sale = await getSale(saleId);
            if (!sale) return jsonError("Receipt not found", 404);
            if (!isSalePaid(sale)) {
              return jsonError(
                "Receipt can only be generated after a verified paid purchase.",
                403,
              );
            }
            return new Response(renderInvoiceHtml(sale, "customer"), {
              headers: {
                "content-type": "text/html; charset=utf-8",
                "cache-control": "private, no-store",
              },
            });
          }
          if (params.slug === "sale") {
            const sessionId = new URL(request.url).searchParams.get("session_id")?.trim();
            if (!sessionId) return jsonError("session_id required", 400);
            const sale = await getSaleBySession(sessionId);
            if (!sale) return json({ sale: null });
            const paid = isSalePaid(sale);
            return json({
              sale: {
                id: sale.id,
                invoiceNumber: sale.invoiceNumber,
                acceptedAt: sale.acceptedAt,
                paidAt: sale.paidAt,
                deliveredAt: sale.deliveredAt,
                status: sale.status,
                paid,
                productName: sale.productName,
                amountCents: sale.amountCents,
                currency: sale.currency,
                customerName: sale.customerName,
                customerEmail: sale.customerEmail,
                addons: sale.addons,
                trackingToken: sale.trackingToken,
                proofSha256: sale.proofSha256,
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
          const dynamicCheckoutReady = Boolean(
            process.env.STRIPE_SECRET_KEY?.trim(),
          );
          if (product) {
            const [resolved, billing] = await Promise.all([
              resolvePaymentLinkForProduct(product.id),
              getProductBilling(product.id),
            ]);
            const isWeeklyProctor = product.id === PROCTOR_WEEKLY_ID;
            return json({
              productKey: product.id,
              url: resolved.url,
              checkoutUrl: resolved.checkoutUrl,
              source: resolved.source,
              configured: Boolean(resolved.url) || dynamicCheckoutReady,
              dynamicCheckoutReady,
              stripeBuyButtonId: product.stripeBuyButtonId ?? null,
              billingMode: isWeeklyProctor ? "recurring" : billing.billingMode,
              billingInterval: isWeeklyProctor ? "week" : billing.billingInterval,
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
            configured: Boolean(custom.paymentLinkUrl) || dynamicCheckoutReady,
            dynamicCheckoutReady,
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
            customerName?: string;
            customerEmail?: string;
            contactInfo?: string;
            clientTimezone?: string;
            clientPlatform?: string;
            clientScreen?: string;
            tosViewedAt?: string | null;
            digitalSignature?: string | null;
            addons?: SaleAddonItem[];
            addonIds?: string[];
            paymentMethod?: string;
            serviceSummary?: string;
          };

          if (params.slug === "agree") {
            if (body.accepted !== true) {
              return jsonError("You must accept the Terms of Service to continue", 400);
            }
            const sessionUser = await resolveRequestUser(request);
            const sale = await recordAcceptance({
              productKey: body.productKey || "",
              productName: body.productName || "",
              amountCents: body.amountCents || 0,
              ip: await clientIp(request),
              userAgent: request.headers.get("user-agent"),
              customerName: body.customerName || sessionUser?.name || null,
              customerEmail: body.customerEmail || sessionUser?.email || null,
              contactInfo: body.contactInfo || null,
              userId: sessionUser?.id || null,
              geoCountry: headerVal(request, [
                "cf-ipcountry",
                "x-vercel-ip-country",
                "x-country-code",
              ]),
              geoRegion: headerVal(request, [
                "x-vercel-ip-country-region",
                "cf-region",
              ]),
              geoCity: headerVal(request, [
                "x-vercel-ip-city",
                "cf-ipcity",
              ]),
              acceptLanguage: request.headers.get("accept-language"),
              clientTimezone: body.clientTimezone || null,
              clientPlatform: body.clientPlatform || null,
              clientScreen: body.clientScreen || null,
              tosViewedAt: body.tosViewedAt || null,
              digitalSignature: body.digitalSignature || null,
              serviceDetails: body.serviceSummary || null,
              addons: Array.isArray(body.addons) ? body.addons : null,
              paymentMethod: body.paymentMethod || "stripe",
            });
            return json({
              saleId: sale.id,
              invoiceNumber: sale.invoiceNumber,
              acceptedAt: sale.acceptedAt,
            });
          }

          if (params.slug === "create-checkout") {
            const secret = process.env.STRIPE_SECRET_KEY?.trim();
            if (!secret) {
              return json(
                { fallback: true, reason: "Stripe API key not configured" },
                200,
              );
            }
            const productKey = (body.productKey || "").trim();
            const saleId = (body.saleId || "").trim();
            if (!productKey || !saleId) {
              return jsonError("Accept the Terms of Service before checkout", 400);
            }
            const sale = await getSale(saleId);
            if (!sale) return jsonError("Agreement record not found", 404);
            const sessionUser = await resolveRequestUser(request);

            const catalogProduct = getProductBySlug(productKey);
            const customPkg = catalogProduct
              ? null
              : await getCatalogPackage(productKey);
            const servicePricing = serverValidatedServicePricing(
              productKey,
              Array.isArray(body.addonIds) ? body.addonIds : [],
            );

            let amountCents = 0;
            let productName =
              catalogProduct?.name || customPkg?.name || sale.productName;
            let description =
              (body.serviceSummary || "").trim().slice(0, 450) ||
              catalogProduct?.shortDescription ||
              customPkg?.shortDescription ||
              "ExamHub digital license + HiddenMac Google Drive delivery";
            let isRecurring = false;
            let recurringInterval: "week" | "month" | "year" = "week";

            if (servicePricing) {
              amountCents = Math.round(servicePricing.totalUsd * 100);
              const addonNames = servicePricing.addons
                .map((a) => a.label)
                .join(", ");
              if (addonNames) {
                description = `${description} · Add-ons: ${addonNames}`.slice(0, 480);
              }
            } else if (catalogProduct) {
              const billing = await getProductBilling(catalogProduct.id);
              const isWeeklyProctor = catalogProduct.id === PROCTOR_WEEKLY_ID;
              amountCents = Math.round(
                (isWeeklyProctor ? PROCTOR_WEEKLY_PRICE : catalogProduct.priceUsd) *
                  100,
              );
              isRecurring = isWeeklyProctor || billing.billingMode === "recurring";
              recurringInterval = isWeeklyProctor
                ? "week"
                : billing.billingInterval;
            } else if (customPkg) {
              amountCents = Math.round(customPkg.priceUsd * 100);
              isRecurring = customPkg.billingMode === "recurring";
              recurringInterval = customPkg.billingInterval;
            } else {
              return jsonError("Product not found", 404);
            }

            if (amountCents < 50) {
              return jsonError("Invalid product amount", 400);
            }

            const StripeCtor = (await import("stripe")).default;
            const stripe = new StripeCtor(secret);
            const origin = publicSiteOrigin(request);
            const clientRef = encodeStripeClientRef(productKey, saleId);
            const buyerEmail =
              sale.customerEmail?.trim().toLowerCase() ||
              sessionUser?.email?.trim().toLowerCase() ||
              undefined;
            const userId = sessionUser?.id || sale.userId || "";

            const sharedMetadata: Record<string, string> = {
              product_key: productKey,
              product_label: productName.slice(0, 120),
              sale_id: saleId,
              user_id: userId,
              user_email: buyerEmail || "",
              billing_mode: isRecurring ? "recurring" : "one_time",
              billing_interval: isRecurring ? recurringInterval : "",
              addons: servicePricing
                ? servicePricing.addons.map((a) => a.id).join(",").slice(0, 450)
                : "",
              service_summary: (body.serviceSummary || "").trim().slice(0, 480),
              contact_info: (sale.contactInfo || "").slice(0, 180),
            };

            const session = await stripe.checkout.sessions.create({
              mode: isRecurring ? "subscription" : "payment",
              allow_promotion_codes: true,
              client_reference_id: clientRef,
              customer_email: buyerEmail,
              line_items: [
                {
                  price_data: {
                    currency: "usd",
                    unit_amount: amountCents,
                    product_data: {
                      name: productName,
                      description,
                      metadata: {
                        product_key: productKey,
                      },
                    },
                    ...(isRecurring
                      ? { recurring: { interval: recurringInterval } }
                      : {}),
                  },
                  quantity: 1,
                },
              ],
              metadata: sharedMetadata,
              ...(isRecurring
                ? {
                    subscription_data: {
                      metadata: sharedMetadata,
                    },
                  }
                : {
                    payment_intent_data: {
                      metadata: sharedMetadata,
                    },
                  }),
              success_url: `${origin}/activate?session_id={CHECKOUT_SESSION_ID}`,
              cancel_url:
                productKey === "internship"
                  ? `${origin}/internships`
                  : productKey === "research"
                    ? `${origin}/research`
                    : `${origin}/products/${encodeURIComponent(
                        catalogProduct?.slug || productKey,
                      )}`,
            });

            return json({
              ok: true,
              url: session.url,
              sessionId: session.id,
              amountCents,
              mode: isRecurring ? "subscription" : "payment",
              interval: isRecurring ? recurringInterval : null,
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
