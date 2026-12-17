import { describe, expect, it } from 'vitest';
import { paginationQuerySchema } from '../src/lib/validation';

describe('paginationQuerySchema', () => {
  it('defaults limit to 20 and offset to 0', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ limit: 20, offset: 0 });
  });

  it('parses string query values within bounds', () => {
    expect(paginationQuerySchema.parse({ limit: '100', offset: '5' })).toEqual({
      limit: 100,
      offset: 5,
    });
  });

  it.each([
    ['zero limit', { limit: '0' }],
    ['over max limit', { limit: '101' }],
    ['fractional limit', { limit: '1.5' }],
    ['non-numeric limit', { limit: 'abc' }],
    ['empty limit', { limit: '' }],
    ['repeated limit', { limit: ['1', '2'] }],
    ['unsafe limit', { limit: '9007199254740992' }],
    ['negative offset', { offset: '-1' }],
    ['fractional offset', { offset: '1.5' }],
    ['non-numeric offset', { offset: 'abc' }],
  ])('rejects %s', (_label, query) => {
    expect(paginationQuerySchema.safeParse(query).success).toBe(false);
  });
});
