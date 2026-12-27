import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AI_PROVIDER } from './ai-provider.js';
import { AiModule } from './ai.module.js';
import { FallbackProvider } from './fallback/fallback-provider.js';

describe('AiModule', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('provides the fallback chain under AI_PROVIDER', async () => {
    vi.stubEnv('AI_CHAIN', 'gemini:m1,groq:m2');
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    vi.stubEnv('GROQ_API_KEY', 'test-key');

    const moduleRef = await Test.createTestingModule({ imports: [AiModule] }).compile();

    expect(moduleRef.get(AI_PROVIDER)).toBeInstanceOf(FallbackProvider);
  });

  it('fails to start when AI_CHAIN is missing', async () => {
    vi.stubEnv('AI_CHAIN', undefined);

    await expect(Test.createTestingModule({ imports: [AiModule] }).compile()).rejects.toThrow(
      'AI_CHAIN is required',
    );
  });
});
