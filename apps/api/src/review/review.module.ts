import { Module } from '@nestjs/common';

import { AiModule } from '../ai/ai.module.js';
import { RateLimitModule } from '../rate-limit/rate-limit.module.js';
import { ReviewController } from './review.controller.js';
import { ReviewService } from './review.service.js';

@Module({
  imports: [AiModule, RateLimitModule],
  controllers: [ReviewController],
  providers: [ReviewService],
})
export class ReviewModule {}
