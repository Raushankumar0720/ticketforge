import crypto from 'crypto';
import { env } from '../config/env';

export interface QrTokenPayload {
  bookingId: string;
  ticketTypeId: string;
  eventId: string;
  quantity?: number;
  nonce?: string;
  exp: number; // Unix timestamp in seconds
}

export type VerifyQrResult =
  | { valid: true; payload: QrTokenPayload }
  | { valid: false; reason: string };

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

export function signQrPayload(payload: QrTokenPayload, secret = env.JWT_SECRET): string {
  const data = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifyQrPayload(token: string, secret = env.JWT_SECRET): VerifyQrResult {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'Empty QR token' };
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, reason: 'Malformed QR token' };
  }

  const [data, sigB64] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(data).digest();
  let actualSig: Buffer;
  try {
    actualSig = base64UrlDecode(sigB64);
  } catch {
    return { valid: false, reason: 'Invalid signature encoding' };
  }

  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return { valid: false, reason: 'Invalid QR signature' };
  }

  try {
    const payload = JSON.parse(base64UrlDecode(data).toString('utf8')) as QrTokenPayload;
    if (!payload.bookingId || !payload.ticketTypeId || !payload.eventId || typeof payload.exp !== 'number') {
      return { valid: false, reason: 'Missing required QR payload fields' };
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec > payload.exp) {
      return { valid: false, reason: 'QR ticket has expired' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'Corrupted QR payload' };
  }
}
