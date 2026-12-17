import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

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
