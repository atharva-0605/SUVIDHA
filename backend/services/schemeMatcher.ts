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
  totalSchemesEvaluated: number;
  eligibleSchemesCount: number;
  matchedSchemes: MatchedScheme[];
  lockedSchemes: MatchedScheme[];
  missingEligibilityHints: string[];
  verifiedDisclaimer: string;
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

    const activePf = energyData?.powerFactor ?? 0.84;
    const activeKwh = energyData?.monthlyKwh ?? profile.monthly_kwh ?? 18500;
    const hasUdyam = Boolean(profile.udyam_number && profile.udyam_number.trim().length > 0);

    const eligibleSchemes: MatchedScheme[] = [];
    const lockedSchemes: MatchedScheme[] = [];
    const hintsSet = new Set<string>();

    for (const scheme of this.schemes) {
      const missing: string[] = [];
      let energyTriggerMatched = false;
      let score = 70;

      // 1. Sector Check
      const sectorPass = scheme.eligibility_rules.sectors.some(
        (s) => s.toLowerCase() === 'all' || 
               profile.sector.toLowerCase().includes(s.toLowerCase()) || 
               s.toLowerCase().includes(profile.sector.toLowerCase())
      );
      if (!sectorPass) {
        missing.push(`Restricted to ${scheme.eligibility_rules.sectors.filter(s => s !== 'all').join(', ')}`);
      } else {
        score += 10;
      }

      // 2. Employee Count Check
      const minEmp = scheme.eligibility_rules.min_employees ?? 0;
      const maxEmp = scheme.eligibility_rules.max_employees ?? 1000;
      if (profile.employee_count < minEmp || profile.employee_count > maxEmp) {
        missing.push(`Requires ${minEmp} to ${maxEmp} employees (currently ${profile.employee_count})`);
      }

      // 3. Udyam Check
      if (scheme.eligibility_rules.requires_udyam && !hasUdyam) {
        missing.push('Requires verified Udyam Registration Certificate');
        hintsSet.add('Add your official Udyam Registration Number in Factory Profile to unlock MSME concessional schemes.');
      } else if (hasUdyam) {
        score += 10;
      }

      // 4. Energy Triggers Check
      if (scheme.eligibility_rules.energy_triggers) {
        const triggers = scheme.eligibility_rules.energy_triggers;
        if (triggers.max_power_factor !== undefined && activePf <= triggers.max_power_factor) {
          energyTriggerMatched = true;
          score += 10;
        }
        if (triggers.min_kwh !== undefined && activeKwh >= triggers.min_kwh) {
          energyTriggerMatched = true;
          score += 5;
        }
      }

      const isEligible = missing.length === 0;
      const defaultFitReason = this.generateDeterministicFitReason(scheme, profile, activePf, activeKwh);

      const matchedScheme: MatchedScheme = {
        ...scheme,
        isEligible,
        matchScore: Math.min(99, score),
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

    // Try Gemini ranking & personalized 1-2 sentence justification for top eligible schemes
    try {
      const topIds = eligibleSchemes.slice(0, 4).map(s => s.id);
      if (topIds.length > 0) {
        const aiJustifications = await this.rankWithGemini(profile, eligibleSchemes.slice(0, 4), activePf, activeKwh);
        for (const item of eligibleSchemes) {
          if (aiJustifications[item.id]) {
            item.whyItFits = aiJustifications[item.id].fit_reason || item.whyItFits;
            if (aiJustifications[item.id].score) {
              item.matchScore = Math.min(99, Math.max(75, aiJustifications[item.id].score));
            }
          }
        }
      }
    } catch (e: any) {
      console.warn('[SchemeMatcherService] Gemini ranking fallback used:', e.message);
    }

    return {
      factoryName: profile.name,
      totalSchemesEvaluated: this.schemes.length,
      eligibleSchemesCount: eligibleSchemes.length,
      matchedSchemes: eligibleSchemes,
      lockedSchemes,
      missingEligibilityHints: Array.from(hintsSet),
      verifiedDisclaimer: 'Verify details on the official site before applying. Information provided for guidance.',
    };
  }

  private generateDeterministicFitReason(
    scheme: Scheme,
    profile: FactoryProfile,
    pf: number,
    kwh: number
  ): string {
    switch (scheme.id) {
      case 'scheme-sidbi-4e':
        return `Your current power factor of ${pf.toFixed(2)} and monthly draw of ${kwh.toLocaleString()} kWh qualify your factory for SIDBI 4E low-interest capital refinancing to install APFC capacitor banks and replace high-drag machinery.`;
      case 'scheme-msme-zed':
        return `As an MSME operating in ${profile.sector}${profile.exports_to_eu ? ' exporting to the European Union' : ''}, ZED certification provides recognized sustainability credentials and priority processing for green banking facilities.`;
      case 'scheme-bee-pat':
        return `Your connected production load and high monthly energy throughput (${kwh.toLocaleString()} kWh) make your facility eligible for verified Energy Saving Certificates (ESCerts) under BEE industrial benchmarks.`;
      case 'scheme-cgtmse':
        return `Provides collateral-free working capital and machinery term loans backed by Ministry of MSME guarantee, supporting your ${profile.employee_count}-worker shop floor expansion.`;
      case 'scheme-tequp':
        return `Supports technology and quality upgradation in ${profile.sector} with capital grant subsidies towards implementing energy-efficient motors and international ISO certifications.`;
      case 'scheme-cluster-energy-audit':
        return `Your ${profile.state} industrial facility qualifies for 100% subsidized walk-through and investment-grade energy audits to isolate shop-floor motor friction and idle losses.`;
      default:
        return `Aligned with your ${profile.sector} operations and energy consumption profile. Check the official portal to apply.`;
    }
  }

  private async rankWithGemini(
    profile: FactoryProfile,
    schemes: Scheme[],
    pf: number,
    kwh: number
  ): Promise<Record<string, { fit_reason: string; score: number }>> {
    const prompt = `You are an expert MSME industrial finance advisor for Indian manufacturers.
Factory Profile:
- Name: ${profile.name}
- Sector: ${profile.sector}
- State: ${profile.state}
- Employees: ${profile.employee_count}
- Turnover: ${profile.annual_turnover_band}
- Exports to EU: ${profile.exports_to_eu ? 'Yes' : 'No'}
- Power Factor: ${pf.toFixed(2)} (Lagging)
- Monthly Consumption: ${kwh.toLocaleString()} kWh

Candidate Eligible Government & Green Schemes:
${JSON.stringify(schemes.map(s => ({ id: s.id, name: s.name, agency: s.agency, category: s.category })), null, 2)}

For each scheme, provide a 1-2 sentence concise explanation of "why this fits you" addressing specific factory details (e.g. low power factor, exports to EU, sector tooling).
Output strict JSON with this exact schema:
{
  "rankings": [
    {
      "id": "scheme-id",
      "fit_reason": "1-2 sentence tailored justification",
      "score": 92
    }
  ]
}`;

    const body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        maxOutputTokens: 1000,
        thinkingConfig: { thinkingBudget: 0 },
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
