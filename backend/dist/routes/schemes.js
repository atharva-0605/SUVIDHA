/**
 * SUVIDHA — Scheme Finder API Route
 *
 * Exposes government & green energy scheme listings and rule-based
 * matchmaking tailored to the active SME factory profile.
 */
import { Router } from 'express';
import { schemeMatcherService } from '../services/schemeMatcher.js';
import { factoryProfileStore } from '../models/factoryProfile.js';
const router = Router();
/**
 * GET /api/schemes
 * Return all verified schemes
 */
router.get('/', (req, res) => {
    try {
        const schemes = schemeMatcherService.getAllSchemes();
        return res.json({
            success: true,
            total: schemes.length,
            schemes,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch schemes' });
    }
});
/**
 * POST /api/schemes/match
 * Match schemes against active factory profile and utility telemetry
 */
router.post('/match', async (req, res) => {
    try {
        const { profileOverride, energyData } = req.body || {};
        const baseProfile = factoryProfileStore.getProfile();
        const effectiveProfile = profileOverride ? { ...baseProfile, ...profileOverride } : baseProfile;
        const result = await schemeMatcherService.matchSchemes(effectiveProfile, energyData);
        return res.json({
            success: true,
            result,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to match schemes' });
    }
});
export default router;
