/**
 * SUVIDHA — Prisma Client Singleton & Database Health Check
 */

import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { __suvidhaPrisma?: PrismaClient };

export const prisma =
  globalForPrisma.__suvidhaPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__suvidhaPrisma = prisma;
}

export interface DatabaseHealth {
  configured: boolean;
  connected: boolean;
  latencyMs?: number;
  error?: string;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
    return {
      configured: false,
      connected: false,
      error: 'DATABASE_URL is not configured.',
    };
  }

  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      configured: true,
      connected: true,
      latencyMs: Date.now() - start,
    };
  } catch (err: any) {
    // Never expose connection string or credentials in health output
    return {
      configured: true,
      connected: false,
      latencyMs: Date.now() - start,
      error: 'Database connection failed.',
    };
  }
}
