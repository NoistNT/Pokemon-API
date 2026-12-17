import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mapPokeApiPokemon, UpstreamDataError } from '../src/pokeapi/pokeapi.mapper';
import { isValidUrlForApi } from '../src/lib/utils';
import { BASE_URL, createRawPikachu } from './fixtures/pokeapi.fixtures';

type RawPokeApiPokemon = ReturnType<typeof createRawPikachu>;

describe('mapPokeApiPokemon', () => {
  it('maps a PokeAPI Pokemon payload to the domain model', () => {
    expect(mapPokeApiPokemon(createRawPikachu())).toEqual({
      pokeapiId: 25,
      name: 'pikachu',
      image: 'https://raw.githubusercontent.com/home.png',
      hp: 35,
      attack: 55,
      defense: 40,
      speed: 90,
      height: 4,
      weight: 60,
      types: [{ name: 'electric' }],
    });
  });

  it('falls back to front_default when the home sprite is missing', () => {
    const payload = createRawPikachu();
    payload.sprites.other.home.front_default = null as unknown as string;

    expect(mapPokeApiPokemon(payload).image).toBe('https://raw.githubusercontent.com/front.png');
  });

  it.each([
    ['missing id', (p: RawPokeApiPokemon) => ({ ...p, id: undefined })],
    ['missing name', (p: RawPokeApiPokemon) => ({ ...p, name: '' })],
    ['missing sprites', (p: RawPokeApiPokemon) => ({ ...p, sprites: undefined })],
    ['missing Pokemon Type data', (p: RawPokeApiPokemon) => ({ ...p, types: [] })],
    [
      'missing required stat',
      (p: RawPokeApiPokemon) => ({
        ...p,
        stats: p.stats.filter((stat) => stat.stat.name !== 'speed'),
      }),
    ],
    [
      'invalid stat value',
      (p: RawPokeApiPokemon) => ({
        ...p,
        stats: p.stats.map((stat) =>
          stat.stat.name === 'attack' ? { ...stat, base_stat: 0 } : stat,
        ),
      }),
    ],
  ])('rejects malformed payload: %s', (_label, mutate) => {
    expect(() => mapPokeApiPokemon(mutate(createRawPikachu()))).toThrow(UpstreamDataError);
  });
});

describe('isValidUrlForApi', () => {
  const originalBaseUrl = process.env.BASE_URL;

  beforeAll(() => {
    process.env.BASE_URL = BASE_URL;
  });

  afterAll(() => {
    if (originalBaseUrl === undefined) delete process.env.BASE_URL;
    else process.env.BASE_URL = originalBaseUrl;
  });

  it.each([
    'https://pokeapi.co/api/v2',
    'https://pokeapi.co/api/v2/',
    'https://pokeapi.co/api/v2/pokemon/25',
    'https://pokeapi.co/api/v2/type?limit=10',
  ])('accepts URLs under the configured base URL: %s', (url) => {
    expect(isValidUrlForApi(url)).toBe(true);
  });

  it.each([
    'https://evil.example/api/v2/pokemon/25',
    'http://pokeapi.co/api/v2/pokemon/25',
    'https://pokeapi.co/api/v2evil/pokemon/25',
    'https://pokeapi.co/api/v2/../secret',
    'https://user:pass@pokeapi.co/api/v2/pokemon/25',
    'https://pokeapi.co:444/api/v2/pokemon/25',
    'not-a-url',
  ])('rejects unsafe or unrelated URLs: %s', (url) => {
    expect(isValidUrlForApi(url)).toBe(false);
  });

  it('rejects everything when BASE_URL is not configured', () => {
    delete process.env.BASE_URL;
    expect(isValidUrlForApi('https://pokeapi.co/api/v2/pokemon/25')).toBe(false);
  });
});
