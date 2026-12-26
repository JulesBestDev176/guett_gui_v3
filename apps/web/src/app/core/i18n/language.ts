export const LANGUAGES = ['fr', 'ar'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Nom de chaque langue, écrit dans cette langue. */
export const LANGUAGE_NAMES: Record<Language, string> = { fr: 'Français', ar: 'العربية' };

const KEY = 'gg.language';

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function pick(): Language {
  const wanted = stored() ?? navigator.language.split('-')[0];
  return LANGUAGES.find((l) => l === wanted) ?? 'fr';
}

/** Langue de l'application sur cet appareil : celle choisie, sinon celle du téléphone, sinon le français. */
export const language: Language = pick();

/** La page se recharge à la même adresse : textes et sens d'écriture changent ensemble. */
export function useLanguage(next: Language): void {
  localStorage.setItem(KEY, next);
  location.reload();
}
