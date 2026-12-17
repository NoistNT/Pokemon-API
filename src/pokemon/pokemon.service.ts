import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter } from 'mongoose';
import { PokeApiClient } from '../pokeapi/pokeapi.client';
import { handleError, sanitizedString } from '../lib/utils';
import { assertObjectId, PaginationQuery } from '../lib/validation';
import { Pokemon } from '../schemas/pokemon.schema';
import { Type } from '../schemas/type.schema';
import { CreatePokemonDto } from './dto/create-pokemon.dto';
import { UpdatePokemonDto } from './dto/update-pokemon.dto';
import {
  PaginatedPokemonResponse,
  PokemonRecord,
  PokemonResponseDto,
  PokemonTypeRecord,
  toPokemonResponse,
  toUpstreamPokemonResponse,
} from './pokemon.mapper';

@Injectable()
export class PokemonService {
  constructor(
    @InjectModel('Pokemon') private readonly pokemonModel: Model<Pokemon>,
    @InjectModel('Type') private readonly typeModel: Model<Type>,
    private readonly pokeApiClient: PokeApiClient,
  ) {}

  private async ensureNameAvailable(name: string, excludeId?: string): Promise<void> {
    const filter: QueryFilter<Pokemon> = excludeId ? { name, _id: { $ne: excludeId } } : { name };
    if (await this.pokemonModel.exists(filter)) {
      throw new ConflictException(`Name ${name} already exists`);
    }
  }

  private async resolveTypes(typeNames: string[]): Promise<PokemonTypeRecord[]> {
    const names = [...new Set(typeNames)];
    const types = (await this.typeModel
      .find({ name: { $in: names } })
      .lean()
      .exec()) as unknown as PokemonTypeRecord[];

    if (types.length !== names.length) {
      const found = new Set(types.map((type) => type.name));
      const unknownTypes = names.filter((name) => !found.has(name));
      throw new BadRequestException({
        message: 'Unknown Pokemon Type(s)',
        unknownTypes,
      });
    }

    const typesByName = new Map(types.map((type) => [type.name, type]));
    return names.map((name) => typesByName.get(name)!);
  }

  private async findRecordOrFail(
    filter: QueryFilter<Pokemon>,
    notFoundMessage: string,
  ): Promise<PokemonRecord> {
    const record = await this.pokemonModel.findOne(filter).populate('types').lean().exec();
    if (!record) throw new NotFoundException(notFoundMessage);
    return record as unknown as PokemonRecord;
  }

  async create(createPokemonDto: CreatePokemonDto): Promise<PokemonResponseDto> {
    try {
      const { name } = createPokemonDto;
      await this.ensureNameAvailable(name);
      const types = await this.resolveTypes(createPokemonDto.types);

      const created = await this.pokemonModel.create({
        ...createPokemonDto,
        types: types.map((type) => type._id),
        userCreated: true,
      });

      const id = created._id.toString();
      const record = await this.findRecordOrFail({ _id: id }, `Pokemon ${id} not found`);
      return toPokemonResponse(record);
    } catch (error) {
      return handleError(error, 'Failed to create Pokemon');
    }
  }

  async findAll({ limit, offset }: PaginationQuery): Promise<PaginatedPokemonResponse> {
    try {
      const [total, pokemons] = await Promise.all([
        this.pokemonModel.countDocuments().exec(),
        this.pokemonModel.find().sort({ name: 1 }).skip(offset).limit(limit).populate('types').lean().exec(),
      ]);
      return {
        data: (pokemons as unknown as PokemonRecord[]).map(toPokemonResponse),
        total,
        limit,
        offset,
      };
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemons from database');
    }
  }

  async findById(id: string): Promise<PokemonResponseDto> {
    try {
      assertObjectId(id, 'Pokemon');
      const record = await this.findRecordOrFail({ _id: id }, `Pokemon ${id} not found`);
      return toPokemonResponse(record);
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon');
    }
  }

  async findByName(name: string): Promise<PokemonResponseDto> {
    try {
      const normalizedName = sanitizedString(name);
      const record = await this.findRecordOrFail(
        { name: normalizedName },
        `Pokemon ${normalizedName} not found`,
      );
      return toPokemonResponse(record);
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon');
    }
  }

  async update(id: string, updatePokemonDto: UpdatePokemonDto): Promise<PokemonResponseDto> {
    try {
      assertObjectId(id, 'Pokemon');
      const existing = await this.pokemonModel.findById(id).exec();
      if (!existing) throw new NotFoundException(`Pokemon ${id} not found`);

      const update: Record<string, unknown> = { ...updatePokemonDto };

      if (updatePokemonDto.name !== undefined) {
        if (updatePokemonDto.name !== existing.name) {
          await this.ensureNameAvailable(updatePokemonDto.name, id);
        }
      }

      if (updatePokemonDto.types !== undefined) {
        const types = await this.resolveTypes(updatePokemonDto.types);
        update.types = types.map((type) => type._id);
      }

      const updated = await this.pokemonModel
        .findByIdAndUpdate(id, { $set: update }, { returnDocument: 'after', runValidators: true })
        .populate('types')
        .lean()
        .exec();
      if (!updated) throw new NotFoundException(`Pokemon ${id} not found`);
      return toPokemonResponse(updated as unknown as PokemonRecord);
    } catch (error) {
      return handleError(error, 'Failed to update Pokemon');
    }
  }

  async findAllUpstream({ limit, offset }: PaginationQuery): Promise<PaginatedPokemonResponse> {
    try {
      const { count, pokemon } = await this.pokeApiClient.fetchPokemonList({ limit, offset });
      return {
        data: pokemon.map(toUpstreamPokemonResponse),
        total: count,
        limit,
        offset,
      };
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon from PokeAPI');
    }
  }

  async findUpstream(idOrName: string): Promise<PokemonResponseDto> {
    try {
      const pokemon = await this.pokeApiClient.fetchPokemon(idOrName);
      return toUpstreamPokemonResponse(pokemon);
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon from PokeAPI');
    }
  }

  async remove(id: string): Promise<void> {
    try {
      assertObjectId(id, 'Pokemon');
      const removed = await this.pokemonModel.findByIdAndDelete(id).exec();
      if (!removed) throw new NotFoundException('Pokemon to remove not found');
    } catch (error) {
      return handleError(error, 'Failed to remove Pokemon');
    }
  }
}
