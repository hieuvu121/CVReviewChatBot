import { describe, expect, it } from 'vitest';
import * as z from 'zod';

import { AppError } from '../errors/app-error.js';
import { ZodValidationPipe } from './zod-validation.pipe.js';

const schema = z.object({ question: z.string().trim().min(1) });

describe('ZodValidationPipe', () => {
  it('returns the parsed value', () => {
    const pipe = new ZodValidationPipe(schema);

    expect(pipe.transform({ question: '  Why?  ' })).toEqual({ question: 'Why?' });
  });

  it('throws an invalid_input AppError when validation fails', () => {
    const pipe = new ZodValidationPipe(schema);

    expect(() => pipe.transform({ question: '' })).toThrow(AppError);
    expect(() => pipe.transform({})).toThrow(expect.objectContaining({ type: 'invalid_input' }));
  });
});
