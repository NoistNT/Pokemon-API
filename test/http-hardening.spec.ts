import { NestExpressApplication } from '@nestjs/platform-express';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../src/app.setup';
import { RATE_LIMIT_CONFIG, RateLimitConfig } from '../src/lib/rate-limit';
import { BASE_URL } from './fixtures/pokeapi.fixtures';

const CORS_ORIGIN = 'https://pokewiki.example.com';
const ENV_CORS_ORIGIN = '  HTTPS://PokeWiki.Example.com:443/  ';

const UNTHROTTLED_RATE_LIMITS: RateLimitConfig = {
  ttl: 60_000,
  global: 10_000,
  write: 10_000,
  upstream: 10_000,
  seeder: 10_000,
};

describe('HTTP hardening', () => {
  let app: NestExpressApplication;
  let mongo: MongoMemoryServer;
  let typeModel: Model<unknown>;
  const originalEnv: Record<string, string | undefined> = {};
  const envKeys = ['MONGODB_URI', 'BASE_URL', 'CORS_ORIGIN', 'TOTAL_POKEMONS', 'SEEDER_API_KEY'];

  beforeAll(async () => {
    for (const key of envKeys) originalEnv[key] = process.env[key];
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri();
    process.env.BASE_URL = BASE_URL;
    process.env.CORS_ORIGIN = ENV_CORS_ORIGIN;
    process.env.TOTAL_POKEMONS = '1281';
    process.env.SEEDER_API_KEY = 'http-hardening-test-key';

    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RATE_LIMIT_CONFIG)
      .useValue(UNTHROTTLED_RATE_LIMITS)
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    typeModel = app.get(getModelToken('Type'));
  });

  afterAll(async () => {
    if (app) await app.close();
    if (mongo) await mongo.stop();
    for (const key of envKeys) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  });

  it('applies Helmet default security headers to responses', async () => {
    const res = await request(app.getHttpServer()).get('/');

    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows only the configured CORS origin with credentials', async () => {
    const allowed = await request(app.getHttpServer()).get('/').set('Origin', CORS_ORIGIN);

    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(CORS_ORIGIN);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const disallowed = await request(app.getHttpServer()).get('/').set('Origin', 'https://evil.example.com');

    expect(disallowed.status).toBe(200);
    expect(disallowed.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('keeps the existing CORS methods on preflight requests', async () => {
    const res = await request(app.getHttpServer())
      .options('/pokemon')
      .set('Origin', CORS_ORIGIN)
      .set('Access-Control-Request-Method', 'POST');

    expect(res.headers['access-control-allow-methods']).toBe('GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('gzip-compresses responses larger than 1KB when the client accepts gzip', async () => {
    await typeModel.insertMany(
      Array.from({ length: 20 }, (_, index) => ({
        name: `gziptype${index}`,
        url: `https://pokeapi.co/api/v2/type/${index}/`,
      })),
    );

    const res = await request(app.getHttpServer()).get('/type').set('Accept-Encoding', 'gzip');

    expect(res.status).toBe(200);
    expect(res.headers['content-encoding']).toBe('gzip');
  });
});
