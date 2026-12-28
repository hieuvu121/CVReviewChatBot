import { type ArgumentsHost, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AbortedError } from '../../ai/ai-errors.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function host(response: Partial<Response>): ArgumentsHost {
  const request = {
    method: 'POST',
    originalUrl: '/api/review',
    headers: {},
    header: () => undefined,
  } as unknown as Request;
  return {
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
  } as unknown as ArgumentsHost;
}

function openResponse() {
  const response = { destroyed: false, writableEnded: false, setHeader: vi.fn(), json: vi.fn() };
  return Object.assign(response, { status: vi.fn(() => response) });
}

describe('AllExceptionsFilter', () => {
  afterEach(() => vi.restoreAllMocks());

  it('logs an unexpected error with its stack and answers 500', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const response = openResponse();

    new AllExceptionsFilter().catch(new Error('boom'), host(response as unknown as Response));

    expect(response.status).toHaveBeenCalledWith(500);
    expect(error).toHaveBeenCalledOnce();
  });

  it('only notes a request the client left, without an error log or an answer', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const response = { ...openResponse(), destroyed: true };

    new AllExceptionsFilter().catch(
      new AbortedError('aborted'),
      host(response as unknown as Response),
    );

    expect(error).not.toHaveBeenCalled();
    expect(response.status).not.toHaveBeenCalled();
    expect(log.mock.calls[0]?.[0]).toContain('client left before the answer');
  });
});
