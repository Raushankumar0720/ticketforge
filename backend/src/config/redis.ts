import IORedis from 'ioredis';
import { env } from './env';
import { logger } from './logger';

export const redis = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: true,
});

redis.on('error', (err) => {
  logger.error({ err: err.message }, 'Redis connection error');
});

export const KEYS = {
  idempotency: (key: string) => `idempotency:${key}`,
  eventSlug: (slug: string) => `event:slug:${slug}`,
};
