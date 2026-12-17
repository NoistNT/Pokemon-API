import { INestApplication } from '@nestjs/common';
import { getModelToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PokemonModule } from '../src/pokemon/pokemon.module';

describe('Local Pokemon', () => {
  let app: INestApplication;
  let mongo: MongoMemoryServer;
  let typeModel: Model<unknown>;
  let pokemonModel: Model<unknown>;

  const seedTypes = async () => {
    await typeModel.deleteMany({});
    await typeModel.insertMany([
      { name: 'fire', url: 'https://pokeapi.co/api/v2/type/10/' },
      { name: 'water', url: 'https://pokeapi.co/api/v2/type/11/' },
      { name: 'grass', url: 'https://pokeapi.co/api/v2/type/12/' },
    ]);
  };

  const createPokemon = async (overrides: Record<string, unknown> = {}) => {
    const res = await request(app.getHttpServer())
      .post('/pokemon')
      .send({ name: 'Pikachu', types: ['fire'], ...overrides });
    return res;
  };

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    const moduleRef = await Test.createTestingModule({
      imports: [MongooseModule.forRoot(mongo.getUri()), PokemonModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    typeModel = app.get(getModelToken('Type'));
    pokemonModel = app.get(getModelToken('Pokemon'));
  });

  afterAll(async () => {
    await app.close();
    await mongo.stop();
  });

  beforeEach(async () => {
    await pokemonModel.deleteMany({});
    await seedTypes();
  });

  describe('POST /pokemon', () => {
    it('creates a local Pokemon with defaults and a normalized response DTO', async () => {
      const res = await createPokemon({ name: '  PIKACHU  ' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(String),
        pokeapiId: null,
        name: 'pikachu',
        image:
          'https://res.cloudinary.com/dsg5ofk4e/image/upload/v1709047835/pokewiki/60f684ec58ea6ded58112eac2324bfa8.webp',
        hp: 1,
        attack: 1,
        defense: 1,
        speed: 1,
        height: 1,
        weight: 1,
        types: [{ id: expect.any(String), name: 'fire' }],
        userCreated: true,
      });
      expect(res.body.id).toMatch(/^[0-9a-f]{24}$/);
      expect(res.body).not.toHaveProperty('_id');
      expect(res.body).not.toHaveProperty('createdAt');
      expect(res.body).not.toHaveProperty('updatedAt');
      expect(res.body).not.toHaveProperty('__v');
    });

    it('creates a Pokemon with supplied stats and two types', async () => {
      const res = await createPokemon({
        name: 'Squirtle',
        hp: 44,
        attack: 48,
        defense: 65,
        speed: 43,
        height: 5,
        weight: 90,
        types: ['water', 'grass'],
      });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        pokeapiId: null,
        name: 'squirtle',
        hp: 44,
        attack: 48,
        defense: 65,
        speed: 43,
        height: 5,
        weight: 90,
        types: [{ name: 'water' }, { name: 'grass' }],
        userCreated: true,
      });
      expect(res.body.types).toHaveLength(2);
      expect(res.body.types.every((t: { id: string }) => /^[0-9a-f]{24}$/.test(t.id))).toBe(true);
    });

    it('rejects duplicate names case-insensitively with 409', async () => {
      expect((await createPokemon({ name: 'Pikachu' })).status).toBe(201);
      const duplicate = await createPokemon({ name: '  PiKaChU ' });

      expect(duplicate.status).toBe(409);
      expect(await pokemonModel.countDocuments()).toBe(1);
    });

    it('rejects unknown type names with 400 and writes nothing', async () => {
      const res = await createPokemon({ types: ['fire', 'psychic'] });

      expect(res.status).toBe(400);
      expect(await pokemonModel.countDocuments()).toBe(0);
    });

    it.each([
      ['missing name', { name: undefined }],
      ['short name', { name: 'a' }],
      ['empty types', { types: [] }],
      ['more than two types', { types: ['fire', 'water', 'grass'] }],
      ['duplicate types', { types: ['fire', 'fire'] }],
      ['fractional stat', { hp: 1.5 }],
      ['out-of-range stat', { attack: 1000 }],
      ['invalid image URL', { image: 'not-a-url' }],
      ['unknown field', { type: 'fire' }],
    ])('rejects %s with a structured 400 instead of a 500', async (_label, overrides) => {
      const res = await createPokemon(overrides);

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Validation failed');
      expect(res.body.errors).toBeDefined();
      expect(await pokemonModel.countDocuments()).toBe(0);
    });

    it('rejects client-supplied identity and ownership fields', async () => {
      const res = await createPokemon({ id: 'client-id', userCreated: false });

      expect(res.status).toBe(400);
      expect(await pokemonModel.countDocuments()).toBe(0);
    });
  });

  describe('GET /pokemon', () => {
    it('lists local Pokemon as normalized DTOs in name order with pagination metadata', async () => {
      await createPokemon({ name: 'Charmander', types: ['fire'] });
      await createPokemon({ name: 'Bulbasaur', types: ['grass'] });

      const res = await request(app.getHttpServer()).get('/pokemon');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ total: 2, limit: 20, offset: 0 });
      expect(res.body.data.map((p: { name: string }) => p.name)).toEqual(['bulbasaur', 'charmander']);
      expect(res.body.data[0]).toMatchObject({
        id: expect.any(String),
        pokeapiId: null,
        userCreated: true,
      });
      expect(res.body.data[0]).not.toHaveProperty('_id');
    });

    it('returns an empty page when there are no local Pokemon', async () => {
      const res = await request(app.getHttpServer()).get('/pokemon');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: [], total: 0, limit: 20, offset: 0 });
    });

    it('paginates by limit and offset while keeping name order', async () => {
      for (const name of ['Squirtle', 'Charmander', 'Pikachu', 'Bulbasaur', 'Eevee']) {
        await createPokemon({ name });
      }

      const res = await request(app.getHttpServer()).get('/pokemon?limit=2&offset=1');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ total: 5, limit: 2, offset: 1 });
      expect(res.body.data.map((p: { name: string }) => p.name)).toEqual(['charmander', 'eevee']);
    });

    it('accepts the maximum limit of 100', async () => {
      const res = await request(app.getHttpServer()).get('/pokemon?limit=100');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ data: [], total: 0, limit: 100, offset: 0 });
    });

    it.each([
      ['zero limit', 'limit=0'],
      ['fractional limit', 'limit=1.5'],
      ['non-numeric limit', 'limit=abc'],
      ['empty limit', 'limit='],
      ['over max limit', 'limit=101'],
      ['repeated limit', 'limit=1&limit=2'],
      ['negative offset', 'offset=-1'],
      ['fractional offset', 'offset=1.5'],
      ['non-numeric offset', 'offset=abc'],
      ['empty offset', 'offset='],
    ])('rejects %s with 400', async (_label, query) => {
      const res = await request(app.getHttpServer()).get(`/pokemon?${query}`);

      expect(res.status).toBe(400);
    });

    it('does not cache Local Pokemon list reads', async () => {
      const first = await request(app.getHttpServer()).get('/pokemon');
      expect(first.body.total).toBe(0);

      await createPokemon({ name: 'Pikachu' });
      const second = await request(app.getHttpServer()).get('/pokemon');
      expect(second.body).toMatchObject({ total: 1, limit: 20, offset: 0 });

      await pokemonModel.deleteMany({});
      const third = await request(app.getHttpServer()).get('/pokemon');
      expect(third.body.total).toBe(0);
    });
  });

  describe('GET /pokemon/:id', () => {
    it('returns a local Pokemon by Mongo id', async () => {
      const created = await createPokemon({ name: 'Charmander' });
      const res = await request(app.getHttpServer()).get(`/pokemon/${created.body.id}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual(created.body);
    });

    it('returns 400 for a malformed id', async () => {
      const res = await request(app.getHttpServer()).get('/pokemon/not-an-object-id');

      expect(res.status).toBe(400);
    });

    it('returns 404 for a missing local Pokemon', async () => {
      const res = await request(app.getHttpServer()).get('/pokemon/507f1f77bcf86cd799439011');

      expect(res.status).toBe(404);
    });
  });

  describe('GET /pokemon/name/:name', () => {
    it('finds a local Pokemon by normalized name', async () => {
      const created = await createPokemon({ name: 'Charmander' });
      const res = await request(app.getHttpServer()).get('/pokemon/name/CHARMANDER');

      expect(res.status).toBe(200);
      expect(res.body).toEqual(created.body);
    });

    it('returns 404 when no local Pokemon has that name', async () => {
      const res = await request(app.getHttpServer()).get('/pokemon/name/missingno');

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /pokemon/:id', () => {
    it('updates every mutable field and returns the normalized DTO', async () => {
      const created = await createPokemon({
        name: 'Charmander',
        hp: 39,
        attack: 52,
        defense: 43,
        speed: 65,
        height: 6,
        weight: 85,
        types: ['fire'],
      });

      const res = await request(app.getHttpServer())
        .patch(`/pokemon/${created.body.id}`)
        .send({
          name: 'Charizard',
          image: 'https://example.com/charizard.png',
          hp: 78,
          attack: 84,
          defense: 78,
          speed: 100,
          height: 17,
          weight: 905,
          types: ['fire', 'water'],
        });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: created.body.id,
        pokeapiId: null,
        name: 'charizard',
        image: 'https://example.com/charizard.png',
        hp: 78,
        attack: 84,
        defense: 78,
        speed: 100,
        height: 17,
        weight: 905,
        userCreated: true,
      });
      expect(res.body.types.map((t: { name: string }) => t.name)).toEqual(['fire', 'water']);
    });

    it('changes only supplied fields without applying defaults', async () => {
      const created = await createPokemon({
        name: 'Charmander',
        hp: 39,
        attack: 52,
        defense: 43,
        speed: 65,
        types: ['fire'],
      });

      const res = await request(app.getHttpServer())
        .patch(`/pokemon/${created.body.id}`)
        .send({ name: 'Charmeleon' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        name: 'charmeleon',
        hp: 39,
        attack: 52,
        defense: 43,
        speed: 65,
        types: [{ name: 'fire' }],
      });
    });

    it('rejects unknown types with 400 and leaves the record unchanged', async () => {
      const created = await createPokemon({ name: 'Charmander', hp: 39, types: ['fire'] });

      const res = await request(app.getHttpServer())
        .patch(`/pokemon/${created.body.id}`)
        .send({ hp: 80, types: ['water', 'psychic'] });

      expect(res.status).toBe(400);
      const after = await request(app.getHttpServer()).get(`/pokemon/${created.body.id}`);
      expect(after.body).toMatchObject({ hp: 39, types: [{ name: 'fire' }] });
    });

    it('rejects renaming to an existing name with 409', async () => {
      await createPokemon({ name: 'Charmander' });
      const other = await createPokemon({ name: 'Squirtle', types: ['water'] });

      const res = await request(app.getHttpServer())
        .patch(`/pokemon/${other.body.id}`)
        .send({ name: 'charmander' });

      expect(res.status).toBe(409);
    });

    it('returns 400 for malformed ids and invalid payloads', async () => {
      const malformed = await request(app.getHttpServer()).patch('/pokemon/nope').send({ hp: 10 });
      expect(malformed.status).toBe(400);

      const created = await createPokemon();
      const invalid = await request(app.getHttpServer())
        .patch(`/pokemon/${created.body.id}`)
        .send({ types: [] });
      expect(invalid.status).toBe(400);
      expect(invalid.body.message).toBe('Validation failed');
    });

    it('returns 404 for a missing local Pokemon', async () => {
      const res = await request(app.getHttpServer())
        .patch('/pokemon/507f1f77bcf86cd799439011')
        .send({ hp: 10 });

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /pokemon/:id', () => {
    it('deletes a local Pokemon with 204 and no body', async () => {
      const created = await createPokemon();

      const res = await request(app.getHttpServer()).delete(`/pokemon/${created.body.id}`);

      expect(res.status).toBe(204);
      expect(res.text).toBe('');
      expect((await request(app.getHttpServer()).get(`/pokemon/${created.body.id}`)).status).toBe(404);
    });

    it('returns 400 for malformed ids and 404 for missing Pokemon', async () => {
      expect((await request(app.getHttpServer()).delete('/pokemon/nope')).status).toBe(400);
      expect((await request(app.getHttpServer()).delete('/pokemon/507f1f77bcf86cd799439011')).status).toBe(
        404,
      );
    });
  });
});
