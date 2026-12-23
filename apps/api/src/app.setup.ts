import type { INestApplication } from '@nestjs/common';

/** Shared by `main.ts` and the tests, so both run the app the same way. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
}
