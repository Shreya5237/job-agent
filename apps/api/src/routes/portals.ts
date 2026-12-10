import { Router } from 'express';
import { z } from 'zod';
import {
  PORTAL_CATALOG,
  PORTAL_IDS,
  type PortalId,
} from '@job-agent/shared';
import { encryptSecret } from '@job-agent/shared/server';
import { getAllPortalConnectors, getPortalConnector } from '@job-agent/integrations';
import { ingestNormalizedJob, normalizeDiscoveredJob } from '@job-agent/workers';
import { HttpError } from '../middleware/error-handler.js';
import { writeAuditLog } from '../services/audit.js';

const PortalConfigSchema = z.object({
  authStatus: z
    .enum(['connected', 'disconnected', 'needs_authentication', 'expired'])
    .optional(),
  rateLimitPerHour: z.number().int().min(1).max(300).optional(),
  discoveryIntervalMinutes: z.number().int().min(15).max(1440).optional(),
  policyNotes: z.string().trim().max(1000).optional(),
  apiCredentialsJson: z.string().trim().max(4000).optional(),
});

const AlertIngestSchema = z.object({
  format: z.enum(['email_text', 'rss_xml']),
  rawEmailOrFeed: z.string().trim().min(10, 'Paste job alert text or RSS/Atom XML').max(200000),
});

export function createPortalsRouter(): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;

      const { data: accountRows, error } = await supabase
        .from('portal_accounts')
        .select('*')
        .eq('user_id', user.id);

      if (error) {
        throw new HttpError(500, 'PORTALS_FETCH_FAILED', error.message);
      }

      const accountMap = new Map(
        (accountRows ?? []).map((row) => [row.portal_name as PortalId, row])
      );

      const portals = getAllPortalConnectors().map((connector) => {
        const account = accountMap.get(connector.portalId);
        return {
          portalId: connector.portalId,
          portalName: connector.portalName,
          category: connector.category,
          authStatus: account?.auth_status ?? 'disconnected',
          discoveryAvailable: true,
          extractionAvailable: true,
          preparationAvailable: true,
          submissionAvailable: connector.policy.submissionMode !== 'manual_handoff',
          automationPermissionStatus:
            account?.automation_permission_status ?? connector.policy.automationPermissionStatus,
          lastSuccessfulSync: account?.last_synced_at ?? null,
          lastError: account?.last_error ?? null,
          isImplemented: true,
          policy: connector.policy,
          rateLimitPerHour: account?.rate_limit_per_hour ?? 30,
          discoveryIntervalMinutes: account?.discovery_interval_minutes ?? 360,
        };
      });

      res.json({ portals });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:portalId/config', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const portalId = req.params.portalId as PortalId;

      if (!PORTAL_IDS.includes(portalId)) {
        throw new HttpError(400, 'INVALID_PORTAL', `Unknown portal "${portalId}".`);
      }

      const body = PortalConfigSchema.parse(req.body);
      const connector = getPortalConnector(portalId);
      const meta = PORTAL_CATALOG.find((p) => p.id === portalId)!;

      let encryptedCredentials: string | undefined;
      if (body.apiCredentialsJson) {
        const encKey = process.env.ENCRYPTION_KEY;
        if (!encKey) {
          throw new HttpError(
            500,
            'ENCRYPTION_KEY_MISSING',
            'ENCRYPTION_KEY must be configured on the API server before storing portal credentials.'
          );
        }
        encryptedCredentials = encryptSecret(body.apiCredentialsJson, encKey);
      }

      const upsertPayload: Record<string, unknown> = {
        user_id: user.id,
        portal_name: portalId,
        portal_category: meta.category,
        discovery_available: true,
        extraction_available: true,
        preparation_available: true,
        submission_available: false,
        automation_permission_status: connector.policy.automationPermissionStatus,
        policy_notes: body.policyNotes ?? connector.policy.policySummary,
      };
      if (body.authStatus) upsertPayload.auth_status = body.authStatus;
      if (body.rateLimitPerHour) upsertPayload.rate_limit_per_hour = body.rateLimitPerHour;
      if (body.discoveryIntervalMinutes) {
        upsertPayload.discovery_interval_minutes = body.discoveryIntervalMinutes;
      }
      if (encryptedCredentials) {
        upsertPayload.encrypted_credentials = encryptedCredentials;
        upsertPayload.auth_status = 'connected';
      }

      const { data, error } = await supabase
        .from('portal_accounts')
        .upsert(upsertPayload, { onConflict: 'user_id,portal_name' })
        .select('*')
        .single();

      if (error || !data) {
        throw new HttpError(500, 'PORTAL_CONFIG_FAILED', error?.message ?? 'Failed to save portal config.');
      }

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'portal.configured',
        resourceType: 'portal_account',
        resourceId: data.id,
        metadata: { portalId, hasCredentials: Boolean(encryptedCredentials) },
      });

      res.json({ account: data });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:portalId/ingest-alert', async (req, res, next) => {
    try {
      const user = req.user!;
      const supabase = req.userSupabase!;
      const portalId = req.params.portalId as PortalId;

      if (!PORTAL_IDS.includes(portalId)) {
        throw new HttpError(400, 'INVALID_PORTAL', `Unknown portal "${portalId}".`);
      }

      const body = AlertIngestSchema.parse(req.body);
      const connector = getPortalConnector(portalId);
      const discovered = connector.ingestAuthorizedAlert(body);

      let inserted = 0;
      let duplicates = 0;

      for (const item of discovered) {
        const normalized = normalizeDiscoveredJob(item);
        const result = await ingestNormalizedJob(supabase, user.id, normalized);
        if (result.status === 'inserted') inserted++;
        else duplicates++;
      }

      const nowIso = new Date().toISOString();
      await supabase.from('portal_accounts').upsert(
        {
          user_id: user.id,
          portal_name: portalId,
          portal_category: connector.category,
          auth_status: 'connected',
          discovery_available: true,
          extraction_available: true,
          preparation_available: true,
          submission_available: false,
          automation_permission_status: connector.policy.automationPermissionStatus,
          policy_notes: connector.policy.policySummary,
          last_synced_at: nowIso,
          last_error: null,
        },
        { onConflict: 'user_id,portal_name' }
      );

      await writeAuditLog(supabase, {
        userId: user.id,
        action: 'portal.alert_ingested',
        resourceType: 'portal_account',
        metadata: { portalId, format: body.format, found: discovered.length, inserted, duplicates },
      });

      res.json({
        portalId,
        extractedCount: discovered.length,
        insertedCount: inserted,
        duplicateCount: duplicates,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
