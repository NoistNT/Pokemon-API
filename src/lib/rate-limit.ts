import { ExecutionContext } from '@nestjs/common';
import {
  GLOBAL_RATE_LIMIT,
  RATE_LIMIT_TTL_MS,
  SEEDER_RATE_LIMIT,
  UPSTREAM_RATE_LIMIT,
  WRITE_RATE_LIMIT,
} from './constants';

export type RateLimitScope = 'global' | 'write' | 'upstream' | 'seeder';

export interface RateLimitConfig {
  ttl: number;
  global: number;
  write: number;
  upstream: number;
  seeder: number;
}

export const DEFAULT_RATE_LIMIT_CONFIG: RateLimitConfig = {
  ttl: RATE_LIMIT_TTL_MS,
  global: GLOBAL_RATE_LIMIT,
  write: WRITE_RATE_LIMIT,
  upstream: UPSTREAM_RATE_LIMIT,
  seeder: SEEDER_RATE_LIMIT,
};

export const RATE_LIMIT_CONFIG = Symbol('RATE_LIMIT_CONFIG');

const RATE_LIMIT_SCOPE_KEY = Symbol('RATE_LIMIT_SCOPE');

export const RateLimit = (scope: RateLimitScope): MethodDecorator => {
  return (_target, _propertyKey, descriptor) => {
    if (descriptor.value) {
      Reflect.defineMetadata(RATE_LIMIT_SCOPE_KEY, scope, descriptor.value);
    }
    return descriptor;
  };
};

export const getRateLimitScope = (context: ExecutionContext): RateLimitScope => {
  const handlerScope = Reflect.getMetadata(RATE_LIMIT_SCOPE_KEY, context.getHandler()) as
    RateLimitScope | undefined;
  return handlerScope ?? 'global';
};
