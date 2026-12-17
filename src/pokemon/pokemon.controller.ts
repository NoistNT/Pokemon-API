import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { RateLimit } from '../lib/rate-limit';
import { ZodValidationPipe } from '../lib/zod.pipe';
import {
  objectIdSchema,
  paginationQuerySchema,
  PaginationQuery,
  pokemonIdOrNameSchema,
} from '../lib/validation';
import { CreatePokemonDto, createPokemonSchema } from './dto/create-pokemon.dto';
import { UpdatePokemonDto, updatePokemonSchema } from './dto/update-pokemon.dto';
import { PokemonService } from './pokemon.service';

@Controller('pokemon')
export class PokemonController {
  constructor(private readonly pokemonService: PokemonService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RateLimit('write')
  create(@Body(new ZodValidationPipe(createPokemonSchema)) createPokemonDto: CreatePokemonDto) {
    return this.pokemonService.create(createPokemonDto);
  }

  @Get()
  findAll(@Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery) {
    return this.pokemonService.findAll(query);
  }

  @Get('name/:name')
  findByName(@Param('name') name: string) {
    return this.pokemonService.findByName(name);
  }

  @Get('upstream')
  @RateLimit('upstream')
  findAllUpstream(@Query(new ZodValidationPipe(paginationQuerySchema)) query: PaginationQuery) {
    return this.pokemonService.findAllUpstream(query);
  }

  @Get('upstream/:idOrName')
  @RateLimit('upstream')
  findUpstream(@Param('idOrName', new ZodValidationPipe(pokemonIdOrNameSchema)) idOrName: string) {
    return this.pokemonService.findUpstream(idOrName);
  }

  @Get(':id')
  findById(@Param('id', new ZodValidationPipe(objectIdSchema)) id: string) {
    return this.pokemonService.findById(id);
  }

  @Patch(':id')
  @RateLimit('write')
  update(
    @Param('id', new ZodValidationPipe(objectIdSchema)) id: string,
    @Body(new ZodValidationPipe(updatePokemonSchema)) updatePokemonDto: UpdatePokemonDto,
  ) {
    return this.pokemonService.update(id, updatePokemonDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit('write')
  async remove(@Param('id', new ZodValidationPipe(objectIdSchema)) id: string) {
    await this.pokemonService.remove(id);
  }
}
