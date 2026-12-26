/**
 * SUVIDHA — Evaluation Benchmark API Route (SENIOR only, strictly isolated in-memory)
 *
 * Runs the evaluation suite against an isolated in-memory vector store
 * so it never populates or mutates the live PostgreSQL knowledge base.
 */

import { Router, Request, Response } from 'express';
import { FactoryRole } from '@prisma/client';
import { authenticate, requireRole } from '../middleware/auth.js';
import { runEvaluation } from '../scripts/runEval.js';

const router = Router();
router.use(authenticate, requireRole(FactoryRole.SENIOR));

router.get('/run', async (_req: Request, res: Response) => {
  try {
    const summary = await runEvaluation();
    return res.json(summary);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Evaluation benchmark failed' });
  }
});

router.post('/run', async (_req: Request, res: Response) => {
  try {
    const summary = await runEvaluation();
    return res.json(summary);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Evaluation benchmark failed' });
  }
});

export default router;
