import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchHealth } from '../health';

function mockFetch(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
}

describe('fetchHealth', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the parsed response when the API is up', async () => {
    mockFetch(Response.json({ status: 'ok' }));

    await expect(fetchHealth()).resolves.toEqual({ status: 'ok' });
  });

  it('throws when the API answers with an error status', async () => {
    mockFetch(new Response(null, { status: 503 }));

    await expect(fetchHealth()).rejects.toThrow('HTTP 503');
  });

  it('throws when the response does not match the schema', async () => {
    mockFetch(Response.json({ status: 'down' }));

    await expect(fetchHealth()).rejects.toThrow();
  });
});
