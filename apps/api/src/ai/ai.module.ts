import { Module } from '@nestjs/common';

import { AI_PROVIDER, type AIProvider } from './ai-provider.js';
import { parseAiConfig } from './config/ai-config.js';
import { FallbackProvider } from './fallback/fallback-provider.js';
import { OpenAICompatibleProvider } from './openai-compatible/openai-compatible.provider.js';
import { RetryingProvider } from './retry/retrying-provider.js';

/** Builds the chain from `AI_CHAIN`: each entry retries on its own, then falls back to the next. */
export function buildAiProvider(env: Record<string, string | undefined>): AIProvider {
  const entries = parseAiConfig(env).map((config) => ({
    name: `${config.provider}:${config.model}`,
    provider: new RetryingProvider(new OpenAICompatibleProvider(config)),
  }));
  return new FallbackProvider(entries);
}

/** Services inject `AI_PROVIDER` and know nothing about retries or fallback. */
@Module({
  providers: [{ provide: AI_PROVIDER, useFactory: () => buildAiProvider(process.env) }],
  exports: [AI_PROVIDER],
})
export class AiModule {}
