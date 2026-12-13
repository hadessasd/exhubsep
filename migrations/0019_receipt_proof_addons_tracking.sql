-- 0019_receipt_proof_addons_tracking.sql
-- Comprehensive receipt/evidence fields, paid-only receipt verification hash,
-- dynamic add-on line items, and service order tracking tokens.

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
