/**
 * SUVIDHA — Sustainability Bills, Utility Metrics & Assessments API (PostgreSQL)
 *
 * Confidential utility spend/bill telemetry is restricted to SENIOR role and
 * strictly scoped to req.auth.factoryId. Zero fabricated bills or ESG scores.
 */

import { Router, Request, Response } from 'express';
import multer from 'multer';
import { FactoryRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRole, enforceFactoryScope } from '../middleware/auth.js';
import { INDUSTRIAL_CONSTANTS } from '../config/constants.js';
import { evaluateIndicativeCbamExposure } from '../config/cbam.js';
import { geminiService } from '../services/gemini.js';
import { logFactoryEvent } from '../services/pgEventLog.js';

const router = Router();
router.use(authenticate, enforceFactoryScope, requireRole(FactoryRole.SENIOR));

const ALLOWED_BILL_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const billUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function buildRuleBasedRecommendations(latestMetric: any | null, latestBill: any | null): Array<{
  id: string;
  category: 'power_factor' | 'demand' | 'tariff' | 'data_completeness';
  title: string;
  basis: string;
  action: string;
}> {
  if (!latestMetric) return [];
  const recs: Array<{
    id: string;
    category: 'power_factor' | 'demand' | 'tariff' | 'data_completeness';
    title: string;
    basis: string;
    action: string;
  }> = [];

  if (latestMetric.powerFactor !== null && latestMetric.powerFactor !== undefined) {
    if (latestMetric.powerFactor < 0.95) {
      recs.push({
        id: 'pf-low',
        category: 'power_factor',
        title: 'Power Factor Improvement Review',
        basis: `Measured PF is ${latestMetric.powerFactor} on confirmed bill ${latestMetric.periodLabel}${latestBill?.pfPenaltyInr ? ` (PF penalty ₹${latestBill.pfPenaltyInr})` : ''}.`,
        action: 'Inspect APFC / capacitor bank health with an electrical auditor to evaluate moving power factor closer to unity.',
      });
    } else {
      recs.push({
        id: 'pf-healthy',
        category: 'power_factor',
        title: 'Power Factor Within Target Band',
        basis: `Measured PF is ${latestMetric.powerFactor} on confirmed bill ${latestMetric.periodLabel}.`,
        action: 'Maintain scheduled capacitor bank inspection to avoid lagging PF penalties.',
      });
    }
  } else {
    recs.push({
      id: 'pf-missing',
      category: 'data_completeness',
      title: 'Power Factor Not Recorded',
      basis: `Confirmed bill ${latestMetric.periodLabel} does not include power factor.`,
      action: 'Add the power factor value from your utility bill to unlock full ESG energy efficiency scoring.',
    });
  }

  if (latestMetric.peakDemandKva !== null && latestMetric.peakDemandKva !== undefined) {
    recs.push({
      id: 'demand-monitor',
      category: 'demand',
      title: 'Stagger High-Load Machine Starts',
      basis: `Recorded peak demand is ${latestMetric.peakDemandKva} kVA (${latestMetric.periodLabel}).`,
      action: 'Review load-curve peaks against your DISCOM contracted demand to avoid excess-demand charges.',
    });
  }

  if (latestMetric.effectiveTariffInr !== null && latestMetric.effectiveTariffInr !== undefined) {
    recs.push({
      id: 'tariff-tod',
      category: 'tariff',
      title: 'Evaluate Off-Peak / Time-of-Day Scheduling',
      basis: `Effective blended tariff calculated as ₹${latestMetric.effectiveTariffInr}/kWh (${latestMetric.periodLabel}).`,
      action: 'Verify your state DISCOM Time-of-Day rebate window before shifting batch runs to night shifts.',
    });
  }

  return recs;
}

function serializeBill(b: any) {
  return {
    id: b.id,
    billPeriod: b.billPeriod,
    discomName: b.discomName,
    consumerNumber: b.consumerNumber,
    connectedLoadKw: b.connectedLoadKw,
    billedDemandKva: b.billedDemandKva,
    totalKwh: b.totalKwh,
    powerFactor: b.powerFactor,
    pfPenaltyInr: b.pfPenaltyInr,
    totalAmountInr: b.totalAmountInr,
    source: b.source,
    confirmed: b.confirmed,
    createdAt: b.createdAt.toISOString(),
  };
}

/**
 * GET /api/sustainability/bills
 */
router.get('/bills', async (req: Request, res: Response) => {
  try {
    const bills = await prisma.electricityBillRecord.findMany({
      where: { factoryId: req.auth!.factoryId },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ success: true, total: bills.length, bills: bills.map(serializeBill) });
  } catch (err: any) {
    console.error('[Sustainability] list bills error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to load electricity bills.' });
  }
});

/**
 * POST /api/sustainability/bills/parse (SENIOR only — OCR preview, NEVER auto-persists)
 * Accepts multipart upload `bill` (image/PDF <= 10 MB) or JSON `{ file_base64, mime_type }`.
 */
router.post('/bills/parse', billUpload.single('bill'), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const customKey = (req.headers['x-gemini-key'] as string) || undefined;
    let buffer: Buffer | null = null;
    let mimeType = '';

    if (req.file) {
      buffer = req.file.buffer;
      mimeType = (req.file.mimetype || '').toLowerCase();
    } else if (req.body?.file_base64 && req.body?.mime_type) {
      mimeType = String(req.body.mime_type).toLowerCase();
      const raw = String(req.body.file_base64).replace(/^data:[^;]+;base64,/, '');
      buffer = Buffer.from(raw, 'base64');
    } else {
      return res.status(400).json({ error: 'Upload an electricity bill image or PDF in field "bill".' });
    }

    if (!ALLOWED_BILL_MIME_TYPES.has(mimeType)) {
      return res.status(415).json({
        error: `Unsupported file type "${mimeType}". Allowed: JPEG, PNG, WebP, or PDF.`,
      });
    }
    if (!buffer || buffer.length < 16) {
      return res.status(400).json({ error: 'Uploaded bill file is empty or corrupted.' });
    }
    if (buffer.length > 10 * 1024 * 1024) {
      return res.status(413).json({ error: 'Bill file exceeds the 10 MB upload limit.' });
    }

    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
    const extracted = await geminiService.extractElectricityBill(buffer.toString('base64'), normalizedMime, customKey);

    if (!extracted.isElectricityBill) {
      return res.status(422).json({
        error: 'The uploaded document does not appear to be an electricity bill. Please upload a valid DISCOM bill image or PDF.',
        legibilityNote: extracted.legibilityNote,
      });
    }

    // Check for potential duplicate against existing factory bills (warning only; not saved yet)
    let duplicateWarning: string | null = null;
    if (extracted.billPeriod) {
      const existing = await prisma.electricityBillRecord.findFirst({
        where: {
          factoryId: auth.factoryId,
          billPeriod: extracted.billPeriod,
          ...(extracted.consumerNumber ? { consumerNumber: extracted.consumerNumber } : {}),
        },
        select: { id: true, billPeriod: true, totalKwh: true, totalAmountInr: true },
      });
      if (existing) {
        duplicateWarning = `A bill for period ${existing.billPeriod} (${existing.totalKwh} kWh, ₹${existing.totalAmountInr}) already exists in your factory records.`;
      }
    }

    await logFactoryEvent(auth.factoryId, 'electricity_bill_ocr_parsed', {
      bill_period: extracted.billPeriod,
      missing_fields_count: extracted.missingFields.length,
      duplicate_detected: Boolean(duplicateWarning),
    }, auth.userId);

    return res.json({
      success: true,
      persisted: false,
      requiresSeniorReview: true,
      extracted,
      duplicateWarning,
    });
  } catch (err: any) {
    console.error('[Sustainability] bill parse error:', err?.message || 'unknown');
    const msg = err?.message || 'Electricity bill OCR parsing failed.';
    const status = msg.includes('quota') || msg.includes('429') ? 429 : 502;
    return res.status(status).json({ error: msg });
  }
});

/**
 * POST /api/sustainability/bills (manual entry or Senior-reviewed OCR; prevents duplicates)
 */
router.post('/bills', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const {
      billPeriod,
      discomName,
      consumerNumber,
      connectedLoadKw,
      billedDemandKva,
      totalKwh,
      powerFactor,
      pfPenaltyInr,
      totalAmountInr,
      confirmNow,
      source,
    } = req.body || {};

    if (!billPeriod || typeof billPeriod !== 'string' || !billPeriod.trim()) {
      return res.status(400).json({ error: 'billPeriod is required (e.g. "2026-11").' });
    }
    const cleanPeriod = billPeriod.trim();
    const cleanConsumer = typeof consumerNumber === 'string' && consumerNumber.trim() ? consumerNumber.trim() : null;
    const kwh = Number(totalKwh);
    const amount = Number(totalAmountInr);
    if (!Number.isFinite(kwh) || kwh <= 0 || !Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ error: 'totalKwh must be > 0 and totalAmountInr must be >= 0.' });
    }

    const pf = powerFactor !== undefined && powerFactor !== '' && powerFactor !== null ? Number(powerFactor) : null;
    if (pf !== null && (!Number.isFinite(pf) || pf <= 0 || pf > 1)) {
      return res.status(400).json({ error: 'powerFactor must be between 0.01 and 1.00.' });
    }

    // Prevent duplicate bill records for the same factory & period/consumer or identical reading
    const dup = await prisma.electricityBillRecord.findFirst({
      where: {
        factoryId: auth.factoryId,
        billPeriod: cleanPeriod,
        OR: [
          ...(cleanConsumer ? [{ consumerNumber: cleanConsumer }] : [{ consumerNumber: null }]),
          { totalKwh: kwh, totalAmountInr: amount },
        ],
      },
      select: { id: true, billPeriod: true },
    });
    if (dup) {
      return res.status(409).json({
        error: `Duplicate bill rejected: a record for period "${cleanPeriod}" already exists. Delete or review the existing bill first.`,
      });
    }

    const loadKw = connectedLoadKw !== undefined && connectedLoadKw !== '' && connectedLoadKw !== null ? Number(connectedLoadKw) : null;
    const demandKva = billedDemandKva !== undefined && billedDemandKva !== '' && billedDemandKva !== null ? Number(billedDemandKva) : null;
    const penalty = pfPenaltyInr !== undefined && pfPenaltyInr !== '' && pfPenaltyInr !== null ? Number(pfPenaltyInr) : null;
    const recordSource = source === 'ocr_reviewed' ? 'ocr_reviewed' : 'manual_entry';

    const result = await prisma.$transaction(async (tx) => {
      const bill = await tx.electricityBillRecord.create({
        data: {
          factoryId: auth.factoryId,
          uploadedByUserId: auth.userId,
          billPeriod: cleanPeriod,
          discomName: typeof discomName === 'string' && discomName.trim() ? discomName.trim() : null,
          consumerNumber: cleanConsumer,
          connectedLoadKw: loadKw !== null && Number.isFinite(loadKw) ? loadKw : null,
          billedDemandKva: demandKva !== null && Number.isFinite(demandKva) ? demandKva : null,
          totalKwh: kwh,
          powerFactor: pf,
          pfPenaltyInr: penalty !== null && Number.isFinite(penalty) ? penalty : null,
          totalAmountInr: amount,
          source: recordSource,
          confirmed: Boolean(confirmNow),
        },
      });

      let metric = null;
      if (confirmNow) {
        const effectiveTariff = Number((amount / kwh).toFixed(2));
        const scope2 = Number((kwh * INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH).toFixed(2));
        metric = await tx.utilityMetric.create({
          data: {
            factoryId: auth.factoryId,
            billId: bill.id,
            periodLabel: bill.billPeriod,
            kwhConsumed: kwh,
            peakDemandKva: bill.billedDemandKva,
            powerFactor: bill.powerFactor,
            effectiveTariffInr: effectiveTariff,
            scope2Co2Kg: scope2,
            confirmedByUserId: auth.userId,
          },
        });
        await tx.factory.update({
          where: { id: auth.factoryId },
          data: { monthlyKwh: kwh },
        });
      }

      return { bill, metric };
    });

    await logFactoryEvent(auth.factoryId, 'electricity_bill_recorded', {
      bill_id: result.bill.id,
      bill_period: result.bill.billPeriod,
      total_kwh: result.bill.totalKwh,
      confirmed: result.bill.confirmed,
    }, auth.userId);

    return res.status(201).json({
      success: true,
      bill: serializeBill(result.bill),
      metric: result.metric,
    });
  } catch (err: any) {
    console.error('[Sustainability] create bill error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to save electricity bill.' });
  }
});

/**
 * POST /api/sustainability/bills/:id/confirm
 */
router.post('/bills/:id/confirm', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const existing = await prisma.electricityBillRecord.findFirst({
      where: { id: req.params.id as string, factoryId: auth.factoryId },
    });
    if (!existing) return res.status(404).json({ error: 'Electricity bill not found.' });
    if (existing.confirmed) return res.status(409).json({ error: 'Bill is already confirmed.' });

    const effectiveTariff = Number((existing.totalAmountInr / existing.totalKwh).toFixed(2));
    const scope2 = Number((existing.totalKwh * INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH).toFixed(2));

    const result = await prisma.$transaction(async (tx) => {
      const bill = await tx.electricityBillRecord.update({
        where: { id: existing.id },
        data: { confirmed: true },
      });
      const metric = await tx.utilityMetric.create({
        data: {
          factoryId: auth.factoryId,
          billId: bill.id,
          periodLabel: bill.billPeriod,
          kwhConsumed: bill.totalKwh,
          peakDemandKva: bill.billedDemandKva,
          powerFactor: bill.powerFactor,
          effectiveTariffInr: effectiveTariff,
          scope2Co2Kg: scope2,
          confirmedByUserId: auth.userId,
        },
      });
      await tx.factory.update({
        where: { id: auth.factoryId },
        data: { monthlyKwh: bill.totalKwh },
      });
      return { bill, metric };
    });

    await logFactoryEvent(auth.factoryId, 'utility_metric_confirmed', {
      bill_id: result.bill.id,
      period_label: result.metric.periodLabel,
      kwh_consumed: result.metric.kwhConsumed,
    }, auth.userId);

    return res.json({ success: true, bill: serializeBill(result.bill), metric: result.metric });
  } catch (err: any) {
    console.error('[Sustainability] confirm bill error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to confirm electricity bill.' });
  }
});

/**
 * DELETE /api/sustainability/bills/:id
 */
router.delete('/bills/:id', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const existing = await prisma.electricityBillRecord.findFirst({
      where: { id: req.params.id as string, factoryId: auth.factoryId },
    });
    if (!existing) return res.status(404).json({ error: 'Electricity bill not found.' });
    await prisma.electricityBillRecord.delete({ where: { id: existing.id } });
    return res.json({ success: true, message: 'Electricity bill deleted.' });
  } catch (err: any) {
    console.error('[Sustainability] delete bill error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to delete electricity bill.' });
  }
});

/**
 * GET /api/sustainability/metrics
 */
router.get('/metrics', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const [metrics, latestAssessment, latestConfirmedBill, jobAgg] = await Promise.all([
      prisma.utilityMetric.findMany({
        where: { factoryId: auth.factoryId },
        orderBy: { confirmedAt: 'desc' },
        take: 12,
      }),
      prisma.sustainabilityAssessment.findFirst({
        where: { factoryId: auth.factoryId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.electricityBillRecord.findFirst({
        where: { factoryId: auth.factoryId, confirmed: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.jobRecord.aggregate({
        where: {
          OR: [{ factoryId: auth.factoryId }, { hostFactoryId: auth.factoryId }],
          status: { not: 'Cancelled' },
        },
        _sum: { energyKwh: true, co2Kg: true, bookedHours: true, costSavedInr: true },
        _count: { _all: true },
      }),
    ]);

    return res.json({
      success: true,
      latestMetric: metrics[0] || null,
      latestBill: latestConfirmedBill ? serializeBill(latestConfirmedBill) : null,
      metrics,
      latestAssessment: latestAssessment || null,
      recommendations: buildRuleBasedRecommendations(metrics[0] || null, latestConfirmedBill),
      jobTelemetry: {
        totalJobs: jobAgg._count._all,
        totalBookedHours: Number((jobAgg._sum.bookedHours || 0).toFixed(1)),
        totalEnergyKwh: Number((jobAgg._sum.energyKwh || 0).toFixed(2)),
        totalCo2Kg: Number((jobAgg._sum.co2Kg || 0).toFixed(2)),
        totalCostSavedInr: Number((jobAgg._sum.costSavedInr || 0).toFixed(2)),
      },
      gridEmissionFactor: INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH,
    });
  } catch (err: any) {
    console.error('[Sustainability] metrics error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to load utility metrics.' });
  }
});

/**
 * GET /api/sustainability/assessments
 */
router.get('/assessments', async (req: Request, res: Response) => {
  try {
    const rows = await prisma.sustainabilityAssessment.findMany({
      where: { factoryId: req.auth!.factoryId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return res.json({ success: true, total: rows.length, assessments: rows });
  } catch (err: any) {
    console.error('[Sustainability] list assessments error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to load sustainability assessments.' });
  }
});

/**
 * POST /api/sustainability/assessments
 * Persists a truthful snapshot derived strictly from real UtilityMetric + JobRecord rows.
 * Leaves scores null if required measured inputs are missing.
 */
router.post('/assessments', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const [factory, latestMetric, jobAgg] = await Promise.all([
      prisma.factory.findUnique({
        where: { id: auth.factoryId },
        select: { industry: true, exportsToEu: true },
      }),
      prisma.utilityMetric.findFirst({
        where: { factoryId: auth.factoryId },
        orderBy: { confirmedAt: 'desc' },
      }),
      prisma.jobRecord.aggregate({
        where: {
          OR: [{ factoryId: auth.factoryId }, { hostFactoryId: auth.factoryId }],
          status: { not: 'Cancelled' },
        },
        _sum: { energyKwh: true, co2Kg: true, bookedHours: true, costSavedInr: true },
        _count: { _all: true },
      }),
    ]);

    const totalJobKwh = Number((jobAgg._sum.energyKwh || 0).toFixed(2));
    const totalBillKwh = latestMetric ? latestMetric.kwhConsumed : null;
    const referenceKwh = totalBillKwh ?? (totalJobKwh > 0 ? totalJobKwh : null);
    const scope2MonthlyTons =
      referenceKwh !== null
        ? Number(((referenceKwh * INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH) / 1000).toFixed(2))
        : null;

    // Only compute composite ESG scores when we have real confirmed utility metrics with power factor
    let energyEfficiency: number | null = null;
    let machineUtilization: number | null = null;
    let wasteAndEmissions: number | null = null;
    let overallScore: number | null = null;

    if (latestMetric && latestMetric.powerFactor !== null) {
      energyEfficiency = Math.min(100, Math.max(0, Math.round(((latestMetric.powerFactor - 0.75) / 0.25) * 100)));
      if (jobAgg._count._all > 0 && latestMetric.kwhConsumed > 0) {
        machineUtilization = Math.min(100, Math.max(10, Math.round((totalJobKwh / latestMetric.kwhConsumed) * 100)));
        wasteAndEmissions = Math.min(100, Math.max(0, Math.round(100 - Math.min(60, (scope2MonthlyTons || 0)))));
        overallScore = Number((energyEfficiency * 0.4 + machineUtilization * 0.35 + wasteAndEmissions * 0.25).toFixed(1));
      }
    }

    const cbamStatus = evaluateIndicativeCbamExposure(factory?.industry, Boolean(factory?.exportsToEu)).status;
    const periodLabel =
      typeof req.body?.periodLabel === 'string' && req.body.periodLabel.trim()
        ? req.body.periodLabel.trim()
        : latestMetric?.periodLabel || new Date().toISOString().slice(0, 7);

    const created = await prisma.sustainabilityAssessment.create({
      data: {
        factoryId: auth.factoryId,
        createdByUserId: auth.userId,
        periodLabel,
        overallScore,
        energyEfficiency,
        machineUtilization,
        wasteAndEmissions,
        scope2MonthlyTons,
        totalJobKwh,
        totalBillKwh,
        estimatedSavingsInr:
          jobAgg._sum.costSavedInr && jobAgg._sum.costSavedInr > 0
            ? Number(jobAgg._sum.costSavedInr.toFixed(2))
            : null,
        cbamStatus,
        notes:
          typeof req.body?.notes === 'string' && req.body.notes.trim()
            ? req.body.notes.trim()
            : overallScore === null
            ? 'Partial snapshot: confirm a utility bill with power factor and log jobs for a full composite score.'
            : 'Computed from confirmed utility bill metrics and recorded job energy.',
      },
    });

    await logFactoryEvent(auth.factoryId, 'sustainability_assessment_created', {
      assessment_id: created.id,
      period_label: created.periodLabel,
      overall_score: created.overallScore,
    }, auth.userId);

    return res.status(201).json({ success: true, assessment: created });
  } catch (err: any) {
    console.error('[Sustainability] create assessment error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to save sustainability assessment.' });
  }
});

export default router;
