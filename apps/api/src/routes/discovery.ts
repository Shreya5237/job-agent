import { Router } from 'express';
import { z } from 'zod';
import { PORTAL_IDS } from '@job-agent/shared';
import {
  createDiscoveryQueue,
  enqueuePortalDiscovery,
  isRedisAvailable,
} from '@job-agent/workers';
import { HttpError } from '../middleware/error-handler.js';
import { ensureUserPreferences } from './preferences.js';

const EnqueueDiscoverySchema = z.object({
  portalId: z.enum(PORTAL_IDS),
  limit: z.number().int().min(1).max(100).default(25),
});

export function createDiscoveryRouter(): Router {
  const router = Router();

  router.get('/status', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const [redisReady, accountsRes] = await Promise.all([
        isRedisAvailable(),
        supabase.from('portal_accounts').select('*').eq('user_id', user.id),
      ]);

      if (accountsRes.error) {
        throw new HttpError(500, 'DISCOVERY_STATUS_FAILED', accountsRes.error.message);
      }

      res.json({
        redisAvailable: redisReady,
        configuredPortals: accountsRes.data ?? [],
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/enqueue', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const body = EnqueueDiscoverySchema.parse(req.body);

      const redisReady = await isRedisAvailable();
      if (!redisReady) {
        throw new HttpError(
          503,
          'REDIS_UNAVAILABLE',
          'Redis is not reachable at REDIS_URL. Start Redis to queue background BullMQ discovery jobs, or use manual job import.'
        );
      }

      const prefs = await ensureUserPreferences(supabase, user.id);
      const queue = createDiscoveryQueue();
      try {
        const { jobId } = await enqueuePortalDiscovery(queue, {
          userId: user.id,
          portalId: body.portalId,
          keywords: prefs.target_roles ?? [],
          locations: prefs.preferred_locations ?? [],
          limit: body.limit,
          triggeredBy: 'manual',
        });

        res.status(202).json({
          queued: true,
          jobId,
          portalId: body.portalId,
        });
      } finally {
        await queue.close();
      }
    } catch (err) {
      next(err);
    }
  });

  return router;
}
