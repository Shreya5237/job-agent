import { Redis } from 'ioredis';

export function createRedisConnection(
  redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379'
): Redis {
  return new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
    enableOfflineQueue: false,
    connectTimeout: 4000,
    retryStrategy: () => null,
  });
}

/**
 * Long-lived Redis connection for BullMQ Queues and Workers.
 * Allows offline queueing and automatic exponential-backoff reconnects.
 */
export function createWorkerRedisConnection(
  redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379'
): Redis {
  return new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy: (times) => Math.min(times * 500, 15_000),
  });
}

export async function isRedisAvailable(redisUrl?: string): Promise<boolean> {
  const client = createRedisConnection(redisUrl);
  try {
    await client.connect();
    const pong = await client.ping();
    return pong === 'PONG';
  } catch {
    return false;
  } finally {
    client.disconnect();
  }
}
