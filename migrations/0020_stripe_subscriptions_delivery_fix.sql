-- 0020_stripe_subscriptions_delivery_fix.sql
-- Track user ownership & live subscription lifecycle state on stripe_payments and sale_records,
-- enforce single auth key per Stripe checkout session, and repair empty software delivery links.

ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS user_id TEXT;
ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS subscription_status TEXT;
ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ;
ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS billing_interval TEXT;

CREATE INDEX IF NOT EXISTS stripe_payments_user_idx
  ON stripe_payments (user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS stripe_payments_email_lower_idx
  ON stripe_payments (lower(customer_email))
  WHERE customer_email IS NOT NULL;

CREATE TABLE IF NOT EXISTS sale_records (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  terms_version TEXT NOT NULL,
  terms_text TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL,
  ip TEXT,
  user_agent TEXT,
  product_key TEXT NOT NULL,
  product_name TEXT NOT NULL,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  customer_email TEXT,
  status TEXT NOT NULL DEFAULT 'accepted',
  simulated BOOLEAN NOT NULL DEFAULT false,
  session_id TEXT,
  payment_intent TEXT,
  charge_id TEXT,
  stripe_invoice_id TEXT,
  subscription_id TEXT,
  customer_id TEXT,
  paid_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  delivery_summary TEXT,
  email_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS user_id TEXT;

CREATE INDEX IF NOT EXISTS sale_records_user_idx
  ON sale_records (user_id)
  WHERE user_id IS NOT NULL;

-- Deduplicate any accidentally double-issued Stripe auth keys for the same checkout session
-- (keeps the oldest active/non-blocked key so buyers who already copied it keep working).
DELETE FROM machine_whitelist a
USING machine_whitelist b
WHERE a.stripe_session_id IS NOT NULL
  AND a.source = 'stripe'
  AND b.source = 'stripe'
  AND a.stripe_session_id = b.stripe_session_id
  AND a.id <> b.id
  AND (
    (b.status = 'active' AND a.status <> 'active')
    OR (
      (b.status = a.status OR (b.status <> 'active' AND a.status <> 'active'))
      AND (a.created_at > b.created_at OR (a.created_at = b.created_at AND a.id > b.id))
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS machine_whitelist_stripe_session_uidx
  ON machine_whitelist (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL AND source = 'stripe';

-- Repair any software delivery asset rows that have no external URL and no uploaded file blob.
UPDATE delivery_assets
SET
  file_url = 'https://drive.google.com/file/d/1nBSvFrl65NTk_xiwSIZ8zFz13c-xcr5U/view?usp=sharing',
  external_url = 'https://drive.google.com/file/d/1nBSvFrl65NTk_xiwSIZ8zFz13c-xcr5U/view?usp=sharing',
  file_name = COALESCE(NULLIF(trim(file_name), ''), 'HiddenMac.zip'),
  updated_at = now()
WHERE (file_url IS NULL OR trim(file_url) = '')
  AND (external_url IS NULL OR trim(external_url) = '')
  AND (file_data IS NULL OR length(file_data) = 0);
