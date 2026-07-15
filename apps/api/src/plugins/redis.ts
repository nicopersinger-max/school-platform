import { Redis } from 'ioredis';

let instance: Redis | undefined;

export function getRedis(): Redis {
  if (!instance) {
    instance = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      lazyConnect: false,
      maxRetriesPerRequest: 1,
    });
  }
  return instance;
}

const STATS_CACHE_TTL_SECONDS = 30;

export async function getCachedStats<T>(key: string): Promise<T | undefined> {
  const raw = await getRedis().get(key);
  return raw ? (JSON.parse(raw) as T) : undefined;
}

export async function setCachedStats<T>(key: string, value: T): Promise<void> {
  await getRedis().set(key, JSON.stringify(value), 'EX', STATS_CACHE_TTL_SECONDS);
}

export async function invalidateStatsCache(): Promise<void> {
  const keys = await getRedis().keys('stats:*');
  if (keys.length > 0) {
    await getRedis().del(...keys);
  }
}
