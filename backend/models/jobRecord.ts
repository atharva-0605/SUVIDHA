/**
 * SUVIDHA — JobRecord Model, Calculation Engine & Trust Layer
 * 
 * Interoperability model linking Capacity Marketplace machine bookings
 * directly with the Sustainability Advisor's carbon and energy accounting,
 * job lifecycle states, quote estimation, simulated escrow, and ratings/reviews.
 */

import { INDUSTRIAL_CONSTANTS } from '../config/constants.js';

export type JobStatus = 'Requested' | 'Accepted' | 'In Progress' | 'Completed' | 'Payment Released';

export interface JobReview {
  rating: number; // 1 to 5 overall
  quality: number; // 1 to 5
  timeliness: number; // 1 to 5
  communication: number; // 1 to 5
  comment: string;
  reviewer_name?: string;
  created_at: string;
}

export interface JobEscrow {
  status: 'unfunded' | 'held' | 'released';
  amount_inr: number;
  upi_vpa?: string;
  funded_at?: string;
  released_at?: string;
}

export interface JobStatusEntry {
  status: JobStatus;
  timestamp: string;
  note?: string;
}

export interface JobRecordInput {
  id?: string;
  machine_id: string;
  machine_type: string;
  booked_hours: number;
  kwh_per_hour: number;
  tariff_per_kwh?: number;
  machine_hour_rate: number;
  procedure_id?: string;
  procedure_task?: string;
  efficiency_savings_pct?: number;
  week_label?: string;
  status?: JobStatus;
  source?: 'booking' | 'manual';
  created_at?: string;
  customer_name?: string;
}

export interface JobRecord {
  id: string;
  machine_id: string;
  machine_type: string;
  booked_hours: number;
  kwh_per_hour: number;
  tariff_per_kwh: number;
  energy_kwh: number;
  energy_cost: number;
  machine_hour_rate: number;
  machine_cost: number;
  total_cost: number;
  co2_kg: number;
  procedure_id?: string;
  procedure_task?: string;
  efficiency_savings_pct?: number;
  kwh_saved?: number;
  cost_saved_inr?: number;
  week_label?: string;
  status: JobStatus;
  status_history: JobStatusEntry[];
  escrow: JobEscrow;
  review?: JobReview;
  customer_name?: string;
  created_at: string;
  source: 'booking' | 'manual';
}

export interface QuoteRequest {
  machine_type: string;
  booked_hours: number;
  material?: string;
  quantity?: number;
  urgency?: 'standard' | 'rush_48h' | 'same_day_emergency' | 'rush' | 'emergency';
  tariff_per_kwh?: number;
}

export interface QuoteEstimate {
  machine_type: string;
  booked_hours: number;
  material: string;
  quantity: number;
  urgency: 'standard' | 'rush_48h' | 'same_day_emergency' | 'rush' | 'emergency';
  urgency_multiplier: number;
  hourly_rate_inr: number;
  machine_cost_inr: number;
  kwh_per_hour: number;
  energy_kwh: number;
  tariff_per_kwh: number;
  energy_cost_inr: number;
  material_cost_inr: number;
  subtotal_inr: number;
  subtotal?: number;
  total_estimated_cost?: number;
  estimated_range_min_inr: number;
  estimated_range_max_inr: number;
  price_range?: {
    low: number;
    high: number;
    currency: string;
  };
  co2_kg: number;
  disclaimer: string;
}

export interface MachineTrustStats {
  machine_id: string;
  average_rating: number | null;
  total_reviews: number;
  review_count: number;
  jobs_completed_count: number;
  completed_jobs: number;
  on_time_delivery_pct: number | null;
  on_time_pct: number | null;
  quality_avg: number | null;
  timeliness_avg: number | null;
  communication_avg: number | null;
  has_reviews: boolean;
  reviews: JobReview[];
}

export interface JobsSummary {
  totals: {
    totalJobs: number;
    totalBookedHours: number;
    totalEnergyKwh: number;
    totalEnergyCostInr: number;
    totalMachineCostInr: number;
    totalCostInr: number;
    totalCo2Kg: number;
    totalKwhSaved: number;
    totalCostSavedInr: number;
  };
  averages: {
    avgKwhPerJob: number;
    avgCostPerJob: number;
    avgCo2PerJob: number;
    avgKwhPerHour: number;
  };
  weeklyTrend: Array<{
    week: string;
    jobsCount: number;
    bookedHours: number;
    energyKwh: number;
    energyCostInr: number;
    co2Kg: number;
    costSavedInr: number;
  }>;
  recentJobs: JobRecord[];
}

function getIsoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

/**
 * Computes all derived energy, cost, emissions, escrow, and lifecycle fields
 */
export function computeJobRecord(input: JobRecordInput): JobRecord {
  const booked_hours = Math.max(0, Number(input.booked_hours) || 0);
  const kwh_per_hour = Math.max(0, Number(input.kwh_per_hour) || 0);
  const tariff_per_kwh = input.tariff_per_kwh !== undefined && Number(input.tariff_per_kwh) >= 0 
    ? Number(input.tariff_per_kwh) 
    : INDUSTRIAL_CONSTANTS.DEFAULT_INDUSTRIAL_TARIFF_INR_PER_KWH;
  const machine_hour_rate = Math.max(0, Number(input.machine_hour_rate) || 0);

  // Derived calculations
  const energy_kwh = Number((booked_hours * kwh_per_hour).toFixed(2));
  const energy_cost = Number((energy_kwh * tariff_per_kwh).toFixed(2));
  const machine_cost = Number((booked_hours * machine_hour_rate).toFixed(2));
  const total_cost = Number((machine_cost + energy_cost).toFixed(2));
  const co2_kg = Number((energy_kwh * INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH).toFixed(2));

  // Knowledge-linked efficiency savings
  const efficiency_savings_pct = input.efficiency_savings_pct !== undefined ? Number(input.efficiency_savings_pct) : undefined;
  let kwh_saved: number | undefined;
  let cost_saved_inr: number | undefined;

  if (efficiency_savings_pct && efficiency_savings_pct > 0) {
    kwh_saved = Number((energy_kwh * (efficiency_savings_pct / 100)).toFixed(2));
    cost_saved_inr = Number((kwh_saved * tariff_per_kwh).toFixed(2));
  }

  const initialStatus: JobStatus = input.status || 'Requested';
  const createdAt = input.created_at || new Date().toISOString();

  return {
    id: input.id || `job-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    machine_id: input.machine_id,
    machine_type: input.machine_type,
    booked_hours,
    kwh_per_hour,
    tariff_per_kwh,
    energy_kwh,
    energy_cost,
    machine_hour_rate,
    machine_cost,
    total_cost,
    co2_kg,
    procedure_id: input.procedure_id,
    procedure_task: input.procedure_task,
    efficiency_savings_pct,
    kwh_saved,
    cost_saved_inr,
    week_label: input.week_label || `Week ${getIsoWeekNumber(new Date(createdAt))}`,
    status: initialStatus,
    status_history: [
      {
        status: initialStatus,
        timestamp: createdAt,
        note: `Job initialized in ${initialStatus} status`,
      },
    ],
    escrow: {
      status: initialStatus === 'Payment Released' ? 'released' : 'unfunded',
      amount_inr: total_cost,
      funded_at: initialStatus === 'Payment Released' ? createdAt : undefined,
      released_at: initialStatus === 'Payment Released' ? createdAt : undefined,
    },
    customer_name: input.customer_name?.trim() || undefined,
    created_at: createdAt,
    source: input.source || 'booking',
  };
}

export class JobRecordStore {
  private jobs: JobRecord[] = [];

  constructor() {
    this.jobs = [];
  }

  public addJob(input: JobRecordInput): JobRecord {
    const record = computeJobRecord(input);
    this.jobs.unshift(record);
    return record;
  }

  public getAllJobs(): JobRecord[] {
    return [...this.jobs];
  }

  public getJobById(id: string): JobRecord | undefined {
    return this.jobs.find((j) => j.id === id);
  }

  public updateJobStatus(id: string, status: JobStatus, note?: string): JobRecord | undefined {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return undefined;

    job.status = status;
    job.status_history.push({
      status,
      timestamp: new Date().toISOString(),
      note: note || `Transitioned to ${status}`,
    });

    if (status === 'Payment Released') {
      job.escrow.status = 'released';
      job.escrow.released_at = new Date().toISOString();
    }

    return job;
  }

  public fundEscrow(id: string, upiVpa?: string): JobRecord | undefined {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return undefined;

    job.escrow.status = 'held';
    if (upiVpa && upiVpa.trim()) {
      job.escrow.upi_vpa = upiVpa.trim();
    }
    job.escrow.funded_at = new Date().toISOString();

    if (job.status === 'Requested') {
      job.status = 'Accepted';
      job.status_history.push({
        status: 'Accepted',
        timestamp: new Date().toISOString(),
        note: 'Escrow funded via simulated UPI payment. Job accepted by supplier.',
      });
    }

    return job;
  }

  public releaseEscrow(id: string): JobRecord | undefined {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return undefined;

    job.escrow.status = 'released';
    job.escrow.released_at = new Date().toISOString();
    job.status = 'Payment Released';
    job.status_history.push({
      status: 'Payment Released',
      timestamp: new Date().toISOString(),
      note: 'Escrow released to host factory account upon successful job delivery.',
    });

    return job;
  }

  public addReview(
    id: string,
    reviewInput: {
      quality: number;
      timeliness: number;
      communication: number;
      comment: string;
      reviewer_name?: string;
    }
  ): JobRecord | undefined {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return undefined;

    const q = Math.max(1, Math.min(5, Number(reviewInput.quality) || 5));
    const t = Math.max(1, Math.min(5, Number(reviewInput.timeliness) || 5));
    const c = Math.max(1, Math.min(5, Number(reviewInput.communication) || 5));
    const overall = Number(((q + t + c) / 3).toFixed(1));

    job.review = {
      rating: overall,
      quality: q,
      timeliness: t,
      communication: c,
      comment: reviewInput.comment?.trim() || '',
      reviewer_name: reviewInput.reviewer_name?.trim() || job.customer_name || undefined,
      created_at: new Date().toISOString(),
    };

    return job;
  }

  public getMachineTrustStats(machineId: string): MachineTrustStats {
    const machineJobs = this.jobs.filter((j) => j.machine_id === machineId);
    const reviews: JobReview[] = [];
    let qualitySum = 0;
    let timelinessSum = 0;
    let commSum = 0;

    for (const j of machineJobs) {
      if (j.review) {
        reviews.push(j.review);
        qualitySum += j.review.quality;
        timelinessSum += j.review.timeliness;
        commSum += j.review.communication;
      }
    }

    const reviewCount = reviews.length;
    const completedCount = machineJobs.filter((j) => j.status === 'Completed' || j.status === 'Payment Released').length;

    // Return truthful empty stats when no reviews exist (zero fabricated benchmarks)
    if (reviewCount === 0) {
      return {
        machine_id: machineId,
        average_rating: null,
        total_reviews: 0,
        review_count: 0,
        jobs_completed_count: completedCount,
        completed_jobs: completedCount,
        on_time_delivery_pct: null,
        on_time_pct: null,
        quality_avg: null,
        timeliness_avg: null,
        communication_avg: null,
        has_reviews: false,
        reviews: [],
      };
    }

    const quality_avg = Number((qualitySum / reviewCount).toFixed(1));
    const timeliness_avg = Number((timelinessSum / reviewCount).toFixed(1));
    const communication_avg = Number((commSum / reviewCount).toFixed(1));
    const average_rating = Number(((quality_avg + timeliness_avg + communication_avg) / 3).toFixed(1));
    const onTimePct = Math.min(100, Math.round((timeliness_avg / 5) * 100));

    return {
      machine_id: machineId,
      average_rating,
      total_reviews: reviewCount,
      review_count: reviewCount,
      jobs_completed_count: completedCount,
      completed_jobs: completedCount,
      on_time_delivery_pct: onTimePct,
      on_time_pct: onTimePct,
      quality_avg,
      timeliness_avg,
      communication_avg,
      has_reviews: true,
      reviews,
    };
  }

  public estimateQuote(req: QuoteRequest): QuoteEstimate {
    const hours = Math.max(1, Number(req.booked_hours) || 8);
    const material = req.material || 'Mild Steel (MS IS-2062)';
    const quantity = Math.max(1, Number(req.quantity) || 50);
    const urgency = req.urgency || 'standard';

    let urgencyMultiplier = 1.0;
    if (urgency === 'rush_48h' || urgency === 'rush') urgencyMultiplier = 1.25;
    if (urgency === 'same_day_emergency' || urgency === 'emergency') urgencyMultiplier = 1.50;

    // Rates
    const benchmarkRates = (INDUSTRIAL_CONSTANTS.DEFAULT_MACHINE_RATES as any)[req.machine_type] || {
      kwh_per_hour: 15.0,
      machine_hour_rate: 500,
    };
    const hourlyRate = benchmarkRates.machine_hour_rate;
    const kwhPerHour = benchmarkRates.kwh_per_hour;
    const tariff = req.tariff_per_kwh !== undefined ? req.tariff_per_kwh : INDUSTRIAL_CONSTANTS.DEFAULT_INDUSTRIAL_TARIFF_INR_PER_KWH;

    // Material & Tooling Wear Rate
    let materialUnitRate = 18; // base tooling wear & consumables per unit
    if (material.toLowerCase().includes('stainless') || material.toLowerCase().includes('ss304')) materialUnitRate = 45;
    if (material.toLowerCase().includes('aluminium')) materialUnitRate = 24;
    if (material.toLowerCase().includes('brass')) materialUnitRate = 35;
    if (material.toLowerCase().includes('titanium') || material.toLowerCase().includes('inconel')) materialUnitRate = 95;

    const machineCost = Math.round(hours * hourlyRate * urgencyMultiplier);
    const energyKwh = Number((hours * kwhPerHour).toFixed(2));
    const energyCost = Math.round(energyKwh * tariff);
    const materialCost = Math.round(quantity * materialUnitRate);
    const subtotal = machineCost + energyCost + materialCost;

    const minEstimate = Math.round(subtotal * 0.95);
    const maxEstimate = Math.round(subtotal * 1.10);
    const co2Kg = Number((energyKwh * INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH).toFixed(2));

    return {
      machine_type: req.machine_type,
      booked_hours: hours,
      material,
      quantity,
      urgency,
      urgency_multiplier: urgencyMultiplier,
      hourly_rate_inr: hourlyRate,
      machine_cost_inr: machineCost,
      kwh_per_hour: kwhPerHour,
      energy_kwh: energyKwh,
      tariff_per_kwh: tariff,
      energy_cost_inr: energyCost,
      material_cost_inr: materialCost,
      subtotal_inr: subtotal,
      subtotal: subtotal,
      total_estimated_cost: subtotal,
      estimated_range_min_inr: minEstimate,
      estimated_range_max_inr: maxEstimate,
      price_range: {
        low: minEstimate,
        high: maxEstimate,
        currency: 'INR',
      },
      co2_kg: co2Kg,
      disclaimer: 'Estimate only. Subject to final raw material inspection and CAD tolerance verification.',
    };
  }

  public getAggregates() {
    const totalJobs = this.jobs.length;
    const totalBookedHours = Number(this.jobs.reduce((acc, j) => acc + j.booked_hours, 0).toFixed(1));
    const totalEnergyKwh = Number(this.jobs.reduce((acc, j) => acc + j.energy_kwh, 0).toFixed(2));
    const totalEnergyCostInr = Number(this.jobs.reduce((acc, j) => acc + j.energy_cost, 0).toFixed(2));
    const totalMachineCostInr = Number(this.jobs.reduce((acc, j) => acc + j.machine_cost, 0).toFixed(2));
    const totalCostInr = Number(this.jobs.reduce((acc, j) => acc + j.total_cost, 0).toFixed(2));
    const totalCo2Kg = Number(this.jobs.reduce((acc, j) => acc + j.co2_kg, 0).toFixed(2));
    const totalKwhSaved = Number(this.jobs.reduce((acc, j) => acc + (j.kwh_saved || 0), 0).toFixed(2));
    const totalCostSavedInr = Number(this.jobs.reduce((acc, j) => acc + (j.cost_saved_inr || 0), 0).toFixed(2));

    return {
      totalJobs,
      totalBookedHours,
      totalEnergyKwh,
      totalEnergyCostInr,
      totalMachineCostInr,
      totalCostInr,
      totalCo2Kg,
      totalKwhSaved,
      totalCostSavedInr,
    };
  }

  public getSummary(): JobsSummary {
    const aggregates = this.getAggregates();
    const count = aggregates.totalJobs;
    const hours = aggregates.totalBookedHours;

    const averages = {
      avgKwhPerJob: count > 0 ? Number((aggregates.totalEnergyKwh / count).toFixed(1)) : 0,
      avgCostPerJob: count > 0 ? Number((aggregates.totalCostInr / count).toFixed(0)) : 0,
      avgCo2PerJob: count > 0 ? Number((aggregates.totalCo2Kg / count).toFixed(1)) : 0,
      avgKwhPerHour: hours > 0 ? Number((aggregates.totalEnergyKwh / hours).toFixed(2)) : 0,
    };

    const weekMap: Record<string, {
      jobsCount: number;
      bookedHours: number;
      energyKwh: number;
      energyCostInr: number;
      co2Kg: number;
      costSavedInr: number;
    }> = {};

    for (const job of this.jobs) {
      const w = job.week_label || `Week ${getIsoWeekNumber(new Date(job.created_at))}`;
      if (!weekMap[w]) {
        weekMap[w] = { jobsCount: 0, bookedHours: 0, energyKwh: 0, energyCostInr: 0, co2Kg: 0, costSavedInr: 0 };
      }
      weekMap[w].jobsCount += 1;
      weekMap[w].bookedHours += job.booked_hours;
      weekMap[w].energyKwh += job.energy_kwh;
      weekMap[w].energyCostInr += job.energy_cost;
      weekMap[w].co2Kg += job.co2_kg;
      weekMap[w].costSavedInr += (job.cost_saved_inr || 0);
    }

    const weeklyTrend = Object.keys(weekMap).sort().map((week) => ({
      week,
      jobsCount: weekMap[week].jobsCount,
      bookedHours: Number(weekMap[week].bookedHours.toFixed(1)),
      energyKwh: Number(weekMap[week].energyKwh.toFixed(1)),
      energyCostInr: Number(weekMap[week].energyCostInr.toFixed(0)),
      co2Kg: Number(weekMap[week].co2Kg.toFixed(1)),
      costSavedInr: Number(weekMap[week].costSavedInr.toFixed(0)),
    }));

    return {
      totals: aggregates,
      averages,
      weeklyTrend,
      recentJobs: this.jobs.slice(0, 10),
    };
  }

  public clear(): void {
    this.jobs = [];
  }
}

export const jobRecordStore = new JobRecordStore();
