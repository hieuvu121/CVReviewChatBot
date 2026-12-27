import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { AppError } from '../common/errors/app-error.js';
import { clientIp } from './client-ip.js';
import type { FixedWindowLimiter } from './fixed-window-limiter.js';
import { AI_LIMITER, UPLOAD_LIMITER } from './rate-limits.js';

/** Rejects with `429 rate_limited` and `Retry-After` before the handler runs (F6 design → 1). */
function check(limiter: FixedWindowLimiter, context: ExecutionContext): true {
  const request = context.switchToHttp().getRequest<Request>();
  const result = limiter.hit(clientIp(request, process.env), Date.now());
  if (!result.allowed) {
    throw new AppError('rate_limited', result.message, { retryAfter: result.retryAfterSeconds });
  }
  return true;
}

/** `POST /api/review` and `POST /api/chat`: 5 a minute and 40 a day per IP, together. */
@Injectable()
export class AiRateLimitGuard implements CanActivate {
  constructor(@Inject(AI_LIMITER) private readonly limiter: FixedWindowLimiter) {}

  canActivate(context: ExecutionContext): boolean {
    return check(this.limiter, context);
  }
}

/** `POST /api/cv/extract`: 10 a minute per IP. */
@Injectable()
export class UploadRateLimitGuard implements CanActivate {
  constructor(@Inject(UPLOAD_LIMITER) private readonly limiter: FixedWindowLimiter) {}

  canActivate(context: ExecutionContext): boolean {
    return check(this.limiter, context);
  }
}
