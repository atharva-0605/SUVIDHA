/**
 * SUVIDHA — Events API Route
 *
 * Internal endpoint to query the append-only operational event log.
 */
import { Router } from 'express';
import { eventLogStore, logEvent } from '../services/eventLog.js';
const router = Router();
/**
 * GET /api/events
 * Query system events with optional ?type= and ?limit= query params
 */
router.get('/', (req, res) => {
    try {
        const type = req.query.type;
        const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
        const events = eventLogStore.getEvents({ type, limit });
        return res.json({
            total: eventLogStore.getCount(),
            returned: events.length,
            filter: { type: type || 'all', limit },
            events,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch events' });
    }
});
/**
 * POST /api/events
 * Internal/client logging helper endpoint
 */
router.post('/', (req, res) => {
    try {
        const { type, payload, user_id } = req.body;
        if (!type) {
            return res.status(400).json({ error: 'Event type is required.' });
        }
        const event = logEvent(type, payload || {}, user_id || 'anonymous');
        return res.status(201).json({
            message: 'Event logged successfully',
            event,
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to log event' });
    }
});
export default router;
