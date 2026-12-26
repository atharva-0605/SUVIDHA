/**
 * SUVIDHA — Authentication & Cryptographic Helpers
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { Response, Request } from 'express';
import { FactoryRole } from '@prisma/client';

export const REFRESH_COOKIE_NAME = 'suvidha_refresh';
export const CSRF_COOKIE_NAME = 'suvidha_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const BCRYPT_COST = 12;

export interface AccessTokenPayload {
  sub: string;
  email: string;
  factoryId: string;
  membershipId: string;
  role: FactoryRole;
}

export function getAccessSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error('JWT_ACCESS_SECRET must be configured with at least 16 characters.');
  }
  return secret;
}

export function getAccessExpiresIn(): SignOptions['expiresIn'] {
  return (process.env.JWT_ACCESS_EXPIRES_IN?.trim() || '15m') as SignOptions['expiresIn'];
}

export function getRefreshTtlMs(): number {
  const days = Math.max(1, Math.min(30, Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7));
  return days * 24 * 60 * 60 * 1000;
}

export function getInvitationTtlMs(): number {
  const hours = Math.max(1, Math.min(168, Number(process.env.INVITATION_TTL_HOURS) || 48));
  return hours * 60 * 60 * 1000;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(48).toString('hex');
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, getAccessSecret(), {
    expiresIn: getAccessExpiresIn(),
    issuer: 'suvidha-api',
    audience: 'suvidha-web',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, getAccessSecret(), {
    issuer: 'suvidha-api',
    audience: 'suvidha-web',
  });
  if (typeof decoded === 'string' || !decoded.sub || !decoded.factoryId || !decoded.role) {
    throw new Error('Invalid access token claims.');
  }
  return decoded as unknown as AccessTokenPayload;
}

export function setAuthCookies(res: Response, refreshToken: string, csrfToken: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  const maxAge = getRefreshTtlMs();

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/api/auth',
    maxAge,
  });

  // Double-submit CSRF cookie (readable by same-origin JS to send in x-csrf-token header)
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/',
    maxAge,
  });
}

export function clearAuthCookies(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/api/auth',
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/',
  });
}

export function getAllowedOrigins(): string[] {
  const configured = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const renderOrigin = process.env.RENDER_EXTERNAL_URL?.trim().replace(/\/+$/, '');
  const combined = new Set<string>(configured);
  if (renderOrigin) {
    combined.add(renderOrigin);
  }
  if (combined.size > 0) {
    return Array.from(combined);
  }
  return [
    'http://localhost:5173',
    'http://localhost:4173',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:4173',
  ];
}

export function verifyCsrfDoubleSubmit(req: Request): boolean {
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers[CSRF_HEADER_NAME];

  if (!cookieToken || typeof headerToken !== 'string' || !headerToken.trim()) {
    return false;
  }

  const a = Buffer.from(cookieToken);
  const b = Buffer.from(headerToken.trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isTrustedOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser API clients (curl/tests)
  const normalizedOrigin = origin.replace(/\/+$/, '');
  const host = req.get('host');
  if (host && normalizedOrigin === `${req.protocol}://${host}`) {
    return true; // Exact same-origin request (e.g. Render HTTPS SPA -> /api)
  }
  return getAllowedOrigins().includes(normalizedOrigin);
}
