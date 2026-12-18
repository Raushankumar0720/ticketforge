# Tixlo

[![CI](https://github.com/Raushankumar0720/tixlo/actions/workflows/ci.yml/badge.svg)](https://github.com/Raushankumar0720/tixlo/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-tixlo.vercel.app-7c3aed?style=flat-square)](https://tixlo.vercel.app)

**Tixlo** is a production-ready event ticketing, Razorpay payment automation, and offline-first QR check-in platform built for college fests and independent organizers.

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
Tixlo/
â”œâ”€ .github/workflows/     # GitHub Actions CI (backend Jest + tsc, frontend Vite build)
â”œâ”€ backend/               # Node.js + Express + TypeScript API
â”‚   â”œâ”€ prisma/
â”‚   â”‚   â””â”€ schema.prisma  # PostgreSQL schema (User, Organization, Event, TicketType, Booking, Payment, CheckIn)
â”‚   â”œâ”€ src/
â”‚   â”‚   â”œâ”€ app.ts         # Express, Helmet, CORS, rate limiting, webhook raw body
â”‚   â”‚   â”œâ”€ server.ts      # HTTP server + graceful SIGTERM shutdown
â”‚   â”‚   â”œâ”€ routes/        # auth, event, booking, payment, organizer, gate, health
â”‚   â”‚   â”œâ”€ services/      # bookingService (FOR UPDATE locks), payment, reconciliation, waitlist
â”‚   â”‚   â”œâ”€ workers/       # BullMQ email & holdExpiry workers (with 2-min fallback sweep)
â”‚   â”‚   â”œâ”€ lib/           # prisma, qrSigner (HMAC-SHA256)
â”‚   â”‚   â””â”€ config/        # env, logger, redis, queue
â”‚   â””â”€ tests/             # Jest unit & concurrency test suites
â””â”€ frontend/              # React + TypeScript + Vite PWA
    â”œâ”€ public/
    â”‚   â””â”€ sw.js          # Network-first HTML + offline asset caching
    â””â”€ src/
        â”œâ”€ routes/        # LandingPage, AuthPage, DashboardPage, TicketPurchasePage, CheckInPage, LookupPage
        â”œâ”€ components/    # Navbar, Footer, TicketForm, Razorpay checkout helpers
        â”œâ”€ services/      # API client
        â””â”€ utils/         # IndexedDB offline manifest/check-in store
```
