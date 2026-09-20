/**
 * SUVIDHA — Industrial & Energy Benchmark Constants
 *
 * Standardized constants used across the shared data layer for energy,
 * emissions, tariffs, and refusal guardrail thresholds.
 */
export const INDUSTRIAL_CONSTANTS = {
    /**
     * Grid Emission Factor for India (kg CO2e per kWh)
     * Source: Central Electricity Authority (CEA), Ministry of Power, Government of India.
     * "CO2 Baseline Database for the Indian Power Sector", User Guide Version 19.0 (Published 2024).
     * National Weighted Average Emission Rate (Combined Margin, Total Generation): ~0.716 kg CO2/kWh (~716 gCO2/kWh).
     * Verify at: https://cea.nic.in/cdm-co2-baseline-database/
     */
    GRID_EMISSION_FACTOR_KG_PER_KWH: 0.716,
    /**
     * Default Industrial Electricity Tariff (INR per kWh)
     * Source: Maharashtra State Electricity Distribution Company Limited (MSEDCL) Tariff Order
     * for High Tension / Low Tension Industrial Consumers (HT-1 / LT-2 industrial band).
     * Standard industrial energy charge + fuel adjustment charge (FAC) base: ~₹8.50 / unit (kWh).
     * Verify at: https://www.mahadiscom.in/consumer-services/tariff-orders/
     */
    DEFAULT_INDUSTRIAL_TARIFF_INR_PER_KWH: 8.50,
    /**
     * Reference Power Factor (lagging)
     * Source: Central Electricity Regulatory Commission (CERC) and State Electricity Regulatory Commissions (SERC).
     * Standard industrial benchmark: 0.90 to 0.95.
     * Billing penalty applies below 0.90; power factor incentives apply above 0.95.
     * Default baseline used for SME efficiency assessments: 0.92.
     * Verify at: https://cercind.gov.in/
     */
    DEFAULT_POWER_FACTOR: 0.92,
    /**
     * SUVIDHA AI Grounded Retrieval Safety Refusal Threshold (0.0 to 1.0)
     * In-memory semantic vector confidence cutoff.
     * Queries with top similarity confidence below 65% trigger the refusal guardrail.
     * Ensures junior workers receive only validated, high-confidence shop floor procedures.
     */
    CONFIDENCE_REFUSAL_THRESHOLD: 0.65,
    /**
     * Regional Peer Capacity Shared Economy Savings Ratio
     * Estimated cost savings (40%) achieved by booking idle regional machine hours
     * compared to high overtime shifts and emergency capital procurement.
     */
    PEER_CAPACITY_DISCOUNT_FACTOR: 0.40,
    /**
     * Default Machine Energy and Operational Rate Estimates
     * Editable benchmark table for industrial machine categories.
     */
    DEFAULT_MACHINE_RATES: {
        'CNC Turning Center': { kwh_per_hour: 11.5, machine_hour_rate: 450 },
        '5-Axis VMC Milling': { kwh_per_hour: 18.0, machine_hour_rate: 850 },
        '100T Hydraulic Forming Press': { kwh_per_hour: 22.0, machine_hour_rate: 550 },
        '4kW Fiber Laser Sheet Cutter': { kwh_per_hour: 28.5, machine_hour_rate: 1200 },
        'Plastic Injection Molding': { kwh_per_hour: 15.0, machine_hour_rate: 480 },
        'Wire EDM Spark Erosion': { kwh_per_hour: 8.5, machine_hour_rate: 650 },
        'Industrial Steam Boiler': { kwh_per_hour: 45.0, machine_hour_rate: 350 },
        'General Machinery': { kwh_per_hour: 12.0, machine_hour_rate: 500 },
    },
};
