/**
 * SUVIDHA — EU CBAM (Carbon Border Adjustment Mechanism) Configuration
 *
 * Reference list of sectors commonly associated with Regulation (EU) 2023/956,
 * plain-language buyer data expectations, and platform capture capabilities.
 * Indicative guidance only — never a legal determination or exemption guarantee.
 */

export const CBAM_CONFIG = {
  /**
   * Sectors broadly referenced under EU Regulation 2023/956
   */
  COVERED_SECTORS: [
    'Iron and Steel',
    'Aluminium',
    'Cement',
    'Fertilisers',
    'Electricity',
    'Hydrogen',
    'Precision Machining & Automotive Tooling',
  ],

  /**
   * Keywords used for indicative substring matching against factory industry text
   */
  COVERED_KEYWORDS: [
    'iron',
    'steel',
    'aluminium',
    'aluminum',
    'cement',
    'fertiliser',
    'fertilizer',
    'electricity',
    'hydrogen',
    'precision machining',
    'metal machining',
  ],

  /**
   * Legal & Regulatory Disclaimer
   */
  DISCLAIMER:
    'Indicative guidance only, not legal or compliance advice. Applicability, CN codes, exemptions, and reporting deadlines depend on current Regulation (EU) 2023/956 rules and must be verified with EU importers or qualified compliance advisors.',

  /**
   * Plain-language summary for Indian MSME factory teams
   */
  BUYER_REQUIREMENTS_SUMMARY:
    'Under EU Regulation (EU) 2023/956, EU importers of covered carbon-intensive goods may request supplier installation and embedded emissions data (Scope 1 and Scope 2). Requirements vary by product CN code, export chain, and phase timelines; confirm specific obligations directly with your EU buyer.',

  /**
   * Data buyers may ask for under CBAM reporting phases
   */
  DATA_BUYERS_WILL_REQUEST: [
    'Direct emissions (Scope 1) from fossil fuels consumed on-site during manufacturing.',
    'Indirect emissions (Scope 2) from purchased electricity used in production (tCO₂e per tonne).',
    'Specific electricity consumption (kWh per finished product unit or metric tonne).',
    'Emission factor reference applied (e.g., CEA national baseline grid factor for India).',
    'Installation identifiers, production routes, and precursor material inputs.',
  ],

  /**
   * Platform capture capability definitions (actual record availability is checked live per factory in DB)
   */
  SUVIDHA_CAPTURE_CHECKLIST: [
    {
      id: 'kwh_tracking',
      title: 'Machine Job Energy Estimates',
      description: 'Estimates energy used by booked machine shifts from rated kW power (not live meter readings).',
      capabilityImplemented: true,
    },
    {
      id: 'scope2_emissions',
      title: 'Electricity Emissions (Scope 2)',
      description: 'Converts saved electricity bill or estimated job kWh into tCO₂e using the configured Indian grid factor.',
      capabilityImplemented: true,
    },
    {
      id: 'utility_ocr',
      title: 'Monthly Electricity Bill Records',
      description: 'Stores electricity bill units, demand (kVA), and power factor after Senior review or manual entry.',
      capabilityImplemented: true,
    },
    {
      id: 'traceable_audit',
      title: 'Dated Job & Activity History',
      description: 'Keeps factory-specific job records, status updates, and timestamps for internal reference.',
      capabilityImplemented: true,
    },
    {
      id: 'precursor_scope1',
      title: 'On-Site Fuel & Raw Material Tracking (Scope 1)',
      description: 'Direct fuel use (diesel, gas) and supplier raw material emissions are not yet supported in SUVIDHA.',
      capabilityImplemented: false,
    },
  ],
};

export function evaluateIndicativeCbamExposure(industry: string | null | undefined, exportsToEu: boolean): {
  sectorMatch: boolean;
  isExposed: boolean;
  status: 'possible' | 'outside_indicative_scope';
  badge: string;
} {
  const industryLower = (industry || '').trim().toLowerCase();
  const sectorMatch =
    Boolean(industryLower) &&
    (CBAM_CONFIG.COVERED_SECTORS.some(
      (s) => industryLower.includes(s.toLowerCase()) || s.toLowerCase().includes(industryLower)
    ) ||
      CBAM_CONFIG.COVERED_KEYWORDS.some((kw) => industryLower.includes(kw)));
  const isExposed = Boolean(exportsToEu && sectorMatch);
  return {
    sectorMatch,
    isExposed,
    status: isExposed ? 'possible' : 'outside_indicative_scope',
    badge: isExposed
      ? 'CBAM: review applicability'
      : 'CBAM: outside indicative list (verify)',
  };
}
