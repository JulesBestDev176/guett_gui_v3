import type { Translation } from '@jsverse/transloco';
import fr from '../i18n/fr.json';
import wo from '../i18n/wo.json';

/** Langues parlées par l'assistant ; le reste de l'application suit la langue de l'élevage. */
export type SpokenLang = 'fr' | 'wo';
export const PHRASES: Record<SpokenLang, Translation> = { fr, wo };

/** Accorde une phrase déjà remplie : `[œuf|œufs]` selon `n`. */
export function plural(phrase: string, params: Record<string, string | number>): string {
  return phrase.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, one: string, many: string) => (Number(params['n'] ?? 0) > 1 ? many : one));
}
