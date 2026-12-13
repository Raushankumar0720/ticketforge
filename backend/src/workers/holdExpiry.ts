import { Worker, Job } from 'bullmq';
import { redis, KEYS } from '../config/redis';
import { HOLD_EXPIRY_QUEUE } from '../config/queue';
import { prisma } from '../lib/prisma';
import { markOrderExpired } from '../services/payment';
import { notifyNextWaitlist } from '../services/bookingService';
import { logAudit } from '../services/auditService';
import { logger } from '../config/logger';

async function expirePendingBooking(bookingId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { ticketType: { include: { event: { select: { slug: true } } } } },
  });
  if (!booking || booking.status !== 'pending') {
    return { skipped: true, status: booking?.status };
  }

  // Atomic conditional update so a simultaneous payment confirmation is never overwritten
  const updated = await prisma.booking.updateMany({
    where: { id: bookingId, status: 'pending' },
    data: { status: 'expired' },
  });
  if (updated.count === 0) {
    return { skipped: true, status: 'already_transitioned' };
  }

  if (booking.promoCodeId) {
    await prisma.promoCode.updateMany({
      where: { id: booking.promoCodeId, usedCount: { gt: 0 } },
      data: { usedCount: { decrement: 1 } },
    });
  }

  await markOrderExpired(bookingId);
  try {
    await notifyNextWaitlist(booking.ticketTypeId);
  } catch {
    // Non-fatal waitlist notification
  }
  try {
    if (booking.ticketType?.event?.slug) {
      await redis.del(KEYS.eventSlug(booking.ticketType.event.slug));
    }
  } catch {
    // Non-fatal cache invalidation
  }
  await logAudit({
    actor: 'system_hold_expiry',
    action: 'booking.expired',
    entity: 'Booking',
    entityId: bookingId,
  });

  logger.info({ bookingId }, 'Expired unpaid booking hold and cancelled order');
  return { expired: true };
}

export function startHoldExpiryWorker() {
  const worker = new Worker<{ bookingId: string }>(
    HOLD_EXPIRY_QUEUE,
    async (job: Job<{ bookingId: string }>) => expirePendingBooking(job.data.bookingId),
    {
      connection: redis,
      concurrency: 2,
      drainDelay: 30,
      stalledInterval: 120000,
    },
  );

  // Fallback sweep every 2 minutes in case Redis restarted and dropped delayed jobs
  const sweepTimer = setInterval(async () => {
    try {
      const overdue = await prisma.booking.findMany({
        where: { status: 'pending', expiresAt: { lt: new Date() } },
        select: { id: true },
        take: 50,
      });
      for (const b of overdue) {
        await expirePendingBooking(b.id);
      }
    } catch (err: any) {
      logger.warn({ err: err?.message }, 'Hold expiry fallback sweep error');
    }
  }, 120_000);
  sweepTimer.unref();

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Hold expiry job failed');
  });

  return worker;
}
