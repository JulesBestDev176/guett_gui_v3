import { InjectionToken } from '@angular/core';

/** Horloge injectée (C-G-6) : jamais `new Date()` dans le code métier. */
export interface AppClock {
  now(): Date;
}

export const CLOCK = new InjectionToken<AppClock>('CLOCK', { providedIn: 'root', factory: () => ({ now: () => new Date() }) });
