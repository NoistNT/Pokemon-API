import { z } from 'zod';
import { DEFAULT_POKEMON_IMAGE } from '../../lib/constants';

const nameSchema = z.string().trim().toLowerCase().min(2).max(30);
const imageSchema = z.string().trim().url();
const statSchema = z.number().int().min(1).max(999);
const typeNameSchema = z.string().trim().toLowerCase().min(2).max(20);
const typesSchema = z
  .array(typeNameSchema)
  .min(1)
  .max(2)
  .refine((types) => new Set(types).size === types.length, {
    message: 'Types must be unique',
  });

export const createPokemonSchema = z
  .object({
    name: nameSchema,
    image: imageSchema.default(DEFAULT_POKEMON_IMAGE),
    hp: statSchema.default(1),
    attack: statSchema.default(1),
    defense: statSchema.default(1),
    speed: statSchema.default(1),
    height: statSchema.default(1),
    weight: statSchema.default(1),
    types: typesSchema,
  })
  .strict();

export type CreatePokemonDto = z.infer<typeof createPokemonSchema>;

export const updatePokemonSchema = z
  .object({
    name: nameSchema.optional(),
    image: imageSchema.optional(),
    hp: statSchema.optional(),
    attack: statSchema.optional(),
    defense: statSchema.optional(),
    speed: statSchema.optional(),
    height: statSchema.optional(),
    weight: statSchema.optional(),
    types: typesSchema.optional(),
  })
  .strict();

export type UpdatePokemonDto = z.infer<typeof updatePokemonSchema>;
