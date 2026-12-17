import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BadGatewayException,
  ConflictException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { handleError } from '../src/lib/utils';

describe('handleError', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    new NotFoundException('Pokemon missing'),
    new BadGatewayException('PokeAPI unavailable'),
    new ConflictException('Name already exists'),
  ])('preserves HttpException status and message: %s', (exception) => {
    expect(() => handleError(exception, 'Fallback message')).toThrow(exception);
  });

  it('maps MongoDB duplicate key errors to 409', () => {
    const duplicateKey = Object.assign(new Error('E11000 duplicate key'), { code: 11000 });

    try {
      handleError(duplicateKey, 'Failed to create Pokemon');
      expect.unreachable('handleError should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getStatus()).toBe(409);
    }
  });

  it('logs unexpected errors and returns a generic 500 without internal details', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      handleError(new Error('database credentials leaked here'), 'Failed to load data');
      expect.unreachable('handleError should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect((error as HttpException).message).toBe('Failed to load data');
      expect((error as HttpException).message).not.toContain('credentials');
    }

    expect(log).toHaveBeenCalledOnce();
  });
});
