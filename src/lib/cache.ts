import type { Cache } from '@nestjs/cache-manager';

export async function readThroughCache<T>(
  cache: Cache,
  key: string,
  ttl: number,
  load: () => Promise<T>,
): Promise<T> {
  const cached = await cache.get<T>(key);
  if (cached !== undefined) return cached;

  const value = await load();
  await cache.set(key, value, ttl);
  return value;
}
