# Deploying ExamHub SAT Prep

TanStack Start (Node server) + Postgres + better-auth + Stripe Payment Links.

## 1. Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | **Yes in production** | Postgres connection string. The production Node build does not ship the embedded PGlite fallback, so the server cannot start serving data without it. (In dev/preview, PGlite is used and data is not durable.) |
| `BETTER_AUTH_SECRET` | Yes | Session signing secret (32+ random chars). Rotate it after this release. |
| `BETTER_AUTH_URL` | Yes | Public site URL, e.g. `https://examhub.shop`. |
| `STRIPE_WEBHOOK_SECRET` | Yes | `whsec_...` from the Stripe webhook endpoint. Without it the webhook returns 503 and nothing is marked paid. |
| `STRIPE_SECRET_KEY` | Recommended | `sk_live_...` (restricted key with read access to Checkout Sessions is enough). Used to confirm a session on the success page if the webhook is late. |
| `ADMIN_EMAIL` | Recommended | The only account that can open `/admin`. Defaults to `minjunnios@gmail.com`. |
| `ADMIN_INITIAL_PASSWORD` | First deploy | Creates the admin account if it does not exist (min 12 chars). Remove it afterwards. |
| `ADMIN_PASSWORD_RESET` | Optional | Set to `1` together with `ADMIN_INITIAL_PASSWORD` to replace the admin password and sign out all admin sessions. Remove after one boot. |
| `ALLOW_UNSIGNED_STRIPE_WEBHOOKS` | Never in prod | Local development only; ignored when `NODE_ENV=production`. |
| `ACCESS_CODE_SECRET` | Recommended | 16+ random chars used to encrypt access codes at rest so the admin JSON export can include plaintext. Falls back to `BETTER_AUTH_SECRET`. Rotating it does not break redemption (codes are looked up by hash) but older rows cannot be decrypted for export. |
| `FILE_TOKEN_SECRET` | Optional | Signs short-lived delivery-file download URLs. Falls back to `BETTER_AUTH_SECRET`. |

Migrations in `migrations/` run automatically on boot and via `npm run db:migrate` during the Render build.

## 2. Stripe setup

The three packages default to these Payment Links (also stored in
`package_catalog` and editable in **Admin → Packages**). The amount the link
charges must stay in sync with the price you set in admin — that is what the
webhook uses to decide the package.

The current defaults (see `src/lib/data/stripe.ts`):

| Package | Price | Payment Link |
| --- | --- | --- |
| SAT Standard | $190 | https://buy.stripe.com/8x27sL3mm6ht9k1eqY83C03 |
| SAT Pro | $450 | https://buy.stripe.com/6oUeVdbSSaxJdAhbeM83C00 |
| SAT Premium | $890 | https://buy.stripe.com/00w3cv7CC8pB9k12Ig83C02 |

For **each** Payment Link, in the Stripe dashboard:

1. **After payment → Don't show confirmation page → redirect to**
   `https://<your-domain>/activate?session_id={CHECKOUT_SESSION_ID}`
2. Keep the price exactly $190 / $450 / $890 USD. The package is decided from the
   amount actually paid; any other amount is saved as **needs review** for the admin.
3. Archive the old ACT/GMAT/GRE/tool/bundle links so they can no longer be bought.

Webhook endpoint: `https://<your-domain>/api/stripe/webhook`, events:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `charge.refunded`

Copy its signing secret into `STRIPE_WEBHOOK_SECRET`.

## 3. Render

`render.yaml` is a ready Blueprint. Attach a Render Postgres instance (or any
Postgres) and set `DATABASE_URL`. The free plan sleeps; with Postgres attached
nothing is lost when it does.

## 4. After deploying

1. Sign in at `/login` with the admin email.
2. **Packages** tab: confirm names, prices and Payment Links. If you change a
   price, update the matching Stripe Payment Link to the same amount first.
3. **Delivery** tab: fill the welcome text, setup steps, links and files for each package.
4. **Access codes** tab (optional): generate website-only codes that unlock a
   package for the student who redeems them while signed in. Download the JSON
   list from that tab and store it securely — it contains the plaintext codes.
5. **Homepage videos** tab: upload or paste a link for the **top** slot
   (under the pricing cards, “Product working in real time”) and the **bottom**
   slot (near the footer). Either slot shows a placeholder until you add a video.
   Uploads are MP4/WebM/MOV, max 60 MB.
6. Do a test purchase (or use Stripe test mode) and confirm the order shows as
   **paid** in **Orders** and the buyer sees the package on `/orders`.

## Render build

Render's build command is `npm ci --include=dev && npm run build:render` on
Node 22 (currently 22.22.0, npm 10). `package-lock.json` must stay committed
and in sync with `package.json`. If you add or change a dependency, run
`npm install` on Node 22 and commit the updated lockfile. `npm ci` will fail
the deploy if the two files drift (for example a missing nested package such
as `lru-cache@11.5.4`).

## Local development

```bash
npm install
npm run dev          # http://localhost:8080, uses local PGlite
npm run typecheck && npm run lint && npm test && npm run build
```
