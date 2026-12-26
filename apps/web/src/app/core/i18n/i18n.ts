import { Injectable, Pipe, type PipeTransform, inject, isDevMode, provideAppInitializer } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslocoService, provideTransloco, translate, type Translation, type TranslocoLoader } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import fr from './fr.json';
import { agree } from './arabic-count';
import { LANGUAGES, language } from './language';
import { loadServerTexts } from './server-text';

/** Le français est embarqué ; l'arabe est un fichier à part, gardé lui aussi par le service worker pour le hors-ligne. */
@Injectable({ providedIn: 'root' })
class InlineLoader implements TranslocoLoader {
  async getTranslation(lang: string): Promise<Translation> {
    return lang === 'ar' ? (await import('./ar.json')).default : fr;
  }
}

/** Les titres des routes sont des clés de traduction. */
@Injectable({ providedIn: 'root' })
class PageTitles extends TitleStrategy {
  private readonly title = inject(Title);
  updateTitle(state: RouterStateSnapshot): void {
    const key = this.buildTitle(state);
    if (key) this.title.setTitle(tr(key));
  }
}

export function provideI18n() {
  return [
    // Le wolof n'est que parlé, par l'assistant.
    provideTransloco({
      config: { availableLangs: [...LANGUAGES, 'wo'], defaultLang: 'fr', fallbackLang: 'fr', prodMode: !isDevMode(), missingHandler: { logMissingKey: true } },
      loader: InlineLoader,
    }),
    provideAppInitializer(async () => {
      const texts = inject(TranslocoService);
      document.documentElement.lang = language;
      document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
      texts.setActiveLang(language);
      await Promise.all([firstValueFrom(texts.load(language)), loadServerTexts(language)]);
      loaded = texts.getTranslation(language);
    }),
    { provide: TitleStrategy, useClass: PageTitles },
  ];
}

const plural = new Intl.PluralRules(language);
let loaded: Translation = {};

/**
 * Texte de l'interface : `tr('pages.death.submit', { count: 3 })`. Avec `count`, la forme du nombre (`_one`, `_two`, `_few`) sert si elle existe.
 * Les textes sont chargés au démarrage : ne pas l'appeler dans une constante de module.
 */
export function tr(key: string, params?: Record<string, unknown>): string {
  const form = params && 'count' in params ? `${key}_${plural.select(Number(params['count']))}` : key;
  const text = translate(form in loaded ? form : key, params);
  return language === 'ar' ? agree(text) : text;
}

/** Libellé d'une valeur codée : `'removal' | label: r.reason` → « Clair (non fécondé) ». */
@Pipe({ name: 'label' })
export class LabelPipe implements PipeTransform {
  private readonly t = inject(TranslocoService);
  transform(group: string, code: string | null | undefined): string {
    if (!code) return '';
    const key = `${group}.${code}`;
    const v = this.t.translate(key);
    return v === key ? code : v;
  }
}

/** Fabrique de choix traduits pour les listes : `options('unit', ['KG', 'L'])`. À appeler dans un contexte d'injection. */
export function injectOptions() {
  const t = inject(TranslocoService);
  return <T extends string>(group: string, codes: readonly T[]) => codes.map((value) => ({ value, label: t.translate<string>(`${group}.${value}`) }));
}
