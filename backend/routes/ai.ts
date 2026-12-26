/**
 * SUVIDHA — Factory-Scoped AI Routes (PostgreSQL + pgvector RAG)
 */

import { Router, Request, Response } from 'express';
import multer from 'multer';
import { FactoryRole } from '@prisma/client';
import { geminiService, TranscriptionResult } from '../services/gemini.js';
import {
  createProcedureWithSteps,
  getFactoryKnowledgeStats,
  searchFactoryVerifiedProcedures,
} from '../services/knowledgeStore.js';
import { logFactoryEvent } from '../services/pgEventLog.js';
import { authenticate, requireRole, enforceFactoryScope } from '../middleware/auth.js';
import { normalizeLanguageCode, detectLanguage } from '../utils/i18n.js';
import { validateAudioPreflight } from '../utils/audioPreflight.js';

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/ogg',
  'audio/opus',
  'audio/flac',
  'audio/aac',
]);

function normalizeAudioMime(rawMime?: string, fileName?: string): string {
  const clean = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (clean && ALLOWED_AUDIO_MIME_TYPES.has(clean)) return clean;
  const ext = (fileName || '').split('.').pop()?.toLowerCase();
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'wav') return 'audio/wav';
  if (ext === 'm4a' || ext === 'mp4') return 'audio/mp4';
  if (ext === 'ogg') return 'audio/ogg';
  if (ext === 'flac') return 'audio/flac';
  if (ext === 'aac') return 'audio/aac';
  if (ext === 'webm') return 'audio/webm';
  return clean;
}

const router = Router();
const upload = multer({
  limits: { fileSize: 25 * 1024 * 1024 },
  storage: multer.memoryStorage(),
});

router.use(authenticate, enforceFactoryScope);

/**
 * POST /api/ai/transcribe (SENIOR only — SOP ingestion; English, Hindi, Marathi, Hinglish)
 */
router.post('/transcribe', requireRole(FactoryRole.SENIOR), upload.single('audio'), async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const languageHint = req.body.language || 'English';
    let result: TranscriptionResult;

    if (req.file) {
      const mime = normalizeAudioMime(req.file.mimetype, req.file.originalname);
      if (!ALLOWED_AUDIO_MIME_TYPES.has(mime)) {
        return res.status(415).json({
          error: `Unsupported audio file type (${req.file.mimetype || 'unknown'}). Upload WebM, WAV, MP3, M4A, OGG, FLAC, or AAC.`,
        });
      }
      if (req.file.buffer.length === 0) {
        return res.status(400).json({ error: 'Uploaded audio file is empty.' });
      }
      const preflight = validateAudioPreflight(req.file.buffer, mime);
      if (!preflight.ok) {
        return res.status(preflight.httpStatus).json({
          error: preflight.error,
          is_unclear: preflight.httpStatus === 422,
          code: preflight.code,
          metrics: preflight.metrics || null,
        });
      }
      result = await geminiService.transcribeAudio(req.file.buffer, mime, languageHint, customKey);
    } else if (req.body.audioBase64) {
      const mime = normalizeAudioMime(req.body.mimeType);
      if (!ALLOWED_AUDIO_MIME_TYPES.has(mime)) {
        return res.status(415).json({
          error: `Unsupported audio MIME type (${req.body.mimeType || 'unknown'}).`,
        });
      }
      const buffer = Buffer.from(req.body.audioBase64, 'base64');
      if (buffer.length === 0) {
        return res.status(400).json({ error: 'Audio payload is empty.' });
      }
      const preflight = validateAudioPreflight(buffer, mime);
      if (!preflight.ok) {
        return res.status(preflight.httpStatus).json({
          error: preflight.error,
          is_unclear: preflight.httpStatus === 422,
          code: preflight.code,
          metrics: preflight.metrics || null,
        });
      }
      result = await geminiService.transcribeAudio(buffer, mime, languageHint, customKey);
    } else if (req.body.transcript && typeof req.body.transcript === 'string' && req.body.transcript.trim()) {
      result = await geminiService.translateSourceText(req.body.transcript, languageHint, customKey);
    } else {
      return res.status(400).json({ error: 'No audio file or transcript provided.' });
    }

    if (result.is_unclear) {
      return res.status(422).json({
        error: result.unclear_reason || 'Recording is unclear or unintelligible. Re-record closer to the mic or type the notes.',
        is_unclear: true,
        original_transcript: result.original_transcript,
        detected_language: result.detected_language,
        detected_language_name: result.detected_language_name,
      });
    }

    return res.json({
      transcript: result.original_transcript,
      original_transcript: result.original_transcript,
      detected_language: result.detected_language,
      detected_language_name: result.detected_language_name,
      english_transcript: result.english_transcript,
      is_unclear: false,
    });
  } catch (err: any) {
    console.error('[AI] transcribe error:', err?.message || 'unknown');
    return res.status(502).json({ error: err?.message || 'Audio transcription failed.' });
  }
});

/**
 * POST /api/ai/extract (SENIOR only — SOP structuring)
 */
router.post('/extract', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const { transcript, english_transcript, worker_name, machine_or_area, language } = req.body || {};
    if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
      return res.status(400).json({ error: 'Transcript is required for structured extraction.' });
    }
    const guide = await geminiService.extractStructuredGuide(
      transcript,
      { worker_name, machine_or_area, language, english_transcript },
      customKey
    );
    return res.json({ guide });
  } catch (err: any) {
    console.error('[AI] extract error:', err?.message || 'unknown');
    return res.status(502).json({ error: err?.message || 'Structured extraction failed.' });
  }
});

/**
 * POST /api/ai/transcribe-and-extract (SENIOR only — persists draft SOP in PostgreSQL)
 */
router.post('/transcribe-and-extract', requireRole(FactoryRole.SENIOR), upload.single('audio'), async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const { worker_name, machine_or_area, language } = req.body || {};
    let tr: TranscriptionResult;

    if (req.file) {
      const mime = normalizeAudioMime(req.file.mimetype, req.file.originalname);
      if (!ALLOWED_AUDIO_MIME_TYPES.has(mime)) {
        return res.status(415).json({
          error: `Unsupported audio file type (${req.file.mimetype || 'unknown'}). Upload WebM, WAV, MP3, M4A, OGG, FLAC, or AAC.`,
        });
      }
      if (req.file.buffer.length === 0) {
        return res.status(400).json({ error: 'Uploaded audio file is empty.' });
      }
      const preflight = validateAudioPreflight(req.file.buffer, mime);
      if (!preflight.ok) {
        return res.status(preflight.httpStatus).json({
          error: preflight.error,
          is_unclear: preflight.httpStatus === 422,
          code: preflight.code,
          metrics: preflight.metrics || null,
        });
      }
      tr = await geminiService.transcribeAudio(req.file.buffer, mime, language, customKey);
    } else if (req.body.audioBase64) {
      const mime = normalizeAudioMime(req.body.mimeType);
      if (!ALLOWED_AUDIO_MIME_TYPES.has(mime)) {
        return res.status(415).json({ error: `Unsupported audio MIME type (${req.body.mimeType || 'unknown'}).` });
      }
      const buffer = Buffer.from(req.body.audioBase64, 'base64');
      if (buffer.length === 0) {
        return res.status(400).json({ error: 'Audio payload is empty.' });
      }
      const preflight = validateAudioPreflight(buffer, mime);
      if (!preflight.ok) {
        return res.status(preflight.httpStatus).json({
          error: preflight.error,
          is_unclear: preflight.httpStatus === 422,
          code: preflight.code,
          metrics: preflight.metrics || null,
        });
      }
      tr = await geminiService.transcribeAudio(buffer, mime, language, customKey);
    } else if (req.body.transcript && typeof req.body.transcript === 'string' && req.body.transcript.trim()) {
      tr = await geminiService.translateSourceText(req.body.transcript, language, customKey);
    } else {
      return res.status(400).json({ error: 'No audio or transcript provided.' });
    }

    if (tr.is_unclear) {
      return res.status(422).json({
        error: tr.unclear_reason || 'Recording is unclear or unintelligible. Re-record closer to the mic or type the notes.',
        is_unclear: true,
        original_transcript: tr.original_transcript,
        detected_language: tr.detected_language,
        detected_language_name: tr.detected_language_name,
      });
    }

    const extracted = await geminiService.extractStructuredGuide(
      tr.original_transcript,
      { worker_name, machine_or_area, language: tr.detected_language_name || tr.detected_language, english_transcript: tr.english_transcript },
      customKey
    );

    const saved = await createProcedureWithSteps(
      req.auth!.factoryId,
      req.auth!.userId,
      extracted,
      (text) => geminiService.embedTextStrict(text, customKey),
      'draft'
    );

    await logFactoryEvent(req.auth!.factoryId, 'procedure_created', {
      procedure_id: saved.id,
      task: saved.task,
      status: 'draft',
    }, req.auth!.userId);

    const stats = await getFactoryKnowledgeStats(req.auth!.factoryId, false);
    return res.status(201).json({
      transcript: tr.original_transcript,
      original_transcript: tr.original_transcript,
      detected_language: tr.detected_language,
      detected_language_name: tr.detected_language_name,
      english_transcript: tr.english_transcript,
      guide: saved,
      stats,
    });
  } catch (err: any) {
    console.error('[AI] transcribe-and-extract error:', err?.message || 'unknown');
    return res.status(502).json({ error: err?.message || 'Audio processing pipeline failed.' });
  }
});

/**
 * POST /api/ai/ask (SENIOR & OPERATOR — Hybrid pgvector + PostgreSQL FTS RAG on verified SOPs of req.auth.factoryId)
 */
router.post('/ask', async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const { question, history, threshold, language, topK } = req.body || {};
    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Question is required.' });
    }

    const start = Date.now();
    const trimmedQuestion = question.trim();
    const effectiveThreshold = (typeof threshold === 'number' && threshold >= 0 && threshold <= 1) ? threshold : 0.65;
    const effectiveTopK = (typeof topK === 'number' && Number.isFinite(topK)) ? Math.max(1, Math.min(10, Math.floor(topK))) : 5;
    const detectedLang = detectLanguage(trimmedQuestion);
    const targetLang = language ? normalizeLanguageCode(language) : detectedLang;

    // 1. Short-circuit prompt-injection attempts BEFORE calling Gemini translation/embedding
    if (geminiService.detectPromptInjection(trimmedQuestion)) {
      const refusal = await geminiService.generateGroundedAnswer(
        trimmedQuestion,
        [],
        0,
        true,
        undefined,
        targetLang,
        customKey,
        { threshold: effectiveThreshold }
      );
      const latencyMs = Date.now() - start;
      await logFactoryEvent(req.auth!.factoryId, 'query_refused', {
        reason: 'prompt_injection_blocked',
        latency_ms: latencyMs,
      }, req.auth!.userId);
      return res.json({
        question: trimmedQuestion,
        ...refusal,
        relevanceLevel: 'none',
        embeddingAvailable: false,
        emptyKnowledgeBase: false,
        ambiguousMatch: false,
        retrievalMode: 'none',
        retrievedChunks: [],
        thresholdUsed: effectiveThreshold,
        latencyMs,
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Translate non-English query to English search terms (skip Gemini call if already English)
    const { englishQuery } = await geminiService.detectAndTranslateQuery(trimmedQuestion, customKey);

    // 3. Hybrid pgvector + PostgreSQL FTS retrieval (reuses existing embeddings; zero re-indexing)
    const searchRes = await searchFactoryVerifiedProcedures(
      req.auth!.factoryId,
      englishQuery || trimmedQuestion,
      effectiveTopK,
      effectiveThreshold,
      (text) => geminiService.embedTextStrict(text, customKey)
    );

    // 4. Normalize chat history safely for Gemini contents schema
    const safeHistory = Array.isArray(history)
      ? history
          .filter((h: any) => h && (h.role === 'user' || h.role === 'assistant' || h.role === 'model') && typeof h.content === 'string')
          .slice(-4)
          .map((h: any) => ({
            role: (h.role === 'user' ? 'user' : 'model') as 'user' | 'model',
            parts: [{ text: h.content }],
          }))
      : undefined;

    // 5. Grounded answer synthesis with strict server-side citation validation
    const contextChunks = searchRes.results.map((r) => r.chunk);
    const answerResult = await geminiService.generateGroundedAnswer(
      trimmedQuestion,
      contextChunks,
      searchRes.confidencePercent,
      searchRes.refusalRequired,
      safeHistory,
      targetLang,
      customKey,
      {
        refusalReason: searchRes.refusalReason,
        emptyKnowledgeBase: searchRes.emptyKnowledgeBase,
        ambiguousMatch: searchRes.ambiguousMatch,
        threshold: effectiveThreshold,
      }
    );

    const latencyMs = Date.now() - start;
    await logFactoryEvent(
      req.auth!.factoryId,
      answerResult.isRefusal ? 'query_refused' : 'query_answered',
      {
        relevance_level: searchRes.relevanceLevel,
        relevance_score: searchRes.topScore,
        cited_procedure_id: answerResult.citedProcedureId,
        invalid_citations_dropped: answerResult.invalidCitationsDropped || 0,
        retrieval_mode: searchRes.retrievalMode,
        response_mode: answerResult.responseMode,
        latency_ms: latencyMs,
      },
      req.auth!.userId
    );

    return res.json({
      question: trimmedQuestion,
      answer: answerResult.answer,
      summary: answerResult.summary || answerResult.answer,
      orderedSteps: answerResult.orderedSteps || [],
      safetyWarnings: answerResult.safetyWarnings || [],
      missingDetails: answerResult.missingDetails || [],
      citations: answerResult.citations || [],
      invalidCitationsDropped: answerResult.invalidCitationsDropped || 0,
      safetyCritical: answerResult.safetyCritical || false,
      citedProcedureId: answerResult.citedProcedureId || null,
      citedWorker: answerResult.citedWorker,
      citedTask: answerResult.citedTask,
      citedMachine: answerResult.citedMachine,
      citedStepNumber: answerResult.citedStepNumber,
      confidencePercent: answerResult.confidencePercent,
      relevanceLevel: searchRes.relevanceLevel || 'none',
      embeddingAvailable: searchRes.embeddingAvailable ?? false,
      emptyKnowledgeBase: searchRes.emptyKnowledgeBase ?? false,
      ambiguousMatch: searchRes.ambiguousMatch ?? false,
      isRefusal: answerResult.isRefusal,
      latencyMs,
      refusalReason: answerResult.refusalReason || null,
      retrievedChunks: searchRes.results,
      thresholdUsed: effectiveThreshold,
      verifiedBy: answerResult.verifiedBy,
      verifiedAt: answerResult.verifiedAt,
      version: answerResult.version,
      detectedLanguage: targetLang,
      retrievalMode: searchRes.retrievalMode,
      responseMode: answerResult.responseMode,
      fallbackReason: answerResult.fallbackReason || null,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[AI] ask error:', err?.message || 'unknown');
    return res.status(500).json({ error: err?.message || 'AI Mentor query failed.' });
  }
});

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

/**
 * POST /api/ai/photo-troubleshoot (SENIOR & OPERATOR — Gemini vision + Phase 3.2 hybrid RAG on verified SOPs)
 */
router.post('/photo-troubleshoot', upload.single('photo'), async (req: Request, res: Response) => {
  try {
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    const userText = String(req.body.question || req.body.text || '').trim();
    const language = req.body.language || 'English';
    const lang = normalizeLanguageCode(language);

    // Block prompt-injection attempts inside operator photo notes before calling Gemini
    if (userText && geminiService.detectPromptInjection(userText)) {
      const refusal = await geminiService.generateGroundedAnswer(
        userText,
        [],
        0,
        true,
        undefined,
        lang,
        customKey,
        { threshold: 0.65 }
      );
      await logFactoryEvent(req.auth!.factoryId, 'photo_query', { refused: true, reason: 'prompt_injection_blocked' }, req.auth!.userId);
      return res.json({
        ...refusal,
        analysis: null,
        observed_features: [],
        likely_issue_candidates: [],
        machine_type_guess: '',
        safety_concerns: [],
        uncertainty_note: null,
        retrievalMode: 'none',
        relevanceLevel: 'none',
        retrievedChunks: [],
        timestamp: new Date().toISOString(),
      });
    }

    let imageBuffer: Buffer;
    let mimeType = 'image/png';
    if (req.file) {
      imageBuffer = req.file.buffer;
      mimeType = (req.file.mimetype || '').split(';')[0].trim().toLowerCase();
    } else if (req.body.image_base64 || req.body.photo_base64) {
      const raw = String(req.body.image_base64 || req.body.photo_base64);
      const dataUrlMime = raw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/i)?.[1]?.toLowerCase();
      const b64 = raw.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/i, '');
      imageBuffer = Buffer.from(b64, 'base64');
      mimeType = (dataUrlMime || req.body.mime_type || 'image/png').toLowerCase();
    } else {
      return res.status(400).json({ error: 'No photo uploaded.' });
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return res.status(415).json({ error: `Unsupported image format (${mimeType || 'unknown'}). Upload PNG, JPEG, WebP, or GIF.` });
    }
    if (imageBuffer.length < 16) {
      return res.status(400).json({ error: 'Uploaded image file is empty or invalid.' });
    }

    // 1. Visual inspection via Gemini (throws honestly if AI fails)
    const analysis = await geminiService.analyzeMachineryPhoto(imageBuffer, mimeType === 'image/jpg' ? 'image/jpeg' : mimeType, userText, customKey);

    if (analysis.is_non_industrial || analysis.likely_issue_candidates.length === 0) {
      await logFactoryEvent(req.auth!.factoryId, 'photo_query', { refused: true, reason: 'non_industrial_or_unclear' }, req.auth!.userId);
      const msg = 'Cannot match this image to a verified shop-floor machine issue. Please upload a clearer machinery photo or consult your Senior supervisor.';
      return res.json({
        answer: msg,
        summary: msg,
        orderedSteps: [],
        safetyWarnings: analysis.safety_concerns,
        missingDetails: [],
        citations: [],
        citedProcedureId: null,
        citedWorker: null,
        citedTask: null,
        citedMachine: null,
        citedStepNumber: null,
        confidencePercent: 0,
        relevanceLevel: 'none',
        emptyKnowledgeBase: false,
        isRefusal: true,
        refusalReason: 'Non-industrial image or no confident issue candidate observed.',
        analysis,
        observed_features: analysis.observed_features,
        likely_issue_candidates: [],
        machine_type_guess: analysis.machine_type_guess,
        safety_concerns: analysis.safety_concerns,
        uncertainty_note: analysis.uncertainty_note || null,
        retrievedChunks: [],
        retrievalMode: 'none',
        detectedLanguage: lang,
        responseMode: 'guardrail_refusal',
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Factory-scoped Phase 3.2 hybrid RAG retrieval (pgvector + PostgreSQL FTS)
    const effectiveThreshold = 0.65;
    const searchQuery = `${analysis.likely_issue_candidates.slice(0, 2).map((c) => c.issue).join(' ')} ${analysis.machine_type_guess} ${userText}`.trim();
    const searchRes = await searchFactoryVerifiedProcedures(
      req.auth!.factoryId,
      searchQuery,
      5,
      effectiveThreshold,
      (text) => geminiService.embedTextStrict(text, customKey)
    );

    const answerRes = await geminiService.generateGroundedAnswer(
      userText || searchQuery,
      searchRes.results.map((r) => r.chunk),
      searchRes.confidencePercent,
      searchRes.refusalRequired,
      undefined,
      lang,
      customKey,
      {
        refusalReason: searchRes.refusalReason,
        emptyKnowledgeBase: searchRes.emptyKnowledgeBase,
        ambiguousMatch: searchRes.ambiguousMatch,
        threshold: effectiveThreshold,
      }
    );

    // Combine image safety concerns with SOP warnings (deduplicated)
    const combinedWarnings = Array.from(new Set([...(analysis.safety_concerns || []), ...(answerRes.safetyWarnings || [])]));

    await logFactoryEvent(req.auth!.factoryId, 'photo_query', {
      refused: answerRes.isRefusal,
      relevance_level: searchRes.relevanceLevel,
      cited_procedure_id: answerRes.citedProcedureId,
      retrieval_mode: searchRes.retrievalMode,
      response_mode: answerRes.responseMode,
    }, req.auth!.userId);

    return res.json({
      ...answerRes,
      safetyWarnings: combinedWarnings,
      analysis,
      observed_features: analysis.observed_features,
      likely_issue_candidates: analysis.likely_issue_candidates,
      machine_type_guess: analysis.machine_type_guess,
      safety_concerns: analysis.safety_concerns,
      uncertainty_note: analysis.uncertainty_note || null,
      relevanceLevel: searchRes.relevanceLevel || 'none',
      emptyKnowledgeBase: searchRes.emptyKnowledgeBase ?? false,
      embeddingAvailable: searchRes.embeddingAvailable ?? false,
      retrievalMode: searchRes.retrievalMode,
      retrievedChunks: searchRes.results,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[AI] photo-troubleshoot error:', err?.message || 'unknown');
    return res.status(502).json({ error: err?.message || 'Photo troubleshooting failed.' });
  }
});

export default router;
