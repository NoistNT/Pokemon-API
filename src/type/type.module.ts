import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SharedCacheModule } from '../lib/cache.module';
import { POKEMON_TYPE_CACHE_TTL_MS } from '../lib/constants';
import { TypeSchema } from '../schemas/type.schema';
import { TYPE_CACHE_TTL } from './type-cache';
import { TypeController } from './type.controller';
import { TypeService } from './type.service';

@Module({
  imports: [SharedCacheModule, MongooseModule.forFeature([{ name: 'Type', schema: TypeSchema }])],
  controllers: [TypeController],
  providers: [
    TypeService,
    {
      provide: TYPE_CACHE_TTL,
      useValue: POKEMON_TYPE_CACHE_TTL_MS,
    },
  ],
})
export class TypeModule {}
