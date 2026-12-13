import { logger } from '../config/logger';

export function logGateSyncSummary(syncedCount: number, conflictCount: number) {
  if (conflictCount > 0) {
    logger.warn({ syncedCount, conflictCount }, 'Gate sync completed with duplicate scan conflicts');
  } else {
    logger.info({ syncedCount }, 'Gate sync completed cleanly');
  }
}
