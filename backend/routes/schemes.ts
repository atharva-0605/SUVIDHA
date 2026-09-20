/**
 * SUVIDHA — Scheme Finder API Route
 * 
 * Exposes government & green energy scheme listings and rule-based
 * matchmaking tailored to the active SME factory profile.
 */

import { Router, Request, Response } from 'express';
import { schemeMatcherService } from '../services/schemeMatcher.js';
import { factoryProfileStore } from '../models/factoryProfile.js';

const router = Router();

/**
 * GET /api/schemes
 * Return all verified schemes
 */
router.get('/', (req: Request, res: Response) => {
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
 * POST /api/schemes/match
 * Match schemes against active factory profile and utility telemetry
 */
router.post('/match', async (req: Request, res: Response) => {
  try {
    const { profileOverride, energyData } = req.body || {};
    const baseProfile = factoryProfileStore.getProfile();
    const effectiveProfile = profileOverride ? { ...baseProfile, ...profileOverride } : baseProfile;

    const result = await schemeMatcherService.matchSchemes(effectiveProfile, energyData);
    return res.json({
      success: true,
      result,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to match schemes' });
  }
});

export default router;
