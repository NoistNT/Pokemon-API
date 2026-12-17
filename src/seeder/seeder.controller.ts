import { createHash, timingSafeEqual } from 'node:crypto';
import { Controller, ForbiddenException, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { RateLimit } from '../lib/rate-limit';
import { SeedResponse } from './entities/seeder.entity';
import { SeederService } from './seeder.service';

@Controller('seeder')
export class SeederController {
  constructor(private readonly seederService: SeederService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RateLimit('seeder')
  async seed(@Headers('x-api-key') apiKey: string | undefined): Promise<SeedResponse> {
    const expectedKey = process.env.SEEDER_API_KEY;
    if (!expectedKey) {
      throw new ForbiddenException('Seeder API key is not configured');
    }
    if (!apiKey) {
      throw new ForbiddenException('Invalid API Key');
    }

    const expectedDigest = createHash('sha256').update(expectedKey).digest();
    const actualDigest = createHash('sha256').update(apiKey).digest();
    if (!timingSafeEqual(expectedDigest, actualDigest)) {
      throw new ForbiddenException('Invalid API Key');
    }

    return this.seederService.seed();
  }
}
