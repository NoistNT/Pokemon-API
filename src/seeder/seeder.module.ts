import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SharedCacheModule } from '../lib/cache.module';
import { PokeApiModule } from '../pokeapi/pokeapi.module';
import { PokemonSchema } from '../schemas/pokemon.schema';
import { TypeSchema } from '../schemas/type.schema';
import { SeederController } from './seeder.controller';
import { SeederService } from './seeder.service';

@Module({
  imports: [
    SharedCacheModule,
    PokeApiModule,
    MongooseModule.forFeature([
      { name: 'Type', schema: TypeSchema },
      { name: 'Pokemon', schema: PokemonSchema },
    ]),
  ],
  controllers: [SeederController],
  providers: [SeederService],
})
export class SeederModule {}
