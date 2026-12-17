import { Cache } from '@nestjs/cache-manager';
import { INestApplication } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PokemonModule } from '../src/pokemon/pokemon.module';
import { POKEAPI_CACHE_TTL } from '../src/pokeapi/pokeapi-cache';
import { BASE_URL, createRawBulbasaur, createRawPikachu } from './fixtures/pokeapi.fixtures';

const rawPikachu = createRawPikachu();
const rawBulbasaur = createRawBulbasaur();

const expectedPikachu = {
  id: null,
  pokeapiId: 25,
  name: 'pikachu',
  image: 'https://raw.githubusercontent.com/home.png',
  hp: 35,
  attack: 55,
  defense: 40,
  speed: 90,
  height: 4,
  weight: 60,
  types: [{ id: null, name: 'electric' }],
  userCreated: false,
};

const expectedBulbasaur = {
  id: null,
  pokeapiId: 1,
  name: 'bulbasaur',
  image: 'https://raw.githubusercontent.com/bulbasaur-home.png',
  hp: 45,
  attack: 49,
  defense: 49,
  speed: 45,
  height: 7,
  weight: 69,
  types: [
    { id: null, name: 'grass' },
    { id: null, name: 'poison' },
  ],
  userCreated: false,
};

const axiosFailure = (status?: number) =>
  Object.assign(new Error('PokeAPI failed'), {
    isAxiosError: true,
    response: status === undefined ? undefined : { status, data: {} },
    config: {},
  });

const TEST_CACHE_TTL_MS = 500;

describe('Upstream Pokemon', () => {
  let app: INestApplication;
  let cache: Cache;
  let mongo: MongoMemoryServer;
  const originalBaseUrl = process.env.BASE_URL;

  beforeAll(async () => {
    process.env.BASE_URL = BASE_URL;
    mongo = await MongoMemoryServer.create();
    const moduleRef = await Test.createTestingModule({
      imports: [MongooseModule.forRoot(mongo.getUri()), PokemonModule],
    })
      .overrideProvider(POKEAPI_CACHE_TTL)
      .useValue({ detail: TEST_CACHE_TTL_MS, list: TEST_CACHE_TTL_MS })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
    cache = app.get(Cache);
  });

  afterAll(async () => {
    await app.close();
    await mongo.stop();
    if (originalBaseUrl === undefined) delete process.env.BASE_URL;
    else process.env.BASE_URL = originalBaseUrl;
  });

  beforeEach(async () => {
    await cache.clear();
    vi.spyOn(axios, 'get');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists Upstream Pokemon as normalized DTOs with pagination metadata', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon?limit=20&offset=0`) {
        return {
          data: {
            count: 2,
            next: null,
            previous: null,
            results: [{ name: 'pikachu' }, { name: 'bulbasaur' }],
          },
        };
      }
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      if (url === `${BASE_URL}/pokemon/bulbasaur`) return { data: rawBulbasaur };
      throw new Error(`Unexpected URL ${url}`);
    });

    const res = await request(app.getHttpServer()).get('/pokemon/upstream');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [expectedPikachu, expectedBulbasaur],
      total: 2,
      limit: 20,
      offset: 0,
    });
    for (const pokemon of res.body.data) {
      expect(pokemon).not.toHaveProperty('_id');
      expect(pokemon).not.toHaveProperty('__v');
    }
  });

  it('passes limit and offset to PokeAPI and returns its total count', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon?limit=2&offset=5`) {
        return {
          data: {
            count: 1302,
            next: 'https://pokeapi.co/api/v2/pokemon?limit=2&offset=7',
            previous: 'https://pokeapi.co/api/v2/pokemon?limit=2&offset=3',
            results: [{ name: 'pikachu' }, { name: 'bulbasaur' }],
          },
        };
      }
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      if (url === `${BASE_URL}/pokemon/bulbasaur`) return { data: rawBulbasaur };
      throw new Error(`Unexpected URL ${url}`);
    });

    const res = await request(app.getHttpServer()).get('/pokemon/upstream?limit=2&offset=5');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [expectedPikachu, expectedBulbasaur],
      total: 1302,
      limit: 2,
      offset: 5,
    });
  });

  it.each([
    ['zero limit', 'limit=0'],
    ['fractional limit', 'limit=1.5'],
    ['non-numeric limit', 'limit=abc'],
    ['empty limit', 'limit='],
    ['over max limit', 'limit=101'],
    ['repeated limit', 'limit=1&limit=2'],
    ['negative offset', 'offset=-1'],
    ['non-numeric offset', 'offset=abc'],
  ])('rejects %s with 400 without calling PokeAPI', async (_label, query) => {
    const res = await request(app.getHttpServer()).get(`/pokemon/upstream?${query}`);

    expect(res.status).toBe(400);
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('maps malformed PokeAPI list payloads to 502', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: { results: [{ name: 'pikachu' }] } });

    const res = await request(app.getHttpServer()).get('/pokemon/upstream');

    expect(res.status).toBe(502);
  });

  it('finds an Upstream Pokemon by numeric PokeAPI id', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon/25`) return { data: rawPikachu };
      throw new Error(`Unexpected URL ${url}`);
    });

    const res = await request(app.getHttpServer()).get('/pokemon/upstream/25');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(expectedPikachu);
  });

  it('finds an Upstream Pokemon by normalized name', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      throw new Error(`Unexpected URL ${url}`);
    });

    const res = await request(app.getHttpServer()).get('/pokemon/upstream/PIKACHU');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(expectedPikachu);
  });

  it('serves repeated Upstream Pokemon detail reads from cache for the same normalized lookup', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      throw new Error(`Unexpected URL ${url}`);
    });

    const first = await request(app.getHttpServer()).get('/pokemon/upstream/PIKACHU');
    const second = await request(app.getHttpServer()).get('/pokemon/upstream/pikachu');

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(expectedPikachu);
    expect(axios.get).toHaveBeenCalledTimes(1);
  });

  it('caches Upstream Pokemon list pages by limit and offset', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon?limit=20&offset=0`) {
        return {
          data: {
            count: 2,
            next: null,
            previous: null,
            results: [{ name: 'pikachu' }, { name: 'bulbasaur' }],
          },
        };
      }
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      if (url === `${BASE_URL}/pokemon/bulbasaur`) return { data: rawBulbasaur };
      throw new Error(`Unexpected URL ${url}`);
    });

    const first = await request(app.getHttpServer()).get('/pokemon/upstream');
    const second = await request(app.getHttpServer()).get('/pokemon/upstream');

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(axios.get).toHaveBeenCalledTimes(3);
  });

  it('does not collide cache entries for different detail lookups or list pages', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon/25`) return { data: rawPikachu };
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      if (url === `${BASE_URL}/pokemon?limit=2&offset=0`) {
        return { data: { count: 2, next: null, previous: null, results: [{ name: 'pikachu' }] } };
      }
      if (url === `${BASE_URL}/pokemon?limit=2&offset=1`) {
        return { data: { count: 2, next: null, previous: null, results: [{ name: 'bulbasaur' }] } };
      }
      if (url === `${BASE_URL}/pokemon/bulbasaur`) return { data: rawBulbasaur };
      throw new Error(`Unexpected URL ${url}`);
    });

    expect((await request(app.getHttpServer()).get('/pokemon/upstream/25')).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/pokemon/upstream/pikachu')).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/pokemon/upstream?limit=2&offset=0')).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/pokemon/upstream?limit=2&offset=1')).status).toBe(200);

    expect(vi.mocked(axios.get).mock.calls.map(([url]) => url)).toEqual(
      expect.arrayContaining([
        `${BASE_URL}/pokemon/25`,
        `${BASE_URL}/pokemon/pikachu`,
        `${BASE_URL}/pokemon?limit=2&offset=0`,
        `${BASE_URL}/pokemon?limit=2&offset=1`,
      ]),
    );
  });

  it('does not cache Upstream Pokemon 404 or 502 responses', async () => {
    vi.mocked(axios.get).mockRejectedValueOnce(axiosFailure(404)).mockResolvedValueOnce({ data: rawPikachu });

    const missing = await request(app.getHttpServer()).get('/pokemon/upstream/pikachu');
    const found = await request(app.getHttpServer()).get('/pokemon/upstream/pikachu');

    expect(missing.status).toBe(404);
    expect(found.status).toBe(200);
    expect(axios.get).toHaveBeenCalledTimes(2);

    vi.mocked(axios.get).mockReset();
    vi.mocked(axios.get)
      .mockResolvedValueOnce({ data: { id: 25, name: 'pikachu' } })
      .mockResolvedValueOnce({ data: rawPikachu });

    const failed = await request(app.getHttpServer()).get('/pokemon/upstream/25');
    const recovered = await request(app.getHttpServer()).get('/pokemon/upstream/25');

    expect(failed.status).toBe(502);
    expect(recovered.status).toBe(200);
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('does not cache malformed Upstream Pokemon list responses', async () => {
    vi.mocked(axios.get)
      .mockResolvedValueOnce({ data: { results: [{ name: 'pikachu' }] } })
      .mockResolvedValueOnce({
        data: { count: 0, next: null, previous: null, results: [] },
      });

    const failed = await request(app.getHttpServer()).get('/pokemon/upstream');
    const recovered = await request(app.getHttpServer()).get('/pokemon/upstream');

    expect(failed.status).toBe(502);
    expect(recovered.status).toBe(200);
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('refetches Upstream Pokemon detail reads after cache TTL expiry', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      throw new Error(`Unexpected URL ${url}`);
    });

    expect((await request(app.getHttpServer()).get('/pokemon/upstream/pikachu')).status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, TEST_CACHE_TTL_MS + 100));
    expect((await request(app.getHttpServer()).get('/pokemon/upstream/pikachu')).status).toBe(200);

    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('refetches Upstream Pokemon list pages after cache TTL expiry', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon?limit=20&offset=0`) {
        return { data: { count: 0, next: null, previous: null, results: [] } };
      }
      throw new Error(`Unexpected URL ${url}`);
    });

    const first = await request(app.getHttpServer()).get('/pokemon/upstream');
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ data: [], total: 0, limit: 20, offset: 0 });

    await new Promise((resolve) => setTimeout(resolve, TEST_CACHE_TTL_MS + 100));
    const second = await request(app.getHttpServer()).get('/pokemon/upstream');
    expect(second.status).toBe(200);
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it('caps concurrent PokeAPI detail fetches when assembling an Upstream Pokemon list page', async () => {
    const names = Array.from({ length: 14 }, (_, index) => `mon${index}`);
    let active = 0;
    let maxActive = 0;

    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon?limit=14&offset=0`) {
        return {
          data: {
            count: names.length,
            next: null,
            previous: null,
            results: names.map((name) => ({ name })),
          },
        };
      }
      const detail = url.match(new RegExp(`^${BASE_URL}/pokemon/(mon\\d+)$`));
      if (detail) {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 15));
        active -= 1;
        const index = Number(detail[1].slice(3));
        return { data: { ...rawPikachu, id: index + 1, name: detail[1] } };
      }
      throw new Error(`Unexpected URL ${url}`);
    });

    const res = await request(app.getHttpServer()).get('/pokemon/upstream?limit=14');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(names.length);
    expect(res.body.data.map((pokemon: { name: string }) => pokemon.name)).toEqual(names);
    expect(maxActive).toBe(6);
  });

  it.each(['0', '-1', 'pikachu!', 'bad_name'])(
    'rejects invalid upstream identifier %s with 400 without calling PokeAPI',
    async (idOrName) => {
      const res = await request(app.getHttpServer()).get(`/pokemon/upstream/${encodeURIComponent(idOrName)}`);

      expect(res.status).toBe(400);
      expect(axios.get).not.toHaveBeenCalled();
    },
  );

  it('maps a missing upstream Pokemon to 404', async () => {
    vi.mocked(axios.get).mockRejectedValue(axiosFailure(404));

    const res = await request(app.getHttpServer()).get('/pokemon/upstream/9999');

    expect(res.status).toBe(404);
  });

  it.each([
    ['an upstream 500', axiosFailure(500)],
    ['a network error', axiosFailure()],
  ])('maps %s to 502', async (_label, failure) => {
    vi.mocked(axios.get).mockRejectedValue(failure);

    const res = await request(app.getHttpServer()).get('/pokemon/upstream/25');

    expect(res.status).toBe(502);
  });

  it('maps malformed PokeAPI payloads to 502', async () => {
    vi.mocked(axios.get).mockResolvedValue({ data: { id: 25, name: 'pikachu' } });

    const res = await request(app.getHttpServer()).get('/pokemon/upstream/25');

    expect(res.status).toBe(502);
  });
});
