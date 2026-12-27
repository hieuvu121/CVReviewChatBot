/** What the adapter needs to know about one provider (F4 4.8). */
export interface ProviderSettings {
  baseUrl: string;
  /** Name of the environment variable that holds the API key. */
  apiKeyVariable: string;
  /** Name of the optional environment variable that replaces `baseUrl`. */
  baseUrlVariable: string;
  /** Sent with every request to this provider, outside the common OpenAI subset. */
  extraParams: Record<string, unknown>;
}

/** Every provider `AI_CHAIN` may name. Base URLs from the API spike. */
export const PROVIDERS = {
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKeyVariable: 'GEMINI_API_KEY',
    baseUrlVariable: 'GEMINI_BASE_URL',
    extraParams: {},
  },
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    apiKeyVariable: 'GROQ_API_KEY',
    baseUrlVariable: 'GROQ_BASE_URL',
    // gpt-oss spends most output tokens on reasoning; low keeps the reply within max_tokens.
    extraParams: { reasoning_effort: 'low' },
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKeyVariable: 'OPENROUTER_API_KEY',
    baseUrlVariable: 'OPENROUTER_BASE_URL',
    extraParams: {},
  },
} as const satisfies Record<string, ProviderSettings>;

export type ProviderName = keyof typeof PROVIDERS;
