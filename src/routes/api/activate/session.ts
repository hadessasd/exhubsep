import { createFileRoute } from "@tanstack/react-router";
import {
  classifyProductKey,
  ensurePaymentFromStripeApi,
  markSerialConsumed,
  attachServiceToken,
  publicSiteOrigin,
  assertActivateRate,
  updatePaymentProductKey,
} from "@/lib/server/stripe-payments";
import {
  HIDDENMAC_DRIVE_URL,
  buildUniversalHiddenMacFallback,
  createServiceProject,
  getProjectBySession,
  resolveDeliveryAssets,
  resolveDeliveryAssetsBothOs,
} from "@/lib/server/delivery";
import {
  issuePurchaseAuthKey,
  listMachinesByStripeSession,
  json,
  jsonError,
  whitelistCategoryFromProductKey,
  clientIp,
} from "@/lib/server/whitelist";
import { buyerFileUrl } from "@/lib/server/delivery-grant";
import { getSaleBySession, markSaleDelivered } from "@/lib/server/sale-records";
import {
  getProductBilling,
  recurringAccessUntil,
} from "@/lib/server/payment-links";
import { getCatalogPackage } from "@/lib/server/catalog-sections";

function tierFromKey(
  productKey: string,
  classification: ReturnType<typeof classifyProductKey>,
): string {
  if (classification.tier) return classification.tier;
  if (classification.kind === "proctor" || classification.kind === "tools") {
    return "standard";
  }
  const k = productKey.toLowerCase();
  if (/(^|-)premium($|-)/.test(k) || k.endsWith("premium")) return "premium";
  if (/(^|-)pro($|-)/.test(k) || k === "pro") return "pro";
  if (/(^|-)standard($|-)/.test(k) || k === "standard") return "standard";
  return "standard";
}

function mapDeliveryAssets(
  assets: Awaited<ReturnType<typeof resolveDeliveryAssets>>,
) {
  return assets.map((a) => ({
    label: a.label,
    fileUrl: buyerFileUrl(a),
    directUrl:
      a.externalUrl && /^https?:\/\//i.test(a.externalUrl)
        ? a.externalUrl
        : a.fileUrl && /^https?:\/\//i.test(a.fileUrl)
          ? a.fileUrl
          : null,
    message: a.message,
    steps: a.steps,
    instructions: a.instructions,
    fileName: a.fileName,
    hasUpload: a.hasFileBlob,
    scopeKey: a.scopeKey,
    os: a.os,
  }));
}

export const Route = createFileRoute("/api/activate/session")({
  server: {
    handlers: {
      /** Validate paid session + return auth key, Google Drive delivery, and subscription state */
      GET: async ({ request }) => {
        try {
          assertActivateRate(await clientIp(request));
          const url = new URL(request.url);
          const sessionId = url.searchParams.get("session_id")?.trim();
          if (!sessionId) return jsonError("session_id required", 400);

          const origin = publicSiteOrigin(request);
          const payment = await ensurePaymentFromStripeApi(sessionId, {
            siteOrigin: origin,
          });
          if (!payment || payment.status !== "paid") {
            return jsonError(
              "Payment not verified yet. Wait a moment and refresh.",
              402,
            );
          }

          const classification = classifyProductKey(payment.productKey);
          let existingProject =
            classification.flow === "progress"
              ? await getProjectBySession(sessionId)
              : null;

          // Auto-provision live tracking portal for paid service orders even if webhook lagged
          if (classification.flow === "progress" && !existingProject) {
            try {
              const sale = await getSaleBySession(sessionId);
              let metaNotes: string | undefined = sale?.serviceDetails || undefined;
              let metaContact: string | undefined =
                sale?.contactInfo ||
                sale?.customerEmail ||
                payment.customerEmail ||
                undefined;
              if (payment.metaJson) {
                try {
                  const parsed = JSON.parse(payment.metaJson) as {
                    metadata?: Record<string, string>;
                  };
                  if (!metaNotes && parsed?.metadata?.service_summary) {
                    metaNotes = parsed.metadata.service_summary;
                  }
                  if (!metaContact && parsed?.metadata?.contact_info) {
                    metaContact = parsed.metadata.contact_info;
                  }
                } catch {
                  /* ignore malformed metaJson */
                }
              }
              if (metaContact) {
                const kind =
                  classification.kind === "internship" ? "internship" : "research";
                const created = await createServiceProject({
                  kind,
                  stripeSessionId: sessionId,
                  contactMethod: sale?.contactInfo ? "direct" : "email",
                  contactValue: metaContact,
                  title: `${kind === "internship" ? "Internship" : "Research"} · ${
                    sale?.customerName || payment.customerEmail || "buyer"
                  }`,
                  notes: metaNotes,
                });
                await attachServiceToken(sessionId, created.publicToken);
                const progressUrl = `${origin}/progress/${created.publicToken}`;
                try {
                  await markSaleDelivered({
                    sessionId,
                    summary: `Live ${kind} order tracking portal issued.`,
                    trackingToken: created.publicToken,
                    deliveredUrl: progressUrl,
                  });
                } catch {
                  /* best-effort */
                }
                existingProject = created;
              }
            } catch {
              /* fall back to manual contact form on /activate */
            }
          }

          let machines =
            classification.flow === "progress"
              ? []
              : await listMachinesByStripeSession(sessionId);

          // Software purchases: ensure an active auth code exists (idempotent with webhook)
          let issuedAuthCode: string | null = null;
          if (
            classification.flow === "os_serial" ||
            classification.flow === "proctor_serial"
          ) {
            const hasActiveToken = machines.some(
              (m) => m.sessionToken && m.status !== "blocked",
            );
            const bareTier = ["standard", "pro", "premium"].includes(
              (payment.productKey || "").toLowerCase(),
            );
            if (!hasActiveToken && !bareTier) {
              const custom = await getCatalogPackage(payment.productKey);
              const whitelistCategory = custom
                ? custom.sectionId
                : whitelistCategoryFromProductKey(payment.productKey);
              const tier =
                custom?.tier || tierFromKey(payment.productKey, classification);
              const billing = custom
                ? {
                    billingMode: custom.billingMode,
                    billingInterval: custom.billingInterval,
                  }
                : await getProductBilling(payment.productKey);
              const isRecurring =
                billing.billingMode === "recurring" ||
                Boolean(payment.subscriptionId);
              const interval =
                payment.billingInterval === "week" ||
                payment.billingInterval === "month" ||
                payment.billingInterval === "year"
                  ? payment.billingInterval
                  : billing.billingInterval;
              const expiresAt = isRecurring
                ? payment.currentPeriodEnd || recurringAccessUntil(interval)
                : null;
              const labelKind = (
                custom?.sectionId ||
                classification.exam ||
                whitelistCategory ||
                "exam"
              ).toUpperCase();
              const keyName =
                classification.kind === "proctor" ||
                classification.kind === "tools"
                  ? `${labelKind} · paid auth code`
                  : `${labelKind} ${tier} · paid auth code`;

              const issued = await issuePurchaseAuthKey({
                productKey: whitelistCategory,
                stripeSessionId: sessionId,
                keyName,
                note: `Stripe purchase · product ${payment.productKey} · category ${whitelistCategory} · ${isRecurring ? "recurring" : "one_time"}`,
                expiresAt,
                billingMode: isRecurring ? "recurring" : "one_time",
                stripeSubscriptionId: payment.subscriptionId,
              });
              issuedAuthCode = issued.authCode;
              if (issued.created) {
                try {
                  await markSerialConsumed(sessionId);
                } catch {
                  /* non-fatal */
                }
              }
              machines = await listMachinesByStripeSession(sessionId);
            } else if (hasActiveToken) {
              issuedAuthCode =
                machines.find((m) => m.sessionToken && m.status !== "blocked")
                  ?.sessionToken || null;
            }
          }

          // Resolve delivery assets (always guaranteed for software purchases)
          let delivery: ReturnType<typeof mapDeliveryAssets> = [];
          let deliveryByOs: {
            macos: ReturnType<typeof mapDeliveryAssets>;
            windows: ReturnType<typeof mapDeliveryAssets>;
          } = { macos: [], windows: [] };

          if (classification.flow !== "progress") {
            const pk = machines[0]?.productKey || payment.productKey;
            const cls = classifyProductKey(pk);
            const effectiveTier =
              classification.tier ||
              cls.tier ||
              tierFromKey(payment.productKey, classification);
            const effectiveExam = classification.exam || cls.exam || null;
            const effectiveKind =
              classification.kind !== "unknown" ? classification.kind : cls.kind;

            const [primaryAssets, both] = await Promise.all([
              resolveDeliveryAssets({
                productKey: payment.productKey,
                exam: effectiveExam,
                tier: effectiveTier,
                os: machines[0]?.os || undefined,
                kind: effectiveKind,
              }),
              resolveDeliveryAssetsBothOs({
                productKey: payment.productKey,
                exam: effectiveExam,
                tier: effectiveTier,
                kind: effectiveKind,
              }),
            ]);

            delivery = mapDeliveryAssets(primaryAssets);
            deliveryByOs = {
              macos: mapDeliveryAssets(both.macos),
              windows: mapDeliveryAssets(both.windows),
            };

            if (!delivery.length) {
              const fallbackAsset = buildUniversalHiddenMacFallback({
                category: effectiveExam || "proctor",
                tier: effectiveTier,
                os: "macos",
              });
              delivery = mapDeliveryAssets([fallbackAsset]);
              if (!deliveryByOs.macos.length) deliveryByOs.macos = delivery;
            }
          }

          const primaryDriveUrl =
            classification.flow !== "progress"
              ? delivery[0]?.fileUrl || HIDDENMAC_DRIVE_URL
              : null;

          const deliveredNames = delivery
            .map((d) => d.label || d.fileName || "HiddenMac.zip")
            .filter(Boolean);
          if (issuedAuthCode || deliveredNames.length) {
            const summary = [
              issuedAuthCode ? "Access code issued." : "",
              deliveredNames.length
                ? `Downloads made available: ${deliveredNames.join(", ")}.`
                : "",
            ]
              .filter(Boolean)
              .join(" ");
            try {
              await markSaleDelivered({
                sessionId,
                summary,
                deliveredUrl: primaryDriveUrl,
                issuedKeyId: machines[0]?.id ?? null,
              });
            } catch {
              /* best-effort */
            }
          }

          const activeMachine =
            machines.find((m) => m.sessionToken && m.status !== "blocked") ||
            machines[0] ||
            null;

          return json({
            ok: true,
            payment: {
              sessionId: payment.sessionId,
              amountCents: payment.amountCents,
              productKey: payment.productKey,
              productLabel: payment.productLabel,
              email: payment.customerEmail,
              consumeCount: payment.consumeCount,
              maxSerials: payment.maxSerials,
              remainingSerials: Math.max(
                0,
                payment.maxSerials - payment.consumeCount,
              ),
              subscriptionId: payment.subscriptionId,
              subscriptionStatus: payment.subscriptionStatus,
              cancelAtPeriodEnd: payment.cancelAtPeriodEnd,
              currentPeriodEnd:
                payment.currentPeriodEnd || activeMachine?.expiresAt || null,
              billingInterval: payment.billingInterval,
            },
            classification,
            existingProject: existingProject
              ? {
                  token: existingProject.publicToken,
                  progress: existingProject.progress,
                  status: existingProject.status,
                  progressUrl: `${origin}/progress/${existingProject.publicToken}`,
                }
              : null,
            existingMachines: machines.map((m) => ({
              id: m.id,
              keyName: m.keyName,
              status: m.status,
              os: m.os,
              productKey: m.productKey,
              expiresAt: m.expiresAt,
              billingMode: m.billingMode,
              authCode: m.sessionToken,
            })),
            authCode:
              issuedAuthCode ||
              machines.find((m) => m.sessionToken)?.sessionToken ||
              null,
            driveUrl: primaryDriveUrl,
            delivery,
            deliveryByOs,
          });
        } catch (err) {
          return jsonError(err, 400);
        }
      },

      /** Issue auth code (bare-tier exam pick or manual trigger) or create progress project */
      POST: async ({ request }) => {
        try {
          assertActivateRate(await clientIp(request));
          const body = (await request.json()) as {
            sessionId?: string;
            action?: "issue_auth" | "register_serial" | "create_project";
            os?: "macos" | "windows";
            serial?: string;
            exam?: "sat" | "act" | "gmat" | "gre";
            keyName?: string;
            contactMethod?: string;
            contactValue?: string;
            notes?: string;
          };

          const sessionId = body.sessionId?.trim();
          if (!sessionId) return jsonError("sessionId required", 400);

          const origin = publicSiteOrigin(request);
          const payment = await ensurePaymentFromStripeApi(sessionId, {
            siteOrigin: origin,
          });
          if (!payment || payment.status !== "paid") {
            return jsonError("Payment not verified", 402);
          }

          let productKey = payment.productKey;
          // Bare tier payments may pick an exam. Persist the resolved productKey.
          if (
            body.exam &&
            ["standard", "pro", "premium"].includes(
              (productKey || "").toLowerCase(),
            )
          ) {
            productKey = `${body.exam}-${productKey}`;
            await updatePaymentProductKey(sessionId, productKey);
          }

          const classification = classifyProductKey(productKey);
          const action =
            body.action ||
            (classification.flow === "progress"
              ? "create_project"
              : "issue_auth");

          if (action === "create_project") {
            const existing = await getProjectBySession(sessionId);
            if (existing) {
              return json({
                ok: true,
                project: existing,
                progressUrl: `${origin}/progress/${existing.publicToken}`,
              });
            }
            if (!body.contactMethod?.trim() || !body.contactValue?.trim()) {
              return jsonError("Contact method and value required", 400);
            }
            const kind =
              classification.kind === "internship" ? "internship" : "research";
            const project = await createServiceProject({
              kind,
              stripeSessionId: sessionId,
              contactMethod: body.contactMethod,
              contactValue: body.contactValue,
              title: `${kind} · ${payment.customerEmail || "buyer"}`,
              notes: body.notes,
            });
            await attachServiceToken(sessionId, project.publicToken);
            const progressUrl = `${origin}/progress/${project.publicToken}`;
            try {
              await markSaleDelivered({
                sessionId,
                summary: `Live ${kind} order tracking portal issued.`,
                trackingToken: project.publicToken,
                deliveredUrl: progressUrl,
              });
            } catch {
              /* best-effort */
            }
            return json({
              ok: true,
              project,
              progressUrl,
            });
          }

          if (action !== "issue_auth" && action !== "register_serial") {
            return jsonError("Unknown action", 400);
          }

          const custom = await getCatalogPackage(productKey);
          const whitelistCategory = custom
            ? custom.sectionId
            : whitelistCategoryFromProductKey(productKey);
          const os =
            body.os === "windows"
              ? "windows"
              : body.os === "macos"
                ? "macos"
                : null;
          const exam =
            custom?.sectionId ||
            body.exam ||
            classification.exam ||
            (productKey.startsWith("act")
              ? "act"
              : productKey.startsWith("gmat")
                ? "gmat"
                : productKey.startsWith("gre")
                  ? "gre"
                  : productKey.startsWith("sat")
                    ? "sat"
                    : null);
          const tier = custom?.tier || tierFromKey(productKey, classification);
          const billing = custom
            ? {
                billingMode: custom.billingMode,
                billingInterval: custom.billingInterval,
              }
            : await getProductBilling(productKey);
          const isRecurring =
            billing.billingMode === "recurring" ||
            Boolean(payment.subscriptionId);
          const interval =
            payment.billingInterval === "week" ||
            payment.billingInterval === "month" ||
            payment.billingInterval === "year"
              ? payment.billingInterval
              : billing.billingInterval;
          const expiresAt = isRecurring
            ? payment.currentPeriodEnd || recurringAccessUntil(interval)
            : null;
          const labelKind = (
            exam ||
            classification.kind ||
            "exam"
          ).toUpperCase();
          const keyName =
            body.keyName?.trim() ||
            (classification.kind === "proctor" ||
            classification.kind === "tools"
              ? `${labelKind} · paid auth code`
              : `${labelKind} ${tier} · paid auth code`);

          const issued = await issuePurchaseAuthKey({
            productKey: whitelistCategory,
            stripeSessionId: sessionId,
            os,
            keyName,
            note: `Stripe purchase · product ${productKey} · category ${whitelistCategory} · ${isRecurring ? "recurring" : "one_time"}`,
            expiresAt,
            billingMode: isRecurring ? "recurring" : "one_time",
            stripeSubscriptionId: payment.subscriptionId,
          });

          if (issued.created) {
            try {
              await markSerialConsumed(sessionId);
            } catch {
              /* best-effort */
            }
          }

          const [assets, both] = await Promise.all([
            resolveDeliveryAssets({
              productKey,
              exam,
              tier,
              os: os || undefined,
              kind: classification.kind,
            }),
            resolveDeliveryAssetsBothOs({
              productKey,
              exam,
              tier,
              kind: classification.kind,
            }),
          ]);

          const mappedPrimary = mapDeliveryAssets(
            assets.length
              ? assets
              : [
                  buildUniversalHiddenMacFallback({
                    category: exam || "proctor",
                    tier,
                    os: os || "macos",
                  }),
                ],
          );
          const primaryDriveUrl =
            mappedPrimary[0]?.fileUrl || HIDDENMAC_DRIVE_URL;

          try {
            const names = mappedPrimary.map((a) => a.label).filter(Boolean);
            await markSaleDelivered({
              sessionId,
              summary: `Access code issued${names.length ? `. Downloads made available: ${names.join(", ")}.` : "."}`,
              deliveredUrl: primaryDriveUrl,
              issuedKeyId: issued.row.id,
            });
          } catch {
            /* best-effort */
          }

          return json({
            ok: true,
            machine: {
              id: issued.row.id,
              keyName: issued.row.keyName,
              status: issued.row.status,
              os: os || issued.row.os || "—",
              productKey,
              whitelistCategory,
              billingMode: isRecurring ? "recurring" : "one_time",
              expiresAt: issued.row.expiresAt,
            },
            authCode: issued.authCode,
            driveUrl: primaryDriveUrl,
            delivery: mappedPrimary,
            deliveryByOs: {
              macos: mapDeliveryAssets(both.macos),
              windows: mapDeliveryAssets(both.windows),
            },
            remainingSerials: 0,
            message:
              "Auth code ready. Download HiddenMac from Google Drive and enter this auth code in the app.",
          });
        } catch (err) {
          return jsonError(err, 400);
        }
      },
    },
  },
});
