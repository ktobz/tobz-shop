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

## Netlify deployment (storefront only)

The NestJS API is deployed separately (Render / Railway / Fly / AWS). Netlify builds
**only** `apps/web`, using its own lockfile, so the API's native dependencies are never
installed during a frontend deploy.

| Setting | Value |
| --- | --- |
| Base directory | `apps/web` |
| Build command | `npm ci --no-audit --no-fund && npm run build` |
| Publish directory | `dist` |
| Node version | `22.17.0` |
| Plugins | none |

Set `VITE_API_URL` in **Netlify → Site configuration → Environment variables**:

```
VITE_API_URL = https://<your-api-domain>/api
```

`netlify.toml` already sets the base/command/publish path, SPA redirect, immutable
cache headers for `/assets/*`, no-cache for `index.html`, security headers, and
`NPM_FLAGS=--prefer-offline` for faster rebuilds. No tests/lint/typecheck run during
the deploy build.

**Why it is faster:** the web workspace installs 193 packages instead of the full API
workspace (Nest, TypeORM, sharp, PDFKit, BullMQ), ~11s Vite build on this machine,
0.8MB dist, and hashed assets are cached for a year. Product imagery is served from
Unsplash's CDN at display-appropriate widths (`w=640/800/900`) with `auto=format`,
so visual quality is preserved without shipping large originals.

Verify after deploy: home hero/products, catalog filters, PDP add-to-bag, cart,
checkout (requires the API URL), login, and `/admin` realtime dashboard.
