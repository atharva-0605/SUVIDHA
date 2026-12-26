/**
 * SUVIDHA — Factory-Scoped Knowledge Guides & Requests API (PostgreSQL + pgvector)
 *
 * - SENIOR: full read/create/edit/review/delete within own factory.
 * - OPERATOR: read verified procedures only; may create/list own factory knowledge requests.
 */

import { Router, Request, Response } from 'express';
import { FactoryRole, ProcedureStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRole, enforceFactoryScope } from '../middleware/auth.js';
import {
  listFactoryProcedures,
  getFactoryProcedure,
  getFactoryKnowledgeStats,
  listFactoryChunks,
  createProcedureWithSteps,
  reviewFactoryProcedure,
  updateFactoryProcedure,
  reembedFactoryProcedure,
  deleteFactoryProcedure,
} from '../services/knowledgeStore.js';
import { geminiService } from '../services/gemini.js';
import { logFactoryEvent } from '../services/pgEventLog.js';

const router = Router();
router.use(authenticate, enforceFactoryScope);

/**
 * GET /api/guides
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const isSenior = auth.role === FactoryRole.SENIOR;
    const statusParam = req.query.status as string | undefined;

    let statusFilter: ProcedureStatus | undefined;
    if (isSenior && statusParam && ['draft', 'verified', 'rejected'].includes(statusParam)) {
      statusFilter = statusParam as ProcedureStatus;
    }

    const guides = await listFactoryProcedures(auth.factoryId, {
      status: statusFilter,
      verifiedOnly: !isSenior,
    });

    return res.json({ guides, total: guides.length });
  } catch (err: any) {
    console.error('[Guides] list error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch guides.' });
  }
});

/**
 * GET /api/guides/drafts (SENIOR only)
 */
router.get('/drafts', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const drafts = await listFactoryProcedures(req.auth!.factoryId, { status: 'draft' });
    return res.json({ drafts, total: drafts.length });
  } catch (err: any) {
    console.error('[Guides] drafts error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch draft guides.' });
  }
});

/**
 * GET /api/guides/stats
 */
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const isSenior = req.auth!.role === FactoryRole.SENIOR;
    const stats = await getFactoryKnowledgeStats(req.auth!.factoryId, !isSenior);
    return res.json(stats);
  } catch (err: any) {
    console.error('[Guides] stats error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch stats.' });
  }
});

/**
 * GET /api/guides/chunks/all (SENIOR only; factory-scoped)
 */
router.get('/chunks/all', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const chunks = await listFactoryChunks(req.auth!.factoryId, false);
    return res.json({
      totalChunks: chunks.length,
      chunks: chunks.map((c) => ({
        id: c.id,
        procedure_id: c.procedure_id,
        guideId: c.guideId,
        workerName: c.workerName,
        task: c.task,
        machineOrArea: c.machineOrArea,
        machine_tag: c.machine_tag,
        step_number: c.step_number,
        stepNumber: c.stepNumber,
        totalSteps: c.totalSteps,
        stepText: c.stepText,
        status: c.status,
        version: c.version,
        verified_by: c.verified_by,
        verified_at: c.verified_at,
        language_original: c.language_original,
        tags: c.tags,
        warningsCount: c.warnings.length,
        toolsCount: c.toolsRequired.length,
      })),
    });
  } catch (err: any) {
    console.error('[Guides] chunks error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch chunks.' });
  }
});

/**
 * Knowledge Requests (Operators + Seniors within authenticated factory)
 */
router.get('/requests', async (req: Request, res: Response) => {
  try {
    const requests = await prisma.knowledgeRequest.findMany({
      where: { factoryId: req.auth!.factoryId },
      orderBy: { createdAt: 'desc' },
    });

    const procIds = Array.from(new Set(requests.map((r) => r.resolvedProcedureId).filter(Boolean) as string[]));
    const linkedProcs = procIds.length > 0
      ? await prisma.procedure.findMany({
          where: { id: { in: procIds }, factoryId: req.auth!.factoryId, status: 'verified' },
          select: { id: true, task: true, machineOrArea: true, version: true },
        })
      : [];
    const procMap = new Map(linkedProcs.map((p) => [p.id, p]));

    const enriched = requests.map((r) => ({
      ...r,
      history: Array.isArray(r.historyJson) ? r.historyJson : [],
      resolvedProcedure: r.resolvedProcedureId ? procMap.get(r.resolvedProcedureId) || null : null,
    }));

    return res.json({ total: enriched.length, requests: enriched });
  } catch (err: any) {
    console.error('[Guides] requests list error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch knowledge requests.' });
  }
});

router.post('/requests', async (req: Request, res: Response) => {
  try {
    const { topic, machine_or_area, priority, details, requester_name } = req.body || {};
    if (!topic || typeof topic !== 'string' || !topic.trim() || !details || typeof details !== 'string' || !details.trim()) {
      return res.status(400).json({ error: 'topic and details are required.' });
    }
    const cleanPriority = ['routine', 'high', 'urgent'].includes(priority) ? priority : 'routine';
    const requester = (typeof requester_name === 'string' && requester_name.trim()) ? requester_name.trim() : req.auth!.email;
    const nowIso = new Date().toISOString();
    const created = await prisma.knowledgeRequest.create({
      data: {
        factoryId: req.auth!.factoryId,
        requestedByUserId: req.auth!.userId,
        requesterName: requester,
        topic: topic.trim(),
        machineOrArea: (typeof machine_or_area === 'string' && machine_or_area.trim()) ? machine_or_area.trim() : 'General Shop Floor',
        priority: cleanPriority,
        details: details.trim(),
        status: 'open',
        historyJson: [
          { status: 'open', by: requester, at: nowIso, note: 'Request submitted by operator.' },
        ],
      },
    });
    await logFactoryEvent(req.auth!.factoryId, 'knowledge_request_created', { request_id: created.id, topic: created.topic, priority: cleanPriority }, req.auth!.userId);
    return res.status(201).json({
      request: { ...created, history: Array.isArray(created.historyJson) ? created.historyJson : [], resolvedProcedure: null },
    });
  } catch (err: any) {
    console.error('[Guides] requests create error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to submit knowledge request.' });
  }
});

router.patch('/requests/:id', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const { status, resolved_procedure_id, note } = req.body || {};
    if (!['open', 'fulfilled', 'closed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Must be open, fulfilled, or closed.' });
    }
    const existing = await prisma.knowledgeRequest.findFirst({
      where: { id: req.params.id as string, factoryId: req.auth!.factoryId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Knowledge request not found.' });
    }

    let resolvedProcedure: { id: string; task: string; machineOrArea: string; version: number } | null = null;
    let nextProcId: string | null = existing.resolvedProcedureId;
    if (resolved_procedure_id) {
      const proc = await prisma.procedure.findFirst({
        where: { id: String(resolved_procedure_id), factoryId: req.auth!.factoryId, status: 'verified' },
        select: { id: true, task: true, machineOrArea: true, version: true },
      });
      if (!proc) {
        return res.status(400).json({ error: 'Linked procedure must be a verified SOP belonging to your factory.' });
      }
      nextProcId = proc.id;
      resolvedProcedure = proc;
    }

    const prevHistory = Array.isArray(existing.historyJson) ? (existing.historyJson as any[]) : [];
    const entry = {
      status,
      by: req.auth!.email,
      at: new Date().toISOString(),
      note: (typeof note === 'string' && note.trim()) || (resolvedProcedure ? `Linked to verified SOP: ${resolvedProcedure.task}` : `Status changed to ${status}`),
      resolved_procedure_id: nextProcId || undefined,
    };

    const updated = await prisma.knowledgeRequest.update({
      where: { id: existing.id },
      data: {
        status,
        resolvedProcedureId: nextProcId,
        historyJson: [...prevHistory, entry],
      },
    });
    await logFactoryEvent(req.auth!.factoryId, 'knowledge_request_updated', {
      request_id: updated.id,
      status,
      resolved_procedure_id: nextProcId,
    }, req.auth!.userId);

    return res.json({
      request: {
        ...updated,
        history: Array.isArray(updated.historyJson) ? updated.historyJson : [],
        resolvedProcedure,
      },
    });
  } catch (err: any) {
    console.error('[Guides] request update error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to update knowledge request.' });
  }
});

/**
 * GET /api/guides/:id
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const isSenior = req.auth!.role === FactoryRole.SENIOR;
    const found = await getFactoryProcedure(req.auth!.factoryId, req.params.id as string, !isSenior);
    if (!found) {
      return res.status(404).json({ error: 'Guide not found.' });
    }
    return res.json(found);
  } catch (err: any) {
    console.error('[Guides] get error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch guide.' });
  }
});

/**
 * GET /api/guides/:id/history (SENIOR only)
 */
router.get('/:id/history', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const found = await getFactoryProcedure(req.auth!.factoryId, req.params.id as string, false);
    if (!found) {
      return res.status(404).json({ error: 'Guide not found.' });
    }
    return res.json({ id: found.guide.id, history: found.guide.history || [] });
  } catch (err: any) {
    console.error('[Guides] history error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch procedure history.' });
  }
});

/**
 * POST /api/guides
 * SENIOR creates draft SOPs; Operators attempting to submit knowledge requests are routed cleanly to knowledge_requests.
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const guideData = req.body;

    if (!guideData?.task || !Array.isArray(guideData?.steps) || guideData.steps.length === 0) {
      return res.status(400).json({ error: 'Invalid guide format. Task and steps are required.' });
    }

    const isKnowledgeRequest =
      Array.isArray(guideData.tags) && guideData.tags.includes('knowledge_request');

    if (auth.role !== FactoryRole.SENIOR && !isKnowledgeRequest) {
      return res.status(403).json({ error: 'Forbidden: only Senior accounts may create SOP procedures.' });
    }

    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const saved = await createProcedureWithSteps(
      auth.factoryId,
      auth.userId,
      guideData,
      isKnowledgeRequest ? undefined : (text) => geminiService.embedTextStrict(text, customKey),
      'draft' // ALWAYS start as draft regardless of client input
    );

    await logFactoryEvent(auth.factoryId, 'procedure_created', {
      procedure_id: saved.id,
      task: saved.task,
      machine_or_area: saved.machine_or_area,
      status: saved.status,
      embedding_status: saved.embedding_status,
    }, auth.userId);

    const stats = await getFactoryKnowledgeStats(auth.factoryId, false);
    return res.status(201).json({
      message: saved.embedding_status === 'failed'
        ? `Guide saved as draft, but embedding indexing failed: ${saved.embedding_error || 'unknown error'}. You can retry embeddings from Review Queue.`
        : 'Guide saved as draft in PostgreSQL.',
      guide: saved,
      stats,
    });
  } catch (err: any) {
    console.error('[Guides] create error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to save guide.' });
  }
});

/**
 * PUT /api/guides/:id/review (SENIOR only)
 */
router.put('/:id/review', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const { action, reviewer_name, reason } = req.body || {};
    if (action !== 'approve' && action !== 'reject') {
      return res.status(400).json({ error: 'Invalid review action. Must be "approve" or "reject".' });
    }
    const reviewer = (typeof reviewer_name === 'string' && reviewer_name.trim()) ? reviewer_name.trim() : req.auth!.email;
    const guide = await reviewFactoryProcedure(
      req.auth!.factoryId,
      req.params.id as string,
      action,
      reviewer,
      reason,
      action === 'approve' ? (text) => geminiService.embedTextStrict(text, customKey) : undefined
    );
    if (!guide) {
      return res.status(404).json({ error: 'Guide not found.' });
    }

    await logFactoryEvent(
      req.auth!.factoryId,
      action === 'approve' ? 'procedure_verified' : 'procedure_rejected',
      {
        procedure_id: guide.id,
        task: guide.task,
        reviewer,
        reason,
        embedding_status: guide.embedding_status,
      },
      req.auth!.userId
    );

    const embedWarn =
      action === 'approve' && guide.embedding_status === 'failed'
        ? ` Procedure approved, but pgvector embedding failed (${guide.embedding_error || 'embedding service unavailable'}). Retry embeddings to enable dense search.`
        : '';

    return res.json({
      message: action === 'approve' ? `Procedure approved.${embedWarn}` : 'Procedure rejected.',
      guide,
      embeddingStatus: guide.embedding_status,
      embeddingError: guide.embedding_error || null,
    });
  } catch (err: any) {
    console.error('[Guides] review error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to process review.' });
  }
});

/**
 * POST /api/guides/:id/reembed (SENIOR only — retry pgvector embeddings without losing SOP)
 */
router.post('/:id/reembed', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const guide = await reembedFactoryProcedure(
      req.auth!.factoryId,
      req.params.id as string,
      (text) => geminiService.embedTextStrict(text, customKey)
    );
    if (!guide) {
      return res.status(404).json({ error: 'Guide not found.' });
    }

    const ok = guide.embedding_status === 'indexed';
    return res.status(ok ? 200 : 502).json({
      success: ok,
      message: ok
        ? 'pgvector embeddings refreshed successfully.'
        : `Embedding refresh failed: ${guide.embedding_error || 'unknown error'}. SOP record is preserved.`,
      guide,
      embeddingStatus: guide.embedding_status,
      embeddingError: guide.embedding_error || null,
    });
  } catch (err: any) {
    console.error('[Guides] reembed error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to retry embeddings.' });
  }
});

/**
 * PUT /api/guides/:id (SENIOR only)
 */
router.put('/:id', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const { updates, editor_name, change_summary } = req.body || {};
    const editor = (typeof editor_name === 'string' && editor_name.trim()) ? editor_name.trim() : req.auth!.email;

    const updated = await updateFactoryProcedure(
      req.auth!.factoryId,
      req.params.id as string,
      updates || req.body,
      editor,
      change_summary,
      (text) => geminiService.embedTextStrict(text, customKey)
    );
    if (!updated) {
      return res.status(404).json({ error: 'Guide not found.' });
    }

    await logFactoryEvent(req.auth!.factoryId, 'procedure_updated', {
      procedure_id: updated.id,
      version: updated.version,
      editor,
      change_summary,
    }, req.auth!.userId);

    return res.json({
      message: `Procedure updated to version ${updated.version}.`,
      guide: updated,
    });
  } catch (err: any) {
    console.error('[Guides] update error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to update procedure.' });
  }
});

/**
 * DELETE /api/guides/:id (SENIOR only)
 */
router.delete('/:id', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const deleted = await deleteFactoryProcedure(req.auth!.factoryId, req.params.id as string);
    if (!deleted) {
      return res.status(404).json({ error: 'Guide not found.' });
    }
    const stats = await getFactoryKnowledgeStats(req.auth!.factoryId, false);
    return res.json({ message: 'Guide deleted.', stats });
  } catch (err: any) {
    console.error('[Guides] delete error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to delete guide.' });
  }
});

// Destructive reset & demo seed remain permanently disabled in normal operation
router.post('/reset', requireRole(FactoryRole.SENIOR), (_req: Request, res: Response) => {
  return res.status(403).json({ error: 'Bulk reset is disabled for persistent factory data.' });
});

router.post('/seed', requireRole(FactoryRole.SENIOR), (_req: Request, res: Response) => {
  return res.status(403).json({ error: 'Demo seeding is disabled.' });
});

export default router;
