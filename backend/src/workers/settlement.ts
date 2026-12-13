import { Worker } from 'bullmq';
import { redis } from '../config/redis';
import { SETTLEMENT_QUEUE, settlementQueue } from '../config/queue';
import { prisma } from '../lib/prisma';
import { fetchRecentSettlements } from '../services/payment';
import { logger } from '../config/logger';

export async function syncDailySettlements() {
  const toSec = Math.floor(Date.now() / 1000);
  const fromSec = toSec - 24 * 3600;

  const settlements = await fetchRecentSettlements(fromSec, toSec);
  let matched = 0;
  let unmatched = 0;

  for (const s of settlements) {
    if (!s.order_id) {
      unmatched++;
      logger.error({ settlementId: s.id, amount: s.amount }, 'UNMATCHED SETTLEMENT: missing order_id');
      continue;
    }

    const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: s.order_id } });
    if (!payment) {
      unmatched++;
      logger.error(
        { settlementId: s.id, orderId: s.order_id, amount: s.amount },
        'UNMATCHED SETTLEMENT: no matching Payment record in DB',
      );
      continue;
    }

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        settledAt: s.settled_at ? new Date(s.settled_at * 1000) : new Date(),
      },
    });
    matched++;
  }

  logger.info({ total: settlements.length, matched, unmatched }, 'Daily settlement sync finished');
  return { total: settlements.length, matched, unmatched };
}

export async function startSettlementWorker() {
  // Repeatable daily job at 06:00 AM
  await settlementQueue.add(
    'daily-settlement-sync',
    {},
    {
      repeat: { pattern: '0 6 * * *' },
      jobId: 'daily-settlement-0600',
      removeOnComplete: true,
    },
  );

  const worker = new Worker(
    SETTLEMENT_QUEUE,
    async () => syncDailySettlements(),
    {
      connection: redis,
      concurrency: 1,
      drainDelay: 30,
      stalledInterval: 120000,
    },
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Settlement worker failed');
  });

  return worker;
}
