import { Cache } from '@nestjs/cache-manager';
import { INestApplication } from '@nestjs/common';
import { getModelToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TYPE_CACHE_TTL } from '../src/type/type-cache';
import { TypeModule } from '../src/type/type.module';

const TEST_CACHE_TTL_MS = 500;

describe('Pokemon Types', () => {
  let app: INestApplication;
  let cache: Cache;
  let mongo: MongoMemoryServer;
  let typeModel: Model<unknown>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    const moduleRef = await Test.createTestingModule({
      imports: [MongooseModule.forRoot(mongo.getUri()), TypeModule],
    })
      .overrideProvider(TYPE_CACHE_TTL)
      .useValue(TEST_CACHE_TTL_MS)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
    typeModel = app.get(getModelToken('Type'));
    cache = app.get(Cache);
  });

  afterAll(async () => {
    await app.close();
    await mongo.stop();
  });

  beforeEach(async () => {
    await cache.clear();
    await typeModel.deleteMany({});
    await typeModel.insertMany([
      { name: 'fire', url: 'https://pokeapi.co/api/v2/type/10/' },
      { name: 'water', url: 'https://pokeapi.co/api/v2/type/11/' },
    ]);
  });

  it('lists Pokemon Types as normalized DTOs without internal fields', async () => {
    const res = await request(app.getHttpServer()).get('/type');

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body).toEqual(
      expect.arrayContaining([
        { id: expect.any(String), name: 'fire', url: 'https://pokeapi.co/api/v2/type/10/' },
        { id: expect.any(String), name: 'water', url: 'https://pokeapi.co/api/v2/type/11/' },
      ]),
    );
    for (const type of res.body) {
      expect(type.id).toMatch(/^[0-9a-f]{24}$/);
      expect(type).not.toHaveProperty('_id');
      expect(type).not.toHaveProperty('createdAt');
      expect(type).not.toHaveProperty('updatedAt');
      expect(type).not.toHaveProperty('__v');
    }
  });

  it('returns a Pokemon Type by Mongo id', async () => {
    const type = await typeModel.findOne({ name: 'fire' }).lean().exec();
    const id = (type as { _id: { toString: () => string } })._id.toString();

    const res = await request(app.getHttpServer()).get(`/type/${id}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id,
      name: 'fire',
      url: 'https://pokeapi.co/api/v2/type/10/',
    });
  });

  it('returns 400 for a malformed Type id', async () => {
    const res = await request(app.getHttpServer()).get('/type/not-an-object-id');

    expect(res.status).toBe(400);
  });

  it('returns 404 for a missing Type id', async () => {
    const res = await request(app.getHttpServer()).get('/type/507f1f77bcf86cd799439011');

    expect(res.status).toBe(404);
  });

  it('serves cached Pokemon Type list reads', async () => {
    const first = await request(app.getHttpServer()).get('/type');
    expect(first.status).toBe(200);
    expect(first.body).toHaveLength(2);

    await typeModel.deleteMany({});
    const second = await request(app.getHttpServer()).get('/type');

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });

  it('serves cached Pokemon Type single reads', async () => {
    const type = await typeModel.findOne({ name: 'fire' }).lean().exec();
    const id = (type as { _id: { toString: () => string } })._id.toString();

    const first = await request(app.getHttpServer()).get(`/type/${id}`);
    expect(first.status).toBe(200);

    await typeModel.deleteMany({});
    const second = await request(app.getHttpServer()).get(`/type/${id}`);

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });

  it('does not cache Pokemon Type 404 responses', async () => {
    const id = '507f1f77bcf86cd799439011';

    const missing = await request(app.getHttpServer()).get(`/type/${id}`);
    expect(missing.status).toBe(404);

    await typeModel.insertMany([{ _id: id, name: 'grass', url: 'https://pokeapi.co/api/v2/type/12/' }]);
    const found = await request(app.getHttpServer()).get(`/type/${id}`);

    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({ id, name: 'grass' });
  });

  it('refetches Pokemon Type reads after cache TTL expiry', async () => {
    const first = await request(app.getHttpServer()).get('/type');
    expect(first.body).toHaveLength(2);

    await typeModel.deleteMany({});
    await new Promise((resolve) => setTimeout(resolve, TEST_CACHE_TTL_MS + 100));
    const second = await request(app.getHttpServer()).get('/type');

    expect(second.status).toBe(200);
    expect(second.body).toEqual([]);
  });
});
