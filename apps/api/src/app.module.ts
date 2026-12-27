import { Module } from '@nestjs/common';

import { AiModule } from './ai/ai.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [AiModule, HealthModule],
})
export class AppModule {}
