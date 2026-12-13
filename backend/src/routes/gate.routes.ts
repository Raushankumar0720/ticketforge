import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { redis, KEYS } from '../config/redis';
import { env } from '../config/env';
import { authenticate, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { AppError } from '../middleware/errorHandler';
import { logAudit } from '../services/auditService';
import { signQrPayload, verifyQrPayload } from '../lib/qrSigner';

const router = Router();

router.use(authenticate, requireRole('volunteer', 'owner'));

// GET /api/gate/manifest?eventId=...
router.get('/manifest', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const eventId = String(req.query.eventId || '');
    if (!eventId) throw new AppError(400, 'eventId query parameter is required');

    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || event.orgId !== req.orgId) {
      throw new AppError(404, 'Event not found');
    }

    const bookings = await prisma.booking.findMany({
      where: {
        status: 'confirmed',
        ticketType: { eventId },
      },
      include: {
        ticketType: { select: { name: true } },
        checkins: {
          where: { syncStatus: 'synced' },
          orderBy: { scannedAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const manifest = bookings.map((b) => ({
      bookingId: b.id,
      qrPayload: b.qrPayload,
      buyerName: b.buyerName,
      buyerContact: b.buyerContact,
      ticketTypeName: b.ticketType.name,
      quantity: b.quantity,
      checkedInCount: b.checkins.length,
      alreadyCheckedIn: b.checkins.length >= b.quantity,
      firstScannedAt: b.checkins[0]?.scannedAt ?? null,
    }));

    const payload = {
      eventId: event.id,
      eventTitle: event.title,
      generatedAt: new Date().toISOString(),
      count: manifest.length,
      attendees: manifest,
    };

    const etag = `"${crypto.createHash('sha256').update(JSON.stringify(manifest)).digest('hex')}"`;
    if (req.header('If-None-Match') === etag) {
      return res.status(304).end();
    }

    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'private, max-age=30');
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

const syncBatchSchema = z.object({
  scans: z
    .array(
      z.object({
        bookingId: z.string().uuid(),
        scannedAt: z.coerce.date(),
        gateLabel: z.string().max(50).optional(),
      }),
    )
    .min(1)
    .max(500),
});

// POST /api/gate/sync
router.post('/sync', validate(syncBatchSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { scans } = req.body as z.infer<typeof syncBatchSchema>;

    const synced: Array<{ bookingId: string; checkinId: string }> = [];
    const conflicts: Array<{ bookingId: string; checkinId: string; firstScannedAt: Date; gateLabel: string | null }> = [];
    const ignoredDuplicates: string[] = [];

    // Batch-fetch all referenced bookings + existing check-ins upfront (eliminates N+1 query storm)
    const uniqueBookingIds = Array.from(new Set(scans.map((s) => s.bookingId)));
    const bookings = await prisma.booking.findMany({
      where: { id: { in: uniqueBookingIds } },
      include: {
        ticketType: { include: { event: true } },
        checkins: { orderBy: { scannedAt: 'asc' } },
      },
    });
    const bookingMap = new Map(bookings.map((b) => [b.id, b]));

    for (const scan of scans) {
      const booking = bookingMap.get(scan.bookingId);

      if (!booking || booking.ticketType.event.orgId !== req.orgId) {
        continue;
      }

      if (booking.status !== 'confirmed') {
        const invalidRow = await prisma.checkin.create({
          data: {
            bookingId: scan.bookingId,
            scannedBy: req.userId,
            scannedAt: scan.scannedAt,
            gateLabel: scan.gateLabel ?? null,
            syncStatus: 'conflict',
          },
        });
        conflicts.push({
          bookingId: scan.bookingId,
          checkinId: invalidRow.id,
          firstScannedAt: scan.scannedAt,
          gateLabel: `INVALID STATUS (${booking.status})`,
        });
        await logAudit({
          orgId: req.orgId,
          actor: req.userId!,
          action: 'gate.checkin_invalid_status',
          entity: 'Checkin',
          entityId: invalidRow.id,
          metadata: { bookingId: scan.bookingId, bookingStatus: booking.status, gateLabel: scan.gateLabel },
        });
        continue;
      }

      // Idempotency: exact same scan already recorded? Skip without creating duplicate row
      const exactMatch = booking.checkins.find(
        (c) =>
          new Date(c.scannedAt).getTime() === new Date(scan.scannedAt).getTime() &&
          (c.gateLabel ?? null) === (scan.gateLabel ?? null),
      );
      if (exactMatch) {
        ignoredDuplicates.push(scan.bookingId);
        continue;
      }

      // Multi-ticket partial check-in: admit up to booking.quantity synced scans
      const syncedCheckins = booking.checkins.filter((c) => c.syncStatus === 'synced');

      if (syncedCheckins.length >= booking.quantity) {
        const firstCheckin = syncedCheckins[0];
        const conflictRow = await prisma.checkin.create({
          data: {
            bookingId: scan.bookingId,
            scannedBy: req.userId,
            scannedAt: scan.scannedAt,
            gateLabel: scan.gateLabel ?? null,
            syncStatus: 'conflict',
          },
        });
        booking.checkins.push(conflictRow);
        conflicts.push({
          bookingId: scan.bookingId,
          checkinId: conflictRow.id,
          firstScannedAt: firstCheckin.scannedAt,
          gateLabel: firstCheckin.gateLabel,
        });

        await logAudit({
          orgId: req.orgId,
          actor: req.userId!,
          action: 'gate.checkin_conflict',
          entity: 'Checkin',
          entityId: conflictRow.id,
          metadata: { bookingId: scan.bookingId, gateLabel: scan.gateLabel },
        });
      } else {
        const row = await prisma.checkin.create({
          data: {
            bookingId: scan.bookingId,
            scannedBy: req.userId,
            scannedAt: scan.scannedAt,
            gateLabel: scan.gateLabel ?? null,
            syncStatus: 'synced',
          },
        });
        booking.checkins.push(row);
        synced.push({ bookingId: scan.bookingId, checkinId: row.id });

        await logAudit({
          orgId: req.orgId,
          actor: req.userId!,
          action: 'gate.checkin_synced',
          entity: 'Checkin',
          entityId: row.id,
          metadata: { bookingId: scan.bookingId, gateLabel: scan.gateLabel },
        });
      }
    }

    res.json({
      syncedCount: synced.length,
      conflictCount: conflicts.length,
      ignoredDuplicatesCount: ignoredDuplicates.length,
      synced,
      conflicts,
    });
  } catch (err) {
    next(err);
  }
});

const boxOfficeSchema = z.object({
  ticketTypeId: z.string().uuid(),
  buyerName: z.string().trim().min(2).max(120),
  buyerContact: z.string().trim().min(5).max(120),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  paymentMethod: z.enum(['cash', 'counter_upi']).default('cash'),
  autoAdmit: z.boolean().default(true),
  gateLabel: z.string().max(50).optional(),
});

// On-spot Box Office / Walk-in cash or counter-UPI pass minting
router.post('/box-office', validate(boxOfficeSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = req.body as z.infer<typeof boxOfficeSchema>;
    const ticketType = await prisma.ticketType.findUnique({
      where: { id: input.ticketTypeId },
      include: { event: true },
    });
    if (!ticketType || ticketType.event.orgId !== req.orgId) {
      throw new AppError(404, 'Ticket tier not found');
    }

    const totalAmount = new Prisma.Decimal(ticketType.price).mul(input.quantity);
    const normalizedContact = input.buyerContact.trim().toLowerCase();

    const booking = await prisma.$transaction(async (tx) => {
      if (env.LOCK_MODE !== 'off') {
        await tx.$queryRaw`SELECT id FROM ticket_types WHERE id = ${input.ticketTypeId} FOR UPDATE`;
      }

      const agg = await tx.booking.aggregate({
        where: {
          ticketTypeId: input.ticketTypeId,
          status: { in: ['pending', 'confirmed', 'refund_requested'] },
        },
        _sum: { quantity: true },
      });
      const activeCount = agg._sum.quantity ?? 0;
      if (activeCount + input.quantity > ticketType.quantityCap) {
        throw new AppError(409, 'Tier is sold out');
      }

      const created = await tx.booking.create({
        data: {
          ticketTypeId: input.ticketTypeId,
          buyerName: input.buyerName.trim(),
          buyerContact: normalizedContact,
          quantity: input.quantity,
          amount: totalAmount,
          ...( { paymentMethod: input.paymentMethod } as any ),
          status: 'confirmed',
        },
      });

      const exp = Math.floor(ticketType.event.eventDate.getTime() / 1000) + 24 * 3600;
      const qrPayload = signQrPayload({
        bookingId: created.id,
        ticketTypeId: ticketType.id,
        eventId: ticketType.eventId,
        quantity: created.quantity,
        exp,
      });

      const updated = await tx.booking.update({
        where: { id: created.id },
        data: { qrPayload },
      });

      if (input.autoAdmit) {
        await tx.checkin.create({
          data: {
            bookingId: updated.id,
            scannedBy: req.userId,
            scannedAt: new Date(),
            gateLabel: input.gateLabel || 'Box Office',
            syncStatus: 'synced',
          },
        });
      }

      return updated;
    });

    try {
      await redis.del(KEYS.eventSlug(ticketType.event.slug));
    } catch {
      // Non-fatal cache invalidation
    }

    await logAudit({
      orgId: req.orgId,
      actor: req.userId!,
      action: 'booking.box_office_issued',
      entity: 'Booking',
      entityId: booking.id,
      metadata: {
        paymentMethod: input.paymentMethod,
        quantity: input.quantity,
        amount: totalAmount.toString(),
        autoAdmit: input.autoAdmit,
      },
    });

    res.status(201).json({ booking });
  } catch (err) {
    next(err);
  }
});

// Pure crypto verification endpoint (useful for debugging QR tokens)
router.post('/verify', (req: Request, res: Response) => {
  const { qrPayload } = req.body as { qrPayload?: string };
  const result = verifyQrPayload(qrPayload || '');
  res.json(result);
});

export default router;
