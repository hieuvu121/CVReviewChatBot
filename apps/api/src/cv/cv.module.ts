import { Module } from '@nestjs/common';

import { CvExtractService } from './cv-extract.service.js';
import { CvController } from './cv.controller.js';

@Module({
  controllers: [CvController],
  providers: [CvExtractService],
})
export class CvModule {}
