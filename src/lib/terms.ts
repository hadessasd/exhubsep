/** Versioned digital-goods terms shown before payment. Snapshot is stored with each acceptance. */
export const TERMS_VERSION = "2026-12-10";

export const TERMS_TITLE = "Bluenest terms of sale";

export const TERMS_PARAGRAPHS = [
  "You are buying a digital product. Delivery is electronic — a download, license, or access code — after payment is confirmed. Nothing is shipped by mail.",
  "You have reviewed the product name, price, and description on this page before you pay.",
  "Refunds are handled only by us. Contact support and wait for a reply before you contact your bank or card issuer. Opening a dispute or chargeback after the digital product was delivered, without contacting us first, breaks these terms.",
  "When the digital product has been delivered (an access code is issued or a download is made available), the sale is complete. A delivered digital product cannot be “returned” by post.",
  "You agree that we may keep this acceptance (date, time, product, price, and technical details such as IP address) and a record of delivery, and that we may use those records if a payment is disputed.",
  "These terms are a contract for a digital product between you and the seller. They do not remove any right that the law in your country does not allow to be waived.",
] as const;

export function termsPlainText(): string {
  return [TERMS_TITLE, `Version ${TERMS_VERSION}`, "", ...TERMS_PARAGRAPHS].join("\n\n");
}
