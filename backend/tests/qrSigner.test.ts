process.env.DATABASE_URL = 'postgresql://postgres:password@localhost:5432/ticketforge';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_SECRET = 'test_secret_key_at_least_8_chars';
process.env.RAZORPAY_KEY_ID = 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_placeholder';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_placeholder';

import { signQrPayload, verifyQrPayload } from '../src/lib/qrSigner';

describe('qrSigner (offline pure-crypto HMAC-SHA256)', () => {
  const validPayload = {
    bookingId: '11111111-1111-1111-1111-111111111111',
    ticketTypeId: '22222222-2222-2222-2222-222222222222',
    eventId: '33333333-3333-3333-3333-333333333333',
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  it('signs and verifies a valid payload offline', () => {
    const token = signQrPayload(validPayload);
    const result = verifyQrPayload(token);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.payload).toEqual(validPayload);
    }
  });

  it('rejects a tampered payload', () => {
    const token = signQrPayload(validPayload);
    const [, sig] = token.split('.');
    const tamperedData = Buffer.from(
      JSON.stringify({ ...validPayload, bookingId: '99999999-9999-9999-9999-999999999999' }),
    ).toString('base64url');
    const result = verifyQrPayload(`${tamperedData}.${sig}`);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toBe('Invalid QR signature');
    }
  });

  it('rejects a tampered signature', () => {
    const token = signQrPayload(validPayload);
    const [data] = token.split('.');
    const result = verifyQrPayload(`${data}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`);
    expect(result.valid).toBe(false);
  });

  it('rejects an expired token', () => {
    const expiredToken = signQrPayload({
      ...validPayload,
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    const result = verifyQrPayload(expiredToken);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.reason).toBe('QR ticket has expired');
    }
  });

  it('rejects empty or malformed tokens', () => {
    expect(verifyQrPayload('')).toEqual({ valid: false, reason: 'Empty QR token' });
    expect(verifyQrPayload('not-a-valid-token')).toEqual({ valid: false, reason: 'Malformed QR token' });
  });
});
