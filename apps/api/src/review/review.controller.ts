import { type ReviewRequest, type ReviewResponse, reviewRequestSchema } from '@cv-review/shared';
import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';

import { abortWhenClientLeaves } from '../common/http/abort-on-close.js';
import { getRequestId } from '../common/middleware/request-id.middleware.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { AiRateLimitGuard } from '../rate-limit/rate-limit.guards.js';
import { ReviewService } from './review.service.js';

/** `POST /api/review` (docs/design/API.md): JSON, not streamed, validated before it is sent. */
@Controller('review')
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseGuards(AiRateLimitGuard)
  review(
    @Body(new ZodValidationPipe(reviewRequestSchema)) body: ReviewRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReviewResponse> {
    return this.reviewService.review(body.cvText, {
      signal: abortWhenClientLeaves(request, response),
      requestId: getRequestId(request),
    });
  }
}
