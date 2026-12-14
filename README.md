# tobzshop

Production-grade commerce storefront, checkout engine and business operating system.

> Storefront: white / teal (`#0D9488`, `#00685F`) / cobalt (`#1D4ED8`) · Plus Jakarta Sans + Radio Canada Big

## Monorepo layout

```
.
├── apps/
│   ├── api/          # NestJS 11 + TypeORM + PostgreSQL + BullMQ (sole production API)
│   └── web/          # React 19 + Vite + Chakra UI storefront & admin
├── docker-compose.yml
├── .env.example
└── package.json      # npm workspaces + root scripts
```

There is exactly **one backend** (`apps/api`). The legacy Express/Sequelize service has
been removed to avoid double maintenance and security drift.

## Quick start

```bash
cp .env.example .env
npm install

# Postgres + Redis
npm run docker:infra

# schema + demo data
npm run migration:run
npm run seed

# api (4000) + web (5173)
npm run dev
```

- Storefront → http://localhost:5173
- Admin → http://localhost:5173/admin (seeded `owner@tobzshop.test` / `Password123!`)
- API docs → http://localhost:4000/api/docs
- Health → http://localhost:4000/api/health

## What is included

### API (`apps/api`)
- **Schema**: users, roles, user_roles, refresh_tokens, password_reset_tokens,
  email_verification_tokens, addresses, categories, products, product_images, variants,
  inventory, carts, cart_items, coupons, wishlists, reviews, orders, order_items, payments,
  refunds, webhook_events, audit_logs, support_tickets, stock_reservations.
- **Auth**: JWT access + rotating refresh tokens in HttpOnly/SameSite cookies, bcrypt hashing,
  Google OAuth email linking, email verification, password reset, CSRF double-submit.
- **RBAC**: `owner`, `manager`, `support`, `warehouse`, `seller`, `customer` with permissions.
- **Checkout**: idempotency keys, PostgreSQL `FOR UPDATE` row locks, reservation TTL,
  transactional order creation, order state machine.
- **Payments**: Stripe + Paystack adapters, webhook signature verification, replay protection,
  refund approval thresholds, reconciliation.
- **Redis/BullMQ**: catalog cache with invalidation, rate limiting, background jobs for email,
  invoice PDF, image optimization, search indexing, low-stock alerts and webhook retries.
- **Admin realtime**: Socket.IO gateway with Redis pub/sub, live activity, metrics.
- **Observability**: Pino JSON logs + request IDs, Sentry hook, `/api/health`, metrics endpoint.

### Web (`apps/web`)
- Sticky announcement bar, brand header, mega-menu, live search, wishlist badge,
  account menu and mini-cart drawer.
- Home, catalog with faceted URL-synced filters, PDP with gallery/variants/reviews,
  cart, guest/account checkout, wishlist, order tracking and returns portal.
- Realtime admin dashboard: KPIs, activity stream, `Cmd+K` palette, bulk editor,
  audit trail, anomaly & forecast panels.

## Testing

```bash
npm test                 # unit
npm run test:e2e         # integration / e2e
npm run lint
npm run typecheck
```

## Docker

```bash
docker compose up --build   # api + web + postgres + redis
docker compose up -d postgres redis   # infra only
```

## Production topology

| Layer | Host | Why |
| --- | --- | --- |
| Storefront | **Netlify** | Static Vite SPA, immutable CDN assets |
| API | **Render** (blueprint in `render.yaml`) | Long-lived NestJS process |
| PostgreSQL | Render managed Postgres | ACID checkout, row locks |
| Redis | Render Redis | BullMQ workers, cache, pub/sub |

Netlify is intentionally **not** hosting the API. Netlify Functions are short-lived
(10–26s), have no persistent disk, no WebSockets and no long-running BullMQ workers.
This backend needs a persistent process, PostgreSQL row locks, Redis queues and
Socket.IO, so it belongs on a container host. The Netlify storefront proxies `/api/*`
to Render so browser cookies stay first-party.

### 1. Backend on Render

1. [Deploy the backend blueprint on Render](https://render.com/deploy?repo=https://github.com/ktobz/tobz-shop)
   (or Render Dashboard → **New → Blueprint** → select this repository).
2. Render reads `render.yaml`: API Docker service + Postgres + Redis.
3. Add the secret env vars Render asks for (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
   `STRIPE_*`, `PAYSTACK_*`). JWT secrets and DB/Redis URLs are generated/linked.
4. Wait for `/api/health` to report `ok`, then copy the API URL
   (for example `https://tobzshop-api.onrender.com`).

The container runs migrations and seeds demo data on first boot; later boots detect
existing data (`SEED_SKIP_IF_DATA=true`) and never wipe it.

### 2. Connect Netlify to the API (Edge proxy)

`netlify/edge-functions/api-proxy.ts` intercepts `/api/*` on Netlify, forwards the
request to `API_ORIGIN` with the same path, query, headers, body, cookies and
`Set-Cookie` response headers. The browser only ever talks to the Netlify origin, so
session cookies stay first-party.

In **Netlify → Site configuration → Environment variables** set:

```
API_ORIGIN=https://tobzshop-api.onrender.com
```

Use the API host only (no trailing `/api`). Then redeploy. Check:

```
https://tobz-shopapp.netlify.app/api/health
```

Until `API_ORIGIN` is set the edge function returns JSON `503 API_ORIGIN_MISSING`,
which is why the live homepage shows preview data and Google shows a “connect the API”
notice. `VITE_API_URL` stays at its default `/api`.

> Netlify itself cannot run this NestJS + PostgreSQL + Redis + BullMQ + Socket.IO
> backend persistently. The Edge proxy makes Netlify the API entry point while the
> runtime lives on Render. A Netlify-only build would require a reduced serverless
> API with no queues, WebSockets or background workers.

### 3. Netlify build settings (exact)

| Setting | Value |
| --- | --- |
| Base directory | repository root |
| Build command | `npm --prefix apps/web ci --workspaces=false --no-audit --no-fund && npm --prefix apps/web run build` |
| Publish directory | `apps/web/dist` |
| Node version | `22.17.0` |
| Edge functions | `netlify/edge-functions` |
| Plugins | none |

The Edge function path is auto-detected at the repo root. `--prefix apps/web` +
`--workspaces=false` installs only the frontend lockfile (230 packages), never Nest,
TypeORM, sharp, PDFKit or BullMQ. No tests/lint/typecheck run during deploy. Assets are
hashed and cached for a year; HTML is always revalidated.

### 4. Google sign-in (server-side Authorization Code flow)

Implemented end-to-end:

- `GET /api/auth/google` → sets a state cookie and redirects to Google.
- `GET /api/auth/google/callback` → validates state, exchanges the code, reads the
  `id_token` payload locally (no `verifyIdToken` network call), upserts the user, sets
  HttpOnly access/refresh cookies, and redirects to `/auth/callback`.
- The frontend button checks `/api/health`, then sends the browser to
  `/api/auth/google`; `/auth/callback` refreshes the session and returns you home.

Create the Google credentials once (they cannot be generated from code):

1. Google Cloud Console → **APIs & Services → Credentials → Create OAuth client ID**
   → **Web application**.
2. **Authorized redirect URIs** — exact match, no trailing slash:
   - `http://localhost:5173/api/auth/google/callback`
   - `https://tobz-shopapp.netlify.app/api/auth/google/callback`
3. On the API host set:
   ```

   GOOGLE_CLIENT_ID=...apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_CALLBACK_URL=https://tobz-shopapp.netlify.app/api/auth/google/callback
   ```
4. Set Netlify `API_ORIGIN` (above) and redeploy both.

The Google button is always visible; it only completes when `API_ORIGIN` points at a
backend with the Google env vars configured.

### 5. Verify live

- `https://tobz-shopapp.netlify.app/` — hero carousel, fallback catalog, no error screen.
- `/login` — single-column card, Google button.
- `/api/health` — edge proxy JSON (503 until `API_ORIGIN`, then `status: ok`).
- After `API_ORIGIN` is set: catalog, PDP, cart, checkout, tracking, `/admin`, Google.

