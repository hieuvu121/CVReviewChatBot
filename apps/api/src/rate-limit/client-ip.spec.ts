import type { Request } from 'express';
import { describe, expect, it } from 'vitest';

import { clientIp } from './client-ip.js';

const request = (headers: Record<string, string>, remoteAddress = '10.0.0.9') =>
  ({ headers, socket: { remoteAddress } }) as unknown as Request;

describe('clientIp', () => {
  it('uses the socket address outside Vercel, ignoring headers a client could fake', () => {
    expect(clientIp(request({ 'x-forwarded-for': '1.2.3.4' }), {})).toBe('10.0.0.9');
  });

  it('uses the first Vercel forwarding address on Vercel', () => {
    const headers = { 'x-vercel-forwarded-for': '5.6.7.8, 9.9.9.9', 'x-forwarded-for': '1.2.3.4' };

    expect(clientIp(request(headers), { VERCEL: '1' })).toBe('5.6.7.8');
  });

  it('falls back to x-forwarded-for, then the socket, on Vercel', () => {
    expect(clientIp(request({ 'x-forwarded-for': '1.2.3.4' }), { VERCEL: '1' })).toBe('1.2.3.4');
    expect(clientIp(request({}), { VERCEL: '1' })).toBe('10.0.0.9');
  });
});
