-- Ensure all whitelist telemetry, fingerprint binding, and subscription columns exist.
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS product_key TEXT DEFAULT 'general';
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'manual';
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS stripe_session_id TEXT;
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS raw_serial_note TEXT;
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS approx_location TEXT;
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS ipv4 TEXT;
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS ipv6 TEXT;
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT;
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS billing_mode TEXT;
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS client_fingerprint TEXT;
ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS client_nonce TEXT;

CREATE INDEX IF NOT EXISTS machine_whitelist_stripe_session_idx
  ON machine_whitelist (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS machine_whitelist_subscription_idx
  ON machine_whitelist (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS machine_whitelist_token_lower_idx
  ON machine_whitelist (lower(session_token))
  WHERE session_token IS NOT NULL;

ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS subscription_id TEXT;

CREATE INDEX IF NOT EXISTS stripe_payments_subscription_idx
  ON stripe_payments (subscription_id)
  WHERE subscription_id IS NOT NULL;
