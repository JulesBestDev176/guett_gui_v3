import type { Translation } from '@jsverse/transloco';
import fr from '../i18n/fr.json';
import wo from '../i18n/wo.json';
import ar from '../i18n/ar.json';

/** Langues parlées par l'assistant ; le reste de l'application suit la langue de l'élevage. */
export type SpokenLang = 'fr' | 'wo' | 'ar';
export const PHRASES: Record<SpokenLang, Translation> = { fr, wo, ar };

/** Accorde une phrase déjà remplie : `[œuf|œufs]` selon `n`. En arabe, la seconde forme sert de 3 à 10. */
export function plural(phrase: string, params: Record<string, string | number>, lang: SpokenLang = 'fr'): string {
  const n = Number(params['n'] ?? 0);
  const second = lang === 'ar' ? n % 100 >= 3 && n % 100 <= 10 : n > 1;
  return phrase.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, one: string, many: string) => (second ? many : one));
}
