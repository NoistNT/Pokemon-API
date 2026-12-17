import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './app-throttler.guard';
import {
  GLOBAL_RATE_LIMIT,
  RATE_LIMIT_TTL_MS,
  SEEDER_RATE_LIMIT,
  UPSTREAM_RATE_LIMIT,
  WRITE_RATE_LIMIT,
} from './constants';
import { RATE_LIMIT_CONFIG } from './rate-limit';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: RATE_LIMIT_TTL_MS, limit: GLOBAL_RATE_LIMIT }])],
  providers: [
    {
      provide: RATE_LIMIT_CONFIG,
      useValue: {
        ttl: RATE_LIMIT_TTL_MS,
        global: GLOBAL_RATE_LIMIT,
        write: WRITE_RATE_LIMIT,
        upstream: UPSTREAM_RATE_LIMIT,
        seeder: SEEDER_RATE_LIMIT,
      },
    },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
})
export class RateLimitModule {}
