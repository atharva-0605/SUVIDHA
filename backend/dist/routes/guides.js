import { Router } from 'express';
import { vectorStore } from '../services/vectorStore.js';
import { geminiService } from '../services/gemini.js';
import { logEvent } from '../services/eventLog.js';
const router = Router();
/**
 * GET /api/guides
 * Retrieve all structured factory training guides (optional ?status=draft or ?status=verified)
 */
router.get('/', (req, res) => {
    try {
        const statusQuery = req.query.status;
        let guides = vectorStore.getAllGuides();
        if (statusQuery) {
            guides = guides.filter((g) => g.status === statusQuery);
        }
        return res.json({ guides, total: guides.length });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch guides' });
    }
});
/**
 * GET /api/guides/drafts
 * Retrieve unverified draft guides for the Senior Review Queue
 */
router.get('/drafts', (req, res) => {
    try {
        const drafts = vectorStore.getDrafts();
        return res.json({ drafts, total: drafts.length });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch drafts' });
    }
});
/**
 * GET /api/guides/stats
 * Statistics on vector store, indexed chunks, workers, and machines
 */
router.get('/stats', (req, res) => {
    try {
        const stats = vectorStore.getStats();
        return res.json(stats);
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch stats' });
    }
});
/**
 * GET /api/guides/chunks/all
 * Inspect all indexed chunks (technical judge moment)
 */
router.get('/chunks/all', (req, res) => {
    try {
        const chunks = vectorStore.getChunks();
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
                author_id: c.author_id,
                verified_by: c.verified_by,
                verified_at: c.verified_at,
                language_original: c.language_original,
                tags: c.tags,
                warningsCount: c.warnings.length,
                toolsCount: c.toolsRequired.length,
                vectorDimensions: c.vector.length,
            })),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch chunks' });
    }
});
/**
 * GET /api/guides/:id
 * Retrieve a specific guide by its ID
 */
router.get('/:id', (req, res) => {
    try {
        const guideId = req.params.id;
        const guide = vectorStore.getGuide(guideId);
        if (!guide) {
            return res.status(404).json({ error: 'Guide not found' });
        }
        const chunks = vectorStore.getChunks(guideId);
        return res.json({ guide, chunks });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch guide' });
    }
});
/**
 * GET /api/guides/:id/history
 * Retrieve version history of a procedure
 */
router.get('/:id/history', (req, res) => {
    try {
        const guideId = req.params.id;
        const history = vectorStore.getHistory(guideId);
        return res.json({ id: guideId, history });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch procedure history' });
    }
});
/**
 * PUT /api/guides/:id/review
 * Senior Verification: Approve or Reject a procedure
 */
router.put('/:id/review', (req, res) => {
    try {
        const guideId = req.params.id;
        const { action, reviewer_name, reason } = req.body;
        const reviewer = reviewer_name || 'Senior Plant Superintendent';
        if (action === 'approve') {
            const guide = vectorStore.verifyGuide(guideId, reviewer);
            if (!guide) {
                return res.status(404).json({ error: 'Guide not found' });
            }
            logEvent('procedure_verified', {
                procedure_id: guide.id,
                task: guide.task,
                worker_name: guide.worker_name,
                machine_or_area: guide.machine_or_area,
                verified_by: reviewer,
                version: guide.version,
            });
            return res.json({
                message: 'Procedure successfully approved and indexed for junior worker retrieval.',
                guide,
            });
        }
        else if (action === 'reject') {
            const rejectionReason = reason || 'Does not meet shop floor precision or safety standards.';
            const guide = vectorStore.rejectGuide(guideId, rejectionReason, reviewer);
            if (!guide) {
                return res.status(404).json({ error: 'Guide not found' });
            }
            logEvent('procedure_rejected', {
                procedure_id: guide.id,
                task: guide.task,
                worker_name: guide.worker_name,
                reviewer,
                reason: rejectionReason,
            });
            return res.json({
                message: 'Procedure rejected.',
                guide,
            });
        }
        else {
            return res.status(400).json({ error: 'Invalid review action. Must be "approve" or "reject".' });
        }
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to process review' });
    }
});
/**
 * PUT /api/guides/:id
 * Edit an existing procedure with version tracking
 */
router.put('/:id', async (req, res) => {
    try {
        const customKey = req.headers['x-gemini-key'] || undefined;
        const { updates, editor_name, change_summary } = req.body;
        const editor = editor_name || 'Senior Plant Superintendent';
        const updated = await vectorStore.updateGuide(req.params.id, updates || req.body, editor, change_summary, (text) => geminiService.embedText(text, customKey));
        if (!updated) {
            return res.status(404).json({ error: 'Guide not found' });
        }
        logEvent('procedure_verified', {
            procedure_id: updated.id,
            task: updated.task,
            editor,
            version: updated.version,
            change_summary,
        });
        return res.json({
            message: `Procedure updated to version ${updated.version} successfully.`,
            guide: updated,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to update procedure' });
    }
});
/**
 * POST /api/guides
 * Save a new guide and index its chunks into vector store
 */
router.post('/', async (req, res) => {
    try {
        const customKey = req.headers['x-gemini-key'] || undefined;
        const guideData = req.body;
        if (!guideData.task || !guideData.steps || !Array.isArray(guideData.steps)) {
            return res.status(400).json({ error: 'Invalid guide format. Task and steps are required.' });
        }
        if (!guideData.id) {
            guideData.id = `guide-${Date.now()}`;
        }
        if (!guideData.recorded_at) {
            guideData.recorded_at = new Date().toISOString();
        }
        await vectorStore.addGuide(guideData, (text) => geminiService.embedText(text, customKey));
        return res.status(201).json({
            message: 'Guide saved and indexed successfully into vector store',
            guide: guideData,
            stats: vectorStore.getStats(),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to save guide' });
    }
});
/**
 * DELETE /api/guides/:id
 * Delete a guide and its indexed chunks
 */
router.delete('/:id', (req, res) => {
    try {
        const success = vectorStore.deleteGuide(req.params.id);
        if (!success) {
            return res.status(404).json({ error: 'Guide not found' });
        }
        return res.json({
            message: 'Guide and indexed step chunks deleted successfully',
            stats: vectorStore.getStats(),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to delete guide' });
    }
});
/**
 * POST /api/guides/reset
 * Clear all guides and chunks to ensure clean zero-ghost-data state
 */
router.post('/reset', (req, res) => {
    try {
        vectorStore.clear();
        return res.json({
            message: 'Vector store reset to empty state',
            stats: vectorStore.getStats(),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to reset vector store' });
    }
});
/**
 * POST /api/guides/seed
 * Load authentic seed guides into vector store on demand
 */
router.post('/seed', async (req, res) => {
    try {
        const fs = await import('fs');
        const path = await import('path');
        const { fileURLToPath } = await import('url');
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = path.dirname(__filename);
        const seedPath = path.resolve(__dirname, '../data/seedGuides.json');
        const seedGuides = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));
        await vectorStore.loadGuides(seedGuides);
        return res.json({
            message: 'Seed guides loaded successfully',
            stats: vectorStore.getStats(),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to seed guides' });
    }
});
export default router;
