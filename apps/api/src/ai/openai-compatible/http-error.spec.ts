import { describe, expect, it } from 'vitest';

import { MAX_ERROR_BODY_BYTES, readErrorBody, toHttpError } from './http-error.js';

const source = 'test:model';
const now = new Date('2026-12-25T10:00:00.000Z');

function map(status: number, bodyText = '', headers: Record<string, string> = {}) {
  return toHttpError(status, new Headers(headers), bodyText, source, now);
}

describe('toHttpError', () => {
  it.each([401, 403, 404])('maps %i to ProviderConfigError', (status) => {
    expect(map(status).name).toBe('ProviderConfigError');
  });

  it.each([
    'The model `x` has been decommissioned',
    'This model is DEPRECATED',
    'Model is no longer supported',
    '{"error":{"code":"model_not_found"}}',
    'The model does not exist',
  ])('maps a 400 about a retired model to ProviderConfigError: %s', (bodyText) => {
    expect(map(400, bodyText).name).toBe('ProviderConfigError');
  });

  it.each([400, 413, 422])('maps other %i errors to a non-retryable ProviderError', (status) => {
    expect(map(status, '{"error":"bad request"}')).toMatchObject({
      name: 'ProviderError',
      retryable: false,
    });
  });

  it.each([408, 500, 502, 503])('maps %i to a retryable ProviderError', (status) => {
    expect(map(status)).toMatchObject({ name: 'ProviderError', retryable: true });
  });

  it('sends 429 to the rate-limit classifier, even with a body that is not JSON', () => {
    expect(map(429, '<html>busy</html>', { 'retry-after': '5' })).toMatchObject({
      name: 'RateLimitError',
      scope: 'minute',
      retryAfter: 5,
    });
  });

  it('keeps body text out of the message', () => {
    expect(map(400, 'secret prompt echo').message).not.toContain('secret');
  });
});

describe('readErrorBody', () => {
  it('reads a small body', async () => {
    await expect(readErrorBody(new Response('{"error":"x"}'))).resolves.toBe('{"error":"x"}');
  });

  it('cuts a large body at the size cap', async () => {
    const text = await readErrorBody(new Response('a'.repeat(MAX_ERROR_BODY_BYTES * 3)));

    expect(text).toHaveLength(MAX_ERROR_BODY_BYTES);
  });

  it('returns an empty string when there is no body', async () => {
    await expect(readErrorBody(new Response(null, { status: 500 }))).resolves.toBe('');
  });

  it('returns an empty string when reading fails, so the status is still mapped', async () => {
    const broken = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error('connection reset'));
      },
    });

    await expect(readErrorBody(new Response(broken))).resolves.toBe('');
  });
});
