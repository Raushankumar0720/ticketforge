process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres:password@localhost:5432/ticketforge';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_SECRET = 'test_secret_key_at_least_8_chars';
process.env.RAZORPAY_KEY_ID = 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_placeholder';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_placeholder';

import crypto from 'crypto';

const mockRedisGet = jest.fn();
const mockRedisSet = jest.fn();
const mockRedisDel = jest.fn();

jest.mock('../src/config/redis', () => ({
  redis: {
    get: (...args: unknown[]) => mockRedisGet(...args),
    set: (...args: unknown[]) => mockRedisSet(...args),
    del: (...args: unknown[]) => mockRedisDel(...args),
    on: jest.fn(),
  },
  KEYS: {
    idempotency: (k: string) => `idempotency:${k}`,
    eventSlug: (s: string) => `event:slug:${s}`,
  },
}));

const mockScheduleHoldExpiry = jest.fn();
const mockEnqueueTicketEmail = jest.fn();
jest.mock('../src/config/queue', () => ({
  scheduleHoldExpiry: (...args: unknown[]) => mockScheduleHoldExpiry(...args),
  enqueueTicketEmail: (...args: unknown[]) => mockEnqueueTicketEmail(...args),
}));

const mockFindUniqueTicketType = jest.fn();
const mockTransaction = jest.fn();
const mockAuditCreate = jest.fn();

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    ticketType: {
      findUnique: (...args: unknown[]) => mockFindUniqueTicketType(...args),
    },
    auditLog: {
      create: (...args: unknown[]) => mockAuditCreate(...args),
    },
    $transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}));

import { createBooking } from '../src/services/bookingService';

describe('bookingService.createBooking (core + edge cases)', () => {
  const baseInput = {
    ticketTypeId: 'tt-1',
    buyerName: 'Asha',
    buyerContact: '9999999999',
    quantity: 1,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns replayed response when idempotency key and payload match', async () => {
    const requestHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(baseInput))
      .digest('hex');

    mockRedisGet.mockResolvedValueOnce(
      JSON.stringify({ booking: { id: 'b-1', status: 'pending' }, payment: null, requestHash }),
    );

    const res = await createBooking(baseInput, 'idem-1');
    expect(res.replayed).toBe(true);
    expect(res.booking.id).toBe('b-1');
    expect(mockFindUniqueTicketType).not.toHaveBeenCalled();
  });

  it('throws 422 when idempotency key is reused with a different payload', async () => {
    const differentHash = crypto
      .createHash('sha256')
      .update(JSON.stringify({ ...baseInput, quantity: 3 }))
      .digest('hex');

    mockRedisGet.mockResolvedValueOnce(
      JSON.stringify({ booking: { id: 'b-1' }, payment: null, requestHash: differentHash }),
    );

    await expect(createBooking(baseInput, 'idem-1')).rejects.toMatchObject({
      statusCode: 422,
    });
  });

  it('throws 400 when event is draft/closed', async () => {
    mockRedisGet.mockResolvedValueOnce(null);
    const now = Date.now();
    mockFindUniqueTicketType.mockResolvedValueOnce({
      id: 'tt-1',
      eventId: 'ev-1',
      price: 199,
      quantityCap: 10,
      saleStart: new Date(now - 10000),
      saleEnd: new Date(now + 100000),
      event: { id: 'ev-1', status: 'draft', eventDate: new Date(now + 200000) },
    });

    await expect(createBooking(baseInput, 'idem-draft')).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('throws 400 when ticket sales window is closed', async () => {
    mockRedisGet.mockResolvedValueOnce(null);
    const now = Date.now();
    mockFindUniqueTicketType.mockResolvedValueOnce({
      id: 'tt-1',
      eventId: 'ev-1',
      price: 199,
      quantityCap: 10,
      saleStart: new Date(now - 100000),
      saleEnd: new Date(now - 1000), // already ended
      event: { id: 'ev-1', status: 'live', eventDate: new Date(now + 200000) },
    });

    await expect(createBooking(baseInput, 'idem-closed')).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('throws 409 Sold out when active bookings reach quantityCap', async () => {
    mockRedisGet.mockResolvedValueOnce(null);
    const now = Date.now();
    mockFindUniqueTicketType.mockResolvedValueOnce({
      id: 'tt-1',
      eventId: 'ev-1',
      name: 'Day 1',
      price: 199,
      quantityCap: 5,
      saleStart: new Date(now - 10000),
      saleEnd: new Date(now + 100000),
      event: { id: 'ev-1', status: 'live', eventDate: new Date(now + 200000) },
    });

    mockTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([]),
        booking: {
          aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 5 } }),
        },
      };
      return cb(tx);
    });

    await expect(createBooking(baseInput, 'idem-soldout')).rejects.toMatchObject({
      statusCode: 409,
      message: 'Sold out',
    });
  });

  it('confirms free tickets (price=0) immediately with QR and skips hold expiry', async () => {
    mockRedisGet.mockResolvedValueOnce(null);
    const now = Date.now();
    mockFindUniqueTicketType.mockResolvedValueOnce({
      id: 'tt-free',
      eventId: 'ev-1',
      name: 'Free Entry',
      price: 0,
      quantityCap: 50,
      saleStart: new Date(now - 10000),
      saleEnd: new Date(now + 100000),
      event: {
        id: 'ev-1',
        orgId: 'org-1',
        title: 'TechFest',
        slug: 'techfest-1',
        status: 'live',
        eventDate: new Date(now + 200000),
      },
    });

    mockTransaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([]),
        booking: {
          aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 0 } }),
          create: jest.fn().mockResolvedValue({
            id: 'b-free-1',
            buyerName: 'Asha',
            buyerContact: '9999999999',
            amount: 0,
            status: 'confirmed',
          }),
          update: jest.fn().mockImplementation(async ({ data }: { data: { qrPayload: string } }) => ({
            id: 'b-free-1',
            buyerName: 'Asha',
            buyerContact: '9999999999',
            amount: 0,
            status: 'confirmed',
            qrPayload: data.qrPayload,
          })),
        },
      };
      return cb(tx);
    });

    const res = await createBooking({ ...baseInput, ticketTypeId: 'tt-free' }, 'idem-free');
    expect(res.booking.status).toBe('confirmed');
    expect(res.booking.qrPayload).toBeTruthy();
    expect(res.payment).toBeNull();
    expect(mockEnqueueTicketEmail).toHaveBeenCalledTimes(1);
    expect(mockScheduleHoldExpiry).not.toHaveBeenCalled();
    expect(mockRedisDel).toHaveBeenCalledWith('event:slug:techfest-1');
  });
});
