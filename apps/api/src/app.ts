import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { parseResumeText } from '@job-agent/ai';
import { createUserSupabase, getAdminSupabase } from './config/supabase.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/error-handler.js';
import { createApplicationsRouter } from './routes/applications.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createDiscoveryRouter } from './routes/discovery.js';
import { createEmailApplyRouter } from './routes/email-apply.js';
import { createHealthRouter } from './routes/health.js';
import { createJobsRouter } from './routes/jobs.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPortalsRouter } from './routes/portals.js';
import { createPreferencesRouter } from './routes/preferences.js';
import { createProfileRouter } from './routes/profile.js';
import { createReportsRouter } from './routes/reports.js';
import { createResumesRouter } from './routes/resumes.js';
import { extractResumeText } from './services/text-extractor.js';
import type { AppDependencies } from './types/deps.js';

export function createDefaultDependencies(): AppDependencies {
  return {
    getAdminClient: getAdminSupabase,
    createUserClient: createUserSupabase,
    parseResume: (text: string) => parseResumeText(text),
    extractText: extractResumeText,
  };
}

export function createApp(
  deps: AppDependencies = createDefaultDependencies(),
  options: { corsOrigin?: string; disableRateLimit?: boolean } = {}
): Express {
  const app = express();
  app.set('trust proxy', 1);

  const rawCorsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000';
  const corsOrigins = rawCorsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin(requestOrigin, callback) {
        if (!requestOrigin) {
          callback(null, true);
          return;
        }
        if (/^chrome-extension:\/\/[a-z]{32}$/i.test(requestOrigin)) {
          callback(null, true);
          return;
        }
        if (corsOrigins.includes('*') || corsOrigins.includes(requestOrigin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin "${requestOrigin}" is not allowed by CORS.`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  if (!options.disableRateLimit) {
    app.use(
      '/api/',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 300,
        standardHeaders: true,
        legacyHeaders: false,
      })
    );
  }

  const requireAuth = createAuthMiddleware(deps.getAdminClient, deps.createUserClient);

  app.use('/api/health', createHealthRouter());
  app.use('/api/profile', requireAuth, createProfileRouter());
  app.use('/api/resumes', requireAuth, createResumesRouter(deps));
  app.use('/api/preferences', requireAuth, createPreferencesRouter());
  app.use('/api/jobs', requireAuth, createJobsRouter());
  app.use('/api/discovery', requireAuth, createDiscoveryRouter());
  app.use('/api/portals', requireAuth, createPortalsRouter());
  app.use('/api/matches', requireAuth, createMatchesRouter(deps));
  app.use('/api/applications', requireAuth, createApplicationsRouter(deps));
  app.use('/api/email-apply', requireAuth, createEmailApplyRouter());
  app.use('/api/reports', requireAuth, createReportsRouter());
  app.use('/api/dashboard', requireAuth, createDashboardRouter());

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Requested API route does not exist.',
      },
    });
  });

  app.use(errorHandler);
  return app;
}
