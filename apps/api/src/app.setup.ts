import type { INestApplication } from '@nestjs/common';

import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { requestIdMiddleware } from './common/middleware/request-id.middleware.js';
import { requestLoggerMiddleware } from './common/middleware/request-logger.middleware.js';

/** Shared by `main.ts` and the tests, so both run the app the same way. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.use(requestIdMiddleware, requestLoggerMiddleware);
  app.useGlobalFilters(new AllExceptionsFilter());
}
