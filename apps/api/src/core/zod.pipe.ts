import { type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { DomainError } from './errors';

/** Validation des corps par les schémas stricts de libs/contracts (C-A-5). */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}
  transform(value: unknown): T {
    const r = this.schema.safeParse(value ?? {});
    if (!r.success) {
      throw new DomainError(422, 'VALIDATION_FAILED', 'Données invalides', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
    }
    return r.data;
  }
}
