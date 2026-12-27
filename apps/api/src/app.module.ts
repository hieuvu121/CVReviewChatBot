import { Module } from '@nestjs/common';

import { CvModule } from './cv/cv.module.js';
import { HealthModule } from './health/health.module.js';
import { ReviewModule } from './review/review.module.js';

@Module({
  imports: [CvModule, HealthModule, ReviewModule],
})
export class AppModule {}
