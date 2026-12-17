export const POKEAPI_CACHE_TTL = Symbol('POKEAPI_CACHE_TTL');

export interface PokeApiCacheTtl {
  detail: number;
  list: number;
}
