/**
 * SUVIDHA — Backend Express Server
 * Port: 3001
 */
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { vectorStore } from './services/vectorStore.js';
import aiRouter from './routes/ai.js';
import guidesRouter from './routes/guides.js';
import eventsRouter from './routes/events.js';
import jobsRouter from './routes/jobs.js';
import factoryRouter from './routes/factory.js';
import evalRouter from './routes/eval.js';
import schemesRouter from './routes/schemes.js';
import soundAnomalyRouter from './routes/soundAnomaly.js';
import trainingRouter from './routes/training.js';
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 3001;
// Middleware
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-gemini-key']
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
// Request logging
app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        if (req.originalUrl.startsWith('/api')) {
            console.log(`[API] ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`);
        }
    });
    next();
});
// Health check endpoint
app.get('/api/health', (req, res) => {
    const stats = vectorStore.getStats();
    res.json({
        status: 'healthy',
        platform: 'SUVIDHA — SME Industrial Intelligence Platform',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        geminiKeyConfigured: !!process.env.GEMINI_API_KEY,
        geminiModel: 'gemini-3.6-flash',
        vectorStoreStats: stats,
    });
});
// Mount Routes
app.use('/api/ai', aiRouter);
app.use('/api/guides', guidesRouter);
app.use('/api/events', eventsRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/factory', factoryRouter);
app.use('/api/eval', evalRouter);
app.use('/api/schemes', schemesRouter);
app.use('/api/sound-anomaly', soundAnomalyRouter);
app.use('/api/training', trainingRouter);
app.use('/api/images', express.static(path.resolve(__dirname, 'data/images')));
// Global Error Handler
app.use((err, req, res, next) => {
    console.error('[Server Error]', err);
    res.status(err.status || 500).json({
        error: err.message || 'Internal Server Error',
        timestamp: new Date().toISOString()
    });
});
// Initialize Vector Store in clean zero-ghost-data state on startup
async function startServer() {
    try {
        vectorStore.clear();
        console.log(`⚡ [SUVIDHA] Vector Store initialized in clean zero-ghost-data state.`);
        console.log(`🛡️ [SUVIDHA] Guardrail safety threshold set to ${vectorStore.getThreshold() * 100}%.`);
        app.listen(PORT, () => {
            console.log(`🚀 [SUVIDHA Backend] Server running on http://localhost:${PORT}`);
            console.log(`   • Health check:   http://localhost:${PORT}/api/health`);
            console.log(`   • Guides API:     http://localhost:${PORT}/api/guides`);
            console.log(`   • AI RAG API:     http://localhost:${PORT}/api/ai/ask`);
            console.log(`   • Photo Diagnostic: http://localhost:${PORT}/api/ai/photo-troubleshoot`);
            console.log(`   • Events Log:     http://localhost:${PORT}/api/events`);
            console.log(`   • Job Records:    http://localhost:${PORT}/api/jobs`);
            console.log(`   • Factory Profile: http://localhost:${PORT}/api/factory/profile`);
            console.log(`   • Eval Benchmark: http://localhost:${PORT}/api/eval/run`);
        });
    }
    catch (error) {
        console.error('❌ Failed to initialize server:', error);
        process.exit(1);
    }
}
startServer();
