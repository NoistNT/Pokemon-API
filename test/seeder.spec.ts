import { INestApplication } from '@nestjs/common';
import { getModelToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SeederModule } from '../src/seeder/seeder.module';
import { TypeModule } from '../src/type/type.module';
import { BASE_URL } from './fixtures/pokeapi.fixtures';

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
  let mongo: MongoMemoryReplSet;
  let typeModel: Model<StoredType>;
  let pokemonModel: Model<StoredPokemon>;
  const originalBaseUrl = process.env.BASE_URL;
  const originalSeederKey = process.env.SEEDER_API_KEY;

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
      imports: [MongooseModule.forRoot(mongo.getUri()), SeederModule, TypeModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    typeModel = app.get(getModelToken('Type'));
    pokemonModel = app.get(getModelToken('Pokemon'));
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
    await pokemonModel.deleteMany({});
    await typeModel.deleteMany({});
    await typeModel.insertMany([
      { name: 'old', url: 'https://example.com/old-type/' },
    ]);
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
});
