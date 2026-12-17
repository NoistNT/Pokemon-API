import { INestApplication } from '@nestjs/common';
import { getModelToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TypeModule } from '../src/type/type.module';

describe('Pokemon Types', () => {
  let app: INestApplication;
  let mongo: MongoMemoryServer;
  let typeModel: Model<unknown>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    const moduleRef = await Test.createTestingModule({
      imports: [MongooseModule.forRoot(mongo.getUri()), TypeModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    typeModel = app.get(getModelToken('Type'));
  });

  afterAll(async () => {
    await app.close();
    await mongo.stop();
  });

  beforeEach(async () => {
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
});
