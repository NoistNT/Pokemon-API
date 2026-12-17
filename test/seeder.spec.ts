import { Cache } from '@nestjs/cache-manager';
import { INestApplication } from '@nestjs/common';
import { getModelToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PokemonModule } from '../src/pokemon/pokemon.module';
import { SeederModule } from '../src/seeder/seeder.module';
import { TypeModule } from '../src/type/type.module';
import { BASE_URL, createRawPikachu } from './fixtures/pokeapi.fixtures';

const API_KEY = 'seeder-test-key';

interface StoredType {
  name: string;
  url: string;
}

interface StoredPokemon {
  name: string;
  types: Types.ObjectId[];
}

describe('Seeder', () => {
  let app: INestApplication;
  let cache: Cache;
  let mongo: MongoMemoryReplSet;
  let typeModel: Model<StoredType>;
  let pokemonModel: Model<StoredPokemon>;
  const originalBaseUrl = process.env.BASE_URL;
  const originalSeederKey = process.env.SEEDER_API_KEY;
  const rawPikachu = createRawPikachu();

  const mockTypeApi = () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/type`) {
        return {
          data: {
            results: [
              { name: 'fire', url: `${BASE_URL}/type/10/` },
              { name: 'water', url: `${BASE_URL}/type/11/` },
            ],
          },
        };
      }
      if (url === `${BASE_URL}/type/10/`) return { data: { name: 'fire' } };
      if (url === `${BASE_URL}/type/11/`) return { data: { name: 'water' } };
      throw new Error(`Unexpected URL ${url}`);
    });
  };

  const seedRequest = (apiKey: string | null = API_KEY) => {
    const req = request(app.getHttpServer()).post('/seeder');
    return apiKey === null ? req : req.set('x-api-key', apiKey);
  };

  beforeAll(async () => {
    process.env.BASE_URL = BASE_URL;
    process.env.SEEDER_API_KEY = API_KEY;
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const moduleRef = await Test.createTestingModule({
      imports: [MongooseModule.forRoot(mongo.getUri()), SeederModule, TypeModule, PokemonModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    typeModel = app.get(getModelToken('Type'));
    pokemonModel = app.get(getModelToken('Pokemon'));
    cache = app.get(Cache);
  });

  afterAll(async () => {
    if (app) await app.close();
    if (mongo) await mongo.stop();
    if (originalBaseUrl === undefined) delete process.env.BASE_URL;
    else process.env.BASE_URL = originalBaseUrl;
    if (originalSeederKey === undefined) delete process.env.SEEDER_API_KEY;
    else process.env.SEEDER_API_KEY = originalSeederKey;
  });

  beforeEach(async () => {
    await cache.clear();
    await pokemonModel.deleteMany({});
    await typeModel.deleteMany({});
    await typeModel.insertMany([{ name: 'old', url: 'https://example.com/old-type/' }]);
    vi.spyOn(axios, 'get');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('authorization', () => {
    it('rejects a missing API key with 403 and leaves Pokemon Types untouched', async () => {
      const res = await seedRequest(null);

      expect(res.status).toBe(403);
      expect(axios.get).not.toHaveBeenCalled();
      const list = await request(app.getHttpServer()).get('/type');
      expect(list.body).toHaveLength(1);
      expect(list.body[0].name).toBe('old');
    });

    it('rejects a wrong API key with 403 and leaves Pokemon Types untouched', async () => {
      const res = await seedRequest('wrong-key');

      expect(res.status).toBe(403);
      expect(axios.get).not.toHaveBeenCalled();
    });

    it.each([
      ['unset', undefined],
      ['empty', ''],
    ])('fails closed when SEEDER_API_KEY is %s', async (_label, configuredKey) => {
      if (configuredKey === undefined) delete process.env.SEEDER_API_KEY;
      else process.env.SEEDER_API_KEY = configuredKey;

      try {
        const res = await seedRequest('anything');

        expect(res.status).toBe(403);
        expect(axios.get).not.toHaveBeenCalled();
      } finally {
        process.env.SEEDER_API_KEY = API_KEY;
      }
    });
  });

  it('replaces stored Pokemon Types in a transaction and returns 201', async () => {
    mockTypeApi();

    const res = await seedRequest();

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      status: 201,
      message: 'Pokemon Types seeded successfully',
    });
    const list = await request(app.getHttpServer()).get('/type');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(2);
    expect(list.body).toEqual(
      expect.arrayContaining([
        { id: expect.any(String), name: 'fire', url: `${BASE_URL}/type/10/` },
        { id: expect.any(String), name: 'water', url: `${BASE_URL}/type/11/` },
      ]),
    );
    expect(list.body.some((type: { name: string }) => type.name === 'old')).toBe(false);
  });

  it('is idempotent when run twice', async () => {
    mockTypeApi();

    expect((await seedRequest()).status).toBe(201);
    expect((await seedRequest()).status).toBe(201);

    const list = await request(app.getHttpServer()).get('/type');
    expect(list.body).toHaveLength(2);
    expect(list.body.map((type: { name: string }) => type.name).sort()).toEqual(['fire', 'water']);
  });

  it('preserves Pokemon Type ids referenced by Local Pokemon across reseeding', async () => {
    const fire = await typeModel.create({
      name: 'fire',
      url: `${BASE_URL}/type/old-fire/`,
    });
    const fireId = fire._id.toString();
    const pokemon = await pokemonModel.create({ name: 'charmander', types: [fire._id] });
    mockTypeApi();

    const res = await seedRequest();

    expect(res.status).toBe(201);
    const list = await request(app.getHttpServer()).get('/type');
    expect(list.body).toHaveLength(2);
    expect(list.body).toEqual(
      expect.arrayContaining([
        { id: fireId, name: 'fire', url: `${BASE_URL}/type/10/` },
        { id: expect.any(String), name: 'water', url: `${BASE_URL}/type/11/` },
      ]),
    );
    const stored = await pokemonModel.findById(pokemon._id).lean().exec();
    expect(stored?.types.map((id) => id.toString())).toEqual([fireId]);
  });

  it('refuses to remove a Pokemon Type referenced by a Local Pokemon', async () => {
    const old = await typeModel.findOne({ name: 'old' }).lean().exec();
    expect(old).not.toBeNull();
    await pokemonModel.create({ name: 'charmander', types: [old!._id] });
    mockTypeApi();

    const res = await seedRequest();

    expect(res.status).toBe(409);
    const list = await request(app.getHttpServer()).get('/type');
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ id: old!._id.toString(), name: 'old' });
  });

  it('rejects malformed PokeAPI Pokemon Type data with 502 before writing', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/type`) {
        return {
          data: {
            results: [{ name: 'fire', url: `${BASE_URL}/type/10/` }],
          },
        };
      }
      if (url === `${BASE_URL}/type/10/`) return { data: {} };
      throw new Error(`Unexpected URL ${url}`);
    });

    const res = await seedRequest();

    expect(res.status).toBe(502);
    const list = await request(app.getHttpServer()).get('/type');
    expect(list.body).toHaveLength(1);
    expect(list.body[0].name).toBe('old');
  });

  it('rolls back the replacement when the write fails', async () => {
    mockTypeApi();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(typeModel, 'insertMany').mockRejectedValueOnce(new Error('simulated insert failure'));

    const res = await seedRequest();

    expect(res.status).toBe(500);
    const list = await request(app.getHttpServer()).get('/type');
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({
      name: 'old',
      url: 'https://example.com/old-type/',
    });
  });

  it('serves fresh Pokemon Type reads after Seeding despite a primed cache', async () => {
    const before = await request(app.getHttpServer()).get('/type');
    expect(before.body).toEqual([
      expect.objectContaining({ name: 'old', url: 'https://example.com/old-type/' }),
    ]);
    mockTypeApi();

    const res = await seedRequest();

    expect(res.status).toBe(201);
    const list = await request(app.getHttpServer()).get('/type');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(2);
    expect(list.body.map((type: { name: string }) => type.name).sort()).toEqual(['fire', 'water']);
    const fire = list.body.find((type: { name: string }) => type.name === 'fire');
    const single = await request(app.getHttpServer()).get(`/type/${fire.id}`);
    expect(single.status).toBe(200);
    expect(single.body).toEqual(fire);
  });

  it('preserves cached Upstream Pokemon reads across Seeding', async () => {
    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/pokemon/pikachu`) return { data: rawPikachu };
      if (url === `${BASE_URL}/type`) {
        return {
          data: {
            results: [
              { name: 'fire', url: `${BASE_URL}/type/10/` },
              { name: 'water', url: `${BASE_URL}/type/11/` },
            ],
          },
        };
      }
      if (url === `${BASE_URL}/type/10/`) return { data: { name: 'fire' } };
      if (url === `${BASE_URL}/type/11/`) return { data: { name: 'water' } };
      throw new Error(`Unexpected URL ${url}`);
    });

    const first = await request(app.getHttpServer()).get('/pokemon/upstream/pikachu');
    expect(first.status).toBe(200);

    expect((await seedRequest()).status).toBe(201);
    vi.mocked(axios.get).mockClear();

    const second = await request(app.getHttpServer()).get('/pokemon/upstream/pikachu');

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(axios.get).not.toHaveBeenCalled();
  });

  it('keeps cached Pokemon Type reads valid when Seeding rolls back', async () => {
    const before = await request(app.getHttpServer()).get('/type');
    expect(before.body[0].url).toBe('https://example.com/old-type/');
    await typeModel.updateMany({ name: 'old' }, { $set: { url: 'https://example.com/changed/' } });
    const old = await typeModel.findOne({ name: 'old' }).lean().exec();
    await pokemonModel.create({ name: 'charmander', types: [old!._id] });
    mockTypeApi();

    const res = await seedRequest();

    expect(res.status).toBe(409);
    const after = await request(app.getHttpServer()).get('/type');
    expect(after.status).toBe(200);
    expect(after.body).toEqual(before.body);
    expect(after.body[0].url).toBe('https://example.com/old-type/');
  });

  it('caps concurrent PokeAPI Pokemon Type detail fetches during Seeding', async () => {
    const count = 14;
    let active = 0;
    let maxActive = 0;

    vi.mocked(axios.get).mockImplementation(async (url: string) => {
      if (url === `${BASE_URL}/type`) {
        return {
          data: {
            results: Array.from({ length: count }, (_, index) => ({
              name: `type${index}`,
              url: `${BASE_URL}/type/${index}/`,
            })),
          },
        };
      }
      const detail = url.match(new RegExp(`^${BASE_URL}/type/(\\d+)/$`));
      if (detail) {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 15));
        active -= 1;
        return { data: { name: `type${detail[1]}` } };
      }
      throw new Error(`Unexpected URL ${url}`);
    });

    const res = await seedRequest();

    expect(res.status).toBe(201);
    const list = await request(app.getHttpServer()).get('/type');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(count);
    expect(maxActive).toBe(6);
  });

  it('keeps cached Pokemon Type reads valid when Seeding fails', async () => {
    const before = await request(app.getHttpServer()).get('/type');
    expect(before.body[0].url).toBe('https://example.com/old-type/');
    await typeModel.updateMany({ name: 'old' }, { $set: { url: 'https://example.com/changed/' } });
    vi.mocked(axios.get).mockRejectedValue(new Error('PokeAPI unavailable'));

    const res = await seedRequest();

    expect(res.status).toBe(502);
    const after = await request(app.getHttpServer()).get('/type');
    expect(after.status).toBe(200);
    expect(after.body).toEqual(before.body);
    expect(after.body[0].url).toBe('https://example.com/old-type/');
  });
});
