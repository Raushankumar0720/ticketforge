import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimiter';
import { AppError } from '../middleware/errorHandler';
import { logAudit } from '../services/auditService';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(6).max(100),
  organizationName: z.string().trim().min(2).max(120),
  accountType: z.enum(['activity_fund', 'society', 'vendor_route']).default('activity_fund'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const createVolunteerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(6).max(100),
});

function signToken(payload: { userId: string; role: 'owner' | 'volunteer'; orgId: string | null }) {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

router.post('/register', authLimiter, validate(registerSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password, organizationName, accountType } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(409, 'Email is already registered');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { org, user } = await prisma.$transaction(async (tx) => {
      const createdOrg = await tx.organization.create({
        data: {
          name: organizationName,
          accountType,
          kycStatus: 'pending',
        },
      });

      const createdUser = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: 'owner',
          orgId: createdOrg.id,
        },
      });

      return { org: createdOrg, user: createdUser };
    });

    await logAudit({
      actor: user.id,
      action: 'user.registered',
      entity: 'Organization',
      entityId: org.id,
      metadata: { accountType },
    });

    const token = signToken({ userId: user.id, role: 'owner', orgId: org.id });
    res.status(201).json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, orgId: user.orgId },
      organization: org,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, validate(loginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({
      where: { email },
      include: { org: true },
    });

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new AppError(401, 'Invalid email or password');
    }

    const role = user.role === 'volunteer' ? 'volunteer' : 'owner';
    const token = signToken({ userId: user.id, role, orgId: user.orgId });

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, orgId: user.orgId },
      organization: user.org,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        orgId: true,
        org: true,
      },
    });
    if (!user) throw new AppError(404, 'User not found');
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/volunteers',
  authenticate,
  requireRole('owner'),
  validate(createVolunteerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.orgId) throw new AppError(400, 'Organizer account required');
      const { name, email, password } = req.body;

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) throw new AppError(409, 'Email is already registered');

      const passwordHash = await bcrypt.hash(password, 10);
      const volunteer = await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: 'volunteer',
          orgId: req.orgId,
        },
        select: { id: true, name: true, email: true, role: true, orgId: true },
      });

      await logAudit({
        actor: req.userId!,
        action: 'volunteer.created',
        entity: 'User',
        entityId: volunteer.id,
      });

      res.status(201).json({ volunteer });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  '/volunteers',
  authenticate,
  requireRole('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.orgId) throw new AppError(400, 'Organizer account required');
      const volunteers = await prisma.user.findMany({
        where: { orgId: req.orgId, role: 'volunteer' },
        select: { id: true, name: true, email: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      });

      const stats = volunteers.length
        ? await prisma.checkin.groupBy({
            by: ['scannedBy', 'syncStatus'],
            where: { scannedBy: { in: volunteers.map((v) => v.id) } },
            _count: { id: true },
            _max: { scannedAt: true },
          })
        : [];

      const enriched = volunteers.map((v) => {
        const rows = stats.filter((s) => s.scannedBy === v.id);
        const admittedCount = rows
          .filter((r) => r.syncStatus === 'synced')
          .reduce((sum, r) => sum + r._count.id, 0);
        const conflictCount = rows
          .filter((r) => r.syncStatus === 'conflict')
          .reduce((sum, r) => sum + r._count.id, 0);
        const lastScanAt = rows.reduce<Date | null>((latest, r) => {
          const d = r._max.scannedAt;
          if (!d) return latest;
          return !latest || d > latest ? d : latest;
        }, null);

        return {
          ...v,
          admittedCount,
          conflictCount,
          lastScanAt,
        };
      });

      res.json({ volunteers: enriched });
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  '/volunteers/:volunteerId',
  authenticate,
  requireRole('owner'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.orgId) throw new AppError(400, 'Organizer account required');
      const vol = await prisma.user.findUnique({ where: { id: req.params.volunteerId } });
      if (!vol || vol.orgId !== req.orgId || vol.role !== 'volunteer') {
        throw new AppError(404, 'Volunteer not found');
      }
      await prisma.user.delete({ where: { id: vol.id } });
      await logAudit({
        orgId: req.orgId,
        actor: req.userId!,
        action: 'volunteer.deleted',
        entity: 'User',
        entityId: vol.id,
      });
      res.json({ deleted: true, id: vol.id });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
