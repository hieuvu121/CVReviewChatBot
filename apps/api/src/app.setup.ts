import type { NestExpressApplication } from '@nestjs/platform-express';

import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { JSON_BODY_LIMIT_BYTES } from './common/http/body-limit.js';
import { requestIdMiddleware } from './common/middleware/request-id.middleware.js';
import { requestLoggerMiddleware } from './common/middleware/request-logger.middleware.js';

/** Shared by `main.ts` and the tests, so both run the app the same way. */
export function configureApp(app: NestExpressApplication): void {
  app.setGlobalPrefix('api');
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT_BYTES });
  app.use(requestIdMiddleware, requestLoggerMiddleware);
  app.useGlobalFilters(new AllExceptionsFilter());
}
