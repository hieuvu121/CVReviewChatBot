import { Module } from '@nestjs/common';

import { AiModule } from './ai/ai.module.js';
import { CvModule } from './cv/cv.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [AiModule, CvModule, HealthModule],
})
export class AppModule {}
