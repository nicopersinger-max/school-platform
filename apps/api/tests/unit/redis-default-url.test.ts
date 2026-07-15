import { afterAll, describe, expect, it } from 'vitest';

// A dedicated file so this module gets a fresh, isolated instance (Vitest
// isolates modules per test file) — `getRedis()`'s singleton is only ever
// unset here, letting us exercise the REDIS_URL-not-set default branch
// without disturbing every other test file's already-initialized client.
describe('getRedis default URL fallback', () => {
  const original = process.env.REDIS_URL;

  afterAll(async () => {
    process.env.REDIS_URL = original;
    const { getRedis } = await import('../../src/plugins/redis.js');
    getRedis().disconnect();
  });

  it('falls back to the default local URL when REDIS_URL is not set', async () => {
    delete process.env.REDIS_URL;
    const { getRedis } = await import('../../src/plugins/redis.js');
    expect(() => getRedis()).not.toThrow();
  });
});
