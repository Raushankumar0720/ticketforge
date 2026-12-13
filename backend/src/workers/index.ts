import { logger } from '../config/logger';
import { prisma } from '../lib/prisma';
import { redis } from '../config/redis';
import { startHoldExpiryWorker } from './holdExpiry';
import { startEmailWorker } from './email';
import { startSettlementWorker } from './settlement';

async function bootstrapWorkers() {
  logger.info('Starting TicketForge BullMQ workers...');
  const workers = [
    startHoldExpiryWorker(),
    startEmailWorker(),
    await startSettlementWorker(),
  ];
  logger.info('All BullMQ workers are running');

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down workers gracefully...');
    await Promise.allSettled(workers.map((w) => w.close()));
    await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrapWorkers().catch((err) => {
  logger.error({ err }, 'Worker bootstrap failed');
  process.exit(1);
});
