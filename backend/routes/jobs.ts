/**
 * SUVIDHA — Capacity Marketplace, Listings, Bookings, Jobs & Trust Layer (PostgreSQL)
 *
 * Security & Isolation Rules (Phase 2.3):
 * - All routes require authentication and enforce req.auth.factoryId scoping.
 * - Machine listings are visible across factories ONLY when isPublished === true.
 * - Job records, bookings, simulated escrow payments, and financial aggregates
 *   are confidential: SENIOR role only AND restricted to booking participants
 *   (requester factoryId OR hostFactoryId).
 * - Zero fabricated reviews, ratings, or sample listings.
 */

import { Router, Request, Response } from 'express';
import { FactoryRole, JobLifecycleStatus, PaymentStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRole, enforceFactoryScope } from '../middleware/auth.js';
import { INDUSTRIAL_CONSTANTS } from '../config/constants.js';
import { logFactoryEvent } from '../services/pgEventLog.js';

const router = Router();
router.use(authenticate, enforceFactoryScope);

type ApiJobStatus = 'Requested' | 'Accepted' | 'In Progress' | 'Completed' | 'Payment Released' | 'Cancelled';

const STATUS_TO_PRISMA: Record<ApiJobStatus, JobLifecycleStatus> = {
  Requested: JobLifecycleStatus.Requested,
  Accepted: JobLifecycleStatus.Accepted,
  'In Progress': JobLifecycleStatus.InProgress,
  Completed: JobLifecycleStatus.Completed,
  'Payment Released': JobLifecycleStatus.PaymentReleased,
  Cancelled: JobLifecycleStatus.Cancelled,
};

const PRISMA_TO_STATUS: Record<JobLifecycleStatus, ApiJobStatus> = {
  Requested: 'Requested',
  Accepted: 'Accepted',
  InProgress: 'In Progress',
  Completed: 'Completed',
  PaymentReleased: 'Payment Released',
  Cancelled: 'Cancelled',
};

const ALLOWED_TRANSITIONS: Record<ApiJobStatus, ApiJobStatus[]> = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['In Progress', 'Cancelled'],
  'In Progress': ['Completed'],
  Completed: ['Payment Released'],
  'Payment Released': [],
  Cancelled: [],
};

function getLinkedAvailabilityId(statusHistoryJson: unknown): string | null {
  if (!Array.isArray(statusHistoryJson)) return null;
  const first = statusHistoryJson[0];
  if (first && typeof first === 'object' && typeof (first as any).availability_id === 'string') {
    return (first as any).availability_id;
  }
  return null;
}

function getIsoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

function serializeJob(row: any, currentFactoryId: string) {
  const payment = Array.isArray(row.payments) && row.payments.length > 0 ? row.payments[0] : null;
  const review = row.review || null;
  const isRequester = row.factoryId === currentFactoryId;
  const isHost = row.hostFactoryId === currentFactoryId;

  return {
    id: row.id,
    factory_id: row.factoryId,
    host_factory_id: row.hostFactoryId || null,
    role_in_job: isRequester && isHost ? 'self' : isRequester ? 'requester' : 'host',
    booking_id: row.bookingId || null,
    machine_listing_id: row.machineListingId || null,
    machine_id: row.machineRef,
    machine_type: row.machineType,
    booked_hours: row.bookedHours,
    kwh_per_hour: row.kwhPerHour,
    tariff_per_kwh: row.tariffPerKwh,
    energy_kwh: row.energyKwh,
    energy_cost: row.energyCost,
    machine_hour_rate: row.machineHourRate,
    machine_cost: row.machineCost,
    total_cost: row.totalCost,
    co2_kg: row.co2Kg,
    procedure_id: row.procedureId || undefined,
    procedure_task: row.procedureTask || undefined,
    efficiency_savings_pct: row.efficiencySavingsPct ?? undefined,
    kwh_saved: row.kwhSaved ?? undefined,
    cost_saved_inr: row.costSavedInr ?? undefined,
    week_label: row.weekLabel,
    status: PRISMA_TO_STATUS[row.status as JobLifecycleStatus] || 'Requested',
    status_history: Array.isArray(row.statusHistoryJson) ? row.statusHistoryJson : [],
    escrow: payment
      ? {
          status: payment.status,
          amount_inr: payment.amountInr,
          upi_vpa: payment.upiVpa || undefined,
          is_simulated: payment.isSimulated,
          funded_at: payment.fundedAt ? payment.fundedAt.toISOString() : undefined,
          released_at: payment.releasedAt ? payment.releasedAt.toISOString() : undefined,
        }
      : {
          status: 'unfunded',
          amount_inr: row.totalCost,
          is_simulated: true,
        },
    review: review
      ? {
          id: review.id,
          quality: review.quality,
          timeliness: review.timeliness,
          communication: review.communication,
          rating: review.rating,
          comment: review.comment,
          reviewer_name: review.reviewerName || undefined,
          created_at: review.createdAt.toISOString(),
          submitted_at: review.createdAt.toISOString(),
        }
      : undefined,
    customer_name: row.customerName || undefined,
    created_at: row.createdAt.toISOString(),
    source: row.source === 'manual' ? 'manual' : 'booking',
  };
}

function computeAggregates(jobs: ReturnType<typeof serializeJob>[]) {
  const activeJobs = jobs.filter((j) => j.status !== 'Cancelled');
  const totalJobs = activeJobs.length;
  const totalBookedHours = Number(activeJobs.reduce((acc, j) => acc + j.booked_hours, 0).toFixed(1));
  const totalEnergyKwh = Number(activeJobs.reduce((acc, j) => acc + j.energy_kwh, 0).toFixed(2));
  const totalEnergyCostInr = Number(activeJobs.reduce((acc, j) => acc + j.energy_cost, 0).toFixed(2));
  const totalMachineCostInr = Number(activeJobs.reduce((acc, j) => acc + j.machine_cost, 0).toFixed(2));
  const totalCostInr = Number(activeJobs.reduce((acc, j) => acc + j.total_cost, 0).toFixed(2));
  const totalCo2Kg = Number(activeJobs.reduce((acc, j) => acc + j.co2_kg, 0).toFixed(2));
  const totalKwhSaved = Number(activeJobs.reduce((acc, j) => acc + (j.kwh_saved || 0), 0).toFixed(2));
  const totalCostSavedInr = Number(activeJobs.reduce((acc, j) => acc + (j.cost_saved_inr || 0), 0).toFixed(2));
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

function participantWhere(factoryId: string) {
  return {
    OR: [{ factoryId }, { hostFactoryId: factoryId }],
  };
}

/**
 * GET /api/jobs/rates
 * Authenticated benchmark machine rates & CEA grid factor constants
 */
router.get('/rates', (_req: Request, res: Response) => {
  return res.json({
    success: true,
    rates: INDUSTRIAL_CONSTANTS.DEFAULT_MACHINE_RATES,
    defaultTariff: INDUSTRIAL_CONSTANTS.DEFAULT_INDUSTRIAL_TARIFF_INR_PER_KWH,
    gridEmissionFactor: INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH,
  });
});

/**
 * GET /api/jobs/listings
 * Returns own factory's listings (published or draft) + OTHER factories' EXPLICITLY published listings.
 * Never exposes unpublished listings belonging to another factory.
 */
router.get('/listings', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const rows = await prisma.machineListing.findMany({
      where: {
        OR: [{ factoryId: auth.factoryId }, { isPublished: true }],
      },
      include: {
        factory: {
          select: {
            id: true,
            name: true,
            location: true,
            udyamNumber: true,
            udyamFormatValid: true,
          },
        },
        availabilities: {
          where: { isBooked: false },
          orderBy: { slotStart: 'asc' },
          take: 5,
        },
      },
      orderBy: [{ isPublished: 'desc' }, { createdAt: 'desc' }],
    });

    const machineIds = rows.map((r) => r.id);
    const [reviews, completedJobs] = await Promise.all([
      machineIds.length > 0
        ? prisma.jobReview.findMany({
            where: { machineRef: { in: machineIds } },
            select: { machineRef: true, rating: true, timeliness: true },
          })
        : Promise.resolve([]),
      machineIds.length > 0
        ? prisma.jobRecord.groupBy({
            by: ['machineRef'],
            where: {
              machineRef: { in: machineIds },
              status: { in: [JobLifecycleStatus.Completed, JobLifecycleStatus.PaymentReleased] },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const reviewMap = new Map<string, { sum: number; timeSum: number; count: number }>();
    for (const rv of reviews) {
      const entry = reviewMap.get(rv.machineRef) || { sum: 0, timeSum: 0, count: 0 };
      entry.sum += rv.rating;
      entry.timeSum += rv.timeliness;
      entry.count += 1;
      reviewMap.set(rv.machineRef, entry);
    }

    const completedMap = new Map<string, number>();
    for (const g of completedJobs) {
      completedMap.set(g.machineRef, g._count._all);
    }

    const listings = rows.map((r) => {
      const rv = reviewMap.get(r.id);
      const nextSlot = r.availabilities[0];
      const slotLabel = nextSlot
        ? `${nextSlot.slotStart.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${nextSlot.slotEnd.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
        : 'On request';

      const isOwnListing = r.factoryId === auth.factoryId;
      return {
        id: r.id,
        factoryId: isOwnListing ? r.factoryId : undefined,
        isOwnListing,
        isPublished: r.isPublished,
        machineType: r.machineType,
        model: r.model,
        factoryName: r.factory.name,
        location: r.location,
        distanceKm: null,
        availableSlot: slotLabel,
        hourlyRateInr: r.hourlyRateInr,
        operatorIncluded: r.operatorIncluded,
        powerRatingKw: r.powerRatingKw,
        status: r.status === 'booked' ? 'booked' : 'available',
        matchScorePercent: null,
        udyamNumber: isOwnListing ? (r.factory.udyamNumber || undefined) : undefined,
        udyamFormatValid: r.factory.udyamFormatValid,
        avgRating: rv ? Number((rv.sum / rv.count).toFixed(1)) : null,
        totalReviews: rv ? rv.count : 0,
        completedJobs: completedMap.get(r.id) || 0,
        onTimePct: rv ? Math.min(100, Math.round(((rv.timeSum / rv.count) / 5) * 100)) : null,
        availabilities: r.availabilities.map((a) => ({
          id: a.id,
          slotStart: a.slotStart.toISOString(),
          slotEnd: a.slotEnd.toISOString(),
          isBooked: a.isBooked,
        })),
        createdAt: r.createdAt.toISOString(),
      };
    });

    return res.json({ success: true, total: listings.length, listings });
  } catch (err: any) {
    console.error('[Jobs] list listings error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to load machine listings.' });
  }
});

/**
 * POST /api/jobs/listings (SENIOR only)
 * Creates a factory-owned machine listing. Defaults to unpublished (explicit opt-in to share cross-factory).
 */
router.post('/listings', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const {
      machineType,
      model,
      location,
      hourlyRateInr,
      powerRatingKw,
      operatorIncluded,
      isPublished,
    } = req.body || {};

    if (!machineType || typeof machineType !== 'string' || !model || typeof model !== 'string') {
      return res.status(400).json({ error: 'machineType and model are required.' });
    }
    const rate = Number(hourlyRateInr);
    const power = Number(powerRatingKw);
    if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(power) || power <= 0) {
      return res.status(400).json({ error: 'hourlyRateInr and powerRatingKw must be positive numbers.' });
    }

    const factory = await prisma.factory.findUnique({
      where: { id: auth.factoryId },
      select: { location: true },
    });

    const created = await prisma.machineListing.create({
      data: {
        factoryId: auth.factoryId,
        machineType: machineType.trim(),
        model: model.trim(),
        location: (typeof location === 'string' && location.trim()) || factory?.location || 'Unspecified',
        hourlyRateInr: rate,
        powerRatingKw: power,
        operatorIncluded: Boolean(operatorIncluded),
        isPublished: Boolean(isPublished),
        status: 'available',
      },
      include: {
        factory: { select: { name: true, udyamNumber: true, udyamFormatValid: true } },
      },
    });

    await logFactoryEvent(auth.factoryId, 'machine_listing_created', {
      listing_id: created.id,
      machine_type: created.machineType,
      is_published: created.isPublished,
    }, auth.userId);

    return res.status(201).json({
      success: true,
      listing: {
        id: created.id,
        factoryId: created.factoryId,
        isOwnListing: true,
        isPublished: created.isPublished,
        machineType: created.machineType,
        model: created.model,
        factoryName: created.factory.name,
        location: created.location,
        distanceKm: null,
        availableSlot: 'On request',
        hourlyRateInr: created.hourlyRateInr,
        operatorIncluded: created.operatorIncluded,
        powerRatingKw: created.powerRatingKw,
        status: 'available',
        matchScorePercent: null,
        udyamNumber: created.factory.udyamNumber || undefined,
        udyamFormatValid: created.factory.udyamFormatValid,
        avgRating: null,
        totalReviews: 0,
        completedJobs: 0,
        onTimePct: null,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err: any) {
    console.error('[Jobs] create listing error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to create machine listing.' });
  }
});

/**
 * PATCH /api/jobs/listings/:id (SENIOR owner only)
 */
router.patch('/listings/:id', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const existing = await prisma.machineListing.findFirst({
      where: { id: req.params.id as string, factoryId: auth.factoryId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Machine listing not found in your factory.' });
    }

    const data: Record<string, any> = {};
    if (typeof req.body?.isPublished === 'boolean') data.isPublished = req.body.isPublished;
    if (req.body?.status === 'available' || req.body?.status === 'booked') data.status = req.body.status;
    if (typeof req.body?.operatorIncluded === 'boolean') data.operatorIncluded = req.body.operatorIncluded;
    if (typeof req.body?.model === 'string' && req.body.model.trim()) data.model = req.body.model.trim();
    if (typeof req.body?.location === 'string' && req.body.location.trim()) data.location = req.body.location.trim();
    if (req.body?.hourlyRateInr !== undefined) {
      const r = Number(req.body.hourlyRateInr);
      if (!Number.isFinite(r) || r <= 0) return res.status(400).json({ error: 'hourlyRateInr must be positive.' });
      data.hourlyRateInr = r;
    }
    if (req.body?.powerRatingKw !== undefined) {
      const p = Number(req.body.powerRatingKw);
      if (!Number.isFinite(p) || p <= 0) return res.status(400).json({ error: 'powerRatingKw must be positive.' });
      data.powerRatingKw = p;
    }

    const updated = await prisma.machineListing.update({
      where: { id: existing.id },
      data,
    });

    await logFactoryEvent(auth.factoryId, 'machine_listing_updated', {
      listing_id: updated.id,
      is_published: updated.isPublished,
      status: updated.status,
    }, auth.userId);

    return res.json({ success: true, listing: updated });
  } catch (err: any) {
    console.error('[Jobs] update listing error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to update machine listing.' });
  }
});

/**
 * DELETE /api/jobs/listings/:id (SENIOR owner only)
 */
router.delete('/listings/:id', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const existing = await prisma.machineListing.findFirst({
      where: { id: req.params.id as string, factoryId: auth.factoryId },
      include: { _count: { select: { bookings: true } } },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Machine listing not found in your factory.' });
    }
    if (existing._count.bookings > 0) {
      return res.status(409).json({
        error: 'Cannot delete a listing with existing bookings. Unpublish it instead.',
      });
    }
    await prisma.machineListing.delete({ where: { id: existing.id } });
    return res.json({ success: true, message: 'Machine listing deleted.' });
  } catch (err: any) {
    console.error('[Jobs] delete listing error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to delete machine listing.' });
  }
});

/**
 * POST /api/jobs/listings/:id/availability (SENIOR owner only)
 */
router.post('/listings/:id/availability', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const existing = await prisma.machineListing.findFirst({
      where: { id: req.params.id as string, factoryId: auth.factoryId },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Machine listing not found in your factory.' });
    }
    const slotStart = new Date(req.body?.slotStart);
    const slotEnd = new Date(req.body?.slotEnd);
    if (isNaN(slotStart.getTime()) || isNaN(slotEnd.getTime()) || slotEnd <= slotStart) {
      return res.status(400).json({ error: 'Valid slotStart and slotEnd (slotEnd > slotStart) are required.' });
    }
    const overlapping = await prisma.machineAvailability.findFirst({
      where: {
        machineId: existing.id,
        slotStart: { lt: slotEnd },
        slotEnd: { gt: slotStart },
      },
      select: { id: true, slotStart: true, slotEnd: true },
    });
    if (overlapping) {
      return res.status(409).json({
        error: 'This availability slot overlaps an existing window for this machine.',
      });
    }
    const slot = await prisma.machineAvailability.create({
      data: {
        machineId: existing.id,
        factoryId: auth.factoryId,
        slotStart,
        slotEnd,
      },
    });
    return res.status(201).json({
      success: true,
      slot: {
        id: slot.id,
        slotStart: slot.slotStart.toISOString(),
        slotEnd: slot.slotEnd.toISOString(),
        isBooked: slot.isBooked,
      },
    });
  } catch (err: any) {
    console.error('[Jobs] add availability error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to add availability slot.' });
  }
});

/**
 * DELETE /api/jobs/listings/:id/availability/:slotId (SENIOR owner only)
 */
router.delete('/listings/:id/availability/:slotId', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const slot = await prisma.machineAvailability.findFirst({
      where: {
        id: req.params.slotId as string,
        machineId: req.params.id as string,
        factoryId: auth.factoryId,
      },
    });
    if (!slot) {
      return res.status(404).json({ error: 'Availability slot not found in your factory.' });
    }
    if (slot.isBooked) {
      return res.status(409).json({ error: 'Cannot delete a booked availability slot.' });
    }
    await prisma.machineAvailability.delete({ where: { id: slot.id } });
    return res.json({ success: true, message: 'Availability slot removed.' });
  } catch (err: any) {
    console.error('[Jobs] delete availability error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to remove availability slot.' });
  }
});

/**
 * POST /api/jobs/quote (SENIOR only — uses real listing rate/power when machine_listing_id is provided)
 */
router.post('/quote', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const {
      machine_type,
      machine_listing_id,
      machine_id,
      booked_hours,
      material,
      quantity,
      urgency,
      tariff_per_kwh,
    } = req.body || {};
    const listingId = typeof (machine_listing_id || machine_id) === 'string'
      ? String(machine_listing_id || machine_id).trim()
      : '';

    let matchedListing: { id: string; machineType: string; model: string; hourlyRateInr: number; powerRatingKw: number } | null = null;
    if (listingId) {
      matchedListing = await prisma.machineListing.findFirst({
        where: {
          id: listingId,
          OR: [{ factoryId: auth.factoryId }, { isPublished: true }],
        },
        select: { id: true, machineType: true, model: true, hourlyRateInr: true, powerRatingKw: true },
      });
      if (!matchedListing) {
        return res.status(404).json({ error: 'Referenced machine listing not found or not published.' });
      }
    }

    const effectiveMachineType = matchedListing?.machineType || machine_type;
    if (!effectiveMachineType || !booked_hours) {
      return res.status(400).json({ error: 'machine_type (or machine_listing_id) and booked_hours are required.' });
    }

    const rawHours = Number(booked_hours);
    if (!Number.isFinite(rawHours) || rawHours <= 0) {
      return res.status(400).json({ error: 'booked_hours must be a positive number.' });
    }
    const hours = rawHours;
    const qty = Math.max(1, Number(quantity) || 1);
    const urg = (urgency || 'standard') as 'standard' | 'rush' | 'emergency' | 'rush_48h' | 'same_day_emergency';

    let urgencyMultiplier = 1.0;
    if (urg === 'rush' || urg === 'rush_48h') urgencyMultiplier = 1.25;
    if (urg === 'emergency' || urg === 'same_day_emergency') urgencyMultiplier = 1.5;

    const benchmarkRates = INDUSTRIAL_CONSTANTS.DEFAULT_MACHINE_RATES[effectiveMachineType] || {
      kwh_per_hour: 15.0,
      machine_hour_rate: 500,
    };
    const rateSource: 'listing' | 'benchmark' = matchedListing ? 'listing' : 'benchmark';
    const hourlyRate = matchedListing ? matchedListing.hourlyRateInr : benchmarkRates.machine_hour_rate;
    const kwhPerHour = matchedListing ? matchedListing.powerRatingKw : benchmarkRates.kwh_per_hour;
    const tariff =
      tariff_per_kwh !== undefined && Number.isFinite(Number(tariff_per_kwh)) && Number(tariff_per_kwh) >= 0
        ? Number(tariff_per_kwh)
        : INDUSTRIAL_CONSTANTS.DEFAULT_INDUSTRIAL_TARIFF_INR_PER_KWH;

    const mat = String(material || 'Mild Steel IS 2062');
    let materialUnitRate = 18;
    if (mat.toLowerCase().includes('stainless') || mat.toLowerCase().includes('ss 316') || mat.toLowerCase().includes('ss304')) materialUnitRate = 45;
    else if (mat.toLowerCase().includes('aluminum') || mat.toLowerCase().includes('aluminium')) materialUnitRate = 24;
    else if (mat.toLowerCase().includes('brass')) materialUnitRate = 35;

    const baseMachineCost = Math.round(hours * hourlyRate);
    const machineCost = Math.round(baseMachineCost * urgencyMultiplier);
    const urgencySurcharge = machineCost - baseMachineCost;
    const estimatedKwh = Number((hours * kwhPerHour).toFixed(2));
    const energyCost = Math.round(estimatedKwh * tariff);
    const materialCost = Math.round(qty * materialUnitRate);
    const subtotal = baseMachineCost + energyCost + materialCost;
    const totalEstimatedCost = machineCost + energyCost + materialCost;
    const low = Math.round(totalEstimatedCost * 0.95);
    const high = Math.round(totalEstimatedCost * 1.1);
    const co2Kg = Number((estimatedKwh * INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH).toFixed(2));

    return res.json({
      success: true,
      quote: {
        machine_type: effectiveMachineType,
        listing_id: matchedListing?.id || null,
        listing_model: matchedListing?.model || null,
        rate_source: rateSource,
        booked_hours: hours,
        raw_material: mat,
        material: mat,
        quantity: qty,
        urgency: urg,
        urgency_multiplier: urgencyMultiplier,
        hourly_rate_inr: hourlyRate,
        base_machine_cost: baseMachineCost,
        machine_cost_inr: machineCost,
        kwh_per_hour: kwhPerHour,
        estimated_kwh: estimatedKwh,
        energy_kwh: estimatedKwh,
        tariff_per_kwh: tariff,
        energy_cost: energyCost,
        energy_cost_inr: energyCost,
        material_cost_inr: materialCost,
        urgency_surcharge: urgencySurcharge,
        subtotal,
        subtotal_inr: subtotal,
        total_estimated_cost: totalEstimatedCost,
        per_unit_estimated_cost: Math.round(totalEstimatedCost / qty),
        estimated_range_min_inr: low,
        estimated_range_max_inr: high,
        price_range: { low, high, currency: 'INR' },
        co2_kg: co2Kg,
        disclaimer: rateSource === 'listing'
          ? 'Calculated using the selected machine listing rate and rated power draw. Subject to final material inspection and shift confirmation.'
          : 'Benchmark estimate only (no specific listing selected). Subject to final raw material inspection and CAD tolerance verification.',
        estimated_at: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    console.error('[Jobs] quote error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to estimate quote.' });
  }
});

/**
 * GET /api/jobs/trust/:machineId
 * Truthful aggregated reviews for a published listing (or own factory's machine).
 */
router.get('/trust/:machineId', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const machineId = req.params.machineId as string;

    const listing = await prisma.machineListing.findFirst({
      where: {
        id: machineId,
        OR: [{ factoryId: auth.factoryId }, { isPublished: true }],
      },
      select: { id: true },
    });

    if (!listing) {
      return res.status(404).json({ error: 'Machine listing not found or not published.' });
    }

    const [reviews, completedCount] = await Promise.all([
      prisma.jobReview.findMany({
        where: { machineRef: machineId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          rating: true,
          quality: true,
          timeliness: true,
          communication: true,
          comment: true,
          reviewerName: true,
          createdAt: true,
        },
      }),
      prisma.jobRecord.count({
        where: {
          machineRef: machineId,
          status: { in: [JobLifecycleStatus.Completed, JobLifecycleStatus.PaymentReleased] },
        },
      }),
    ]);

    if (reviews.length === 0) {
      return res.json({
        success: true,
        trustStats: {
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
        },
      });
    }

    const qAvg = Number((reviews.reduce((s, r) => s + r.quality, 0) / reviews.length).toFixed(1));
    const tAvg = Number((reviews.reduce((s, r) => s + r.timeliness, 0) / reviews.length).toFixed(1));
    const cAvg = Number((reviews.reduce((s, r) => s + r.communication, 0) / reviews.length).toFixed(1));
    const overall = Number(((qAvg + tAvg + cAvg) / 3).toFixed(1));

    return res.json({
      success: true,
      trustStats: {
        machine_id: machineId,
        average_rating: overall,
        total_reviews: reviews.length,
        review_count: reviews.length,
        jobs_completed_count: completedCount,
        completed_jobs: completedCount,
        on_time_delivery_pct: Math.min(100, Math.round((tAvg / 5) * 100)),
        on_time_pct: Math.min(100, Math.round((tAvg / 5) * 100)),
        quality_avg: qAvg,
        timeliness_avg: tAvg,
        communication_avg: cAvg,
        has_reviews: true,
        reviews: reviews.map((r) => ({
          id: r.id,
          reviewer_name: r.reviewerName || 'Verified Buyer',
          rating: r.rating,
          quality: r.quality,
          timeliness: r.timeliness,
          communication: r.communication,
          comment: r.comment,
          date: r.createdAt.toISOString(),
        })),
      },
    });
  } catch (err: any) {
    console.error('[Jobs] trust stats error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch machine trust stats.' });
  }
});

/**
 * GET /api/jobs (SENIOR only — participant-scoped confidential financial & job records)
 */
router.get('/', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const rows = await prisma.jobRecord.findMany({
      where: participantWhere(auth.factoryId),
      include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { createdAt: 'desc' },
    });

    const jobs = rows.map((r) => serializeJob(r, auth.factoryId));
    return res.json({
      totalJobs: jobs.length,
      aggregates: computeAggregates(jobs),
      jobs,
    });
  } catch (err: any) {
    console.error('[Jobs] list error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch jobs.' });
  }
});

/**
 * GET /api/jobs/summary (SENIOR only — participant-scoped analytics)
 */
router.get('/summary', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const rows = await prisma.jobRecord.findMany({
      where: participantWhere(auth.factoryId),
      include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { createdAt: 'desc' },
    });

    const jobs = rows.map((r) => serializeJob(r, auth.factoryId));
    const aggregates = computeAggregates(jobs);
    const count = aggregates.totalJobs;
    const hours = aggregates.totalBookedHours;

    const weekMap: Record<string, {
      jobsCount: number;
      bookedHours: number;
      energyKwh: number;
      energyCostInr: number;
      co2Kg: number;
      costSavedInr: number;
    }> = {};

    for (const j of jobs.filter((item) => item.status !== 'Cancelled')) {
      const w = j.week_label || `Week ${getIsoWeekNumber(new Date(j.created_at))}`;
      if (!weekMap[w]) {
        weekMap[w] = { jobsCount: 0, bookedHours: 0, energyKwh: 0, energyCostInr: 0, co2Kg: 0, costSavedInr: 0 };
      }
      weekMap[w].jobsCount += 1;
      weekMap[w].bookedHours += j.booked_hours;
      weekMap[w].energyKwh += j.energy_kwh;
      weekMap[w].energyCostInr += j.energy_cost;
      weekMap[w].co2Kg += j.co2_kg;
      weekMap[w].costSavedInr += j.cost_saved_inr || 0;
    }

    const weeklyTrend = Object.keys(weekMap)
      .sort()
      .map((week) => ({
        week,
        jobsCount: weekMap[week].jobsCount,
        bookedHours: Number(weekMap[week].bookedHours.toFixed(1)),
        energyKwh: Number(weekMap[week].energyKwh.toFixed(1)),
        energyCostInr: Number(weekMap[week].energyCostInr.toFixed(0)),
        co2Kg: Number(weekMap[week].co2Kg.toFixed(1)),
        costSavedInr: Number(weekMap[week].costSavedInr.toFixed(0)),
      }));

    return res.json({
      success: true,
      summary: {
        totals: aggregates,
        averages: {
          avgKwhPerJob: count > 0 ? Number((aggregates.totalEnergyKwh / count).toFixed(1)) : 0,
          avgCostPerJob: count > 0 ? Number((aggregates.totalCostInr / count).toFixed(0)) : 0,
          avgCo2PerJob: count > 0 ? Number((aggregates.totalCo2Kg / count).toFixed(1)) : 0,
          avgKwhPerHour: hours > 0 ? Number((aggregates.totalEnergyKwh / hours).toFixed(2)) : 0,
        },
        weeklyTrend,
        recentJobs: jobs.slice(0, 10),
      },
    });
  } catch (err: any) {
    console.error('[Jobs] summary error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch jobs summary.' });
  }
});

/**
 * GET /api/jobs/:id (SENIOR participant only)
 */
router.get('/:id', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const row = await prisma.jobRecord.findFirst({
      where: {
        id: req.params.id as string,
        ...participantWhere(auth.factoryId),
      },
      include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!row) return res.status(404).json({ error: 'Job record not found.' });
    return res.json({ job: serializeJob(row, auth.factoryId) });
  } catch (err: any) {
    console.error('[Jobs] get error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch job.' });
  }
});

/**
 * POST /api/jobs (SENIOR only)
 * Creates a JobRecord + SimulatedPaymentRecord (+ MarketplaceBooking if linked to a MachineListing).
 * Rejects booking unpublished listings of other factories or linking procedures of other factories.
 */
router.post('/', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const {
      machine_id,
      machine_type,
      booked_hours,
      kwh_per_hour,
      tariff_per_kwh,
      machine_hour_rate,
      availability_id,
      slot_id,
      procedure_id,
      procedure_task,
      efficiency_savings_pct,
      week_label,
      customer_name,
      source,
    } = req.body || {};

    if (!machine_id || !machine_type || booked_hours === undefined) {
      return res.status(400).json({ error: 'machine_id, machine_type, and booked_hours are required.' });
    }

    const hours = Number(booked_hours);
    const reqKwhPerHr = Number(kwh_per_hour ?? 0);
    const reqHourRate = Number(machine_hour_rate ?? 0);
    if (!Number.isFinite(hours) || hours <= 0 || !Number.isFinite(reqKwhPerHr) || reqKwhPerHr < 0 || !Number.isFinite(reqHourRate) || reqHourRate < 0) {
      return res.status(400).json({ error: 'Invalid numeric job parameters.' });
    }

    const tariff =
      tariff_per_kwh !== undefined && Number.isFinite(Number(tariff_per_kwh)) && Number(tariff_per_kwh) >= 0
        ? Number(tariff_per_kwh)
        : INDUSTRIAL_CONSTANTS.DEFAULT_INDUSTRIAL_TARIFF_INR_PER_KWH;

    // Resolve machine listing if machine_id points to a real MachineListing
    const listing = await prisma.machineListing.findUnique({
      where: { id: String(machine_id) },
      select: { id: true, factoryId: true, isPublished: true, status: true, hourlyRateInr: true, powerRatingKw: true },
    });

    if (listing && listing.factoryId !== auth.factoryId && !listing.isPublished) {
      return res.status(403).json({ error: 'Forbidden: this machine listing is not published for cross-factory booking.' });
    }
    if (listing && listing.status === 'booked') {
      return res.status(409).json({ error: 'This machine listing is currently marked booked and unavailable.' });
    }

    const requestedSlotId = typeof (availability_id || slot_id) === 'string' && String(availability_id || slot_id).trim()
      ? String(availability_id || slot_id).trim()
      : null;

    // Enforce host listing rate on cross-factory bookings so requester cannot tamper with pricing
    const isCrossFactory = Boolean(listing && listing.factoryId !== auth.factoryId);
    const hourRate = isCrossFactory && listing ? listing.hourlyRateInr : (reqHourRate > 0 ? reqHourRate : (listing?.hourlyRateInr || 0));
    const kwhPerHr = isCrossFactory && listing ? listing.powerRatingKw : (reqKwhPerHr > 0 ? reqKwhPerHr : (listing?.powerRatingKw || 0));

    // Verify linked procedure belongs to requester factory and is verified
    let verifiedProcedureTask: string | null = typeof procedure_task === 'string' ? procedure_task : null;
    let verifiedProcedureId: string | null = null;
    let verifiedSavingsPct: number | null =
      efficiency_savings_pct !== undefined && Number.isFinite(Number(efficiency_savings_pct)) && Number(efficiency_savings_pct) > 0
        ? Number(efficiency_savings_pct)
        : null;

    if (procedure_id && typeof procedure_id === 'string') {
      const proc = await prisma.procedure.findFirst({
        where: { id: procedure_id, factoryId: auth.factoryId, status: 'verified' },
        select: { id: true, task: true, efficiencySavingsPct: true },
      });
      if (!proc) {
        return res.status(404).json({ error: 'Linked verified procedure not found in your factory.' });
      }
      verifiedProcedureId = proc.id;
      verifiedProcedureTask = proc.task;
      if (verifiedSavingsPct === null && proc.efficiencySavingsPct !== null) {
        verifiedSavingsPct = proc.efficiencySavingsPct;
      }
    }

    const energyKwh = Number((hours * kwhPerHr).toFixed(2));
    const energyCost = Number((energyKwh * tariff).toFixed(2));
    const machineCost = Number((hours * hourRate).toFixed(2));
    const totalCost = Number((machineCost + energyCost).toFixed(2));
    const co2Kg = Number((energyKwh * INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH).toFixed(2));
    const kwhSaved = verifiedSavingsPct ? Number((energyKwh * (verifiedSavingsPct / 100)).toFixed(2)) : null;
    const costSavedInr = kwhSaved !== null ? Number((kwhSaved * tariff).toFixed(2)) : null;
    const nowIso = new Date().toISOString();
    const hostFactoryId = listing ? listing.factoryId : auth.factoryId;

    const created = await prisma.$transaction(async (tx) => {
      let bookingId: string | null = null;
      let reservedSlotLabel: string | null = null;
      if (listing) {
        if (requestedSlotId) {
          const slot = await tx.machineAvailability.findFirst({
            where: { id: requestedSlotId, machineId: listing.id },
          });
          if (!slot) {
            const err: any = new Error('Selected availability slot was not found for this machine.');
            err.statusCode = 404;
            throw err;
          }
          // Atomic reservation guard against concurrent overlapping bookings
          const reserved = await tx.machineAvailability.updateMany({
            where: { id: slot.id, isBooked: false },
            data: { isBooked: true },
          });
          if (reserved.count === 0) {
            const err: any = new Error('Selected availability slot is already booked.');
            err.statusCode = 409;
            throw err;
          }
          reservedSlotLabel = `${slot.slotStart.toISOString()} – ${slot.slotEnd.toISOString()}`;
        }

        const booking = await tx.marketplaceBooking.create({
          data: {
            machineId: listing.id,
            hostFactoryId: listing.factoryId,
            requesterFactoryId: auth.factoryId,
            requestedByUserId: auth.userId,
            bookedHours: hours,
            status: JobLifecycleStatus.Requested,
            notes: reservedSlotLabel ? `slot:${reservedSlotLabel}` : null,
          },
        });
        bookingId = booking.id;
      }

      const job = await tx.jobRecord.create({
        data: {
          factoryId: auth.factoryId,
          hostFactoryId,
          bookingId,
          machineListingId: listing ? listing.id : null,
          machineRef: String(machine_id),
          machineType: String(machine_type).trim(),
          bookedHours: hours,
          kwhPerHour: kwhPerHr,
          tariffPerKwh: tariff,
          energyKwh,
          energyCost,
          machineHourRate: hourRate,
          machineCost,
          totalCost,
          co2Kg,
          procedureId: verifiedProcedureId,
          procedureTask: verifiedProcedureTask,
          efficiencySavingsPct: verifiedSavingsPct,
          kwhSaved,
          costSavedInr,
          weekLabel: typeof week_label === 'string' && week_label.trim() ? week_label.trim() : `Week ${getIsoWeekNumber(new Date())}`,
          status: JobLifecycleStatus.Requested,
          statusHistoryJson: [
            {
              status: 'Requested',
              timestamp: nowIso,
              note: reservedSlotLabel ? `Booking requested for slot ${reservedSlotLabel}` : 'Job initialized in Requested status',
              ...(requestedSlotId ? { availability_id: requestedSlotId } : {}),
            },
          ],
          customerName: typeof customer_name === 'string' && customer_name.trim() ? customer_name.trim() : null,
          source: source === 'manual' ? 'manual' : 'booking',
          createdByUserId: auth.userId,
        },
      });

      await tx.simulatedPaymentRecord.create({
        data: {
          jobId: job.id,
          requesterFactoryId: auth.factoryId,
          hostFactoryId,
          amountInr: totalCost,
          status: PaymentStatus.unfunded,
          isSimulated: true,
        },
      });

      return tx.jobRecord.findUniqueOrThrow({
        where: { id: job.id },
        include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
    });

    await logFactoryEvent(auth.factoryId, 'booking_created', {
      job_id: created.id,
      machine_id: created.machineRef,
      machine_type: created.machineType,
      booked_hours: created.bookedHours,
      energy_kwh: created.energyKwh,
      total_cost: created.totalCost,
      co2_kg: created.co2Kg,
      host_factory_id: hostFactoryId,
    }, auth.userId);

    const allJobs = await prisma.jobRecord.findMany({
      where: participantWhere(auth.factoryId),
      include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });

    return res.status(201).json({
      message: 'Job record computed and saved to database.',
      job: serializeJob(created, auth.factoryId),
      aggregates: computeAggregates(allJobs.map((j) => serializeJob(j, auth.factoryId))),
    });
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.statusCode === 409) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[Jobs] create error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to create job record.' });
  }
});

/**
 * PATCH /api/jobs/:id/status (SENIOR participant only, strict state machine + host/requester authorization)
 */
router.patch('/:id/status', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const { status, note } = req.body as { status: ApiJobStatus; note?: string };
    if (!status || !(status in STATUS_TO_PRISMA)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${Object.keys(STATUS_TO_PRISMA).join(', ')}` });
    }

    const existing = await prisma.jobRecord.findFirst({
      where: { id: req.params.id as string, ...participantWhere(auth.factoryId) },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!existing) return res.status(404).json({ error: 'Job record not found.' });

    const currentStatus = PRISMA_TO_STATUS[existing.status as JobLifecycleStatus] || 'Requested';
    if (!ALLOWED_TRANSITIONS[currentStatus].includes(status)) {
      return res.status(409).json({
        error: `Invalid status transition from "${currentStatus}" to "${status}".`,
      });
    }

    const isCrossFactory = Boolean(existing.hostFactoryId && existing.hostFactoryId !== existing.factoryId);
    const isHost = existing.hostFactoryId === auth.factoryId;
    const isRequester = existing.factoryId === auth.factoryId;

    if (isCrossFactory) {
      if ((status === 'Accepted' || status === 'In Progress' || status === 'Completed') && !isHost) {
        return res.status(403).json({
          error: `Forbidden: only the host factory can transition a booking to "${status}".`,
        });
      }
      if (status === 'Payment Released' && !isRequester) {
        return res.status(403).json({
          error: 'Forbidden: only the requester factory can release payment.',
        });
      }
    }

    if (status === 'Payment Released') {
      const payment = existing.payments[0];
      if (!payment || payment.status !== PaymentStatus.held) {
        return res.status(409).json({
          error: 'Simulated escrow must be funded (held) before transitioning to Payment Released.',
        });
      }
    }

    const nextPrismaStatus = STATUS_TO_PRISMA[status];
    const history = Array.isArray(existing.statusHistoryJson) ? [...(existing.statusHistoryJson as any[])] : [];
    history.push({
      status,
      timestamp: new Date().toISOString(),
      note: (typeof note === 'string' && note.trim()) || `Transitioned to ${status}`,
    });

    const linkedAvailabilityId = getLinkedAvailabilityId(existing.statusHistoryJson);

    const updated = await prisma.$transaction(async (tx) => {
      const job = await tx.jobRecord.update({
        where: { id: existing.id },
        data: { status: nextPrismaStatus, statusHistoryJson: history },
        include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
      if (existing.bookingId) {
        await tx.marketplaceBooking.update({
          where: { id: existing.bookingId },
          data: { status: nextPrismaStatus },
        });
      }
      if (status === 'Cancelled' && linkedAvailabilityId) {
        await tx.machineAvailability.updateMany({
          where: { id: linkedAvailabilityId },
          data: { isBooked: false },
        });
      }
      if (status === 'Payment Released' && existing.payments[0]) {
        await tx.simulatedPaymentRecord.update({
          where: { id: existing.payments[0].id },
          data: { status: PaymentStatus.released, releasedAt: new Date() },
        });
      }
      return tx.jobRecord.findUniqueOrThrow({
        where: { id: job.id },
        include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
    });

    await logFactoryEvent(auth.factoryId, 'job_status_changed', {
      job_id: updated.id,
      from_status: currentStatus,
      status,
    }, auth.userId);

    return res.json({
      success: true,
      message: `Job transitioned to ${status}.`,
      job: serializeJob(updated, auth.factoryId),
    });
  } catch (err: any) {
    console.error('[Jobs] status update error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to update job status.' });
  }
});

/**
 * POST /api/jobs/:id/escrow/pay (Requester SENIOR only — simulated payment record)
 */
router.post('/:id/escrow/pay', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const upiVpa = typeof req.body?.upi_vpa === 'string' ? req.body.upi_vpa.trim() : '';
    if (!upiVpa || !upiVpa.includes('@')) {
      return res.status(400).json({ error: 'A valid simulated UPI VPA (e.g. company@upi) is required.' });
    }

    const existing = await prisma.jobRecord.findFirst({
      where: { id: req.params.id as string, factoryId: auth.factoryId },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!existing) return res.status(404).json({ error: 'Job record not found for your factory.' });
    if (existing.status === JobLifecycleStatus.Cancelled || existing.status === JobLifecycleStatus.PaymentReleased) {
      return res.status(409).json({ error: 'Cannot fund escrow for a cancelled or finalized job.' });
    }
    if (existing.payments[0] && existing.payments[0].status !== PaymentStatus.unfunded) {
      return res.status(409).json({ error: 'Simulated escrow is already funded or released.' });
    }

    const history = Array.isArray(existing.statusHistoryJson) ? [...(existing.statusHistoryJson as any[])] : [];
    const isCrossFactory = Boolean(existing.hostFactoryId && existing.hostFactoryId !== existing.factoryId);
    // Keep cross-factory bookings Requested until host explicitly accepts
    const nextStatus =
      !isCrossFactory && existing.status === JobLifecycleStatus.Requested
        ? JobLifecycleStatus.Accepted
        : existing.status;

    history.push({
      status: PRISMA_TO_STATUS[nextStatus as JobLifecycleStatus] || 'Requested',
      timestamp: new Date().toISOString(),
      note: nextStatus === JobLifecycleStatus.Accepted && existing.status === JobLifecycleStatus.Requested
        ? 'Simulated escrow funded. Internal job accepted.'
        : 'Simulated escrow funded (awaiting host acceptance or completion).',
    });

    const updated = await prisma.$transaction(async (tx) => {
      if (existing.payments[0]) {
        await tx.simulatedPaymentRecord.update({
          where: { id: existing.payments[0].id },
          data: { status: PaymentStatus.held, upiVpa, fundedAt: new Date(), isSimulated: true },
        });
      } else {
        await tx.simulatedPaymentRecord.create({
          data: {
            jobId: existing.id,
            requesterFactoryId: auth.factoryId,
            hostFactoryId: existing.hostFactoryId,
            amountInr: existing.totalCost,
            status: PaymentStatus.held,
            upiVpa,
            fundedAt: new Date(),
            isSimulated: true,
          },
        });
      }

      if (existing.bookingId && nextStatus !== existing.status) {
        await tx.marketplaceBooking.update({
          where: { id: existing.bookingId },
          data: { status: nextStatus },
        });
      }

      return tx.jobRecord.update({
        where: { id: existing.id },
        data: { status: nextStatus, statusHistoryJson: history },
        include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
    });

    await logFactoryEvent(auth.factoryId, 'escrow_funded', {
      job_id: updated.id,
      amount_inr: updated.totalCost,
      is_simulated: true,
    }, auth.userId);

    return res.json({
      success: true,
      message: 'Simulated UPI payment recorded. Funds marked as held in escrow (no real money transferred).',
      job: serializeJob(updated, auth.factoryId),
    });
  } catch (err: any) {
    console.error('[Jobs] escrow pay error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to process simulated escrow payment.' });
  }
});

/**
 * POST /api/jobs/:id/escrow/release (Requester SENIOR only, Completed jobs only)
 */
router.post('/:id/escrow/release', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const existing = await prisma.jobRecord.findFirst({
      where: { id: req.params.id as string, factoryId: auth.factoryId },
      include: { payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!existing) return res.status(404).json({ error: 'Job record not found for your factory.' });
    if (existing.status !== JobLifecycleStatus.Completed) {
      return res.status(409).json({ error: 'Job must be marked Completed before releasing simulated escrow.' });
    }
    if (!existing.payments[0] || existing.payments[0].status !== PaymentStatus.held) {
      return res.status(400).json({ error: 'Escrow must be funded (held) before release.' });
    }

    const history = Array.isArray(existing.statusHistoryJson) ? [...(existing.statusHistoryJson as any[])] : [];
    history.push({
      status: 'Payment Released',
      timestamp: new Date().toISOString(),
      note: 'Simulated escrow released to host factory.',
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.simulatedPaymentRecord.update({
        where: { id: existing.payments[0].id },
        data: { status: PaymentStatus.released, releasedAt: new Date() },
      });
      if (existing.bookingId) {
        await tx.marketplaceBooking.update({
          where: { id: existing.bookingId },
          data: { status: JobLifecycleStatus.PaymentReleased },
        });
      }
      return tx.jobRecord.update({
        where: { id: existing.id },
        data: { status: JobLifecycleStatus.PaymentReleased, statusHistoryJson: history },
        include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
      });
    });

    await logFactoryEvent(auth.factoryId, 'escrow_released', {
      job_id: updated.id,
      amount_inr: updated.totalCost,
      is_simulated: true,
    }, auth.userId);

    return res.json({
      success: true,
      message: 'Simulated escrow marked released.',
      job: serializeJob(updated, auth.factoryId),
    });
  } catch (err: any) {
    console.error('[Jobs] escrow release error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to release simulated escrow.' });
  }
});

/**
 * POST /api/jobs/:id/review (Requester SENIOR only)
 */
router.post('/:id/review', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const existing = await prisma.jobRecord.findFirst({
      where: { id: req.params.id as string, factoryId: auth.factoryId },
    });
    if (!existing) return res.status(404).json({ error: 'Job record not found for your factory.' });
    if (
      existing.status !== JobLifecycleStatus.Completed &&
      existing.status !== JobLifecycleStatus.PaymentReleased
    ) {
      return res.status(409).json({
        error: 'Reviews can only be submitted for Completed or Payment Released jobs.',
      });
    }

    const quality = Number(req.body?.quality);
    const timeliness = Number(req.body?.timeliness);
    const communication = Number(req.body?.communication);
    const validScore = (v: number) => Number.isInteger(v) && v >= 1 && v <= 5;
    if (!validScore(quality) || !validScore(timeliness) || !validScore(communication)) {
      return res.status(400).json({ error: 'quality, timeliness, and communication must be integers between 1 and 5.' });
    }
    const rating = Number(((quality + timeliness + communication) / 3).toFixed(1));

    await prisma.jobReview.upsert({
      where: { jobId: existing.id },
      update: {
        quality,
        timeliness,
        communication,
        rating,
        comment: typeof req.body?.comment === 'string' ? req.body.comment.trim() : '',
        reviewerName: typeof req.body?.reviewer_name === 'string' ? req.body.reviewer_name.trim() || null : null,
      },
      create: {
        jobId: existing.id,
        factoryId: auth.factoryId,
        hostFactoryId: existing.hostFactoryId,
        machineRef: existing.machineRef,
        reviewerUserId: auth.userId,
        reviewerName: typeof req.body?.reviewer_name === 'string' ? req.body.reviewer_name.trim() || null : null,
        quality,
        timeliness,
        communication,
        rating,
        comment: typeof req.body?.comment === 'string' ? req.body.comment.trim() : '',
      },
    });

    const refreshed = await prisma.jobRecord.findUniqueOrThrow({
      where: { id: existing.id },
      include: { review: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });

    await logFactoryEvent(auth.factoryId, 'review_submitted', {
      job_id: existing.id,
      machine_id: existing.machineRef,
      rating,
    }, auth.userId);

    return res.json({
      success: true,
      message: 'Rating and review saved.',
      job: serializeJob(refreshed, auth.factoryId),
    });
  } catch (err: any) {
    console.error('[Jobs] review error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to submit review.' });
  }
});

/**
 * POST /api/jobs/reset — permanently disabled in PostgreSQL mode
 */
router.post('/reset', (_req: Request, res: Response) => {
  return res.status(403).json({
    error: 'Destructive reset route is permanently disabled.',
  });
});

export default router;
