import { Logger, Module } from '@nestjs/common';

import { AI_PROVIDER, type AIProvider } from './ai-provider.js';
import { parseAiConfig } from './config/ai-config.js';
import { ScriptedFakeProvider } from './dev-fake/scripted-fake-provider.js';
import { FallbackProvider } from './fallback/fallback-provider.js';
import { OpenAICompatibleProvider } from './openai-compatible/openai-compatible.provider.js';
import { RetryingProvider } from './retry/retrying-provider.js';

/** `AI_CHAIN=fake`: the scripted dev-only AI (F3-chat.md → 9b). */
export const FAKE_CHAIN = 'fake';

/** True on a production server: there, `AI_CHAIN=fake` must stop the API at startup. */
export function isProduction(env: Record<string, string | undefined>): boolean {
  return env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';
}

/** Builds the chain from `AI_CHAIN`: each entry retries on its own, then falls back to the next. */
export function buildAiProvider(env: Record<string, string | undefined>): AIProvider {
  if (env.AI_CHAIN?.trim() === FAKE_CHAIN) {
    if (isProduction(env)) {
      throw new Error('Invalid AI config: AI_CHAIN=fake is for local development only');
    }
    new Logger('AI').warn('AI_CHAIN=fake: answers are scripted, no AI is called');
    return new ScriptedFakeProvider();
  }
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
