import type { Cache } from '@nestjs/cache-manager';

export const TYPE_CACHE_TTL = Symbol('TYPE_CACHE_TTL');
export const TYPE_CACHE_GENERATION_KEY = 'type:cache:generation';

export const typeListCacheKey = (generation: number): string => `type:list:${generation}`;

export const typeItemCacheKey = (generation: number, id: string): string => `type:item:${generation}:${id}`;

export async function getTypeCacheGeneration(cache: Cache): Promise<number> {
  return (await cache.get<number>(TYPE_CACHE_GENERATION_KEY)) ?? 0;
}

export async function advanceTypeCacheGeneration(cache: Cache): Promise<void> {
  const current = await getTypeCacheGeneration(cache);
  await cache.set(TYPE_CACHE_GENERATION_KEY, current + 1);
}
