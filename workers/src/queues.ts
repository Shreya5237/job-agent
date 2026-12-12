import { Queue, type JobsOptions } from 'bullmq';
import type { PortalId } from '@job-agent/shared';
import { createWorkerRedisConnection } from './redis.js';

export const DISCOVERY_QUEUE_NAME = 'job-discovery';
export const SUBMISSION_QUEUE_NAME = 'application-submission';
export const DAILY_REPORT_QUEUE_NAME = 'daily-reports';

export interface DiscoveryJobPayload {
  userId: string;
  portalId: PortalId;
  keywords: string[];
  locations: string[];
  limit: number;
  triggeredBy: 'manual' | 'schedule';
}

export interface SubmissionJobPayload {
  userId: string;
  applicationId: string;
  idempotencyKey: string;
}

export interface DailyReportJobPayload {
  userId: string;
  reportDate?: string;
}

export function createDiscoveryQueue(redisUrl?: string): Queue<DiscoveryJobPayload> {
  const connection = createWorkerRedisConnection(redisUrl);
  return new Queue<DiscoveryJobPayload>(DISCOVERY_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 2,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    },
  });
}

export function createSubmissionQueue(redisUrl?: string): Queue<SubmissionJobPayload> {
  const connection = createWorkerRedisConnection(redisUrl);
  return new Queue<SubmissionJobPayload>(SUBMISSION_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 2,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    },
  });
}

export function createDailyReportQueue(redisUrl?: string): Queue<DailyReportJobPayload> {
  const connection = createWorkerRedisConnection(redisUrl);
  return new Queue<DailyReportJobPayload>(DAILY_REPORT_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 2,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    },
  });
}

export async function enqueuePortalDiscovery(
  queue: Queue<DiscoveryJobPayload>,
  payload: DiscoveryJobPayload,
  options: { intervalMinutes?: number } = {}
): Promise<{ jobId: string }> {
  const bucket = Math.floor(Date.now() / ((options.intervalMinutes ?? 15) * 60_000));
  const jobId = `discover:${payload.userId}:${payload.portalId}:${bucket}`;

  const jobOptions: JobsOptions = { jobId };
  const job = await queue.add('discover-portal', payload, jobOptions);
  return { jobId: job.id ?? jobId };
}

export async function enqueueApplicationSubmission(
  queue: Queue<SubmissionJobPayload>,
  payload: SubmissionJobPayload
): Promise<{ jobId: string }> {
  const jobId = `submit:${payload.userId}:${payload.idempotencyKey}`;
  const job = await queue.add('submit-application', payload, { jobId });
  return { jobId: job.id ?? jobId };
}

export async function enqueueDailyReport(
  queue: Queue<DailyReportJobPayload>,
  payload: DailyReportJobPayload
): Promise<{ jobId: string }> {
  const dateKey = payload.reportDate ?? new Date().toISOString().slice(0, 10);
  const jobId = `daily-report:${payload.userId}:${dateKey}`;
  const job = await queue.add('generate-daily-report', payload, { jobId });
  return { jobId: job.id ?? jobId };
}
