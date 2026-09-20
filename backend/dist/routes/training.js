/**
 * SUVIDHA — Training & Quiz API Routes
 */
import { Router } from 'express';
import { vectorStore } from '../services/vectorStore.js';
import { trainingGeneratorService } from '../services/trainingGenerator.js';
import { logEvent } from '../services/eventLog.js';
const router = Router();
/**
 * GET /api/training/:guideId
 * Generate or fetch training package (5 grounded MCQs, checklist, bilingual SOP)
 */
router.get('/:guideId', async (req, res) => {
    try {
        const guide = vectorStore.getGuide(req.params.guideId);
        if (!guide) {
            return res.status(404).json({ error: 'Procedure guide not found' });
        }
        if (guide.status !== 'verified') {
            return res.status(400).json({ error: 'Training can only be generated for verified procedures' });
        }
        const trainingPkg = await trainingGeneratorService.generateTraining(guide);
        return res.json({
            success: true,
            training: trainingPkg,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to generate training package' });
    }
});
/**
 * POST /api/training/submit-quiz
 * Submit quiz answers, evaluate score, provide step citations, and update skill passport
 */
router.post('/submit-quiz', async (req, res) => {
    try {
        const { guide_id, worker_id, answers } = req.body;
        // answers: Array<{ question_id: string, selected_index: number }>
        if (!guide_id || !Array.isArray(answers)) {
            return res.status(400).json({ error: 'guide_id and answers array are required' });
        }
        const guide = vectorStore.getGuide(guide_id);
        if (!guide) {
            return res.status(404).json({ error: 'Procedure guide not found' });
        }
        const trainingPkg = await trainingGeneratorService.generateTraining(guide);
        const questions = trainingPkg.questions;
        let correctCount = 0;
        const gradedResults = questions.map((q) => {
            const userAns = answers.find((a) => a.question_id === q.id);
            const isCorrect = userAns ? userAns.selected_index === q.correct_option_index : false;
            if (isCorrect)
                correctCount++;
            return {
                question_id: q.id,
                question: q.question,
                selected_index: userAns?.selected_index ?? -1,
                correct_option_index: q.correct_option_index,
                is_correct: isCorrect,
                source_step_number: q.source_step_number,
                explanation: q.explanation,
                grounded_source_quote: q.grounded_source_quote,
            };
        });
        const scorePct = Math.round((correctCount / questions.length) * 100);
        const passed = scorePct >= 80;
        const targetWorkerId = worker_id || guide.author_id || 'worker-ramesh-kumar';
        if (passed) {
            logEvent('quiz_completed', {
                guide_id: guide.id,
                task: guide.task,
                worker_id: targetWorkerId,
                score_pct: scorePct,
                passed,
            }, targetWorkerId);
        }
        return res.json({
            success: true,
            score_pct: scorePct,
            correct_count: correctCount,
            total_questions: questions.length,
            passed,
            passing_threshold_pct: 80,
            results: gradedResults,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to grade quiz' });
    }
});
export default router;
