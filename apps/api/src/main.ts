import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

const DEFAULT_PORT = 3000;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  await app.listen(process.env.PORT ?? DEFAULT_PORT);
}

// Not awaited at the top level: Vercel loads this module and takes over `listen()`,
// so a top-level await would keep the module from ever finishing loading.
bootstrap().catch((error: unknown) => {
  console.error('API failed to start', error);
  process.exit(1);
});
