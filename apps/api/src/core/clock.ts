import { Injectable } from '@nestjs/common';

/** Source du temps : jamais `new Date()` dans le métier (tests à date figée). */
@Injectable()
export class Clock {
  private fixed: Date | null = null;
  now(): Date {
    return this.fixed ? new Date(this.fixed) : new Date();
  }
  /** Tests uniquement. */
  freeze(at: Date | null): void {
    this.fixed = at;
  }
}
