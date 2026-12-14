# TicketForge

[![CI](https://github.com/Raushankumar0720/ticketforge/actions/workflows/ci.yml/badge.svg)](https://github.com/Raushankumar0720/ticketforge/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-ticketforge--07.vercel.app-7c3aed?style=flat-square)](https://ticketforge-07.vercel.app)

**TicketForge** is a production-ready event ticketing, Razorpay payment automation, and offline-first QR check-in platform built for college fests and independent organizers.

## Live Screenshots

| Landing Page | Pricing & Fee Breakdown |
| :---: | :---: |
| ![Landing Page](docs/screenshots/landing.png) | ![Pricing](docs/screenshots/pricing.png) |

| Organizer Portal & Auth | Ticket Lookup & Pass Recovery |
| :---: | :---: |
| ![Auth](docs/screenshots/auth.png) | ![Lookup](docs/screenshots/lookup.png) |

## Architecture & Engineering Highlights
- **Zero-Oversell Inventory:** PostgreSQL `SELECT ... FOR UPDATE` row-level locks inside atomic Prisma `$transaction` blocks + 10-minute Redis/BullMQ hold expirations (with a 2-minute fallback sweep).
- **Idempotent Razorpay Webhooks:** Server-side HMAC signature verification, amount checks (`>= expectedPaise`), atomic booking claim, and late-payment conflict flagging in the organizer dashboard.
- **Offline-First Gate Scanner (`/gate`):** IndexedDB-cached manifest with HMAC-SHA256 signed QR passes, camera + manual scanner fallback, and batched `/api/gate/sync` conflict resolution.
- **Production Hardening:** Helmet headers, strict CORS, Redis-backed rate limiters, batched `findMany` + `Map` sync (eliminating N+1 queries), and graceful `SIGTERM` worker shutdown.

## Project Structure
```
ticketforge/
├─ .github/workflows/     # GitHub Actions CI (backend Jest + tsc, frontend Vite build)
├─ backend/               # Node.js + Express + TypeScript API
│   ├─ prisma/
│   │   └─ schema.prisma  # PostgreSQL schema (User, Organization, Event, TicketType, Booking, Payment, CheckIn)
│   ├─ src/
│   │   ├─ app.ts         # Express, Helmet, CORS, rate limiting, webhook raw body
│   │   ├─ server.ts      # HTTP server + graceful SIGTERM shutdown
│   │   ├─ routes/        # auth, event, booking, payment, organizer, gate, health
│   │   ├─ services/      # bookingService (FOR UPDATE locks), payment, reconciliation, waitlist
│   │   ├─ workers/       # BullMQ email & holdExpiry workers (with 2-min fallback sweep)
│   │   ├─ lib/           # prisma, qrSigner (HMAC-SHA256)
│   │   └─ config/        # env, logger, redis, queue
│   └─ tests/             # Jest unit & concurrency test suites
└─ frontend/              # React + TypeScript + Vite PWA
    ├─ public/
    │   └─ sw.js          # Network-first HTML + offline asset caching
    └─ src/
        ├─ routes/        # LandingPage, AuthPage, DashboardPage, TicketPurchasePage, CheckInPage, LookupPage
        ├─ components/    # Navbar, Footer, TicketForm, Razorpay checkout helpers
        ├─ services/      # API client
        └─ utils/         # IndexedDB offline manifest/check-in store
```
