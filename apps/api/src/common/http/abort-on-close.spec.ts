import { EventEmitter } from 'node:events';

import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';

import { abortWhenClientLeaves } from './abort-on-close.js';

function fakeResponse(writableFinished: boolean): Response {
  return Object.assign(new EventEmitter(), { writableFinished }) as unknown as Response;
}

describe('abortWhenClientLeaves', () => {
  it('aborts when the connection closes before the response is finished', () => {
    const response = fakeResponse(false);
    const signal = abortWhenClientLeaves({} as Request, response);

    response.emit('close');

    expect(signal.aborted).toBe(true);
  });

  it('does not abort after a finished response', () => {
    const response = fakeResponse(true);
    const signal = abortWhenClientLeaves({} as Request, response);

    response.emit('close');

    expect(signal.aborted).toBe(false);
  });
});
