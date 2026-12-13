/**
 * Versioned Terms of Sale & Concierge Service Terms.
 * Snapshots are stored verbatim with SHA-256 verification on every checkout acceptance.
 */

export const TERMS_VERSION = "2026-12-10";
export const TERMS_TITLE = "Bluenest Digital Goods Terms of Sale";

export const TERMS_PARAGRAPHS = [
  "You are purchasing a digital software license or electronic download. Delivery is electronic — an authorization key, license, or download link — after payment is confirmed. Nothing is shipped physically.",
  "You have reviewed the product name, tier, pricing, and platform compatibility on this page before paying.",
  "Refunds and billing inquiries are handled directly by our support team. You agree to contact support and allow review before initiating any bank or card dispute.",
  "Once electronic delivery has occurred (an active authorization key is issued or digital download access is provided), fulfillment is complete.",
  "You authorize us to store this acceptance record (date, UTC timestamp, digital signature, product, price, technical session metadata, and electronic delivery proof) for billing verification and dispute resolution.",
  "These terms form a binding agreement between you and the seller and do not waive any non-waivable statutory consumer rights.",
] as const;

export const SERVICE_TERMS_VERSION = "2026-12-13-SVC";
export const SERVICE_TERMS_TITLE = "ExamHub Concierge Service Agreement & Terms";

export const SERVICE_TERMS_PARAGRAPHS = [
  "Service Scope & Custom Fulfillment: You are purchasing a bespoke professional service (Internship Placement Concierge or Research Paper Authoring & Publication Support) rather than an off-the-shelf software download. Work begins promptly after payment verification and includes custom profile/CV work, targeted outreach or academic manuscript preparation, and any selected optional upgrades.",
  "Itemized Deliverables & Live Order Tracking: Every service order includes a private live tracking portal (/progress/<token>) displaying real-time milestone percentages, specialist notes, and final electronic deliverables. Publication of your tracking link and milestone log constitutes official electronic proof of active service fulfillment.",
  "Client Cooperation & Accuracy: You confirm that all personal details, location/work preferences, academic discipline, and contact details provided during checkout are accurate, and you agree to respond promptly to specialist messages needed to complete placement or publication milestones.",
  "Compensation & Outcomes Disclosure: Estimated hourly pay, 4-week/8-week earnings projections, and ROI figures reflect representative market bands for full-time (8 hours/day, 5 days/week) placements in the selected track and region. Final host schedules and compensation terms are confirmed during employer onboarding.",
  "Digital Signature & Audit Trail: By typing your digital signature and accepting these Service Terms, you authorize the exact itemized total shown at checkout and consent to retention of your acceptance record (UTC timestamp, digital signature, IP/browser metadata, itemized service scope, and SHA-256 fulfillment seal) for official receipt issuance and billing verification.",
  "Support-First Resolution & Refund Policy: Because bespoke specialist hours, CV/certification work, employer outreach, and academic drafting commence upon order verification, all refund or adjustment requests must be submitted directly to ExamHub support first. Filing an unnotified chargeback after custom service work or deliverables have commenced breaches this Service Agreement.",
] as const;

export function isServiceProductKey(productKey: string | null | undefined): boolean {
  const k = (productKey || "").trim().toLowerCase();
  return k === "internship" || k === "research" || k.startsWith("internship-") || k.startsWith("research-");
}

export function getTermsForProduct(productKey: string | null | undefined): {
  kind: "service" | "digital";
  version: string;
  title: string;
  paragraphs: readonly string[];
  plainText: string;
} {
  if (isServiceProductKey(productKey)) {
    return {
      kind: "service",
      version: SERVICE_TERMS_VERSION,
      title: SERVICE_TERMS_TITLE,
      paragraphs: SERVICE_TERMS_PARAGRAPHS,
      plainText: serviceTermsPlainText(),
    };
  }
  return {
    kind: "digital",
    version: TERMS_VERSION,
    title: TERMS_TITLE,
    paragraphs: TERMS_PARAGRAPHS,
    plainText: termsPlainText(),
  };
}

export function termsPlainText(): string {
  return [TERMS_TITLE, `Version ${TERMS_VERSION}`, "", ...TERMS_PARAGRAPHS].join("\n\n");
}

export function serviceTermsPlainText(): string {
  return [SERVICE_TERMS_TITLE, `Version ${SERVICE_TERMS_VERSION}`, "", ...SERVICE_TERMS_PARAGRAPHS].join("\n\n");
}
