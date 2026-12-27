import type { CvExtractResponse } from '@cv-review/shared';
import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { AppError } from '../common/errors/app-error.js';
import { UploadRateLimitGuard } from '../rate-limit/rate-limit.guards.js';
import { CvExtractService } from './cv-extract.service.js';
import { CvUploadInterceptor } from './cv-upload.interceptor.js';

/** `POST /api/cv/extract` (docs/design/API.md). The file is read in memory and never stored. */
@Controller('cv')
export class CvController {
  constructor(private readonly cvExtract: CvExtractService) {}

  @Post('extract')
  @HttpCode(HttpStatus.OK)
  // Guards run before interceptors: an IP over the limit is refused before the upload is read.
  @UseGuards(UploadRateLimitGuard)
  @UseInterceptors(CvUploadInterceptor)
  extract(@UploadedFile() file: Express.Multer.File | undefined): Promise<CvExtractResponse> {
    if (!file) {
      throw new AppError('invalid_input', 'Please choose a PDF file to upload.');
    }
    return this.cvExtract.extract({ fileName: file.originalname, bytes: file.buffer });
  }
}
