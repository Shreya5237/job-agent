import { Queue, type JobsOptions } from 'bullmq';
import type { PortalId } from '@job-agent/shared';
import { createRedisConnection } from './redis.js';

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

export function createDiscoveryQueue(redisUrl?: string): Queue<DiscoveryJobPayload> {
  const connection = createRedisConnection(redisUrl);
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
