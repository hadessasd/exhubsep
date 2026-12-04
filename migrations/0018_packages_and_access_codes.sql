-- Admin-editable package catalog, website-only access codes, and
-- prep_orders.source = 'code' for redemptions.
-- Access codes unlock a package on this website for the signed-in account
-- that redeems them. They are not machine licences and have no external API.

CREATE TABLE IF NOT EXISTS package_catalog (
  tier TEXT PRIMARY KEY CHECK (tier IN ('standard', 'pro', 'premium')),
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 100 AND price_cents <= 100000000),
  currency TEXT NOT NULL DEFAULT 'usd',
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  best_for TEXT NOT NULL DEFAULT '',
  features_json TEXT NOT NULL DEFAULT '[]',
  highlighted BOOLEAN NOT NULL DEFAULT FALSE,
  stripe_payment_link TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT
);

INSERT INTO package_catalog (
  tier, name, short_name, price_cents, currency, tagline, description, best_for,
  features_json, highlighted, stripe_payment_link
) VALUES
  (
    'standard', 'SAT Standard', 'Standard', 19000, 'usd',
    'Everything you need to build a solid foundation',
    'A complete digital SAT study system: adaptive practice across Reading & Writing and Math, full-length practice tests, step-by-step AI tutor explanations and a weekly study plan that adjusts to how you''re doing.',
    'Self-starters who want a structured plan',
    '["3 full-length adaptive practice tests","Full adaptive question bank (RW + Math)","AI tutor explanations for every question","Personal weekly study plan","Progress analytics by skill","Email support within 48h"]',
    FALSE,
    'https://buy.stripe.com/8x27sL3mm6ht9k1eqY83C03'
  ),
  (
    'pro', 'SAT Pro', 'Pro', 45000, 'usd',
    'More practice, deeper analytics, faster help',
    'Everything in Standard plus a larger bank of full-length tests, targeted drill sets for your weakest skills, timing analytics and priority support so you never stay stuck on a concept.',
    'Students targeting a big score jump',
    '["Everything in Standard","10 full-length adaptive practice tests","Advanced question sets for higher scores","Targeted drill sets for weak skills","Pacing & timing analytics","Priority support within 12h"]',
    TRUE,
    'https://buy.stripe.com/6oUeVdbSSaxJdAhbeM83C00'
  ),
  (
    'premium', 'SAT Premium', 'Premium', 89000, 'usd',
    'Personal coaching on top of the full platform',
    'The full ExamHub platform plus live 1:1 coaching. A coach reviews your diagnostics, builds a personalized plan around your test date and meets with you to work through strategy and problem areas.',
    'Students who want a coach in their corner',
    '["Everything in Pro","Unlimited full-length practice tests","4 × 1:1 coaching sessions (45 min)","Personalized plan built around your test date","Essay-style feedback on practice sections","Same-day support"]',
    FALSE,
    'https://buy.stripe.com/00w3cv7CC8pB9k12Ig83C02'
  )
ON CONFLICT (tier) DO NOTHING;

ALTER TABLE prep_orders DROP CONSTRAINT IF EXISTS prep_orders_source_check;
ALTER TABLE prep_orders ADD CONSTRAINT prep_orders_source_check
  CHECK (source IN ('stripe', 'admin', 'code'));

CREATE TABLE IF NOT EXISTS access_codes (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  code_enc TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('standard', 'pro', 'premium')),
  status TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'redeemed', 'revoked')),
  redeemed_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  redeemed_at TIMESTAMPTZ,
  order_id TEXT,
  batch_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT,
  revoked_at TIMESTAMPTZ,
  revoked_by TEXT
);

CREATE INDEX IF NOT EXISTS access_codes_status_idx ON access_codes (status, created_at DESC);
CREATE INDEX IF NOT EXISTS access_codes_tier_idx ON access_codes (tier, status);
CREATE INDEX IF NOT EXISTS access_codes_redeemed_by_idx ON access_codes (redeemed_by);
