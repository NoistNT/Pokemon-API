import { INestApplication } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PokemonModule } from '../src/pokemon/pokemon.module';

const BASE_URL = 'https://pokeapi.co/api/v2';

const rawPikachu = {
  id: 25,
  name: 'pikachu',
  sprites: {
    front_default: 'https://raw.githubusercontent.com/front.png',
    other: { home: { front_default: 'https://raw.githubusercontent.com/home.png' } },
  },
  stats: [
    { base_stat: 35, stat: { name: 'hp' } },
    { base_stat: 55, stat: { name: 'attack' } },
    { base_stat: 40, stat: { name: 'defense' } },
    { base_stat: 90, stat: { name: 'speed' } },
    { base_stat: 50, stat: { name: 'special-attack' } },
  ],
  types: [{ type: { name: 'electric' } }],
  height: 4,
  weight: 60,
};

const rawBulbasaur = {
  id: 1,
  name: 'bulbasaur',
  sprites: {
    front_default: 'https://raw.githubusercontent.com/bulbasaur-front.png',
    other: { home: { front_default: 'https://raw.githubusercontent.com/bulbasaur-home.png' } },
  },
  stats: [
    { base_stat: 45, stat: { name: 'hp' } },
    { base_stat: 49, stat: { name: 'attack' } },
    { base_stat: 49, stat: { name: 'defense' } },
    { base_stat: 45, stat: { name: 'speed' } },
  ],
  types: [{ type: { name: 'grass' } }, { type: { name: 'poison' } }],
  height: 7,
  weight: 69,
};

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

describe('Upstream Pokemon', () => {
  let app: INestApplication;
  let mongo: MongoMemoryServer;
  const originalBaseUrl = process.env.BASE_URL;

  beforeAll(async () => {
    process.env.BASE_URL = BASE_URL;
    mongo = await MongoMemoryServer.create();
    const moduleRef = await Test.createTestingModule({
      imports: [MongooseModule.forRoot(mongo.getUri()), PokemonModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await mongo.stop();
    if (originalBaseUrl === undefined) delete process.env.BASE_URL;
    else process.env.BASE_URL = originalBaseUrl;
  });

  beforeEach(() => {
    vi.spyOn(axios, 'get');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists Upstream Pokemon as normalized DTOs', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon?limit=40`) {
        return { data: { results: [{ name: 'pikachu' }, { name: 'bulbasaur' }] } };
      }
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      if (url === `${BASE_URL}/pokemon/bulbasaur`) return { data: rawBulbasaur };
      throw new Error(`Unexpected URL ${url}`);
    });

    const res = await request(app.getHttpServer()).get('/pokemon/upstream');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([expectedPikachu, expectedBulbasaur]);
    for (const pokemon of res.body) {
      expect(pokemon).not.toHaveProperty('_id');
      expect(pokemon).not.toHaveProperty('__v');
    }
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

  it.each(['0', '-1', 'pikachu!', 'bad_name'])(
    'rejects invalid upstream identifier %s with 400 without calling PokeAPI',
    async (idOrName) => {
      const res = await request(app.getHttpServer()).get(
        `/pokemon/upstream/${encodeURIComponent(idOrName)}`,
      );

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
