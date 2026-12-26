/**
 * SUVIDHA — Factory-Scoped PostgreSQL Knowledge Store (pgvector + TF-IDF fallback)
 *
 * Strict tenant isolation: EVERY query, chunk listing, and vector/TF-IDF search
 * filters by authenticated `factoryId`. Operators may only access `verified` procedures.
 */

import { ProcedureStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import {
  InMemoryVectorStore,
  StructuredGuide,
  GuideChunk,
  SearchResponse,
  extractChunkTags,
} from './vectorStore.js';
import { INDUSTRIAL_CONSTANTS } from '../config/constants.js';
import { getConfiguredEmbeddingModel } from './gemini.js';

function getSchemaQualifiedTables() {
  let schema = 'public';
  try {
    const s = new URL(process.env.DATABASE_URL || '').searchParams.get('schema');
    if (s && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s)) schema = s;
  } catch {}
  return {
    procStepsTable: Prisma.raw(`"${schema}"."procedure_steps"`),
    procsTable: Prisma.raw(`"${schema}"."procedures"`),
  };
}

function vectorLiteral(values: number[]): string {
  return `[${values.map((v) => (Number.isFinite(v) ? v : 0)).join(',')}]`;
}

function isDenseEmbedding(vec: number[] | null | undefined): vec is number[] {
  return Array.isArray(vec) && vec.length === 3072;
}

export function mapProcedureToGuide(proc: any, includeSteps = true): StructuredGuide {
  const stepsRows = includeSteps && Array.isArray(proc.steps)
    ? [...proc.steps].sort((a: any, b: any) => a.stepNumber - b.stepNumber)
    : [];

  return {
    id: proc.id,
    task: proc.task,
    machine_or_area: proc.machineOrArea,
    machine_tag: proc.machineTag,
    purpose: proc.purpose || null,
    prerequisites: proc.prerequisites || [],
    ppe_required: proc.ppeRequired || [],
    steps: stepsRows.map((s: any) => s.textEn),
    steps_multilingual: stepsRows.map((s: any) => ({
      step_number: s.stepNumber,
      text_original: s.textOriginal,
      text_en: s.textEn,
    })),
    warnings: proc.warnings || [],
    tools_required: proc.toolsRequired || [],
    common_mistakes: proc.commonMistakes || [],
    troubleshooting: proc.troubleshooting || [],
    missing_info_flags: proc.missingInfoFlags || [],
    embedding_status: proc.embeddingStatus || 'pending',
    embedding_error: proc.embeddingError || null,
    embedding_updated_at: proc.embeddingUpdatedAt ? proc.embeddingUpdatedAt.toISOString() : null,
    worker_name: proc.workerName,
    worker_role: proc.workerRole || undefined,
    recorded_at: (proc.recordedAt || proc.createdAt).toISOString(),
    language: proc.language,
    original_transcript: proc.originalTranscript || undefined,
    english_transcript: proc.englishTranscript || undefined,
    detected_language: proc.detectedLanguage || undefined,
    status: proc.status,
    version: proc.version,
    author_id: proc.createdByUserId || undefined,
    verified_by: proc.verifiedBy || null,
    verified_at: proc.verifiedAt ? proc.verifiedAt.toISOString() : null,
    tags: proc.tags || [],
    history: Array.isArray(proc.historyJson) ? proc.historyJson : [],
    rejection_reason: proc.rejectionReason || null,
    efficiency_note: proc.efficiencyNote || undefined,
    efficiency_savings_pct: proc.efficiencySavingsPct ?? undefined,
  };
}

export function mapStepToChunk(step: any, proc: any, totalSteps: number): GuideChunk {
  return {
    id: step.id,
    procedure_id: proc.id,
    guideId: proc.id,
    step_number: step.stepNumber,
    stepNumber: step.stepNumber,
    language_original: step.languageOriginal || proc.language,
    language: step.languageOriginal || proc.language,
    text_original: step.textOriginal,
    text_en: step.textEn,
    stepText: step.textEn,
    status: step.status,
    version: proc.version,
    author_id: proc.createdByUserId || 'unknown',
    workerName: proc.workerName,
    workerRole: proc.workerRole || undefined,
    task: proc.task,
    machineOrArea: proc.machineOrArea,
    verified_by: proc.verifiedBy || null,
    verified_at: proc.verifiedAt ? proc.verifiedAt.toISOString() : null,
    machine_tag: proc.machineTag,
    tags: step.tags || [],
    totalSteps,
    warnings: proc.warnings || [],
    toolsRequired: proc.toolsRequired || [],
    commonMistakes: proc.commonMistakes || [],
    ppeRequired: proc.ppeRequired || [],
    prerequisites: proc.prerequisites || [],
    troubleshooting: proc.troubleshooting || [],
    missingInfoFlags: proc.missingInfoFlags || [],
    purpose: proc.purpose || null,
    recordedAt: (proc.recordedAt || proc.createdAt).toISOString(),
    vector: [],
    searchableContent: step.searchableContent,
  };
}

async function computeStepEmbedding(
  content: string,
  embedFn?: (text: string) => Promise<number[]>
): Promise<{ vec: number[] | null; model: string | null; error: string | null }> {
  if (!embedFn) return { vec: null, model: null, error: null };
  try {
    const vec = await embedFn(content);
    if (isDenseEmbedding(vec)) {
      return { vec, model: getConfiguredEmbeddingModel(), error: null };
    }
    return { vec: null, model: null, error: 'Returned embedding vector dimension is not 3072.' };
  } catch (err: any) {
    return { vec: null, model: null, error: err?.message || 'Embedding generation failed.' };
  }
}

function buildStepSearchableContent(
  proc: {
    task: string;
    machine_or_area: string;
    purpose?: string | null;
    prerequisites?: string[];
    ppe_required?: string[];
    warnings?: string[];
    tools_required?: string[];
    common_mistakes?: string[];
    troubleshooting?: string[];
  },
  stepNumber: number,
  totalSteps: number,
  textEn: string,
  textOriginal: string
): string {
  return [
    `Task: ${proc.task}`,
    `Machine: ${proc.machine_or_area}`,
    proc.purpose ? `Purpose: ${proc.purpose}` : '',
    proc.prerequisites?.length ? `Prerequisites: ${proc.prerequisites.join('; ')}` : '',
    `Step ${stepNumber} of ${totalSteps}: ${textEn}`,
    textOriginal !== textEn ? `Original Step: ${textOriginal}` : '',
    proc.ppe_required?.length ? `PPE: ${proc.ppe_required.join(', ')}` : '',
    `Warnings: ${(proc.warnings || []).join(' ')}`,
    `Tools: ${(proc.tools_required || []).join(' ')}`,
    `Common Mistakes: ${(proc.common_mistakes || []).join(' ')}`,
    proc.troubleshooting?.length ? `Troubleshooting: ${proc.troubleshooting.join(' ')}` : '',
  ].filter(Boolean).join('\n');
}

export async function createProcedureWithSteps(
  factoryId: string,
  userId: string | null,
  input: StructuredGuide,
  embedFn?: (text: string) => Promise<number[]>,
  forcedStatus: ProcedureStatus = 'draft'
): Promise<StructuredGuide> {
  const steps = Array.isArray(input.steps) && input.steps.length > 0 ? input.steps : [];
  const totalSteps = steps.length;
  const machineTag = input.machine_tag || input.machine_or_area || 'General';

  const preparedSteps: Array<{
    stepNumber: number;
    languageOriginal: string;
    textOriginal: string;
    textEn: string;
    searchableContent: string;
    tags: string[];
    vec: number[] | null;
    embeddingModel: string | null;
  }> = [];

  let anyFailed = false;
  let firstError: string | null = null;
  let indexedCount = 0;

  for (let i = 0; i < totalSteps; i++) {
    const stepNumber = i + 1;
    const ml = input.steps_multilingual?.find((s) => s.step_number === stepNumber);
    const textEn = ml?.text_en || steps[i];
    const textOriginal = ml?.text_original || textEn;
    const searchableContent = buildStepSearchableContent(
      input,
      stepNumber,
      totalSteps,
      textEn,
      textOriginal
    );

    const { vec, model, error } = await computeStepEmbedding(searchableContent, embedFn);
    if (vec) indexedCount += 1;
    if (error) {
      anyFailed = true;
      if (!firstError) firstError = error;
    }
    preparedSteps.push({
      stepNumber,
      languageOriginal: input.language || 'English',
      textOriginal,
      textEn,
      searchableContent,
      tags: extractChunkTags(input, textEn, stepNumber),
      vec,
      embeddingModel: model,
    });
  }

  const embeddingStatus = !embedFn || totalSteps === 0
    ? 'pending'
    : anyFailed
    ? 'failed'
    : indexedCount === totalSteps
    ? 'indexed'
    : 'pending';

  const { procStepsTable } = getSchemaQualifiedTables();
  const created = await prisma.$transaction(async (tx) => {
    const proc = await tx.procedure.create({
      data: {
        factoryId,
        createdByUserId: userId,
        task: input.task,
        machineOrArea: input.machine_or_area || 'Unspecified Equipment',
        machineTag,
        workerName: input.worker_name || 'Unspecified',
        workerRole: input.worker_role || null,
        language: input.language || 'English',
        originalTranscript: input.original_transcript || null,
        englishTranscript: input.english_transcript || null,
        detectedLanguage: input.detected_language || null,
        purpose: input.purpose || null,
        prerequisites: input.prerequisites || [],
        ppeRequired: input.ppe_required || [],
        warnings: input.warnings || [],
        toolsRequired: input.tools_required || [],
        commonMistakes: input.common_mistakes || [],
        troubleshooting: input.troubleshooting || [],
        missingInfoFlags: input.missing_info_flags || [],
        embeddingStatus,
        embeddingError: firstError,
        embeddingUpdatedAt: indexedCount > 0 ? new Date() : null,
        tags: input.tags || [],
        efficiencyNote: input.efficiency_note || null,
        efficiencySavingsPct: input.efficiency_savings_pct ?? null,
        status: forcedStatus,
        version: 1,
        historyJson: [],
        recordedAt: input.recorded_at ? new Date(input.recorded_at) : new Date(),
      },
    });

    for (const st of preparedSteps) {
      const stepRow = await tx.procedureStep.create({
        data: {
          procedureId: proc.id,
          factoryId,
          stepNumber: st.stepNumber,
          languageOriginal: st.languageOriginal,
          textOriginal: st.textOriginal,
          textEn: st.textEn,
          searchableContent: st.searchableContent,
          embeddingModel: st.embeddingModel,
          status: forcedStatus,
          tags: st.tags,
        },
      });

      if (st.vec) {
        const lit = vectorLiteral(st.vec);
        await tx.$executeRaw`
          UPDATE ${procStepsTable}
          SET embedding = ${lit}::public.vector
          WHERE id = ${stepRow.id} AND factory_id = ${factoryId}
        `;
      }
    }

    return tx.procedure.findUnique({
      where: { id: proc.id },
      include: { steps: { orderBy: { stepNumber: 'asc' } } },
    });
  });

  return mapProcedureToGuide(created);
}

export async function listFactoryProcedures(
  factoryId: string,
  options?: { status?: ProcedureStatus; verifiedOnly?: boolean }
): Promise<StructuredGuide[]> {
  const where: Prisma.ProcedureWhereInput = { factoryId };
  if (options?.verifiedOnly) {
    where.status = 'verified';
  } else if (options?.status) {
    where.status = options.status;
  }

  const rows = await prisma.procedure.findMany({
    where,
    include: { steps: { orderBy: { stepNumber: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => mapProcedureToGuide(r));
}

export async function getFactoryProcedure(
  factoryId: string,
  id: string,
  verifiedOnly = false
): Promise<{ guide: StructuredGuide; chunks: GuideChunk[] } | null> {
  const proc = await prisma.procedure.findFirst({
    where: {
      id,
      factoryId,
      ...(verifiedOnly ? { status: 'verified' } : {}),
    },
    include: { steps: { orderBy: { stepNumber: 'asc' } } },
  });
  if (!proc) return null;

  const totalSteps = proc.steps.length;
  return {
    guide: mapProcedureToGuide(proc),
    chunks: proc.steps.map((s) => mapStepToChunk(s, proc, totalSteps)),
  };
}

export async function getFactoryKnowledgeStats(factoryId: string, verifiedOnly = false) {
  const procWhere: Prisma.ProcedureWhereInput = {
    factoryId,
    ...(verifiedOnly ? { status: 'verified' } : {}),
  };
  const stepWhere: Prisma.ProcedureStepWhereInput = {
    factoryId,
    ...(verifiedOnly ? { status: 'verified' } : {}),
  };

  const [procs, totalChunks, denseChunks] = await Promise.all([
    prisma.procedure.findMany({
      where: procWhere,
      select: { workerName: true, machineOrArea: true, status: true },
    }),
    prisma.procedureStep.count({ where: stepWhere }),
    prisma.procedureStep.count({
      where: { ...stepWhere, embeddingModel: getConfiguredEmbeddingModel() },
    }),
  ]);

  return {
    totalGuides: procs.length,
    verifiedGuides: procs.filter((p) => p.status === 'verified').length,
    draftGuides: verifiedOnly ? 0 : procs.filter((p) => p.status === 'draft').length,
    totalChunks,
    denseEmbeddedChunks: denseChunks,
    confidenceThreshold: INDUSTRIAL_CONSTANTS.CONFIDENCE_REFUSAL_THRESHOLD,
    indexedWorkers: Array.from(new Set(procs.map((p) => p.workerName))),
    indexedMachines: Array.from(new Set(procs.map((p) => p.machineOrArea))),
  };
}

export async function listFactoryChunks(factoryId: string, verifiedOnly = false): Promise<GuideChunk[]> {
  const procs = await prisma.procedure.findMany({
    where: {
      factoryId,
      ...(verifiedOnly ? { status: 'verified' } : {}),
    },
    include: { steps: { orderBy: { stepNumber: 'asc' } } },
    orderBy: { createdAt: 'desc' },
  });

  const chunks: GuideChunk[] = [];
  for (const p of procs) {
    const totalSteps = p.steps.length;
    for (const s of p.steps) {
      chunks.push(mapStepToChunk(s, p, totalSteps));
    }
  }
  return chunks;
}

export async function reembedFactoryProcedure(
  factoryId: string,
  id: string,
  embedFn: (text: string) => Promise<number[]>
): Promise<StructuredGuide | null> {
  const existing = await prisma.procedure.findFirst({
    where: { id, factoryId },
    include: { steps: { orderBy: { stepNumber: 'asc' } } },
  });
  if (!existing) return null;

  const totalSteps = existing.steps.length;
  let indexedCount = 0;
  let firstError: string | null = null;
  const computed: Array<{ stepId: string; vec: number[] | null; model: string | null; searchableContent: string }> = [];

  for (const s of existing.steps) {
    const searchableContent = buildStepSearchableContent(
      {
        task: existing.task,
        machine_or_area: existing.machineOrArea,
        purpose: existing.purpose,
        prerequisites: existing.prerequisites,
        ppe_required: existing.ppeRequired,
        warnings: existing.warnings,
        tools_required: existing.toolsRequired,
        common_mistakes: existing.commonMistakes,
        troubleshooting: existing.troubleshooting,
      },
      s.stepNumber,
      totalSteps,
      s.textEn,
      s.textOriginal
    );
    const { vec, model, error } = await computeStepEmbedding(searchableContent, embedFn);
    if (vec) indexedCount += 1;
    if (error && !firstError) firstError = error;
    computed.push({ stepId: s.id, vec, model, searchableContent });
  }

  const nextEmbedStatus =
    totalSteps === 0 ? 'pending' : firstError ? 'failed' : indexedCount === totalSteps ? 'indexed' : 'pending';

  const { procStepsTable } = getSchemaQualifiedTables();
  const updated = await prisma.$transaction(async (tx) => {
    for (const c of computed) {
      await tx.procedureStep.update({
        where: { id: c.stepId },
        data: {
          searchableContent: c.searchableContent,
          ...(c.model ? { embeddingModel: c.model } : {}),
        },
      });
      if (c.vec) {
        const lit = vectorLiteral(c.vec);
        await tx.$executeRaw`
          UPDATE ${procStepsTable}
          SET embedding = ${lit}::public.vector
          WHERE id = ${c.stepId} AND factory_id = ${factoryId}
        `;
      }
    }

    return tx.procedure.update({
      where: { id },
      data: {
        embeddingStatus: nextEmbedStatus,
        embeddingError: firstError,
        embeddingUpdatedAt: indexedCount > 0 ? new Date() : existing.embeddingUpdatedAt,
      },
      include: { steps: { orderBy: { stepNumber: 'asc' } } },
    });
  });

  return mapProcedureToGuide(updated);
}

export async function reviewFactoryProcedure(
  factoryId: string,
  id: string,
  action: 'approve' | 'reject',
  reviewerName: string,
  reason?: string,
  embedFn?: (text: string) => Promise<number[]>
): Promise<StructuredGuide | null> {
  const existing = await prisma.procedure.findFirst({ where: { id, factoryId } });
  if (!existing) return null;

  const nextStatus: ProcedureStatus = action === 'approve' ? 'verified' : 'rejected';
  await prisma.$transaction(async (tx) => {
    await tx.procedureStep.updateMany({
      where: { procedureId: id, factoryId },
      data: { status: nextStatus },
    });
    await tx.procedure.update({
      where: { id },
      data: {
        status: nextStatus,
        verifiedBy: reviewerName,
        verifiedAt: action === 'approve' ? new Date() : existing.verifiedAt,
        rejectionReason: action === 'reject' ? (reason || 'Rejected by Senior reviewer.') : null,
      },
    });
  });

  // Always attempt to generate/refresh pgvector embeddings on approval without ever losing the SOP if API fails
  if (action === 'approve' && embedFn) {
    const refreshed = await reembedFactoryProcedure(factoryId, id, embedFn);
    if (refreshed) return refreshed;
  }

  const finalRow = await prisma.procedure.findUnique({
    where: { id },
    include: { steps: { orderBy: { stepNumber: 'asc' } } },
  });
  return finalRow ? mapProcedureToGuide(finalRow) : null;
}

export async function updateFactoryProcedure(
  factoryId: string,
  id: string,
  updates: Partial<StructuredGuide>,
  editorName: string,
  changeSummary?: string,
  embedFn?: (text: string) => Promise<number[]>
): Promise<StructuredGuide | null> {
  const existing = await prisma.procedure.findFirst({
    where: { id, factoryId },
    include: { steps: { orderBy: { stepNumber: 'asc' } } },
  });
  if (!existing) return null;

  const prevHistory = Array.isArray(existing.historyJson) ? (existing.historyJson as any[]) : [];
  const snapshot = {
    version: existing.version,
    task: existing.task,
    machine_or_area: existing.machineOrArea,
    purpose: existing.purpose,
    prerequisites: existing.prerequisites,
    ppe_required: existing.ppeRequired,
    steps: existing.steps.map((s) => s.textEn),
    steps_multilingual: existing.steps.map((s) => ({
      step_number: s.stepNumber,
      text_original: s.textOriginal,
      text_en: s.textEn,
    })),
    warnings: existing.warnings,
    tools_required: existing.toolsRequired,
    common_mistakes: existing.commonMistakes,
    troubleshooting: existing.troubleshooting,
    missing_info_flags: existing.missingInfoFlags,
    modified_by: editorName,
    modified_at: new Date().toISOString(),
    change_summary: changeSummary || 'Procedure updated by Senior reviewer',
  };

  const nextTask = updates.task ?? existing.task;
  const nextMachine = updates.machine_or_area ?? existing.machineOrArea;
  const nextPurpose = updates.purpose !== undefined ? updates.purpose : existing.purpose;
  const nextPrerequisites = updates.prerequisites ?? existing.prerequisites;
  const nextPpe = updates.ppe_required ?? existing.ppeRequired;
  const nextWarnings = updates.warnings ?? existing.warnings;
  const nextTools = updates.tools_required ?? existing.toolsRequired;
  const nextMistakes = updates.common_mistakes ?? existing.commonMistakes;
  const nextTroubleshooting = updates.troubleshooting ?? existing.troubleshooting;
  const nextMissingFlags = updates.missing_info_flags ?? existing.missingInfoFlags;
  const nextSteps = updates.steps ?? existing.steps.map((s) => s.textEn);
  const nextStatus: ProcedureStatus = existing.status;

  const guideForTags: StructuredGuide = {
    ...mapProcedureToGuide(existing),
    task: nextTask,
    machine_or_area: nextMachine,
    purpose: nextPurpose,
    prerequisites: nextPrerequisites,
    ppe_required: nextPpe,
    warnings: nextWarnings,
    tools_required: nextTools,
    common_mistakes: nextMistakes,
    troubleshooting: nextTroubleshooting,
    missing_info_flags: nextMissingFlags,
    steps: nextSteps,
  };

  const preparedSteps: Array<{
    stepNumber: number;
    textOriginal: string;
    textEn: string;
    searchableContent: string;
    tags: string[];
    vec: number[] | null;
    embeddingModel: string | null;
  }> = [];

  let anyFailed = false;
  let firstError: string | null = null;
  let indexedCount = 0;

  for (let i = 0; i < nextSteps.length; i++) {
    const stepNumber = i + 1;
    const textEn = nextSteps[i];
    const prevStep = existing.steps.find((s) => s.stepNumber === stepNumber);
    const textOriginal =
      updates.steps_multilingual?.find((m) => m.step_number === stepNumber)?.text_original ||
      (prevStep && prevStep.textEn === textEn ? prevStep.textOriginal : textEn);
    const searchableContent = buildStepSearchableContent(guideForTags, stepNumber, nextSteps.length, textEn, textOriginal);
    const { vec, model, error } = await computeStepEmbedding(searchableContent, embedFn);
    if (vec) indexedCount += 1;
    if (error) {
      anyFailed = true;
      if (!firstError) firstError = error;
    }
    preparedSteps.push({
      stepNumber,
      textOriginal,
      textEn,
      searchableContent,
      tags: extractChunkTags(guideForTags, textEn, stepNumber),
      vec,
      embeddingModel: model,
    });
  }

  const nextEmbedStatus = !embedFn || nextSteps.length === 0
    ? 'pending'
    : anyFailed
    ? 'failed'
    : indexedCount === nextSteps.length
    ? 'indexed'
    : 'pending';

  const { procStepsTable } = getSchemaQualifiedTables();
  const updated = await prisma.$transaction(async (tx) => {
    // Replace active steps strictly with the new version (superseded versions exist ONLY in historyJson)
    await tx.procedureStep.deleteMany({ where: { procedureId: id, factoryId } });

    await tx.procedure.update({
      where: { id },
      data: {
        task: nextTask,
        machineOrArea: nextMachine,
        machineTag: nextMachine || existing.machineTag,
        purpose: nextPurpose,
        prerequisites: nextPrerequisites,
        ppeRequired: nextPpe,
        warnings: nextWarnings,
        toolsRequired: nextTools,
        commonMistakes: nextMistakes,
        troubleshooting: nextTroubleshooting,
        missingInfoFlags: nextMissingFlags,
        embeddingStatus: nextEmbedStatus,
        embeddingError: firstError,
        embeddingUpdatedAt: indexedCount > 0 ? new Date() : existing.embeddingUpdatedAt,
        version: existing.version + 1,
        verifiedBy: editorName,
        historyJson: [...prevHistory, snapshot],
      },
    });

    for (const st of preparedSteps) {
      const row = await tx.procedureStep.create({
        data: {
          procedureId: id,
          factoryId,
          stepNumber: st.stepNumber,
          languageOriginal: existing.language,
          textOriginal: st.textOriginal,
          textEn: st.textEn,
          searchableContent: st.searchableContent,
          embeddingModel: st.embeddingModel,
          status: nextStatus,
          tags: st.tags,
        },
      });
      if (st.vec) {
        const lit = vectorLiteral(st.vec);
        await tx.$executeRaw`
          UPDATE ${procStepsTable}
          SET embedding = ${lit}::public.vector
          WHERE id = ${row.id} AND factory_id = ${factoryId}
        `;
      }
    }

    return tx.procedure.findUnique({
      where: { id },
      include: { steps: { orderBy: { stepNumber: 'asc' } } },
    });
  });

  return mapProcedureToGuide(updated);
}

export async function deleteFactoryProcedure(factoryId: string, id: string): Promise<boolean> {
  const res = await prisma.procedure.deleteMany({ where: { id, factoryId } });
  return res.count > 0;
}

export type HybridRetrievalMode = 'hybrid_pgvector_fts' | 'pgvector' | 'pg_fts_only' | 'local_tfidf_fallback';

const QUERY_STOPWORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'how', 'do', 'does', 'i', 'to', 'on', 'in', 'at', 'of', 'for',
  'a', 'an', 'and', 'or', 'what', 'when', 'where', 'why', 'can', 'should', 'would', 'could', 'my',
  'me', 'we', 'our', 'please', 'tell', 'show', 'explain', 'give', 'about', 'with', 'from', 'it',
  'this', 'that', 'these', 'those', 'be', 'step', 'steps', 'procedure', 'sop', 'guide',
]);

/**
 * Extract industrial machine IDs / model codes / spec tokens (e.g., DX-200, HP-100, VMC-850, SP-130, M10)
 */
export function extractMachineIdentifiers(text: string): string[] {
  const matches = (text || '').match(/\b[A-Za-z]{1,6}[-/]?\d{1,5}[A-Za-z]?\b/g) || [];
  const seen = new Set<string>();
  for (const m of matches) {
    const clean = m.trim().toLowerCase();
    // Skip plain 1-digit numbers or pure English short words
    if (clean.length >= 2 && /\d/.test(clean) && /[a-z]/i.test(clean)) {
      seen.add(clean);
    }
  }
  return Array.from(seen);
}

/**
 * Normalize multilingual query into clean search terms for PostgreSQL FTS (`simple` dictionary)
 */
export function normalizeKeywordTerms(query: string): string[] {
  const cleaned = (query || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s\-/]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const tokens = cleaned.split(' ').filter(Boolean);
  const meaningful = new Set<string>();
  for (const t of tokens) {
    const stripped = t.replace(/^[-/]+|[-/]+$/g, '');
    if (stripped.length < 2) continue;
    if (QUERY_STOPWORDS.has(stripped)) continue;
    meaningful.add(stripped);
    // Split hyphenated codes too so "dx-200" matches both "dx-200" and "dx200"/"200"
    if (stripped.includes('-')) {
      for (const part of stripped.split('-')) {
        if (part.length >= 2) meaningful.add(part);
      }
      meaningful.add(stripped.replace(/-/g, ''));
    }
  }
  return Array.from(meaningful).slice(0, 18);
}

function classifyRelevance(
  score: number,
  threshold: number,
  exactIdMatch: boolean,
  semanticScore: number,
  keywordScore: number
): 'strong' | 'moderate' | 'weak' | 'none' {
  if (score <= 0.05) return 'none';
  if (score >= Math.max(0.72, threshold + 0.07) || (exactIdMatch && Math.max(semanticScore, keywordScore) >= 0.45 && score >= threshold)) {
    return 'strong';
  }
  if (score >= threshold) return 'moderate';
  if (score >= 0.35) return 'weak';
  return 'none';
}

function checkExactIdMatch(machineIds: string[], haystack: string): boolean {
  if (machineIds.length === 0) return false;
  const normHay = haystack.toLowerCase();
  const compactHay = normHay.replace(/[-\s/]/g, '');
  return machineIds.some((id) => normHay.includes(id) || compactHay.includes(id.replace(/[-\s/]/g, '')));
}

/**
 * Factory-scoped Hybrid RAG retrieval (Phase 3.2):
 * - Combines pgvector cosine similarity + PostgreSQL full-text/keyword retrieval (`simple` config)
 *   using Reciprocal Rank Fusion (RRF) + exact machine identifier boosting.
 * - Both SQL queries enforce `WHERE factory_id = $1 AND status = 'verified'` strictly.
 * - Reuses existing procedure_steps.embedding vectors (zero re-indexing).
 * - Deduplicates by procedure_id:step_number, preserves version/warning metadata,
 *   and returns truthful evidence-based relevance indicators.
 * - Falls back transparently to `pg_fts_only` when embeddings are unavailable,
 *   or `local_tfidf_fallback` strictly scoped to the factory's verified SOPs.
 */
export async function searchFactoryVerifiedProcedures(
  factoryId: string,
  query: string,
  topK = 5,
  threshold: number = INDUSTRIAL_CONSTANTS.CONFIDENCE_REFUSAL_THRESHOLD,
  embedFn?: (text: string) => Promise<number[]>
): Promise<SearchResponse & { retrievalMode: HybridRetrievalMode }> {
  const safeTopK = Math.max(1, Math.min(10, Math.floor(topK) || 5));
  const cleanQuery = (query || '').trim();
  if (!cleanQuery) {
    return {
      query: '',
      topScore: 0,
      confidencePercent: 0,
      threshold,
      refusalRequired: true,
      refusalReason: 'Empty search query provided.',
      relevanceLevel: 'none',
      emptyKnowledgeBase: false,
      embeddingAvailable: false,
      results: [],
      retrievalMode: 'pg_fts_only',
    };
  }

  // Fast empty-KB check: avoid spending an embedding API call when this factory has 0 verified SOPs
  const verifiedProcCount = await prisma.procedure.count({
    where: { factoryId, status: 'verified' },
  });
  if (verifiedProcCount === 0) {
    return {
      query: cleanQuery,
      topScore: 0,
      confidencePercent: 0,
      threshold,
      refusalRequired: true,
      refusalReason: 'No verified procedures exist in this factory knowledge base yet.',
      relevanceLevel: 'none',
      emptyKnowledgeBase: true,
      embeddingAvailable: false,
      results: [],
      retrievalMode: 'pg_fts_only',
    };
  }

  const { procStepsTable, procsTable } = getSchemaQualifiedTables();
  const candidateLimit = Math.min(25, safeTopK * 4);
  const keywordTerms = normalizeKeywordTerms(cleanQuery);
  const machineIds = extractMachineIdentifiers(cleanQuery);

  // 1. Semantic pgvector retrieval (reuses existing embeddings; zero re-indexing)
  let semanticRows: Array<{ id: string; procedure_id: string; similarity: number }> = [];
  let embeddingAvailable = false;

  const denseCount = await prisma.procedureStep.count({
    where: {
      factoryId,
      status: 'verified',
      embeddingModel: getConfiguredEmbeddingModel(),
    },
  });

  if (embedFn && denseCount > 0) {
    try {
      const qVec = await embedFn(cleanQuery);
      if (isDenseEmbedding(qVec)) {
        embeddingAvailable = true;
        const lit = vectorLiteral(qVec);
        semanticRows = await prisma.$queryRaw<Array<{ id: string; procedure_id: string; similarity: number }>>`
          SELECT ps.id, ps.procedure_id, (1 - (ps.embedding OPERATOR(public.<=>) ${lit}::public.vector))::float AS similarity
          FROM ${procStepsTable} ps
          INNER JOIN ${procsTable} p ON p.id = ps.procedure_id
          WHERE ps.factory_id = ${factoryId}
            AND p.factory_id = ${factoryId}
            AND ps.status::text = 'verified'
            AND p.status::text = 'verified'
            AND ps.embedding IS NOT NULL
            AND ps.embedding_model = ${getConfiguredEmbeddingModel()}
          ORDER BY ps.embedding OPERATOR(public.<=>) ${lit}::public.vector
          LIMIT ${candidateLimit}
        `;
      }
    } catch (err: any) {
      console.warn('[KnowledgeStore] pgvector semantic search unavailable:', err?.message);
    }
  }

  // 2. PostgreSQL full-text / keyword retrieval (strictly verified + factory-scoped)
  let ftsRows: Array<{ id: string; procedure_id: string; kw_rank: number }> = [];
  const ftsTokens = Array.from(
    new Set(
      keywordTerms
        .flatMap((t) => t.split(/[-/\s]+/))
        .map((t) => t.replace(/[^\p{L}\p{N}]/gu, '').trim())
        .filter((t) => t.length >= 2)
    )
  );
  if (ftsTokens.length > 0) {
    const tsQueryStr = ftsTokens.join(' | ');
    try {
      ftsRows = await prisma.$queryRaw<Array<{ id: string; procedure_id: string; kw_rank: number }>>`
        SELECT
          ps.id,
          ps.procedure_id,
          ts_rank_cd(
            to_tsvector('simple', replace(coalesce(ps.searchable_content, '') || ' ' || coalesce(p.task, '') || ' ' || coalesce(p.machine_or_area, '') || ' ' || coalesce(p.machine_tag, ''), '-', ' ')),
            to_tsquery('simple', ${tsQueryStr})
          )::float AS kw_rank
        FROM ${procStepsTable} ps
        INNER JOIN ${procsTable} p ON p.id = ps.procedure_id
        WHERE ps.factory_id = ${factoryId}
          AND p.factory_id = ${factoryId}
          AND ps.status::text = 'verified'
          AND p.status::text = 'verified'
          AND to_tsvector('simple', replace(coalesce(ps.searchable_content, '') || ' ' || coalesce(p.task, '') || ' ' || coalesce(p.machine_or_area, '') || ' ' || coalesce(p.machine_tag, ''), '-', ' '))
              @@ to_tsquery('simple', ${tsQueryStr})
        ORDER BY kw_rank DESC
        LIMIT ${candidateLimit}
      `;
    } catch (err: any) {
      console.warn('[KnowledgeStore] PostgreSQL FTS query fallback:', err?.message);
    }
  }

  // 3. Merge semantic + FTS candidates using Reciprocal Rank Fusion (RRF)
  const RRF_K = 60;
  const candidateMap = new Map<string, {
    id: string;
    procedureId: string;
    semanticScore: number;
    semanticRank: number | null;
    kwRawRank: number;
    kwRank: number | null;
  }>();

  semanticRows.forEach((row, idx) => {
    const sim = Math.max(0, Math.min(1, Number(row.similarity) || 0));
    candidateMap.set(row.id, {
      id: row.id,
      procedureId: row.procedure_id,
      semanticScore: sim,
      semanticRank: idx + 1,
      kwRawRank: 0,
      kwRank: null,
    });
  });

  ftsRows.forEach((row, idx) => {
    const existing = candidateMap.get(row.id);
    if (existing) {
      existing.kwRawRank = Math.max(0, Number(row.kw_rank) || 0);
      existing.kwRank = idx + 1;
    } else {
      candidateMap.set(row.id, {
        id: row.id,
        procedureId: row.procedure_id,
        semanticScore: 0,
        semanticRank: null,
        kwRawRank: Math.max(0, Number(row.kw_rank) || 0),
        kwRank: idx + 1,
      });
    }
  });

  if (candidateMap.size > 0) {
    const procIds = Array.from(new Set(Array.from(candidateMap.values()).map((c) => c.procedureId)));
    const procs = await prisma.procedure.findMany({
      where: { id: { in: procIds }, factoryId, status: 'verified' },
      include: { steps: { orderBy: { stepNumber: 'asc' } } },
    });
    const procMap = new Map(procs.map((p) => [p.id, p]));

    const maxKw = Math.max(...Array.from(candidateMap.values()).map((c) => c.kwRawRank), 0.0001);
    const dedupMap = new Map<string, ReturnType<typeof Object.assign>>();

    const fusedList = Array.from(candidateMap.values())
      .map((c) => {
        const proc = procMap.get(c.procedureId);
        if (!proc) return null;
        const step = proc.steps.find((s) => s.id === c.id);
        if (!step) return null;

        const chunk = mapStepToChunk(step, proc, proc.steps.length);
        const haystack = `${proc.task} ${proc.machineOrArea} ${proc.machineTag} ${step.searchableContent}`;
        const exactIdMatch = checkExactIdMatch(machineIds, haystack);

        // Compute normalized keyword overlap coverage (how many meaningful query terms appear in this chunk)
        const lowerHay = haystack.toLowerCase();
        const termHits = keywordTerms.length > 0
          ? keywordTerms.filter((t) => lowerHay.includes(t)).length / keywordTerms.length
          : 0;
        const kwNorm = ftsRows.length > 0
          ? Math.max(termHits, (c.kwRawRank / maxKw) * 0.85)
          : termHits;

        const rrf =
          (c.semanticRank !== null ? 1 / (RRF_K + c.semanticRank) : 0) +
          (c.kwRank !== null ? 1 / (RRF_K + c.kwRank) : 0);

        // Fused evidence score [0..1]
        let score: number;
        if (embeddingAvailable && ftsRows.length > 0) {
          score = c.semanticScore * 0.65 + kwNorm * 0.30 + (exactIdMatch ? 0.12 : 0);
        } else if (embeddingAvailable) {
          score = c.semanticScore * 0.88 + kwNorm * 0.12 + (exactIdMatch ? 0.08 : 0);
        } else {
          // pg_fts_only mode: rely strictly on real keyword term coverage + exact machine ID match
          score = kwNorm * 0.88 + (exactIdMatch ? 0.15 : 0);
        }
        // Penalize when user explicitly asked for a specific machine ID that does NOT appear anywhere in this SOP
        if (machineIds.length > 0 && !exactIdMatch && c.semanticScore < 0.82) {
          score *= 0.72;
        }
        score = Math.max(0, Math.min(0.99, Number(score.toFixed(4))));

        const resultItem = {
          chunk,
          score,
          confidencePercent: Math.round(score * 100),
          isGrounded: score >= threshold,
          semanticScore: Number(c.semanticScore.toFixed(4)),
          keywordScore: Number(kwNorm.toFixed(4)),
          rrfScore: Number(rrf.toFixed(5)),
          exactIdMatch,
          relevanceLevel: classifyRelevance(score, threshold, exactIdMatch, c.semanticScore, kwNorm),
        };
        return resultItem;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.score - a.score || (b.rrfScore || 0) - (a.rrfScore || 0));

    // Deduplicate by procedure_id:step_number
    const deduped: typeof fusedList = [];
    for (const item of fusedList) {
      const key = `${item.chunk.procedure_id}:${item.chunk.step_number}`;
      if (!dedupMap.has(key)) {
        dedupMap.set(key, true);
        deduped.push(item);
      }
      if (deduped.length >= safeTopK) break;
    }

    if (deduped.length > 0) {
      const top = deduped[0];
      const topScore = top.score;
      const confidencePercent = Math.round(topScore * 100);

      // Ambiguity detection: when user gives no specific machine ID and top 2 distinct procedures
      // have very close moderate scores with low keyword specificity
      const distinctTopProcs = deduped.filter((d) => d.chunk.procedure_id !== top.chunk.procedure_id);
      const secondDiffProc = distinctTopProcs[0];
      const ambiguousMatch = Boolean(
        machineIds.length === 0 &&
        secondDiffProc &&
        topScore >= threshold &&
        secondDiffProc.score >= threshold &&
        topScore - secondDiffProc.score <= 0.03 &&
        (top.keywordScore || 0) < 0.55 &&
        top.chunk.machineOrArea.toLowerCase() !== secondDiffProc.chunk.machineOrArea.toLowerCase()
      );

      const refusalRequired = topScore < threshold || ambiguousMatch;
      const retrievalMode: HybridRetrievalMode =
        embeddingAvailable && ftsRows.length > 0
          ? 'hybrid_pgvector_fts'
          : embeddingAvailable
          ? 'pgvector'
          : 'pg_fts_only';

      const refusalReason = ambiguousMatch
        ? `Multiple verified procedures matched closely (${top.chunk.machineOrArea}: "${top.chunk.task}" and ${secondDiffProc.chunk.machineOrArea}: "${secondDiffProc.chunk.task}"). Specify the machine ID or procedure name.`
        : refusalRequired
        ? `Top retrieved evidence (${top.relevanceLevel} match, ${confidencePercent}% score) is below the safety threshold (${Math.round(threshold * 100)}%).`
        : undefined;

      const best = top.chunk;
      return {
        query: cleanQuery,
        topScore,
        confidencePercent,
        threshold,
        refusalRequired,
        refusalReason,
        relevanceLevel: top.relevanceLevel,
        emptyKnowledgeBase: false,
        embeddingAvailable,
        ambiguousMatch,
        results: deduped,
        topCitation: !refusalRequired
          ? {
              procedureId: best.procedure_id,
              workerName: best.workerName,
              task: best.task,
              machineOrArea: best.machineOrArea,
              recordedAt: best.recordedAt,
              stepNumber: best.stepNumber,
              totalSteps: best.totalSteps,
              verifiedBy: best.verified_by,
              verifiedAt: best.verified_at,
              version: best.version,
              textOriginal: best.text_original,
            }
          : undefined,
        retrievalMode,
      };
    }
  }

  // Final fallback: ephemeral per-request TF-IDF store strictly scoped to THIS factory's verified SOPs
  const guides = await listFactoryProcedures(factoryId, { verifiedOnly: true });
  const localStore = new InMemoryVectorStore(threshold);
  if (guides.length > 0) {
    await localStore.loadGuides(guides);
  }
  const searchRes = await localStore.search(cleanQuery, safeTopK, undefined, undefined, 'verified');
  const enrichedResults = searchRes.results.map((r) => {
    const exactIdMatch = checkExactIdMatch(machineIds, `${r.chunk.task} ${r.chunk.machineOrArea} ${r.chunk.stepText}`);
    return {
      ...r,
      semanticScore: 0,
      keywordScore: Number(r.score.toFixed(4)),
      exactIdMatch,
      relevanceLevel: classifyRelevance(r.score, threshold, exactIdMatch, 0, r.score),
    };
  });
  return {
    ...searchRes,
    results: enrichedResults,
    relevanceLevel: enrichedResults[0]?.relevanceLevel || 'none',
    emptyKnowledgeBase: false,
    embeddingAvailable,
    ambiguousMatch: false,
    retrievalMode: 'local_tfidf_fallback',
  };
}
