/**
 * SUVIDHA — Procedure Training & Quiz Generator Service
 *
 * Uses Google Gemini (strict JSON schema) to generate:
 * 1) 5 Grounded MCQs citing exact source step numbers
 * 2) Pre/during-operation step checklist
 * 3) Bilingual printable SOP card
 *
 * Strictly rejects any question that cannot cite a valid source step number.
 */
import { geminiService } from './gemini.js';
export class TrainingGeneratorService {
    cache = new Map();
    /**
     * Generates or returns cached training package for a verified procedure
     */
    async generateTraining(guide) {
        if (this.cache.has(guide.id)) {
            return this.cache.get(guide.id);
        }
        const totalSteps = guide.steps.length;
        let questions = [];
        // Attempt Gemini Generation with Strict Schema
        try {
            const stepContext = guide.steps
                .map((step, idx) => `[Step ${idx + 1}]: ${step}`)
                .join('\n');
            const warningsContext = (guide.warnings || [])
                .map((w, idx) => `[Safety Warning ${idx + 1}]: ${w}`)
                .join('\n');
            const prompt = `You are a certified industrial technical training instructor for Indian MSME machine shops.
Generate a rigorous 5-question multiple-choice technical assessment grounded ONLY in the provided procedure steps and warnings.

Rules:
1. Every question MUST cite an exact step number between 1 and ${totalSteps} as its source.
2. Provide 4 realistic options with exactly 1 correct option index (0 to 3).
3. Directly test critical parameters (torque, pressure, chemicals, tolerances, safety sequence).
4. Output MUST conform strictly to this JSON format:
{
  "questions": [
    {
      "question": "Question text?",
      "options": ["A", "B", "C", "D"],
      "correct_option_index": 0,
      "source_step_number": 1,
      "explanation": "Why this is correct grounded in step",
      "grounded_source_quote": "Exact sentence quote from step"
    }
  ]
}

PROCEDURE TELEMETRY:
Task: ${guide.task}
Machine: ${guide.machine_or_area}
Author: ${guide.worker_name}

STEPS:
${stepContext}

WARNINGS:
${warningsContext}`;
            const body = {
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    responseMimeType: 'application/json',
                    temperature: 0.1,
                    maxOutputTokens: 1500,
                    thinkingConfig: { thinkingBudget: 0 },
                },
            };
            const gRes = await geminiService.callGeminiAPI('generateContent', body);
            const text = gRes?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) {
                const parsed = JSON.parse(text);
                if (Array.isArray(parsed.questions)) {
                    // Validate each question: MUST cite a valid step number between 1 and totalSteps!
                    for (let i = 0; i < parsed.questions.length; i++) {
                        const q = parsed.questions[i];
                        const stepNum = Number(q.source_step_number);
                        const validStep = stepNum >= 1 && stepNum <= totalSteps;
                        const validOptions = Array.isArray(q.options) && q.options.length === 4;
                        const validIndex = q.correct_option_index >= 0 && q.correct_option_index < 4;
                        if (validStep && validOptions && validIndex) {
                            questions.push({
                                id: `q-${guide.id}-${questions.length + 1}`,
                                question: q.question,
                                options: q.options,
                                correct_option_index: q.correct_option_index,
                                source_step_number: stepNum,
                                explanation: q.explanation || `Derived from verified Step ${stepNum}`,
                                grounded_source_quote: q.grounded_source_quote || guide.steps[stepNum - 1] || '',
                            });
                        }
                        else {
                            console.warn(`[TrainingGenerator] Rejected ungrounded question (invalid step citation ${q.source_step_number})`);
                        }
                    }
                }
            }
        }
        catch (e) {
            console.warn('[TrainingGenerator] Gemini training generation fallback used:', e.message);
        }
        // If Gemini produced fewer than 5 valid grounded questions, supplement with deterministic grounded questions
        if (questions.length < 5) {
            const fallbackQuestions = this.getGroundedFallbackQuestions(guide);
            for (const fq of fallbackQuestions) {
                if (questions.length >= 5)
                    break;
                if (!questions.some((q) => q.question === fq.question)) {
                    questions.push(fq);
                }
            }
        }
        // Step Checklist Card
        const checklist = guide.steps.map((s, idx) => ({
            step_number: idx + 1,
            title: `Step ${idx + 1}: ${s.split('.')[0].slice(0, 50)}...`,
            description: s,
            critical_warning: guide.warnings && guide.warnings[idx] ? guide.warnings[idx] : undefined,
        }));
        // Bilingual SOP Layout Data
        const stepsBilingual = (guide.steps_multilingual && guide.steps_multilingual.length > 0)
            ? guide.steps_multilingual.map((sm, idx) => ({
                step_number: idx + 1,
                text_en: sm.text_en || guide.steps[idx] || '',
                text_vernacular: sm.text_original || guide.steps[idx] || '',
            }))
            : guide.steps.map((s, idx) => ({
                step_number: idx + 1,
                text_en: s,
                text_vernacular: s,
            }));
        const trainingPkg = {
            procedure_id: guide.id,
            procedure_task: guide.task,
            machine_or_area: guide.machine_or_area,
            worker_name: guide.worker_name,
            language: guide.language || 'English',
            questions: questions.slice(0, 5),
            checklist,
            bilingual_sop: {
                english_title: guide.task,
                vernacular_title: guide.task,
                steps_bilingual: stepsBilingual,
                warnings: guide.warnings || [],
                tools_required: guide.tools_required || [],
            },
            generated_at: new Date().toISOString(),
            verified_source: true,
        };
        this.cache.set(guide.id, trainingPkg);
        return trainingPkg;
    }
    /**
     * Deterministic Grounded Fallback Questions (Guaranteed valid step citations)
     */
    getGroundedFallbackQuestions(guide) {
        const list = [];
        const steps = guide.steps;
        const total = steps.length;
        // Q1 grounded in Step 1 (Safety interlock / Initial prep)
        if (total >= 1) {
            list.push({
                id: `q-${guide.id}-fb1`,
                question: `According to Step 1 of "${guide.task}", what must be performed before initiating work?`,
                options: [
                    steps[0],
                    'Immediately start spindle rotation at 1500 RPM',
                    'Bypass the safety interlock and begin operation',
                    'Disconnect the factory electrical sub-station main breaker',
                ],
                correct_option_index: 0,
                source_step_number: 1,
                explanation: 'Mandatory initial safety and preparation step as codified in Step 1.',
                grounded_source_quote: steps[0],
            });
        }
        // Q2 grounded in Step 2 or warning
        if (total >= 2) {
            list.push({
                id: `q-${guide.id}-fb2`,
                question: `In Step 2 of the verified procedure, which instrument or cleaning action is required?`,
                options: [
                    'Use rough emery paper on precision mating surfaces',
                    steps[1],
                    'Pour tap water over electrical servo drives',
                    'Ignore all chips and debris',
                ],
                correct_option_index: 1,
                source_step_number: 2,
                explanation: `Step 2 specifically mandates: "${steps[1]}".`,
                grounded_source_quote: steps[1],
            });
        }
        // Q3 grounded in Step 3
        if (total >= 3) {
            list.push({
                id: `q-${guide.id}-fb3`,
                question: `What specific inspection or mounting protocol is defined in Step 3?`,
                options: [
                    'Hammer the components into place with a sledgehammer',
                    'Apply uncalibrated guesswork',
                    steps[2],
                    'Leave the clamp loose and run test piece',
                ],
                correct_option_index: 2,
                source_step_number: 3,
                explanation: `Step 3 establishes the exact inspection protocol: "${steps[2]}".`,
                grounded_source_quote: steps[2],
            });
        }
        // Q4 grounded in Step 5 or 6 (Tolerance / Calibration)
        const stepIdx = Math.min(total - 1, 4);
        list.push({
            id: `q-${guide.id}-fb4`,
            question: `What critical tolerance or operational adjustment is specified in Step ${stepIdx + 1}?`,
            options: [
                'Tolerances up to 5mm deflection are acceptable on this operation',
                steps[stepIdx],
                'Tighten all bolts simultaneously in clockwise order only',
                'Operate without coolant at maximum feed rate',
            ],
            correct_option_index: 1,
            source_step_number: stepIdx + 1,
            explanation: `Step ${stepIdx + 1} specifies: "${steps[stepIdx]}".`,
            grounded_source_quote: steps[stepIdx],
        });
        // Q5 grounded in final step
        const finalStepNum = total;
        list.push({
            id: `q-${guide.id}-fb5`,
            question: `Before declaring the task complete in Step ${finalStepNum}, what final verification is mandated?`,
            options: [
                'Leave the workshop without verification',
                'Turn off all factory ventilation',
                'Skip documentation and hand off immediately',
                steps[finalStepNum - 1],
            ],
            correct_option_index: 3,
            source_step_number: finalStepNum,
            explanation: `Step ${finalStepNum} mandates final verification: "${steps[finalStepNum - 1]}".`,
            grounded_source_quote: steps[finalStepNum - 1],
        });
        return list;
    }
}
export const trainingGeneratorService = new TrainingGeneratorService();
