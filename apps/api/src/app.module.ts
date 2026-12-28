import { Module } from '@nestjs/common';

import { ChatModule } from './chat/chat.module.js';
import { CvModule } from './cv/cv.module.js';
import { HealthModule } from './health/health.module.js';
import { ReviewModule } from './review/review.module.js';

@Module({
  imports: [ChatModule, CvModule, HealthModule, ReviewModule],
})
export class AppModule {}
