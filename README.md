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
booking app/
├─ backend/               # Node/Express API (TypeScript)
│   ├─ src/
│   │   ├─ app.ts          # Express app setup
│   │   ├─ index.ts        # Server entry point
│   │   ├─ routes/         # API route definitions
│   │   │   ├─ auth.ts
│   │   │   ├─ events.ts
│   │   │   ├─ ticketTypes.ts
│   │   │   ├─ bookings.ts
│   │   │   ├─ payments.ts
│   │   │   ├─ webhooks.ts
│   │   │   ├─ reconciliation.ts
│   │   │   └─ gate.ts
│   │   ├─ models/         # TypeORM entities
│   │   │   ├─ User.ts
│   │   │   ├─ Organization.ts
│   │   │   ├─ Event.ts
│   │   │   ├─ TicketType.ts
│   │   │   ├─ Booking.ts
│   │   │   ├─ Payment.ts
│   │   │   └─ CheckIn.ts
│   │   ├─ jobs/           # BullMQ workers
│   │   │   ├─ holdExpiryWorker.ts
│   │   │   └─ settlementSyncWorker.ts
│   │   ├─ utils/          # Helper utilities
│   │   │   ├─ redisClient.ts
│   │   │   └─ hmac.ts
│   │   └─ config/         # Configuration (dotenv, etc.)
│   ├─ package.json
│   └─ tsconfig.json
├─ frontend/              # React PWA (TypeScript)
│   ├─ public/
│   │   └─ index.html
│   ├─ src/
│   │   ├─ index.tsx
│   │   ├─ App.tsx
│   │   ├─ routes/        # React Router pages
│   │   │   ├─ Auth.tsx
│   │   │   ├─ Dashboard.tsx
│   │   │   ├─ EventCreate.tsx
│   │   │   ├─ TicketPurchase.tsx
│   │   │   ├─ CheckIn.tsx
│   │   │   └─ OnboardingGuide.tsx
│   │   ├─ components/    # UI components
│   │   │   ├─ Navbar.tsx
│   │   │   ├─ TicketForm.tsx
│   │   │   ├─ PaymentWidget.tsx
│   │   │   └─ QRScanner.tsx
│   │   ├─ services/      # API wrappers
│   │   │   └─ api.ts
│   │   └─ utils/         # Helpers (auth, storage)
│   ├─ package.json
│   └─ tsconfig.json
└─ .gitignore
```
