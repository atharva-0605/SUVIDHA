/**
 * SUVIDHA — Authentication, RBAC & Factory Membership Middleware
 *
 * Deny-by-default authorization: derives user identity, role, and factoryId
 * exclusively from verified JWT claims backed by active database membership.
 */

import { Request, Response, NextFunction } from 'express';
import { FactoryRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { verifyAccessToken, isTrustedOrigin, verifyCsrfDoubleSubmit } from '../utils/auth.js';

export interface AuthContext {
  userId: string;
  email: string;
  factoryId: string;
  membershipId: string;
  role: FactoryRole;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const claims = verifyAccessToken(token);

    // Re-verify active user and factory membership against DB (prevents stale revoked privileges)
    const membership = await prisma.factoryMembership.findUnique({
      where: { id: claims.membershipId },
      include: {
        user: { select: { id: true, email: true, isActive: true } },
        factory: { select: { id: true } },
      },
    });

    if (
      !membership ||
      !membership.isActive ||
      !membership.user.isActive ||
      membership.userId !== claims.sub ||
      membership.factoryId !== claims.factoryId
    ) {
      return res.status(401).json({ error: 'Session is no longer valid.' });
    }

    req.auth = {
      userId: membership.user.id,
      email: membership.user.email,
      factoryId: membership.factoryId,
      membershipId: membership.id,
      role: membership.role,
    };

    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token.' });
  }
}

export function requireRole(...allowedRoles: FactoryRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role privileges.' });
    }
    return next();
  };
}

/**
 * Ensures any client-supplied factory identifier (param/query/body) cannot escape req.auth.factoryId
 */
export function enforceFactoryScope(req: Request, res: Response, next: NextFunction) {
  if (!req.auth) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const suppliedFactoryId =
    (req.params?.factoryId as string | undefined) ||
    (req.query?.factoryId as string | undefined) ||
    (typeof req.body?.factoryId === 'string' ? req.body.factoryId : undefined) ||
    (typeof req.body?.factory_id === 'string' ? req.body.factory_id : undefined);

  if (suppliedFactoryId && suppliedFactoryId !== req.auth.factoryId) {
    return res.status(403).json({ error: 'Forbidden: cross-factory access is denied.' });
  }
  return next();
}

export function requireCsrfProtection(req: Request, res: Response, next: NextFunction) {
  if (!isTrustedOrigin(req)) {
    return res.status(403).json({ error: 'Forbidden: untrusted request origin.' });
  }
  if (!verifyCsrfDoubleSubmit(req)) {
    return res.status(403).json({ error: 'Forbidden: missing or invalid CSRF token.' });
  }
  return next();
}

/**
 * Gates legacy in-memory endpoints until Phase 2.3 completes factory-scoped DB isolation.
 */
export function requirePhase23Isolation(moduleName: string) {
  return (_req: Request, res: Response) => {
    return res.status(503).json({
      error: `${moduleName} endpoint is temporarily unavailable until Phase 2.3 factory-scoped database persistence is completed.`,
      phaseRequired: '2.3',
    });
  };
}
