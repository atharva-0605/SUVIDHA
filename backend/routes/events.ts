/**
 * SUVIDHA — Factory-Scoped Audit & System Events API (PostgreSQL)
 */

import { Router, Request, Response } from 'express';
import { FactoryRole } from '@prisma/client';
import { authenticate, requireRole, enforceFactoryScope } from '../middleware/auth.js';
import { getFactoryEvents, logFactoryEvent } from '../services/pgEventLog.js';

const router = Router();

router.use(authenticate, enforceFactoryScope);

/**
 * GET /api/events (SENIOR only — factory audit log)
 */
router.get('/', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const type = req.query.type as string | undefined;
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const data = await getFactoryEvents(req.auth!.factoryId, { type, limit });
    return res.json({
      total: data.total,
      returned: data.events.length,
      filter: { type: type || 'all', limit },
      events: data.events,
    });
  } catch (err: any) {
    console.error('[Events] list error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch events.' });
  }
});

/**
 * POST /api/events (authenticated, factoryId and userId derived strictly from auth)
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { type, payload } = req.body || {};
    if (!type || typeof type !== 'string') {
      return res.status(400).json({ error: 'Event type is required.' });
    }
    const event = await logFactoryEvent(
      req.auth!.factoryId,
      type.slice(0, 80),
      payload && typeof payload === 'object' ? payload : {},
      req.auth!.userId
    );
    return res.status(201).json({
      message: 'Event logged successfully.',
      event,
    });
  } catch (err: any) {
    console.error('[Events] create error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to log event.' });
  }
});

export default router;
