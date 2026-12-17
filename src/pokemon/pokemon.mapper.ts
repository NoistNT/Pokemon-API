import { Types } from 'mongoose';
import type { UpstreamPokemon } from '../pokeapi/pokeapi.mapper';

export interface PokemonTypeDto {
  id: string | null;
  name: string;
}

export interface PokemonResponseDto {
  id: string | null;
  pokeapiId: number | null;
  name: string;
  image: string;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  height: number;
  weight: number;
  types: PokemonTypeDto[];
  userCreated: boolean;
}

export interface PaginatedPokemonResponse {
  data: PokemonResponseDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface PokemonTypeRecord {
  _id: Types.ObjectId;
  name: string;
}

export interface PokemonRecord {
  _id: Types.ObjectId;
  name: string;
  image: string;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  height: number;
  weight: number;
  types: PokemonTypeRecord[];
  userCreated: boolean;
}

export function toPokemonResponse(pokemon: PokemonRecord): PokemonResponseDto {
  return {
    id: pokemon._id.toString(),
    pokeapiId: null,
    name: pokemon.name,
    image: pokemon.image,
    hp: pokemon.hp,
    attack: pokemon.attack,
    defense: pokemon.defense,
    speed: pokemon.speed,
    height: pokemon.height,
    weight: pokemon.weight,
    types: pokemon.types.map((type) => ({
      id: type._id.toString(),
      name: type.name,
    })),
    userCreated: pokemon.userCreated,
  };
}

export function toUpstreamPokemonResponse(pokemon: UpstreamPokemon): PokemonResponseDto {
  return {
    id: null,
    pokeapiId: pokemon.pokeapiId,
    name: pokemon.name,
    image: pokemon.image,
    hp: pokemon.hp,
    attack: pokemon.attack,
    defense: pokemon.defense,
    speed: pokemon.speed,
    height: pokemon.height,
    weight: pokemon.weight,
    types: pokemon.types.map((type) => ({ id: null, name: type.name })),
    userCreated: false,
  };
}
