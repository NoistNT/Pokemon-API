import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getServiceInfo() {
    return this.appService.getServiceInfo();
  }

  @Get('health')
  @SkipThrottle()
  getHealth() {
    return { status: 'ok' };
  }
}
