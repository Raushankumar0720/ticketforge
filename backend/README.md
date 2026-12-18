# TIXLO Backend

Ticketing + payments for college fests and small organizers.

## Stack

Node Â· Express Â· TypeScript Â· Prisma (Postgres) Â· Redis Â· BullMQ Â· Razorpay Â· ExcelJS

## Architecture

```
Attendee / Gate PWA (React + IndexedDB + Service Worker)
      â”‚  HTTPS
      â–¼
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”     webhooks      â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚  Node/Express API â”‚ â—„â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â–º â”‚  Razorpay   â”‚
â””â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”€â”€â”€â”€â”¬â”€â”€â”€â”€â”˜                   â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
     â”‚        â”‚
     â–¼        â–¼
â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â” â”Œâ”€â”€â”€â”€â”€â”€â”      jobs        â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
â”‚Postgresâ”‚ â”‚Redis â”‚ â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â–º â”‚ BullMQ Workers   â”‚
â”‚(Prisma)â”‚ â”‚(Idem)â”‚                  â”‚ - hold expiry    â”‚
â””â”€â”€â”€â”€â”€â”€â”€â”€â”˜ â””â”€â”€â”€â”€â”€â”€â”˜                  â”‚ - ticket email   â”‚
                                     â”‚ - 06:00 settle   â”‚
                                     â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
```

## Status Map

| Area | Status |
| --- | --- |
| Step 0: Env validation (Zod), Pino, Rate Limits, Auth, Error Handler | âœ… complete |
| FR-1: Auth (owner/volunteer) + Events + Ticket Types + Public `/e/:slug` | âœ… complete |
| FR-2: Idempotent Bookings + `FOR UPDATE` Cap + Razorpay Order & Webhook | âœ… complete |
| Phase A2: 50-concurrent-request stress script (`LOCK_MODE=on/off`) | âœ… complete |
| FR-3: SQL CASE Reconciliation + 3-sheet `.xlsx` Export | âœ… complete |
| FR-4: Offline HMAC-SHA256 QR Signer + Gate Manifest (`ETag`) + Conflict Sync | âœ… complete |
| FR-5: Daily 06:00 Settlement Worker + `/api/organizer/settlement` | âœ… complete |
| Phase D/E: Bull-Board (`/api/queues`), Jest Suite, Dockerfile & Compose | âœ… complete |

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
