import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHttpException, handleError, sanitizedString } from '../lib/utils';
import { objectIdSchema } from '../lib/validation';
import { Pokemon } from '../schemas/pokemon.schema';
import { Type } from '../schemas/type.schema';
import { CreatePokemonDto } from './dto/create-pokemon.dto';
import { UpdatePokemonDto } from './dto/update-pokemon.dto';
import { PokeApiClient } from '../pokeapi/pokeapi.client';
import {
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

  private assertObjectId(id: string): void {
    const parsed = objectIdSchema.safeParse(id);
    if (!parsed.success) {
      throw new BadRequestException('Invalid Pokemon ID provided');
    }
  }

  private async ensureNameAvailable(name: string, excludeId?: string): Promise<void> {
    if (excludeId) {
      if (await this.pokemonModel.exists({ name, _id: { $ne: excludeId } })) {
        throw new ConflictException(`Name ${name} already exists`);
      }
      return;
    }
    if (await this.pokemonModel.exists({ name })) {
      throw new ConflictException(`Name ${name} already exists`);
    }
  }

  private async resolveTypes(typeNames: string[]): Promise<PokemonTypeRecord[]> {
    const normalized = typeNames.map(sanitizedString);
    const uniqueNames = [...new Set(normalized)];
    const types = (await this.typeModel
      .find({ name: { $in: uniqueNames } })
      .lean()
      .exec()) as unknown as PokemonTypeRecord[];

    if (types.length !== uniqueNames.length) {
      const found = new Set(types.map((type) => type.name));
      const unknownTypes = uniqueNames.filter((name) => !found.has(name));
      throw new BadRequestException({
        message: 'Unknown Pokemon type(s)',
        unknownTypes,
      });
    }

    const typesByName = new Map(types.map((type) => [type.name, type]));
    return uniqueNames.map((name) => typesByName.get(name)!);
  }

  private async loadRecordById(id: string): Promise<PokemonRecord> {
    const record = await this.pokemonModel
      .findById(id)
      .populate('types')
      .lean()
      .exec();
    if (!record) throw new NotFoundException(`Pokemon ${id} not found`);
    return record as unknown as PokemonRecord;
  }

  async create(createPokemonDto: CreatePokemonDto): Promise<PokemonResponseDto> {
    try {
      const name = sanitizedString(createPokemonDto.name);
      await this.ensureNameAvailable(name);
      const types = await this.resolveTypes(createPokemonDto.types);

      const created = await this.pokemonModel.create({
        ...createPokemonDto,
        name,
        types: types.map((type) => type._id),
        userCreated: true,
      });

      const record = await this.loadRecordById(created._id.toString());
      return toPokemonResponse(record);
    } catch (error) {
      return handleError(error, 'Failed to create Pokemon');
    }
  }

  async findAll(): Promise<PokemonResponseDto[]> {
    try {
      const pokemons = (await this.pokemonModel
        .find()
        .populate('types')
        .lean()
        .exec()) as unknown as PokemonRecord[];
      return pokemons.map(toPokemonResponse);
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemons from database');
    }
  }

  async findById(id: string): Promise<PokemonResponseDto> {
    try {
      this.assertObjectId(id);
      const record = await this.loadRecordById(id);
      return toPokemonResponse(record);
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon');
    }
  }

  async findByName(name: string): Promise<PokemonResponseDto> {
    try {
      const normalizedName = sanitizedString(name);
      const record = await this.pokemonModel
        .findOne({ name: normalizedName })
        .populate('types')
        .lean()
        .exec();
      if (!record) throw new NotFoundException(`Pokemon ${normalizedName} not found`);
      return toPokemonResponse(record as unknown as PokemonRecord);
    } catch (error) {
      return handleError(error, 'Failed to retrieve Pokemon');
    }
  }

  async update(id: string, updatePokemonDto: UpdatePokemonDto): Promise<PokemonResponseDto> {
    try {
      this.assertObjectId(id);
      const existing = await this.pokemonModel.findById(id).exec();
      if (!existing) throw new NotFoundException(`Pokemon ${id} not found`);

      const update: Record<string, unknown> = { ...updatePokemonDto };

      if (updatePokemonDto.name !== undefined) {
        const name = sanitizedString(updatePokemonDto.name);
        if (name !== existing.name) {
          await this.ensureNameAvailable(name, id);
        }
        update.name = name;
      }

      if (updatePokemonDto.types !== undefined) {
        const types = await this.resolveTypes(updatePokemonDto.types);
        update.types = types.map((type) => type._id);
      }

      if (updatePokemonDto.image !== undefined) {
        update.image = updatePokemonDto.image.trim();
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

  async findAllUpstream(): Promise<PokemonResponseDto[]> {
    try {
      const pokemon = await this.pokeApiClient.fetchPokemonList();
      return pokemon.map(toUpstreamPokemonResponse);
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
      this.assertObjectId(id);
      const removed = await this.pokemonModel.findByIdAndDelete(id).exec();
      if (!removed) throw createHttpException(`Pokemon to remove not found`, HttpStatus.NOT_FOUND);
    } catch (error) {
      return handleError(error, 'Failed to remove Pokemon');
    }
  }
}
