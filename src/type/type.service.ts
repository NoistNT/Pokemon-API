import { Cache } from '@nestjs/cache-manager';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { readThroughCache } from '../lib/cache';
import { handleError } from '../lib/utils';
import { assertObjectId } from '../lib/validation';
import { Type } from '../schemas/type.schema';
import { TYPE_CACHE_TTL, getTypeCacheGeneration, typeItemCacheKey, typeListCacheKey } from './type-cache';
import { TypeRecord, TypeResponseDto, toTypeResponse } from './type.mapper';

@Injectable()
export class TypeService {
  constructor(
    @InjectModel('Type') private readonly typeModel: Model<Type>,
    private readonly cache: Cache,
    @Inject(TYPE_CACHE_TTL) private readonly cacheTtl: number,
  ) {}

  async findAll(): Promise<TypeResponseDto[]> {
    try {
      const generation = await getTypeCacheGeneration(this.cache);
      return await readThroughCache(this.cache, typeListCacheKey(generation), this.cacheTtl, async () => {
        const types = (await this.typeModel
          .find()
          .select('_id name url')
          .lean()
          .exec()) as unknown as TypeRecord[];
        return types.map(toTypeResponse);
      });
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon Types from the database');
    }
  }

  async findOne(id: string): Promise<TypeResponseDto> {
    try {
      assertObjectId(id, 'Pokemon Type');

      const generation = await getTypeCacheGeneration(this.cache);
      return await readThroughCache(this.cache, typeItemCacheKey(generation, id), this.cacheTtl, async () => {
        const type = await this.typeModel.findById(id).select('_id name url').lean().exec();
        if (!type) throw new NotFoundException('Pokemon Type not found');
        return toTypeResponse(type as unknown as TypeRecord);
      });
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon Type from the database');
    }
  }
}
