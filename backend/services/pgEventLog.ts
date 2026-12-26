/**
 * SUVIDHA — Factory-Scoped PostgreSQL Event Log
 */

import { prisma } from '../lib/prisma.js';

export async function logFactoryEvent(
  factoryId: string,
  type: string,
  payload: Record<string, any> = {},
  userId?: string | null
) {
  try {
    return await prisma.systemEvent.create({
      data: {
        factoryId,
        userId: userId || null,
        type,
        payloadJson: payload,
      },
    });
  } catch (err: any) {
    console.warn('[EventLog] Failed to persist event:', err?.message || 'unknown');
    return null;
  }
}

export async function getFactoryEvents(
  factoryId: string,
  options?: { type?: string; limit?: number }
) {
  const limit = Math.max(1, Math.min(200, options?.limit || 50));
  const where: any = { factoryId };
  if (options?.type && options.type !== 'all') {
    where.type = options.type;
  }

  const [total, rows] = await Promise.all([
    prisma.systemEvent.count({ where: { factoryId } }),
    prisma.systemEvent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
  ]);

  return {
    total,
    events: rows.map((r) => ({
      id: r.id,
      factory_id: r.factoryId,
      type: r.type,
      user_id: r.userId || 'system',
      timestamp: r.createdAt.toISOString(),
      payload: r.payloadJson,
    })),
  };
}
