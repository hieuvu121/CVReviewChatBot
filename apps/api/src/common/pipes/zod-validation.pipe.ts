import type { PipeTransform } from '@nestjs/common';
import type * as z from 'zod';

import { AppError } from '../errors/app-error.js';

/**
 * Validates a request part (usually the body) against a shared Zod schema and
 * returns the parsed value. Usage: `@Body(new ZodValidationPipe(reviewRequestSchema))`.
 */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new AppError('invalid_input', 'The request is not valid.', { cause: result.error });
    }
    return result.data;
  }
}
