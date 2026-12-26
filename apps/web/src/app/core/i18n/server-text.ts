import { agree } from './arabic-count';
import type { Language } from './language';

let exact: Record<string, string> = {};
let patterns: Array<{ test: RegExp; names: string[]; to: string }> = [];

/** Prépare les traductions des textes écrits par le serveur ; rien à charger en français. */
export async function loadServerTexts(language: Language): Promise<void> {
  if (language === 'fr') return;
  exact = (await import('./server.ar.json')).default;
  patterns = Object.entries(exact)
    .filter(([from]) => from.includes('{'))
    // Le plus précis d'abord : « a ajouté le client {name} » avant « a ajouté {name} ».
    .sort(([a], [b]) => fixedLength(b) - fixedLength(a))
    .map(([from, to]) => ({
      test: new RegExp(`^${from.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '(.+?)')}$`),
      names: [...from.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!),
      to,
    }));
}

/** Morceau repris dans une phrase ; un montant (« 10 000 F ») reste d'un bloc. */
const part = (text: string) => (/^-?\d[\d\s\u00a0\u202f.,]*[\s\u00a0\u202f]\p{L}+$/u.test(text) ? `\u2066${text}\u2069` : serverText(text));
const fixedLength = (pattern: string) => pattern.replace(/\{\w+\}/g, '').length;

/**
 * Texte écrit par le serveur en français (journal, alertes, tâches, erreurs, valeurs de départ), dans la langue de l'écran.
 * Le serveur le garde en français, car des associés d'un même élevage lisent des langues différentes.
 * Un texte inconnu, comme un nom saisi par l'éleveur, reste tel quel.
 */
export function serverText(text: string): string {
  const known = exact[text];
  if (known) return known;
  for (const { test, names, to } of patterns) {
    const m = test.exec(text);
    if (m) return agree(to.replace(/\{(\w+)\}/g, (_, name: string) => part(m[names.indexOf(name) + 1] ?? '')));
  }
  return text;
}
