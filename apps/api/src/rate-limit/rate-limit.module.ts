import { Module } from '@nestjs/common';

import { AiRateLimitGuard, UploadRateLimitGuard } from './rate-limit.guards.js';
import { AI_LIMITER, UPLOAD_LIMITER, newAiLimiter, newUploadLimiter } from './rate-limits.js';

/** One limiter per bucket for the whole app: the review and the chat count together. */
@Module({
  providers: [
    { provide: AI_LIMITER, useFactory: newAiLimiter },
    { provide: UPLOAD_LIMITER, useFactory: newUploadLimiter },
    AiRateLimitGuard,
    UploadRateLimitGuard,
  ],
  exports: [AI_LIMITER, UPLOAD_LIMITER, AiRateLimitGuard, UploadRateLimitGuard],
})
export class RateLimitModule {}
