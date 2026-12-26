/**
 * SUVIDHA — Factory-Scoped SOP-Versioned Operator Training & Quiz API (PostgreSQL)
 */

import { Router, Request, Response } from 'express';
import { FactoryRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, enforceFactoryScope, requireRole } from '../middleware/auth.js';
import { getFactoryProcedure } from '../services/knowledgeStore.js';
import { trainingGeneratorService, TrainingPackage } from '../services/trainingGenerator.js';
import { logFactoryEvent } from '../services/pgEventLog.js';

const router = Router();
router.use(authenticate, enforceFactoryScope);

function findMatchingVersionPackage(rows: Array<{ packageJson: any }>, version: number): TrainingPackage | null {
  for (const r of rows) {
    const pkg = r.packageJson as TrainingPackage | null;
    if (pkg && (pkg.procedure_version || 1) === version && Array.isArray(pkg.questions) && pkg.questions.length > 0) {
      return pkg;
    }
  }
  return null;
}

/**
 * GET /api/training/:guideId/history
 * Real persisted quiz attempts, scores, completion status & referenced SOP version.
 */
router.get('/:guideId/history', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const found = await getFactoryProcedure(auth.factoryId, req.params.guideId as string, true);
    if (!found) {
      return res.status(404).json({ error: 'Verified procedure not found in your factory.' });
    }

    const attempts = await prisma.trainingRecord.findMany({
      where: {
        factoryId: auth.factoryId,
        procedureId: found.guide.id,
        kind: 'attempt',
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    return res.json({
      success: true,
      procedure_id: found.guide.id,
      current_version: found.guide.version || 1,
      total: attempts.length,
      attempts: attempts.map((a) => {
        const meta = a.answersJson as any;
        const sopVersion = meta && typeof meta === 'object' && !Array.isArray(meta) && meta.procedure_version
          ? Number(meta.procedure_version)
          : 1;
        return {
          id: a.id,
          user_id: a.userId,
          procedure_version: sopVersion,
          score_pct: a.scorePct,
          correct_count: a.correctCount,
          total_questions: a.totalQuestions,
          passed: a.passed,
          completed_at: a.createdAt.toISOString(),
        };
      }),
    });
  } catch (err: any) {
    console.error('[Training] history error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to load training history.' });
  }
});

/**
 * GET /api/training/:guideId
 * Generates or reuses persisted training package strictly matching current verified SOP version.
 */
router.get('/:guideId', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const found = await getFactoryProcedure(auth.factoryId, req.params.guideId as string, true);
    if (!found) {
      return res.status(404).json({ error: 'Verified procedure not found in your factory.' });
    }

    const currentVersion = found.guide.version || 1;
    const existingRows = await prisma.trainingRecord.findMany({
      where: {
        factoryId: auth.factoryId,
        procedureId: found.guide.id,
        kind: 'package',
        aiGenerated: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const matchedPkg = findMatchingVersionPackage(existingRows, currentVersion);
    if (matchedPkg) {
      return res.json({ success: true, training: matchedPkg, cached: true });
    }

    const trainingPkg = await trainingGeneratorService.generateTraining(found.guide, customKey);
    if (trainingPkg.ai_generated) {
      await prisma.trainingRecord.create({
        data: {
          factoryId: auth.factoryId,
          procedureId: found.guide.id,
          userId: auth.userId,
          kind: 'package',
          aiGenerated: true,
          packageJson: trainingPkg as any,
        },
      });
    }

    return res.json({ success: true, training: trainingPkg, cached: false });
  } catch (err: any) {
    console.error('[Training] get error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to generate training package.' });
  }
});

/**
 * POST /api/training/submit-quiz
 * Operator-only: grades answers against the exact current verified SOP version's training package and persists attempt.
 */
router.post('/submit-quiz', requireRole(FactoryRole.OPERATOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const { guide_id, procedure_id, answers } = req.body || {};
    const targetGuideId = (guide_id || procedure_id) as string | undefined;

    if (!targetGuideId || !Array.isArray(answers)) {
      return res.status(400).json({ error: 'guide_id (or procedure_id) and answers array are required.' });
    }

    const found = await getFactoryProcedure(auth.factoryId, targetGuideId, true);
    if (!found) {
      return res.status(404).json({ error: 'Verified procedure not found in your factory.' });
    }

    const currentVersion = found.guide.version || 1;
    const existingRows = await prisma.trainingRecord.findMany({
      where: {
        factoryId: auth.factoryId,
        procedureId: found.guide.id,
        kind: 'package',
        aiGenerated: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const matchedPkg = findMatchingVersionPackage(existingRows, currentVersion);
    const trainingPkg: TrainingPackage = matchedPkg || (await trainingGeneratorService.generateTraining(found.guide, customKey));

    if (!trainingPkg.questions || trainingPkg.questions.length === 0) {
      return res.status(503).json({
        error: trainingPkg.generation_error || 'Quiz questions are unavailable because AI generation failed.',
      });
    }

    let correctCount = 0;
    const gradedResults = trainingPkg.questions.map((q) => {
      const userAns = answers.find((a: any) => a.question_id === q.id);
      const selectedIndex = userAns?.selected_option_index ?? userAns?.selected_index ?? -1;
      const isCorrect = selectedIndex === q.correct_option_index;
      if (isCorrect) correctCount++;
      return {
        question_id: q.id,
        question: q.question,
        selected_index: selectedIndex,
        correct_option_index: q.correct_option_index,
        is_correct: isCorrect,
        source_step_number: q.source_step_number,
        explanation: q.explanation,
        grounded_source_quote: q.grounded_source_quote,
      };
    });

    const scorePct = Math.round((correctCount / trainingPkg.questions.length) * 100);
    const passed = scorePct >= 80;

    const savedAttempt = await prisma.trainingRecord.create({
      data: {
        factoryId: auth.factoryId,
        procedureId: found.guide.id,
        userId: auth.userId,
        kind: 'attempt',
        aiGenerated: true,
        scorePct,
        correctCount,
        totalQuestions: trainingPkg.questions.length,
        passed,
        answersJson: {
          procedure_version: currentVersion,
          answers,
        },
      },
    });

    await logFactoryEvent(auth.factoryId, 'quiz_completed', {
      procedure_id: found.guide.id,
      procedure_version: currentVersion,
      score_pct: scorePct,
      passed,
    }, auth.userId);

    return res.json({
      success: true,
      attempt_id: savedAttempt.id,
      procedure_version: currentVersion,
      score_pct: scorePct,
      correct_count: correctCount,
      total_questions: trainingPkg.questions.length,
      passed,
      passing_threshold_pct: 80,
      results: gradedResults,
    });
  } catch (err: any) {
    console.error('[Training] submit-quiz error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to grade quiz.' });
  }
});

export default router;
