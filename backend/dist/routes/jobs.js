/**
 * SUVIDHA — Job Records & Marketplace Trust Layer API Route
 *
 * Manages production job records, computing derived energy (kWh),
 * costs, emissions, quote estimations, simulated escrow flows,
 * status timeline progression, and ratings/reviews.
 */
import { Router } from 'express';
import { jobRecordStore } from '../models/jobRecord.js';
import { INDUSTRIAL_CONSTANTS } from '../config/constants.js';
import { logEvent } from '../services/eventLog.js';
const router = Router();
/**
 * GET /api/jobs
 * Retrieve all registered job records and shared aggregate calculations
 */
router.get('/', (req, res) => {
    try {
        const jobs = jobRecordStore.getAllJobs();
        const aggregates = jobRecordStore.getAggregates();
        return res.json({
            totalJobs: jobs.length,
            aggregates,
            jobs,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch jobs' });
    }
});
/**
 * GET /api/jobs/summary
 * Retrieve comprehensive job costing & energy analytics summary
 */
router.get('/summary', (req, res) => {
    try {
        const summary = jobRecordStore.getSummary();
        return res.json({
            success: true,
            summary,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch jobs summary' });
    }
});
/**
 * GET /api/jobs/rates
 * Retrieve default machine energy (kWh/hr) and machine hour rates (INR/hr)
 */
router.get('/rates', (req, res) => {
    try {
        return res.json({
            success: true,
            rates: INDUSTRIAL_CONSTANTS.DEFAULT_MACHINE_RATES,
            defaultTariff: INDUSTRIAL_CONSTANTS.DEFAULT_INDUSTRIAL_TARIFF_INR_PER_KWH,
            gridEmissionFactor: INDUSTRIAL_CONSTANTS.GRID_EMISSION_FACTOR_KG_PER_KWH,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch machine rates' });
    }
});
/**
 * POST /api/jobs/quote
 * Generate instant quote estimate with material rate & urgency multiplier
 */
router.post('/quote', (req, res) => {
    try {
        const quoteReq = req.body;
        if (!quoteReq.machine_type || !quoteReq.booked_hours) {
            return res.status(400).json({ error: 'machine_type and booked_hours are required' });
        }
        const quote = jobRecordStore.estimateQuote(quoteReq);
        return res.json({
            success: true,
            quote,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to estimate quote' });
    }
});
/**
 * GET /api/jobs/trust/:machineId
 * Return trust statistics, reviews, and on-time performance for a machine
 */
router.get('/trust/:machineId', (req, res) => {
    try {
        const stats = jobRecordStore.getMachineTrustStats(req.params.machineId);
        return res.json({
            success: true,
            trustStats: stats,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch machine trust stats' });
    }
});
/**
 * GET /api/jobs/:id
 * Retrieve a specific job record
 */
router.get('/:id', (req, res) => {
    try {
        const job = jobRecordStore.getJobById(req.params.id);
        if (!job) {
            return res.status(404).json({ error: 'Job record not found' });
        }
        return res.json({ job });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch job' });
    }
});
/**
 * POST /api/jobs
 * Create and compute a new job record
 */
router.post('/', (req, res) => {
    try {
        const input = req.body;
        if (!input.machine_id || !input.machine_type || input.booked_hours === undefined) {
            return res.status(400).json({
                error: 'machine_id, machine_type, and booked_hours are required.',
            });
        }
        const job = jobRecordStore.addJob(input);
        logEvent('booking_created', {
            job_id: job.id,
            machine_id: job.machine_id,
            machine_type: job.machine_type,
            booked_hours: job.booked_hours,
            energy_kwh: job.energy_kwh,
            total_cost: job.total_cost,
            co2_kg: job.co2_kg,
            kwh_saved: job.kwh_saved,
            cost_saved_inr: job.cost_saved_inr,
            procedure_id: job.procedure_id,
            status: job.status,
            source: job.source,
        });
        return res.status(201).json({
            message: 'Job record computed and saved successfully',
            job,
            aggregates: jobRecordStore.getAggregates(),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to create job record' });
    }
});
/**
 * PATCH /api/jobs/:id/status
 * Transition job status along the 5-stage timeline
 */
router.patch('/:id/status', (req, res) => {
    try {
        const { status, note } = req.body;
        const validStatuses = ['Requested', 'Accepted', 'In Progress', 'Completed', 'Payment Released'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
        }
        const updated = jobRecordStore.updateJobStatus(req.params.id, status, note);
        if (!updated) {
            return res.status(404).json({ error: 'Job record not found' });
        }
        logEvent('job_status_changed', {
            job_id: updated.id,
            machine_id: updated.machine_id,
            status: updated.status,
            note,
            timestamp: new Date().toISOString(),
        });
        return res.json({
            success: true,
            message: `Job transitioned to ${status}`,
            job: updated,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to update job status' });
    }
});
/**
 * POST /api/jobs/:id/escrow/pay
 * Fund escrow via simulated UPI payment
 */
router.post('/:id/escrow/pay', (req, res) => {
    try {
        const { upi_vpa } = req.body || {};
        const updated = jobRecordStore.fundEscrow(req.params.id, upi_vpa || 'demo.msme@oksbi');
        if (!updated) {
            return res.status(404).json({ error: 'Job record not found' });
        }
        logEvent('escrow_funded', {
            job_id: updated.id,
            amount_inr: updated.escrow.amount_inr,
            upi_vpa: updated.escrow.upi_vpa,
            status: updated.status,
        });
        return res.json({
            success: true,
            message: 'Simulated UPI payment successful. Funds safely held in escrow.',
            job: updated,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to process escrow payment' });
    }
});
/**
 * POST /api/jobs/:id/escrow/release
 * Release held escrow funds to host factory
 */
router.post('/:id/escrow/release', (req, res) => {
    try {
        const updated = jobRecordStore.releaseEscrow(req.params.id);
        if (!updated) {
            return res.status(404).json({ error: 'Job record not found' });
        }
        logEvent('escrow_released', {
            job_id: updated.id,
            amount_inr: updated.escrow.amount_inr,
            status: updated.status,
        });
        return res.json({
            success: true,
            message: 'Escrow released to host factory successfully.',
            job: updated,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to release escrow' });
    }
});
/**
 * POST /api/jobs/:id/review
 * Record a rating and review after job completion
 */
router.post('/:id/review', (req, res) => {
    try {
        const { quality, timeliness, communication, comment, reviewer_name } = req.body;
        const updated = jobRecordStore.addReview(req.params.id, {
            quality,
            timeliness,
            communication,
            comment,
            reviewer_name,
        });
        if (!updated) {
            return res.status(404).json({ error: 'Job record not found' });
        }
        logEvent('review_submitted', {
            job_id: updated.id,
            machine_id: updated.machine_id,
            rating: updated.review?.rating,
            comment: updated.review?.comment,
        });
        return res.json({
            success: true,
            message: 'Rating and review submitted successfully.',
            job: updated,
            trustStats: jobRecordStore.getMachineTrustStats(updated.machine_id),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to submit review' });
    }
});
/**
 * POST /api/jobs/reset
 * Clear all jobs to blank slate
 */
router.post('/reset', (req, res) => {
    jobRecordStore.clear();
    return res.json({
        success: true,
        message: 'All job records cleared successfully.',
        totalJobs: 0,
    });
});
export default router;
