/**
 * SUVIDHA — Authenticated Factory Profile & CBAM API Route (PostgreSQL-backed)
 *
 * Scoped strictly to req.auth.factoryId. Client-supplied factory IDs are rejected.
 * UDYAM validation checks format only and never claims government verification.
 */

import { Router, Request, Response } from 'express';
import { FactoryRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { CBAM_CONFIG, evaluateIndicativeCbamExposure } from '../config/cbam.js';
import { authenticate, requireRole, enforceFactoryScope } from '../middleware/auth.js';
import { updateFactoryProfileSchema, isValidUdyamFormat } from '../utils/validation.js';

const router = Router();

// Deny-by-default: require authentication & factory scope on all factory routes
router.use(authenticate, enforceFactoryScope);

function toProfileDto(factory: {
  id: string;
  name: string;
  industry: string;
  location: string;
  state: string | null;
  employeeCount: number | null;
  turnoverBand: string | null;
  exportsToEu: boolean;
  monthlyKwh: number | null;
  udyamNumber: string | null;
  udyamFormatValid: boolean;
  updatedAt: Date;
}) {
  return {
    id: factory.id,
    name: factory.name,
    industry: factory.industry,
    sector: factory.industry,
    location: factory.location,
    state: factory.state,
    employee_count: factory.employeeCount,
    annual_turnover_band: factory.turnoverBand,
    exports_to_eu: factory.exportsToEu,
    monthly_kwh: factory.monthlyKwh,
    udyam_number: factory.udyamNumber,
    udyam_format_valid: factory.udyamFormatValid,
    udyam_verification_status: factory.udyamNumber
      ? 'format_only_not_gov_verified'
      : 'not_provided',
    configured: true,
    updated_at: factory.updatedAt.toISOString(),
  };
}

/**
 * GET /api/factory/profile
 */
router.get('/profile', async (req: Request, res: Response) => {
  try {
    const factory = await prisma.factory.findUnique({ where: { id: req.auth!.factoryId } });
    if (!factory) {
      return res.status(404).json({ error: 'Factory not found.' });
    }
    return res.json({ profile: toProfileDto(factory) });
  } catch (err: any) {
    console.error('[Factory] get profile error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to fetch factory profile.' });
  }
});

/**
 * PUT /api/factory/profile (SENIOR only)
 */
router.put('/profile', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const parsed = updateFactoryProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed.',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const d = parsed.data;
    const data: Record<string, any> = {};
    if (d.name !== undefined) data.name = d.name;
    if (d.industry !== undefined) data.industry = d.industry;
    if (d.location !== undefined) data.location = d.location;
    if (d.state !== undefined) data.state = d.state;
    if (d.employeeCount !== undefined) data.employeeCount = d.employeeCount;
    if (d.turnoverBand !== undefined) data.turnoverBand = d.turnoverBand;
    if (d.exportsToEu !== undefined) data.exportsToEu = d.exportsToEu;
    if (d.monthlyKwh !== undefined) data.monthlyKwh = d.monthlyKwh;
    if (d.udyamNumber !== undefined) {
      const normalized = d.udyamNumber && d.udyamNumber.trim() !== '' ? d.udyamNumber.trim().toUpperCase() : null;
      data.udyamNumber = normalized;
      data.udyamFormatValid = isValidUdyamFormat(normalized);
    }

    const updated = await prisma.factory.update({
      where: { id: req.auth!.factoryId },
      data,
    });

    return res.json({
      message: 'Factory profile updated successfully.',
      profile: toProfileDto(updated),
    });
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return res.status(409).json({ error: 'UDYAM number is already registered to another factory.' });
    }
    console.error('[Factory] update profile error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to update factory profile.' });
  }
});

/**
 * GET /api/factory/cbam
 * Evaluates indicative EU CBAM exposure strictly from authenticated factory DB record
 */
router.get('/cbam', async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const [factory, confirmedBillCount, utilityMetricCount, activeJobCount] = await Promise.all([
      prisma.factory.findUnique({ where: { id: auth.factoryId } }),
      prisma.electricityBillRecord.count({ where: { factoryId: auth.factoryId, confirmed: true } }),
      prisma.utilityMetric.count({ where: { factoryId: auth.factoryId } }),
      prisma.jobRecord.count({
        where: {
          OR: [{ factoryId: auth.factoryId }, { hostFactoryId: auth.factoryId }],
          status: { not: 'Cancelled' },
        },
      }),
    ]);
    if (!factory) {
      return res.status(404).json({ error: 'Factory not found.' });
    }

    const evaluation = evaluateIndicativeCbamExposure(factory.industry, factory.exportsToEu);
    const hasBills = confirmedBillCount > 0;
    const hasJobs = activeJobCount > 0;
    const hasScope2 = utilityMetricCount > 0 || activeJobCount > 0;

    const recordAvailability: Record<string, boolean> = {
      kwh_tracking: hasJobs,
      scope2_emissions: hasScope2,
      utility_ocr: hasBills,
      traceable_audit: hasJobs,
      precursor_scope1: false,
    };

    const checklist = CBAM_CONFIG.SUVIDHA_CAPTURE_CHECKLIST.map((item) => {
      const recordAvailable = Boolean(item.capabilityImplemented && recordAvailability[item.id]);
      return {
        ...item,
        recordAvailable,
        captured: recordAvailable,
      };
    });

    return res.json({
      success: true,
      configured: true,
      isExposed: evaluation.isExposed,
      status: evaluation.status,
      badge: evaluation.badge,
      sector: factory.industry,
      exports_to_eu: factory.exportsToEu,
      disclaimer: CBAM_CONFIG.DISCLAIMER,
      buyerRequirementsSummary: CBAM_CONFIG.BUYER_REQUIREMENTS_SUMMARY,
      dataBuyersWillRequest: CBAM_CONFIG.DATA_BUYERS_WILL_REQUEST,
      checklist,
      coveredSectors: CBAM_CONFIG.COVERED_SECTORS,
    });
  } catch (err: any) {
    console.error('[Factory] cbam error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to evaluate CBAM status.' });
  }
});

export default router;
