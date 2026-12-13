process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres:password@localhost:5432/ticketforge';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_SECRET = 'test_secret_key_at_least_8_chars';
process.env.RAZORPAY_KEY_ID = 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_placeholder';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_placeholder';

import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';

const mockPaymentFindUnique = jest.fn();
const mockPaymentUpdate = jest.fn();
const mockBookingFindUnique = jest.fn();
const mockBookingFindMany = jest.fn();
const mockBookingUpdate = jest.fn();
const mockBookingUpdateMany = jest.fn();
const mockCheckinFindFirst = jest.fn();
const mockCheckinFindMany = jest.fn();
const mockCheckinCreate = jest.fn();
const mockAuditFindMany = jest.fn();
const mockAuditCreate = jest.fn();
const mockCancelHoldExpiry = jest.fn();
const mockEnqueueTicketEmail = jest.fn();

jest.mock('../src/config/redis', () => ({
  redis: {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    ping: jest.fn().mockResolvedValue('PONG'),
    on: jest.fn(),
  },
  KEYS: {
    idempotency: (k: string) => `idempotency:${k}`,
    eventSlug: (s: string) => `event:slug:${s}`,
  },
}));

jest.mock('../src/config/queue', () => ({
  HOLD_EXPIRY_QUEUE: 'hold-expiry',
  EMAIL_QUEUE: 'email',
  SETTLEMENT_QUEUE: 'settlement-sync',
  holdExpiryQueue: { name: 'hold-expiry' },
  emailQueue: { name: 'email' },
  settlementQueue: { name: 'settlement-sync' },
  scheduleHoldExpiry: jest.fn(),
  cancelHoldExpiry: (...args: unknown[]) => mockCancelHoldExpiry(...args),
  enqueueTicketEmail: (...args: unknown[]) => mockEnqueueTicketEmail(...args),
}));

jest.mock('@bull-board/api', () => ({ createBullBoard: jest.fn() }));
jest.mock('@bull-board/api/bullMQAdapter', () => ({ BullMQAdapter: jest.fn() }));
jest.mock('@bull-board/express', () => ({
  ExpressAdapter: jest.fn().mockImplementation(() => ({
    setBasePath: jest.fn(),
    getRouter: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  })),
}));

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    payment: {
      findUnique: (...args: unknown[]) => mockPaymentFindUnique(...args),
      update: (...args: unknown[]) => mockPaymentUpdate(...args),
    },
    booking: {
      findUnique: (...args: unknown[]) => mockBookingFindUnique(...args),
      findMany: (...args: unknown[]) => mockBookingFindMany(...args),
      update: (...args: unknown[]) => mockBookingUpdate(...args),
      updateMany: (...args: unknown[]) => mockBookingUpdateMany(...args),
    },
    checkin: {
      findFirst: (...args: unknown[]) => mockCheckinFindFirst(...args),
      findMany: (...args: unknown[]) => mockCheckinFindMany(...args),
      create: (...args: unknown[]) => mockCheckinCreate(...args),
    },
    auditLog: {
      findMany: (...args: unknown[]) => mockAuditFindMany(...args),
      create: (...args: unknown[]) => mockAuditCreate(...args),
    },
    $transaction: jest.fn().mockImplementation(async (arg: any) => {
      if (typeof arg === 'function') {
        return arg({
          $queryRaw: jest.fn().mockResolvedValue([]),
          payment: { update: (...a: unknown[]) => mockPaymentUpdate(...a) },
          booking: {
            findUnique: (...a: unknown[]) => mockBookingFindUnique(...a),
            updateMany: (...a: unknown[]) => mockBookingUpdateMany(...a),
            aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 0 } }),
          },
        });
      }
      return Promise.all(arg);
    }),
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
  },
}));

import app from '../src/app';

describe('Webhook, Gate Sync & RBAC Security Integration Tests', () => {
  const volunteerToken = jwt.sign(
    { userId: 'vol-1', role: 'volunteer', orgId: 'org-1' },
    process.env.JWT_SECRET!,
  );
  const ownerToken = jwt.sign(
    { userId: 'own-1', role: 'owner', orgId: 'org-1' },
    process.env.JWT_SECRET!,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects Razorpay webhook with invalid HMAC signature (400)', async () => {
    const res = await request(app)
      .post('/api/webhooks/razorpay')
      .set('x-razorpay-signature', 'bad_signature')
      .send({ event: 'payment.captured' });

    expect(res.status).toBe(400);
  });

  it('processes valid Razorpay payment.captured webhook and confirms booking (200)', async () => {
    const payload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_123', order_id: 'order_123' } } },
    });
    const sig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(payload)
      .digest('hex');

    mockPaymentFindUnique.mockResolvedValueOnce({
      id: 'p-1',
      bookingId: 'b-1',
      status: 'created',
      razorpayOrderId: 'order_123',
      booking: {
        id: 'b-1',
        status: 'pending',
        ticketTypeId: 'tt-1',
        buyerName: 'Rohan',
        buyerContact: 'rohan@test.com',
        amount: 499,
        qrPayload: null,
        ticketType: {
          name: 'VIP',
          eventId: 'ev-1',
          event: { title: 'Synapse', eventDate: new Date(Date.now() + 86400000) },
        },
      },
    });
    mockPaymentUpdate.mockResolvedValueOnce({});
    mockBookingFindUnique
      .mockResolvedValueOnce({ id: 'b-1', status: 'pending', ticketTypeId: 'tt-1', quantity: 1 })
      .mockResolvedValueOnce({ id: 'b-1', status: 'confirmed', qrPayload: 'signed.qr' });
    mockBookingUpdateMany.mockResolvedValueOnce({ count: 1 });

    const res = await request(app)
      .post('/api/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .send(payload);

    expect(res.status).toBe(200);
    expect(mockCancelHoldExpiry).toHaveBeenCalledWith('b-1');
    expect(mockEnqueueTicketEmail).toHaveBeenCalledTimes(1);
  });

  it('enforces first-scan-wins and flags cross-gate conflict in POST /api/gate/sync', async () => {
    const bookingId = '11111111-1111-1111-1111-111111111111';
    mockBookingFindMany.mockResolvedValue([
      {
        id: bookingId,
        status: 'confirmed',
        quantity: 1,
        ticketType: { event: { orgId: 'org-1' } },
        checkins: [
          {
            id: 'chk-1',
            scannedAt: new Date('2026-12-03T10:00:00Z'),
            gateLabel: 'Gate A',
            syncStatus: 'synced',
          },
        ],
      },
    ]);
    mockCheckinCreate.mockResolvedValueOnce({ id: 'chk-conflict' });

    const res = await request(app)
      .post('/api/gate/sync')
      .set('Authorization', `Bearer ${volunteerToken}`)
      .send({
        scans: [{ bookingId, scannedAt: '2026-12-03T10:05:00Z', gateLabel: 'Gate B' }],
      });

    expect(res.status).toBe(200);
    expect(res.body.conflictCount).toBe(1);
    expect(res.body.conflicts[0].gateLabel).toBe('Gate A');
  });

  it('blocks volunteers from organizer audit logs (403) and scopes owner audit logs by orgId', async () => {
    const volRes = await request(app)
      .get('/api/organizer/audit')
      .set('Authorization', `Bearer ${volunteerToken}`);
    expect(volRes.status).toBe(403);

    mockAuditFindMany.mockResolvedValueOnce([]);
    const ownerRes = await request(app)
      .get('/api/organizer/audit')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.status).toBe(200);
    expect(mockAuditFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { orgId: 'org-1' } }),
    );
  });
});
