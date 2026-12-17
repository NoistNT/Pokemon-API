import { Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerRequest,
  ThrottlerStorage,
  getOptionsToken,
  getStorageToken,
} from '@nestjs/throttler';
import { RATE_LIMIT_CONFIG, RateLimitConfig, getRateLimitScope } from './rate-limit';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  constructor(
    @Inject(getOptionsToken()) options: ThrottlerModuleOptions,
    @Inject(getStorageToken()) storageService: ThrottlerStorage,
    reflector: Reflector,
    @Inject(RATE_LIMIT_CONFIG) private readonly rateLimitConfig: RateLimitConfig,
  ) {
    super(options, storageService, reflector);
  }

  protected async handleRequest(request: ThrottlerRequest): Promise<boolean> {
    const scope = getRateLimitScope(request.context);
    const limit = this.rateLimitConfig[scope];
    const ttl = this.rateLimitConfig.ttl;
    return super.handleRequest({
      ...request,
      limit,
      ttl,
      blockDuration: ttl,
      generateKey: (_context, tracker, name) => `${name}:${scope}:${tracker}`,
    });
  }
}
