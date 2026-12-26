/**
 * SUVIDHA — Authentication, Factory Onboarding, Invitations & Membership API
 *
 * Security notes:
 * - bcryptjs password hashing (cost 12)
 * - Short-lived JWT access tokens (Authorization: Bearer)
 * - Rotated opaque refresh tokens stored strictly as SHA-256 hashes in RefreshSession
 * - HttpOnly refresh cookie + double-submit CSRF cookie/header + Origin validation
 * - Atomic factory + initial SENIOR registration
 * - Single-use, expiring, SHA-256-hashed OPERATOR invitations
 * - Rate limiting on auth endpoints
 * - Zero secrets, hashes, or raw tokens in logs or unintended responses
 */

import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { FactoryRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import {
  REFRESH_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  generateOpaqueToken,
  generateCsrfToken,
  hashToken,
  signAccessToken,
  setAuthCookies,
  clearAuthCookies,
  getRefreshTtlMs,
  getInvitationTtlMs,
} from '../utils/auth.js';
import {
  registerFactorySchema,
  loginSchema,
  createInvitationSchema,
  acceptInvitationSchema,
  updateMembershipSchema,
  isValidUdyamFormat,
} from '../utils/validation.js';
import {
  authenticate,
  requireRole,
  requireCsrfProtection,
  enforceFactoryScope,
} from '../middleware/auth.js';

const router = Router();

const authStrictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const authRefreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many session refresh requests. Please try again later.' },
});

function sanitizeUser(user: { id: string; email: string; fullName: string; isActive: boolean; createdAt: Date }) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

function sanitizeFactory(factory: {
  id: string;
  name: string;
  industry: string;
  location: string;
  state: string | null;
  employeeCount: number | null;
  turnoverBand: string | null;
  exportsToEu: boolean;
  monthlyKwh: number | null;
  udyamNumber: string | null;
  udyamFormatValid: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: factory.id,
    name: factory.name,
    industry: factory.industry,
    location: factory.location,
    state: factory.state,
    employeeCount: factory.employeeCount,
    turnoverBand: factory.turnoverBand,
    exportsToEu: factory.exportsToEu,
    monthlyKwh: factory.monthlyKwh,
    udyamNumber: factory.udyamNumber,
    udyamFormatValid: factory.udyamFormatValid,
    udyamVerificationStatus: factory.udyamNumber
      ? 'format_only_not_gov_verified'
      : 'not_provided',
    createdAt: factory.createdAt,
    updatedAt: factory.updatedAt,
  };
}

async function issueSession(
  req: Request,
  res: Response,
  user: { id: string; email: string; fullName: string; isActive: boolean; createdAt: Date },
  factory: Parameters<typeof sanitizeFactory>[0],
  membership: { id: string; role: FactoryRole }
) {
  const rawRefresh = generateOpaqueToken();
  const refreshHash = hashToken(rawRefresh);
  const csrfToken = generateCsrfToken();

  await prisma.refreshSession.create({
    data: {
      userId: user.id,
      factoryId: factory.id,
      tokenHash: refreshHash,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 255) : null,
      ipAddress: req.ip ? req.ip.slice(0, 64) : null,
      expiresAt: new Date(Date.now() + getRefreshTtlMs()),
    },
  });

  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    factoryId: factory.id,
    membershipId: membership.id,
    role: membership.role,
  });

  setAuthCookies(res, rawRefresh, csrfToken);

  return {
    accessToken,
    csrfToken,
    user: sanitizeUser(user),
    factory: sanitizeFactory(factory),
    membership: {
      id: membership.id,
      role: membership.role,
    },
  };
}

/**
 * POST /api/auth/register-factory
 * Atomic creation of Factory + initial SENIOR User + FactoryMembership
 */
router.post('/register-factory', authStrictLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = registerFactorySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const normalizedUdyam = data.udyamNumber && data.udyamNumber.trim() !== ''
      ? data.udyamNumber.trim().toUpperCase()
      : null;

    const existingUser = await prisma.user.findUnique({ where: { email: data.seniorEmail } });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    if (normalizedUdyam) {
      const existingFactory = await prisma.factory.findUnique({ where: { udyamNumber: normalizedUdyam } });
      if (existingFactory) {
        return res.status(409).json({ error: 'A factory with this UDYAM number is already registered.' });
      }
    }

    const passwordHash = await hashPassword(data.seniorPassword);

    const created = await prisma.$transaction(async (tx) => {
      const factory = await tx.factory.create({
        data: {
          name: data.factoryName,
          industry: data.industry,
          location: data.location,
          state: data.state || null,
          employeeCount: data.employeeCount ?? null,
          turnoverBand: data.turnoverBand || null,
          exportsToEu: data.exportsToEu ?? false,
          monthlyKwh: data.monthlyKwh ?? null,
          udyamNumber: normalizedUdyam,
          udyamFormatValid: isValidUdyamFormat(normalizedUdyam),
        },
      });

      const user = await tx.user.create({
        data: {
          email: data.seniorEmail,
          passwordHash,
          fullName: data.seniorFullName,
          isActive: true,
        },
      });

      const membership = await tx.factoryMembership.create({
        data: {
          userId: user.id,
          factoryId: factory.id,
          role: FactoryRole.SENIOR,
          isActive: true,
        },
      });

      return { factory, user, membership };
    });

    const session = await issueSession(req, res, created.user, created.factory, created.membership);
    return res.status(201).json({
      message: 'Factory and initial Senior account registered successfully.',
      ...session,
    });
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return res.status(409).json({ error: 'Duplicate account or factory registration detected.' });
    }
    console.error('[Auth] register-factory error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to register factory.' });
  }
});

/**
 * POST /api/auth/login
 * Authenticate existing user and issue access JWT + rotated HttpOnly refresh cookie
 */
router.post('/login', authStrictLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password, factoryId } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          where: { isActive: true },
          include: { factory: true },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const validPassword = await verifyPassword(password, user.passwordHash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.memberships.length === 0) {
      return res.status(403).json({ error: 'No active factory membership found for this account.' });
    }

    let selectedMembership = user.memberships[0];
    if (factoryId) {
      const matched = user.memberships.find((m) => m.factoryId === factoryId);
      if (!matched) {
        return res.status(403).json({ error: 'Access to the requested factory is denied.' });
      }
      selectedMembership = matched;
    }

    const session = await issueSession(req, res, user, selectedMembership.factory, selectedMembership);
    return res.json(session);
  } catch (err: any) {
    console.error('[Auth] login error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Authentication failed.' });
  }
});

/**
 * POST /api/auth/refresh
 * Rotate HttpOnly refresh token (with CSRF double-submit check + reuse detection)
 */
router.post('/refresh', authRefreshLimiter, requireCsrfProtection, async (req: Request, res: Response) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh || typeof rawRefresh !== 'string') {
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Refresh token missing.' });
    }

    const tokenHash = hashToken(rawRefresh);
    const existing = await prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        user: true,
        factory: true,
      },
    });

    if (!existing) {
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Invalid refresh session.' });
    }

    // Reuse detection: revoked token presented again -> revoke all sessions for this user+factory
    if (existing.revokedAt) {
      await prisma.refreshSession.updateMany({
        where: {
          userId: existing.userId,
          factoryId: existing.factoryId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Refresh session revoked. Please sign in again.' });
    }

    if (existing.expiresAt.getTime() <= Date.now() || !existing.user.isActive) {
      await prisma.refreshSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Refresh session expired.' });
    }

    const membership = await prisma.factoryMembership.findUnique({
      where: {
        userId_factoryId: {
          userId: existing.userId,
          factoryId: existing.factoryId,
        },
      },
    });

    if (!membership || !membership.isActive) {
      await prisma.refreshSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      clearAuthCookies(res);
      return res.status(401).json({ error: 'Factory membership is no longer active.' });
    }

    const newRawRefresh = generateOpaqueToken();
    const newRefreshHash = hashToken(newRawRefresh);
    const newCsrfToken = generateCsrfToken();

    await prisma.$transaction(async (tx) => {
      const nextSession = await tx.refreshSession.create({
        data: {
          userId: existing.userId,
          factoryId: existing.factoryId,
          tokenHash: newRefreshHash,
          userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 255) : null,
          ipAddress: req.ip ? req.ip.slice(0, 64) : null,
          expiresAt: new Date(Date.now() + getRefreshTtlMs()),
        },
      });

      await tx.refreshSession.update({
        where: { id: existing.id },
        data: {
          revokedAt: new Date(),
          replacedBySessionId: nextSession.id,
        },
      });
    });

    const accessToken = signAccessToken({
      sub: existing.user.id,
      email: existing.user.email,
      factoryId: existing.factory.id,
      membershipId: membership.id,
      role: membership.role,
    });

    setAuthCookies(res, newRawRefresh, newCsrfToken);

    return res.json({
      accessToken,
      csrfToken: newCsrfToken,
      user: sanitizeUser(existing.user),
      factory: sanitizeFactory(existing.factory),
      membership: {
        id: membership.id,
        role: membership.role,
      },
    });
  } catch (err: any) {
    clearAuthCookies(res);
    console.error('[Auth] refresh error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to refresh session.' });
  }
});

/**
 * POST /api/auth/logout
 * Revoke current refresh session and clear auth cookies
 */
router.post('/logout', authRefreshLimiter, requireCsrfProtection, async (req: Request, res: Response) => {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawRefresh && typeof rawRefresh === 'string') {
      await prisma.refreshSession.updateMany({
        where: {
          tokenHash: hashToken(rawRefresh),
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    }
    clearAuthCookies(res);
    return res.json({ message: 'Signed out successfully.' });
  } catch (err: any) {
    clearAuthCookies(res);
    console.error('[Auth] logout error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to sign out.' });
  }
});

/**
 * GET /api/auth/me
 * Return authenticated user profile, active role, and factory details
 */
router.get('/me', authenticate, async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const membership = await prisma.factoryMembership.findUnique({
      where: { id: auth.membershipId },
      include: {
        user: true,
        factory: true,
      },
    });
    if (!membership || !membership.isActive || !membership.user.isActive) {
      return res.status(401).json({ error: 'Session is no longer valid.' });
    }
    return res.json({
      user: sanitizeUser(membership.user),
      factory: sanitizeFactory(membership.factory),
      membership: {
        id: membership.id,
        role: membership.role,
        joinedAt: membership.joinedAt,
      },
    });
  } catch (err: any) {
    console.error('[Auth] me error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch profile.' });
  }
});

/**
 * POST /api/auth/invitations
 * SENIOR only: generate single-use, expiring OPERATOR invitation
 */
router.post(
  '/invitations',
  authenticate,
  requireRole(FactoryRole.SENIOR),
  enforceFactoryScope,
  authStrictLimiter,
  async (req: Request, res: Response) => {
    try {
      const parsed = createInvitationSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Validation failed. Only OPERATOR invitations are permitted.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const auth = req.auth!;
      const { email, expiresInHours } = parsed.data;

      // Reject if already an active member of this factory
      const existingMember = await prisma.factoryMembership.findFirst({
        where: {
          factoryId: auth.factoryId,
          isActive: true,
          user: { email },
        },
      });
      if (existingMember) {
        return res.status(409).json({ error: 'This user is already a member of your factory.' });
      }

      // Revoke any prior pending invitation for the same email in this factory
      await prisma.employeeInvitation.updateMany({
        where: {
          factoryId: auth.factoryId,
          email,
          acceptedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      const rawToken = generateOpaqueToken();
      const ttlMs = expiresInHours ? expiresInHours * 60 * 60 * 1000 : getInvitationTtlMs();
      const expiresAt = new Date(Date.now() + ttlMs);

      const invitation = await prisma.employeeInvitation.create({
        data: {
          factoryId: auth.factoryId,
          invitedByUserId: auth.userId,
          email,
          role: FactoryRole.OPERATOR,
          tokenHash: hashToken(rawToken),
          expiresAt,
        },
      });

      // Raw invite token is returned strictly once on creation for out-of-band delivery by Senior
      return res.status(201).json({
        invitation: {
          id: invitation.id,
          email: invitation.email,
          role: invitation.role,
          expiresAt: invitation.expiresAt,
          createdAt: invitation.createdAt,
        },
        invitationToken: rawToken,
      });
    } catch (err: any) {
      console.error('[Auth] create invitation error:', err?.message || 'unknown');
      return res.status(500).json({ error: 'Failed to create invitation.' });
    }
  }
);

/**
 * GET /api/auth/invitations
 * SENIOR only: list invitations scoped strictly to authenticated factory
 */
router.get('/invitations', authenticate, requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const invitations = await prisma.employeeInvitation.findMany({
      where: { factoryId: req.auth!.factoryId },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ invitations });
  } catch (err: any) {
    console.error('[Auth] list invitations error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to list invitations.' });
  }
});

/**
 * DELETE /api/auth/invitations/:id
 * SENIOR only: revoke an unused invitation inside authenticated factory
 */
router.delete('/invitations/:id', authenticate, requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const invite = await prisma.employeeInvitation.findFirst({
      where: {
        id: req.params.id as string,
        factoryId: req.auth!.factoryId,
      },
    });
    if (!invite) {
      return res.status(404).json({ error: 'Invitation not found.' });
    }
    if (invite.acceptedAt) {
      return res.status(409).json({ error: 'Accepted invitations cannot be revoked.' });
    }
    await prisma.employeeInvitation.update({
      where: { id: invite.id },
      data: { revokedAt: new Date() },
    });
    return res.json({ message: 'Invitation revoked.' });
  } catch (err: any) {
    console.error('[Auth] revoke invitation error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to revoke invitation.' });
  }
});

/**
 * POST /api/auth/accept-invitation
 * Public onboarding using a valid, unexpired, single-use invitation token
 */
router.post('/accept-invitation', authStrictLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = acceptInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { token, fullName, password } = parsed.data;
    const tokenHash = hashToken(token);

    const invitation = await prisma.employeeInvitation.findUnique({
      where: { tokenHash },
      include: { factory: true },
    });

    if (!invitation || invitation.revokedAt) {
      return res.status(400).json({ error: 'Invitation token is invalid or revoked.' });
    }
    if (invitation.acceptedAt) {
      return res.status(409).json({ error: 'Invitation token has already been used.' });
    }
    if (invitation.expiresAt.getTime() <= Date.now()) {
      return res.status(410).json({ error: 'Invitation token has expired.' });
    }

    const existingUser = await prisma.user.findUnique({ where: { email: invitation.email } });
    if (existingUser) {
      return res.status(409).json({ error: 'An account with the invited email already exists.' });
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.$transaction(async (tx) => {
      // Conditional single-use consumption guard prevents race conditions
      const consumed = await tx.employeeInvitation.updateMany({
        where: {
          id: invitation.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { acceptedAt: new Date() },
      });

      if (consumed.count !== 1) {
        throw new Error('INVITE_ALREADY_CONSUMED');
      }

      const user = await tx.user.create({
        data: {
          email: invitation.email,
          passwordHash,
          fullName,
          isActive: true,
        },
      });

      // Role is derived strictly from the server-stored invitation (never client input)
      const membership = await tx.factoryMembership.create({
        data: {
          userId: user.id,
          factoryId: invitation.factoryId,
          role: FactoryRole.OPERATOR,
          isActive: true,
        },
      });

      return { user, membership };
    });

    const session = await issueSession(req, res, created.user, invitation.factory, created.membership);
    return res.status(201).json({
      message: 'Operator account created and joined factory successfully.',
      ...session,
    });
  } catch (err: any) {
    if (err?.message === 'INVITE_ALREADY_CONSUMED') {
      return res.status(409).json({ error: 'Invitation token has already been used or expired.' });
    }
    if (err?.code === 'P2002') {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    console.error('[Auth] accept-invitation error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to accept invitation.' });
  }
});

/**
 * GET /api/auth/memberships
 * SENIOR only: list memberships scoped strictly to authenticated factory
 */
router.get('/memberships', authenticate, requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const memberships = await prisma.factoryMembership.findMany({
      where: { factoryId: req.auth!.factoryId },
      include: {
        user: {
          select: { id: true, email: true, fullName: true, isActive: true, createdAt: true },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });
    return res.json({
      memberships: memberships.map((m) => ({
        id: m.id,
        role: m.role,
        isActive: m.isActive,
        joinedAt: m.joinedAt,
        user: m.user,
      })),
    });
  } catch (err: any) {
    console.error('[Auth] list memberships error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to list factory memberships.' });
  }
});

/**
 * PATCH /api/auth/memberships/:id
 * SENIOR only: manage membership active status / role within authenticated factory.
 * Prevents cross-factory modifications and removing the last active Senior.
 */
router.patch(
  '/memberships/:id',
  authenticate,
  requireRole(FactoryRole.SENIOR),
  enforceFactoryScope,
  async (req: Request, res: Response) => {
    try {
      const parsed = updateMembershipSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Validation failed.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const auth = req.auth!;
      const target = await prisma.factoryMembership.findFirst({
        where: {
          id: req.params.id as string,
          factoryId: auth.factoryId,
        },
      });

      if (!target) {
        return res.status(404).json({ error: 'Membership not found in your factory.' });
      }

      const nextRole = parsed.data.role ?? target.role;
      const nextActive = parsed.data.isActive ?? target.isActive;

      // Prevent leaving the factory with zero active SENIOR accounts
      if (target.role === FactoryRole.SENIOR && (nextRole !== FactoryRole.SENIOR || !nextActive)) {
        const activeSeniorCount = await prisma.factoryMembership.count({
          where: {
            factoryId: auth.factoryId,
            role: FactoryRole.SENIOR,
            isActive: true,
          },
        });
        if (activeSeniorCount <= 1) {
          return res.status(409).json({
            error: 'Cannot demote or deactivate the last active Senior account in the factory.',
          });
        }
      }

      const updated = await prisma.factoryMembership.update({
        where: { id: target.id },
        data: { role: nextRole, isActive: nextActive },
        include: {
          user: {
            select: { id: true, email: true, fullName: true, isActive: true, createdAt: true },
          },
        },
      });

      // Revoke refresh sessions immediately if deactivated or role changed
      if (!nextActive || nextRole !== target.role) {
        await prisma.refreshSession.updateMany({
          where: {
            userId: target.userId,
            factoryId: auth.factoryId,
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });
      }

      return res.json({
        membership: {
          id: updated.id,
          role: updated.role,
          isActive: updated.isActive,
          joinedAt: updated.joinedAt,
          user: updated.user,
        },
      });
    } catch (err: any) {
      console.error('[Auth] update membership error:', err?.message || 'unknown');
      return res.status(500).json({ error: 'Failed to update membership.' });
    }
  }
);

export default router;
