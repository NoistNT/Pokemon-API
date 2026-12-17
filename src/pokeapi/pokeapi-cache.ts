export const POKEAPI_CACHE_TTL = Symbol('POKEAPI_CACHE_TTL');
export const POKEAPI_CONCURRENCY_LIMIT = Symbol('POKEAPI_CONCURRENCY_LIMIT');

export interface PokeApiCacheTtl {
  detail: number;
  list: number;
}

export const upstreamPokemonCacheKey = (normalizedLookup: string): string =>
  `pokeapi:pokemon:${normalizedLookup}`;

export const upstreamPokemonListCacheKey = (limit: number, offset: number): string =>
  `pokeapi:pokemon-list:${limit}:${offset}`;
