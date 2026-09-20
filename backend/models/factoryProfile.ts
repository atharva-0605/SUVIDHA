/**
 * SUVIDHA — Factory Profile Model & Store
 * 
 * Manages SME enterprise profile metadata for regulatory identification,
 * CBAM / ESG export readiness, and energy baseline configuration.
 */

export interface FactoryProfile {
  id: string;
  name: string;
  udyam_number?: string;
  sector: string;
  state: string;
  employee_count: number;
  annual_turnover_band: string;
  exports_to_eu: boolean;
  monthly_kwh?: number;
  updated_at: string;
}

export class FactoryProfileStore {
  private profile: FactoryProfile;

  constructor() {
    this.profile = {
      id: 'factory-apex-01',
      name: 'Apex Precision Tooling & Engineering Works',
      udyam_number: 'UDYAM-MH-12-0048912',
      sector: 'Precision Machining & Automotive Tooling',
      state: 'Maharashtra',
      employee_count: 38,
      annual_turnover_band: '₹5 Cr – ₹10 Cr',
      exports_to_eu: true,
      monthly_kwh: 18500,
      updated_at: '2026-09-18T10:00:00.000Z',
    };
  }

  public getProfile(): FactoryProfile {
    return { ...this.profile };
  }

  public updateProfile(updates: Partial<FactoryProfile>): FactoryProfile {
    this.profile = {
      ...this.profile,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    return { ...this.profile };
  }
}

export const factoryProfileStore = new FactoryProfileStore();
