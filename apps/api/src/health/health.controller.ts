import type { HealthResponse } from '@cv-review/shared';
import { Controller, Get } from '@nestjs/common';

/** Liveness check for the post-deploy smoke test. Never calls an AI provider. */
@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return { status: 'ok' };
  }
}
