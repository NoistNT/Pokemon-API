import { Cache } from '@nestjs/cache-manager';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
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
      const cacheKey = typeListCacheKey(generation);
      const cached = await this.cache.get<TypeResponseDto[]>(cacheKey);
      if (cached !== undefined) return cached;

      const types = (await this.typeModel
        .find()
        .select('_id name url')
        .lean()
        .exec()) as unknown as TypeRecord[];
      const response = types.map(toTypeResponse);
      await this.cache.set(cacheKey, response, this.cacheTtl);
      return response;
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon Types from the database');
    }
  }

  async findOne(id: string): Promise<TypeResponseDto> {
    try {
      assertObjectId(id, 'Pokemon Type');

      const generation = await getTypeCacheGeneration(this.cache);
      const cacheKey = typeItemCacheKey(generation, id);
      const cached = await this.cache.get<TypeResponseDto>(cacheKey);
      if (cached !== undefined) return cached;

      const type = await this.typeModel.findById(id).select('_id name url').lean().exec();
      if (!type) throw new NotFoundException('Pokemon Type not found');
      const response = toTypeResponse(type as unknown as TypeRecord);
      await this.cache.set(cacheKey, response, this.cacheTtl);
      return response;
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon Type from the database');
    }
  }
}
