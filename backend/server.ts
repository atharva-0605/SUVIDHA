/**
 * SUVIDHA — Backend Express Server (Phase 2.3 — PostgreSQL + pgvector Persistent Modules)
 * Port: 3001
 *
 * Security & Authorization Policy:
 * - Deny-by-default: only /api/health and public /api/auth onboarding/login/refresh/logout routes are unauthenticated.
 * - All module routes derive identity, role, and factoryId strictly from verified JWT + active DB membership.
 * - Zero in-memory business state, zero demo seeding, zero cross-factory leakage.
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';

import { checkDatabaseHealth } from './lib/prisma.js';
import { getConfiguredGeminiModel, getConfiguredGeminiModels, getConfiguredEmbeddingModel } from './services/gemini.js';
import { getAllowedOrigins, CSRF_HEADER_NAME } from './utils/auth.js';
import authRouter from './routes/auth.js';
import factoryRouter from './routes/factory.js';
import guidesRouter from './routes/guides.js';
import aiRouter from './routes/ai.js';
import eventsRouter from './routes/events.js';
import jobsRouter from './routes/jobs.js';
import schemesRouter from './routes/schemes.js';
import soundAnomalyRouter from './routes/soundAnomaly.js';
import trainingRouter from './routes/training.js';
import sustainabilityRouter from './routes/sustainability.js';
import evalRouter from './routes/eval.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(cors({
  origin: getAllowedOrigins(),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', CSRF_HEADER_NAME, 'x-gemini-key'],
}));
app.use(cookieParser());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Request logging (never logs headers, cookies, tokens, or bodies)
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (req.originalUrl.startsWith('/api')) {
      console.log(`[API] ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`);
    }
  });
  next();
});

// Public Health Check (includes PostgreSQL status, zero credentials)
app.get('/api/health', async (_req: Request, res: Response) => {
  const db = await checkDatabaseHealth();
  const isHealthy = db.connected;
  return res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'healthy' : 'degraded',
    platform: 'SUVIDHA — SME Industrial Intelligence Platform',
    version: '2.0.0-phase4.2',
    timestamp: new Date().toISOString(),
    database: db,
    geminiKeyConfigured: !!process.env.GEMINI_API_KEY,
    geminiModel: getConfiguredGeminiModel(),
    geminiModels: getConfiguredGeminiModels(),
    embeddingModel: getConfiguredEmbeddingModel(),
    authConfigured: Boolean(process.env.JWT_ACCESS_SECRET && process.env.JWT_ACCESS_SECRET.trim().length >= 16),
  });
});

// Active Authenticated & Factory-Scoped PostgreSQL Routes
app.use('/api/auth', authRouter);
app.use('/api/factory', factoryRouter);
app.use('/api/guides', guidesRouter);
app.use('/api/ai', aiRouter);
app.use('/api/events', eventsRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/schemes', schemesRouter);
app.use('/api/sound-anomaly', soundAnomalyRouter);
app.use('/api/training', trainingRouter);
app.use('/api/sustainability', sustainabilityRouter);
app.use('/api/eval', evalRouter);

// Deny-by-default for all other /api paths
app.use('/api', (_req: Request, res: Response) => {
  return res.status(404).json({ error: 'API endpoint not found.' });
});

// Global Error Handler (never leak stack traces or secrets)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server Error]', err?.message || 'Internal Server Error');
  res.status(err?.status || 500).json({
    error: err?.status && err.status < 500 ? err.message : 'Internal Server Error',
    timestamp: new Date().toISOString(),
  });
});

async function startServer() {
  try {
    const db = await checkDatabaseHealth();
    if (db.connected) {
      console.log(`🗄️ [SUVIDHA] PostgreSQL connected (${db.latencyMs}ms).`);
    } else {
      console.warn(`⚠️ [SUVIDHA] PostgreSQL unavailable: ${db.error}`);
    }

    app.listen(PORT, () => {
      console.log(`🚀 [SUVIDHA Backend] Server running on http://localhost:${PORT}`);
      console.log(`   • Health check:   http://localhost:${PORT}/api/health`);
      console.log(`   • Auth & Factory: /api/auth, /api/factory`);
      console.log(`   • Modules:        /api/guides, /api/ai, /api/jobs, /api/sustainability, /api/schemes, /api/training, /api/sound-anomaly, /api/events, /api/eval`);
    });
  } catch (error) {
    console.error('❌ Failed to initialize server:', error);
    process.exit(1);
  }
}

startServer();
