<div align="center">

# Tixlo

**Zero-oversell event ticketing, Razorpay payment automation, and offline-first QR check-in.**

Built for college fests, workshops, and independent organizers who can't afford manual UPI screenshot checking, oversold drops, or dead venue Wi-Fi at the entry gate.

[![CI](https://github.com/Raushankumar0720/tixlo/actions/workflows/ci.yml/badge.svg)](https://github.com/Raushankumar0720/tixlo/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live-tixlo.vercel.app-7c3aed?style=flat-square)](https://tixlo.vercel.app)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7%20%2B%20BullMQ-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)

[Live Demo](https://tixlo.vercel.app) · [Architecture](#system-architecture) · [Features](#features) · [API Reference](#api-reference) · [Local Setup](#local-development) · [Contact](#contact)

</div>

---

## Screenshots

| Landing Page | Pricing & Fee Breakdown |
| :---: | :---: |
| ![Landing Page](docs/screenshots/landing.png) | ![Pricing Page](docs/screenshots/pricing.png) |

| Organizer Portal & Auth | Ticket Lookup & Pass Recovery |
| :---: | :---: |
| ![Organizer Auth](docs/screenshots/auth.png) | ![Ticket Lookup](docs/screenshots/lookup.png) |

---

## Why Tixlo

- **No more UPI screenshot chaos:** Organizers publish a single link with tiered pricing, seat caps, promo codes, and automatic payment verification.
- **No overselling under flash drops:** Concurrent bookings serialize on PostgreSQL row-level locks, while unpaid holds automatically expire and release inventory.
- **No gate paralysis on dead networks:** Volunteers cache the signed pass manifest once, scan in Airplane Mode via IndexedDB, and batch-sync check-ins with cross-device conflict detection when signal returns.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Clients["Frontend PWA (Vercel)"]
        A["Attendee Web (/e/:slug, /lookup)"]
        O["Organizer Console (/dashboard)"]
        G["Offline Gate Scanner (/gate + IndexedDB)"]
    end

    subgraph API["Express + TypeScript API (Render)"]
        E["REST API + SSE Live Stream"]
        W["BullMQ Workers (holdExpiry, email, settlement)"]
    end

    subgraph Data["Data & External Services"]
        PG["PostgreSQL 16 (Prisma)"]
        RD["Redis 7 (Cache, Rate Limit, Queues)"]
        RZ["Razorpay Orders, Refunds & Webhooks"]
        EM["Email Transport (Webhook / Brevo / Resend / SMTP)"]
    end

    A -->|HTTPS| E
    O -->|"HTTPS + SSE"| E
    G -->|"Manifest Download & Batch Sync"| E
    E --> PG
    E --> RD
    E --> RZ
    RZ -->|"Signed Raw-Body Webhook"| E
    RD --> W
    W --> PG
    W --> RZ
    W --> EM
```

---

## Engineering Highlights

### 1. Concurrency-Safe Inventory & Hold Expiry
- Ticket creation runs inside atomic Prisma `$transaction` blocks using PostgreSQL **`SELECT ... FOR UPDATE`** row-level locks (`LOCK_MODE=on`) so simultaneous requests for the last seat never oversell.
- Unpaid paid bookings are held for **10 minutes** via delayed BullMQ jobs (`holdExpiry.ts`). A **2-minute fallback sweep** (`120_000 ms`) catches overdue holds if Redis restarts.
- Expiring a hold uses an atomic conditional update (`where: { id, status: 'pending' }`) so a late payment capture is never overwritten, decrements promo code usage, and triggers waitlist notifications (`notifyNextWaitlist`).

### 2. Idempotent Razorpay Verification & Production Guards
- `/api/webhooks/razorpay` mounts `express.raw({ type: 'application/json' })` before `express.json()` and verifies `x-razorpay-signature` with HMAC-SHA256 + `crypto.timingSafeEqual`.
- Checkout verification (`/api/payments/razorpay/verify`) validates payment signatures with `crypto.timingSafeEqual` before confirming.
- Webhooks check idempotency (`captured` / `confirmed`), enforce `amount >= expectedPaise` and `currency === 'INR'`, and run inside a `FOR UPDATE` transaction to flag late-payment conflicts instead of silently overselling.
- Startup fails fast in `NODE_ENV=production` if `RAZORPAY_KEY_ID` still contains a placeholder key (`placeholder` or `your_key_id`).

### 3. Offline-First QR Gate Scanner (`/gate`)
- Passes are signed server-side as `<base64url(payload)>.<base64url(hmac-sha256)>` (`qrSigner.ts`). **No symmetric signing secret is shipped to the client.**
- Gate devices cache confirmed passes in **IndexedDB** (`idb-keyval`). Scans validate expiration and exact token match against the cached event manifest with **zone/tier restriction checks**, **partial multi-ticket admission**, camera + manual search fallback, and audio feedback.
- Batched **`POST /api/gate/sync`** fetches all bookings in a single `id: { in: [...] }` query (no N+1 queries), ignores exact retry duplicates, flags invalid booking statuses and cross-device over-admissions as `syncStatus: 'conflict'`, and surfaces conflict counts in both the gate UI and organizer dashboard.

### 4. Multi-Provider Async Email Delivery
- Ticket passes (inline `cid:tixlo-qr` PNG + offline token), waitlist alerts, and organizer broadcasts are queued asynchronously on BullMQ so checkout responses never block on mail I/O.
- `backend/src/workers/email.ts` supports four transports in priority order:
  1. **`EMAIL_WEBHOOK_URL`** *(+ `EMAIL_WEBHOOK_SECRET`)* — HTTPS webhook (e.g., Google Apps Script on port 443 for hosts that block outbound SMTP).
  2. **`BREVO_API_KEY`** — Brevo transactional REST API.
  3. **`RESEND_API_KEY`** — Resend REST API.
  4. **`SMTP_*`** — Nodemailer SMTP relay (with Ethereal fallback in dev and console logging offline).

### 5. PWA Resilience & Operational Hardening
- **Service Worker (`frontend/public/sw.js`):** Network-first for HTML navigations so fresh deploys never serve stale `index.html` pointing to deleted Vite chunks; cache-first for immutable hashed assets, backed by `Cache-Control: no-cache, no-store, must-revalidate` headers on `/sw.js` and `/index.html` in `frontend/vercel.json`.
- **Real-time Dashboard Stream:** `GET /api/organizer/live-stream` uses SSE (`EventSource`) with 8-second snapshots, `: keep-alive` proxy heartbeat comments, and interval cleanup on `req.on('close')`.
- **Security & Observability:** Helmet headers, dynamic comma-separated CORS (`FRONTEND_URL`), gzip compression, Pino structured HTTP logging, Redis-backed rate limiters (`passOnStoreError: true`), owner-gated Bull Board (`/api/queues` in production), 60-second Redis-cached auth user lookups, BullMQ `drainDelay: 30` / `stalledInterval: 120000` tuning for free-tier Redis budgets, and graceful `SIGTERM` shutdown.

---

## Features

| Attendee (`/e/:slug`, `/lookup`) | Organizer (`/dashboard`, `/events/new`) | Gate Volunteer (`/gate`) |
| :--- | :--- | :--- |
| Guest checkout (no signup required) | Event creation with tier presets & custom questions | Offline-first IndexedDB manifest caching |
| Live upcoming events directory (past events auto-filtered) | Public & secret unlock-code ticket tiers | Camera QR scan (`html5-qrcode`) + manual search/token fallback |
| Promo codes & waitlist signup | Live SSE sales, revenue & gate breakdown charts | Wrong-zone / tier enforcement & multi-ticket partial check-in |
| Instant QR pass + **Save PNG** & binary **Save PDF** | Volunteer RBAC account management | Box-office walk-in ticket issuance |
| Add to Google Calendar | Audit logs, attendee broadcasts & ticket transfers | Audio feedback (admitted / duplicate / invalid) |
| Self-service ticket recovery, transfer & refund requests | Refund approval/rejection & 1-click `.xlsx` reconciliation | Batched `/api/gate/sync` with cross-gate conflict alerts |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript 5.6, Vite 5, Tailwind CSS 3.4, React Router 6, Recharts 3, Motion, Lucide Icons, Sonner, `html5-qrcode`, `idb-keyval`, `qrcode` |
| **Backend** | Node.js 20, Express 4.21, TypeScript 5.6, Prisma 6, Zod, Helmet, CORS, Compression, Pino, `bcryptjs`, `jsonwebtoken`, `exceljs`, `qrcode` |
| **Data & Queues** | PostgreSQL 16, Redis 7 (`ioredis`), BullMQ 5, `@bull-board/express`, `express-rate-limit` + `rate-limit-redis` |
| **Payments & Email** | Razorpay SDK (Orders, Refunds, Settlements, Webhooks), HTTPS Email APIs (Webhook / Brevo / Resend), Nodemailer SMTP |
| **Testing & CI** | Jest 30, Supertest, `ts-jest`, GitHub Actions (`.github/workflows/ci.yml`) |
| **Hosting** | Vercel (Frontend PWA + SPA rewrites), Render (Backend API + single-container workers), Upstash Redis, Managed PostgreSQL |

---

## API Reference

All routes are mounted under `/api` (see `backend/src/routes/index.ts`):

| Group | Endpoints | Description |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Checks PostgreSQL and Redis connectivity (`200 ok` / `503 degraded`) |
| **Auth & Team** | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST/GET/DELETE /auth/volunteers` | Organizer JWT auth and volunteer RBAC management |
| **Events & Promos** | `GET /e`, `GET /e/:slug`, `POST/GET /events`, `PATCH /events/:eventId(/status)`, `POST/PATCH/DELETE /ticket-types`, `GET/POST /events/:eventId/promos`, `PATCH /promos/:promoId/toggle` | Public upcoming event directory and organizer event/tier/promo CRUD |
| **Bookings** | `POST /bookings`, `GET /bookings/lookup`, `GET /bookings/promos/validate`, `POST /bookings/waitlist`, `POST /bookings/:bookingId/request-refund`, `POST /bookings/:bookingId/transfer` | Atomic seat holds, guest lookup, waitlist, transfers & refund requests |
| **Payments** | `POST /payments/razorpay/order`, `POST /payments/razorpay/verify`, `POST /webhooks/razorpay` | Razorpay order creation, checkout verification & raw-body webhook capture |
| **Organizer Ops** | `GET /organizer/analytics`, `GET /organizer/live-stream`, `GET /organizer/reconciliation(/export)`, `GET /organizer/settlement`, `GET /organizer/audit`, `POST /organizer/events/:eventId/broadcast`, `POST /organizer/bookings/:bookingId/(refund\|reject-refund\|transfer)` | Live SSE stream, settlement & `.xlsx` audit export, refunds, broadcasts |
| **Gate Scanner** | `GET /gate/manifest`, `POST /gate/sync`, `POST /gate/box-office`, `POST /gate/verify` | Manifest download, batched offline check-in sync, walk-ins & QR verification |
| **Queues** | `GET /queues` | Bull Board UI (requires `owner` role when `NODE_ENV=production`) |

---

## Database Schema

Defined in `backend/prisma/schema.prisma` (10 PostgreSQL models):

`User` · `Organization` · `Event` · `TicketType` · `PromoCode` · `Booking` · `Payment` · `Checkin` · `WaitlistEntry` · `AuditLog`

---

## Project Structure

```text
tixlo/
├── .github/workflows/ci.yml      # GitHub Actions CI (backend Jest + tsc, frontend Vite build)
├── docker-compose.yml            # Local PostgreSQL 16, Redis 7, API, and standalone worker
├── docs/screenshots/             # README preview screenshots
├── backend/                      # Express + TypeScript + Prisma API
│   ├── prisma/schema.prisma      # PostgreSQL schema (10 models)
│   ├── scripts/stress-booking.ts # Concurrent booking stress-test script
│   ├── tests/                    # Jest unit & integration suites
│   └── src/
│       ├── app.ts                # Express, Helmet, CORS, rate limiters, raw webhook body
│       ├── server.ts             # HTTP server, optional in-process workers, graceful shutdown
│       ├── config/               # env (Zod), logger (Pino), redis, queue (BullMQ)
│       ├── lib/                  # prisma client, qrSigner (HMAC-SHA256)
│       ├── middleware/           # auth (JWT + 60s Redis cache), rateLimiter, validate, errorHandler
│       ├── routes/               # auth, event, booking, payment, organizer, gate, health
│       ├── services/             # bookingService, payment, reconciliation, auditService
│       └── workers/              # email, holdExpiry, settlement, gateSync, index
└── frontend/                     # React + TypeScript + Vite PWA
    ├── public/                   # sw.js, manifest.webmanifest, favicon.svg
    ├── vercel.json               # no-cache headers for sw.js/index.html + SPA rewrites
    └── src/
        ├── routes/               # Landing, Pricing, Auth, EventCreate, Dashboard, TicketPurchase, Lookup, CheckIn, Legal
        ├── components/           # Navbar, Footer, TixloLogo
        ├── services/api.ts       # Typed fetch client (driven by VITE_API_URL)
        └── utils/                # offlineGate (IndexedDB), ticketPng (PNG/PDF), theme, validation
```

---

## Local Development

### Option 1: Docker Compose (Recommended)

```bash
# 1. Copy example env files
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 2. Start PostgreSQL, Redis, API (port 3000), and background worker
docker compose up --build

# 3. Apply Prisma schema (in a new terminal)
cd backend && npx prisma migrate dev
```

### Option 2: Manual Setup

Requires Node.js 20+, PostgreSQL 16+, and Redis 7+.

```bash
# Backend API
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run dev                  # http://localhost:3000 (or set RUN_WORKERS_IN_PROCESS=true)

# Standalone BullMQ worker (separate terminal, if RUN_WORKERS_IN_PROCESS=false)
cd backend
npm run worker

# Frontend PWA (separate terminal)
cd frontend
npm install
npm run dev                  # http://localhost:5173 (proxies /api -> localhost:3000)
```

### Concurrency Stress Test

```bash
cd backend
npm run stress               # Runs scripts/stress-booking.ts against local API
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Purpose |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `REDIS_URL` | Yes | — | Redis connection string (supports TLS / Upstash) |
| `JWT_SECRET` | Yes | — | Secret for JWT auth tokens and QR HMAC-SHA256 signing |
| `JWT_EXPIRES_IN` | No | `7d` | Organizer/volunteer JWT lifetime |
| `RAZORPAY_KEY_ID` | Yes | — | Razorpay key (placeholders are blocked in `production`) |
| `RAZORPAY_KEY_SECRET` | Yes | — | Razorpay secret for orders & checkout signature verification |
| `RAZORPAY_WEBHOOK_SECRET` | Yes | — | Secret for verifying `x-razorpay-signature` on raw webhooks |
| `FRONTEND_URL` | No | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `LOCK_MODE` | No | `on` | Set `off` only to benchmark oversell without `FOR UPDATE` |
| `RUN_WORKERS_IN_PROCESS` | No | `false` | Set `true` to run BullMQ workers inside the web process |
| `NODE_ENV` | No | `development` | `development` \| `production` \| `test` |
| `PORT` | No | `3000` | HTTP listen port |
| `EMAIL_WEBHOOK_URL` / `EMAIL_WEBHOOK_SECRET` | No | — | Optional HTTPS email webhook (highest priority) |
| `BREVO_API_KEY` | No | — | Optional Brevo REST API key |
| `RESEND_API_KEY` | No | — | Optional Resend REST API key |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | No | — | Optional Nodemailer SMTP relay (defaults to Ethereal in dev) |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Purpose |
| :--- | :---: | :--- | :--- |
| `VITE_API_URL` | No | `/api` | Backend API base URL in production (e.g., `https://your-api.onrender.com/api`) |

---

## Testing & CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and PR to `main`:
- **Backend:** `npm ci` → `npx prisma generate` → `npm test` (Jest) → `npm run build` (`tsc`)
- **Frontend:** `npm ci` → `npm run build` (`tsc && vite build`)

Test suites in `backend/tests/`:
- `bookingService.test.ts` — seat caps, holds, and concurrency safety
- `qrSigner.test.ts` — HMAC-SHA256 signing, tampering, and expiry checks
- `reconciliation.test.ts` — payment/order reconciliation math
- `webhookAndGate.test.ts` — Razorpay webhook verification and gate sync conflict handling

---

## Deployment

- **Frontend (Vercel):** Set Root Directory to `frontend` and configure `VITE_API_URL`. `vercel.json` handles SPA rewrites and `no-cache` headers for `sw.js` and `index.html`.
- **Backend (Render):** Set Root Directory to `backend`, build `npm ci && npx prisma generate && npm run build`, start `npm start`. Set `NODE_ENV=production`, `RUN_WORKERS_IN_PROCESS=true` (for single-instance hosting), `FRONTEND_URL` (comma-separated origins), live Razorpay keys, and an HTTPS email transport if outbound SMTP is blocked.

---

## Contact

- **Live App:** [tixlo.vercel.app](https://tixlo.vercel.app)
- **Support Email:** [team.coreops@gmail.com](mailto:team.coreops@gmail.com)
- **Legal Pages:** `/privacy-policy` · `/terms` · `/refund-policy` · `/contact`
