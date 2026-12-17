import { PokemonSchema } from '../schemas/pokemon.schema';
import { TypeSchema } from '../schemas/type.schema';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PokeApiModule } from '../pokeapi/pokeapi.module';
import { SeederController } from './seeder.controller';
import { SeederService } from './seeder.service';

@Module({
  imports: [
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
