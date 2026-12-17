-- 0019_receipt_proof_addons_tracking.sql
-- Comprehensive receipt/evidence fields, paid-only receipt verification hash,
-- dynamic add-on line items, and service order tracking tokens.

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

CREATE TABLE IF NOT EXISTS sale_email_otps (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS customer_name TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS contact_info TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS geo_country TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS geo_region TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS geo_city TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS accept_language TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS client_timezone TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS client_platform TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS client_screen TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS tos_viewed_at TIMESTAMPTZ;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS tos_sha256 TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS digital_signature TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS service_details TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS addons_json TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'stripe';
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS delivered_url TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS issued_key_id TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS tracking_token TEXT;
ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS proof_sha256 TEXT;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_token TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS sale_id TEXT;

CREATE INDEX IF NOT EXISTS sale_records_tracking_idx ON sale_records (tracking_token);
CREATE INDEX IF NOT EXISTS orders_tracking_idx ON orders (tracking_token);
