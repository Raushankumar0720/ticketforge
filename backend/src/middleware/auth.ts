import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { redis } from '../config/redis';
import { AppError } from './errorHandler';

export interface AuthPayload {
  userId: string;
  role: 'owner' | 'volunteer';
  orgId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRole?: 'owner' | 'volunteer';
      orgId?: string | null;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new AppError(401, 'Missing or invalid authorization header'));
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthPayload;

    if (env.NODE_ENV !== 'test') {
      const cacheKey = `auth:user:${decoded.userId}`;
      let activeUser: { id: string; role: string; orgId: string | null } | null = null;
      try {
        const cached = await redis.get(cacheKey);
        if (cached) activeUser = JSON.parse(cached);
      } catch {
        // Fallback to DB if Redis is unavailable
      }
      if (!activeUser) {
        activeUser = await prisma.user.findUnique({
          where: { id: decoded.userId },
          select: { id: true, role: true, orgId: true },
        });
        if (activeUser) {
          try {
            await redis.set(cacheKey, JSON.stringify(activeUser), 'EX', 60);
          } catch {
            // Non-fatal
          }
        }
      }
      if (!activeUser) {
        return next(new AppError(401, 'Account no longer active'));
      }
      req.userId = activeUser.id;
      req.userRole = activeUser.role === 'volunteer' ? 'volunteer' : 'owner';
      req.orgId = activeUser.orgId;
      return next();
    }

    req.userId = decoded.userId;
    req.userRole = decoded.role;
    req.orgId = decoded.orgId;
    next();
  } catch {
    next(new AppError(401, 'Invalid or expired token'));
  }
}

export function requireRole(...roles: Array<'owner' | 'volunteer'>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.userRole || !roles.includes(req.userRole)) {
      return next(new AppError(403, 'Insufficient permissions'));
    }
    next();
  };
}
