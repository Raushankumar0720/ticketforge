import crypto from 'crypto';
import Razorpay from 'razorpay';
import { Booking, Payment } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { logger } from '../config/logger';

const isPlaceholderKey =
  env.RAZORPAY_KEY_ID.includes('placeholder') || env.RAZORPAY_KEY_ID === 'your_key_id';

if (env.NODE_ENV === 'production' && isPlaceholderKey) {
  throw new Error('RAZORPAY_KEY_ID cannot use a placeholder key in production');
}

const razorpayClient = isPlaceholderKey
  ? null
  : new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });

export interface RazorpayOrderResult {
  payment: Payment;
  orderId: string;
  amount: number; // in paise
  currency: string;
  keyId: string;
}

export async function createOrder(booking: Booking): Promise<RazorpayOrderResult> {
  const amountPaise = Math.round(Number(booking.amount) * 100);
  const currency = 'INR';

  let razorpayOrderId: string;

  if (razorpayClient) {
    const order = await razorpayClient.orders.create({
      amount: amountPaise,
      currency,
      receipt: booking.id,
    });
    razorpayOrderId = order.id;
  } else {
    // Local / stress-test fallback when placeholder Razorpay keys are used
    razorpayOrderId = `order_mock_${crypto.randomBytes(8).toString('hex')}`;
    logger.debug({ bookingId: booking.id, razorpayOrderId }, 'Created mock Razorpay order (placeholder key)');
  }

  const payment = await prisma.payment.create({
    data: {
      bookingId: booking.id,
      razorpayOrderId,
      amount: booking.amount,
      status: 'created',
    },
  });

  return {
    payment,
    orderId: razorpayOrderId,
    amount: amountPaise,
    currency,
    keyId: env.RAZORPAY_KEY_ID,
  };
}

export function verifyWebhookSignature(rawBody: Buffer | string, signature: string | undefined): boolean {
  if (!signature) return false;
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string | undefined,
): boolean {
  if (!signature || !orderId || !paymentId) return false;
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function markOrderExpired(bookingId: string) {
  await prisma.payment.updateMany({
    where: { bookingId, status: 'created' },
    data: { status: 'failed' },
  });
}

export async function issueRazorpayRefund(
  razorpayPaymentId: string,
  amountPaise: number,
  reason: string,
): Promise<{ refundId: string }> {
  if (!razorpayClient) {
    const mockId = `rfnd_mock_${crypto.randomBytes(6).toString('hex')}`;
    logger.info({ razorpayPaymentId, amountPaise, reason, mockId }, 'Issued mock Razorpay refund');
    return { refundId: mockId };
  }

  const refund = await razorpayClient.payments.refund(razorpayPaymentId, {
    amount: amountPaise,
    notes: { reason },
  });
  return { refundId: refund.id };
}

export async function fetchRecentSettlements(fromSec: number, toSec: number) {
  if (!razorpayClient) {
    logger.info('Skipping live Razorpay settlement poll (placeholder key)');
    return [] as Array<{ id: string; order_id?: string; settled_at?: number; amount: number }>;
  }
  const res = await razorpayClient.settlements.all({ from: fromSec, to: toSec, count: 100 });
  return (res as { items?: Array<{ id: string; order_id?: string; settled_at?: number; amount: number }> }).items ?? [];
}
