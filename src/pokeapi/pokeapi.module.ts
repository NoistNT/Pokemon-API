import { Module } from '@nestjs/common';
import { PokeApiClient } from './pokeapi.client';

@Module({
  providers: [PokeApiClient],
  exports: [PokeApiClient],
})
export class PokeApiModule {}
