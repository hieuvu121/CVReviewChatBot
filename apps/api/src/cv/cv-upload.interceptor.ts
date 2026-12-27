import { LIMITS } from '@cv-review/shared';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Observable } from 'rxjs';

import { AppError } from '../common/errors/app-error.js';
import { CV_ERROR_MESSAGES } from './cv-extract.service.js';

/** Multer keeps the file in memory and stops reading past the size limit. */
const MulterUpload = FileInterceptor('file', {
  limits: { fileSize: LIMITS.cvFileMaxBytes, files: 1, fields: 0 },
});

/** Reads the `file` field; turns Multer's own errors into the API contract's types. */
@Injectable()
export class CvUploadInterceptor extends MulterUpload {
  override async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    try {
      return await super.intercept(context, next);
    } catch (error) {
      if (error instanceof PayloadTooLargeException) {
        throw new AppError('file_too_large', CV_ERROR_MESSAGES.file_too_large, { cause: error });
      }
      throw error;
    }
  }
}
