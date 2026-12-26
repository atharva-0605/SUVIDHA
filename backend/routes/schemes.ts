/**
 * SUVIDHA — Scheme Finder API Route (PostgreSQL-backed)
 *
 * Reads the authenticated factory profile and latest confirmed utility metric
 * directly from PostgreSQL — zero in-memory factoryProfileStore fallback.
 */

import { Router, Request, Response } from 'express';
import { FactoryRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRole, enforceFactoryScope } from '../middleware/auth.js';
import { schemeMatcherService } from '../services/schemeMatcher.js';

const router = Router();
router.use(authenticate, enforceFactoryScope);

/**
 * GET /api/schemes — reference scheme catalog (authenticated)
 */
router.get('/', (_req: Request, res: Response) => {
  try {
    const schemes = schemeMatcherService.getAllSchemes();
    return res.json({
      success: true,
      total: schemes.length,
      schemes,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to fetch schemes' });
  }
});

/**
 * POST /api/schemes/match (SENIOR only — uses confidential factory & utility telemetry)
 */
router.post('/match', requireRole(FactoryRole.SENIOR), async (req: Request, res: Response) => {
  try {
    const auth = req.auth!;
    const [factory, latestMetric] = await Promise.all([
      prisma.factory.findUnique({ where: { id: auth.factoryId } }),
      prisma.utilityMetric.findFirst({
        where: { factoryId: auth.factoryId },
        orderBy: { confirmedAt: 'desc' },
      }),
    ]);

    if (!factory) {
      return res.status(404).json({ error: 'Factory profile not found.' });
    }

    const bodyEnergy = req.body?.energyData || {};
    const effectiveEnergy = {
      powerFactor:
        bodyEnergy.powerFactor !== undefined && Number.isFinite(Number(bodyEnergy.powerFactor))
          ? Number(bodyEnergy.powerFactor)
          : latestMetric?.powerFactor ?? undefined,
      monthlyKwh:
        bodyEnergy.monthlyKwh !== undefined && Number.isFinite(Number(bodyEnergy.monthlyKwh))
          ? Number(bodyEnergy.monthlyKwh)
          : latestMetric?.kwhConsumed ?? factory.monthlyKwh ?? undefined,
      billedDemandKva:
        bodyEnergy.billedDemandKva !== undefined && Number.isFinite(Number(bodyEnergy.billedDemandKva))
          ? Number(bodyEnergy.billedDemandKva)
          : latestMetric?.peakDemandKva ?? undefined,
      pfPenaltyInr:
        bodyEnergy.pfPenaltyInr !== undefined && Number.isFinite(Number(bodyEnergy.pfPenaltyInr))
          ? Number(bodyEnergy.pfPenaltyInr)
          : undefined,
    };

    const profile = {
      id: factory.id,
      configured: true,
      name: factory.name,
      sector: factory.industry,
      state: factory.state || '',
      employee_count: factory.employeeCount ?? 0,
      annual_turnover_band: factory.turnoverBand || '',
      exports_to_eu: factory.exportsToEu,
      udyam_number: factory.udyamNumber || '',
      monthly_kwh: effectiveEnergy.monthlyKwh,
      updated_at: factory.updatedAt.toISOString(),
    };

    const result = await schemeMatcherService.matchSchemes(profile, effectiveEnergy);
    return res.json({
      success: true,
      result,
      dataSource: latestMetric ? 'confirmed_utility_metric' : 'factory_profile_only',
    });
  } catch (error: any) {
    console.error('[Schemes] match error:', error?.message || 'unknown');
    return res.status(500).json({ error: 'Failed to match schemes.' });
  }
});

export default router;
