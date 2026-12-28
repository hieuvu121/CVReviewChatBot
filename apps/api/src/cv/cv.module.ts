import { Module } from '@nestjs/common';

import { RateLimitModule } from '../rate-limit/rate-limit.module.js';
import { CvExtractService } from './cv-extract.service.js';
import { CvController } from './cv.controller.js';

@Module({
  imports: [RateLimitModule],
  controllers: [CvController],
  providers: [CvExtractService],
})
export class CvModule {}
