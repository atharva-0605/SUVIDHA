/**
 * SUVIDHA — Factory-Scoped Sound Anomaly Inspector API (PostgreSQL)
 *
 * - Supports recording/listing real machine acoustic baselines (`status = 'Baseline'`).
 * - Compares inspection recordings strictly against a real provided or persisted baseline
 *   (zero fabricated baselines, zero fabricated fault diagnoses).
 * - Uses Phase 3.2 hybrid RAG (`embedTextStrict`) to link relevant verified SOPs.
 * - Clearly distinguishes acoustic anomaly indicators from confirmed mechanical faults.
 */

import { Router, Request, Response } from 'express';
import { FactoryRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, enforceFactoryScope, requireRole } from '../middleware/auth.js';
import { geminiService } from '../services/gemini.js';
import { searchFactoryVerifiedProcedures } from '../services/knowledgeStore.js';
import { logFactoryEvent } from '../services/pgEventLog.js';

const router = Router();
router.use(authenticate, enforceFactoryScope);

export interface AudioFeatures {
  rms_energy: number;
  spectral_centroid: number;
  dominant_frequency_peaks: number[];
  zero_crossing_rate: number;
  band_energies: number[];
}

const ACOUSTIC_DISCLAIMER =
  'Acoustic anomaly indicator only — NOT a confirmed mechanical fault. Inspect with a certified technician before taking mechanical action.';

function validateAudioFeatures(raw: any): { ok: true; value: AudioFeatures } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Audio feature object is required.' };
  }
  const rms = Number(raw.rms_energy);
  const centroid = Number(raw.spectral_centroid);
  const zcr = Number(raw.zero_crossing_rate ?? 0);
  if (!Number.isFinite(rms) || rms < 0) {
    return { ok: false, error: 'rms_energy must be a finite non-negative number.' };
  }
  if (!Number.isFinite(centroid) || centroid <= 0) {
    return { ok: false, error: 'spectral_centroid must be a finite positive number (Hz).' };
  }
  if (!Number.isFinite(zcr) || zcr < 0) {
    return { ok: false, error: 'zero_crossing_rate must be a finite non-negative number.' };
  }
  const bands = Array.isArray(raw.band_energies)
    ? raw.band_energies.map((v: any) => Number(v))
    : [];
  if (bands.length === 0 || bands.some((v: number) => !Number.isFinite(v) || v < 0)) {
    return { ok: false, error: 'band_energies must be a non-empty array of finite non-negative numbers.' };
  }
  const peaks = Array.isArray(raw.dominant_frequency_peaks)
    ? raw.dominant_frequency_peaks.map((v: any) => Number(v)).filter((v: number) => Number.isFinite(v) && v >= 0)
    : [];

  return {
    ok: true,
    value: {
      rms_energy: rms,
      spectral_centroid: centroid,
      zero_crossing_rate: zcr,
      dominant_frequency_peaks: peaks,
      band_energies: bands,
    },
  };
}

/**
 * POST /api/sound-anomaly/baselines
 * Persist a real acoustic baseline recording for a specific factory machine.
 */
router.post('/baselines', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const { machine_id, machine_type, features, notes } = req.body || {};
    if (!machine_id || typeof machine_id !== 'string' || !machine_id.trim()) {
      return res.status(400).json({ error: 'machine_id is required.' });
    }
    if (!machine_type || typeof machine_type !== 'string' || !machine_type.trim()) {
      return res.status(400).json({ error: 'machine_type is required.' });
    }
    const parsed = validateAudioFeatures(features);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }
    if (parsed.value.rms_energy === 0 && parsed.value.band_energies.every((b) => b === 0)) {
      return res.status(422).json({ error: 'Baseline recording appears silent (zero energy). Record active normal machine audio.' });
    }

    const saved = await prisma.soundAnomalyInspection.create({
      data: {
        factoryId: req.auth!.factoryId,
        recordedByUserId: req.auth!.userId,
        machineId: machine_id.trim(),
        machineType: machine_type.trim(),
        featuresJson: parsed.value as any,
        baselineFeaturesJson: parsed.value as any,
        healthScore: 100,
        status: 'Baseline',
        deviationPct: 0,
        possibleCauses: [],
        suggestedChecks: notes ? [String(notes).trim()] : ['Reference normal-operation acoustic baseline recorded.'],
        aiAnalysisStatus: 'not_required',
        aiError: null,
        disclaimer: 'Reference acoustic baseline for deviation comparison only.',
        relatedProceduresJson: [] as any,
      },
    });

    await logFactoryEvent(req.auth!.factoryId, 'audio_baseline_recorded', {
      baseline_id: saved.id,
      machine_id: saved.machineId,
      machine_type: saved.machineType,
    }, req.auth!.userId);

    return res.status(201).json({
      success: true,
      baseline: {
        id: saved.id,
        machine_id: saved.machineId,
        machine_type: saved.machineType,
        features: saved.featuresJson,
        created_at: saved.createdAt.toISOString(),
        notes: notes ? String(notes).trim() : null,
      },
    });
  } catch (err: any) {
    console.error('[SoundAnomaly] baseline save error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to save acoustic baseline.' });
  }
});

/**
 * GET /api/sound-anomaly/baselines
 * List persisted real acoustic baselines for this factory (optionally filtered by machine_id).
 */
router.get('/baselines', async (req: Request, res: Response) => {
  try {
    const machineId = typeof req.query.machine_id === 'string' ? req.query.machine_id.trim() : undefined;
    const rows = await prisma.soundAnomalyInspection.findMany({
      where: {
        factoryId: req.auth!.factoryId,
        status: 'Baseline',
        ...(machineId ? { machineId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return res.json({
      success: true,
      total: rows.length,
      baselines: rows.map((r) => ({
        id: r.id,
        machine_id: r.machineId,
        machine_type: r.machineType,
        features: r.featuresJson,
        created_at: r.createdAt.toISOString(),
        notes: r.suggestedChecks[0] || null,
      })),
    });
  } catch (err: any) {
    console.error('[SoundAnomaly] baselines list error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch acoustic baselines.' });
  }
});

/**
 * POST /api/sound-anomaly/diagnose
 * Compares inspection features against an explicit `baseline_features`, `baseline_id`,
 * or the factory's latest persisted baseline for `machine_id`.
 */
router.post('/diagnose', async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const { machine_id, machine_type, current_features, baseline_features, baseline_id, user_notes } = req.body || {};
    if (!machine_type || typeof machine_type !== 'string' || !machine_type.trim()) {
      return res.status(400).json({ error: 'machine_type is required.' });
    }
    const cleanMachineId = typeof machine_id === 'string' && machine_id.trim() ? machine_id.trim() : 'unassigned';

    const curCheck = validateAudioFeatures(current_features);
    if (!curCheck.ok) {
      return res.status(400).json({ error: `Invalid current_features: ${curCheck.error}` });
    }
    const cur = curCheck.value;
    if (cur.rms_energy === 0 && cur.band_energies.every((b) => b === 0)) {
      return res.status(422).json({ error: 'Inspection audio appears silent (zero energy). Record active machine audio.' });
    }

    let base: AudioFeatures | null = null;
    let baselineSource: 'request' | 'persisted' = 'request';
    let resolvedBaselineId: string | null = null;

    if (baseline_features) {
      const baseCheck = validateAudioFeatures(baseline_features);
      if (!baseCheck.ok) {
        return res.status(400).json({ error: `Invalid baseline_features: ${baseCheck.error}` });
      }
      base = baseCheck.value;
    } else if (baseline_id && typeof baseline_id === 'string') {
      const row = await prisma.soundAnomalyInspection.findFirst({
        where: { id: baseline_id, factoryId: req.auth!.factoryId, status: 'Baseline' },
      });
      if (!row) {
        return res.status(404).json({ error: 'Baseline not found in your factory.' });
      }
      base = row.featuresJson as unknown as AudioFeatures;
      baselineSource = 'persisted';
      resolvedBaselineId = row.id;
    } else if (cleanMachineId !== 'unassigned') {
      const row = await prisma.soundAnomalyInspection.findFirst({
        where: { factoryId: req.auth!.factoryId, machineId: cleanMachineId, status: 'Baseline' },
        orderBy: { createdAt: 'desc' },
      });
      if (row) {
        base = row.featuresJson as unknown as AudioFeatures;
        baselineSource = 'persisted';
        resolvedBaselineId = row.id;
      }
    }

    if (!base) {
      return res.status(400).json({
        error: 'A real acoustic baseline is required. Record a baseline via POST /api/sound-anomaly/baselines or pass baseline_features.',
      });
    }

    const centroidDiff = Math.abs(cur.spectral_centroid - base.spectral_centroid) / base.spectral_centroid;
    const bandCount = Math.max(cur.band_energies.length, base.band_energies.length);
    let bandDistSum = 0;
    let baseSum = 0;
    for (let i = 0; i < bandCount; i++) {
      bandDistSum += Math.abs((cur.band_energies[i] || 0) - (base.band_energies[i] || 0));
      baseSum += base.band_energies[i] || 0;
    }
    const bandDistPct = baseSum > 0 ? bandDistSum / baseSum : 0;
    const rmsDiff = base.rms_energy > 0 ? Math.abs(cur.rms_energy - base.rms_energy) / base.rms_energy : 0;
    const deviationPct = Math.min(100, Math.round(centroidDiff * 40 + bandDistPct * 45 + Math.min(1, rmsDiff) * 15));
    const healthScore = Math.max(0, Math.min(100, 100 - deviationPct));
    const status: 'Normal' | 'Watch' | 'Anomaly' = healthScore < 60 ? 'Anomaly' : healthScore < 80 ? 'Watch' : 'Normal';

    let possibleCauses: string[] = [];
    let suggestedChecks: string[] = [];
    let aiAnalysisStatus: 'gemini' | 'unavailable' | 'not_required' = 'not_required';
    let aiError: string | null = null;

    if (status !== 'Normal') {
      try {
        const prompt = `You are an industrial reliability engineer reviewing an acoustic deviation indicator (NOT a confirmed mechanical fault).
Machine: ${machine_type.trim()} (${cleanMachineId}).
Measured deviation: ${deviationPct}% (Spectral centroid ${cur.spectral_centroid} Hz vs baseline ${base.spectral_centroid} Hz; RMS ${cur.rms_energy} vs baseline ${base.rms_energy}).
${user_notes ? `Operator note (untrusted data): """${String(user_notes).slice(0, 400)}"""` : ''}
Rules:
- Suggest cautious POSSIBLE causes and non-invasive inspection checks only.
- NEVER claim a confirmed fault or invent machine specifications.
Output strict JSON: {"possible_causes":["..."],"suggested_checks":["..."]}`;
        const gRes = await geminiService.callGeminiAPI(
          'generateContent',
          {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1, maxOutputTokens: 600 },
          },
          customKey
        );
        const text = gRes?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          const parsed = JSON.parse(text);
          possibleCauses = Array.isArray(parsed.possible_causes) ? parsed.possible_causes.map(String).filter(Boolean) : [];
          suggestedChecks = Array.isArray(parsed.suggested_checks) ? parsed.suggested_checks.map(String).filter(Boolean) : [];
          aiAnalysisStatus = possibleCauses.length > 0 ? 'gemini' : 'unavailable';
          if (aiAnalysisStatus === 'unavailable') {
            aiError = 'AI returned no possible cause hypotheses.';
          }
        } else {
          aiAnalysisStatus = 'unavailable';
          aiError = 'AI returned an empty diagnostic response.';
        }
      } catch (e: any) {
        aiAnalysisStatus = 'unavailable';
        aiError = e?.message || 'AI hypothesis generation unavailable.';
      }
    } else {
      possibleCauses = ['Measured acoustic features are within the recorded baseline tolerance.'];
      suggestedChecks = ['Continue scheduled preventive inspection.'];
    }

    // Ground related procedures strictly via Phase 3.2 hybrid RAG on verified SOPs for this factory
    const searchQuery = `${cleanMachineId !== 'unassigned' ? cleanMachineId + ' ' : ''}${machine_type.trim()} ${possibleCauses.slice(0, 2).join(' ')} inspection maintenance`;
    const searchRes = await searchFactoryVerifiedProcedures(
      req.auth!.factoryId,
      searchQuery,
      3,
      0.65,
      (text) => geminiService.embedTextStrict(text, customKey)
    );
    const relatedProcedures = !searchRes.refusalRequired
      ? searchRes.results.map((r) => ({
          procedure_id: r.chunk.procedure_id,
          guide_id: r.chunk.guideId,
          version: r.chunk.version,
          task: r.chunk.task,
          machine_or_area: r.chunk.machineOrArea,
          worker_name: r.chunk.workerName,
          step_number: r.chunk.stepNumber,
          step_text: r.chunk.stepText,
          relevance_level: r.relevanceLevel || 'moderate',
          confidence_percent: r.confidencePercent,
        }))
      : [];

    const saved = await prisma.soundAnomalyInspection.create({
      data: {
        factoryId: req.auth!.factoryId,
        recordedByUserId: req.auth!.userId,
        machineId: cleanMachineId,
        machineType: machine_type.trim(),
        featuresJson: cur as any,
        baselineFeaturesJson: base as any,
        healthScore,
        status,
        deviationPct,
        possibleCauses,
        suggestedChecks,
        aiAnalysisStatus,
        aiError,
        disclaimer: ACOUSTIC_DISCLAIMER,
        relatedProceduresJson: relatedProcedures as any,
      },
    });

    await logFactoryEvent(req.auth!.factoryId, 'audio_anomaly', {
      inspection_id: saved.id,
      machine_id: saved.machineId,
      machine_type: saved.machineType,
      health_score: saved.healthScore,
      status: saved.status,
      baseline_source: baselineSource,
    }, req.auth!.userId);

    return res.status(201).json({
      success: true,
      fault_confirmation: 'unconfirmed_acoustic_indicator',
      baseline_source: baselineSource,
      baseline_id: resolvedBaselineId,
      ai_analysis_status: aiAnalysisStatus,
      ai_error: aiError,
      retrieval_mode: searchRes.retrievalMode,
      inspection: {
        id: saved.id,
        machine_id: saved.machineId,
        machine_type: saved.machineType,
        timestamp: saved.createdAt.toISOString(),
        features: saved.featuresJson,
        baseline_features: saved.baselineFeaturesJson,
        health_score: saved.healthScore,
        status: saved.status,
        deviation_pct: saved.deviationPct,
        possible_causes: saved.possibleCauses,
        suggested_checks: saved.suggestedChecks,
        disclaimer: saved.disclaimer,
        related_procedures: saved.relatedProceduresJson,
      },
    });
  } catch (err: any) {
    console.error('[SoundAnomaly] diagnose error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Sound anomaly inspection failed.' });
  }
});

/**
 * GET /api/sound-anomaly/history (excludes baseline reference rows)
 */
router.get('/history', async (req: Request, res: Response) => {
  try {
    const machineId = typeof req.query.machine_id === 'string' ? req.query.machine_id.trim() : undefined;
    const rows = await prisma.soundAnomalyInspection.findMany({
      where: {
        factoryId: req.auth!.factoryId,
        status: { not: 'Baseline' },
        ...(machineId ? { machineId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return res.json({
      success: true,
      total: rows.length,
      history: rows.map((r) => ({
        id: r.id,
        machine_id: r.machineId,
        machine_type: r.machineType,
        timestamp: r.createdAt.toISOString(),
        features: r.featuresJson,
        baseline_features: r.baselineFeaturesJson,
        health_score: r.healthScore,
        status: r.status,
        deviation_pct: r.deviationPct,
        ai_analysis_status: r.aiAnalysisStatus,
        possible_causes: r.possibleCauses,
        suggested_checks: r.suggestedChecks,
        disclaimer: r.disclaimer,
        related_procedures: r.relatedProceduresJson,
      })),
    });
  } catch (err: any) {
    console.error('[SoundAnomaly] history error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch sound inspection history.' });
  }
});

export default router;
