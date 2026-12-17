import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { UPSTREAM_POKEMON_DETAIL_CACHE_TTL_MS, UPSTREAM_POKEMON_LIST_CACHE_TTL_MS } from '../lib/constants';
import { POKEAPI_CACHE_TTL } from './pokeapi-cache';
import { PokeApiClient } from './pokeapi.client';

@Module({
  imports: [CacheModule.register()],
  providers: [
    PokeApiClient,
    {
      provide: POKEAPI_CACHE_TTL,
      useValue: {
        detail: UPSTREAM_POKEMON_DETAIL_CACHE_TTL_MS,
        list: UPSTREAM_POKEMON_LIST_CACHE_TTL_MS,
      },
    },
  ],
  exports: [PokeApiClient],
})
export class PokeApiModule {}
