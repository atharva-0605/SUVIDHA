/**
 * SUVIDHA — EU CBAM (Carbon Border Adjustment Mechanism) Configuration
 *
 * Configurable list of covered sectors under EU Regulation 2023/956,
 * buyer compliance requirements, and what SUVIDHA captures out of the box.
 */
export const CBAM_CONFIG = {
    /**
     * Sectors subject to EU CBAM reporting requirements
     */
    COVERED_SECTORS: [
        'Iron and Steel',
        'Aluminium',
        'Cement',
        'Fertilisers',
        'Electricity',
        'Hydrogen',
        'Precision Machining & Automotive Tooling', // Metal machining supplying Tier-1 automotive/industrial components
    ],
    /**
     * Legal & Regulatory Disclaimer
     */
    DISCLAIMER: 'Indicative guidance, not legal advice. Check current EU rules and transitional CBAM registry guidance under Regulation (EU) 2023/956.',
    /**
     * Plain-language explanation for Indian SME factory owners
     */
    BUYER_REQUIREMENTS_SUMMARY: 'European Union buyers must account for embedded greenhouse gas emissions in imported carbon-intensive goods. Starting 2026, importers require quarterly declarations of actual embedded Scope 1 and Scope 2 emissions per product batch, rather than generic default values. Failure to provide granular supplier emissions data may lead to buyer penalties and cancelled import contracts.',
    /**
     * Data buyers may ask for under CBAM transitional/definitive phases
     */
    DATA_BUYERS_WILL_REQUEST: [
        'Direct emissions (Scope 1) from fossil fuels consumed on-site during manufacturing.',
        'Indirect emissions (Scope 2) from electricity consumed in machine operations (tCO2e per tonne).',
        'Specific electricity consumption (kWh per finished product unit or metric tonne).',
        'Grid emission factor applied (CEA national baseline for India).',
        'Identification of installations, production routes, and precursor metal inputs.',
    ],
    /**
     * Checklist of what SUVIDHA already automatically captures on the shop floor
     */
    SUVIDHA_CAPTURE_CHECKLIST: [
        {
            id: 'kwh_tracking',
            title: 'Machine-Level Job Energy Tracking',
            description: 'Records actual connected load (kW) and measured run hours per job via Capacity Marketplace integration.',
            captured: true,
        },
        {
            id: 'scope2_emissions',
            title: 'Scope 2 Emissions Accounting',
            description: 'Automated conversion of production kWh to tCO2e using the official Central Electricity Authority (CEA) factor (0.716 kg CO2/kWh).',
            captured: true,
        },
        {
            id: 'utility_ocr',
            title: 'Verified Electricity Utility OCR Logs',
            description: 'Monthly utility bill archiving with peak demand (kVA), power factor penalties, and DISCOM tariff reconciliation.',
            captured: true,
        },
        {
            id: 'traceable_audit',
            title: 'Traceable Work-Order Audit Trail',
            description: 'Job records linking timestamped machine runs, operator names, and energy consumption into an immutable audit trail.',
            captured: true,
        },
        {
            id: 'precursor_scope1',
            title: 'Scope 1 On-Site Fuel & Precursor Inputs',
            description: 'Furnace fuel and raw ingot precursor tracking (recommended next phase extension for smelters).',
            captured: false,
        },
    ],
};
