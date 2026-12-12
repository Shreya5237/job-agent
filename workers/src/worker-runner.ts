import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { Worker, type Job } from 'bullmq';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getPortalConnector } from '@job-agent/integrations';
import { decryptSecret } from '@job-agent/shared/server';
import { ingestNormalizedJob, normalizeDiscoveredJob } from './discovery-service.js';
import {
  DAILY_REPORT_QUEUE_NAME,
  DISCOVERY_QUEUE_NAME,
  SUBMISSION_QUEUE_NAME,
  type DailyReportJobPayload,
  type DiscoveryJobPayload,
  type SubmissionJobPayload,
} from './queues.js';
import { createWorkerRedisConnection } from './redis.js';

function loadWorkerEnv(): void {
  dotenv.config();
  const fallbackApiEnv = path.resolve(process.cwd(), 'apps/api/.env');
  const monoRepoApiEnv = path.resolve(process.cwd(), '../../apps/api/.env');
  if (!process.env.SUPABASE_URL && fs.existsSync(fallbackApiEnv)) {
    dotenv.config({ path: fallbackApiEnv });
  } else if (!process.env.SUPABASE_URL && fs.existsSync(monoRepoApiEnv)) {
    dotenv.config({ path: monoRepoApiEnv });
  }
}

function createAdminClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || serviceKey === 'YOUR_SUPABASE_SERVICE_ROLE_KEY') {
    throw new Error(
      'Worker requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to process background jobs.'
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function extractAuthorizedFeedUrl(encryptedCredentials: string | null): string | null {
  if (!encryptedCredentials) return null;
  const encryptionKey = process.env.ENCRYPTION_KEY;
  if (!encryptionKey) return null;

  try {
    const raw = decryptSecret(encryptedCredentials, encryptionKey);
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const candidate = parsed.rssUrl ?? parsed.feedUrl ?? parsed.authorizedFeedUrl;
    if (typeof candidate !== 'string') return null;
    const url = new URL(candidate);
    if (url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function processDiscoveryJob(
  supabase: SupabaseClient,
  job: Job<DiscoveryJobPayload>
): Promise<{ discovered: number; inserted: number; duplicates: number }> {
  const { userId, portalId, keywords, locations, limit } = job.data;
  const connector = getPortalConnector(portalId);

  const { data: accountRow } = await supabase
    .from('portal_accounts')
    .select('encrypted_credentials')
    .eq('user_id', userId)
    .eq('portal_name', portalId)
    .maybeSingle();

  let items = await connector.discoverJobs(userId, { keywords, locations, limit });

  const feedUrl = extractAuthorizedFeedUrl(
    (accountRow?.encrypted_credentials as string | null) ?? null
  );

  if (feedUrl && connector.policy.supportedDiscoveryMethods.includes('authorized_rss_feed')) {
    const response = await fetch(feedUrl, {
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`Authorized feed fetch failed (${response.status})`);
    }
    const xml = await response.text();
    items = connector
      .ingestAuthorizedAlert({ format: 'rss_xml', rawEmailOrFeed: xml })
      .slice(0, limit);
  }

  let inserted = 0;
  let duplicates = 0;

  for (const item of items) {
    const normalized = normalizeDiscoveredJob(item);
    const result = await ingestNormalizedJob(supabase, userId, normalized);
    if (result.status === 'inserted') inserted++;
    else duplicates++;
  }

  await supabase.from('portal_accounts').upsert(
    {
      user_id: userId,
      portal_name: portalId,
      portal_category: connector.category,
      discovery_available: true,
      extraction_available: true,
      preparation_available: true,
      submission_available: connector.policy.submissionMode !== 'manual_handoff',
      automation_permission_status: connector.policy.automationPermissionStatus,
      policy_notes: connector.policy.policySummary,
      last_synced_at: new Date().toISOString(),
      last_error: null,
    },
    { onConflict: 'user_id,portal_name' }
  );

  return { discovered: items.length, inserted, duplicates };
}

async function processSubmissionJob(
  supabase: SupabaseClient,
  job: Job<SubmissionJobPayload>
): Promise<{ status: string; reason: string }> {
  const { userId, applicationId } = job.data;
  const { data: appRow, error } = await supabase
    .from('applications')
    .select('*')
    .eq('id', applicationId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !appRow) {
    throw new Error(error?.message ?? `Application ${applicationId} not found.`);
  }

  const connector = getPortalConnector(appRow.portal_name);
  if (connector.policy.submissionMode === 'manual_handoff') {
    await supabase
      .from('applications')
      .update({ status: 'manual_handoff' })
      .eq('id', applicationId)
      .eq('user_id', userId);

    await supabase.from('application_events').insert({
      user_id: userId,
      application_id: applicationId,
      event_type: 'worker.manual_handoff_required',
      previous_status: appRow.status,
      new_status: 'manual_handoff',
      actor: 'system',
      details: { reason: connector.policy.policySummary },
    });

    return { status: 'manual_handoff', reason: 'Portal policy requires manual handoff.' };
  }

  return { status: String(appRow.status), reason: 'No partner submission transport active.' };
}

async function processDailyReportJob(
  supabase: SupabaseClient,
  job: Job<DailyReportJobPayload>
): Promise<{ reportDate: string }> {
  const { userId } = job.data;
  const reportDate = job.data.reportDate ?? new Date().toISOString().slice(0, 10);

  const [jobsRes, matchesRes, appsRes] = await Promise.all([
    supabase
      .from('jobs')
      .select('id, title, company_name, portal_name, canonical_url')
      .eq('user_id', userId),
    supabase
      .from('job_matches')
      .select('*')
      .eq('user_id', userId)
      .order('overall_score', { ascending: false }),
    supabase.from('applications').select('id, status').eq('user_id', userId),
  ]);

  if (jobsRes.error || matchesRes.error || appsRes.error) {
    throw new Error('Failed to query daily report data.');
  }

  const jobsMap = new Map((jobsRes.data ?? []).map((j) => [j.id as string, j]));
  const matches = matchesRes.data ?? [];
  const apps = appsRes.data ?? [];

  const topMatches = matches.slice(0, 10).map((m) => {
    const j = jobsMap.get(m.job_id as string);
    return {
      jobId: m.job_id,
      title: j?.title ?? 'Unknown Role',
      company: j?.company_name ?? 'Unknown Company',
      portal: j?.portal_name ?? 'unknown',
      score: Number(m.overall_score),
      url: j?.canonical_url ?? '',
    };
  });

  const totalDiscovered = (jobsRes.data ?? []).length;
  const totalRelevant = matches.filter((m) => Number(m.overall_score) >= 70).length;
  const submittedCount = apps.filter((a) => a.status === 'submitted').length;
  const awaitingApprovalCount = apps.filter((a) => a.status === 'awaiting_approval').length;
  const failedCount = apps.filter((a) => a.status === 'failed').length;
  const interviewCount = apps.filter((a) => a.status === 'interview').length;

  const reportMarkdown = [
    `# Daily Job Search Report (${reportDate})`,
    `- **Total Jobs Discovered**: ${totalDiscovered}`,
    `- **Total Relevant Jobs (70%+)**: ${totalRelevant}`,
    `- **Applications Submitted**: ${submittedCount}`,
    `- **Awaiting Approval**: ${awaitingApprovalCount}`,
    `- **Failed Applications**: ${failedCount}`,
    `- **Interview Invitations**: ${interviewCount}`,
    '',
    '## Top Matching Jobs',
    ...(topMatches.length === 0
      ? ['- No evaluated matches yet.']
      : topMatches.map(
          (m, i) => `${i + 1}. **${m.title}** at ${m.company} (${m.portal}) — ${m.score}%`
        )),
  ].join('\n');

  const { error } = await supabase.from('daily_reports').upsert(
    {
      user_id: userId,
      report_date: reportDate,
      total_discovered: totalDiscovered,
      total_relevant: totalRelevant,
      top_matches: topMatches,
      submitted_count: submittedCount,
      awaiting_approval_count: awaitingApprovalCount,
      failed_count: failedCount,
      interview_count: interviewCount,
      report_markdown: reportMarkdown,
    },
    { onConflict: 'user_id,report_date' }
  );

  if (error) {
    throw new Error(`Failed to save daily report: ${error.message}`);
  }

  return { reportDate };
}

async function main(): Promise<void> {
  loadWorkerEnv();
  const supabase = createAdminClient();
  const connection = createWorkerRedisConnection();

  const discoveryWorker = new Worker<DiscoveryJobPayload>(
    DISCOVERY_QUEUE_NAME,
    (job) => processDiscoveryJob(supabase, job),
    { connection: connection.duplicate(), concurrency: 2 }
  );

  const submissionWorker = new Worker<SubmissionJobPayload>(
    SUBMISSION_QUEUE_NAME,
    (job) => processSubmissionJob(supabase, job),
    { connection: connection.duplicate(), concurrency: 1 }
  );

  const reportWorker = new Worker<DailyReportJobPayload>(
    DAILY_REPORT_QUEUE_NAME,
    (job) => processDailyReportJob(supabase, job),
    { connection: connection.duplicate(), concurrency: 2 }
  );

  for (const [name, worker] of [
    [DISCOVERY_QUEUE_NAME, discoveryWorker],
    [SUBMISSION_QUEUE_NAME, submissionWorker],
    [DAILY_REPORT_QUEUE_NAME, reportWorker],
  ] as const) {
    worker.on('completed', (job) => {
      console.log(`[job-agent-worker] Completed ${name} job ${job.id}`);
    });
    worker.on('failed', async (job, err) => {
      console.error(`[job-agent-worker] Failed ${name} job ${job?.id}:`, err.message);
      if (name === DISCOVERY_QUEUE_NAME && job?.data) {
        const payload = job.data as DiscoveryJobPayload;
        await supabase
          .from('portal_accounts')
          .update({ last_error: err.message })
          .eq('user_id', payload.userId)
          .eq('portal_name', payload.portalId);
      }
    });
  }

  console.log('[job-agent-worker] Listening on queues:', [
    DISCOVERY_QUEUE_NAME,
    SUBMISSION_QUEUE_NAME,
    DAILY_REPORT_QUEUE_NAME,
  ].join(', '));

  const shutdown = async () => {
    console.log('[job-agent-worker] Shutting down gracefully...');
    await Promise.all([
      discoveryWorker.close(),
      submissionWorker.close(),
      reportWorker.close(),
    ]);
    connection.disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[job-agent-worker] Fatal startup error:', err);
  process.exit(1);
});
