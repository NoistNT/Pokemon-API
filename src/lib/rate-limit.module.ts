import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './app-throttler.guard';
import { DEFAULT_RATE_LIMIT_CONFIG, RATE_LIMIT_CONFIG } from './rate-limit';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { ttl: DEFAULT_RATE_LIMIT_CONFIG.ttl, limit: DEFAULT_RATE_LIMIT_CONFIG.global },
    ]),
  ],
  providers: [
    { provide: RATE_LIMIT_CONFIG, useValue: DEFAULT_RATE_LIMIT_CONFIG },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
})
export class RateLimitModule {}
