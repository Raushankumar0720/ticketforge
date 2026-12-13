# TicketForge Backend

Ticketing + payments for college fests and small organizers.

## Stack

Node · Express · TypeScript · Prisma (Postgres) · Redis · BullMQ · Razorpay · ExcelJS

## Architecture

```
Attendee / Gate PWA (React + IndexedDB + Service Worker)
      │  HTTPS
      ▼
┌──────────────────┐     webhooks      ┌─────────────┐
│  Node/Express API │ ◄──────────────► │  Razorpay   │
└────┬────────┬────┘                   └─────────────┘
     │        │
     ▼        ▼
┌────────┐ ┌──────┐      jobs        ┌──────────────────┐
│Postgres│ │Redis │ ───────────────► │ BullMQ Workers   │
│(Prisma)│ │(Idem)│                  │ - hold expiry    │
└────────┘ └──────┘                  │ - ticket email   │
                                     │ - 06:00 settle   │
                                     └──────────────────┘
```

## Status Map

| Area | Status |
| --- | --- |
| Step 0: Env validation (Zod), Pino, Rate Limits, Auth, Error Handler | ✅ complete |
| FR-1: Auth (owner/volunteer) + Events + Ticket Types + Public `/e/:slug` | ✅ complete |
| FR-2: Idempotent Bookings + `FOR UPDATE` Cap + Razorpay Order & Webhook | ✅ complete |
| Phase A2: 50-concurrent-request stress script (`LOCK_MODE=on/off`) | ✅ complete |
| FR-3: SQL CASE Reconciliation + 3-sheet `.xlsx` Export | ✅ complete |
| FR-4: Offline HMAC-SHA256 QR Signer + Gate Manifest (`ETag`) + Conflict Sync | ✅ complete |
| FR-5: Daily 06:00 Settlement Worker + `/api/organizer/settlement` | ✅ complete |
| Phase D/E: Bull-Board (`/api/queues`), Jest Suite, Dockerfile & Compose | ✅ complete |

## Setup & Verification

```bash
cp .env.example .env
docker compose up -d
npm install
npx prisma migrate dev --name init
npm run dev       # API on :3000
npm run worker    # BullMQ consumers
npm test          # Jest unit tests
npm run stress    # 50-concurrent-requests test (LOCK_MODE=off vs on)
```
