import { Router } from 'express';
import multer from 'multer';
import { geminiService } from '../services/gemini.js';
import { vectorStore } from '../services/vectorStore.js';
import { logEvent } from '../services/eventLog.js';
import { normalizeLanguageCode, detectLanguage } from '../utils/i18n.js';
const router = Router();
const upload = multer({
    limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max audio
    storage: multer.memoryStorage(),
});
/**
 * POST /api/ai/transcribe
 * Transcribe an uploaded audio file (mic recording or audio file).
 * Returns verbatim original transcript, detected language, and English translation.
 */
router.post('/transcribe', upload.single('audio'), async (req, res) => {
    try {
        const customKey = req.headers['x-gemini-key'] || undefined;
        const languageHint = req.body.language || 'English';
        let result;
        if (req.file) {
            result = await geminiService.transcribeAudio(req.file.buffer, req.file.mimetype || 'audio/webm', languageHint, customKey);
        }
        else if (req.body.audioBase64) {
            const buffer = Buffer.from(req.body.audioBase64, 'base64');
            const mimeType = req.body.mimeType || 'audio/webm';
            result = await geminiService.transcribeAudio(buffer, mimeType, languageHint, customKey);
        }
        else if (req.body.transcript) {
            const detected = detectLanguage(req.body.transcript);
            result = {
                original_transcript: req.body.transcript,
                detected_language: detected,
                detected_language_name: detected,
                english_transcript: req.body.transcript,
            };
        }
        else {
            return res.status(400).json({ error: 'No audio file or transcript provided in request.' });
        }
        return res.json({
            transcript: result.original_transcript, // backwards compatibility
            original_transcript: result.original_transcript,
            detected_language: result.detected_language,
            detected_language_name: result.detected_language_name,
            english_transcript: result.english_transcript,
        });
    }
    catch (error) {
        console.error('[AI Route] Transcription error:', error);
        return res.status(500).json({ error: error.message || 'Audio transcription failed' });
    }
});
/**
 * POST /api/ai/extract
 * Structure raw transcript into standardized operational guide schema.
 * New procedures are saved with status: 'draft' so they enter the Senior Review Queue.
 */
router.post('/extract', async (req, res) => {
    try {
        const customKey = req.headers['x-gemini-key'] || undefined;
        const { transcript, english_transcript, worker_name, machine_or_area, language } = req.body;
        if (!transcript || transcript.trim().length === 0) {
            return res.status(400).json({ error: 'Transcript is required for structured extraction.' });
        }
        const guide = await geminiService.extractStructuredGuide(transcript, { worker_name, machine_or_area, language, english_transcript }, customKey);
        return res.json({ guide });
    }
    catch (error) {
        console.error('[AI Route] Extraction error:', error);
        return res.status(500).json({ error: error.message || 'Structured extraction failed' });
    }
});
/**
 * POST /api/ai/transcribe-and-extract
 * Complete pipeline: Audio -> Multilingual Transcript -> Strict JSON Schema -> Auto Index as Draft
 */
router.post('/transcribe-and-extract', upload.single('audio'), async (req, res) => {
    try {
        const customKey = req.headers['x-gemini-key'] || undefined;
        const { worker_name, machine_or_area, language } = req.body;
        let transcriptionRes;
        if (req.file) {
            transcriptionRes = await geminiService.transcribeAudio(req.file.buffer, req.file.mimetype || 'audio/webm', language, customKey);
        }
        else if (req.body.audioBase64) {
            const buffer = Buffer.from(req.body.audioBase64, 'base64');
            transcriptionRes = await geminiService.transcribeAudio(buffer, req.body.mimeType || 'audio/webm', language, customKey);
        }
        else if (req.body.transcript) {
            const detected = detectLanguage(req.body.transcript);
            transcriptionRes = {
                original_transcript: req.body.transcript,
                detected_language: detected,
                detected_language_name: detected,
                english_transcript: req.body.transcript,
            };
        }
        else {
            return res.status(400).json({ error: 'Failed to obtain audio transcription: No input provided.' });
        }
        const guide = await geminiService.extractStructuredGuide(transcriptionRes.original_transcript, {
            worker_name,
            machine_or_area,
            language: transcriptionRes.detected_language,
            english_transcript: transcriptionRes.english_transcript,
        }, customKey);
        // Index as draft (isolated from junior mentor retrieval until senior approves)
        await vectorStore.addGuide(guide, (text) => geminiService.embedText(text, customKey));
        logEvent('procedure_created', {
            procedure_id: guide.id,
            task: guide.task,
            worker_name: guide.worker_name,
            machine_or_area: guide.machine_or_area,
            step_count: guide.steps.length,
            status: 'draft',
            detected_language: transcriptionRes.detected_language,
        });
        return res.json({
            transcript: transcriptionRes.original_transcript,
            original_transcript: transcriptionRes.original_transcript,
            detected_language: transcriptionRes.detected_language,
            detected_language_name: transcriptionRes.detected_language_name,
            english_transcript: transcriptionRes.english_transcript,
            guide,
            stats: vectorStore.getStats(),
        });
    }
    catch (error) {
        console.error('[AI Route] Pipeline error:', error);
        return res.status(500).json({ error: error.message || 'Audio processing pipeline failed' });
    }
});
/**
 * POST /api/ai/ask
 * Junior Worker AI Mentor query endpoint with Grounded Retrieval, Citations & Refusal Guardrail.
 * Strict Rule: Only retrieves and cites chunks with status: "verified"!
 * Formulates answers in user's detected or requested language (Hindi, Marathi, etc.).
 */
router.post('/ask', async (req, res) => {
    try {
        const customKey = req.headers['x-gemini-key'] || undefined;
        const { question, history, threshold, language } = req.body;
        const queryStartTime = Date.now();
        if (!question || question.trim().length === 0) {
            return res.status(400).json({ error: 'Question is required.' });
        }
        if (typeof threshold === 'number' && threshold >= 0 && threshold <= 1) {
            vectorStore.setThreshold(threshold);
        }
        // 1. Detect language and translate query to English for semantic search
        const { detectedLanguage, englishQuery } = await geminiService.detectAndTranslateQuery(question, customKey);
        const targetLang = language ? normalizeLanguageCode(language) : detectedLanguage;
        // 2. Vector Search across chunk-per-step index (enforces statusFilter='verified')
        const searchRes = await vectorStore.search(englishQuery || question, 3, undefined, (text) => geminiService.embedText(text, customKey), 'verified' // Isolated: only verified guides can be cited!
        );
        // 3. Synthesize Grounded Answer in user's language with verified provenance badge
        const contextChunks = searchRes.results.map((r) => r.chunk);
        const answerResult = await geminiService.generateGroundedAnswer(question, contextChunks, searchRes.confidencePercent, searchRes.refusalRequired, history, targetLang, customKey);
        const latency_ms = Date.now() - queryStartTime;
        const isAdversarial = answerResult.confidencePercent < 40 ||
            /sourdough|bread|pizza|baking|cooking|recipe|weather|crypto|bitcoin|kohler|spark plug|generator|cricket|joke/i.test(question);
        if (answerResult.isRefusal) {
            logEvent('query_refused', {
                question,
                confidence_percent: answerResult.confidencePercent,
                refusal_reason: answerResult.refusalReason || 'low_confidence_or_out_of_domain',
                language: targetLang,
                latency_ms,
                is_adversarial: isAdversarial,
            });
        }
        else {
            logEvent('query_answered', {
                question,
                cited_worker: answerResult.citedWorker,
                cited_task: answerResult.citedTask,
                cited_machine: answerResult.citedMachine,
                confidence_percent: answerResult.confidencePercent,
                verified_by: answerResult.verifiedBy,
                language: targetLang,
                latency_ms,
            });
        }
        return res.json({
            question,
            answer: answerResult.answer,
            citedWorker: answerResult.citedWorker,
            citedTask: answerResult.citedTask,
            citedMachine: answerResult.citedMachine,
            citedStepNumber: answerResult.citedStepNumber,
            confidencePercent: answerResult.confidencePercent,
            isRefusal: answerResult.isRefusal,
            latencyMs: latency_ms,
            refusalReason: answerResult.refusalReason || null,
            retrievedChunks: searchRes.results,
            thresholdUsed: vectorStore.getThreshold(),
            verifiedBy: answerResult.verifiedBy,
            verifiedAt: answerResult.verifiedAt,
            version: answerResult.version,
            detectedLanguage: targetLang,
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        console.error('[AI Route] Ask error:', error);
        return res.status(500).json({ error: error.message || 'Chatbot query processing failed' });
    }
});
/**
 * POST /api/ai/photo-troubleshoot
 * Troubleshoot machine defect / issue from an uploaded photo + optional operator text.
 * Multi-stage pipeline:
 * 1. Gemini multimodal vision -> observed_features[], likely_issue_candidates[], machine_type_guess, safety_concerns[]
 * 2. Retrieval strictly from VERIFIED chunks
 * 3. 65% confidence guardrail applied to FINAL retrieval score
 * 4. Grounded answer prioritizing safety warnings, citing verified steps, no hallucinated repairs
 */
router.post('/photo-troubleshoot', upload.single('photo'), async (req, res) => {
    try {
        const customKey = req.headers['x-gemini-key'] || undefined;
        const userText = req.body.question || req.body.text || '';
        const language = req.body.language || 'English';
        let history = [];
        if (req.body.history) {
            try {
                history = typeof req.body.history === 'string' ? JSON.parse(req.body.history) : req.body.history;
            }
            catch {
                history = [];
            }
        }
        let imageBuffer;
        let mimeType = 'image/png';
        if (req.file) {
            imageBuffer = req.file.buffer;
            let detectedMime = req.file.mimetype || 'image/png';
            if (detectedMime === 'application/octet-stream' || !detectedMime.startsWith('image/')) {
                const name = (req.file.originalname || '').toLowerCase();
                if (name.endsWith('.jpg') || name.endsWith('.jpeg'))
                    detectedMime = 'image/jpeg';
                else if (name.endsWith('.webp'))
                    detectedMime = 'image/webp';
                else
                    detectedMime = 'image/png';
            }
            mimeType = detectedMime;
        }
        else if (req.body.image_base64 || req.body.photo_base64) {
            const b64 = (req.body.image_base64 || req.body.photo_base64).replace(/^data:image\/\w+;base64,/, '');
            imageBuffer = Buffer.from(b64, 'base64');
            mimeType = req.body.mime_type || 'image/png';
        }
        else {
            return res.status(400).json({ error: 'No photo uploaded. Please attach an image file or image_base64.' });
        }
        const result = await geminiService.troubleshootWithPhoto(imageBuffer, mimeType, userText, history, language, customKey);
        return res.json({
            answer: result.answer,
            citedWorker: result.citedWorker,
            citedTask: result.citedTask,
            citedMachine: result.citedMachine,
            citedStepNumber: result.citedStepNumber,
            confidencePercent: result.confidencePercent,
            isRefusal: result.isRefusal,
            refusalReason: result.refusalReason || null,
            observed_features: result.observed_features,
            likely_issue_candidates: result.likely_issue_candidates,
            machine_type_guess: result.machine_type_guess,
            safety_concerns: result.safety_concerns,
            verifiedBy: result.verifiedBy,
            verifiedAt: result.verifiedAt,
            version: result.version,
            detectedLanguage: result.detectedLanguage,
            retrievedChunks: result.retrievedChunks,
            timestamp: new Date().toISOString(),
        });
    }
    catch (error) {
        console.error('[AI Route] Photo troubleshoot error:', error);
        return res.status(500).json({ error: error.message || 'Photo troubleshooting failed' });
    }
});
export default router;
