import { Controller, Get, Param } from '@nestjs/common';
import { ZodValidationPipe } from '../lib/zod.pipe';
import { objectIdSchema } from '../lib/validation';
import { TypeService } from './type.service';

@Controller('type')
export class TypeController {
  constructor(private readonly typeService: TypeService) {}

  @Get()
  findAll() {
    return this.typeService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', new ZodValidationPipe(objectIdSchema)) id: string) {
    return this.typeService.findOne(id);
  }
}
