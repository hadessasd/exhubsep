-- 0017 — Convert ExamHub into a web-delivered SAT prep platform.
--
-- DROPPED (obsolete features that were removed from the app entirely):
--   machine_whitelist       desktop-app machine/auth-key licensing
--   delivery_assets         per-exam/OS software builds and "proctor" packs
--   openrouter_proxy_logs   open AI reroute proxy logs (contained raw request bodies)
--   service_projects        research / internship progress links
--   research_requests, internship_requests, seller_applications
--   product_payment_links   per-product link overrides for removed catalog items
--   notifications, chat_threads, chat_messages, blog_posts, product_seo
--   service_ratings         mixed with seeded/fake vouch ratings — replaced by `reviews`
--
-- KEPT BUT UNUSED (financial history; dropping is risky, nothing reads them now):
--   orders           legacy manual/crypto orders
--   stripe_payments  legacy Stripe checkout records (admin can re-issue access
--                    to a past buyer with Admin → Orders → "Add order")
DROP TABLE IF EXISTS machine_whitelist CASCADE;
DROP TABLE IF EXISTS delivery_assets CASCADE;
DROP TABLE IF EXISTS openrouter_proxy_logs CASCADE;
DROP TABLE IF EXISTS service_projects CASCADE;
DROP TABLE IF EXISTS research_requests CASCADE;
DROP TABLE IF EXISTS internship_requests CASCADE;
DROP TABLE IF EXISTS seller_applications CASCADE;
DROP TABLE IF EXISTS product_payment_links CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS chat_messages CASCADE;
DROP TABLE IF EXISTS chat_threads CASCADE;
DROP TABLE IF EXISTS blog_posts CASCADE;
DROP TABLE IF EXISTS product_seo CASCADE;
DROP TABLE IF EXISTS service_ratings CASCADE;

-- Paid package orders (one row per Stripe checkout session or admin grant).
CREATE TABLE IF NOT EXISTS prep_orders (
  id TEXT PRIMARY KEY,
  tier TEXT CHECK (tier IN ('standard', 'pro', 'premium')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'needs_review', 'refunded', 'revoked', 'failed')),
  source TEXT NOT NULL CHECK (source IN ('stripe', 'admin')),
  user_id TEXT REFERENCES "user" ("id") ON DELETE SET NULL,
  customer_email TEXT,
  stripe_session_id TEXT UNIQUE,
  stripe_payment_intent TEXT,
  client_reference_id TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  admin_note TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prep_orders_user_idx ON prep_orders (user_id);
CREATE INDEX IF NOT EXISTS prep_orders_email_idx ON prep_orders (lower(customer_email));
CREATE INDEX IF NOT EXISTS prep_orders_pi_idx ON prep_orders (stripe_payment_intent);
CREATE INDEX IF NOT EXISTS prep_orders_created_idx ON prep_orders (created_at DESC);

-- Stripe webhook idempotency: every event id is processed at most once.
CREATE TABLE IF NOT EXISTS stripe_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Admin-chosen delivery + setup per package.
CREATE TABLE IF NOT EXISTS package_delivery (
  tier TEXT PRIMARY KEY CHECK (tier IN ('standard', 'pro', 'premium')),
  welcome_text TEXT NOT NULL DEFAULT '',
  setup_instructions TEXT NOT NULL DEFAULT '',
  resources_json TEXT NOT NULL DEFAULT '[]',
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO package_delivery (tier) VALUES ('standard'), ('pro'), ('premium')
  ON CONFLICT (tier) DO NOTHING;

-- Uploaded study files (PDFs etc.) attached to a package.
CREATE TABLE IF NOT EXISTS delivery_files (
  id TEXT PRIMARY KEY,
  tier TEXT NOT NULL CHECK (tier IN ('standard', 'pro', 'premium')),
  file_name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS delivery_files_tier_idx ON delivery_files (tier);

-- Reviews: only buyers with a paid order can submit; public only after approval.
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES "user" ("id") ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES prep_orders (id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK (tier IN ('standard', 'pro', 'premium')),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  display_name TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_status_idx ON reviews (status, created_at DESC);

-- Append-only log of every admin change.
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  actor_email TEXT,
  action TEXT NOT NULL,
  target TEXT,
  details_json TEXT,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_created_idx ON admin_audit_log (created_at DESC);

-- Showcase video: single 'home' slot, binary storage so Range requests work.
ALTER TABLE category_showcase_videos ADD COLUMN IF NOT EXISTS file_bytes BYTEA;
ALTER TABLE category_showcase_videos ADD COLUMN IF NOT EXISTS file_size INTEGER;
DO $$
BEGIN
  UPDATE category_showcase_videos
     SET file_bytes = decode(file_data, 'base64'),
         file_size = length(decode(file_data, 'base64'))
   WHERE file_data IS NOT NULL AND length(file_data) > 0 AND file_bytes IS NULL;
EXCEPTION WHEN others THEN
  RAISE NOTICE 'showcase base64 conversion skipped: %', SQLERRM;
END $$;
-- Keep the best existing video (prefer SAT, then newest) as the single 'home' slot.
DELETE FROM category_showcase_videos
 WHERE category <> 'home'
   AND id NOT IN (
     SELECT id FROM category_showcase_videos
      WHERE category <> 'home'
        AND ((external_url IS NOT NULL AND length(trim(external_url)) > 0)
             OR file_bytes IS NOT NULL)
      ORDER BY (category = 'sat') DESC, updated_at DESC
      LIMIT 1);
UPDATE category_showcase_videos SET category = 'home'
 WHERE category <> 'home'
   AND NOT EXISTS (SELECT 1 FROM category_showcase_videos WHERE category = 'home');
DELETE FROM category_showcase_videos WHERE category <> 'home';
UPDATE category_showcase_videos SET file_data = NULL WHERE file_bytes IS NOT NULL;
