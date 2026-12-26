/**
 * SUVIDHA — Factory Profile Model & Store
 *
 * Manages SME enterprise profile metadata for regulatory identification,
 * CBAM / ESG export readiness, and energy baseline configuration.
 * Starts unconfigured with zero fabricated business data.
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
  configured: boolean;
  updated_at: string | null;
}

export const ALLOWED_PROFILE_FIELDS = [
  'name',
  'udyam_number',
  'sector',
  'state',
  'employee_count',
  'annual_turnover_band',
  'exports_to_eu',
  'monthly_kwh',
] as const;

export class FactoryProfileStore {
  private profile: FactoryProfile;

  constructor() {
    this.profile = {
      id: 'default',
      name: '',
      udyam_number: '',
      sector: '',
      state: '',
      employee_count: 0,
      annual_turnover_band: '',
      exports_to_eu: false,
      monthly_kwh: undefined,
      configured: false,
      updated_at: null,
    };
  }

  public getProfile(): FactoryProfile {
    return { ...this.profile };
  }

  public isConfigured(): boolean {
    return Boolean(this.profile.configured && this.profile.name.trim() && this.profile.sector.trim());
  }

  public updateProfile(updates: Record<string, unknown>): FactoryProfile {
    const next: FactoryProfile = { ...this.profile };

    if (typeof updates.name === 'string') next.name = updates.name.trim();
    if (typeof updates.udyam_number === 'string') next.udyam_number = updates.udyam_number.trim();
    if (typeof updates.sector === 'string') next.sector = updates.sector.trim();
    if (typeof updates.state === 'string') next.state = updates.state.trim();
    if (typeof updates.annual_turnover_band === 'string') next.annual_turnover_band = updates.annual_turnover_band.trim();
    if (typeof updates.exports_to_eu === 'boolean') next.exports_to_eu = updates.exports_to_eu;
    if (updates.employee_count !== undefined) {
      const count = Number(updates.employee_count);
      if (Number.isFinite(count) && count >= 0) {
        next.employee_count = Math.floor(count);
      }
    }
    if (updates.monthly_kwh !== undefined) {
      if (updates.monthly_kwh === null || updates.monthly_kwh === '') {
        next.monthly_kwh = undefined;
      } else {
        const kwh = Number(updates.monthly_kwh);
        if (Number.isFinite(kwh) && kwh >= 0) {
          next.monthly_kwh = kwh;
        }
      }
    }

    next.configured = Boolean(next.name && next.sector);
    next.updated_at = new Date().toISOString();
    this.profile = next;
    return { ...this.profile };
  }
}

export const factoryProfileStore = new FactoryProfileStore();
