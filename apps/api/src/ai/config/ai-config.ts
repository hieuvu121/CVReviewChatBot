import * as z from 'zod';

import { PROVIDERS, type ProviderName } from './provider-table.js';

/** One chain entry with everything the adapter needs. */
export interface ChainEntryConfig {
  provider: ProviderName;
  model: string;
  baseUrl: string;
  apiKey: string;
  extraParams: Record<string, unknown>;
}

const providerNames = Object.keys(PROVIDERS) as [ProviderName, ...ProviderName[]];

/** `provider:model`, split at the first colon: model ids may hold one (`…:free`). */
const entrySchema = z
  .string()
  .trim()
  .transform((entry) => {
    const colon = entry.indexOf(':');
    return colon === -1
      ? { provider: entry, model: '' }
      : { provider: entry.slice(0, colon).trim(), model: entry.slice(colon + 1).trim() };
  })
  .pipe(z.object({ provider: z.enum(providerNames), model: z.string().min(1) }));

const chainSchema = z
  .string({ error: 'AI_CHAIN is required' })
  .transform((chain) => chain.split(',').filter((entry) => entry.trim() !== ''))
  .pipe(z.array(entrySchema).min(1, 'AI_CHAIN has no entries'))
  .refine(
    (entries) => new Set(entries.map((e) => `${e.provider}:${e.model}`)).size === entries.length,
    'AI_CHAIN has the same entry twice',
  );

/**
 * Reads and checks the AI chain from the environment (F4 2, 4.8).
 * Throws on a bad config, so the API stops at startup. Messages name variables, never values.
 */
export function parseAiConfig(env: Record<string, string | undefined>): ChainEntryConfig[] {
  const chain = chainSchema.safeParse(env.AI_CHAIN);
  if (!chain.success) {
    throw new Error(`Invalid AI config: ${describe(chain.error)}`);
  }

  const problems: string[] = [];
  const entries = chain.data.map(({ provider, model }) => {
    const settings = PROVIDERS[provider];
    const apiKey = env[settings.apiKeyVariable]?.trim() ?? '';
    if (apiKey === '') {
      problems.push(`${settings.apiKeyVariable} is required by AI_CHAIN`);
    }
    const baseUrl = env[settings.baseUrlVariable]?.trim() || settings.baseUrl;
    if (!z.url({ protocol: /^https?$/ }).safeParse(baseUrl).success) {
      problems.push(`${settings.baseUrlVariable} is not a valid URL`);
    }
    return { provider, model, baseUrl, apiKey, extraParams: settings.extraParams };
  });

  if (problems.length > 0) {
    throw new Error(`Invalid AI config: ${[...new Set(problems)].join('; ')}`);
  }
  return entries;
}

/** Issue messages and paths only: Zod's own messages may quote the bad value. */
function describe(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      if (issue.path.length === 0) return issue.message;
      if (issue.path.at(-1) === 'provider') {
        return `unknown provider in AI_CHAIN entry ${String(issue.path[0])} (use ${providerNames.join(', ')})`;
      }
      return `AI_CHAIN entry ${String(issue.path[0])} needs provider:model`;
    })
    .join('; ');
}
