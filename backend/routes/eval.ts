/**
 * SUVIDHA — Evaluation Benchmark API Route
 * 
 * Runs the standardized 10-query benchmark suite (8 procedural + 2 adversarial)
 * testing grounded retrieval accuracy, worker citations, and the 65% safety guardrail.
 */

import { Router, Request, Response } from 'express';
import { runEvaluation } from '../scripts/runEval.js';
import { vectorStore } from '../services/vectorStore.js';

const router = Router();

/**
 * GET /api/eval/run
 * Trigger and return full benchmark results
 */
router.get('/run', async (req: Request, res: Response) => {
  try {
    const summary = await runEvaluation(vectorStore);
    return res.json(summary);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Evaluation benchmark failed' });
  }
});

/**
 * POST /api/eval/run
 * Support POST triggers for automated pipelines and judge inspection
 */
router.post('/run', async (req: Request, res: Response) => {
  try {
    const summary = await runEvaluation(vectorStore);
    return res.json(summary);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Evaluation benchmark failed' });
  }
});

export default router;
