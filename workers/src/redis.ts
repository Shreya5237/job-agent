import { Redis } from 'ioredis';

export function createRedisConnection(redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379'): Redis {
  return new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
    enableOfflineQueue: false,
    retryStrategy: () => null,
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
