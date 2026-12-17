import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { handleError } from '../lib/utils';
import { objectIdSchema } from '../lib/validation';
import { Type } from '../schemas/type.schema';
import { TypeRecord, TypeResponseDto, toTypeResponse } from './type.mapper';

@Injectable()
export class TypeService {
  constructor(@InjectModel('Type') private readonly typeModel: Model<Type>) {}

  async findAll(): Promise<TypeResponseDto[]> {
    try {
      const types = (await this.typeModel
        .find()
        .select('_id name url')
        .lean()
        .exec()) as unknown as TypeRecord[];
      return types.map(toTypeResponse);
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon types list from the database');
    }
  }

  async findOne(id: string): Promise<TypeResponseDto> {
    try {
      if (!objectIdSchema.safeParse(id).success) {
        throw new BadRequestException('Invalid Type ID provided');
      }

      const type = await this.typeModel
        .findById(id)
        .select('_id name url')
        .lean()
        .exec();
      if (!type) throw new NotFoundException('Type not found');
      return toTypeResponse(type as unknown as TypeRecord);
    } catch (error) {
      return handleError(error, 'Failed to retrieve type from the database');
    }
  }
}
