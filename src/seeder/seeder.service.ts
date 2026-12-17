import { Cache } from '@nestjs/cache-manager';
import { BadGatewayException, ConflictException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { z } from 'zod';
import { handleError } from '../lib/utils';
import { PokeApiClient } from '../pokeapi/pokeapi.client';
import { Pokemon } from '../schemas/pokemon.schema';
import { Type, createTypeSchema } from '../schemas/type.schema';
import { advanceTypeCacheGeneration } from '../type/type-cache';
import { SeedResponse } from './entities/seeder.entity';

const fetchedTypesSchema = z.array(createTypeSchema).min(1);

@Injectable()
export class SeederService {
  constructor(
    @InjectModel('Type') private readonly typeModel: Model<Type>,
    @InjectModel('Pokemon') private readonly pokemonModel: Model<Pokemon>,
    private readonly pokeApiClient: PokeApiClient,
    private readonly cache: Cache,
  ) {}

  private async getValidatedTypes(): Promise<{ name: string; url: string }[]> {
    const fetchedTypes = await this.pokeApiClient.fetchTypes();
    const parsed = fetchedTypesSchema.safeParse(fetchedTypes);
    if (!parsed.success) {
      throw new BadGatewayException('Malformed PokeAPI Pokemon Types');
    }

    const types = parsed.data;
    const uniqueNames = new Set(types.map((type) => type.name));
    if (uniqueNames.size !== types.length) {
      throw new BadGatewayException('Duplicate Pokemon Types returned by PokeAPI');
    }

    return types;
  }

  async seed(): Promise<SeedResponse> {
    try {
      const types = await this.getValidatedTypes();
      const session = await this.typeModel.startSession();

      try {
        await session.withTransaction(async () => {
          const existingTypes = await this.typeModel
            .find({}, { _id: 1, name: 1, url: 1 })
            .session(session)
            .lean()
            .exec();
          const existingByName = new Map(existingTypes.map((type) => [type.name, type]));
          const incomingNames = new Set(types.map((type) => type.name));
          const staleIds = existingTypes
            .filter((type) => !incomingNames.has(type.name))
            .map((type) => type._id);

          if (staleIds.length > 0) {
            const referenced = await this.pokemonModel
              .countDocuments({ types: { $in: staleIds } })
              .session(session)
              .exec();
            if (referenced > 0) {
              throw new ConflictException('Cannot remove Pokemon Types referenced by Local Pokemon');
            }
            await this.typeModel.deleteMany({ _id: { $in: staleIds } }, { session });
          }

          for (const type of types) {
            const existing = existingByName.get(type.name);
            if (existing && existing.url !== type.url) {
              await this.typeModel.updateOne({ _id: existing._id }, { $set: { url: type.url } }, { session });
            }
          }

          const newTypes = types.filter((type) => !existingByName.has(type.name));
          if (newTypes.length > 0) {
            await this.typeModel.insertMany(newTypes, { session });
          }
        });

        await advanceTypeCacheGeneration(this.cache);

        return {
          status: HttpStatus.CREATED,
          message: 'Pokemon Types seeded successfully',
        };
      } finally {
        await session.endSession();
      }
    } catch (error) {
      return handleError(error, 'Failed to seed Pokemon Types');
    }
  }
}
