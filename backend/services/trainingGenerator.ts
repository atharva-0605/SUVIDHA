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

import { StructuredGuide } from './vectorStore.js';
import { geminiService } from './gemini.js';

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct_option_index: number;
  source_step_number: number;
  explanation: string;
  grounded_source_quote: string;
}

export interface TrainingPackage {
  procedure_id: string;
  procedure_version: number;
  procedure_task: string;
  machine_or_area: string;
  worker_name: string;
  language: string;
  questions: QuizQuestion[];
  checklist: Array<{
    step_number: number;
    title: string;
    description: string;
    critical_warning?: string;
  }>;
  bilingual_sop: {
    english_title: string;
    vernacular_title: string;
    steps_bilingual: Array<{
      step_number: number;
      text_en: string;
      text_vernacular: string;
    }>;
    warnings: string[];
    tools_required: string[];
  };
  generated_at: string;
  verified_source: boolean;
  ai_generated: boolean;
  generation_error?: string;
}

export class TrainingGeneratorService {
  private cache: Map<string, TrainingPackage> = new Map();

  /**
   * Generates or returns cached training package for a verified procedure
   */
  public async generateTraining(guide: StructuredGuide, customKey?: string): Promise<TrainingPackage> {
    const version = guide.version || 1;
    const cacheKey = `${guide.id}:v${version}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey)!;
    }

    const totalSteps = guide.steps.length;
    const questions: QuizQuestion[] = [];
    let aiGenerated = false;
    let generationError: string | undefined;

    // Generate strictly grounded quiz via Gemini (no canned fabricated MCQs)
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
        },
      };

      const gRes = await geminiService.callGeminiAPI('generateContent', body, customKey);
      const text = gRes?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!text) {
        throw new Error('Gemini returned an empty training response.');
      }

      const parsed = JSON.parse(text);
      if (Array.isArray(parsed.questions)) {
        for (let i = 0; i < parsed.questions.length; i++) {
          const q = parsed.questions[i];
          const stepNum = Number(q.source_step_number);
          const qText = typeof q?.question === 'string' ? q.question.trim() : '';
          const options = Array.isArray(q?.options)
            ? q.options.map((o: any) => String(o ?? '').trim()).filter(Boolean)
            : [];
          const uniqueOptions = new Set(options.map((o: string) => o.toLowerCase()));
          const correctIdx = Number(q?.correct_option_index);

          const validStep = Number.isInteger(stepNum) && stepNum >= 1 && stepNum <= totalSteps;
          const validOptions = options.length === 4 && uniqueOptions.size === 4;
          const validIndex = Number.isInteger(correctIdx) && correctIdx >= 0 && correctIdx < 4;

          if (qText && validStep && validOptions && validIndex) {
            questions.push({
              id: `q-${guide.id}-v${version}-${questions.length + 1}`,
              question: qText,
              options,
              correct_option_index: correctIdx,
              source_step_number: stepNum,
              explanation: (typeof q.explanation === 'string' && q.explanation.trim()) || `Derived from verified Step ${stepNum} (v${version})`,
              grounded_source_quote: (typeof q.grounded_source_quote === 'string' && q.grounded_source_quote.trim()) || guide.steps[stepNum - 1] || '',
            });
          } else {
            console.warn(`[TrainingGenerator] Rejected ungrounded/invalid question (step=${q?.source_step_number}, opts=${options.length}, idx=${q?.correct_option_index})`);
          }
        }
      }
      aiGenerated = questions.length > 0;
      if (!aiGenerated) {
        generationError = 'AI returned no valid step-grounded quiz questions.';
      }
    } catch (e: any) {
      generationError = e.message || 'AI quiz generation unavailable.';
      console.warn('[TrainingGenerator] Gemini training generation failed:', generationError);
    }

    // Step Checklist Card
    const checklist = guide.steps.map((s, idx) => ({
      step_number: idx + 1,
      title: `Step ${idx + 1}: ${s.split('.')[0].slice(0, 50)}`,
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

    const trainingPkg: TrainingPackage = {
      procedure_id: guide.id,
      procedure_version: version,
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
      ai_generated: aiGenerated,
      generation_error: generationError,
    };

    // Only cache successfully AI-generated packages keyed by procedure ID + version
    if (aiGenerated) {
      this.cache.set(cacheKey, trainingPkg);
    }
    return trainingPkg;
  }
}

export const trainingGeneratorService = new TrainingGeneratorService();
