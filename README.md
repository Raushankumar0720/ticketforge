# TicketForge

**TicketForge** is a B2B ticketing and payments platform for college fests and small events.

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
