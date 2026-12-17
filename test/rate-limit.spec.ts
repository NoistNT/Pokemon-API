import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../src/app.setup';
import { RATE_LIMIT_CONFIG, RateLimitConfig } from '../src/lib/rate-limit';
import { BASE_URL } from './fixtures/pokeapi.fixtures';

const TEST_RATE_LIMITS: RateLimitConfig = {
  ttl: 60_000,
  global: 5,
  write: 2,
  upstream: 3,
  seeder: 1,
};

describe('Rate limiting', () => {
  let app: NestExpressApplication;
  let mongo: MongoMemoryServer;
  const originalEnv: Record<string, string | undefined> = {};
  const envKeys = ['MONGODB_URI', 'BASE_URL', 'CORS_ORIGIN', 'TOTAL_POKEMONS', 'SEEDER_API_KEY'];

  const req = {
    get: (path: string, ip: string) => request(app.getHttpServer()).get(path).set('X-Forwarded-For', ip),
    post: (path: string, ip: string) => request(app.getHttpServer()).post(path).set('X-Forwarded-For', ip),
    patch: (path: string, ip: string) => request(app.getHttpServer()).patch(path).set('X-Forwarded-For', ip),
    delete: (path: string, ip: string) =>
      request(app.getHttpServer()).delete(path).set('X-Forwarded-For', ip),
  };

  beforeAll(async () => {
    for (const key of envKeys) originalEnv[key] = process.env[key];
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri();
    process.env.BASE_URL = BASE_URL;
    process.env.CORS_ORIGIN = 'https://pokewiki.example.com';
    process.env.TOTAL_POKEMONS = '1281';
    process.env.SEEDER_API_KEY = 'rate-limit-test-key';

    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RATE_LIMIT_CONFIG)
      .useValue(TEST_RATE_LIMITS)
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (mongo) await mongo.stop();
    for (const key of envKeys) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  });

  it('applies the global limit to routes without an override and sets rate-limit headers', async () => {
    const ip = '198.51.100.10';
    const first = await req.get('/', ip);

    expect(first.status).toBe(200);
    expect(first.headers['x-ratelimit-limit']).toBe('5');
    expect(first.headers['x-ratelimit-remaining']).toBe('4');
    expect(first.headers['x-ratelimit-reset']).toBeDefined();

    for (let i = 0; i < 4; i += 1) {
      expect((await req.get('/', ip)).status).toBe(200);
    }

    const blocked = await req.get('/', ip);

    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('replaces the global limit with the write limit on write routes', async () => {
    const ip = '198.51.100.11';
    const first = await req.post('/pokemon', ip).send({});
    expect(first.status).toBe(400);
    expect(first.headers['x-ratelimit-limit']).toBe('2');

    expect((await req.post('/pokemon', ip).send({})).status).toBe(400);
    expect((await req.post('/pokemon', ip).send({})).status).toBe(429);
  });

  it('applies the write limit to PATCH and DELETE Pokemon routes', async () => {
    const patchIp = '198.51.100.16';
    expect((await req.patch('/pokemon/0', patchIp).send({})).status).toBe(400);
    expect((await req.patch('/pokemon/0', patchIp).send({})).status).toBe(400);
    expect((await req.patch('/pokemon/0', patchIp).send({})).status).toBe(429);

    const deleteIp = '198.51.100.17';
    expect((await req.delete('/pokemon/0', deleteIp)).status).toBe(400);
    expect((await req.delete('/pokemon/0', deleteIp)).status).toBe(400);
    expect((await req.delete('/pokemon/0', deleteIp)).status).toBe(429);
  });

  it('replaces the global limit with the upstream limit on Upstream Pokemon routes', async () => {
    const ip = '198.51.100.12';
    const first = await req.get('/pokemon/upstream/0', ip);
    expect(first.status).toBe(400);
    expect(first.headers['x-ratelimit-limit']).toBe('3');

    expect((await req.get('/pokemon/upstream/0', ip)).status).toBe(400);
    expect((await req.get('/pokemon/upstream/0', ip)).status).toBe(400);
    expect((await req.get('/pokemon/upstream/0', ip)).status).toBe(429);
  });

  it('replaces the global limit with the seeder limit on POST /seeder', async () => {
    const ip = '198.51.100.13';
    const first = await req.post('/seeder', ip);
    expect(first.status).toBe(403);
    expect(first.headers['x-ratelimit-limit']).toBe('1');
    expect((await req.post('/seeder', ip)).status).toBe(429);
  });

  it('tracks distinct clients by their forwarded IP behind the proxy', async () => {
    const first = await req.post('/seeder', '198.51.100.14');
    expect(first.status).toBe(403);
    expect((await req.post('/seeder', '198.51.100.14')).status).toBe(429);

    const otherClient = await req.post('/seeder', '198.51.100.15');
    expect(otherClient.status).toBe(403);
  });
});
