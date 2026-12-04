import { test } from "node:test";
import assert from "node:assert/strict";
import {
  tierFromAmount,
  buildClientReferenceId,
  parseClientReferenceId,
  resolveCheckout,
  isCheckoutSessionId,
} from "../src/lib/core/payments.ts";
import { parseRange } from "../src/lib/core/http-range.ts";
import { createRateLimiter } from "../src/lib/core/rate-limit.ts";
import { safeHttpUrl, cleanFileName, mimeForFile, DELIVERY_MIME, VIDEO_MIME } from "../src/lib/core/validate.ts";
import { parseVideoUrl } from "../src/lib/core/video-url.ts";

test("tier comes from exact USD list price", () => {
  assert.equal(tierFromAmount(19000, "usd"), "standard");
  assert.equal(tierFromAmount(45000, "USD"), "pro");
  assert.equal(tierFromAmount(89000, "usd"), "premium");
  assert.equal(tierFromAmount(19000, "eur"), null);
  assert.equal(tierFromAmount(18999, "usd"), null);
  assert.equal(tierFromAmount(null, "usd"), null);
});

test("client reference id round-trips and rejects junk", () => {
  assert.equal(buildClientReferenceId("pro", "abcDEF123"), "sat-pro__abcDEF123");
  assert.equal(buildClientReferenceId("pro", "bad id!"), "sat-pro");
  assert.deepEqual(parseClientReferenceId("sat-premium__u_1"), { tier: "premium", userId: "u_1" });
  assert.deepEqual(parseClientReferenceId("act-pro"), { tier: null, userId: null });
  assert.deepEqual(parseClientReferenceId("sat-pro__<script>"), { tier: "pro", userId: null });
});

test("paid amount wins over a spoofed reference tier", () => {
  const r = resolveCheckout({
    paymentStatus: "paid",
    amountSubtotal: 19000,
    amountTotal: 19000,
    currency: "usd",
    clientReferenceId: "sat-premium__u1",
  });
  assert.equal(r.tier, "standard");
  assert.equal(r.status, "paid");
  assert.match(r.note ?? "", /premium/);
});

test("coupon discounts still map by subtotal; odd amounts need review; unpaid is pending", () => {
  assert.equal(
    resolveCheckout({ paymentStatus: "paid", amountSubtotal: 45000, amountTotal: 30000, currency: "usd", clientReferenceId: null }).tier,
    "pro",
  );
  assert.equal(
    resolveCheckout({ paymentStatus: "paid", amountSubtotal: 1000, amountTotal: 1000, currency: "usd", clientReferenceId: "sat-pro" }).status,
    "needs_review",
  );
  assert.equal(
    resolveCheckout({ paymentStatus: "unpaid", amountSubtotal: 45000, amountTotal: 45000, currency: "usd", clientReferenceId: null }).status,
    "pending",
  );
});

test("checkout session id validation", () => {
  assert.ok(isCheckoutSessionId("cs_test_a1B2c3D4e5F6g7"));
  assert.ok(!isCheckoutSessionId("cs_test_'; drop table"));
  assert.ok(!isCheckoutSessionId("pi_123"));
});

test("range parsing", () => {
  assert.deepEqual(parseRange("bytes=0-", 100), { start: 0, end: 99 });
  assert.deepEqual(parseRange("bytes=10-19", 100), { start: 10, end: 19 });
  assert.deepEqual(parseRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=50-500", 100), { start: 50, end: 99 });
  assert.equal(parseRange("bytes=200-", 100), "unsatisfiable");
  assert.equal(parseRange(null, 100), null);
  assert.equal(parseRange("bytes=0-1,5-6", 100), null);
});

test("rate limiter blocks after max within window", () => {
  const rl = createRateLimiter({ windowMs: 1000, max: 2 });
  assert.ok(rl.check("a", 0).ok);
  assert.ok(rl.check("a", 1).ok);
  assert.ok(!rl.check("a", 2).ok);
  assert.ok(rl.check("b", 2).ok);
  assert.ok(rl.check("a", 1001).ok);
});

test("validation helpers", () => {
  assert.equal(safeHttpUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpUrl("https://example.com/a"), "https://example.com/a");
  assert.equal(cleanFileName("../../etc/passwd"), "passwd");
  assert.equal(cleanFileName('a"b<c>.pdf'), "a_b_c_.pdf");
  assert.equal(mimeForFile("guide.PDF", DELIVERY_MIME), "application/pdf");
  assert.equal(mimeForFile("evil.html", DELIVERY_MIME), null);
  assert.equal(mimeForFile("demo.webm", VIDEO_MIME), "video/webm");
});

test("video url parsing", () => {
  assert.equal(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ").kind, "youtube");
  assert.equal(parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ").kind, "youtube");
  assert.equal(parseVideoUrl("https://vimeo.com/123456789").kind, "vimeo");
  assert.equal(parseVideoUrl("https://cdn.example.com/demo.mp4").kind, "file");
  assert.equal(parseVideoUrl("javascript:alert(1)").kind, "none");
  assert.equal(parseVideoUrl("").kind, "none");
});

import { tierFromAmount as tierFromAmount2, resolveCheckout as resolveCheckout2, formatUsd } from "../src/lib/core/payments.ts";
import {
  generateAccessCode,
  normalizeAccessCode,
  hashAccessCode,
  hashesEqual,
  encryptAccessCode,
  decryptAccessCode,
  maskAccessCode,
  DUMMY_CODE_HASH,
} from "../src/lib/core/access-code.ts";
import { signFileToken, verifyFileToken, isDeliveryFileId } from "../src/lib/core/file-token.ts";
import { validatePackagePatch, isStripePaymentLink } from "../src/lib/core/package-input.ts";

test("admin-set prices drive tier mapping; collisions are rejected", () => {
  const prices = { standard: 20000, pro: 50000, premium: 99000 };
  assert.equal(tierFromAmount2(20000, "usd", prices), "standard");
  assert.equal(tierFromAmount2(19000, "usd", prices), null);
  assert.equal(tierFromAmount2(50000, "usd", prices), "pro");
  const r = resolveCheckout2({
    paymentStatus: "paid",
    amountSubtotal: 50000,
    amountTotal: 50000,
    currency: "usd",
    clientReferenceId: "sat-standard",
  }, prices);
  assert.equal(r.tier, "pro");
  assert.equal(r.status, "paid");
  // two tiers at the same amount → needs_review
  assert.equal(tierFromAmount2(10000, "usd", { standard: 10000, pro: 10000, premium: 20000 }), null);
  assert.equal(formatUsd(19000), "$190");
  assert.equal(formatUsd(1999), "$19.99");
});

test("access codes normalize, hash, encrypt and mask", () => {
  const code = generateAccessCode();
  assert.match(code, /^EH-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(normalizeAccessCode(code.toLowerCase().replace(/-/g, " ")), code);
  assert.equal(normalizeAccessCode("not-a-code"), null);
  assert.equal(normalizeAccessCode("EH-AAAA-BBBB-CCCC"), "EH-AAAA-BBBB-CCCC");
  const h = hashAccessCode(code);
  assert.equal(h.length, 64);
  assert.ok(hashesEqual(h, hashAccessCode(code)));
  assert.ok(!hashesEqual(h, DUMMY_CODE_HASH) || code === "EH-0000-0000-0000");
  const secret = "unit-test-secret-16+";
  const enc = encryptAccessCode(code, secret);
  assert.equal(decryptAccessCode(enc, secret), code);
  assert.equal(decryptAccessCode(enc, "other-secret-16++++"), null);
  assert.match(maskAccessCode(code), /^EH-••••-••••-[A-Z2-9]{4}$/);
  assert.ok(maskAccessCode(code).endsWith(code.slice(-4)));
});

test("file download tokens expire, bind to user and file, and reject tampers", () => {
  const secret = "unit-test-file-secret";
  const fileId = "df_" + "ab".repeat(12);
  assert.ok(isDeliveryFileId(fileId));
  const token = signFileToken({ fileId, userId: "user_1", now: 1_000_000_000_000, ttlSeconds: 60 }, secret);
  assert.deepEqual(verifyFileToken(token, secret, 1_000_000_000_000), { fileId, userId: "user_1", exp: 1_000_000_060 });
  assert.equal(verifyFileToken(token, secret, 1_000_000_061_000), null);
  assert.equal(verifyFileToken(token, "wrong-secret-value", 1_000_000_000_000), null);
  const parts = token.split(".");
  parts[1] = "user_2";
  assert.equal(verifyFileToken(parts.join("."), secret, 1_000_000_000_000), null);
  assert.equal(verifyFileToken(null, secret), null);
});

test("package patch validation", () => {
  const base = {
    tier: "pro",
    name: "SAT Pro",
    shortName: "Pro",
    priceCents: 45000,
    tagline: "x",
    description: "y",
    bestFor: "z",
    features: ["A", "B"],
    highlighted: true,
    stripePaymentLink: "https://buy.stripe.com/6oUeVdbSSaxJdAhbeM83C00",
  };
  assert.equal(validatePackagePatch(base, { standard: 19000, premium: 89000 }).ok, true);
  assert.equal(validatePackagePatch({ ...base, priceCents: 19000 }, { standard: 19000, premium: 89000 }).ok, false);
  assert.equal(validatePackagePatch({ ...base, stripePaymentLink: "https://evil.example/pay" }, {}).ok, false);
  assert.equal(validatePackagePatch({ ...base, name: "" }, {}).ok, false);
  assert.equal(validatePackagePatch({ ...base, features: [] }, {}).ok, false);
  assert.ok(isStripePaymentLink("https://buy.stripe.com/abc123"));
  assert.ok(!isStripePaymentLink("http://buy.stripe.com/abc123"));
});

import { isShowcaseSlot, parseShowcaseSlot, DEFAULT_SLOT_HEADING } from "../src/lib/core/showcase-slot.ts";

test("showcase slots parse and alias home to top", () => {
  assert.ok(isShowcaseSlot("top") && isShowcaseSlot("bottom"));
  assert.ok(!isShowcaseSlot("home") && !isShowcaseSlot("sat"));
  assert.equal(parseShowcaseSlot("bottom"), "bottom");
  assert.equal(parseShowcaseSlot("home"), "top");
  assert.equal(parseShowcaseSlot(null), "top");
  assert.equal(parseShowcaseSlot("nope", "bottom"), "bottom");
  assert.equal(DEFAULT_SLOT_HEADING.top, "Product working in real time");
});
