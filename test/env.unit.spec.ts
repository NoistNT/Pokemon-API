import { describe, expect, it } from 'vitest';
import { validateEnv } from '../src/lib/env';

const validConfig = () => ({
  MONGODB_URI: 'mongodb://localhost:27017/pokemon',
  BASE_URL: 'https://pokeapi.co/api/v2',
  CORS_ORIGIN: 'https://pokewiki.example.com',
  TOTAL_POKEMONS: '1281',
  SEEDER_API_KEY: 'super-secret-key',
});

describe('validateEnv', () => {
  it('accepts a valid environment and returns normalized config', () => {
    const result = validateEnv({ ...validConfig(), CORS_ORIGIN: '  HTTPS://PokeWiki.Example.com:443/  ' });

    expect(result).toMatchObject({
      MONGODB_URI: 'mongodb://localhost:27017/pokemon',
      BASE_URL: 'https://pokeapi.co/api/v2',
      CORS_ORIGIN: 'https://pokewiki.example.com',
      TOTAL_POKEMONS: '1281',
      SEEDER_API_KEY: 'super-secret-key',
    });
  });

  it.each(['MONGODB_URI', 'BASE_URL', 'CORS_ORIGIN', 'TOTAL_POKEMONS', 'SEEDER_API_KEY'])(
    'rejects a missing %s',
    (key) => {
      const config = validConfig() as Record<string, unknown>;
      delete config[key];

      expect(() => validateEnv(config)).toThrow(key);
    },
  );

  it.each(['', '   '])('rejects an empty %s value without echoing secrets', (blank) => {
    const config = { ...validConfig(), SEEDER_API_KEY: blank };

    expect(() => validateEnv(config)).toThrow('SEEDER_API_KEY');
  });

  it.each(['not-a-mongo-uri', 'http://localhost:27017/pokemon', 'postgres://localhost:5432/pokemon'])(
    'rejects invalid MONGODB_URI %s',
    (uri) => {
      expect(() => validateEnv({ ...validConfig(), MONGODB_URI: uri })).toThrow('MONGODB_URI');
    },
  );

  it.each(['not-a-url', 'ftp://pokeapi.co/api/v2', 'file:///etc/passwd'])(
    'rejects invalid BASE_URL %s',
    (url) => {
      expect(() => validateEnv({ ...validConfig(), BASE_URL: url })).toThrow('BASE_URL');
    },
  );

  it.each(['not-a-url', 'ftp://frontend.example.com', 'file:///etc/passwd', ''])(
    'rejects invalid CORS_ORIGIN %s',
    (url) => {
      expect(() => validateEnv({ ...validConfig(), CORS_ORIGIN: url })).toThrow('CORS_ORIGIN');
    },
  );

  it('accepts an http CORS_ORIGIN', () => {
    const result = validateEnv({ ...validConfig(), CORS_ORIGIN: 'http://localhost:5173' });

    expect(result.CORS_ORIGIN).toBe('http://localhost:5173');
  });

  it.each(['0', '-1', '1.5', 'abc', '1281abc', ''])('rejects invalid TOTAL_POKEMONS %s', (value) => {
    expect(() => validateEnv({ ...validConfig(), TOTAL_POKEMONS: value })).toThrow('TOTAL_POKEMONS');
  });

  it('does not include secret values in validation errors', () => {
    const config = { ...validConfig(), TOTAL_POKEMONS: 'bad', SEEDER_API_KEY: 'do-not-leak-me' };

    expect(() => validateEnv(config)).toThrow('TOTAL_POKEMONS');
    try {
      validateEnv(config);
    } catch (error) {
      expect((error as Error).message).not.toContain('do-not-leak-me');
    }
  });
});
