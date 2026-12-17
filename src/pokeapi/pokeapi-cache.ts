export const POKEAPI_CACHE_TTL = Symbol('POKEAPI_CACHE_TTL');
export const POKEAPI_CONCURRENCY_LIMIT = Symbol('POKEAPI_CONCURRENCY_LIMIT');

export interface PokeApiCacheTtl {
  detail: number;
  list: number;
}
