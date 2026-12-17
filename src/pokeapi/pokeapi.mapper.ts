import { z } from 'zod';

export class UpstreamDataError extends Error {}

export interface UpstreamPokemon {
  pokeapiId: number;
  name: string;
  image: string;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  height: number;
  weight: number;
  types: { name: string }[];
}

const pokeApiPokemonSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  sprites: z.object({
    front_default: z.string().url().nullable().optional(),
    other: z
      .object({
        home: z
          .object({
            front_default: z.string().url().nullable().optional(),
          })
          .optional(),
      })
      .optional(),
  }),
  stats: z.array(
    z.object({
      base_stat: z.number().int(),
      stat: z.object({ name: z.string().min(1) }),
    }),
  ),
  types: z
    .array(
      z.object({
        type: z.object({ name: z.string().min(1) }),
      }),
    )
    .min(1),
  height: z.number().int().positive(),
  weight: z.number().int().positive(),
});

export function mapPokeApiPokemon(payload: unknown): UpstreamPokemon {
  const parsed = pokeApiPokemonSchema.safeParse(payload);
  if (!parsed.success) {
    throw new UpstreamDataError('Malformed PokeAPI Pokemon payload');
  }

  const data = parsed.data;
  const name = data.name.trim().toLowerCase();
  if (!name) throw new UpstreamDataError('Missing PokeAPI Pokemon name');

  const image = data.sprites.other?.home?.front_default ?? data.sprites.front_default;
  if (!image) throw new UpstreamDataError('Missing PokeAPI Pokemon image');

  const stats = new Map(data.stats.map((stat) => [stat.stat.name, stat.base_stat]));
  const requiredStat = (statName: string): number => {
    const value = stats.get(statName);
    if (value === undefined || !Number.isInteger(value) || value < 1 || value > 999) {
      throw new UpstreamDataError(`Missing or invalid PokeAPI stat: ${statName}`);
    }
    return value;
  };

  const types = data.types.map((type) => ({ name: type.type.name.trim().toLowerCase() }));
  if (types.some((type) => !type.name)) {
    throw new UpstreamDataError('Missing PokeAPI Pokemon type name');
  }

  return {
    pokeapiId: data.id,
    name,
    image,
    hp: requiredStat('hp'),
    attack: requiredStat('attack'),
    defense: requiredStat('defense'),
    speed: requiredStat('speed'),
    height: data.height,
    weight: data.weight,
    types,
  };
}
