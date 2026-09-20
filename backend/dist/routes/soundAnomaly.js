/**
 * SUVIDHA — Machine Sound Anomaly Detector API Route
 *
 * Analyzes client-side extracted audio feature vectors (RMS, spectral centroid,
 * dominant peaks, ZCR, 8-band FFT), determines anomaly status, queries Gemini
 * for non-diagnostic possible causes, and links verified shop-floor SOPs.
 */
import { Router } from 'express';
import { geminiService } from '../services/gemini.js';
import { vectorStore } from '../services/vectorStore.js';
import { logEvent } from '../services/eventLog.js';
const router = Router();
const inspectionHistory = [];
/**
 * Seed initial baseline demo inspection history
 */
function seedHistory() {
    if (inspectionHistory.length > 0)
        return;
    inspectionHistory.push({
        id: 'insp-seed-01',
        machine_id: 'mach-01',
        machine_type: 'CNC Turning Center (Lathe DX-200)',
        timestamp: new Date(Date.now() - 24 * 3600000).toISOString(),
        features: {
            rms_energy: 0.14,
            spectral_centroid: 1120,
            dominant_frequency_peaks: [240, 720, 1440],
            zero_crossing_rate: 0.08,
            band_energies: [0.35, 0.42, 0.28, 0.19, 0.12, 0.08, 0.04, 0.02],
        },
        health_score: 94,
        status: 'Normal',
        deviation_pct: 6,
        possible_causes: ['Baseline nominal operation within certified acoustic envelope.'],
        suggested_checks: ['Maintain standard 40-hour lubrication schedule.'],
        disclaimer: 'Possible causes, not a diagnosis.',
        related_procedures: [],
    });
    inspectionHistory.push({
        id: 'insp-seed-02',
        machine_id: 'mach-03',
        machine_type: '100T Hydraulic Forming Press',
        timestamp: new Date(Date.now() - 6 * 3600000).toISOString(),
        features: {
            rms_energy: 0.32,
            spectral_centroid: 1850,
            dominant_frequency_peaks: [180, 540, 1680],
            zero_crossing_rate: 0.22,
            band_energies: [0.55, 0.65, 0.48, 0.52, 0.41, 0.35, 0.22, 0.14],
        },
        health_score: 54,
        status: 'Anomaly',
        deviation_pct: 46,
        possible_causes: [
            'Trapped aeration in main hydraulic ram cylinder causing motor shudder',
            'Pilot pressure relief valve setting drifted beyond 180 bar threshold',
            'Hydraulic manifold return line cavitation'
        ],
        suggested_checks: [
            'Check reservoir sight glass for foaming or milky hydraulic fluid',
            'Verify pilot pressure gauge reads strictly 180 bar on Rexroth valve block',
            'Bleed top cylinder bleeder screw into waste bottle until oil runs bubble-free'
        ],
        disclaimer: 'Possible causes, not a diagnosis. Verify on the shop floor before taking mechanical action.',
        related_procedures: [
            {
                guide_id: 'guide-hydraulic-press-arjun',
                task: '100-Ton Hydraulic Forming Press Pressure Relief Valve Reset & Air Bleed',
                worker_name: 'Arjun Patel',
                step_number: 3,
                step_text: 'Fire pump and watch calibrated master gauge while turning adjustment clockwise until it reads 180 bar.',
                confidence_percent: 94,
            }
        ],
    });
}
seedHistory();
/**
 * POST /api/sound-anomaly/diagnose
 * Ingests extracted audio features, determines acoustic anomaly status,
 * queries Gemini for root-cause suggestions, and links verified SOPs.
 */
router.post('/diagnose', async (req, res) => {
    try {
        const { machine_id, machine_type, current_features, baseline_features, user_notes, } = req.body;
        if (!current_features || !machine_type) {
            return res.status(400).json({ error: 'current_features and machine_type are required' });
        }
        const cur = current_features;
        const base = baseline_features || {
            rms_energy: 0.15,
            spectral_centroid: 1100,
            dominant_frequency_peaks: [250, 750, 1500],
            zero_crossing_rate: 0.09,
            band_energies: [0.35, 0.40, 0.25, 0.18, 0.10, 0.07, 0.04, 0.02],
        };
        // 1. Calculate acoustic deviation
        const centroidDiff = Math.abs(cur.spectral_centroid - base.spectral_centroid) / (base.spectral_centroid || 1);
        // Band energy distance (Normalized Manhattan)
        let bandDistSum = 0;
        let baseSum = 0;
        const curBands = cur.band_energies || [];
        const baseBands = base.band_energies || [];
        const bandCount = Math.max(curBands.length, baseBands.length, 8);
        for (let i = 0; i < bandCount; i++) {
            const cVal = curBands[i] || 0;
            const bVal = baseBands[i] || 0;
            bandDistSum += Math.abs(cVal - bVal);
            baseSum += (bVal || 0.1);
        }
        const bandDistPct = bandDistSum / (baseSum || 1);
        // Composite deviation percentage (weights: 45% centroid drift, 55% band energy shift)
        const deviationPct = Math.min(100, Math.round(centroidDiff * 45 + bandDistPct * 55));
        const healthScore = Math.max(0, Math.min(100, 100 - deviationPct));
        let status = 'Normal';
        if (healthScore < 60) {
            status = 'Anomaly';
        }
        else if (healthScore < 80) {
            status = 'Watch';
        }
        let possibleCauses = [];
        let suggestedChecks = [];
        const disclaimer = 'Possible causes, not a diagnosis. Inspect with certified technician before undertaking mechanical repairs.';
        // 2. If Watch or Anomaly, generate root-cause suggestions via Gemini or deterministic fallback
        if (status !== 'Normal') {
            const symptomDesc = `Machine: ${machine_type}. Acoustic deviation: ${deviationPct}% from baseline. ` +
                `Spectral Centroid: ${cur.spectral_centroid} Hz (Baseline: ${base.spectral_centroid} Hz). ` +
                `Dominant Peaks: ${(cur.dominant_frequency_peaks || []).join(', ')} Hz. ` +
                `RMS Energy: ${cur.rms_energy} (Baseline: ${base.rms_energy}). ` +
                `High Band Energy ratio elevated by ${Math.round(bandDistPct * 100)}%. ` +
                `${user_notes ? `Operator remark: "${user_notes}".` : ''}`;
            try {
                const prompt = `You are an expert industrial mechanical reliability engineer diagnosing shop floor machinery sounds.
Symptom telemetry:
${symptomDesc}

Provide 2 to 3 most probable mechanical or hydraulic causes (e.g. bearing raceway defect, unbalance, loose V-belt, aeration, pressure relief valve drift) and 2 to 3 practical visual inspection steps.
Output strict JSON with this exact schema:
{
  "possible_causes": ["Cause 1", "Cause 2"],
  "suggested_checks": ["Check step 1", "Check step 2"]
}`;
                const body = {
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: {
                        responseMimeType: 'application/json',
                        temperature: 0.1,
                        maxOutputTokens: 600,
                        thinkingConfig: { thinkingBudget: 0 },
                    },
                };
                const gRes = await geminiService.callGeminiAPI('generateContent', body);
                const text = gRes?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (text) {
                    const parsed = JSON.parse(text);
                    possibleCauses = parsed.possible_causes || [];
                    suggestedChecks = parsed.suggested_checks || [];
                }
            }
            catch (e) {
                console.warn('[SoundAnomaly] Gemini root-cause fallback used:', e.message);
            }
            // Deterministic fallback if Gemini empty
            if (possibleCauses.length === 0) {
                if (machine_type.toLowerCase().includes('press')) {
                    possibleCauses = [
                        'Trapped air or aeration in primary hydraulic cylinder circuit',
                        'Pressure relief valve drift on main manifold exceeding factory threshold',
                        'Suction line cavitation or degraded hydraulic oil'
                    ];
                    suggestedChecks = [
                        'Inspect master pressure gauge on Rexroth manifold',
                        'Bleed cylinder bleeder valve until fluid is free of air bubbles',
                        'Check reservoir sight glass for foaming or emulsion'
                    ];
                }
                else if (machine_type.toLowerCase().includes('lathe') || machine_type.toLowerCase().includes('turning')) {
                    possibleCauses = [
                        'Turret coupling radial misalignment following mechanical collision',
                        'Spindle bearing raceway wear or loose drive belt tension',
                        'Tool block clamp clamping chatter during high-torque turning'
                    ];
                    suggestedChecks = [
                        'Mount magnetic base dial indicator to spindle nose and sweep turret face',
                        'Verify TIR radial runout is under 0.005 mm (5 microns)',
                        'Check hydraulic drawbar chucking pressure'
                    ];
                }
                else {
                    possibleCauses = [
                        'Mechanical vibration harmonics caused by uneven component loading',
                        'High-frequency metal contact friction or bearing degradation',
                        'Loose drive coupling or uncalibrated tooling offset'
                    ];
                    suggestedChecks = [
                        'Verify spindle and motor drive mount bolts are torqued to specification',
                        'Inspect bearing housing temperature using infrared pyrometer',
                        'Check tool offset registers against master setter'
                    ];
                }
            }
        }
        else {
            possibleCauses = ['Machine is operating within healthy acoustic baseline tolerances.'];
            suggestedChecks = ['Continue regular scheduled preventive maintenance.'];
        }
        // 3. Link verified procedures from vector store (respecting 65% guardrail)
        const relatedProcedures = [];
        const searchQuery = `${machine_type} ${possibleCauses.slice(0, 2).join(' ')} alignment maintenance`;
        const searchRes = await vectorStore.search(searchQuery, 2, undefined, undefined, 'verified');
        if (!searchRes.refusalRequired && searchRes.results.length > 0) {
            for (const r of searchRes.results) {
                relatedProcedures.push({
                    guide_id: r.chunk.guideId,
                    task: r.chunk.task,
                    worker_name: r.chunk.workerName,
                    step_number: r.chunk.stepNumber,
                    step_text: r.chunk.stepText,
                    confidence_percent: r.confidencePercent ?? Math.round(r.score * 100),
                });
            }
        }
        // 4. Record inspection in history and append-only event log
        const inspection = {
            id: `insp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            machine_id: machine_id || 'mach-custom',
            machine_type,
            timestamp: new Date().toISOString(),
            features: cur,
            baseline_features: base,
            health_score: healthScore,
            status,
            deviation_pct: deviationPct,
            possible_causes: possibleCauses,
            suggested_checks: suggestedChecks,
            disclaimer,
            related_procedures: relatedProcedures,
        };
        inspectionHistory.unshift(inspection);
        // Log audio_anomaly event
        logEvent('audio_anomaly', {
            inspection_id: inspection.id,
            machine_id: inspection.machine_id,
            machine_type: inspection.machine_type,
            health_score: inspection.health_score,
            status: inspection.status,
            deviation_pct: inspection.deviation_pct,
            causes_count: inspection.possible_causes.length,
            linked_procedures: relatedProcedures.map(p => p.task),
        });
        return res.json({
            success: true,
            inspection,
        });
    }
    catch (error) {
        console.error('[SoundAnomaly] Diagnosis error:', error);
        return res.status(500).json({ error: error.message || 'Sound anomaly diagnosis failed' });
    }
});
/**
 * GET /api/sound-anomaly/history
 * Returns machine acoustic inspection history
 */
router.get('/history', (req, res) => {
    try {
        return res.json({
            success: true,
            total: inspectionHistory.length,
            history: inspectionHistory.slice(0, 20),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch sound inspection history' });
    }
});
export default router;
