import { BadGatewayException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { handleError } from '../lib/utils';
import { PokeApiClient } from '../pokeapi/pokeapi.client';
import { Type, createTypeSchema } from '../schemas/type.schema';
import { SeedResponse } from './entities/seeder.entity';

@Injectable()
export class SeederService {
  constructor(
    @InjectModel('Type') private readonly typeModel: Model<Type>,
    private readonly pokeApiClient: PokeApiClient,
  ) {}

  private async getValidatedTypes(): Promise<{ name: string; url: string }[]> {
    const fetchedTypes = await this.pokeApiClient.fetchTypes();
    const parsedTypes = fetchedTypes.map((type) => createTypeSchema.safeParse(type));

    if (parsedTypes.some((result) => !result.success)) {
      throw new BadGatewayException('Malformed PokeAPI type data');
    }

    const types = parsedTypes.map((result) => {
      if (!result.success) throw new BadGatewayException('Malformed PokeAPI type data');
      return result.data;
    });

    if (types.length === 0) {
      throw new BadGatewayException('No Pokemon types returned by PokeAPI');
    }

    const uniqueNames = new Set(types.map((type) => type.name));
    if (uniqueNames.size !== types.length) {
      throw new BadGatewayException('Duplicate Pokemon types returned by PokeAPI');
    }

    return types;
  }

  async seed(): Promise<SeedResponse> {
    try {
      const types = await this.getValidatedTypes();
      const session = await this.typeModel.startSession();

      try {
        await session.withTransaction(async () => {
          await this.typeModel.deleteMany({}, { session });
          await this.typeModel.insertMany(types, { session });
        });

        return {
          status: HttpStatus.CREATED,
          message: 'Pokemon types seeded successfully',
        };
      } finally {
        await session.endSession();
      }
    } catch (error) {
      return handleError(error, 'Failed to seed types data');
    }
  }
}
