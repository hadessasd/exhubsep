# Security fixes & scope changes — ExamHub SAT Prep

This release turns ExamHub into a web-only SAT preparation platform with three
packages (Standard $190, Pro $450, Premium $890). Everything related to exam-day
software, machine licensing or unrelated products was removed, and the payment,
delivery and admin paths were rebuilt with server-side checks.

## 1. Removed entirely

| Area | What was removed |
| --- | --- |
| Machine licensing | Machine whitelist, auth keys, `verify` / `activate` / `request` endpoints, machine tokens, desktop licensing, `{exam}-{tier}-{os}` builds and download assets |
| Exam-day software | All proctor / bypass / lockdown-browser / sandbox product categories, copy and assets |
| Backdoors | Admin "simulate" and "preview-activate" endpoints, the daemon auth path inside `/api/auth`, the hard-coded admin password in `ensure-admin.ts` |
| Open AI proxy | `/api/openrouter` proxy (anyone could spend the API key) and its log table |
| Public uploader | `public/deploy/` (a public GitHub uploader page) |
| Other products | ACT, GMAT, GRE, contests, tools, bundles, research, internships, seller applications, blog, chat/support threads, notifications |
| Marketplaces / links | G2A listings and the `t.me/SATBypass` Telegram link |
| Fake trust signals | Seeded vouch images (`public/vouches`), `vouch-ratings.ts`, seeded service ratings and score guarantees |
| Payment links | All Stripe links except the three SAT packages |

### Database (`migrations/0017_prep_platform.sql`)

**Dropped:** `machine_whitelist`, `delivery_assets`, `openrouter_proxy_logs`,
`service_projects`, `research_requests`, `internship_requests`,
`seller_applications`, `product_payment_links`, `notifications`, `chat_messages`,
`chat_threads`, `blog_posts`, `product_seo`, `service_ratings`.

**Kept but unused (financial history, read-only):** `orders`, `stripe_payments`.
They are not read by the app; drop them after exporting if no longer needed.

**New (0017):** `prep_orders`, `stripe_events`, `package_delivery`, `delivery_files`,
`reviews`, `admin_audit_log`. `category_showcase_videos` now stores video bytes
in a `BYTEA` column and is collapsed to a single `home` slot.

**New (0018):** `package_catalog` (admin-editable names, prices, features, Stripe
links) and `access_codes` (website-only one-time codes). `prep_orders.source`
also allows `'code'`.

## 2. Vulnerabilities fixed

| # | Issue | Fix |
| --- | --- | --- |
| 1 | Admin password hard-coded in the repository | Removed. Admin is created only from `ADMIN_INITIAL_PASSWORD` (≥12 chars); `ADMIN_PASSWORD_RESET=1` replaces it and revokes sessions. **Rotate the old password, it is in git history.** |
| 2 | Anyone could sign up with the admin email and inherit admin rights | better-auth `hooks.before` blocks the admin email on sign-up, change-email and update-user. |
| 3 | Admin checks trusted client-supplied identity | Every admin server function / route resolves the user from the session cookie and compares the session email to `ADMIN_EMAIL` (constant time). |
| 4 | Stripe webhook accepted unsigned JSON when secrets were missing | Signature is always verified. Missing secret → 503. Unsigned mode exists only for local dev (`ALLOW_UNSIGNED_STRIPE_WEBHOOKS=1` and `NODE_ENV≠production`). |
| 5 | Package was taken from `client_reference_id` (pay Standard, unlock Premium) | Package is decided from the **amount actually paid** (19000 / 45000 / 89000 USD cents). Any other amount → `needs_review`. The reference only links the order to an account. |
| 6 | Replayed or duplicate webhook events | `stripe_events` dedupes event ids; orders upsert on `stripe_session_id`; status only moves forward (pending → paid → refunded/revoked). |
| 7 | Purchases could be claimed by signing up with the buyer's email | Auto-link by email only for **verified** emails. Otherwise via the user id in the checkout reference (signed-in checkout), possession of the Checkout Session id on `/activate`, or manual admin link. |
| 8 | Open AI proxy | Removed. |
| 9 | Public uploader page in `public/deploy` | Removed. |
| 10 | Upload endpoints | Admin-only, same-origin check, size caps (25 MB files, 60 MB video), MIME decided from an extension allow-list (no HTML/SVG/JS), audit log entry. |
| 11 | File downloads | `/api/delivery/file/:id` checks session + a **paid order for that file's package** (or admin) on every request; otherwise 404. Served as attachment with `nosniff` and `CSP: sandbox`. |
| 12 | Brute force / abuse | better-auth rate limits (sign-in 10/min, sign-up 5/5 min) plus an in-memory limiter on checkout redirect, checkout status, claim, review, file download and admin upload endpoints. |
| 13 | Open redirects | Login `redirect` accepts only same-site relative paths. |
| 14 | Input validation | All server functions use zod validators; URLs must be http(s); text is length-capped and stripped of control characters. |

## 3. Access model

- **Visitor:** marketing pages, pricing, product pages, approved reviews, showcase video.
- **Buyer (signed in):** `/orders` shows only their own orders. Delivery content
  (welcome text, setup steps, links, files) is returned only for packages with a
  `paid` order linked to their account. Refunded/revoked orders lose access at once.
- **Admin (session email = `ADMIN_EMAIL`):** `/admin` — orders (grant, mark paid,
  revoke, link account), delivery per package, showcase video, review moderation,
  audit log. Every admin write is recorded in `admin_audit_log`.

## 4. Showcase video ("Product working in real time")

Why it was empty: the video file endpoint ignored HTTP Range requests (Safari/iOS
and many mobile browsers refuse to play such a file), the upload was stored as a
base64 string split across `sat/act/gre/gmat/proctor` keys (a video saved under any
other key than the one a section asked for never showed), the file route was
nested under the list route, and the component rendered nothing when no video was found, so
the section silently vanished. Any environment running without `DATABASE_URL`
(the embedded preview database) also loses uploads on restart. Now: a single
`home` slot, bytes stored in Postgres (`BYTEA`), Range/206 streaming, a
"Product demo coming soon" placeholder, and an admin warning when the database is
not persistent.

## 5. Required actions for the owner

1. Set `DATABASE_URL` to a real Postgres database.
2. Rotate: admin password, `BETTER_AUTH_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
   (and the old OpenRouter key if it still exists).
3. Configure the three Payment Links' success URL and the webhook events (see `DEPLOY.md`).
4. Archive all other Stripe Payment Links.
5. Remove `ADMIN_INITIAL_PASSWORD` / `ADMIN_PASSWORD_RESET` after first boot.

## 6. Admin-editable prices

Package names, prices, feature lists, the "most popular" flag and the Stripe
Payment Link live in `package_catalog` and are edited only by the admin
(session-checked on the server, every save written to `admin_audit_log`).
The site always displays the database values. The webhook maps a payment to a
package from the **amount actually paid** against the **current** catalog
prices. Each package must have a unique price; the admin UI warns that the
Stripe Payment Link must charge exactly that amount. A mismatch becomes
`needs_review` (or would unlock another package if the amount collided, which
saving now refuses).

## 7. Delivery access (re-audit)

- Delivery text, links and file lists are returned only from `getMyDashboard`,
  which loads files solely for tiers the session user has a **paid** order for.
  Admins load all tiers from a separate admin function.
- File ids are 96-bit random (`df_` + 24 hex) and are not listed on public pages.
- Student downloads require **both** a short-lived HMAC token (bound to that
  user and file, 2-hour expiry) **and** a session plus a paid order for that
  file's package. A bare `/api/delivery/file/:id` URL returns 404 even for the
  buyer. Admin sessions may download without a token.
- Missing, unpaid, foreign, or forged tokens all return 404 (no probing).
- Uploads and deletes remain admin-only, same-origin, type-checked and audited.
- Non-admins cannot read or edit another user's files or another package's
  delivery content (IDOR tests in `e2e/api-e2e.mjs`).

## 8. Access codes (website only)

Access codes unlock a package **on this website** for the signed-in account
that redeems them. They are one-time use and then bound to that account.

They are **not** machine licences, desktop-app serials, or a verify/activate
API for external clients. Those systems were removed in 0017 and have not
been reintroduced.

**Storage:** each code is stored as a SHA-256 hash (used for lookup and a
constant-time compare, including a dummy compare on a miss) and as
AES-256-GCM ciphertext so the admin can export the plaintext list. The key
is derived from `ACCESS_CODE_SECRET` (preferred) or `BETTER_AUTH_SECRET`.
Redemption keeps working if that secret is rotated; export of older rows
needs the secret they were encrypted with.

**Admin-only:** generate in bulk per package, revoke unused codes, view status
(unused / redeemed / by whom / when) with masked codes, and download the full
JSON (`code`, `tier`, `status`, `redeemedBy`, `redeemedAt`, `createdAt`) from
`GET /api/admin/access-codes.json`. Every generate, revoke and export is
audit-logged. Non-admins receive 401/403 on list, generate, revoke and export
and cannot enumerate codes.

**Redemption:** `POST /api/access-codes/redeem` (signed-in, rate-limited per
user and IP). Invalid, revoked, or already-used codes share a generic error,
except when the same user retries a code they already redeemed.

## 9. Hiding packages

Packages are never hard-deleted. The admin can hide (deactivate) a package so it
disappears from the homepage, pricing page, product pages and checkout, while
paid orders and delivery stay intact. The change is session-checked and
audit-logged (`package.hide` / `package.restore`). At least one package must
stay visible. The webhook still maps payments using every package's price,
including hidden ones, so a late payment on an old link can be matched.

## 10. Two homepage video slots

The showcase is now two independent slots, `top` and `bottom`, stored in
`category_showcase_videos` (`migrations/0019_package_active_and_video_slots.sql`).
The previous single `home` row is migrated to `top`. Each slot is an admin
upload or URL, served with Range/206 at `/api/showcase-video/file?slot=top|bottom`
(a request with no slot still serves `top`). Non-admins cannot upload, replace
or clear either slot. Empty slots show a placeholder. The admin chooses the
files; nothing is bundled in the app.
