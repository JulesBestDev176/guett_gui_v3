import { Injectable } from '@angular/core';

/** Petites données gardées sur l'appareil ; sans stockage (navigation privée), le site marche quand même. */
@Injectable({ providedIn: 'root' })
export class Local {
  read<T>(key: string, fallback: T, store: 'localStorage' | 'sessionStorage' = 'localStorage'): T {
    try {
      const raw = window[store].getItem(`gm-${key}`);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  }

  write(key: string, value: unknown, store: 'localStorage' | 'sessionStorage' = 'localStorage') {
    try {
      window[store].setItem(`gm-${key}`, JSON.stringify(value));
    } catch {
      // Stockage refusé ou plein : la page en cours garde la valeur en mémoire.
    }
  }
}
