import { Module } from '@nestjs/common';
import { SharedCacheModule } from '../lib/cache.module';
import {
  POKEAPI_MAX_CONCURRENCY,
  UPSTREAM_POKEMON_DETAIL_CACHE_TTL_MS,
  UPSTREAM_POKEMON_LIST_CACHE_TTL_MS,
} from '../lib/constants';
import { POKEAPI_CACHE_TTL, POKEAPI_CONCURRENCY_LIMIT } from './pokeapi-cache';
import { PokeApiClient } from './pokeapi.client';

@Module({
  imports: [SharedCacheModule],
  providers: [
    PokeApiClient,
    {
      provide: POKEAPI_CACHE_TTL,
      useValue: {
        detail: UPSTREAM_POKEMON_DETAIL_CACHE_TTL_MS,
        list: UPSTREAM_POKEMON_LIST_CACHE_TTL_MS,
      },
    },
    {
      provide: POKEAPI_CONCURRENCY_LIMIT,
      useValue: POKEAPI_MAX_CONCURRENCY,
    },
  ],
  exports: [PokeApiClient],
})
export class PokeApiModule {}
