/**
 * SUVIDHA — Factory Profile & CBAM API Route
 *
 * Retrieves and updates the active SME factory profile,
 * and assesses EU CBAM (Carbon Border Adjustment Mechanism) regulatory exposure.
 */
import { Router } from 'express';
import { factoryProfileStore } from '../models/factoryProfile.js';
import { CBAM_CONFIG } from '../config/cbam.js';
const router = Router();
/**
 * GET /api/factory/profile
 * Get current factory profile metadata
 */
router.get('/profile', (req, res) => {
    try {
        const profile = factoryProfileStore.getProfile();
        return res.json({ profile });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch factory profile' });
    }
});
/**
 * PUT /api/factory/profile
 * Update factory profile metadata
 */
router.put('/profile', (req, res) => {
    try {
        const updates = req.body;
        const updated = factoryProfileStore.updateProfile(updates);
        return res.json({
            message: 'Factory profile updated successfully',
            profile: updated,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to update factory profile' });
    }
});
/**
 * GET /api/factory/cbam
 * Assess EU CBAM regulatory exposure based on factory sector & export status
 */
router.get('/cbam', (req, res) => {
    try {
        const profile = factoryProfileStore.getProfile();
        // Check if sector matches any of the covered sectors
        const sectorMatch = CBAM_CONFIG.COVERED_SECTORS.some((s) => profile.sector.toLowerCase().includes(s.toLowerCase()) ||
            s.toLowerCase().includes(profile.sector.toLowerCase()));
        const isExposed = Boolean(profile.exports_to_eu && sectorMatch);
        return res.json({
            success: true,
            isExposed,
            status: isExposed ? 'possible' : 'exempt',
            badge: isExposed ? 'EU CBAM exposure: possible' : 'EU CBAM exposure: exempt',
            sector: profile.sector,
            exports_to_eu: profile.exports_to_eu,
            disclaimer: CBAM_CONFIG.DISCLAIMER,
            buyerRequirementsSummary: CBAM_CONFIG.BUYER_REQUIREMENTS_SUMMARY,
            dataBuyersWillRequest: CBAM_CONFIG.DATA_BUYERS_WILL_REQUEST,
            checklist: CBAM_CONFIG.SUVIDHA_CAPTURE_CHECKLIST,
            coveredSectors: CBAM_CONFIG.COVERED_SECTORS,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to evaluate CBAM status' });
    }
});
export default router;
