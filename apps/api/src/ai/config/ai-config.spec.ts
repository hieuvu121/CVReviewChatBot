import { describe, expect, it } from 'vitest';

import { parseAiConfig } from './ai-config.js';

const keys = { GEMINI_API_KEY: 'gemini-secret', GROQ_API_KEY: 'groq-secret' };

describe('parseAiConfig', () => {
  it('builds one entry per provider:model with the table settings', () => {
    const entries = parseAiConfig({
      ...keys,
      AI_CHAIN: 'gemini:gemini-3.5-flash-lite,groq:openai/gpt-oss-20b',
    });

    expect(entries).toEqual([
      {
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        apiKey: 'gemini-secret',
        extraParams: {},
      },
      {
        provider: 'groq',
        model: 'openai/gpt-oss-20b',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'groq-secret',
        extraParams: { reasoning_effort: 'low' },
      },
    ]);
  });

  it('splits at the first colon, so model ids may hold one', () => {
    const [entry] = parseAiConfig({
      OPENROUTER_API_KEY: 'key',
      AI_CHAIN: 'openrouter:google/gemma-4-31b-it:free',
    });

    expect(entry?.model).toBe('google/gemma-4-31b-it:free');
  });

  it('ignores spaces and empty entries', () => {
    const entries = parseAiConfig({ ...keys, AI_CHAIN: ' gemini : m1 , ,groq:m2 ,' });

    expect(entries.map((e) => `${e.provider}:${e.model}`)).toEqual(['gemini:m1', 'groq:m2']);
  });

  it('uses a base URL override when set', () => {
    const [entry] = parseAiConfig({
      ...keys,
      AI_CHAIN: 'groq:m',
      GROQ_BASE_URL: 'https://proxy.example.com/v1',
    });

    expect(entry?.baseUrl).toBe('https://proxy.example.com/v1');
  });

  it.each([
    [{}, 'AI_CHAIN is required'],
    [{ AI_CHAIN: ' , ' }, 'AI_CHAIN has no entries'],
    [{ AI_CHAIN: 'mistral:m' }, 'unknown provider in AI_CHAIN entry 0'],
    [{ AI_CHAIN: 'gemini' }, 'AI_CHAIN entry 0 needs provider:model'],
    [{ AI_CHAIN: 'gemini:' }, 'AI_CHAIN entry 0 needs provider:model'],
    [{ AI_CHAIN: 'gemini:m,gemini:m' }, 'AI_CHAIN has the same entry twice'],
    [{ AI_CHAIN: 'groq:m', GROQ_BASE_URL: 'not a url' }, 'GROQ_BASE_URL is not a valid URL'],
  ])('rejects %j', (env, message) => {
    expect(() => parseAiConfig({ ...keys, ...env })).toThrow(message);
  });

  it('requires the key of every provider in the chain, and only those', () => {
    expect(() => parseAiConfig({ AI_CHAIN: 'gemini:m', GROQ_API_KEY: 'x' })).toThrow(
      'GEMINI_API_KEY is required by AI_CHAIN',
    );
    expect(() => parseAiConfig({ AI_CHAIN: 'gemini:m', GEMINI_API_KEY: 'x' })).not.toThrow();
  });

  it('treats a blank key as missing', () => {
    expect(() => parseAiConfig({ AI_CHAIN: 'gemini:m', GEMINI_API_KEY: '  ' })).toThrow(
      'GEMINI_API_KEY is required',
    );
  });

  it('never puts a value in the error message', () => {
    const env = { AI_CHAIN: 'secretprovider:m', GEMINI_API_KEY: 'gemini-secret' };

    expect(() => parseAiConfig(env)).toThrow(/^(?!.*secret).*$/s);
  });
});
