/**
 * SUVIDHA — Scheme Finder & Rule-Based Matcher Service
 * 
 * Matches Indian MSME factory profiles and live shop-floor utility telemetry
 * against verified government and green energy financing schemes.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { FactoryProfile } from '../models/factoryProfile.js';
import { geminiService } from './gemini.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface SchemeEligibilityRules {
  sectors: string[];
  min_employees?: number;
  max_employees?: number;
  turnover_bands?: string[];
  requires_udyam: boolean;
  energy_triggers?: {
    max_power_factor?: number;
    min_kwh?: number;
    requires_peak_demand?: boolean;
  };
}

export interface Scheme {
  id: string;
  name: string;
  agency: string;
  category: 'energy_efficiency' | 'certification' | 'technology_upgrade' | 'credit';
  eligibility_rules: SchemeEligibilityRules;
  summary: string;
  what_it_gives: string;
  documents_needed: string[];
  official_url: string;
  last_verified_date: string;
  verification_note: string;
}

export interface MatchedScheme extends Scheme {
  isEligible: boolean;
  matchScore: number;
  whyItFits: string;
  missingRequirements: string[];
  energyTriggerMatched?: boolean;
}

export interface SchemeMatchResult {
  factoryName: string;
  profileConfigured: boolean;
  totalSchemesEvaluated: number;
  eligibleSchemesCount: number;
  matchedSchemes: MatchedScheme[];
  lockedSchemes: MatchedScheme[];
  missingEligibilityHints: string[];
  verifiedDisclaimer: string;
  aiMode: 'gemini' | 'rule-based';
  aiFallbackReason?: string;
}

export class SchemeMatcherService {
  private schemes: Scheme[] = [];

  constructor() {
    this.loadSchemes();
  }

  private loadSchemes(): void {
    try {
      const schemesPath = path.resolve(__dirname, '../data/schemes.json');
      if (fs.existsSync(schemesPath)) {
        this.schemes = JSON.parse(fs.readFileSync(schemesPath, 'utf-8'));
      }
    } catch (err) {
      console.error('[SchemeMatcherService] Failed to load schemes.json:', err);
      this.schemes = [];
    }
  }

  public getAllSchemes(): Scheme[] {
    if (this.schemes.length === 0) this.loadSchemes();
    return [...this.schemes];
  }

  /**
   * Rule-based filter + Gemini ranking and justification
   */
  public async matchSchemes(
    profile: FactoryProfile,
    energyData?: {
      powerFactor?: number;
      monthlyKwh?: number;
      billedDemandKva?: number;
      pfPenaltyInr?: number;
    }
  ): Promise<SchemeMatchResult> {
    if (this.schemes.length === 0) this.loadSchemes();

    const activePf = energyData?.powerFactor !== undefined && Number.isFinite(Number(energyData.powerFactor))
      ? Number(energyData.powerFactor)
      : undefined;
    const activeKwh = energyData?.monthlyKwh !== undefined && Number.isFinite(Number(energyData.monthlyKwh))
      ? Number(energyData.monthlyKwh)
      : (profile.monthly_kwh !== undefined && Number.isFinite(Number(profile.monthly_kwh)) ? Number(profile.monthly_kwh) : undefined);
    const hasUdyam = Boolean(profile.udyam_number && profile.udyam_number.trim().length > 0);
    const profileConfigured = Boolean(profile.configured && profile.name.trim() && profile.sector.trim());

    if (!profileConfigured) {
      return {
        factoryName: '',
        profileConfigured: false,
        totalSchemesEvaluated: this.schemes.length,
        eligibleSchemesCount: 0,
        matchedSchemes: [],
        lockedSchemes: [],
        missingEligibilityHints: [
          'Factory profile is not configured yet. Enter your factory name, sector, employee count, Udyam number, and utility telemetry to evaluate scheme eligibility.',
        ],
        verifiedDisclaimer: 'Verify details on the official site before applying. Information provided for guidance.',
        aiMode: 'rule-based',
      };
    }

    const eligibleSchemes: MatchedScheme[] = [];
    const lockedSchemes: MatchedScheme[] = [];
    const hintsSet = new Set<string>();

    for (const scheme of this.schemes) {
      const missing: string[] = [];
      let energyTriggerMatched = false;
      let rulesChecked = 0;
      let rulesPassed = 0;

      // 1. Sector Check
      rulesChecked += 1;
      const sectorPass = scheme.eligibility_rules.sectors.some(
        (s) => s.toLowerCase() === 'all' || 
               profile.sector.toLowerCase().includes(s.toLowerCase()) || 
               s.toLowerCase().includes(profile.sector.toLowerCase())
      );
      if (!sectorPass) {
        missing.push(`Sector criteria lists: ${scheme.eligibility_rules.sectors.filter(s => s !== 'all').join(', ')}`);
      } else {
        rulesPassed += 1;
      }

      // 2. Employee Count Check
      rulesChecked += 1;
      const minEmp = scheme.eligibility_rules.min_employees ?? 0;
      const maxEmp = scheme.eligibility_rules.max_employees ?? 1000;
      if (profile.employee_count < minEmp || profile.employee_count > maxEmp) {
        missing.push(`Employee count criteria: ${minEmp}–${maxEmp} (profile lists ${profile.employee_count || 'not provided'})`);
      } else {
        rulesPassed += 1;
      }

      // 3. Udyam Check (format presence only — never claims government verification)
      if (scheme.eligibility_rules.requires_udyam) {
        rulesChecked += 1;
        if (!hasUdyam) {
          missing.push('Requires Udyam Registration Number (verify official status on udyamregistration.gov.in)');
          hintsSet.add('Add your Udyam Registration Number in Factory Profile (format checked locally; official status must be verified on the government portal).');
        } else {
          rulesPassed += 1;
        }
      }

      // 4. Energy Triggers Check (only evaluate when actual telemetry is provided)
      if (scheme.eligibility_rules.energy_triggers) {
        const triggers = scheme.eligibility_rules.energy_triggers;
        if (triggers.max_power_factor !== undefined && activePf !== undefined && activePf <= triggers.max_power_factor) {
          energyTriggerMatched = true;
        }
        if (triggers.min_kwh !== undefined && activeKwh !== undefined && activeKwh >= triggers.min_kwh) {
          energyTriggerMatched = true;
        }
        if ((triggers.max_power_factor !== undefined && activePf === undefined) || (triggers.min_kwh !== undefined && activeKwh === undefined)) {
          hintsSet.add('Confirm an electricity bill with power factor and kWh to check energy-triggered scheme criteria.');
        }
      }

      const isEligible = missing.length === 0;
      const ruleMatchRatio = rulesChecked > 0 ? Math.round((rulesPassed / rulesChecked) * 100) : 0;
      const defaultFitReason = this.generateDeterministicFitReason(scheme, profile, activePf, activeKwh);

      const matchedScheme: MatchedScheme = {
        ...scheme,
        isEligible,
        matchScore: ruleMatchRatio,
        whyItFits: defaultFitReason,
        missingRequirements: missing,
        energyTriggerMatched,
      };

      if (isEligible) {
        eligibleSchemes.push(matchedScheme);
      } else {
        lockedSchemes.push(matchedScheme);
      }
    }

    // Sort eligible by match score descending
    eligibleSchemes.sort((a, b) => b.matchScore - a.matchScore);

    let aiMode: 'gemini' | 'rule-based' = 'rule-based';
    let aiFallbackReason: string | undefined;

    // Try Gemini personalized 1-2 sentence rationale (never overwrite deterministic rule-match ratio!)
    try {
      const topIds = eligibleSchemes.slice(0, 4).map(s => s.id);
      if (topIds.length > 0) {
        const aiJustifications = await this.rankWithGemini(profile, eligibleSchemes.slice(0, 4), activePf, activeKwh);
        if (Object.keys(aiJustifications).length > 0) {
          aiMode = 'gemini';
        }
        for (const item of eligibleSchemes) {
          if (aiJustifications[item.id]?.fit_reason) {
            item.whyItFits = aiJustifications[item.id].fit_reason;
          }
        }
      }
    } catch (e: any) {
      aiMode = 'rule-based';
      aiFallbackReason = e.message || 'Gemini ranking unavailable';
      console.warn('[SchemeMatcherService] Gemini ranking unavailable, using rule-based matching:', e.message);
    }

    return {
      factoryName: profile.name,
      profileConfigured: true,
      totalSchemesEvaluated: this.schemes.length,
      eligibleSchemesCount: eligibleSchemes.length,
      matchedSchemes: eligibleSchemes,
      lockedSchemes,
      missingEligibilityHints: Array.from(hintsSet),
      verifiedDisclaimer:
        'Indicative rule-based screening only — NOT an official eligibility determination or guarantee. Confirm current criteria, subsidies, and rates directly on the official portal.',
      aiMode,
      aiFallbackReason,
    };
  }

  private generateDeterministicFitReason(
    scheme: Scheme,
    profile: FactoryProfile,
    pf?: number,
    kwh?: number
  ): string {
    const pfText = pf !== undefined ? `power factor of ${pf.toFixed(2)}` : 'measured power factor (not provided)';
    const kwhText = kwh !== undefined ? `${kwh.toLocaleString()} kWh/month` : 'monthly consumption (not provided)';
    switch (scheme.id) {
      case 'scheme-sidbi-4e':
        return `Matched on rule-based criteria (${pfText}, ${kwhText}) for SIDBI 4E energy efficiency refinancing.`;
      case 'scheme-msme-zed':
        return `Matched for MSME sector ${profile.sector}${profile.exports_to_eu ? ' (EU exporter)' : ''} for ZED sustainability certification.`;
      case 'scheme-bee-pat':
        return `Matched for industrial energy benchmarking (${kwhText}) under BEE PAT guidelines.`;
      case 'scheme-cgtmse':
        return `Matched for collateral-free credit coverage for a ${profile.employee_count}-employee unit.`;
      case 'scheme-tequp':
        return `Matched for technology and quality upgradation in ${profile.sector}.`;
      case 'scheme-cluster-energy-audit':
        return `Matched for ${profile.state || 'registered'} industrial facility energy audit eligibility.`;
      default:
        return `Aligned with your ${profile.sector} profile criteria. Check the official portal to verify eligibility.`;
    }
  }

  private async rankWithGemini(
    profile: FactoryProfile,
    schemes: Scheme[],
    pf?: number,
    kwh?: number
  ): Promise<Record<string, { fit_reason: string; score: number }>> {
    const prompt = `You are an expert MSME industrial finance advisor for Indian manufacturers.
Factory Profile:
- Name: ${profile.name}
- Sector: ${profile.sector}
- State: ${profile.state || 'Not provided'}
- Employees: ${profile.employee_count}
- Turnover: ${profile.annual_turnover_band || 'Not provided'}
- Exports to EU: ${profile.exports_to_eu ? 'Yes' : 'No'}
- Power Factor: ${pf !== undefined ? pf.toFixed(2) + ' (Lagging)' : 'Not provided'}
- Monthly Consumption: ${kwh !== undefined ? kwh.toLocaleString() + ' kWh' : 'Not provided'}

Candidate Eligible Government & Green Schemes:
${JSON.stringify(schemes.map(s => ({ id: s.id, name: s.name, agency: s.agency, category: s.category })), null, 2)}

For each scheme, provide a 1-2 sentence concise indicative rationale explaining why this factory may consider reviewing the scheme based ONLY on the facts provided above. Do NOT guarantee approval, interest concessions, or subsidies.
Output strict JSON with this exact schema:
{
  "rankings": [
    {
      "id": "scheme-id",
      "fit_reason": "1-2 sentence indicative rationale"
    }
  ]
}`;

    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        maxOutputTokens: 1000,
      },
    };

    const res = await geminiService.callGeminiAPI('generateContent', body);
    const text = res?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return {};

    const parsed = JSON.parse(text);
    const result: Record<string, { fit_reason: string; score: number }> = {};
    for (const r of parsed.rankings || []) {
      if (r.id) {
        result[r.id] = { fit_reason: r.fit_reason, score: r.score };
      }
    }
    return result;
  }
}

export const schemeMatcherService = new SchemeMatcherService();
