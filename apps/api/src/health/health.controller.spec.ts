import { healthResponseSchema } from '@cv-review/shared';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('returns a response that matches the shared health schema', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    const controller = moduleRef.get(HealthController);

    const response = controller.getHealth();

    expect(healthResponseSchema.parse(response)).toEqual({ status: 'ok' });
  });
});
