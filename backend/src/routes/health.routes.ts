import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { redis } from '../config/redis';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  const checks = { db: 'down', redis: 'down' };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.db = 'up';
  } catch {
    checks.db = 'down';
  }

  try {
    const pong = await redis.ping();
    checks.redis = pong === 'PONG' ? 'up' : 'down';
  } catch {
    checks.redis = 'down';
  }

  const healthy = checks.db === 'up' && checks.redis === 'up';
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    ...checks,
  });
});

export default router;
