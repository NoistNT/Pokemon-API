import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { DEFAULT_POKEMON_LIMIT, DEFAULT_POKEMON_OFFSET, MAX_POKEMON_LIMIT } from './constants';

const queryInteger = (defaultValue: number) =>
  z.preprocess((value) => {
    if (value === undefined) return defaultValue;
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return value;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : value;
  }, z.number().int());

export const paginationQuerySchema = z.object({
  limit: queryInteger(DEFAULT_POKEMON_LIMIT).pipe(z.number().min(1).max(MAX_POKEMON_LIMIT)),
  offset: queryInteger(DEFAULT_POKEMON_OFFSET).pipe(z.number().min(0)),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

export function assertObjectId(id: string, label: string): void {
  if (!objectIdSchema.safeParse(id).success) {
    throw new BadRequestException(`Invalid ${label} ID provided`);
  }
}

export const pokemonIdOrNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => {
    if (/^\d+$/.test(value)) {
      const id = Number(value);
      return Number.isSafeInteger(id) && id > 0;
    }
    return /^[a-z][a-z0-9-]{0,49}$/.test(value);
  }, 'Invalid Pokemon id or name');
