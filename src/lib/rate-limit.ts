import { ExecutionContext } from '@nestjs/common';

export type RateLimitScope = 'global' | 'write' | 'upstream' | 'seeder';

export interface RateLimitConfig {
  ttl: number;
  global: number;
  write: number;
  upstream: number;
  seeder: number;
}

export const RATE_LIMIT_CONFIG = Symbol('RATE_LIMIT_CONFIG');

const RATE_LIMIT_SCOPE_KEY = 'rateLimitScope';

export const RateLimit = (scope: RateLimitScope): MethodDecorator => {
  return (_target, _propertyKey, descriptor) => {
    if (descriptor.value) {
      Reflect.defineMetadata(RATE_LIMIT_SCOPE_KEY, scope, descriptor.value);
    }
    return descriptor;
  };
};

export const getRateLimitScope = (context: ExecutionContext): RateLimitScope => {
  const handler = context.getHandler();
  const classRef = context.getClass();
  const handlerScope = Reflect.getMetadata(RATE_LIMIT_SCOPE_KEY, handler) as RateLimitScope | undefined;
  const classScope = Reflect.getMetadata(RATE_LIMIT_SCOPE_KEY, classRef) as RateLimitScope | undefined;
  return handlerScope ?? classScope ?? 'global';
};
